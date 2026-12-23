/* Der Gesprächsfaden: genau eine Schnur. Sie kommt von der Spule, liegt an der Tischkante entlang und legt sich als Schlinge um
   die Person, die gerade spricht oder dran ist; beim Flüstern um beide. Von der Stimme laufen kleine Wellen weg, und je länger
   geredet wird, desto loser liegt sie. Ist es still, steht sie still und es wird nichts gezeichnet. */
import { LUFT, stelle, umfang, type P2 } from './anordnung.js';

/** Schlinge an der Stelle u, r = Halbmesser, w = wie weit sie schon herumliegt (0…1) */
export interface Schlinge { u: number; r: number; w: number; pegel: number }
export interface Lage { bahn: P2[]; /** Anfang (Spule) und Länge als Anteil der Bahn */ von: number; lang: number; orte: Map<string, { u: number; d: number }>; /** hier halten Knoten die Schnur fest */ fest: number[] }

/** Punkte der Schnur, reine Rechnung */
export function schnur(bahn: P2[], von: number, lang: number, schlingen: Schlinge[], t = 0, lose = 0, fest: number[] = []): P2[] {
  const U = umfang(bahn), n = Math.max(12, Math.round(U * lang / 9)), ab = (u: number) => ((u - von) % 1 + 1) % 1, l = schlingen.filter((s) => s.w > 0.02 && ab(s.u) < lang).sort((a, b) => ab(a.u) - ab(b.u)), out: P2[] = [];
  const haelt = [...l.map((s) => ab(s.u)), ...fest.map(ab), 0, lang], punkt = (v: number) => {
    const s = stelle(bahn, von + v); let off = 0, nah = 1; for (const f of haelt) nah = Math.min(nah, Math.abs(f - v) * U / 60);
    off += lose * nah * Math.sin(v * U / 58);
    for (const x of schlingen) if (x.pegel > 0.01) { let d = Math.abs(ab(x.u) - v); d = Math.min(d, 1 - d) * U; off += nah * Math.min(11, U / 180) * x.pegel * Math.min(1, d / 40) * Math.exp(-d / 210) * Math.sin(d / 19 - t / 105); }
    return { x: s.x + s.nx * off, y: s.y + s.ny * off };
  };
  let k = 0;
  for (let i = 0; i <= n; i++) {
    const v = lang * i / n;
    for (; k < l.length && ab(l[k]!.u) <= v; k++) { // die Schlinge berührt die Bahn an ihrem Fuß, darum gibt es keinen Knick
      const s = l[k]!, f = stelle(bahn, s.u), r = s.r * s.w, cx = f.x + f.nx * r, cy = f.y + f.ny * r, m = Math.max(10, Math.round(r / 2.2));
      for (let j = 0; j <= m; j++) { const w = 2 * Math.PI * j / m; out.push({ x: cx + r * (f.tx * Math.sin(w) - f.nx * Math.cos(w)), y: cy + r * (f.ty * Math.sin(w) - f.ny * Math.cos(w)) }); }
    }
    if (!l.some((s) => Math.abs(ab(s.u) - v) * U < 5)) out.push(punkt(v));
  }
  return out;
}
const f1 = (v: number) => v.toFixed(1);
export function pfad(p: P2[]): string {
  if (p.length < 2) return ''; let d = `M${f1(p[0]!.x)} ${f1(p[0]!.y)}`;
  for (let i = 1; i < p.length - 1; i++) { const a = p[i]!, b = p[i + 1]!; d += `Q${f1(a.x)} ${f1(a.y)} ${f1((a.x + b.x) / 2)} ${f1((a.y + b.y) / 2)}`; }
  const l = p[p.length - 1]!; return d + `L${f1(l.x)} ${f1(l.y)}`;
}
const NS = 'http://www.w3.org/2000/svg';
/** Schatten, Schnur und Drehung: dreimal derselbe Weg */
export function schnurBild(): { svg: SVGSVGElement; setze: (d: string) => void } {
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'faden'); svg.setAttribute('aria-hidden', 'true');
  const l = ['faden-schatten', 'faden-linie', 'faden-drall'].map((c) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('class', c); return p; }); svg.append(...l);
  return { svg, setze: (d) => { for (const p of l) p.setAttribute('d', d); } };
}

const calm = matchMedia('(prefers-reduced-motion: reduce)');
export class Thread {
  readonly svg: SVGSVGElement;
  private bild = schnurBild();
  private ziel: Lage | null = null; private jetzt: Lage | null = null;
  private um = new Set<string>(); private w = new Map<string, number>(); private laut = new Map<string, number>(); private amp = new Map<string, number>();
  private raf = 0; private pause = 0; private last = 0;
  /** gesprochene Sekunden, bestimmt, wie lose die Schnur liegt */
  talk = 0;
  constructor() { this.svg = this.bild.svg; }

  layout(l: Lage): void {
    const alt = this.jetzt; this.ziel = l;
    this.jetzt = alt && !calm.matches && alt.bahn.length === l.bahn.length ? { ...l, von: alt.von, lang: alt.lang, bahn: alt.bahn, orte: new Map([...l.orte].map(([id, o]) => [id, { ...(alt.orte.get(id) ?? o) }])) } : { ...l, bahn: l.bahn.map((p) => ({ ...p })), orte: new Map([...l.orte].map(([id, o]) => [id, { ...o }])) };
    this.kick();
  }
  /** um wen die Schnur liegt */
  um_(ids: string[]): void { if (ids.length === this.um.size && ids.every((i) => this.um.has(i))) return; this.um = new Set(ids); this.kick(); }
  level(id: string, v: number): void { const x = calm.matches ? 0 : v; if ((this.laut.get(id) ?? 0) === x) return; this.laut.set(id, x); if (x > 0) this.kick(); }
  private kick(): void { if (!this.raf) { this.last = performance.now() - 34; this.raf = requestAnimationFrame(this.frame); } }
  stop(): void { cancelAnimationFrame(this.raf); this.raf = -1; }

  private frame = (t: number): void => {
    this.raf = 0;
    if (t - this.last < this.pause) { this.raf = requestAnimationFrame(this.frame); return; } // 30 Bilder je Sekunde genügen einer Schnur; auf müden Geräten weniger
    const z = this.ziel, j = this.jetzt; if (!z || !j) return;
    const dt = Math.min(400, t - this.last); this.pause = t - this.last > 90 ? 100 : 28; this.last = t;
    let busy = false; const k = calm.matches ? 1 : 1 - Math.exp(-dt / 95), zu = (a: number, b: number, eps: number) => { if (Math.abs(b - a) < eps) return b; busy = true; return a + (b - a) * k; }, rund = (a: number, b: number) => { const d = ((b - a) % 1 + 1.5) % 1 - 0.5; return zu(a, a + d, 0.0008); };
    j.bahn = j.bahn.map((p, i) => ({ x: zu(p.x, z.bahn[i]!.x, 0.3), y: zu(p.y, z.bahn[i]!.y, 0.3) }));
    j.von = rund(j.von, z.von); j.lang = zu(j.lang, z.lang, 0.002);
    for (const [id, o] of j.orte) { const g = z.orte.get(id)!; o.u = rund(o.u, g.u); o.d = zu(o.d, g.d, 0.4); }
    const l: Schlinge[] = [];
    for (const [id, o] of j.orte) {
      const w = zu(this.w.get(id) ?? 0, this.um.has(id) ? 1 : 0, 0.012), v = this.laut.get(id) ?? 0, a = this.amp.get(id) ?? 0, b = a + (v - a) * (1 - Math.exp(-dt / (v > a ? 60 : 260)));
      this.w.set(id, w); this.amp.set(id, b > 0.01 ? b : 0); if (b > 0.01) busy = true; if (w > 0 || b > 0.01) l.push({ u: o.u, r: o.d / 2 + LUFT, w, pegel: b > 0.01 ? b : 0 });
    }
    this.bild.setze(pfad(schnur(j.bahn, j.von, j.lang, l, t, 1.5 + 5 * (1 - Math.exp(-this.talk / 300)), z.fest)));
    if (busy && this.raf === 0) this.raf = requestAnimationFrame(this.frame);
  };
}
