/* Der Faden als Schnur: Ruhelage (Durchhang + kleine Gewichte) und die Schwingung darum. Rechnet nur, solange sich etwas bewegt. */
export interface Weight { x: number; g: number }
/** Halbe Breite des Knotens bei „jetzt“; dazwischen liegt der Faden gerade */
export const KNOT = 22;
export class Rope {
  rest: Float64Array = new Float64Array(2); u: Float64Array = new Float64Array(2); private v: Float64Array = new Float64Array(2); private a: Float64Array = new Float64Array(2);
  n = 2; dx = 12; width = 0; knot = 0; private pull: { x: number; y: number } | null = null;

  /** `knot` = Stelle von „jetzt“: links davon liegt der Faden schlaff, rechts ist er gespannt */
  setRest(width: number, knot: number, weights: readonly Weight[]): void {
    const n = Math.max(8, Math.round(width / 12)) + 1, dx = width / (n - 1), y = new Float64Array(n), k = Math.max(0, Math.min(width, knot));
    const part = (a: number, b: number, sag: number, soft: number, cap: number) => {
      const L = b - a; if (L < 1) return; const ws = weights.filter((w) => w.x > a && w.x < b), i0 = Math.ceil(a / dx), i1 = Math.floor(b / dx); let max = 0;
      for (let i = i0; i <= i1 && i < n; i++) {
        const t = (i * dx - a) / L; let v = sag * 4 * t * (1 - t);
        for (const w of ws) { const p = (w.x - a) / L; v += w.g * soft * 4 * p * (1 - p) * (t < p ? t / p : (1 - t) / (1 - p)); }
        y[i] = v; if (v > max) max = v;
      }
      if (max > cap) for (let i = i0; i <= i1 && i < n; i++) y[i]! *= cap / max;
    };
    const l = Math.max(0, k - KNOT), r = Math.min(width, k + KNOT); part(0, l, Math.min(24, l * .07), 5, 34); part(r, width, Math.min(5, (width - r) * .012), 3.2, 13);
    /* Die sichtbare Form bleibt erst stehen und schwingt dann in die neue Ruhelage */
    const u = new Float64Array(n), v = new Float64Array(n);
    if (this.width) for (let i = 0; i < n; i++) { const x = i * dx; u[i] = this.at(Math.min(x, this.width)) - y[i]!; v[i] = this.sample(this.v, x); }
    this.rest = y; this.u = u; this.v = v; this.n = n; this.dx = dx; this.width = width; this.knot = k;
  }
  private sample(a: Float64Array, x: number): number { const p = Math.max(0, Math.min(this.n - 1, x / this.dx)), i = Math.min(this.n - 2, Math.floor(p)), f = p - i; return a[i]! * (1 - f) + a[i + 1]! * f; }
  /** Höhe des Fadens an der Stelle x (nach unten positiv) */
  at(x: number): number { return this.sample(this.rest, x) + this.sample(this.u, x); }
  swing(x: number): number { return this.sample(this.u, x); }
  hit(x: number, speed: number): void { const c = Math.round(x / this.dx); for (let i = -3; i <= 3; i++) { const j = c + i; if (j > 0 && j < this.n - 1) this.v[j]! += speed * (1 - Math.abs(i) / 4); } }
  /** Festhalten an einer Stelle (beim Ziehen), null = loslassen */
  hold(p: { x: number; y: number } | null): void { this.pull = p; }
  settle(): void { this.u.fill(0); this.v.fill(0); }

  /** Einen Zeitschritt weiter. false = der Faden ruht */
  step(dt: number): boolean {
    const T = Math.min(dt, .034), sub = Math.ceil(T / .0025), d = T / sub, // feste kleine Schritte: stabil auch auf langsamen Rechnern
      { u, v, n } = this; if (this.a.length !== n) this.a = new Float64Array(n); const a = this.a; let e = 0;
    const c2 = 95 * 95, damp = Math.exp(-4.6 * d), stiff = 30;
    for (let s = 0; s < sub; s++) {
      /* Die innere Reibung (v-Glied) schluckt feines Zittern; übrig bleiben weiche, lange Wellen wie bei einer echten Schnur */
      for (let i = 1; i < n - 1; i++) a[i] = c2 * (u[i - 1]! - 2 * u[i]! + u[i + 1]!) + 52 * (v[i - 1]! - 2 * v[i]! + v[i + 1]!) - stiff * u[i]!;
      for (let i = 1; i < n - 1; i++) v[i] = (v[i]! + a[i]! * d) * damp;
      for (let i = 1; i < n - 1; i++) u[i]! += v[i]! * d;
      u[0] = 0; u[n - 1] = 0;
      if (this.pull) { const i = Math.max(1, Math.min(n - 2, Math.round(this.pull.x / this.dx))); u[i] = this.pull.y - this.rest[i]!; v[i] = 0; }
    }
    for (let i = 0; i < n; i++) e = Math.max(e, Math.abs(u[i]!), Math.abs(v[i]!) / 12);
    if (e < .12 && !this.pull) { this.settle(); return false; }
    return true;
  }
  /** Weicher Pfad von x=a bis x=b, um `base` nach unten verschoben */
  path(a: number, b: number, base: number): string {
    const pt = (x: number) => `${x.toFixed(1)} ${(base + this.at(x)).toFixed(2)}`; let d = 'M' + pt(a), last = a;
    for (let i = Math.floor(a / this.dx) + 1; i * this.dx < b; i++) { const x = i * this.dx, m = (last + x) / 2; d += `Q${pt(last)} ${pt(m)}`; last = x; }
    return d + `Q${pt(last)} ${pt(b)}`;
  }
}

/* ---------- Was am Faden hängt, ohne Überlappung ---------- */
export interface HangIn { id: string; /** Minuten seit Mitternacht; null = ohne Uhrzeit */ at: number | null; w: number; mini: number; /** vorbei: darf zuerst schrumpfen */ past?: boolean }
export interface Hung { id: string; ax: number; x: number; w: number; lane: number; mini: boolean }
export interface Scale { from: number; to: number; left: number; right: number }
export const xOf = (m: number, s: Scale) => s.left + ((m - s.from) / (s.to - s.from)) * (s.right - s.left);
export const minOf = (x: number, s: Scale) => s.from + ((x - s.left) / (s.right - s.left)) * (s.to - s.from);

/** Verteilt die Zettel auf Reihen. Reicht der Platz nicht, werden sie auf die kurze Form gebracht; überlappen dürfen sie nie. */
export function hang(items: readonly HangIn[], width: number, day: { from: number; to: number }, o = { lanes: 3, gap: 8, pad: 16, lead: 14 }): { hung: Hung[]; scale: Scale; lanes: number } {
  const timed = items.filter((i) => i.at !== null).sort((a, b) => a.at! - b.at!), loose = items.filter((i) => i.at === null);
  /* Ohne Uhrzeit: rechts am Ende des Tages, in Spalten untereinander */
  const pack = (mini: boolean) => { const cols: { w: number; ids: HangIn[] }[] = []; loose.forEach((it, i) => { const c = Math.floor(i / o.lanes); (cols[c] ??= { w: 0, ids: [] }).ids.push(it); cols[c]!.w = Math.max(cols[c]!.w, mini ? it.mini : it.w); }); return { cols, w: cols.reduce((n, c) => n + c.w + o.gap, 0), mini }; };
  let zone = pack(false); if (zone.w > width * .36) zone = pack(true);
  const right = width - o.pad - (zone.w ? zone.w + 20 : 0), scale: Scale = { from: day.from, to: day.to, left: o.pad + 8, right };
  const out: Hung[] = []; let zx = right + 20;
  for (const c of zone.cols) { c.ids.forEach((it, lane) => out.push({ id: it.id, ax: zx + o.lead, x: zx, w: zone.mini ? it.mini : it.w, lane, mini: zone.mini })); zx += c.w + o.gap; }

  const limit = zone.w ? right + 12 : width - o.pad;
  const attempt = (level: 0 | 1 | 2, force: boolean, lanes = o.lanes): Hung[] | null => {
    const rows: Hung[][] = Array.from({ length: lanes }, () => []);
    for (const it of timed) {
      const mini = level === 2 || (level === 1 && !!it.past), ax = xOf(it.at!, scale), w = mini ? it.mini : it.w, want = Math.min(ax - o.lead, limit - w); let lane = -1, x = want, best = Infinity;
      for (let l = 0; l < lanes; l++) { const p = rows[l]!.at(-1), free = p ? p.x + p.w + o.gap : -Infinity; if (free <= want) { lane = l; x = want; break; } if (free < best) { best = free; lane = l; x = free; } }
      if (!force && (x - want > 44 || x + w > limit)) return null;
      rows[lane]!.push({ id: it.id, ax, x, w, lane, mini });
    }
    for (const r of rows) { let max = limit; for (let i = r.length - 1; i >= 0; i--) { const t = r[i]!; t.x = Math.min(t.x, max - t.w); max = t.x - o.gap; } }
    return rows.flat();
  };
  let got = attempt(0, false) ?? attempt(1, false) ?? attempt(2, false) ?? attempt(2, true)!;
  for (let l = o.lanes + 1; l < 12 && got.some((t) => t.x < 4); l++) got = attempt(2, true, l)!; // extrem voller Tag: eine Reihe mehr
  out.push(...got);
  return { hung: out, scale, lanes: out.reduce((n, t) => Math.max(n, t.lane + 1), 0) };
}
