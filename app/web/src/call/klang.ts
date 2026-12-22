/* Raumklang: Wer näher sitzt, ist lauter, und man hört, von welcher Seite jemand spricht.
   Entscheidung: WebAudio (Lautstärke + links/rechts), nicht <audio>.volume.
   - volume kennt keine Seite und lässt sich auf iPhones gar nicht setzen.
   - Echo: aktuelles Chrome und Firefox vergleichen mit der gesamten Ausgabe, Safari und Handys mit der des Systems; WebAudio ist darin
     enthalten. StereoPanner statt HRTF, weil Kopf-Filter das Signal stärker verändern (schlechter für Echo und Sprache).
   - Chrome liefert fernen Ton nur dann an WebAudio, wenn derselbe Stream zusätzlich an einem (stummen) <audio> hängt.
   Läuft WebAudio (noch) nicht, spielt dasselbe <audio> direkt: lieber ohne Raum als gar kein Ton. */
interface Voice { el: HTMLAudioElement; src: MediaStreamAudioSourceNode; an: AnalyserNode; gain: GainNode; pan: StereoPannerNode; track: MediaStreamTrack; target: number }

export const FLOOR = 0.4; // nie leiser: wer weit weg sitzt, bleibt verständlich
/** Lautstärke aus dem Abstand am Tisch (Durchmesser = 2). Zu zweit ist man sich ohnehin nah. */
export const loudness = (distance: number, persons: number): number => Math.min(1, Math.max(FLOOR, 1.25 - 0.42 * (persons <= 2 ? distance - 1 : distance)));
export const side = (dx: number): number => Math.max(-0.6, Math.min(0.6, dx * 0.55));

export class Sound {
  readonly ctx: AudioContext;
  private voices = new Map<string, Voice>();
  private own: { src: MediaStreamAudioSourceNode; an: AnalyserNode; track: MediaStreamTrack } | null = null;
  private buf = new Float32Array(512);
  /** true = Browser lässt noch keinen Ton zu, ein Druck genügt */
  onBlocked: (blocked: boolean) => void = () => {};
  private blocked = false;

  constructor() {
    this.ctx = new AudioContext({ latencyHint: 'interactive' });
    this.ctx.onstatechange = () => this.route();
    for (const e of ['pointerdown', 'keydown']) document.addEventListener(e, this.unlock, true);
  }
  unlock = (): void => { if (this.ctx.state !== 'running' && this.ctx.state !== 'closed') void this.ctx.resume().catch(() => {}); if (this.blocked) for (const v of this.voices.values()) void v.el.play().catch(() => {}); };

  add(id: string, track: MediaStreamTrack): void {
    this.remove(id);
    const stream = new MediaStream([track]), el = new Audio();
    el.srcObject = stream; el.autoplay = true;
    const src = this.ctx.createMediaStreamSource(stream), an = this.ctx.createAnalyser(), gain = this.ctx.createGain(), pan = this.ctx.createStereoPanner();
    an.fftSize = 512; gain.gain.value = 0.8;
    src.connect(an); src.connect(gain).connect(pan).connect(this.ctx.destination);
    this.voices.set(id, { el, src, an, gain, pan, track, target: 0.8 });
    this.route();
  }
  /** Ausgabe wählen, wo der Browser es kann (Chrome, Edge); sonst gilt das Gerät des Systems */
  static readonly canPick = typeof AudioContext !== 'undefined' && 'setSinkId' in AudioContext.prototype;
  async output(id: string): Promise<void> { try { await (this.ctx as AudioContext & { setSinkId?: (id: string) => Promise<void> }).setSinkId?.(id); } catch { /* Gerät weg: Standard bleibt */ } }
  /* Genau ein Weg ist hörbar: WebAudio, wenn es läuft, sonst das Element */
  private route(): void {
    const live = this.ctx.state === 'running';
    let waiting = 0, refused = 0; const all = [...this.voices.values()];
    const done = () => { if (--waiting <= 0) this.setBlocked(this.ctx.state !== 'running' && refused > 0); };
    for (const v of all) {
      v.el.muted = live; if (!live) try { v.el.volume = v.target; } catch { /* iPhone */ }
      waiting++;
      v.el.play().then(done, () => { refused++; done(); });
    }
    if (!all.length || live) this.setBlocked(false);
  }
  private setBlocked(b: boolean): void { if (b !== this.blocked) { this.blocked = b; this.onBlocked(b); } }

  place(id: string, level: number, pan: number): void {
    const v = this.voices.get(id); if (!v) return;
    const t = this.ctx.currentTime;
    if (Math.abs(v.target - level) > 0.005) { v.target = level; v.gain.gain.setTargetAtTime(level, t, 0.12); if (!v.el.muted) try { v.el.volume = level; } catch { /* iPhone */ } }
    v.pan.pan.setTargetAtTime(pan, t, 0.12);
  }
  private rms(an: AnalyserNode): number { an.getFloatTimeDomainData(this.buf); let s = 0; for (const x of this.buf) s += x * x; return Math.sqrt(s / this.buf.length); }
  /** Pegel 0…1, sprachgerecht gestaucht */
  level(id: string): number { const v = this.voices.get(id); return v ? shape(this.rms(v.an)) : 0; }
  setOwn(track: MediaStreamTrack | null): void {
    this.own?.src.disconnect(); this.own?.track.stop(); this.own = null;
    if (!track) return;
    const t = track.clone(), src = this.ctx.createMediaStreamSource(new MediaStream([t])), an = this.ctx.createAnalyser();
    an.fftSize = 512; src.connect(an); this.own = { src, an, track: t };
  }
  ownLevel(): number { return this.own ? shape(this.rms(this.own.an)) : 0; }
  remove(id: string): void { const v = this.voices.get(id); if (!v) return; this.voices.delete(id); v.src.disconnect(); v.gain.disconnect(); v.pan.disconnect(); v.el.pause(); v.el.srcObject = null; }
  close(): void {
    for (const e of ['pointerdown', 'keydown']) document.removeEventListener(e, this.unlock, true);
    this.onBlocked = () => {}; this.ctx.onstatechange = null;
    for (const id of [...this.voices.keys()]) this.remove(id); this.setOwn(null); void this.ctx.close().catch(() => {});
  }
}
const shape = (r: number): number => r < 0.004 ? 0 : Math.min(1, Math.sqrt(r) * 1.9);

/* Zwei kurze Töne wie ein Fingerknöchel auf Holz: jemand klopft an oder ruft. Eigener kleiner Tonweg, weil dann oft noch kein Tisch offen ist.
   Lässt der Browser noch keinen Ton zu, bleibt es bei der Anzeige. */
let bell: AudioContext | null = null;
export function chime(art: 'klopf' | 'zug'): void {
  try {
    bell ??= new AudioContext(); const c = bell; if (c.state === 'suspended') void c.resume().catch(() => {});
    const hit = (at: number, f: number, len: number, loud: number) => { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + 0.02 + at; o.type = 'sine'; o.frequency.setValueAtTime(f * 1.6, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.03); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(loud, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g).connect(c.destination); o.start(t); o.stop(t + len + 0.05); };
    if (art === 'klopf') { hit(0, 190, 0.12, 0.35); hit(0.17, 190, 0.12, 0.3); } else { hit(0, 392, 0.55, 0.22); hit(0.22, 523, 0.7, 0.2); }
  } catch { /* kein Ton verfügbar */ }
}
