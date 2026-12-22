import { describe, expect, it } from 'vitest';
import { hang, minOf, Rope, xOf, type HangIn } from '../web/src/core/rope.js';
import { freePlace, hits, type Rect } from '../web/src/core/space.js';
const overlap = (r: ReturnType<typeof hang>['hung']) => r.some((a, i) => r.some((b, j) => i < j && a.lane === b.lane && a.x < b.x + b.w - .01 && b.x < a.x + a.w - .01));
describe('Faden', () => {
  it('kommt nach einem Stoß zur Ruhe und bleibt dort', () => { const r = new Rope(); r.setRest(1400, 600, [{ x: 200, g: 1 }, { x: 900, g: 1 }]); r.settle(); expect(r.step(.016)).toBe(false); r.hit(900, 300); let n = 0; while (r.step(1 / 60) && n < 1000) n++; expect(n).toBeGreaterThan(5); expect(n).toBeLessThan(150); expect(r.swing(900)).toBe(0); });
  it('bleibt auch bei ruckelnden Bildern stabil', () => { for (const dt of [.004, .016, .033, .05]) { const r = new Rope(); r.setRest(1400, 600, [{ x: 900, g: 1 }]); r.settle(); for (let x = 60; x < 1400; x += 60) r.hit(x, 260); let max = 0, n = 0; while (r.step(dt) && n++ < 2000) for (let x = 0; x < 1400; x += 20) max = Math.max(max, Math.abs(r.swing(x))); expect(max).toBeLessThan(60); expect(n * Math.min(dt, .034)).toBeLessThan(3); } });
  it('hängt links von jetzt durch und ist rechts gespannt; der Knoten liegt fest', () => { const r = new Rope(); r.setRest(1400, 700, []); r.settle(); expect(r.at(350)).toBeGreaterThan(15); expect(r.at(1050)).toBeLessThan(8); expect(r.at(700)).toBeLessThan(2); });
  it('neue Ruhelage springt nicht', () => { const r = new Rope(); r.setRest(1400, 700, []); r.settle(); const a = r.at(900); r.setRest(1400, 700, [{ x: 900, g: 2 }]); expect(r.at(900)).toBeCloseTo(a, 3); });
  it('dichte Tage überlappen nie (Desktop und Handy)', () => {
    for (const width of [1440, 1200, 1024]) for (const n of [0, 1, 8, 20, 45]) {
      const items: HangIn[] = Array.from({ length: n }, (_, i) => ({ id: 't' + i, at: i % 9 === 8 ? null : 480 + ((i * 37) % 40) * 15, w: 90 + (i * 53) % 110, mini: 58 }));
      const { hung } = hang(items, width, { from: 420, to: 1260 }); expect(hung).toHaveLength(n); expect(overlap(hung)).toBe(false);
      for (const t of hung) { expect(t.x).toBeGreaterThanOrEqual(0); expect(t.x + t.w).toBeLessThanOrEqual(width); }
    }
  });
  it('Uhrzeit und Stelle passen zusammen', () => { const { scale } = hang([], 1440, { from: 420, to: 1260 }); expect(minOf(xOf(615, scale), scale)).toBeCloseTo(615, 6); });
});
describe('Freier Platz', () => {
  it('überlappt nichts und bleibt im Sichtbaren, solange es geht', () => {
    const view = { x: 0, y: 0, w: 1200, h: 700 }, taken: Rect[] = [];
    for (let i = 0; i < 40; i++) { const p = freePlace(taken, 220, 140, view), r = { ...p, w: 220, h: 140 }; expect(taken.some((t) => hits(t, r, 20))).toBe(false); if (i < 8) { expect(r.x).toBeGreaterThanOrEqual(0); expect(r.x + r.w).toBeLessThanOrEqual(1200); } taken.push(r); }
  });
});
