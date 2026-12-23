/** Kapitel 4: die Schleuse. Brief → Vorschau → Freigabe → verschnürt hindurch; der Server druckt nur Zeichensalat. */
import * as T from 'three';
import { absatz, blatt, drehRund, FARBE, fein, form, fuege, GROSS, HAND, kasten, klemm, kontur, misch, naeher, naht, niete, ring, rohr, rundRechteck, Schrift, schreib, teil, V, weich } from './kit';
import { DICKE, Garn } from './faden';
import { aufEbene, kastenTreffer, type Kontext, type Station } from './buehne';
import { kurve } from './s23';
import { hoere, setze, w } from '../zustand';
const PI = Math.PI;

/** Faden kreuzweise um einen Umschlag (b × h, Dicke d), samt Schleife. Liegt um den Ursprung. */
export function schnuerung(stoff: T.Material, b: number, h: number, d: number, r = 0.045) {
  const g = new T.Group(), y = d / 2 + r * 1.12;
  const um = (hx: number, hz: number) => {
    const x = hx ? hx + r * 1.15 : 0, z = hz ? hz + r * 1.15 : 0, ex = hx ? hx + r * 0.3 : 0, ez = hz ? hz + r * 0.3 : 0;
    return [V(0, y + r * 0.6, 0), V(ex * 0.9, y, ez * 0.9), V(ex, y, ez), V(x, 0, z), V(ex, -y, ez), V(ex * 0.9, -y, ez * 0.9), V(0, -y - r * 0.2, 0), V(-ex * 0.9, -y, -ez * 0.9), V(-ex, -y, -ez), V(-x, 0, -z), V(-ex, y, -ez), V(-ex * 0.9, y, -ez * 0.9), V(0, y + r * 0.6, 0)];
  };
  const quer = new Garn(120, stoff, r, 7).kurve(kurve(um(b / 2, 0))), laengs = new Garn(120, stoff, r, 7).kurve(kurve(um(0, h / 2)));
  const s = (r / 0.045) * 0.3;
  const schleife = new Garn(200, stoff, r, 7).lose(true, true).kurve(kurve([V(-1.5 * s, y + r, 1.5 * s), V(-0.6 * s, y + 2 * r, 0.7 * s), V(0, y + 3 * r, 0), V(1.1 * s, y + 4 * r, -0.9 * s), V(1.9 * s, y + 3 * r, -0.3 * s), V(1.2 * s, y + 3 * r, 0.35 * s), V(0, y + 4.4 * r, 0.05 * s), V(-1.2 * s, y + 3 * r, 0.3 * s), V(-1.9 * s, y + 3 * r, -0.4 * s), V(-1.1 * s, y + 4 * r, -0.9 * s), V(0, y + 5 * r, 0), V(0.7 * s, y + 2 * r, 0.8 * s), V(1.4 * s, y + r, 1.6 * s)]));
  g.add(quer.mesh, laengs.mesh, schleife.mesh);
  return {
    g,
    wickle(t: number) {
      [quer, laengs, schleife].forEach((x, i) => {
        const p = klemm(t * 3 - i), n = x.mesh.geometry.index!.count;
        x.mesh.visible = p > 0; x.mesh.geometry.setDrawRange(0, Math.floor((n * p) / 6) * 6);
      });
    },
  };
}
function zahnrad(r: number, z: number, t: number) {
  const s = new T.Shape();
  for (let i = 0; i < z; i++) {
    const a = (i / z) * 2 * PI, d = (2 * PI) / z;
    for (const [q, k] of [[0.05, r * 0.84], [0.25, r], [0.47, r], [0.67, r * 0.84]] as const) {
      const x = Math.cos(a + d * q) * k, y = Math.sin(a + d * q) * k;
      if (i === 0 && q === 0.05) s.moveTo(x, y); else s.lineTo(x, y);
    }
  }
  s.closePath();
  for (let i = 0; i < 5; i++) { const a = (i / 5) * 2 * PI, h = new T.Path(); h.absarc(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, r * 0.17, 0, 7, true); s.holes.push(h); }
  return form(s, t, 0.01, 10);
}
/** Geometrie spiegeln und Umlaufsinn richten */
function spiegel(geo: T.BufferGeometry) {
  geo.scale(-1, 1, 1); const i = geo.index!;
  for (let k = 0; k < i.count; k += 3) { const a = i.getX(k); i.setX(k, i.getX(k + 1)); i.setX(k + 1, a); }
  geo.computeBoundingBox(); return geo;
}

export function station4(c: Kontext): Station {
  const g = new T.Group(), b = c.bogen, TX = 1.25, TZ = 1.75, TH = 2.7, IN = TZ - 0.25;
  // Torhaus aus Pappe: zwei Giebelscheiben mit Bogen, Seitenwände, Satteldach
  const giebel = () => {
    const s = new T.Shape(); s.moveTo(-2.55, 0); s.lineTo(-2.55, 3.5); s.lineTo(0, 5.05); s.lineTo(2.55, 3.5); s.lineTo(2.55, 0); s.lineTo(IN, 0); s.lineTo(IN, TH - 1);
    s.absarc(0, TH - 1, IN, 0, PI, false); s.lineTo(-IN, 0); s.closePath();
    return form(s, 0.16, 0.03, 20);
  };
  const t: T.BufferGeometry[] = [teil(giebel(), 'blatt', { welle: true }).rotateY(-PI / 2).translate(-TX, 0, 0), teil(giebel(), 'blatt2', { welle: true }).rotateY(-PI / 2).translate(TX + 0.1, 0, 0)];
  for (const z of [-1, 1]) t.push(teil(kasten(2 * TX, 3.5, 0.14, 0.03), 'blatt').translate(0, 1.75, z * 2.46), teil(kasten(2 * TX, 2, 0.1, 0.03), 'blatt2').translate(0, 1, z * 1.56));
  const dach = Math.atan2(1.55, 2.55), dl = Math.hypot(1.55, 2.55) + 0.42;
  for (const z of [-1, 1]) {
    t.push(teil(kasten(2 * TX + 0.75, 0.12, dl, 0.04), 'tiefblau').translate(0, 0, z * (dl / 2 - 0.02)).rotateX(z * dach).translate(0, 5.12, 0));
    // Schindeln, von unten nach oben gedeckt, jede eine Spur anders
    const nx = fein() ? 7 : 5, wx = (2 * TX + 0.7) / nx; for (let j = 0; j < 6; j++) for (let i = 0; i <= nx; i++) { const halb = j & 1, x = -TX - 0.35 + (i + (halb ? 0 : 0.5)) * wx, br = halb && (i === 0 || i === nx) ? wx / 2 : wx; if (!halb && i === nx) continue; t.push(teil(kasten(br - 0.025, 0.05, dl / 6 + 0.12, 0.015, 1), ['#39566E', '#345069', '#3E5D77', '#304B62'][(i * 5 + j * 3) % 4]).rotateX(z * -0.07).translate(x + (halb && i === 0 ? wx / 4 : halb && i === nx ? -wx / 4 : 0), 0.085, z * (dl - 0.06 - (j + 0.5) * (dl / 6))).rotateX(z * dach).translate(0, 5.12, 0)); }
  }
  t.push(teil(new T.CapsuleGeometry(0.08, 2 * TX + 0.66, 6, 14), '#2F495F').rotateZ(PI / 2).translate(0, 5.22, 0));
  for (let i = 0; i < 9; i++) { const a = ((i + 0.5) / 9) * PI; t.push(teil(kasten(0.1, 0.34, 0.46, 0.03), i % 2 ? 'pappe' : '#DCCBB2').rotateX(-(a - PI / 2)).translate(-TX - 0.2, TH - 1 + Math.sin(a) * (TZ - 0.06), Math.cos(a) * (TZ - 0.06))); }
  for (const z of [-1, 1]) for (let i = 0; i < 4; i++) t.push(teil(kasten(0.1, 0.38, 0.34, 0.03), i % 2 ? '#DCCBB2' : 'pappe').translate(-TX - 0.2, 0.22 + i * 0.41, z * (TZ - 0.05)));
  t.push(blatt(2, 0.62, { feld: b.feld(2, 0.62, (x) => schreib(x, 'Schleuse', 0.22, 0.43, 0.38, GROSS, FARBE.tinte, 400)), farbe: 'butter', d: 0.04, r: 0.05, nx: 2, nz: 2 }).rotateX(PI / 2).rotateY(-PI / 2).translate(-TX - 0.24, 3.86, 0), ...[-0.86, 0.86].map((z) => niete(0.05).rotateZ(PI / 2).translate(-TX - 0.26, 3.86, z)));
  // rundes Fenster und Nähte an den Pappkanten
  t.push(teil(ring(0.3, 0.05, 8, 32), 'holz', { r: 0.5 }).translate(0.15, 2.95, 2.55), teil(new T.CylinderGeometry(0.3, 0.3, 0.03, 28), '#3A4B59', { r: 0.25 }).rotateX(PI / 2).translate(0.15, 2.95, 2.53), teil(kasten(0.56, 0.045, 0.05, 0.01, 1), 'holz').translate(0.15, 2.95, 2.555), teil(kasten(0.045, 0.56, 0.05, 0.01, 1), 'holz').translate(0.15, 2.95, 2.555));
  if (fein()) for (const x of [-1, 1]) t.push(...naht([V(x * (TX - 0.12), 0.25, 2.535), V(x * (TX - 0.12), 1.8, 2.535), V(x * (TX - 0.12), 3.3, 2.535)], 'pappeD', 0.16, 0.014));
  // Sockelsteine, Regenrinne mit Fallrohr, Laterne neben dem Tor
  for (let i = 0; i < 6; i++) t.push(teil(kasten(0.385, i % 2 ? 0.26 : 0.31, 0.09, 0.03), i % 2 ? '#DCCBB2' : 'pappe').translate(-0.98 + i * 0.392, 0.15, 2.57));
  t.push(teil(new T.CylinderGeometry(0.07, 0.07, 2 * TX + 0.7, 14), 'metall', { m: 0.85, r: 0.4 }).rotateZ(PI / 2).translate(0, 3.23, 2.95), teil(rohr([V(1.2, 3.2, 2.95), V(1.2, 3.05, 2.88), V(1.2, 2.86, 2.67), V(1.2, 2.5, 2.66), V(1.2, 0.5, 2.66), V(1.2, 0.16, 2.72), V(1.2, 0.1, 2.86)], 0.045, 34, 10), 'metall', { m: 0.85, r: 0.4 }), ...[0.9, 2.3].map((y) => teil(ring(0.055, 0.014, 6, 16), 'tinte2', { m: 0.7, r: 0.4 }).rotateX(PI / 2).translate(1.2, y, 2.66)));
  { const L = V(-TX - 0.5, 2.72, 2.12), an = (q: T.BufferGeometry) => q.translate(L.x, L.y, L.z);
    t.push(an(teil(rohr([V(0.32, 0.5, 0), V(0.12, 0.52, 0), V(0, 0.46, 0), V(0, 0.3, 0)], 0.022, 16, 8), 'tinte', { r: 0.5 })), an(teil(drehRund([[0, 0.3], [0.05, 0.28], [0.19, 0.17], [0.19, 0.14], [0, 0.14]], 14, 22), 'tinte', { r: 0.5 })), an(teil(new T.CylinderGeometry(0.115, 0.1, 0.27, 18), '#F6E7B4', { r: 0.4 })), an(teil(drehRund([[0, -0.14], [0.14, -0.14], [0.15, -0.17], [0.08, -0.22], [0, -0.22]], 12, 22), 'tinte', { r: 0.5 })),
      ...[0, 1, 2, 3].map((i) => an(teil(kasten(0.02, 0.29, 0.02, 0.006, 1), 'tinte').translate(0.13, 0, 0).rotateY((i / 4) * 2 * PI + 0.4)))); }
  const haus = c.ding(fuege(t)); g.add(haus);

  // Laufbahn mit Schienen und Schwellen
  const bahn: T.BufferGeometry[] = [blatt(10.25, 2.3, { farbe: '#D7DDE1', d: 0.05, r: 0.12, nx: 2, nz: 2 }).translate(-0.875, 0.03, 0)];
  for (const z of [-1, 1]) bahn.push(teil(kasten(10.1, 0.09, 0.09, 0.03), 'tinte2', { r: 0.5 }).translate(-0.875, 0.09, z * 0.95));
  for (let i = 0; i < 17; i++) { bahn.push(teil(kasten(0.16, 0.035, 2.1, 0.015), 'holzD').translate(-5.7 + i * 0.6, 0.065, 0)); if (fein()) for (const z of [-1.03, 1.03]) bahn.push(teil(new T.CylinderGeometry(0.03, 0.03, 0.02, 8), 'metall', { m: 0.9, r: 0.35 }).translate(-5.7 + i * 0.6, 0.09, z)); }
  const gleis = c.ding(fuege(bahn)); gleis.name = 'gleis'; haus.name = 'haus'; g.add(gleis);

  // Torflügel mit Brettern, Riegeln, Strebe, Ring
  const fluegel = [-1, 1].map((z) => {
    const p: T.BufferGeometry[] = [], B = 1.39, TT = TH - 1.16, s = new T.Shape(); s.moveTo(0, 0); s.lineTo(B, 0); s.lineTo(B, TT + B);
    for (let i = 1; i <= 12; i++) { const x = B * (1 - i / 12); s.lineTo(x, TT + Math.sqrt(Math.max(0, B * B - (B - x) ** 2))); } s.closePath();
    p.push(teil(form(s, 0.1, 0.02, 6), 'holz'));
    for (let i = 1; i < 5; i++) p.push(teil(kasten(0.02, 2.1, 0.02, 0.005), 'pappeD').translate((i * B) / 5, 1.15, 0.125));
    p.push(teil(kasten(B - 0.08, 0.17, 0.07, 0.025), 'holzD').translate(B / 2, 0.32, 0.15), teil(kasten(B - 0.08, 0.17, 0.07, 0.025), 'holzD').translate(B / 2, 1.75, 0.15), teil(kasten(1.8, 0.15, 0.06, 0.025), 'holzD').rotateZ(0.8).translate(B / 2, 1.03, 0.15));
    for (const y of [0.32, 1.75]) p.push(teil(drehRund([[0, 0], [0.06, 0], [0.045, 0.04], [0, 0.05]], 8, 12), 'metall', { m: 0.95, r: 0.3 }).rotateX(PI / 2).translate(0.16, y, 0.18));
    p.push(teil(ring(0.09, 0.02, 8, 20), 'metall', { m: 0.95, r: 0.3 }).translate(B - 0.18, 1.35, 0.2));
    // Vorderseite zeigt nach -x; die beiden Flügel treffen sich in der Mitte
    const geo = fuege(p), m = c.ding(z < 0 ? geo : spiegel(geo)), o = new T.Group();
    m.rotation.y = -PI / 2; m.position.x = 0.17; o.add(m); o.position.set(-TX - 0.22, 0.2, z * (B + 0.035)); m.name = z < 0 ? 'fluegelA' : 'fluegelB'; g.add(o); return { o, z };
  });

  // Zahnräder mit Kurbel
  const rad = c.ding(fuege([teil(zahnrad(0.72, 14, 0.12), 'metall', { m: 0.85, r: 0.4 }), teil(drehRund([[0, 0], [0.16, 0], [0.16, 0.2], [0.1, 0.28], [0, 0.3]], 14, 20), 'messing', { m: 0.9, r: 0.35 }).rotateX(PI / 2), teil(kasten(0.8, 0.12, 0.08, 0.03), 'tinte', { r: 0.5 }).translate(0.32, 0, 0.32), teil(drehRund([[0, 0], [0.07, 0], [0.09, 0.1], [0.08, 0.34], [0, 0.38]], 16, 16), 'holzD', { r: 0.45 }).rotateX(PI / 2).translate(0.66, 0, 0.34)]));
  rad.position.set(-0.35, 1.75, 2.58);
  const rad2 = c.ding(fuege([teil(zahnrad(0.42, 8, 0.1), 'messing', { m: 0.85, r: 0.4 }), teil(drehRund([[0, 0], [0.1, 0], [0.09, 0.18], [0, 0.2]], 8, 16), 'tinte').rotateX(PI / 2)]));
  // Zähne greifen ineinander: Abstand der Teilkreise, Lücke gegen Zahn
  const RA = 0.42, RD = 1.105; rad2.position.set(-0.35 + Math.cos(RA) * RD, 1.75 + Math.sin(RA) * RD, 2.58); rad.name = 'rad'; rad2.name = 'ritzel'; g.add(rad, rad2);
  const greif = (w1: number) => { const d1 = (2 * PI) / 14, d2 = (2 * PI) / 8, u = ((((RA - w1) / d1 - 0.36) % 1) + 1) % 1; return RA + PI - 0.86 * d2 + u * d2; };

  // Server-Schrank mit Einschüben
  const SX = 5.6, st: T.BufferGeometry[] = [];
  { // Gehäuse mit Einwurf auf der Seite, durch den der Umschlag wirklich verschwindet
    const p = rundRechteck(2.6, 4.2, 0.12, -1.3, 0.15); p.holes.push(rundRechteck(2.36, 1.12, 0.1, -1.18, 0.2, new T.Path()) as unknown as T.Path);
    st.push(teil(form(p, 2.16, 0.02), 'tinte2', { r: 0.6 }).rotateY(-PI / 2).translate(0.93, 0, 0), teil(kasten(0.3, 4.22, 2.62, 0.08), 'tinte2', { r: 0.6 }).translate(1.1, 2.25, 0), teil(kasten(0.03, 1.1, 2.34, 0.01), 'tinte').translate(0.94, 0.76, 0));
    for (const y of [2.2, 2.45, 2.7, 2.95, 3.2]) st.push(teil(kasten(0.03, 0.07, 1.7, 0.012, 1), 'tinte').translate(-1.27, y, 0)); st.push(teil(kasten(2.3, 0.05, 2.4, 0.02), '#6A7682').translate(0, 4.38, 0));
  }
  for (let i = 0; i < 5; i++) {
    const y = 0.75 + i * 0.7; st.push(teil(kasten(2.16, 0.58, 0.12, 0.04), i === 1 ? 'tinte' : 'blatt2').translate(0, y, 1.3)); if (i === 1) continue;
    for (let k = 0; k < 9; k++) st.push(teil(kasten(0.05, 0.32, 0.04, 0.015), 'tinte2').translate(-0.72 + k * 0.12, y, 1.36));
    st.push(teil(drehRund([[0, 0], [0.09, 0], [0.09, 0.05], [0, 0.07]], 10, 18), 'tiefblau').rotateX(PI / 2).translate(0.8, y, 1.36), teil(kasten(0.3, 0.07, 0.05, 0.02), 'metall', { m: 0.9, r: 0.35 }).translate(0.46, y, 1.38));
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) st.push(teil(new T.CylinderGeometry(0.14, 0.12, 0.2, 18), 'tinte').translate(x, 0.08, z));
  st.push(blatt(1.4, 0.46, { feld: b.feld(1.4, 0.46, (x) => schreib(x, 'Server', 0.24, 0.33, 0.32, GROSS, FARBE.tinte, 400)), d: 0.02, r: 0.03, nx: 2, nz: 2 }).rotateX(PI / 2).translate(-0.3, 4.05, 1.34), ...[-1, 1].flatMap((x) => [0.45, 4.05].map((y) => niete(0.045, 'metall').rotateX(PI / 2).translate(x * 1.14, y, 1.32))), ...[-1, 1].map((s) => teil(kasten(2.02, 0.04, 0.07, 0.015), 'metall', { m: 0.9, r: 0.35 }).translate(0, 1.42 + s * 0.055, 1.38)));
  const schrank = c.ding(fuege(st)); schrank.position.x = SX; schrank.name = 'server'; g.add(schrank);

  // Ausdruck des Servers, hängt aus dem dunklen Schlitz bis auf den Tisch
  const SB = 1.9, SH = 3.4, salat = new Schrift(SB, SH, 150), hoch = 1.42, r1 = 0.3, r2 = 0.35;
  const streifen = c.ding(blatt(SB, SH, { feld: salat.feld, d: 0.02, r: 0.01, nx: 3, nz: 44, biege: (x, z) => {
    const s = z + SH / 2, ab = 0.3, q1 = (r1 * PI) / 2, fall = hoch - r1 - r2;
    if (s < ab) return V(x, hoch, s);
    if (s < ab + q1) { const a = (s - ab) / r1; return V(x, hoch - r1 + r1 * Math.cos(a), ab + r1 * Math.sin(a)); }
    if (s < ab + q1 + fall) return V(x, hoch - r1 - (s - ab - q1), ab + r1);
    const u = s - ab - q1 - fall, a = Math.min(u / r2, PI / 2);
    return V(x, r2 - r2 * Math.sin(a) + 0.02, ab + r1 + r2 * (1 - Math.cos(a)) + Math.max(0, u - (r2 * PI) / 2));
  } }), salat.stoff);
  streifen.name = 'streifen'; streifen.position.set(SX, 0, 1.425); streifen.visible = false; g.add(streifen);
  let neu = true;
  hoere('chiffre', (v) => { if (!v) return; salat.male((x) => { const n = 15; for (let i = 0; i * n < v.length && i < 20; i++) schreib(x, v.slice(i * n, i * n + n), 0.14, 0.3 + i * 0.165, 0.15, 'ui-monospace, "DejaVu Sans Mono", Menlo', FARBE.tinte, 500, SB - 0.28); }); neu = true; });

  // Brief: offenes Blatt; im Torhaus wird daraus ein verschnürter Umschlag
  const BB = 2.5, BH = 1.75, schr = new Schrift(BB, BH, 200);
  const brief = c.ding(blatt(BB, BH, { feld: schr.feld, d: 0.024, r: 0.03, nx: 14, nz: 10, biege: (x, z) => V(x, 0.05 * Math.cos((x / BB) * 2 * PI) + 0.03, z) }), schr.stoff); brief.name = 'brief'; g.add(brief);
  hoere('brieftext', () => { schr.male((x) => { x.strokeStyle = '#C9D1D6'; x.lineWidth = 0.012; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(0.18, 0.5 + i * 0.32); x.lineTo(BB - 0.18, 0.5 + i * 0.32); x.stroke(); } absatz(x, w.brieftext || ' ', 0.18, 0.45, 0.29, BB - 0.36, 1.1); }); neu = true; }, true);
  const zu = new T.Group(), hb = 0.98, hh = 0.72, kl = new T.Shape(); kl.moveTo(-hb + 0.04, 0); kl.lineTo(hb - 0.04, 0); kl.lineTo(0.1, -0.8); kl.quadraticCurveTo(0, -0.86, -0.1, -0.8); kl.closePath();
  const uk = c.ding(fuege([teil(kasten(2 * hb, 0.09, 2 * hh, 0.035), 'blatt'), teil(form(kl, 0.012, 0.006, 8), 'blatt2').rotateX(-PI / 2).translate(0, 0.048, -hh + 0.03)]));
  uk.name = 'umschlag'; { const s = schnuerung(c.faden, 2 * hb, 2 * hh, 0.11).g; s.name = 'schnur'; s.children.forEach((q) => (q.name = 'schnur')); zu.add(uk, s); } g.add(zu);

  // Pult für die Vorschau
  const pult = c.ding(fuege([teil(kasten(2.3, 0.1, 0.9, 0.04), 'holzD').translate(0, 0.05, 0), teil(kasten(2.7, 0.1, 0.22, 0.04), 'holz').translate(0, 0.42, 0.34), ...[-0.8, 0.8].map((x) => teil(kasten(0.16, 2, 0.1, 0.04), 'holz').rotateX(-0.45).translate(x, 0.98, -0.2)), teil(kasten(1.9, 0.12, 0.08, 0.03), 'holzD').rotateX(-0.45).translate(0, 1.72, -0.55), ...[-0.8, 0.8].map((x) => niete(0.045).rotateX(PI / 2 - 0.45).translate(x, 1.74, -0.5))]));
  pult.name = 'pult'; pult.position.set(-4.1, 0, -2.6); g.add(pult);

  // Protokollbuch: jede Freigabe bekommt eine Zeile
  const QB = 2.7, QH = 1.75, ps = new Schrift(QB, QH, 150), buch = new T.Group(), falte = (x: number, z: number) => V(x, 0.1 + 0.07 * Math.exp(-((x / 0.35) ** 2)) * (1 - Math.exp(-((x / 0.1) ** 2))) + 0.03 * Math.cos((x / QB) * PI), z);
  const einband = c.ding(fuege([teil(kasten(QB + 0.16, 0.045, QH + 0.14, 0.02), 'tiefblau').translate(0, 0.024, 0), ...[-1, 1].map((s) => teil(kasten(QB / 2 - 0.06, 0.05, QH - 0.02, 0.015), 'blatt2').translate(s * (QB / 4 + 0.01), 0.072, 0)), ...(fein() ? naht(kontur(QB + 0.08, QH + 0.06, 0.05), '#7d9ab2') : [])])), seiten = c.ding(blatt(QB, QH, { feld: ps.feld, d: 0.012, r: 0.03, nx: 30, nz: 3, biege: falte }), ps.stoff);
  einband.name = seiten.name = 'buch'; buch.add(einband, seiten); buch.position.set(-2.6, 0, 3.75); buch.rotation.y = 0.1; g.add(buch);
  hoere('protokoll', (l) => { ps.male((x) => { schreib(x, 'Protokoll', 0.14, 0.34, 0.25, GROSS, FARBE.tinte, 400); x.strokeStyle = '#C3CBD1'; x.lineWidth = 0.011; for (let i = 0; i < 5; i++) for (const a of [0.12, QB / 2 + 0.1]) { x.beginPath(); x.moveTo(a, 0.58 + i * 0.25); x.lineTo(a + QB / 2 - 0.24, 0.58 + i * 0.25); x.stroke(); } l.slice(-5).forEach((t, i) => { schreib(x, t, 0.16, 0.54 + i * 0.25, 0.21); schreib(x, 'Brief, von dir frei', QB / 2 + 0.12, 0.54 + i * 0.25, 0.21, HAND, FARBE.tinte, 500, QB / 2 - 0.26); }); }); neu = true; }, true);

  let x = -4.4, zx = -4.4, auf = 0, vor = 0, zieht = false, druckt = 0, ruhe = 0, ab = 0; const p = V();
  hoere('brief', (v) => { ruhe = 0; if (v === 'offen') { zx = -4.4; if (x > -1) x = -7.5; druckt = 0; } else if (v === 'vorschau') { if (!zieht) zx = -4.1; } else zx = SX - 0.17; });
  const EIN = V(-6.6, DICKE, -9.5), AUS = V(4.6, DICKE, 8);
  g.add(new Garn(340, c.faden).kurve(kurve([EIN, V(-7.6, DICKE, -5.5), V(-7.8, DICKE, -1), V(-6.9, DICKE, 1.7), V(-5.0, DICKE, 2.0), V(-3.2, DICKE, 1.6), V(-2.0, DICKE, 1.33), V(-1.4, DICKE, 1.31), V(0, DICKE, 1.31), V(1.5, DICKE, 1.31), V(2.3, DICKE, 1.5), V(3.2, DICKE, 2.4), V(3.4, DICKE, 4), V(4.2, DICKE, 6), AUS]), 340, 0).mesh);

  return {
    gruppe: g, ziel: V(0.3, 1.9, 0.3), rahmen: [new T.Box3(V(-1.85, 0, -2.7), V(1.85, 5.2, 2.95)), new T.Box3(V(SX - 1.3, 0, -1.35), V(SX + 1.3, 4.4, 1.5)), new T.Box3(V(SX - 1, 0, 1.4), V(SX + 1, 0.1, 3.4)), new T.Box3(V(-5.9, 0, -3.1), V(-2.8, 1.9, 1.15)), new T.Box3(V(-4.1, 0, 2.8), V(-1.1, 0.2, 4.8))], neig: 0.5, dreh: -0.5, ein: EIN, aus: AUS, einR: V(-1, 0, 4), ausR: V(0.4, 0, 2),
    griffe: [
      {
        trifft: (r) => (w.brief === 'durch' ? null : kastenTreffer(r, brief, brief.geometry.boundingBox!)),
        start(r) { zieht = true; aufEbene(r, 0.3, p); ab = x - p.x; ruhe = 0; },
        zug(r) { if (w.brief === 'vorschau') return; aufEbene(r, 0.3, p); zx = klemm(p.x + ab, -4.7, -2.95); if (zx > -3.1) setze('brief', 'vorschau'); ruhe = 0; },
        ende() { zieht = false; zx = w.brief === 'vorschau' ? -4.1 : -4.4; ruhe = 0; },
      },
      // Kurbel oder Torflügel antippen = freigeben
      { trifft: (r) => (w.brief !== 'vorschau' ? null : (kastenTreffer(r, rad, rad.geometry.boundingBox!) ?? kastenTreffer(r, haus, new T.Box3(V(-1.5, 0, -1.5), V(-1.2, 2.8, 1.5))))), start() {}, zug() {}, ende() { setze('brief', 'durch'); } },
    ],
    flecken: [{ o: haus, b: new T.Box3(V(-TX - 0.1, 0, -2.5), V(TX + 0.1, 0.4, 2.5)) }, { o: schrank, b: new T.Box3(V(-1.2, 0, -1.3), V(1.2, 0.4, 1.3)) }, { o: pult, b: new T.Box3(V(-1.1, 0, -0.4), V(1.1, 0.2, 0.4)) }, { o: einband, b: einband.geometry.boundingBox! }, { o: brief, b: brief.geometry.boundingBox!, y: 0.1, k: 0.6 }, { o: uk, b: uk.geometry.boundingBox!, y: 0.1, k: 0.6 }],
    schritt(dt) {
      let an = neu; neu = false;
      const durch = w.brief === 'durch', offen = durch && x < 1.95 ? 1 : 0, alt = [auf, x, vor, druckt];
      auf = naeher(auf, offen, offen ? 7 : 4, dt);
      for (const f of fluegel) f.o.rotation.y = f.z * auf * 1.62;
      rad.rotation.z = -auf * 3.4; rad2.rotation.z = greif(rad.rotation.z);
      if (durch) { if (auf > 0.86 || x > -0.9) x = Math.min(zx, x + dt * 4.6); } else x = naeher(x, zx, zieht ? 24 : 8, dt);
      vor = naeher(vor, w.brief === 'vorschau' ? 1 : 0, 8, dt);
      const drin = x > -0.1, h = weich(vor);
      brief.visible = !drin; brief.position.set(misch(x, -4.1, h), misch(0.21, 1.5, h), misch(0, -2.36, h) + Math.sin(h * PI) * 0.6); brief.rotation.set(misch(0, PI / 2 - 0.45, h), 0, 0); brief.scale.x = durch ? klemm(1.06 - (x + 2.2) * 0.13, 0.784, 1) : 1;
      zu.visible = drin && x < SX - 0.2; zu.position.set(x, 0.37, 0);
      if (durch && x > SX - 0.6) druckt = Math.min(1, druckt + dt / 1.1);
      const s = weich(druckt), sy = misch(0.3, 1, s); streifen.visible = druckt > 0; streifen.scale.set(1, sy, misch(0.2, 1, s)); streifen.position.y = (1 - sy) * hoch;
      if ([auf, x, vor, druckt].some((v, i) => Math.abs(v - alt[i]) > 1e-4)) an = true;
      return an || (ruhe += dt) < 0.3;
    },
  };
}
