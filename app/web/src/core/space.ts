/* Platz auf der Fläche: Sichtbares finden, freien Platz suchen. Ohne Oberfläche. */
export interface Rect { x: number; y: number; w: number; h: number }
export const hits = (a: Rect, b: Rect, gap = 0): boolean => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;
export const bounds = (rs: readonly Rect[]): Rect | null => {
  if (!rs.length) return null;
  let x = Infinity, y = Infinity, r = -Infinity, b = -Infinity;
  for (const a of rs) { x = Math.min(x, a.x); y = Math.min(y, a.y); r = Math.max(r, a.x + a.w); b = Math.max(b, a.y + a.h); }
  return { x, y, w: r - x, h: b - y };
};
/** Nächster Platz zur Mitte von `view`, der nichts überlappt; erst im Sichtbaren, dann in wachsenden Ringen darum */
export function freePlace(taken: readonly Rect[], w: number, h: number, view: Rect, gap = 24): { x: number; y: number } {
  const cx = view.x + view.w / 2 - w / 2, cy = view.y + view.h / 2 - h / 2, step = 24;
  const free = (x: number, y: number) => !taken.some((r) => hits({ x, y, w, h }, r, gap));
  let best: { x: number; y: number } | null = null, bd = Infinity;
  const fits = view.w >= w && view.h >= h;
  if (fits) for (let i = -Math.floor((view.w - w) / 2 / step); i <= (view.w - w) / 2 / step; i++) for (let j = -Math.floor((view.h - h) / 2 / step); j <= (view.h - h) / 2 / step; j++) {
    const d = i * i + j * j; if (d < bd && free(cx + i * step, cy + j * step)) { bd = d; best = { x: cx + i * step, y: cy + j * step }; }
  }
  if (best) return round(best);
  for (let r = 1; r < 400; r++) {
    const R = r * 60; let b: { x: number; y: number } | null = null;
    for (let k = 0, n = 8 + r * 4; k < n; k++) { const a = (k / n) * Math.PI * 2, p = { x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R }; if (free(p.x, p.y)) { b = p; break; } }
    if (b) return round(b);
  }
  return round({ x: cx, y: cy });
}
const round = (p: { x: number; y: number }) => ({ x: Math.round(p.x), y: Math.round(p.y) });
