/* Ein Gespräch: Einlass, Gästeliste und direkte Verbindungen jeder mit jedem (bis 6).
   Wer hier in `people` steht, wurde vom Gastgeber hereingelassen. Nur zu diesen Personen wird überhaupt eine
   Verbindung aufgebaut. Wartende bekommen weder Ton noch Bild noch Tischinhalte, weil es zu ihnen keine Leitung gibt. */
import { Sealer, commitOf, encodeSecret, exportIdentity, fingerprintOf, importIdentity, newIdentity, random, roomKeys, safetyCode, shortId, toUrl, type Card, type Half, type Identity, type RoomKeys, type RoomSecret } from './call-crypto.js';
import { cleanName, LIMITS } from './call-state.js';
import type { Relay, RelayState } from './call-relay.js';

export interface Seat extends Card { name: string }
export type Phase = 'connecting' | 'waiting' | 'seated' | 'ended';
export type EndReason = 'left' | 'denied' | 'removed' | 'no_room' | 'full' | 'no_session' | 'replaced' | 'expired' | 'error';
/** kommt = Verbindung entsteht, da = Ton und Tisch laufen, schwach = kommt schlecht durch, weg = gerade nicht erreichbar */
export type LinkState = 'kommt' | 'da' | 'schwach' | 'weg';
export interface Knock { id: string; name: string; pass?: string }
export type MediaKind = 'audio' | 'video' | 'screen';

export interface RoomEvents {
  onPhase?(phase: Phase, reason?: EndReason): void;
  onRelay?(s: RelayState): void;
  onKnocks?(list: Knock[]): void;
  onPeople?(): void;
  onTrack?(id: string, kind: MediaKind, track: MediaStreamTrack): void;
  onLink?(id: string, s: LinkState): void;
  onReady?(id: string): void;                 // Datenkanal offen: Tischstand schicken
  onData?(id: string, msg: Record<string, unknown>): void;
  onCode?(id: string, code: string | null): void;
  onGone?(id: string): void;                  // hat sich verabschiedet oder wurde entfernt
}
export interface SavedRoom { v: 1; at: number; host: boolean; secret: string; jwk: JsonWebKey; seat: string; name: string; people: Seat[]; version: number }
export interface RoomOptions {
  name: string; secret: RoomSecret; keys: RoomKeys; me: Identity; seat: string; host: boolean;
  relay: Relay; events: RoomEvents; pass?: string;
  /** Gastgeber: gilt dieser Einmal-Ausweis (aus einem Klingeln)? */
  acceptPass?: (pass: string) => string | null;
  people?: Seat[]; version?: number;
}

/** Neuen Tisch vorbereiten (nur auf dem Gerät, der Server weiß davon noch nichts) */
export async function newTable(): Promise<{ secret: RoomSecret; keys: RoomKeys; me: Identity; seat: string }> {
  const me = await newIdentity(), key = random(32);
  return { secret: { key, host: me.id }, keys: await roomKeys(key), me, seat: toUrl(random(32)) };
}
export const guestOf = async (secret: RoomSecret) => ({ secret, keys: await roomKeys(secret.key), me: await newIdentity(), seat: toUrl(random(32)) });
export const restoreIdentity = importIdentity;

const SEATS = 6;
/** Bild je nach Personenzahl: lieber klein und flüssig, Ton hat immer Vorrang */
const PICTURE: { height: number; bitrate: number; fps: number }[] = [
  { height: 540, bitrate: 1_100_000, fps: 24 }, { height: 540, bitrate: 1_100_000, fps: 24 }, { height: 360, bitrate: 550_000, fps: 24 },
  { height: 270, bitrate: 320_000, fps: 20 }, { height: 240, bitrate: 220_000, fps: 15 }, { height: 180, bitrate: 150_000, fps: 12 },
];
/** Kommt das Gerät nicht mit, wird zuerst das Bild kleiner und ruhiger, nie der Ton schlechter */
const EASE = [{ size: 1, fps: 1 }, { size: 0.75, fps: 0.6 }, { size: 0.5, fps: 0.35 }];

interface PeerHost {
  me: Identity; keys: RoomKeys; ice(): RTCIceServer[]; cert(): Promise<RTCCertificate>;
  signal(to: string, m: Record<string, unknown>): Promise<boolean>;
  tracks(id: string): { audio: MediaStreamTrack | null; video: MediaStreamTrack | null; screen: MediaStreamTrack | null };
  reachable(id: string): boolean; others(): number; tired(): number; ev: RoomEvents; gone(id: string): void;
}

/** Eine Verbindung zu genau einer Person. Überlebt Netzwechsel (ICE-Neustart) und Neuladen (neue Sitzung). */
class Peer {
  pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;
  private send: Partial<Record<MediaKind, RTCRtpSender>> = {};
  private sid = shortId();
  private remote = '';
  private readonly first: boolean;         // baut die Leitung auf; bei Überschneidung zählt sein Angebot
  private making = false; private ignore = false;
  private inQ: Promise<unknown> = Promise.resolve();
  private outQ: Promise<unknown> = Promise.resolve();
  private cands: RTCIceCandidateInit[] = []; private early: RTCIceCandidateInit[] = [];
  private candT: ReturnType<typeof setTimeout> | undefined;
  private half: Half | null = null; private theirCommit = ''; private theirNonce = '';
  private codeOk = false;
  private since = Date.now(); private born = Date.now(); private restartAt = 0; private helloAt = 0; private offerAt = 0; private nonceAt = 0; private rebuilds = 0;
  private lost = { packets: 0, lost: 0 }; private weakN = 0;
  state: LinkState = 'kommt';
  closed = false;

  constructor(private h: PeerHost, readonly id: string) { this.first = h.me.id > id; void this.open(''); }

  private out(m: Record<string, unknown>, s = this.sid): Promise<boolean> {
    const p = this.outQ.then(() => this.closed || s !== this.sid ? false : this.h.signal(this.id, { ...m, s, r: this.remote }));
    this.outQ = p.catch(() => false);
    return p.catch(() => false);
  }
  /* Sitzung beginnen: Kennung und Festlegung für den Sicherheitscode schicken */
  private async open(remote: string): Promise<void> {
    const cert = await this.h.cert(); if (this.closed) return;
    this.half = { id: this.h.me.id, fp: await ownFingerprint(cert), nonce: toUrl(random(16)) };
    this.remote = remote;
    await this.hello();
    if (remote) await this.start();
  }
  private async hello(): Promise<void> { this.helloAt = Date.now(); if (this.half) await this.out({ k: 'hi', c: await commitOf(this.half) }); }

  receive(m: Record<string, unknown>): void { this.inQ = this.inQ.then(() => this.closed ? undefined : this.take(m)).catch(() => { /* ein kaputtes Signal bricht nichts ab */ }); }

  private async take(m: Record<string, unknown>): Promise<void> {
    const s = String(m.s ?? ''), r = String(m.r ?? '');
    if (!s || s.length > 40) return;
    if (m.k === 'hi') {
      if (r && r !== this.sid) return;                       // gilt einer alten Sitzung
      while (!this.half) await new Promise((x) => setTimeout(x, 10));
      if (this.remote && this.remote !== s) { this.reset(); this.theirCommit = String(m.c); await this.open(s); return; } // drüben neu geladen
      const known = this.remote === s;
      this.remote = s; this.theirCommit = String(m.c);
      if (!r) await this.hello();                            // drüben kennt man mich noch nicht
      if (!known) await this.start();
      return;
    }
    if (s !== this.remote || r !== this.sid || !this.pc) return;
    if (this.pc.connectionState !== 'connected' && !this.restartAt) this.since = Math.min(Date.now(), this.born + 45_000); // es tut sich etwas: Geduld verlängern, aber nicht endlos
    if (m.k === 'nonce') { this.theirNonce = String(m.n).slice(0, 40); if (m.again) void this.out({ k: 'nonce', n: this.half!.nonce }); await this.verify(); }
    else if (m.k === 'sdp') await this.description(m.d as RTCSessionDescriptionInit);
    else if (m.k === 'ice' && Array.isArray(m.c)) for (const c of m.c.slice(0, 60) as RTCIceCandidateInit[]) {
      if (!this.pc.remoteDescription) { if (this.early.length < 100) this.early.push(c); continue; }
      try { await this.pc.addIceCandidate(c); } catch { /* gehörte zu einem übergangenen Angebot */ }
    }
  }

  private async start(): Promise<void> {
    if (this.closed || this.pc) return;
    const pc = new RTCPeerConnection({ iceServers: this.h.ice(), bundlePolicy: 'max-bundle', rtcpMuxPolicy: 'require', certificates: [await this.h.cert()] });
    if (this.closed || this.pc) { pc.close(); return; }
    this.pc = pc; this.since = this.born = Date.now();
    pc.onnegotiationneeded = () => void this.offer();
    pc.onicecandidate = (e) => { if (!e.candidate) return; this.cands.push(e.candidate.toJSON()); this.candT ??= setTimeout(() => { this.candT = undefined; void this.out({ k: 'ice', c: this.cands.splice(0) }); }, 40); };
    pc.onconnectionstatechange = () => this.changed();
    pc.ontrack = (e) => { const kind = KINDS[pc.getTransceivers().indexOf(e.transceiver)]; if (kind) this.h.ev.onTrack?.(this.id, kind, e.track); };
    pc.ondatachannel = (e) => { if (!this.first && e.channel.label === 'tisch') this.channel(e.channel); };
    this.nonceAt = Date.now(); void this.out({ k: 'nonce', n: this.half!.nonce });
    /* Genau eine Seite legt die drei Spuren und den Datenkanal an; danach wird nur noch getauscht (replaceTrack),
       nie neu ausgehandelt. Das nimmt die häufigste Fehlerquelle bei Gruppenanrufen weg. */
    if (this.first) {
      this.channel(pc.createDataChannel('tisch', { ordered: true }));
      for (const k of KINDS) this.send[k] = pc.addTransceiver(k === 'audio' ? 'audio' : 'video', { direction: 'sendrecv' }).sender;
      this.syncTracks();
    }
  }
  private channel(dc: RTCDataChannel): void {
    this.dc = dc;
    dc.onopen = () => { if (this.dc === dc) { this.h.ev.onReady?.(this.id); this.changed(); } };
    dc.onmessage = (e) => {
      if (this.dc !== dc || typeof e.data !== 'string' || e.data.length > LIMITS.message) return;
      let m: unknown; try { m = JSON.parse(e.data); } catch { return; }
      if (!m || typeof m !== 'object' || Array.isArray(m)) return;
      if ((m as { k?: unknown }).k === 'bye') { this.h.gone(this.id); return; }
      this.h.ev.onData?.(this.id, m as Record<string, unknown>);
    };
    dc.onclose = () => { if (this.dc === dc) { this.dc = null; this.changed(); } };
    if (dc.readyState === 'open') dc.onopen(new Event('open'));
  }
  private async offer(): Promise<void> {
    const pc = this.pc; if (!pc) return;
    try { this.making = true; await pc.setLocalDescription(); this.offerAt = Date.now(); await this.out({ k: 'sdp', d: plain(pc.localDescription) }); }
    catch { /* der Wächter versucht es wieder */ } finally { this.making = false; }
  }
  private async description(d: RTCSessionDescriptionInit): Promise<void> {
    const pc = this.pc!;
    if (!d || (d.type !== 'offer' && d.type !== 'answer') || typeof d.sdp !== 'string') return;
    if (!fingerprintOf(d.sdp)) return;                        // ohne eindeutigen Fingerabdruck keine Verbindung
    if (d.type === 'answer' && pc.signalingState !== 'have-local-offer') return; // doppelte Antwort
    const clash = d.type === 'offer' && (this.making || pc.signalingState !== 'stable');
    this.ignore = this.first && clash;
    if (this.ignore) return;
    await pc.setRemoteDescription(d);
    for (const c of this.early.splice(0)) try { await pc.addIceCandidate(c); } catch { /* veraltet */ }
    if (d.type === 'offer') {
      if (!this.first && !this.send.audio) {
        pc.getTransceivers().slice(0, 3).forEach((t, i) => { t.direction = 'sendrecv'; this.send[KINDS[i]!] = t.sender; });
        this.syncTracks();
      }
      await pc.setLocalDescription();
      await this.out({ k: 'sdp', d: plain(pc.localDescription) });
    }
    await this.verify(); this.tune();
  }
  /* Stimmen Fingerabdruck der Leitung und vorher festgelegter Wert überein? Dann erst gibt es einen Code. */
  private async verify(): Promise<void> {
    const fp = fingerprintOf(this.pc?.remoteDescription?.sdp);
    if (!fp || !this.theirNonce || !this.half || this.codeOk) return;
    const them: Half = { id: this.id, fp, nonce: this.theirNonce };
    if (await commitOf(them) !== this.theirCommit) { this.rebuild(); return; }
    this.codeOk = true;
    this.h.ev.onCode?.(this.id, await safetyCode(this.h.keys.room, this.half, them));
  }

  syncTracks(): void {
    const t = this.h.tracks(this.id);
    for (const k of KINDS) { const s = this.send[k]; if (s && s.track !== t[k]) void s.replaceTrack(t[k]).catch(() => {}); }
  }
  /* Größe und Bandbreite nach Personenzahl */
  tune(): void {
    const n = this.h.others(), v = PICTURE[Math.min(n, 5)]!, ease = EASE[this.h.tired()]!;
    const set = (k: MediaKind, f: (e: RTCRtpEncodingParameters) => void) => {
      const s = this.send[k]; if (!s) return;
      const p = s.getParameters(); const e = p.encodings?.[0]; if (!e) return;
      f(e); void s.setParameters(p).catch(() => {});
    };
    set('audio', (e) => { e.maxBitrate = 40_000; e.priority = 'high'; e.networkPriority = 'high'; });
    set('video', (e) => {
      const st = this.send.video?.track?.getSettings(), h = Math.min(st?.height ?? 540, st?.width ?? 960);
      e.maxBitrate = Math.round(v.bitrate * ease.size * ease.fps); e.maxFramerate = Math.max(4, Math.round(v.fps * ease.fps)); e.scaleResolutionDownBy = Math.max(1, h / Math.max(90, v.height * ease.size)); e.priority = 'low'; e.networkPriority = 'low';
    });
    set('screen', (e) => { e.maxBitrate = n > 3 ? 700_000 : 1_400_000; e.maxFramerate = 10; e.priority = 'low'; });
  }
  data(m: unknown): boolean {
    if (this.dc?.readyState !== 'open' || this.dc.bufferedAmount > 4_000_000) return false;
    const s = JSON.stringify(m); if (s.length > LIMITS.message) return false;
    try { this.dc.send(s); return true; } catch { return false; }
  }

  private changed(): void {
    const c = this.pc?.connectionState;
    if (c === 'connected') { this.since = Date.now(); this.restartAt = 0; this.tune(); if (this.dc?.readyState === 'open') { this.set(this.weakN >= 2 ? 'schwach' : 'da'); } }
    else if (c === 'disconnected') { this.since = Date.now(); this.set('schwach'); }
    else if (c === 'failed') { this.set('weg'); this.restart(); }
    else if (this.state !== 'kommt') this.set('weg');
  }
  private set(s: LinkState): void { if (s !== this.state) { this.state = s; this.h.ev.onLink?.(this.id, s); } }
  /** Neuer Weg durchs Netz, die Verbindung selbst (Schlüssel, Code) bleibt */
  restart(): void {
    if (!this.pc || this.pc.connectionState === 'closed' || !this.h.reachable(this.id)) return;
    this.restartAt = Date.now();
    try { this.pc.setConfiguration({ ...this.pc.getConfiguration(), iceServers: this.h.ice() }); } catch { /* alte Zugänge gehen auch noch */ }
    this.pc.restartIce();
  }
  private reset(): void {
    clearTimeout(this.candT); this.candT = undefined;
    const { pc, dc } = this; this.pc = null; this.dc = null;
    if (dc) dc.onclose = dc.onmessage = dc.onopen = null;
    if (pc) { pc.onnegotiationneeded = pc.onicecandidate = pc.onconnectionstatechange = pc.ontrack = pc.ondatachannel = null; pc.close(); }
    this.send = {}; this.cands = []; this.early = []; this.making = this.ignore = this.codeOk = false; this.theirCommit = this.theirNonce = ''; this.half = null;
    this.sid = shortId(); this.remote = ''; this.since = Date.now(); this.restartAt = 0; this.lost = { packets: 0, lost: 0 }; this.weakN = 0;
    this.h.ev.onCode?.(this.id, null);
    if (this.state !== 'kommt') this.set('weg');
  }
  rebuild(): void { this.reset(); this.rebuilds++; void this.open(''); }

  /** Wächter, alle zwei Sekunden: hilft nach, wenn ein Signal verloren ging oder eine Leitung hängt */
  tick(): void {
    if (this.closed || !this.h.reachable(this.id)) return;
    const t = Date.now(), c = this.pc?.connectionState, patience = Math.min(90_000, 15_000 * 1.7 ** this.rebuilds) * (this.first ? 1 : 1.5); // geduldiger mit jedem Versuch; nicht beide zugleich
    if (!this.remote || !this.pc) { if (t - this.helloAt > 4000) void this.hello(); return; }
    if (!this.codeOk && t - this.nonceAt > 5000) { this.nonceAt = t; void this.out({ k: 'nonce', n: this.half!.nonce, again: true }); }
    if (c === 'connected') { if (this.dc?.readyState !== 'open') { if (t - this.since > patience) this.rebuild(); } else if (t - this.since > 20_000) this.rebuilds = 0; return; }
    if (this.pc.signalingState === 'have-local-offer' && t - this.offerAt > 5000) { this.offerAt = t; void this.out({ k: 'sdp', d: plain(this.pc.localDescription) }); }
    if (c === 'closed') { this.rebuild(); return; }
    if ((c === 'disconnected' || c === 'failed') && !this.restartAt && t - this.since > 4000 && (this.first || t - this.since > 9000)) this.restart();
    if (t - (this.restartAt || this.since) > patience) this.rebuild();
  }
  /** Nur für die Anzeige „Verbindung schwach“; Zahlen verlassen das Gerät nicht */
  async measure(): Promise<void> {
    if (this.pc?.connectionState !== 'connected') return;
    let packets = 0, lost = 0, rtt = 0, jitter = 0;
    try { (await this.pc.getStats()).forEach((r: Record<string, unknown>) => {
      if (r.type === 'inbound-rtp' && r.kind === 'audio') { packets = Number(r.packetsReceived ?? 0); lost = Number(r.packetsLost ?? 0); jitter = Number(r.jitter ?? 0); }
      if (r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded') rtt = Number(r.currentRoundTripTime ?? 0);
    }); } catch { return; }
    const dp = packets - this.lost.packets, dl = Math.max(0, lost - this.lost.lost); this.lost = { packets, lost };
    const bad = rtt > 0.7 || jitter > 0.09 || (dp + dl > 20 && dl / (dp + dl) > 0.08);
    this.weakN = bad ? Math.min(4, this.weakN + 1) : Math.max(0, this.weakN - 1);
    if (this.state === 'da' && this.weakN >= 2) this.set('schwach'); else if (this.state === 'schwach' && this.weakN === 0) this.set('da');
  }
  close(): void { if (this.closed) return; this.closed = true; this.reset(); }
}
const KINDS: MediaKind[] = ['audio', 'video', 'screen'];
const connection = () => (navigator as Navigator & { connection?: EventTarget & { type?: string } }).connection;
const plain = (d: RTCSessionDescription | null): RTCSessionDescriptionInit | null => d && { type: d.type, sdp: d.sdp };
async function ownFingerprint(cert: RTCCertificate): Promise<string> {
  const f = (cert as RTCCertificate & { getFingerprints?: () => { algorithm: string; value: string }[] }).getFingerprints?.().find((x) => x.algorithm === 'sha-256');
  if (f?.value) return 'sha-256 ' + f.value.toUpperCase();
  const pc = new RTCPeerConnection({ certificates: [cert] }); // Browser ohne getFingerprints: aus einem Probe-Angebot lesen
  try { pc.createDataChannel('x'); return fingerprintOf((await pc.createOffer()).sdp) ?? ''; } finally { pc.close(); }
}

export class Room {
  phase: Phase = 'connecting';
  people: Seat[];
  knocks: Knock[] = [];
  relayState: RelayState = { link: 'connecting', role: null, here: [], waiting: [], ice: [], skew: 0 };
  private version: number;
  private peers = new Map<string, Peer>();
  private sealer: Sealer;
  private certP: Promise<RTCCertificate> | null = null;
  private timers: ReturnType<typeof setInterval>[] = [];
  private mic: MediaStreamTrack | null = null; private video: MediaStreamTrack | null = null; private screen: MediaStreamTrack | null = null;
  private clones = new Map<string, MediaStreamTrack>();
  private voice: { open: boolean; only: string | null } = { open: true, only: null };
  private seqs = new Map<string, Promise<unknown>>();
  private denied = new Set<string>();
  private tired = 0; private beatAt = 0; private fresh = 0;
  private asked = 0;
  private host_: PeerHost;
  readonly isHost: boolean;

  constructor(private o: RoomOptions) {
    this.isHost = o.host;
    this.people = o.people ?? [{ id: o.me.id, pub: o.me.pub, name: cleanName(o.name) }];
    this.version = o.version ?? 1;
    this.sealer = new Sealer(o.keys, o.me, () => this.now());
    this.host_ = {
      me: o.me, keys: o.keys, ice: () => this.relayState.ice,
      cert: () => this.certP ??= RTCPeerConnection.generateCertificate({ name: 'ECDSA', namedCurve: 'P-256' } as AlgorithmIdentifier),
      signal: (to, m) => this.signal(to, m), tracks: (id) => ({ audio: this.clone(id), video: this.video, screen: this.screen }),
      reachable: (id) => this.relayState.link === 'open' && this.relayState.here.some((c) => c.id === id),
      others: () => Math.max(1, this.present().length - 1), tired: () => this.tired, ev: o.events, gone: (id) => this.gone(id),
    };
  }
  get id(): string { return this.o.me.id; }
  get name(): string { return cleanName(this.o.name); }
  get link(): string { return encodeSecret(this.o.secret); }
  /** Raum-ID, damit Klingeln und Aufhören zusammenfinden */
  get roomId(): string { return this.o.keys.room; }
  now(): number { return Date.now() + this.relayState.skew; }
  /** Personen, die gerade wirklich da sind (oder deren Leitung noch steht) */
  present(): Seat[] { return this.people.filter((p) => p.id === this.id || this.relayState.here.some((c) => c.id === p.id) || ['da', 'schwach'].includes(this.linkOf(p.id))); }
  linkOf(id: string): LinkState { return this.peers.get(id)?.state ?? 'kommt'; }

  start(): void {
    const r = this.o.relay;
    r.onState = (s) => this.relayed(s);
    r.onMessage = (from, ct) => { this.seqs.set(from, (this.seqs.get(from) ?? Promise.resolve()).then(() => this.incoming(from, ct)).catch(() => { /* nicht für uns oder verändert: still verwerfen */ })); };
    r.join();
    this.beatAt = Date.now();
    this.timers.push(setInterval(() => { this.breathe(); if (this.newWay && this.relayState.link === 'open') { this.newWay = false; for (const p of this.peers.values()) p.restart(); } for (const p of this.peers.values()) p.tick(); if (this.phase === 'waiting') void this.knock(); }, 2000));
    this.timers.push(setInterval(() => { for (const p of this.peers.values()) void p.measure(); }, 3000));
    this.timers.push(setInterval(() => r.refreshIce(), 25 * 60_000));
    addEventListener('online', this.online); connection()?.addEventListener('change', this.netChanged);
  }
  /* Kommt der eigene Takt ständig zu spät, ist das Gerät überlastet: Bild schrittweise sparen, nach einer ruhigen Minute wieder mehr */
  private breathe(): void {
    const t = Date.now(), late = t - this.beatAt - 2000; this.beatAt = t;
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return; // im Hintergrund bremst der Browser selbst
    const was = this.tired;
    if (late > 500) { this.fresh = 0; this.tired = Math.min(EASE.length - 1, this.tired + 1); } else if (late < 150 && ++this.fresh > 30) { this.fresh = 0; this.tired = Math.max(0, this.tired - 1); }
    if (was !== this.tired) for (const p of this.peers.values()) p.tune();
  }
  /* Netz gewechselt (WLAN → Mobilfunk): alle Leitungen suchen sich einen neuen Weg, sobald der Vermittler wieder da ist */
  private newWay = false;
  private netType = connection()?.type;
  private online = () => { this.newWay = true; };
  private netChanged = () => { const t = connection()?.type; if (t !== this.netType) { this.netType = t; this.newWay = true; } }; // „change“ kommt auch bei bloßen Messwerten

  private relayed(s: RelayState): void {
    const was = this.relayState; this.relayState = s; this.o.events.onRelay?.(s);
    if (this.phase === 'ended') return;
    if (s.link === 'closed') { this.end(s.end === 'removed' ? (this.phase === 'seated' ? 'removed' : 'denied') : s.end === 'full' ? 'full' : s.end === 'no_session' || s.end === 'limit' ? 'no_session' : s.end === 'replaced' ? 'replaced' : s.end === 'expired' ? 'expired' : 'no_room'); return; }
    if (this.isHost) {
      if (s.role === 'host') this.setPhase('seated');
      /* Wer schon auf der Liste steht (neu geladen, Server neu gestartet), braucht nicht noch einmal zu fragen */
      for (const w of s.waiting) if (this.people.some((p) => p.id === w.id)) this.o.relay.admit(w.id);
      const before = this.knocks.length;
      this.knocks = this.knocks.filter((k) => s.waiting.some((w) => w.id === k.id));
      if (before !== this.knocks.length) this.o.events.onKnocks?.(this.knocks);
      for (const h of s.here) if (h.id !== this.id && !was.here.some((x) => x.id === h.id)) void this.sendList(h.id);
    } else if (s.role === 'waiting' && this.phase !== 'seated') { this.setPhase('waiting'); void this.knock(); }
    else if (s.role === 'seated' && this.people.some((p) => p.id === this.id) && this.people.length > 1) this.setPhase('seated');
    this.reconcile();
  }
  private setPhase(p: Phase, reason?: EndReason): void { if (this.phase !== p) { this.phase = p; this.o.events.onPhase?.(p, reason); } }

  /* ---------- Einlass ---------- */
  private async knock(): Promise<void> {
    if (Date.now() - this.asked < 3500) return;
    if (!this.relayState.here.some((c) => c.id === this.o.secret.host)) return;
    this.asked = Date.now();
    await this.signal(this.o.secret.host, { k: 'klopf', name: this.name, ...(this.o.pass ? { pass: this.o.pass } : {}) });
  }
  admit(id: string, name?: string): void {
    const w = this.relayState.waiting.find((x) => x.id === id), k = this.knocks.find((x) => x.id === id);
    if (!this.isHost || !w || (!k && !name) || this.people.some((p) => p.id === id)) return;
    const here = new Set(this.present().map((p) => p.id));
    while (this.people.length >= SEATS) { const i = this.people.findIndex((p) => !here.has(p.id)); if (i < 0) return; this.gone(this.people[i]!.id); }
    this.people = [...this.people, { id, pub: w.pub, name: name ?? k!.name }]; this.version++;
    this.knocks = this.knocks.filter((x) => x.id !== id);
    this.o.relay.admit(id);
    void this.sendList(); this.o.events.onKnocks?.(this.knocks); this.o.events.onPeople?.(); this.reconcile();
  }
  deny(id: string): void { if (!this.isHost) return; this.denied.add(id); this.o.relay.remove(id); this.knocks = this.knocks.filter((x) => x.id !== id); this.o.events.onKnocks?.(this.knocks); }
  /** Vom Tisch bitten: alle trennen die Verbindung zu dieser Person */
  dismiss(id: string): void { if (!this.isHost || id === this.id) return; this.denied.add(id); this.o.relay.remove(id); this.gone(id); }
  private async sendList(only?: string): Promise<void> {
    const m = { k: 'liste', v: this.version, people: this.people };
    for (const p of this.people) if (p.id !== this.id && (!only || p.id === only)) await this.signal(p.id, m);
  }
  private takeList(m: Record<string, unknown>): void {
    const v = Number(m.v);
    if (!Array.isArray(m.people) || !(v >= this.version)) return; // auch nach dem Neuladen nie eine ältere Gästeliste
    const list: Seat[] = [];
    for (const p of (m.people as Seat[]).slice(0, SEATS)) if (typeof p?.id === 'string' && typeof p.pub === 'string') list.push({ id: p.id.slice(0, 40), pub: p.pub.slice(0, 120), name: cleanName(p.name) || 'Gast' });
    if (!list.some((p) => p.id === this.id)) { if (this.phase === 'seated') this.end('removed'); return; }
    const out = this.people.filter((p) => !list.some((q) => q.id === p.id));
    this.people = list; this.version = v;
    for (const p of out) { this.drop(p.id); this.o.events.onGone?.(p.id); }
    this.setPhase('seated'); this.o.events.onPeople?.(); this.reconcile();
  }

  /* ---------- Signale ---------- */
  private async signal(to: string, m: Record<string, unknown>): Promise<boolean> {
    const c = this.people.find((p) => p.id === to) ?? [...this.relayState.here, ...this.relayState.waiting].find((p) => p.id === to);
    if (!c || this.phase === 'ended') return false;
    return this.o.relay.send(to, await this.sealer.seal(c, m));
  }
  private async incoming(from: string, ct: string): Promise<void> {
    const c = this.people.find((p) => p.id === from) ?? [...this.relayState.here, ...this.relayState.waiting].find((p) => p.id === from);
    if (!c) return;
    const m = await this.sealer.open(c, ct) as Record<string, unknown>;
    if (!m || typeof m !== 'object' || this.phase === 'ended') return;
    if (m.k === 'liste') { if (from === this.o.secret.host && !this.isHost) this.takeList(m); return; } // nur der Gastgeber aus dem Link bestimmt, wer sitzt
    if (m.k === 'klopf') {
      if (!this.isHost || this.denied.has(from)) return;
      if (this.people.some((p) => p.id === from)) { this.o.relay.admit(from); void this.sendList(from); return; }
      const pass = typeof m.pass === 'string' ? m.pass.slice(0, 40) : undefined, known = pass ? this.o.acceptPass?.(pass) ?? null : null;
      const k: Knock = { id: from, name: cleanName(m.name) || 'Gast', ...(pass ? { pass } : {}) };
      if (known) { this.knocks = [...this.knocks.filter((x) => x.id !== from), k]; this.admit(from, known); return; }
      if (!this.knocks.some((x) => x.id === from && x.name === k.name)) { this.knocks = [...this.knocks.filter((x) => x.id !== from), k]; this.o.events.onKnocks?.(this.knocks); }
      return;
    }
    if (this.phase !== 'seated' || !this.people.some((p) => p.id === from)) return;
    this.peer(from).receive(m);
  }

  /* ---------- Verbindungen ---------- */
  private peer(id: string): Peer { let p = this.peers.get(id); if (!p) { p = new Peer(this.host_, id); this.peers.set(id, p); } return p; }
  private reconcile(): void {
    if (this.phase !== 'seated') return;
    for (const p of this.people) if (p.id !== this.id && !this.peers.has(p.id) && this.host_.reachable(p.id)) this.peer(p.id);
    for (const p of this.peers.values()) p.tune();
    this.o.events.onPeople?.();
  }
  private drop(id: string): void { this.peers.get(id)?.close(); this.peers.delete(id); this.clones.get(id)?.stop(); this.clones.delete(id); if (this.voice.only === id) this.applyVoice(); }
  private gone(id: string): void {
    this.drop(id);
    if (!this.people.some((p) => p.id === id)) return;
    this.people = this.people.filter((p) => p.id !== id);
    if (this.isHost) { this.version++; void this.sendList(); }
    this.o.events.onGone?.(id); this.o.events.onPeople?.(); for (const p of this.peers.values()) p.tune();
  }

  /* ---------- Ton und Bild ----------
     Jede Verbindung bekommt eine EIGENE Kopie der Mikrofonspur. Flüstern schaltet die Kopien für alle anderen ab;
     eine abgeschaltete Spur liefert laut WebRTC-Standard Stille. Neue Verbindungen starten nach derselben Regel. */
  private allowed(id: string): boolean { return this.voice.open && (this.voice.only === null || this.voice.only === id); }
  private clone(id: string): MediaStreamTrack | null {
    if (!this.mic) return null;
    let c = this.clones.get(id);
    if (!c) { c = this.mic.clone(); this.clones.set(id, c); }
    c.enabled = this.allowed(id);
    return c;
  }
  private applyVoice(): void { for (const [id, c] of this.clones) c.enabled = this.allowed(id); }
  /** open = Mikro an; only = nur diese Person hört mich. Bleibt auch dann still für alle anderen, wenn sie kurz weg ist. */
  setVoice(open: boolean, only: string | null): void { this.voice = { open, only }; this.applyVoice(); }
  setMic(t: MediaStreamTrack | null): void { const old = [...this.clones.values()]; this.clones.clear(); this.mic = t; for (const p of this.peers.values()) p.syncTracks(); for (const c of old) c.stop(); }
  setVideo(t: MediaStreamTrack | null): void { this.video = t; for (const p of this.peers.values()) { p.syncTracks(); p.tune(); } }
  setScreen(t: MediaStreamTrack | null): void { this.screen = t; for (const p of this.peers.values()) { p.syncTracks(); p.tune(); } }

  /* ---------- Tischdaten ---------- */
  sendTo(id: string, m: unknown): boolean { return this.peers.get(id)?.data(m) ?? false; }
  broadcast(m: unknown): void { for (const p of this.peers.values()) p.data(m); }

  async save(): Promise<SavedRoom> { return { v: 1, at: Date.now(), host: this.isHost, secret: this.link, jwk: await exportIdentity(this.o.me), seat: this.o.seat, name: this.name, people: this.people, version: this.version }; }
  leave(): void { if (this.phase === 'ended') return; this.broadcast({ k: 'bye' }); this.end('left'); }
  private end(reason: EndReason): void {
    if (this.phase === 'ended') return;
    this.setPhase('ended', reason);
    for (const t of this.timers) clearInterval(t);
    removeEventListener('online', this.online); connection()?.removeEventListener('change', this.netChanged);
    this.setVoice(false, null); this.o.relay.close();
    const ps = [...this.peers.values()]; this.peers.clear();
    setTimeout(() => { for (const p of ps) p.close(); }, reason === 'left' ? 200 : 0); // „bye“ noch hinauslassen
    for (const c of this.clones.values()) c.stop(); this.clones.clear();
    this.mic = this.video = this.screen = null;
  }
}
