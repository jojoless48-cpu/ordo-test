/* Sitzordnung: niemand überlappt, alle im Bild, alle groß genug; von allein bis 100 und auf jeder Bildschirmgröße. */
import { describe, expect, it } from 'vitest';
import { amTisch, freieStellen, kachel, naechste, ordne, spulenOrt, stelle, stossen, vorne, type Plan, type Sitz } from '../web/src/call/anordnung.js';

/* Fenster und was Kopfzeile und Leiste davon übrig lassen */
const FENSTER: [string, number, number][] = [['390x844', 390, 844 - 142], ['844x390', 844 - 160, 390], ['768x1024', 768, 1024 - 150], ['1280x720', 1280, 720 - 150], ['1920x1080', 1920, 1080 - 150]];
const ZAHL = [1, 2, 3, 6, 7, 12, 30, 60, 100];
const leute = (n: number, max = 8) => { const l = Array.from({ length: n }, (_, i) => 'p' + i), t = l.slice(0, max); return { sitze: t.map((id, i): Sitz => ({ id, f: i / t.length })), raenge: l.slice(t.length) }; };
/* Mindestgrößen des Bilds: am Tisch immer mit dem Finger zu treffen; in den Rängen je nach Andrang */
const mindest = (n: number, rang: number, eng: boolean, schirm: boolean) => schirm && rang ? 24 : rang === 0 ? 44 : n <= 30 ? 44 : n <= 60 ? (eng ? 34 : 44) : eng ? 26 : 40;
function pruefe(p: Plan, n: number, eng: boolean, wo: string): void {
  expect(p.plaetze.length, wo).toBe(n); expect(new Set(p.plaetze.map((x) => x.id)).size, wo).toBe(n);
  p.plaetze.forEach((a, i) => {
    const k = kachel(a); expect(k.x, wo + a.id).toBeGreaterThanOrEqual(0); expect(k.y, wo + a.id).toBeGreaterThanOrEqual(0); expect(k.x + k.w, wo + a.id).toBeLessThanOrEqual(p.W); expect(k.y + k.h, wo + a.id).toBeLessThanOrEqual(p.H);
    expect(a.d, `${wo} ${a.id} Rang ${a.rang}`).toBeGreaterThanOrEqual(mindest(n, a.rang, eng, !!p.schirm)); expect(a.tag).toBeGreaterThanOrEqual(11);
    for (const b of p.plaetze.slice(i + 1)) expect(stossen(k, kachel(b), 2), `${wo} ${a.id} und ${b.id}`).toBe(false);
    if (p.schirm) expect(stossen(k, p.schirm, 2), `${wo} ${a.id} liegt auf dem Bildschirm`).toBe(false);
    if (a.rang === 0) { const s = stelle(p.bahn, a.u); expect(Math.abs(Math.hypot(s.x - a.x, s.y - a.y) - a.d / 2 - 6), `${wo} ${a.id} sitzt an der Kante`).toBeLessThan(1.5); expect(Math.hypot(s.x + s.nx * (a.d / 2 + 6) - a.x, s.y + s.ny * (a.d / 2 + 6) - a.y), `${wo} ${a.id}: die Schlinge trifft das Bild`).toBeLessThan(4); }
  });
  for (const a of p.plaetze) for (const q of p.bahn) if (Math.hypot(a.x - q.x, a.y - q.y) < a.d / 2) throw new Error(`${wo}: der Faden läuft durch ${a.id}`);
}
describe('Sitzordnung', () => {
  for (const [name, W, H] of FENSTER) {
    it(`${name}: 1 bis 100 Personen`, () => { for (const n of ZAHL) pruefe(ordne({ W, H, ...leute(n, amTisch(W, H)) }), n, Math.min(W, H) < 720 && W * H < 420_000, `${name} ${n} `); });
    it(`${name}: mit Bildschirm in der Mitte`, () => {
      for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) for (const r of [16 / 9, 16 / 10, 4 / 3, 9 / 16]) for (const ablage of [false, true]) {
        const p = ordne({ W, H, ...leute(n), schirm: r, ablage }), s = p.schirm!, wo = `${name} ${n} Schirm ${r.toFixed(2)} `; pruefe(p, n, true, wo);
        expect(s.x, wo).toBeGreaterThanOrEqual(0); expect(s.y, wo).toBeGreaterThanOrEqual(0); expect(s.x + s.w, wo).toBeLessThanOrEqual(W); expect(s.y + s.h, wo).toBeLessThanOrEqual(H);
        if (r > 1.5) expect(s.w, wo).toBeGreaterThan(W < 500 ? W * 0.9 : Math.min(W * 0.6, H * 0.6 * r)); // groß genug zum Lesen
        if (p.ablage) expect(stossen(p.ablage, s), wo).toBe(false);
      }
    });
    it(`${name}: 12 und 40 Personen und ein Bildschirm`, () => { for (const n of [12, 40]) pruefe(ordne({ W, H, ...leute(n, amTisch(W, H)), schirm: 1.6 }), n, true, `${name} ${n} Schirm `); });
  }
  it('zusammenrücken: wer sich neben jemanden setzt, sitzt näher und stößt niemanden an', () => {
    for (const [name, W, H] of FENSTER) for (const n of [3, 4, 5, 6]) for (let k = 0; k <= 40; k++) { const l = leute(n); l.sitze[0]!.f = k / 40; pruefe(ordne({ W, H, ...l, fest: 'p0' }), n, true, `${name} ${n} bei ${k} `); }
    const a = ordne({ W: 1280, H: 570, ...leute(4) }), l = leute(4); l.sitze[0]!.f = 0.17; const b = ordne({ W: 1280, H: 570, ...l, fest: 'p0' }), ab = (p: Plan) => Math.hypot(p.plaetze[0]!.x - p.plaetze[1]!.x, p.plaetze[0]!.y - p.plaetze[1]!.y); expect(ab(b)).toBeLessThan(ab(a) * 0.7);
  });
  it('man selbst sitzt unten, die Bahn läuft im Uhrzeigersinn, Stellen lassen sich wiederfinden', () => {
    const p = ordne({ W: 1280, H: 570, ...leute(4) }), [ich, li, ob, re] = p.plaetze as [Plan['plaetze'][0], Plan['plaetze'][0], Plan['plaetze'][0], Plan['plaetze'][0]];
    expect(ich.y).toBeGreaterThan(ob.y); expect(li.x).toBeLessThan(re.x); expect(Math.abs(naechste(p.bahn, li.x, li.y) - li.u)).toBeLessThan(0.02);
  });
  it('Knoten finden Platz neben den Menschen', () => {
    for (const [name, W, H] of FENSTER) for (const n of [1, 2, 4, 6]) { const p = ordne({ W, H, ...leute(n) }), f = freieStellen(p, 18); expect(f.length, name + n).toBeGreaterThan(20); for (const u of f) { const s = stelle(p.bahn, u); for (const q of p.plaetze) expect(Math.hypot(q.x - s.x, q.y - s.y)).toBeGreaterThan(q.d / 2 + 17); } }
  });
  it('Die Spule steht frei: nicht auf Menschen, Zetteln oder dem Bildschirm', () => {
    for (const [name, W, H] of FENSTER) for (const n of [1, 2, 3, 4, 5, 6]) for (const r of [null, 1.6]) {
      const p = ordne({ W, H, ...leute(n), schirm: r }), eng = Math.min(W, H) < 430, [b, h] = eng ? [26, 32] : [36, 44], z = { x: W / 2 - 60, y: H / 2 - 40, w: 120, h: 80 }, s = spulenOrt(p, 0.92 + p.dreh, b, h, r ? [] : [z]); if (!s) { expect(n, `${name} ${n}: ohne Spule`).toBeGreaterThan(3); continue; }
      const bild = { x: s.x + 22 - b / 2, y: s.y + 24 - h / 2, w: b, h }; for (const q of p.plaetze) expect(stossen(bild, kachel(q)), `${name} ${n} ${q.id}`).toBe(false); if (p.schirm) expect(stossen(bild, p.schirm)).toBe(false); else expect(stossen(bild, z)).toBe(false);
    }
  });
  it('Aufrücken: wer spricht, kommt an den Tisch; wer lange still war, geht zurück; man selbst bleibt', () => {
    const l = leute(30), alle = [...l.sitze.map((s) => s.id), ...l.raenge], t: Record<string, number> = {}, z = (i: string) => t[i] ?? 0; let da = vorne(alle, 'p0', z, []);
    expect(da).toHaveLength(8); expect(da[0]).toBe('p0'); const vorher = [...da]; expect(vorne(alle, 'p0', z, da)).toEqual(vorher); // ohne Grund bewegt sich niemand
    da.slice(1).forEach((i, k) => { t[i] = 10 + k; }); t.p25 = 99; da = vorne(alle, 'p0', z, da); expect(da).toContain('p25'); expect(da).not.toContain(vorher[1]); expect(da.filter((i) => vorher.includes(i))).toHaveLength(7);
    expect(vorne(alle.slice(0, 6), 'p0', z, da)).toEqual(alle.slice(0, 6));
  });
});
