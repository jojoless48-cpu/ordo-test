/** Kunststimmen am Tisch: Sägezahn durch Formantfilter, keine Aufnahmen. Läuft nur nach Antippen und nur in Kapitel 5. */
import { hoere, setze, w } from './zustand';
const STIMME = [{ f: 205, t: 1, k: 1.12 }, { f: 98, t: 0.85, k: 0.9 }, { f: 232, t: 1.15, k: 1.18 }, { f: 128, t: 1, k: 0.98 }];
const VOKAL = [[730, 1090], [530, 1840], [300, 2200], [570, 840], [320, 870]];
let ctx: AudioContext | undefined, uhr = 0, dran = 0;
let kanal: { laut: GainNode; ort: StereoPannerNode }[] = [], rauschen: AudioBuffer;
const lautstaerke = (i: number) => (w.fluestern ? (i === w.wahl ? 0.5 : 0) : 0.05 + 0.95 * w.naehe[i] ** 1.7);
function mische() { if (!ctx) return; kanal.forEach((k, i) => { k.laut.gain.setTargetAtTime(lautstaerke(i), ctx!.currentTime, 0.06); k.ort.pan.setTargetAtTime((i < 2 ? -1 : 1) * (0.75 - 0.35 * w.naehe[i]), ctx!.currentTime, 0.06); }); }
function silbe(i: number, t: number, d: number, frage: number) {
  const c = ctx!, s = STIMME[i], v = VOKAL[Math.floor(Math.random() * 5)], h = c.createGain(), fl = w.fluestern && i === w.wahl;
  h.gain.setValueAtTime(0, t); h.gain.linearRampToValueAtTime(fl ? 0.5 : 0.32, t + 0.03); h.gain.setTargetAtTime(0, t + d * 0.6, d * 0.16); h.connect(kanal[i].laut);
  const q = fl ? c.createBufferSource() : c.createOscillator();
  if (q instanceof OscillatorNode) { q.type = 'sawtooth'; q.frequency.setValueAtTime(s.f * (0.94 + Math.random() * 0.16), t); q.frequency.linearRampToValueAtTime(s.f * (0.92 + frage * 0.35), t + d); } else { q.buffer = rauschen; q.loop = true; }
  v.forEach((f, n) => { const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f * s.k; b.Q.value = 7; const g = c.createGain(); g.gain.value = n ? 0.5 : 1; q.connect(b).connect(g).connect(h); });
  q.start(t); q.stop(t + d + 0.3);
}
function satz() {
  if (!ctx || !w.ton) return;
  if (w.fluestern) dran = w.wahl; else dran = (dran + 1 + Math.floor(Math.random() * 3)) % 4;
  const n = 5 + Math.floor(Math.random() * 6), frage = Math.random() > 0.7 ? 1 : 0; let t = ctx.currentTime + 0.05; const los = t;
  for (let k = 0; k < n; k++) { const d = (0.1 + Math.random() * 0.12) / STIMME[dran].t; silbe(dran, t, d, k === n - 1 ? frage : 0); t += d + (Math.random() > 0.8 ? 0.14 : 0.025); }
  setze('spricht', dran); clearTimeout(uhr);
  uhr = window.setTimeout(() => { setze('spricht', -1); uhr = window.setTimeout(satz, 260); }, (t - los) * 1000 + 80);
}
export function tonAn() {
  if (!ctx) {
    ctx = new AudioContext(); const m = ctx.createDynamicsCompressor(), g = ctx.createGain(); g.gain.value = 0.55; g.connect(m).connect(ctx.destination);
    rauschen = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = rauschen.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    kanal = STIMME.map(() => { const laut = ctx!.createGain(), ort = ctx!.createStereoPanner(); laut.gain.value = 0; laut.connect(ort).connect(g); return { laut, ort }; });
  }
  void ctx.resume(); setze('ton', true); mische(); clearTimeout(uhr); satz();
}
export function tonAus() { clearTimeout(uhr); setze('ton', false); setze('spricht', -1); void ctx?.suspend(); }
hoere('naehe', mische); hoere('wahl', mische); hoere('fluestern', () => { mische(); if (w.ton) { clearTimeout(uhr); uhr = window.setTimeout(satz, 60); } });
hoere('kapitel', (k) => { if (k !== 6 && w.ton) tonAus(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && w.ton) tonAus(); });
