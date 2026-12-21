/* ORDO Anrufe: eigenes System auf WebRTC.
   - Ton und Bild gehen direkt von Gerät zu Gerät, verschlüsselt (DTLS-SRTP). Der ORDO-Server ist nie im Medienweg.
     Ein TURN-Server reicht bei schwierigen Netzen nur verschlüsselte Pakete weiter und kann sie nicht lesen.
   - Der Verbindungsaufbau (Angebote, Netzwege, Schlüssel-Fingerabdrücke) ist mit dem Schlüssel der Fläche
     Ende-zu-Ende verschlüsselt. Der Server kann ihn weder lesen noch fälschen; ein Abhören durch „Dazwischenschalten“
     ist damit ausgeschlossen, solange niemand den Flächen-Schlüssel hat.
   - Sicherheitscode: beide Seiten sehen denselben kurzen Code aus den Schlüsseln der Verbindung und können ihn vergleichen.
   Gruppen: jeder mit jedem (bis etwa 6 Personen). Größere Runden brauchen später einen Verteiler (SFU) mit Ende-zu-Ende-Verschlüsselung. */
import type { OrdoClient } from './client.js';

export type CallSignal =
  | { k: 'ring'; call: string; video: boolean; name?: string }
  | { k: 'accept'; call: string }
  | { k: 'decline'; call: string }
  | { k: 'desc'; call: string; desc: RTCSessionDescriptionInit }
  | { k: 'cand'; call: string; cand: RTCIceCandidateInit | null }
  | { k: 'bye'; call: string };

export interface CallEvents {
  onRing?: (from: string, s: { call: string; video: boolean; name?: string }) => void;
  onTrack?: (peer: string, stream: MediaStream) => void;
  onState?: (peer: string, state: RTCPeerConnectionState | 'declined' | 'ended') => void;
}

interface Peer { pc: RTCPeerConnection; polite: boolean; makingOffer: boolean; ignoreOffer: boolean; queue: Promise<void> }

export class OrdoCall {
  readonly id: string;
  private peers = new Map<string, Peer>();
  private ice: RTCIceServer[] = [];
  private ended = false;
  constructor(private c: OrdoClient, readonly spaceId: string, private local: MediaStream, private ev: CallEvents = {}, id?: string) {
    this.id = id ?? crypto.randomUUID();
  }

  async init() { this.ice = await this.c.iceServers(); return this; }

  /* Jemanden anrufen: klingelt bei allen Geräten der Person; die Verbindung entsteht nach „Annehmen“. */
  async ring(userId: string, name?: string) {
    await this.c.sendSignal(this.spaceId, userId, { k: 'ring', call: this.id, video: this.local.getVideoTracks().length > 0, name } satisfies CallSignal);
  }
  /* Annehmen eines eingehenden Anrufs */
  async accept(from: string) {
    this.peer(from);
    await this.c.sendSignal(this.spaceId, from, { k: 'accept', call: this.id } satisfies CallSignal);
  }

  /* Eingehende, bereits entschlüsselte Signale (Reihenfolge pro Person bleibt erhalten) */
  handle(from: string, s: CallSignal) {
    if (this.ended || s.call !== this.id) return;
    if (s.k === 'accept') { this.peer(from); return; }
    if (s.k === 'decline') { this.ev.onState?.(from, 'declined'); return; }
    if (s.k === 'bye') { this.drop(from); this.ev.onState?.(from, 'ended'); return; }
    const p = this.peer(from);
    p.queue = p.queue.then(() => this.apply(from, p, s)).catch(() => { /* einzelnes kaputtes Signal bricht den Anruf nicht ab */ });
  }

  private async apply(from: string, p: Peer, s: CallSignal) {
    if (s.k === 'desc') {
      const offerCollision = s.desc.type === 'offer' && (p.makingOffer || p.pc.signalingState !== 'stable');
      p.ignoreOffer = !p.polite && offerCollision;
      if (p.ignoreOffer) return;
      await p.pc.setRemoteDescription(s.desc);
      if (s.desc.type === 'offer') { await p.pc.setLocalDescription(); await this.send(from, { k: 'desc', call: this.id, desc: p.pc.localDescription!.toJSON() }); }
    } else if (s.k === 'cand') {
      try { await p.pc.addIceCandidate(s.cand ?? undefined); } catch (e) { if (!p.ignoreOffer) throw e; }
    }
  }

  private peer(userId: string): Peer {
    let p = this.peers.get(userId);
    if (p) return p;
    const pc = new RTCPeerConnection({ iceServers: this.ice, bundlePolicy: 'max-bundle', rtcpMuxPolicy: 'require' });
    p = { pc, polite: (this.c.userId ?? '') > userId, makingOffer: false, ignoreOffer: false, queue: Promise.resolve() };
    this.peers.set(userId, p);
    const peer = p;
    for (const t of this.local.getTracks()) pc.addTrack(t, this.local);
    pc.onnegotiationneeded = async () => {
      try { peer.makingOffer = true; await pc.setLocalDescription(); await this.send(userId, { k: 'desc', call: this.id, desc: pc.localDescription!.toJSON() }); }
      catch { /* nächster Versuch beim nächsten Bedarf */ } finally { peer.makingOffer = false; }
    };
    pc.onicecandidate = (e) => { void this.send(userId, { k: 'cand', call: this.id, cand: e.candidate ? e.candidate.toJSON() : null }).catch(() => {}); };
    pc.ontrack = (e) => { const st = e.streams[0] ?? new MediaStream([e.track]); this.ev.onTrack?.(userId, st); };
    pc.onconnectionstatechange = () => this.ev.onState?.(userId, pc.connectionState);
    return p;
  }

  private send(to: string, s: CallSignal) { return this.c.sendSignal(this.spaceId, to, s); }

  /* Kurzer Sicherheitscode aus beiden DTLS-Fingerabdrücken; auf beiden Seiten gleich, wenn niemand dazwischen ist. */
  async safetyCode(userId: string): Promise<string | null> {
    const pc = this.peers.get(userId)?.pc;
    const fp = (sdp?: string) => (sdp ?? '').match(/a=fingerprint:\S+ ([0-9A-F:]+)/i)?.[1]?.toUpperCase();
    const a = fp(pc?.localDescription?.sdp), b = fp(pc?.remoteDescription?.sdp);
    if (!a || !b) return null;
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode([a, b].sort().join('|'))));
    return Array.from(h.slice(0, 3)).map((x) => String(x % 100).padStart(2, '0')).join(' ');
  }

  setMuted(kind: 'audio' | 'video', muted: boolean) { for (const t of this.local.getTracks()) if (t.kind === kind) t.enabled = !muted; }
  peersList() { return [...this.peers.keys()]; }
  state(userId: string) { return this.peers.get(userId)?.pc.connectionState ?? 'new'; }

  private drop(userId: string) { const p = this.peers.get(userId); if (!p) return; p.pc.close(); this.peers.delete(userId); }
  async hangup() {
    if (this.ended) return; this.ended = true;
    await Promise.all([...this.peers.keys()].map((u) => this.send(u, { k: 'bye', call: this.id }).catch(() => {})));
    for (const u of [...this.peers.keys()]) this.drop(u);
  }
}

/* Verteilt eingehende Signale an den richtigen Anruf und meldet neue Anrufe. In OrdoClient.connect einhängen. */
export class CallRouter {
  calls = new Map<string, OrdoCall>();
  constructor(private c: OrdoClient, private onIncoming: (from: string, space: string, s: { call: string; video: boolean; name?: string }) => void) {}
  async route(e: { type: string; space?: string; from?: string; ct?: string }) {
    if (e.type !== 'signal' || !e.space || !e.from || !e.ct) return;
    let s: CallSignal;
    try { s = await this.c.openSignal({ space: e.space, from: e.from, ct: e.ct }) as CallSignal; } catch { return; }
    if (!s || typeof s !== 'object' || typeof (s as { call?: unknown }).call !== 'string') return;
    const call = this.calls.get(s.call);
    if (call) call.handle(e.from, s);
    else if (s.k === 'ring') this.onIncoming(e.from, e.space, s);
  }
  add(call: OrdoCall) { this.calls.set(call.id, call); return call; }
}
