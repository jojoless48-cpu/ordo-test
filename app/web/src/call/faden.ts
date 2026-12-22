/* Der Gesprächsfaden: liegt lose zwischen allen am Tisch. Er schlägt Wellen, solange jemand spricht, ausgehend von
   der Stimme, und bekommt mit der Zeit mehr Lose, je länger gesprochen wird. Ist es still, steht er still und
   es wird nichts gezeichnet. */
/** Mitte und Halbmesser einer Person; der Faden kommt an ihrem Rand heraus */
export interface Anchor { id: string; x: number; y: number; r: number; level: number }
interface P { x: number; y: number }
const NS = 'http://www.w3.org/2000/svg', STEP = 7;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

export class Thread {
  readonly svg: SVGSVGElement;
  private line: SVGPathElement; private secret: SVGPathElement;
  private now: Anchor[] = []; private goal: Anchor[] = [];
  private amp = new Map<string, number>();
  private pts: P[] = [];
  private raf = 0; private pause = 0; private t0 = performance.now(); private last = 0;
  private center: P = { x: 0, y: 0 };
  private whisper: [string, string] | null = null;
  /** gesprochene Sekunden, bestimmt die Lose */
  talk = 0;
  onDraw: () => void = () => {};
  private n = 0; private total = 1; private at: number[] = [];

  constructor() {
    this.svg = document.createElementNS(NS, 'svg'); this.svg.setAttribute('class', 'faden'); this.svg.setAttribute('aria-hidden', 'true');
    this.line = document.createElementNS(NS, 'path'); this.secret = document.createElementNS(NS, 'path');
    this.line.setAttribute('class', 'faden-linie'); this.secret.setAttribute('class', 'faden-geheim');
    this.svg.append(this.line, this.secret);
  }
  layout(a: Anchor[], center: P): void {
    this.center = center;
    this.goal = a.map((x) => ({ ...x }));
    this.now = a.map((x) => { const o = this.now.find((n) => n.id === x.id); return o && !calm.matches ? { ...x, x: o.x, y: o.y } : { ...x }; });
    this.kick();
  }
  /** Anzahl Knoten; an ihnen hält der Faden still, damit man sie auch im Gespräch treffen kann */
  setKnots(n: number): void { if (n !== this.n) { this.n = n; this.kick(); } }
  private spot(i: number): number { return (0.09 + i * Math.min(0.1, 0.84 / Math.max(1, this.n))) % 1; }
  setWhisper(w: [string, string] | null): void { this.whisper = w; this.kick(); }
  level(id: string, v: number): void { const g = this.goal.find((x) => x.id === id); if (!g) return; g.level = calm.matches ? 0 : v; if (g.level > 0) this.kick(); }
  private kick(): void { if (!this.raf) { this.last = performance.now() - 34; this.raf = requestAnimationFrame(this.frame); } }
  stop(): void { cancelAnimationFrame(this.raf); this.raf = -1; }

  private frame = (t: number): void => {
    this.raf = 0;
    if (t - this.last < this.pause) { this.raf = requestAnimationFrame(this.frame); return; } // 30 Bilder je Sekunde genügen einer Schnur; auf müden Geräten weniger
    const dt = Math.min(80, t - this.last); this.pause = t - this.last > 90 ? 100 : 28; this.last = t;
    let busy = false;
    const k = 1 - Math.exp(-dt / 90);
    this.now.forEach((n, i) => {
      const g = this.goal[i]!; n.x += (g.x - n.x) * k; n.y += (g.y - n.y) * k;
      if (Math.abs(g.x - n.x) + Math.abs(g.y - n.y) > 0.4) busy = true; else { n.x = g.x; n.y = g.y; }
      n.r = g.r;
      const a = this.amp.get(n.id) ?? 0, b = a + (g.level - a) * (1 - Math.exp(-dt / (g.level > a ? 60 : 260)));
      if (b > 0.01) { this.amp.set(n.id, b); busy = true; } else this.amp.delete(n.id);
    });
    this.draw(t - this.t0);
    if (busy && this.raf === 0) this.raf = requestAnimationFrame(this.frame);
  };

  private draw(t: number): void {
    const A = this.now, c = this.center;
    if (!A.length) { this.line.setAttribute('d', ''); this.pts = []; return; }
    const segs: [P, P, P, P][] = [], mix = (a: P, b: P, u: number): P => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u });
    const edge = (a: Anchor, to: P): P => { const dx = to.x - a.x, dy = to.y - a.y, l = Math.hypot(dx, dy) || 1; return { x: a.x + dx / l * a.r, y: a.y + dy / l * a.r }; };
    if (A.length === 1) { const a = edge(A[0]!, c), r = Math.min(150, c.x * 0.5); segs.push([a, { x: a.x - r * 0.5, y: a.y - r * 0.9 }, { x: a.x + r * 1.1, y: a.y - r * 1.15 }, { x: a.x + r * 1.5, y: a.y - r * 0.35 }]); }
    else if (A.length === 2) { const a = edge(A[0]!, A[1]!), b = edge(A[1]!, A[0]!), dx = b.x - a.x, dy = b.y - a.y, bow = Math.min(120, Math.hypot(dx, dy) * 0.42), l = Math.hypot(dx, dy) || 1, nx = dy / l, ny = -dx / l; segs.push([a, { x: a.x + dx * 0.25 + nx * bow, y: a.y + dy * 0.25 + ny * bow }, { x: a.x + dx * 0.7 + nx * bow * 0.9, y: a.y + dy * 0.7 + ny * bow * 0.9 }, b]); }
    else A.forEach((p, i) => { const q = A[(i + 1) % A.length]!, a = edge(p, q), b = edge(q, p);
      /* an einem leeren Stück Tischkante (r = 0) rund weiterlaufen statt zu knicken */
      const turn = (at: Anchor, to: P, u: number): P => { if (at.r) return mix(mix(a, b, u), c, 0.1); const nx = -(at.y - c.y), ny = at.x - c.x, l = Math.hypot(nx, ny) || 1, s = nx * (to.x - at.x) + ny * (to.y - at.y) < 0 ? -1 : 1, len = Math.hypot(to.x - at.x, to.y - at.y) * 0.36; return { x: at.x + nx / l * len * s, y: at.y + ny / l * len * s }; };
      segs.push([a, turn(p, q, 0.28), turn(q, p, 0.72), b]);
    }); // am Rand entlang, die Mitte bleibt frei
    const lens = segs.map(([p0, p1, p2, p3]) => Math.hypot(p1.x - p0.x, p1.y - p0.y) + Math.hypot(p2.x - p1.x, p2.y - p1.y) + Math.hypot(p3.x - p2.x, p3.y - p2.y));
    this.total = lens.reduce((x, y) => x + y, 0); this.at = [];
    const ties = Array.from({ length: this.n }, (_, i) => this.spot(i) * this.total); let before = 0;
    const slack = 3 + Math.round(26 * (1 - Math.exp(-this.talk / 240))) / 2, out: P[] = [], parts: P[][] = [];
    segs.forEach(([p0, p1, p2, p3], i) => {
      const len = lens[i]!, n = Math.max(6, Math.round(len / STEP));
      const from = this.amp.get(A[i]!.id) ?? 0, to = this.amp.get(A[(i + 1) % A.length]!.id) ?? 0;
      const part: P[] = []; parts.push(part);
      for (let j = 0; j <= n; j++) {
        const u = j / n, v = 1 - u, x = v * v * v * p0.x + 3 * v * v * u * p1.x + 3 * v * u * u * p2.x + u * u * u * p3.x, y = v * v * v * p0.y + 3 * v * v * u * p1.y + 3 * v * u * u * p2.y + u * u * u * p3.y;
        let dx = 3 * v * v * (p1.x - p0.x) + 6 * v * u * (p2.x - p1.x) + 3 * u * u * (p3.x - p2.x), dy = 3 * v * v * (p1.y - p0.y) + 6 * v * u * (p2.y - p1.y) + 3 * u * u * (p3.y - p2.y);
        const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
        const s = u * len, env = Math.sin(Math.PI * u), loops = Math.max(1, Math.round(len / 170));
        let off = slack * env * Math.sin(2 * Math.PI * loops * u + i * 1.7);
        const near = (dist: number) => Math.min(1, dist / 26) * Math.exp(-dist / 240);
        let still = 1; for (const k of ties) still = Math.min(still, Math.abs(before + s - k) / 36);
        if (from > 0.01) off += still * 17 * from * near(s) * Math.sin(s / 17 - t / 95);
        if (to > 0.01 && A.length > 1) off += still * 17 * to * near(len - s) * Math.sin((len - s) / 17 - t / 95);
        part.push({ x: x - dy * off, y: y + dx * off }); this.at.push(before + s);
      }
      out.push(...part); before += len;
    });
    this.pts = out;
    this.line.setAttribute('d', parts.map(smooth).join(''));
    const w = this.whisper && [A.find((x) => x.id === this.whisper![0]), A.find((x) => x.id === this.whisper![1])];
    this.secret.setAttribute('d', w?.[0] && w[1] ? smooth([edge(w[0], w[1]), edge(w[1], w[0])]) : '');
    this.onDraw();
  }
  /** Platz des i-ten Knotens auf dem Faden */
  knotAt(i: number): P | null {
    const s = this.spot(i) * this.total; let best = 0;
    this.at.forEach((v, j) => { if (Math.abs(v - s) < Math.abs(this.at[best]! - s)) best = j; });
    return this.pts[best] ?? null;
  }
}
const f = (v: number) => v.toFixed(1);
function smooth(p: P[]): string {
  let d = `M${f(p[0]!.x)} ${f(p[0]!.y)}`;
  for (let i = 1; i < p.length - 1; i++) { const a = p[i]!, b = p[i + 1]!; d += `Q${f(a.x)} ${f(a.y)} ${f((a.x + b.x) / 2)} ${f((a.y + b.y) / 2)}`; }
  const l = p[p.length - 1]!; return d + `L${f(l.x)} ${f(l.y)}`;
}
