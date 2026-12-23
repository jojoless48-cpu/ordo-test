/* Mikrofon, Kamera, Bildschirm: holen, wechseln, wirklich freigeben. Ohne Gerät darf man trotzdem am Tisch sitzen. */
import { h } from './dom.js';
import { Sound } from './klang.js';
export type Trouble = 'verweigert' | 'fehlt' | 'belegt' | null;
const AUDIO: MediaTrackConstraints = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
const VIDEO: MediaTrackConstraints = { width: { ideal: 960 }, height: { ideal: 540 }, frameRate: { ideal: 24, max: 30 }, facingMode: 'user' };
const why = (e: unknown): Trouble => { const n = (e as { name?: string })?.name; return n === 'NotAllowedError' || n === 'SecurityError' ? 'verweigert' : n === 'NotFoundError' || n === 'OverconstrainedError' ? 'fehlt' : 'belegt'; };

/** Gewählte Geräte merkt sich nur dieser Browser */
const PICK = 'ordo-geraete';
export interface Pick { mic?: string; cam?: string; out?: string }
export const picked = (): Pick => { try { return JSON.parse(localStorage.getItem(PICK) ?? '{}') as Pick; } catch { return {}; } };
const keep = (p: Pick) => { try { localStorage.setItem(PICK, JSON.stringify(p)); } catch { /* gilt dann nur bis zum Gehen */ } };
const micWish = (): MediaTrackConstraints => { const id = picked().mic; return id ? { ...AUDIO, deviceId: { ideal: id } } : AUDIO; };
const camWish = (): MediaTrackConstraints => { const id = picked().cam; if (!id) return VIDEO; const { facingMode: _f, ...v } = VIDEO; return { ...v, deviceId: { ideal: id } }; };

export class Devices {
  mic: MediaStreamTrack | null = null; cam: MediaStreamTrack | null = null; screen: MediaStreamTrack | null = null;
  micTrouble: Trouble = null; camTrouble: Trouble = null;
  onMic: (t: MediaStreamTrack | null) => void = () => {};
  onCam: (t: MediaStreamTrack | null) => void = () => {};
  onScreen: (t: MediaStreamTrack | null) => void = () => {};
  private closed = false; private group = ''; private t: ReturnType<typeof setTimeout> | undefined; private turn = { mic: 0, cam: 0 };

  constructor() { navigator.mediaDevices?.addEventListener('devicechange', this.changed); }

  /** Beides in einer Frage; klappt das nicht, einzeln, damit eine verweigerte Kamera nicht auch den Ton kostet */
  async take(audio: boolean, video: boolean): Promise<void> {
    const md = navigator.mediaDevices;
    if (!md?.getUserMedia) { this.micTrouble = this.camTrouble = 'fehlt'; return; }
    if (audio && video) {
      const a = ++this.turn.mic, v = ++this.turn.cam;
      try { const s = await md.getUserMedia({ audio: micWish(), video: camWish() }); this.put('mic', a, s.getAudioTracks()[0]); this.put('cam', v, s.getVideoTracks()[0]); return; } catch { /* einzeln versuchen */ }
    }
    if (audio) await this.one('mic');
    if (video) await this.one('cam');
  }
  private async one(k: 'mic' | 'cam'): Promise<void> {
    const n = ++this.turn[k];
    try { const s = await navigator.mediaDevices.getUserMedia(k === 'mic' ? { audio: micWish() } : { video: camWish() }); this.put(k, n, s.getTracks()[0]); }
    catch (e) { if (n !== this.turn[k]) return; if (k === 'mic') this.micTrouble = why(e); else this.camTrouble = why(e); this.drop(k); }
  }
  private put(k: 'mic' | 'cam', turn: number, t: MediaStreamTrack | undefined): void {
    if (!t) return;
    if (this.closed || turn !== this.turn[k]) { t.stop(); return; } // inzwischen aufgestanden oder gegangen: sofort wieder freigeben
    const old = this[k]; this[k] = t;
    t.onended = () => { if (this[k] === t) { this.drop(k); if (!this.closed && k === 'mic') void this.one('mic'); } }; // z. B. Kopfhörer abgezogen
    if (k === 'mic') { this.micTrouble = null; void this.remember(); this.onMic(t); } else { this.camTrouble = null; t.contentHint = 'motion'; this.onCam(t); }
    old?.stop();
  }
  /** Gibt das Gerät wirklich frei (Lampe aus) */
  drop(k: 'mic' | 'cam'): void { this.turn[k]++; const t = this[k]; this[k] = null; if (t) { t.onended = null; t.stop(); } if (k === 'mic') this.onMic(null); else this.onCam(null); }

  private async standard(): Promise<string> {
    const l = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput');
    return (l.find((d) => d.deviceId === 'default') ?? l[0])?.groupId ?? '';
  }
  private async remember(): Promise<void> { try { this.group = await this.standard(); } catch { /* egal */ } }
  private changed = () => { clearTimeout(this.t); this.t = setTimeout(() => void this.follow(), 600); };
  async list(): Promise<{ mic: MediaDeviceInfo[]; cam: MediaDeviceInfo[]; out: MediaDeviceInfo[] }> {
    const l = (await navigator.mediaDevices?.enumerateDevices?.() ?? []).filter((d) => d.deviceId && d.deviceId !== 'communications'), of = (k: MediaDeviceKind) => l.filter((d) => d.kind === k);
    return { mic: of('audioinput'), cam: of('videoinput'), out: of('audiooutput') };
  }
  /** Anderes Gerät nehmen; läuft es gerade, sofort wechseln */
  async choose(k: 'mic' | 'cam', id: string): Promise<void> { keep({ ...picked(), [k]: id || undefined }); if (this[k]) await this.one(k); }
  chooseOut(id: string): void { keep({ ...picked(), out: id || undefined }); }

  /** Kopfhörer an- oder abgesteckt: dem Standard-Mikrofon des Geräts folgen */
  private async follow(): Promise<void> {
    if (this.closed) return;
    try { const g = await this.standard(); if (this.mic && !picked().mic && g && g !== this.group) await this.one('mic'); } catch { /* bleibt beim alten Gerät */ }
  }

  async share(): Promise<Trouble> {
    try {
      const s = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 10, max: 15 }, width: { max: 1920 }, height: { max: 1200 } }, audio: false });
      const t = s.getVideoTracks()[0]; if (!t) return 'fehlt';
      if (this.closed) { t.stop(); return null; }
      this.unshare(); t.contentHint = 'detail'; this.screen = t; t.onended = () => { if (this.screen === t) this.unshare(); }; this.onScreen(t);
      return null;
    } catch (e) { return why(e); }
  }
  unshare(): void { const t = this.screen; if (!t) return; this.screen = null; t.onended = null; t.stop(); this.onScreen(null); }
  close(): void { this.closed = true; clearTimeout(this.t); navigator.mediaDevices?.removeEventListener('devicechange', this.changed); this.unshare(); this.drop('mic'); this.drop('cam'); }
}

/** Auswahl für Mikrofon, Kamera und (wo der Browser es kann) Lautsprecher; gleich im Vorraum und am Tisch */
export async function deviceRows(dev: Devices, out: (id: string) => void, after: () => void = () => {}): Promise<HTMLElement[]> {
  const l = await dev.list(), now = picked();
  const row = (label: string, ds: MediaDeviceInfo[], cur: string | undefined, set: (id: string) => void) => { const s = h('select', { 'aria-label': label, on: { change: () => set(s.value) } }, h('option', { value: '' }, 'Wie im System eingestellt'), ...ds.filter((d) => d.deviceId !== 'default').map((d, i) => h('option', { value: d.deviceId }, d.label || `${label} ${i + 1}`))); s.value = cur && ds.some((d) => d.deviceId === cur) ? cur : ''; return h('label', { class: 'geraet' }, h('span', {}, label), s); };
  return [row('Mikrofon', l.mic, now.mic, (id) => void dev.choose('mic', id).then(after)), row('Kamera', l.cam, now.cam, (id) => void dev.choose('cam', id).then(after)),
    ...(Sound.canPick && l.out.length ? [row('Lautsprecher', l.out, now.out, (id) => { dev.chooseOut(id); out(id); })] : [])];
}
