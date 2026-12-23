/** Die Dinge auf dem Tisch. Jedes liegt flach, Mitte im Ursprung, Oberkante bei -z. Einheit etwa 5 cm. */
import * as T from 'three';
import { absatz, blatt, Bogen, drehRund, fein, form, FARBE, fuege, GROSS, HAND, kasten, kontur, misch, naht, niete, ring, roll, rohr, rundRechteck, schreib, teil, TEXT, V, zeilen, zufall, type Farbe } from './kit';

const PI = Math.PI;
/** Umschlag: Rumpf mit Klappen-Falzen, Briefmarke, Anschrift */
export function umschlag(b: Bogen, farbe: Farbe = 'blatt', name = 'Rechnung', bb = 2.3, h = 1.55) {
  const f = b.feld(bb, h, (c) => {
    schreib(c, name, bb * 0.42, h * 0.58, 0.2); zeilen(c, bb * 0.42, h * 0.7, bb * 0.42, 2, 0.15, 0.018, '#7d8890'); zeilen(c, 0.14, 0.2, 0.6, 2, 0.1, 0.014, '#aeb7bd');
    c.strokeStyle = '#8b969e'; c.lineWidth = 0.014; for (let i = 0; i < 4; i++) { c.beginPath(); for (let x = 0; x < 0.7; x += 0.04) c.lineTo(bb - 1.05 + x, 0.2 + i * 0.07 + Math.sin(x * 16) * 0.018); c.stroke(); }
    c.beginPath(); c.arc(bb - 0.72, 0.34, 0.2, 0, 7); c.stroke(); schreib(c, '22.12.', bb - 0.86, 0.37, 0.1, TEXT, '#8b969e', 600);
    c.strokeStyle = 'rgba(40,55,70,.13)'; c.lineWidth = 0.02; c.beginPath(); c.moveTo(0, h); c.lineTo(bb * 0.5, h * 0.42); c.lineTo(bb, h); c.moveTo(0, 0); c.lineTo(bb * 0.36, h * 0.52); c.stroke();
  });
  const beule = (x: number, z: number) => V(x, 0.045 * Math.cos((x / bb) * PI) * Math.cos((z / h) * PI), z);
  const t = [blatt(bb, h, { biege: beule, d: 0.02, farbe, feld: f, r: 0.04 }), blatt(bb, h, { biege: (x, z) => V(x, -0.05 - 0.02 * Math.cos((x / bb) * PI), z), d: 0.02, farbe, r: 0.04 })];
  t.push(teil(kasten(bb - 0.03, 0.05, h - 0.03, 0.02), farbe).translate(0, -0.025, 0));
  // Marke mit gezähntem Rand
  const m = new T.Shape(), mb = 0.32, mh = 0.4, n = 7; const punkte: [number, number][] = [];
  const kante = (x0: number, y0: number, x1: number, y1: number, k: number) => { for (let i = 0; i < k * 4; i++) { const u = i / (k * 4), z = Math.abs(Math.sin(u * k * PI)) * 0.022; const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy); punkte.push([x0 + dx * u - (dy / l) * -z, y0 + dy * u + (dx / l) * -z * -1]); } };
  kante(0, 0, mb, 0, n - 1); kante(mb, 0, mb, mh, n); kante(mb, mh, 0, mh, n - 1); kante(0, mh, 0, 0, n);
  punkte.forEach(([x, y], i) => (i ? m.lineTo(x, y) : m.moveTo(x, y)));
  t.push(teil(new T.ExtrudeGeometry(m, { depth: 0.012, bevelEnabled: false }), 'blatt').rotateX(-PI / 2).translate(bb / 2 - 0.48, 0.045, -h / 2 + 0.52));
  t.push(teil(kasten(0.24, 0.014, 0.31, 0.005), 'tiefblau').translate(bb / 2 - 0.32, 0.055, -h / 2 + 0.32));
  t.push(teil(drehRund([[0, 0], [0.06, 0.01], [0.07, 0]], 8, 16), 'butter').translate(bb / 2 - 0.32, 0.062, -h / 2 + 0.28));
  return fuege(t);
}
export function kalender(b: Bogen) {
  const f = b.feld(1.6, 1.75, (c) => { c.fillStyle = FARBE.tiefblau; c.fillRect(0, 0, 1.6, 0.46); schreib(c, 'Dienstag', 0.12, 0.38, 0.2, TEXT, '#fff', 600); schreib(c, '22', 0.24, 1.4, 1.02, GROSS, FARBE.tinte, 400); schreib(c, '14 Uhr Tischlerei!', 0.14, 1.66, 0.2); schreib(c, 'Dez', 1.2, 0.36, 0.13, TEXT, '#c9d6e0', 550); c.strokeStyle = '#9aa5ad'; c.lineWidth = 0.012; c.setLineDash([0.03, 0.035]); c.beginPath(); c.moveTo(0.04, 0.52); c.lineTo(1.56, 0.52); c.stroke(); });
  const t: T.BufferGeometry[] = [teil(kasten(1.62, 0.05, 1.78, 0.02), 'pappe').translate(0, -0.13, 0)];
  for (let i = 0; i < 5; i++) t.push(blatt(1.58, 1.72, { r: 0.05, d: 0.022, nx: 3, nz: 3, farbe: i % 2 ? 'blatt2' : 'blatt' }).rotateY((i - 2) * 0.004).translate(0, -0.095 + i * 0.027, 0.01));
  t.push(blatt(1.6, 1.75, { feld: f, r: 0.05, d: 0.02, nx: 10, nz: 16, unten: 'blatt2', biege: (x, z) => { const q = Math.max(0, (z + x * 0.5 - 0.35) / 1.2); return V(x, 0.04 + q * q * 0.75, z - q * q * 0.25); } }));
  for (let i = 0; i < 9; i++) t.push(teil(ring(0.105, 0.017, 8, 20), 'metall', { m: 0.95, r: 0.3 }).rotateY(PI / 2).translate(-0.68 + i * 0.17, -0.04, -0.88));
  return fuege(t);
}
export function block(b: Bogen, farbe: Farbe, text: string, dick = 6) {
  const f = b.feld(1, 1, (c) => { absatz(c, text, 0.1, 0.32, 0.25, 0.84, 1); });
  const t: T.BufferGeometry[] = []; const z = zufall(text.length);
  for (let i = 0; i < dick; i++) t.push(blatt(1, 1, { r: 0.015, d: 0.03, nx: 2, nz: 2, farbe }).rotateY((z() - 0.5) * 0.03).translate(0, -0.03 * (dick - i), 0));
  t.push(blatt(1, 1, { r: 0.015, d: 0.014, farbe, feld: f, nx: 10, nz: 14, biege: roll(1, 0.3) }));
  return fuege(t);
}
export function haftzettel(b: Bogen, farbe: Farbe, text: string, g = 0.25, staerke = 0.2) {
  const f = b.feld(1, 1, (c) => { c.fillStyle = 'rgba(20,30,40,.05)'; c.fillRect(0, 0, 1, 0.16); c.strokeStyle = 'rgba(20,30,40,.1)'; c.lineWidth = 0.008; c.beginPath(); c.moveTo(0, 0.165); c.lineTo(1, 0.165); c.moveTo(0.02, 0.72); c.lineTo(0.98, 0.66); c.stroke(); absatz(c, text, 0.09, 0.36, g, 0.86, 0.98); });
  return fuege([blatt(1, 1, { r: 0.012, d: 0.016, farbe, feld: f, nx: 10, nz: 14, biege: roll(1, staerke) })]);
}
export function hoerer() {
  const t: T.BufferGeometry[] = []; const c: Farbe = 'tiefblau';
  // Griff: ein Querschnitt, der entlang einer flachen Kurve wächst und schrumpft
  const k = new T.CatmullRomCurve3([V(-0.98, 0.02, 0), V(-0.7, 0.24, 0), V(0, 0.36, 0), V(0.7, 0.24, 0), V(0.98, 0.02, 0)]), n = 36, s = 18;
  const pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= n; i++) { const u = i / n, p = k.getPoint(u), tt = k.getTangent(u), nn = V(-tt.y, tt.x, 0), br = misch(0.24, 0.2, Math.sin(u * PI)), h = misch(0.17, 0.12, Math.sin(u * PI)); for (let j = 0; j < s; j++) { const a = (j / s) * PI * 2, ca = Math.cos(a), sa = Math.sin(a), e = 0.62; const x = Math.sign(ca) * Math.abs(ca) ** e * br, y = Math.sign(sa) * Math.abs(sa) ** e * h; pos.push(p.x + nn.x * y, p.y + nn.y * y, x); } }
  for (let i = 0; i < n; i++) for (let j = 0; j < s; j++) { const a = i * s + j, b2 = i * s + ((j + 1) % s), d = a + s, e2 = b2 + s; idx.push(a, b2, d, b2, e2, d); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); t.push(teil(g, c, { r: 0.5 }));
  for (const s2 of [-1, 1]) {
    const m = drehRund([[0, -0.3], [0.3, -0.3], [0.37, -0.27], [0.385, -0.2], [0.36, -0.08], [0.3, 0.06], [0.16, 0.15], [0, 0.17]], 30, 36);
    t.push(teil(m, c, { r: 0.5 }).rotateZ(-s2 * 0.24).translate(s2 * 0.95, 0.02, 0));
    t.push(teil(ring(0.3, 0.018, 8, 32), 'tinte', { r: 0.5 }).rotateX(PI / 2).translate(0, -0.29, 0).rotateZ(-s2 * 0.24).translate(s2 * 0.95, 0.02, 0));
    for (let i = 0; i < 7; i++) { const a = (i / 6) * PI * 2, r = i === 6 ? 0 : 0.14; t.push(teil(new T.CylinderGeometry(0.026, 0.026, 0.02, 10), 'tinte').translate(Math.cos(a) * r, -0.305, Math.sin(a) * r).rotateZ(-s2 * 0.24).translate(s2 * 0.95, 0.02, 0)); }
  }
  t.push(teil(kasten(0.2, 0.05, 0.12, 0.024), 'blatt', { r: 0.4 }).translate(0, 0.485, 0)); // Knopf
  if (fein()) for (const s2 of [-1, 1]) t.push(teil(ring(0.372, 0.008, 5, 36), '#5b7a93', { r: 0.4 }).rotateX(PI / 2).translate(0, -0.13, 0).rotateZ(-s2 * 0.24).translate(s2 * 0.95, 0.02, 0), niete(0.035, 'metall').translate(s2 * 0.52, 0.41, 0));
  // Kabelansatz mit gedrehter Schnur
  const w: T.Vector3[] = []; for (let i = 0; i <= 110; i++) { const u = i / 110; w.push(V(1.28 + u * 0.75, -0.14 - 0.05 * Math.sin(u * PI) + Math.sin(u * 62) * 0.075, Math.cos(u * 62) * 0.075 + 0.25 * u * u)); }
  t.push(teil(rohr(w, 0.02, 260, 6), 'tinte', { r: 0.55 }), teil(new T.CylinderGeometry(0.05, 0.035, 0.14, 12), 'tinte', { r: 0.5 }).rotateZ(PI / 2).translate(1.27, -0.1, 0));
  return fuege(t);
}
export function schluessel(b: Bogen) {
  const f = new T.Shape(); f.moveTo(0.2, -0.085); f.lineTo(1.12, -0.085); f.lineTo(1.2, 0); f.lineTo(1.12, 0.085);
  for (const [x, y] of [[1.02, 0.085], [0.98, 0.03], [0.9, 0.085], [0.83, 0.01], [0.76, 0.07], [0.7, 0.03], [0.62, 0.085], [0.55, 0.02], [0.48, 0.085]]) f.lineTo(x, y);
  f.lineTo(0.22, 0.085); f.bezierCurveTo(0.2, 0.36, -0.1, 0.42, -0.28, 0.3); f.bezierCurveTo(-0.46, 0.18, -0.46, -0.18, -0.28, -0.3); f.bezierCurveTo(-0.1, -0.42, 0.2, -0.36, 0.2, -0.085);
  const l = new T.Path(); l.absarc(-0.24, 0, 0.09, 0, PI * 2, true); f.holes.push(l);
  const t = [teil(form(f, 0.04, 0.014, 14), 'messing', { m: 0.9, r: 0.34 }).rotateX(-PI / 2).translate(0, -0.02, 0), teil(kasten(0.8, 0.012, 0.03, 0.005), '#8f7437', { m: 0.8, r: 0.5 }).translate(0.7, 0.036, 0.03)];
  t.push(teil(ring(0.22, 0.02, 8, 36), 'metall', { m: 0.95, r: 0.28 }).rotateX(PI / 2 - 0.2).translate(-0.42, 0.04, 0));
  { const k2 = new T.Shape(); k2.absarc(0, 0, 0.17, 0.4, PI * 2 - 0.4, false); k2.lineTo(0.62, -0.05); k2.lineTo(0.66, 0); k2.lineTo(0.62, 0.05); k2.lineTo(0.56, 0.02); k2.lineTo(0.5, 0.05); k2.lineTo(0.42, 0.02); k2.closePath(); const l2 = new T.Path(); l2.absarc(-0.06, 0, 0.055, 0, 7, true); k2.holes.push(l2); t.push(teil(form(k2, 0.02, 0.01, 10), 'metall', { m: 0.95, r: 0.32 }).rotateX(-PI / 2).rotateY(-0.75).translate(-0.33, 0.055, 0.34)); }
  const fe = b.feld(0.8, 0.45, (c) => schreib(c, 'Werkstatt', 0.2, 0.29, 0.2, HAND, FARBE.tinte, 600, 0.56));
  const a = new T.Shape(); a.moveTo(-0.4, 0); a.lineTo(-0.26, 0.225); a.lineTo(0.4, 0.225); a.lineTo(0.4, -0.225); a.lineTo(-0.26, -0.225); const h = new T.Path(); h.absarc(-0.28, 0, 0.04, 0, 7, true); a.holes.push(h);
  t.push(teil(form(a, 0.015, 0.006, 8), 'pappe', { feld: fe, druck: 'vorn' }).rotateX(-PI / 2).rotateY(PI - 0.35 + PI).translate(-1.05, 0.0, -0.3));
  t.push(teil(rohr([V(-0.62, 0.05, 0), V(-0.72, 0.1, -0.1), V(-0.92, 0.03, -0.2)], 0.012, 12, 6), 'pappeD'));
  return fuege(t).translate(-0.0, 0, 0.05);
}
export function visitenkarte(b: Bogen, name: string, beruf: string, farbe: Farbe = 'blatt') {
  const f = b.feld(1.4, 0.88, (c) => { schreib(c, name, 0.12, 0.36, 0.17, GROSS, FARBE.tinte, 400); schreib(c, beruf, 0.12, 0.53, 0.1, TEXT, FARBE.tinte2, 450); zeilen(c, 0.12, 0.7, 0.55, 2, 0.08, 0.016); c.fillStyle = '#9db4a0'; c.beginPath(); c.arc(1.18, 0.66, 0.12, 0, 7); c.fill(); });
  const falz = (x: number, z: number) => { const q = Math.max(0, x * 0.7 - z * 0.7 - 0.52); return V(x - q * 0.45, q * 0.95, z + q * 0.45); };
  return fuege([blatt(1.4, 0.88, { farbe, feld: f, d: 0.024, r: 0.03, nx: 18, nz: 14, biege: falz })]);
}
export function klemmbrett(b: Bogen) {
  const f = b.feld(1.75, 2.3, (c) => {
    schreib(c, 'Heute', 0.16, 0.44, 0.34, GROSS, FARBE.tinte, 400); const p = ['Angebot schreiben', 'Brandt anrufen', 'Rechnung 14 suchen', 'Leim kaufen', 'Belege sortieren', 'Termin verschieben'];
    p.forEach((s, i) => { const y = 0.78 + i * 0.25; c.strokeStyle = FARBE.tinte2; c.lineWidth = 0.02; c.strokeRect(0.16, y - 0.13, 0.14, 0.14); if (i === 1 || i === 3) { c.lineWidth = 0.035; c.strokeStyle = FARBE.tinte; c.beginPath(); c.moveTo(0.18, y - 0.08); c.lineTo(0.23, y - 0.01); c.lineTo(0.35, y - 0.18); c.stroke(); } schreib(c, s, 0.4, y, 0.2); });
  });
  const br = new T.Shape(); rundRechteck(2, 2.75, 0.12, -1, -1.375, br);
  const loch = new T.Path(); loch.absarc(0, 1.27, 0.05, 0, 7, true); br.holes.push(loch);
  const t = [teil(form(br, 0.05, 0.02), 'pappeD').rotateX(-PI / 2).translate(0, -0.07, 0), blatt(1.75, 2.3, { r: 0.02, nx: 2, nz: 2 }).rotateY(0.02).translate(0, 0.012, 0.14), blatt(1.75, 2.3, { r: 0.02, feld: f, nx: 12, nz: 16, unten: 'blatt2', biege: (x, z) => { const q = Math.max(0, (z - x * 0.6 - 0.5) / 1.4); return V(x, 0.032 + q * q * 0.6, z - q * q * 0.18); } }).translate(0, 0, 0.14)];
  // Klemme: gebogenes Blech plus Rolle
  const kl = new T.Shape(); kl.moveTo(-0.42, 0); kl.lineTo(0.42, 0); kl.lineTo(0.36, 0.2); kl.bezierCurveTo(0.3, 0.34, 0.16, 0.3, 0.14, 0.42); kl.lineTo(-0.14, 0.42); kl.bezierCurveTo(-0.16, 0.3, -0.3, 0.34, -0.36, 0.2); kl.closePath();
  t.push(teil(form(kl, 0.02, 0.012), 'metall', { m: 0.95, r: 0.32 }).rotateX(-PI / 2 + 0.16).translate(0, 0.07, -0.92));
  t.push(teil(new T.CapsuleGeometry(0.05, 0.78, 6, 14), 'metall', { m: 0.95, r: 0.25 }).rotateZ(PI / 2).translate(0, 0.075, -0.93));
  if (fein()) t.push(...naht(kontur(1.9, 2.65, 0.004).concat(V(-0.95, 0.004, -1.325)), '#8f774f', 0.16, 0.007));
  for (const x of [-0.3, 0.3]) t.push(teil(drehRund([[0, 0.03], [0.05, 0.022], [0.065, 0]], 6, 14), 'messing', { m: 0.9, r: 0.35 }).translate(x, 0.11, -1.02));
  return fuege(t);
}
export function tasse() {
  const g = 'himmel', t = [teil(drehRund([[0, -0.6], [0.4, -0.6], [0.5, -0.57], [0.56, -0.45], [0.6, 0], [0.615, 0.5], [0.61, 0.585], [0.585, 0.6], [0.56, 0.58], [0.55, 0.45], [0.535, 0], [0.48, -0.44], [0.36, -0.5], [0, -0.5]], 70, 56), g, { r: 0.32 })];
  t.push(teil(ring(0.592, 0.021, 8, 56), 'tiefblau', { r: 0.4 }).rotateX(PI / 2).translate(0, 0.585, 0));
  t.push(teil(rohr([V(0.57, 0.32, 0), V(0.8, 0.38, 0), V(0.99, 0.2, 0), V(0.98, -0.1, 0), V(0.8, -0.3, 0), V(0.55, -0.33, 0)], 0.075, 40, 14), g, { r: 0.32 }));
  t.push(teil(new T.CircleGeometry(0.548, 44).rotateX(-PI / 2), '#4b3426', { r: 0.12 }).translate(0, 0.36, 0), teil(ring(0.46, 0.012, 6, 40, 4.4), '#8a6a4d', { r: 0.3 }).rotateX(PI / 2).translate(0.02, 0.365, 0));
  t.push(teil(ring(0.44, 0.03, 8, 40), 'pappe', { r: 0.9 }).rotateX(PI / 2).translate(0, -0.585, 0), ...[-0.2, -0.14].map((y) => teil(ring(0.594, 0.01, 6, 48), '#C8DCEB', { r: 0.3 }).rotateX(PI / 2).translate(0, y, 0)));
  return fuege(t);
}
export function klammer(farbe: Farbe | string = 'metall') {
  const p = [V(-0.3, 0, 0.1), V(0.32, 0, 0.1), V(0.43, 0, 0.0), V(0.32, 0, -0.1), V(-0.36, 0.01, -0.1), V(-0.5, 0.025, 0.025), V(-0.36, 0.03, 0.155), V(0.42, 0.02, 0.155), V(0.56, 0.01, 0.01), V(0.42, 0, -0.155), V(-0.18, 0, -0.155)];
  return fuege([teil(rohr(p, 0.02, 150, 8), farbe, { m: 0.95, r: 0.28 })]);
}
export function ordner(b: Bogen, titel = 'Belege 2026') {
  const f = b.feld(0.5, 1.5, (c) => { c.fillStyle = '#fff'; c.fillRect(0, 0, 0.5, 1.5); c.save(); c.translate(0.34, 1.4); c.rotate(-PI / 2); schreib(c, titel, 0, 0, 0.24, GROSS, FARBE.tinte, 400); c.restore(); });
  const t: T.BufferGeometry[] = [], D = 0.66, B = 2.2, H = 2.55, C: Farbe = 'salbei';
  t.push(teil(kasten(B, 0.05, H, 0.022), C).translate(0, D / 2, 0), teil(kasten(B, 0.05, H, 0.022), C).translate(0, -D / 2, 0));
  t.push(teil(drehRund([[0.0, -H / 2], [D / 2 - 0.02, -H / 2], [D / 2 + 0.02, -H / 2 + 0.02], [D / 2 + 0.02, H / 2 - 0.02], [D / 2 - 0.02, H / 2], [0, H / 2]], 24, 32), C).scale(0.36, 1, 1).rotateX(PI / 2).translate(-B / 2 + 0.04, 0, 0));
  for (let i = 0; i < 9; i++) t.push(blatt(B - 0.2 - (i % 3) * 0.03, H - 0.12 - (i % 2) * 0.05, { d: 0.045, r: 0.02, nx: 2, nz: 2, farbe: i % 3 === 1 ? 'butter' : i % 2 ? 'blatt2' : 'blatt' }).rotateY((i % 4 - 1.5) * 0.006).translate(0.08, -0.25 + i * 0.058, 0));
  t.push(teil(blatt(0.5, 1.5, { feld: f, d: 0.012, r: 0.03, nx: 2, nz: 2 }), 'blatt').translate(0.55, D / 2 + 0.034, 0.1)); // Schild
  t.push(teil(ring(0.13, 0.028, 10, 32), 'metall', { m: 0.95, r: 0.28 }).rotateX(PI / 2).translate(-0.72, D / 2 + 0.03, 0.78));
  t.push(teil(kasten(0.05, 0.03, H - 0.2, 0.012), '#93b08c').translate(-0.96, D / 2 + 0.02, 0));
  t.push(...[-0.29, 0.29].map((x) => teil(kasten(0.03, 0.03, 1.56, 0.01), 'metall', { m: 0.9, r: 0.35 }).translate(0.55 + x * 0.93, D / 2 + 0.036, 0.1)), ...[-1, 1].map((z) => teil(kasten(0.57, 0.03, 0.03, 0.01), 'metall', { m: 0.9, r: 0.35 }).translate(0.55, D / 2 + 0.036, 0.1 + z * 0.77)));
  for (const y of [-1, 1]) for (const z of [-1, 1]) { const e = new T.Shape(); e.moveTo(0, 0); e.lineTo(-0.24, 0); e.quadraticCurveTo(-0.08, 0.08, 0, 0.24); e.closePath(); t.push(teil(form(e, 0.012, 0.006, 6), 'metall', { m: 0.95, r: 0.3 }).rotateX(-PI / 2).scale(1, 1, z).translate(B / 2 + 0.004, y * (D / 2 + 0.024) - 0.006, z * (H / 2 + 0.004))); }
  if (fein()) t.push(...naht([V(-0.8, D / 2 + 0.026, -H / 2 + 0.1), V(0, D / 2 + 0.026, -H / 2 + 0.1), V(B / 2 - 0.3, D / 2 + 0.026, -H / 2 + 0.1)], '#dfeadb'), ...naht([V(-0.8, D / 2 + 0.026, H / 2 - 0.1), V(0, D / 2 + 0.026, H / 2 - 0.1), V(B / 2 - 0.3, D / 2 + 0.026, H / 2 - 0.1)], '#dfeadb'));
  return fuege(t);
}
export function bleistift(farbe: Farbe = 'butter') {
  const t: T.BufferGeometry[] = []; const s = new T.Shape(); for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2 + PI / 6; i ? s.lineTo(Math.cos(a) * 0.088, Math.sin(a) * 0.088) : s.moveTo(Math.cos(a) * 0.088, Math.sin(a) * 0.088); }
  t.push(teil(form(s, 1.7, 0.012, 2), farbe, { r: 0.45 }).rotateY(PI / 2).translate(-0.9, 0, 0));
  t.push(teil(new T.CylinderGeometry(0.03, 0.1, 0.3, 24), 'holz').rotateZ(-PI / 2).translate(0.97, 0, 0), teil(new T.ConeGeometry(0.031, 0.1, 16), 'tinte', { r: 0.4 }).rotateZ(-PI / 2).translate(1.17, 0, 0));
  t.push(teil(drehRund([[0.098, 0], [0.108, 0.02], [0.098, 0.04], [0.108, 0.07], [0.098, 0.1], [0.108, 0.13], [0.1, 0.18]], 20, 24), 'metall', { m: 0.95, r: 0.3 }).rotateZ(PI / 2).translate(-0.9, 0, 0), teil(new T.CapsuleGeometry(0.09, 0.08, 6, 20), 'rose').rotateZ(PI / 2).translate(-1.13, 0, 0));
  t.push(teil(kasten(0.5, 0.004, 0.05, 0.002), 'messing', { m: 0.8, r: 0.4 }).translate(0.3, 0.079, 0));
  return fuege(t);
}
export function handy() {
  const t = [teil(kasten(1, 0.12, 2, 0.055, 5), 'tinte', { r: 0.42 }), teil(kasten(0.9, 0.012, 1.88, 0.005), '#DCE4EA', { r: 0.6 }).translate(0, 0.061, 0)];
  const f: Farbe[] = ['butter', 'himmel', 'salbei', 'flieder', 'rose', 'tiefblau', 'blatt', 'salbei', 'butter', 'flieder']; // zehn Programme
  f.forEach((c, i) => t.push(teil(kasten(0.19, 0.035, 0.19, 0.017), c).translate(-0.29 + (i % 3) * 0.29, 0.078, -0.56 + Math.floor(i / 3) * 0.32)));
  t.push(teil(kasten(0.26, 0.014, 0.05, 0.006), 'tinte', { r: 0.4 }).translate(0, 0.068, -0.82), teil(kasten(0.02, 0.05, 0.3, 0.009), 'tinte2', { r: 0.4 }).translate(0.505, 0, -0.35), teil(ring(0.02, 0.006, 6, 14), 'tinte2').rotateX(PI / 2).translate(0.22, 0.068, -0.82), teil(kasten(0.3, 0.008, 0.02, 0.003), 'tinte2').translate(0, 0.068, 0.86));
  return fuege(t);
}
export function knuell() {
  const g = new T.IcosahedronGeometry(0.44, 5), p = g.attributes.position, v = V(), z = zufall(4), e = Array.from({ length: 26 }, () => [V(z() - 0.5, z() - 0.5, z() - 0.5).normalize(), 0.3 + z() * 0.12] as const);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); let r = 0.46; const n = v.clone().normalize(); for (const [d, a] of e) { const c = n.dot(d); if (c > 0.3) r = Math.min(r, a / c); } r += 0.02 * Math.sin(n.x * 17 + n.y * 13) * Math.sin(n.z * 19); v.copy(n).multiplyScalar(r); p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); return fuege([teil(g, 'blatt')]);
}
export function bon(b: Bogen) {
  const f = b.feld(0.85, 2.5, (c) => { schreib(c, 'Baumarkt', 0.14, 0.3, 0.16, GROSS, FARBE.tinte, 400); for (let i = 0; i < 9; i++) { zeilen(c, 0.1, 0.55 + i * 0.17, 0.4 + (i * 7 % 3) * 0.07, 1, 0, 0.02, '#75818a'); c.strokeStyle = '#75818a'; c.beginPath(); c.moveTo(0.62, 0.55 + i * 0.17); c.lineTo(0.75, 0.55 + i * 0.17); c.stroke(); } schreib(c, 'Summe', 0.1, 2.24, 0.14, TEXT, FARBE.tinte, 650); c.fillStyle = FARBE.tinte; for (let x = 0.12, i = 0; x < 0.72; i++) { const d = 0.008 + ((i * 7) % 4) * 0.006; c.fillRect(x, 2.32, d, 0.11); x += d + 0.012 + ((i * 5) % 3) * 0.006; } });
  return fuege([blatt(0.85, 2.5, { feld: f, r: 0.01, d: 0.012, nx: 4, nz: 46, biege: (x, z) => { const s = z + 1.25; const e = s - 1.55; if (e <= 0) return V(x, 0.03 * Math.sin(s * 3.2), z); const r = 0.3, a = Math.min(e / r, 3.9), y0 = 0.03 * Math.sin(1.55 * 3.2); return V(x, y0 + r * (1 - Math.cos(a)), 0.3 + r * Math.sin(a)); } })]);
}
export function stempel() {
  const t = [teil(drehRund([[0, 1.0], [0.16, 0.98], [0.23, 0.86], [0.2, 0.72], [0.1, 0.58], [0.085, 0.4], [0.13, 0.22], [0.26, 0.14], [0.3, 0.08], [0.3, 0]], 40, 36), 'holzD', { r: 0.4 }), teil(kasten(0.95, 0.14, 0.5, 0.04), 'holz', { r: 0.6 }).translate(0, -0.05, 0), teil(kasten(0.88, 0.06, 0.44, 0.02), 'tiefblau').translate(0, -0.14, 0), teil(ring(0.092, 0.018, 8, 28), 'messing', { m: 0.9, r: 0.35 }).rotateX(PI / 2).translate(0, 0.42, 0), teil(kasten(0.5, 0.012, 0.02, 0.004), 'pappeD').translate(0, 0.022, 0.16)];
  return fuege(t).translate(0, -0.42, 0);
}
/** Pappschild mit Loch, hängt am Faden */
export function anhaenger(b: Bogen, text: string, bb = 1.15) {
  const f = b.feld(bb, 0.55, (c) => schreib(c, text, 0.3, 0.37, 0.32, HAND, FARBE.tinte, 600, bb - 0.38));
  const a = new T.Shape(); a.moveTo(0, 0); a.lineTo(0.16, 0.275); a.lineTo(bb, 0.275); a.lineTo(bb, -0.275); a.lineTo(0.16, -0.275); const h = new T.Path(); h.absarc(0.16, 0, 0.05, 0, 7, true); a.holes.push(h);
  return fuege([teil(form(a, 0.02, 0.008, 10), 'blatt', { feld: f, druck: 'vorn' }).rotateX(-PI / 2), teil(ring(0.066, 0.016, 8, 20), 'messing', { m: 0.9, r: 0.35 }).rotateX(PI / 2).translate(0.16, 0.026, 0)]);
}
/** spalt: Abstand der Backen von der Mitte, dazwischen klemmen Faden und Zettel */
export function waescheklammer(spalt = 0.15) {
  const t: T.BufferGeometry[] = [];
  for (const s of [-1, 1]) { const k = new T.Shape(); k.moveTo(0.012, -0.34); k.lineTo(0.05, -0.37); k.lineTo(0.09, -0.1); k.lineTo(0.13, 0.32); k.lineTo(0.085, 0.36); k.lineTo(0.04, 0.02); k.quadraticCurveTo(0.0, -0.03, 0.02, -0.1); k.closePath(); t.push(teil(form(k, 0.13, 0.012, 4), 'holz').scale(s, 1, 1).rotateZ(s * 0.1).translate(s * spalt, 0, -0.065)); }
  // gespiegelte Hälfte: Wicklung drehen
  const i = t[0].index!; for (let k = 0; k < i.count; k += 3) { const a = i.getX(k); i.setX(k, i.getX(k + 1)); i.setX(k + 1, a); }
  for (const z of [-0.035, 0, 0.035]) t.push(teil(ring(0.05, 0.013, 6, 18), 'metall', { m: 0.95, r: 0.3 }).translate(0, 0.17, z)); t.push(teil(new T.CylinderGeometry(0.013, 0.013, 2 * spalt + 0.16, 8), 'metall', { m: 0.95, r: 0.3 }).rotateZ(PI / 2 - 0.12).translate(0, 0.21, 0.05), teil(new T.CylinderGeometry(0.013, 0.013, 2 * spalt + 0.16, 8), 'metall', { m: 0.95, r: 0.3 }).rotateZ(PI / 2 + 0.12).translate(0, 0.21, -0.05));
  return fuege(t);
}
