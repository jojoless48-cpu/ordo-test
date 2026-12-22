/** Kapitel 4: die Schleuse. Brief → Vorschau → Freigabe → verschnürt hindurch; der Server druckt nur Zeichensalat. */
import * as T from 'three';
import { absatz, blatt, drehRund, FARBE, form, fuege, GROSS, kasten, klemm, misch, naeher, Schrift, schreib, teil, V, weich } from './kit';
import { DICKE, Garn } from './faden';
import { aufEbene, kastenTreffer, type Kontext, type Station } from './buehne';
import { kurve } from './s23';
import { hoere, setze, w } from '../zustand';
const PI = Math.PI;

/** Faden kreuzweise um einen Umschlag (b × h, Dicke d), samt Schleife. Liegt um den Ursprung. */
export function schnuerung(stoff: T.Material, b: number, h: number, d: number, r = 0.045) {
  const g = new T.Group(), y = d / 2 + r * 0.7;
  const um = (hx: number, hz: number) => {
    const x = hx ? hx + r * 0.7 : 0, z = hz ? hz + r * 0.7 : 0;
    return [V(0, y * 1.2, 0), V(x * 0.97, y, z * 0.97), V(x, 0, z), V(x * 0.97, -y, z * 0.97), V(0, -y, 0), V(-x * 0.97, -y, -z * 0.97), V(-x, 0, -z), V(-x * 0.97, y, -z * 0.97), V(0, y * 1.2, 0)];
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
    for (const [q, k] of [[0, r * 0.84], [0.22, r], [0.5, r], [0.72, r * 0.84]] as const) {
      const x = Math.cos(a + d * q) * k, y = Math.sin(a + d * q) * k;
      if (i === 0 && q === 0) s.moveTo(x, y); else s.lineTo(x, y);
    }
  }
  s.closePath();
  for (let i = 0; i < 5; i++) { const a = (i / 5) * 2 * PI, h = new T.Path(); h.absarc(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, r * 0.17, 0, 7, true); s.holes.push(h); }
  return form(s, t, 0.02, 10);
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
    return form(s, 0.16, 0.03, 20).rotateY(-PI / 2);
  };
  const t: T.BufferGeometry[] = [teil(giebel(), 'blatt').translate(-TX, 0, 0), teil(giebel(), 'blatt2').translate(TX + 0.1, 0, 0)];
  for (const z of [-1, 1]) t.push(teil(kasten(2 * TX, 3.5, 0.14, 0.03), 'blatt').translate(0, 1.75, z * 2.46), teil(kasten(2 * TX, 2, 0.1, 0.03), 'blatt2').translate(0, 1, z * 1.56));
  const dach = Math.atan2(1.55, 2.55), dl = Math.hypot(1.55, 2.55) + 0.42;
  for (const z of [-1, 1]) {
    t.push(teil(kasten(2 * TX + 0.75, 0.12, dl, 0.04), 'tiefblau').translate(0, 0, z * (dl / 2 - 0.02)).rotateX(z * dach).translate(0, 5.12, 0));
    for (let i = 1; i < 6; i++) t.push(teil(kasten(2 * TX + 0.77, 0.035, 0.05, 0.015), '#2F495F').translate(0, 0.07, (z * (i * dl)) / 6).rotateX(z * dach).translate(0, 5.12, 0));
  }
  t.push(teil(new T.CapsuleGeometry(0.08, 2 * TX + 0.66, 6, 14), '#2F495F').rotateZ(PI / 2).translate(0, 5.18, 0));
  for (let i = 0; i < 9; i++) { const a = ((i + 0.5) / 9) * PI; t.push(teil(kasten(0.1, 0.34, 0.46, 0.03), i % 2 ? 'pappe' : '#DCCBB2').rotateX(-(a - PI / 2)).translate(-TX - 0.2, TH - 1 + Math.sin(a) * (TZ - 0.06), Math.cos(a) * (TZ - 0.06))); }
  for (const z of [-1, 1]) for (let i = 0; i < 4; i++) t.push(teil(kasten(0.1, 0.38, 0.34, 0.03), i % 2 ? '#DCCBB2' : 'pappe').translate(-TX - 0.2, 0.22 + i * 0.41, z * (TZ - 0.05)));
  t.push(blatt(2, 0.62, { feld: b.feld(2, 0.62, (x) => schreib(x, 'Schleuse', 0.22, 0.43, 0.38, GROSS, FARBE.tinte, 400)), farbe: 'butter', d: 0.04, r: 0.05, nx: 2, nz: 2 }).rotateX(PI / 2).rotateY(-PI / 2).translate(-TX - 0.24, 3.86, 0));
  const haus = c.ding(fuege(t)); g.add(haus);

  // Laufbahn mit Schienen und Schwellen
  const bahn: T.BufferGeometry[] = [blatt(15, 2.3, { farbe: '#D7DDE1', d: 0.05, r: 0.12, nx: 2, nz: 2 }).translate(0.4, 0.03, 0)];
  for (const z of [-1, 1]) bahn.push(teil(kasten(15, 0.09, 0.09, 0.03), 'tinte2', { r: 0.5 }).translate(0.4, 0.09, z * 0.95));
  for (let i = 0; i < 25; i++) bahn.push(teil(kasten(0.16, 0.035, 2.1, 0.015), 'holzD').translate(-6.8 + i * 0.6, 0.065, 0));
  g.add(c.ding(fuege(bahn)));

  // Torflügel mit Brettern, Riegeln, Strebe, Ring
  const fluegel = [-1, 1].map((z) => {
    const p: T.BufferGeometry[] = [], B = TZ - 0.29, s = new T.Shape(); s.moveTo(0, 0); s.lineTo(B, 0); s.lineTo(B, TH - 1 + B);
    for (let i = 1; i <= 12; i++) { const x = B * (1 - i / 12); s.lineTo(x, TH - 1 + Math.sqrt(Math.max(0, B * B - (B - x) ** 2))); } s.closePath();
    p.push(teil(form(s, 0.1, 0.02, 6), 'holz'));
    for (let i = 1; i < 5; i++) p.push(teil(kasten(0.02, 2.1, 0.02, 0.005), 'pappeD').translate((i * B) / 5, 1.15, 0.125));
    p.push(teil(kasten(B - 0.08, 0.17, 0.07, 0.025), 'holzD').translate(B / 2, 0.32, 0.15), teil(kasten(B - 0.08, 0.17, 0.07, 0.025), 'holzD').translate(B / 2, 1.75, 0.15), teil(kasten(1.86, 0.15, 0.06, 0.025), 'holzD').rotateZ(0.78).translate(B / 2, 1.03, 0.15));
    for (const y of [0.32, 1.75]) p.push(teil(drehRund([[0, 0], [0.06, 0], [0.045, 0.04], [0, 0.05]], 8, 12), 'metall', { m: 0.95, r: 0.3 }).rotateX(PI / 2).translate(0.16, y, 0.18));
    p.push(teil(new T.TorusGeometry(0.09, 0.02, 8, 20), 'metall', { m: 0.95, r: 0.3 }).translate(B - 0.18, 1.35, 0.2));
    // Vorderseite zeigt nach -x; die beiden Flügel treffen sich in der Mitte
    const geo = fuege(p), m = c.ding(z < 0 ? geo : spiegel(geo)), o = new T.Group();
    m.rotation.y = -PI / 2; o.add(m); o.position.set(-TX - 0.05, 0.06, z * B); g.add(o); return { o, z };
  });

  // Zahnräder mit Kurbel
  const rad = c.ding(fuege([teil(zahnrad(0.72, 14, 0.12), 'metall', { m: 0.85, r: 0.4 }), teil(drehRund([[0, 0], [0.16, 0], [0.16, 0.2], [0.1, 0.28], [0, 0.3]], 14, 20), 'messing', { m: 0.9, r: 0.35 }).rotateX(PI / 2), teil(kasten(0.8, 0.12, 0.08, 0.03), 'tinte', { r: 0.5 }).translate(0.32, 0, 0.32), teil(drehRund([[0, 0], [0.07, 0], [0.09, 0.1], [0.08, 0.34], [0, 0.38]], 16, 16), 'holzD', { r: 0.45 }).rotateX(PI / 2).translate(0.66, 0, 0.34)]));
  rad.position.set(-0.35, 1.75, 2.58);
  const rad2 = c.ding(fuege([teil(zahnrad(0.42, 8, 0.1), 'messing', { m: 0.85, r: 0.4 }), teil(drehRund([[0, 0], [0.1, 0], [0.09, 0.18], [0, 0.2]], 8, 16), 'tinte').rotateX(PI / 2)]));
  rad2.position.set(0.72, 2.0, 2.58); g.add(rad, rad2);

  // Server-Schrank mit Einschüben
  const SX = 5.6, st: T.BufferGeometry[] = [teil(kasten(2.5, 4.2, 2.6, 0.14, 4), 'tinte2', { r: 0.6 }).translate(0, 2.25, 0)];
  for (let i = 0; i < 5; i++) {
    const y = 0.75 + i * 0.7; st.push(teil(kasten(2.16, 0.58, 0.12, 0.04), i === 1 ? 'tinte' : 'blatt2').translate(0, y, 1.3)); if (i === 1) continue;
    for (let k = 0; k < 9; k++) st.push(teil(kasten(0.05, 0.32, 0.04, 0.015), 'tinte2').translate(-0.72 + k * 0.12, y, 1.36));
    st.push(teil(drehRund([[0, 0], [0.09, 0], [0.09, 0.05], [0, 0.07]], 10, 18), 'tiefblau').rotateX(PI / 2).translate(0.8, y, 1.36), teil(kasten(0.3, 0.07, 0.05, 0.02), 'metall', { m: 0.9, r: 0.35 }).translate(0.46, y, 1.38));
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) st.push(teil(new T.CylinderGeometry(0.14, 0.12, 0.2, 18), 'tinte').translate(x, 0.08, z));
  st.push(blatt(1.4, 0.46, { feld: b.feld(1.4, 0.46, (x) => schreib(x, 'Server', 0.24, 0.33, 0.32, GROSS, FARBE.tinte, 400)), d: 0.02, r: 0.03, nx: 2, nz: 2 }).rotateX(PI / 2).translate(-0.3, 4.05, 1.34), teil(kasten(0.06, 2.2, 2, 0.02), 'tinte').translate(-1.24, 1.3, 0));
  const schrank = c.ding(fuege(st)); schrank.position.x = SX; g.add(schrank);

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
  streifen.position.set(SX, 0, 1.2); streifen.visible = false; g.add(streifen);
  let neu = true;
  hoere('chiffre', (v) => { if (!v) return; salat.male((x) => { const n = 15; for (let i = 0; i * n < v.length && i < 20; i++) schreib(x, v.slice(i * n, i * n + n), 0.14, 0.3 + i * 0.165, 0.15, 'ui-monospace, "DejaVu Sans Mono", Menlo', FARBE.tinte, 500, SB - 0.28); }); neu = true; });

  // Brief: offenes Blatt; im Torhaus wird daraus ein verschnürter Umschlag
  const BB = 2.5, BH = 1.75, schr = new Schrift(BB, BH, 200);
  const brief = c.ding(blatt(BB, BH, { feld: schr.feld, d: 0.024, r: 0.03, nx: 14, nz: 10, biege: (x, z) => V(x, 0.05 * Math.cos((x / BB) * 2 * PI) + 0.03, z) }), schr.stoff); brief.name = 'brief'; g.add(brief);
  hoere('brieftext', () => { schr.male((x) => { x.strokeStyle = '#C9D1D6'; x.lineWidth = 0.012; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(0.18, 0.5 + i * 0.32); x.lineTo(BB - 0.18, 0.5 + i * 0.32); x.stroke(); } absatz(x, w.brieftext || ' ', 0.18, 0.45, 0.29, BB - 0.36, 1.1); }); neu = true; }, true);
  const zu = new T.Group(), hb = 1.05, hh = 0.72, kl = new T.Shape(); kl.moveTo(-hb + 0.04, 0); kl.lineTo(hb - 0.04, 0); kl.lineTo(0.1, -0.8); kl.quadraticCurveTo(0, -0.86, -0.1, -0.8); kl.closePath();
  const uk = c.ding(fuege([teil(kasten(2 * hb, 0.09, 2 * hh, 0.035), 'blatt'), teil(form(kl, 0.012, 0.006, 8), 'blatt2').rotateX(-PI / 2).translate(0, 0.048, -hh + 0.03)]));
  zu.add(uk, schnuerung(c.faden, 2 * hb, 2 * hh, 0.1).g); g.add(zu);

  // Pult für die Vorschau
  const pult = c.ding(fuege([teil(kasten(2.3, 0.1, 0.9, 0.04), 'holzD').translate(0, 0.05, 0), teil(kasten(2.7, 0.1, 0.22, 0.04), 'holz').translate(0, 0.42, 0.34), ...[-0.8, 0.8].map((x) => teil(kasten(0.16, 2, 0.1, 0.04), 'holz').rotateX(-0.45).translate(x, 0.98, -0.2))]));
  pult.position.set(-4.1, 0, -2.6); g.add(pult);

  let x = -4.4, zx = -4.4, auf = 0, vor = 0, zieht = false, druckt = 0, ruhe = 0, ab = 0; const p = V();
  hoere('brief', (v) => { ruhe = 0; if (v === 'offen') { zx = -4.4; if (x > -1) x = -7.5; druckt = 0; } else if (v === 'vorschau') { if (!zieht) zx = -4.1; } else zx = SX - 0.4; });
  const EIN = V(-6.6, DICKE, -9.5), AUS = V(4.6, DICKE, 8);
  g.add(new Garn(340, c.faden).kurve(kurve([EIN, V(-7.6, DICKE, -5.5), V(-7.8, DICKE, -1), V(-6.4, DICKE, 1.9), V(-3.6, DICKE + 0.05, 1.4), V(-1.4, DICKE, 1.3), V(1.4, DICKE, 1.3), V(3.2, DICKE, 1.9), V(3.4, DICKE, 4), V(4.2, DICKE, 6), AUS])).mesh);

  return {
    gruppe: g, ziel: V(0.3, 1.9, 0.3), masse: [13.6, 8.8], neig: 0.5, dreh: -0.5, ein: EIN, aus: AUS, einR: V(-1, 0, 4), ausR: V(0.4, 0, 2),
    griffe: [
      {
        trifft: (r) => (w.brief === 'durch' ? null : kastenTreffer(r, brief, brief.geometry.boundingBox!)),
        start(r) { zieht = true; aufEbene(r, 0.3, p); ab = x - p.x; ruhe = 0; },
        zug(r) { if (w.brief === 'vorschau') return; aufEbene(r, 0.3, p); zx = klemm(p.x + ab, -5.6, -2.65); if (zx > -2.8) setze('brief', 'vorschau'); ruhe = 0; },
        ende() { zieht = false; zx = w.brief === 'vorschau' ? -4.1 : -4.4; ruhe = 0; },
      },
      // Kurbel oder Torflügel antippen = freigeben
      { trifft: (r) => (w.brief !== 'vorschau' ? null : (kastenTreffer(r, rad, rad.geometry.boundingBox!) ?? kastenTreffer(r, haus, new T.Box3(V(-1.5, 0, -1.5), V(-1.2, 2.8, 1.5))))), start() {}, zug() {}, ende() { setze('brief', 'durch'); } },
    ],
    flecken: [{ o: haus, b: new T.Box3(V(-TX - 0.1, 0, -2.5), V(TX + 0.1, 0.4, 2.5)) }, { o: schrank, b: new T.Box3(V(-1.2, 0, -1.3), V(1.2, 0.4, 1.3)) }, { o: pult, b: new T.Box3(V(-1.1, 0, -0.4), V(1.1, 0.2, 0.4)) }, { o: brief, b: brief.geometry.boundingBox!, y: 0.1, k: 0.6 }, { o: uk, b: uk.geometry.boundingBox!, y: 0.1, k: 0.6 }],
    schritt(dt) {
      let an = neu; neu = false;
      const durch = w.brief === 'durch', offen = durch && x < SX - 1.2 ? 1 : 0, alt = [auf, x, vor, druckt];
      auf = naeher(auf, offen, offen ? 7 : 4, dt);
      for (const f of fluegel) f.o.rotation.y = f.z * auf * 1.75;
      rad.rotation.z = -auf * 3.4; rad2.rotation.z = auf * 3.4 * (14 / 8) + 0.2;
      if (durch) { if (auf > 0.55) x = Math.min(zx, x + dt * 4.6); } else x = naeher(x, zx, zieht ? 24 : 8, dt);
      vor = naeher(vor, w.brief === 'vorschau' ? 1 : 0, 8, dt);
      const drin = x > -0.1, h = weich(vor);
      brief.visible = !drin; brief.position.set(misch(x, -4.1, h), misch(0.14, 1.5, h), misch(0, -2.36, h) + Math.sin(h * PI) * 0.6); brief.rotation.set(misch(0, PI / 2 - 0.45, h), 0, 0); brief.scale.x = durch ? klemm(1.06 - (x + 2.2) * 0.1, 0.84, 1) : 1;
      zu.visible = drin && x < SX - 0.9; zu.position.set(x, 0.19, 0);
      if (durch && x > SX - 1.2) druckt = Math.min(1, druckt + dt / 1.1);
      const s = weich(druckt), sy = misch(0.3, 1, s); streifen.visible = druckt > 0; streifen.scale.set(1, sy, misch(0.2, 1, s)); streifen.position.y = (1 - sy) * hoch;
      if ([auf, x, vor, druckt].some((v, i) => Math.abs(v - alt[i]) > 1e-4)) an = true;
      return an || (ruhe += dt) < 0.3;
    },
  };
}
