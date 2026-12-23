/** Kapitel 6 (Fahrplan als Knoten) und 7 (Karte, Umschlag, Post) */
import * as T from 'three';
import { blatt, drehRund, FARBE, fein, form, fuege, GROSS, HAND, kasten, klemm, kontur, kugel, misch, naeher, naht, ring, rohr, Schrift, schreib, teil, TEXT, V, weich, type Farbe } from './kit';
import { abtasten, DICKE, Garn, knoten, Seil } from './faden';
import { aufEbene, kastenTreffer, type Griff, type Kontext, type Station } from './buehne';
import { kurve } from './s23';
import { schnuerung } from './s4';
import { hoere, PLAN, setze, w } from '../zustand';
const PI = Math.PI;

/** kleine modellierte Sinnbilder, eins je Etappe */
function sinnbild(i: number): T.BufferGeometry {
  const t: T.BufferGeometry[] = [];
  if (i === 0) { t.push(blatt(1, 0.72, { d: 0.05, r: 0.08 }).translate(0, 0.05, 0)); (['butter', 'himmel', 'salbei'] as Farbe[]).forEach((f, k) => t.push(blatt(0.25, 0.25, { d: 0.02, r: 0.01, farbe: f, nx: 3, nz: 3 }).rotateY(0.1 * (k - 1)).translate(-0.3 + k * 0.3, 0.09, -0.1 + (k % 2) * 0.18))); }
  if (i === 1) t.push(teil(drehRund([[0, 0], [0.3, 0], [0.33, 0.04], [0.31, 0.1], [0.13, 0.42], [0.12, 0.62], [0.16, 0.66], [0.14, 0.7], [0.1, 0.68], [0.1, 0.42], [0.26, 0.09], [0, 0.06]], 70, 32), '#D5E4EA', { r: 0.2 }), teil(drehRund([[0, 0.07], [0.29, 0.07], [0.3, 0.11], [0.2, 0.28], [0, 0.28]], 24, 28), 'salbei', { r: 0.4 }).scale(1.05, 1, 1.05));
  if (i === 2) {
    t.push(teil(kasten(1, 0.07, 0.68, 0.03), 'blatt').translate(0, 0.05, 0)); const s = new T.Shape(); s.moveTo(-0.48, 0); s.lineTo(0.48, 0); s.lineTo(0.05, -0.38); s.quadraticCurveTo(0, -0.42, -0.05, -0.38); s.closePath();
    t.push(teil(form(s, 0.02, 0.01), 'blatt2').rotateX(-PI / 2).translate(0, 0.09, -0.33), teil(drehRund([[0, 0], [0.09, 0], [0.08, 0.04], [0, 0.05]], 8, 20), 'tiefblau').translate(0, 0.11, 0.08));
  }
  if (i === 3) (['himmel', 'butter', 'salbei'] as Farbe[]).forEach((f, k) => { const x = [-0.3, 0.02, 0.32][k], z = [0.1, -0.16, 0.12][k]; t.push(teil(drehRund([[0, 0], [0.2, 0], [0.21, 0.04], [0.1, 0.4], [0.06, 0.46], [0, 0.47]], 24, 24), f).translate(x, 0, z), teil(kugel(0.12, 20, 16), 'holz', { r: 0.5 }).translate(x, 0.56, z)); });
  if (i === 4) { t.push(teil(kasten(0.52, 0.07, 1, 0.032, 5), 'tinte', { r: 0.4 }).translate(0, 0.05, 0), teil(kasten(0.45, 0.012, 0.9, 0.005), '#DCE4EA').translate(0, 0.088, 0)); (['butter', 'rose', 'himmel'] as Farbe[]).forEach((f, k) => t.push(teil(kasten(0.34, 0.02, 0.16, 0.008), f).translate(0, 0.1, -0.24 + k * 0.23))); }
  if (i === 5) t.push(teil(kasten(0.86, 0.4, 0.66, 0.03), 'pappe').translate(0, 0.2, 0), teil(kasten(0.92, 0.12, 0.72, 0.03), 'pappeD').translate(0, 0.44, 0), teil(kasten(0.13, 0.13, 0.735, 0.01), 'blatt').translate(0, 0.44, 0), teil(kasten(0.12, 0.41, 0.67, 0.01), 'blatt').translate(0, 0.2, 0));
  return fuege(t).scale(1.15, 1.15, 1.15);
}

export function station6(c: Kontext): Station {
  const g = new T.Group(), b = c.bogen, EIN = V(-1.6, DICKE, -9.5), AUS = V(1.4, DICKE, 9), y = DICKE;
  // Schlangenlinie: unter jeder Bahn ist genau Platz für ein Schild und seine Klappe
  const R = [-4.4, -0.45, 3.5], S = [V(-1.9, y, R[0]), V(1.9, y, R[0]), V(1.9, y, R[1]), V(-1.9, y, R[1]), V(-1.9, y, R[2]), V(1.9, y, R[2])];
  const k = kurve([EIN, V(-3.9, y, -7.2), V(-4.4, y, -5.4), V(-3.4, y, R[0] - 0.1), S[0], V(0, y, R[0] - 0.12), S[1], V(3.5, y, R[0] + 0.1), V(4.35, y, R[0] + 1), V(4.4, y, R[1] - 1.1), V(3.5, y, R[1] - 0.1), S[2], V(0, y, R[1] + 0.08), S[3], V(-3.5, y, R[1] + 0.1), V(-4.35, y, R[1] + 1), V(-4.4, y, R[2] - 1.1), V(-3.5, y, R[2] - 0.1), S[4], V(0, y, R[2] - 0.1), S[5], V(3.6, y, R[2] + 0.12), V(4.3, y, R[2] + 1.2), V(4.1, y, 6.6), AUS]);
  const N = 210, lage = abtasten(k, N), seil = new Seil(lage, k.getLength() / (N - 1)); seil.ziel = lage; seil.zielKraft = 0.4; seil.fest.set(0, EIN); seil.fest.set(N - 1, AUS); seil.daempf = 0.95;
  const garn = new Garn(2 * N, c.faden); g.add(garn.mesh); garn.seil(seil.p, N);
  const idx = S.map((s) => { let j = 0, d = 1e9; for (let i = 0; i < N; i++) { const q = Math.hypot(lage[i * 3] - s.x, lage[i * 3 + 2] - s.z); if (q < d) { d = q; j = i; } } return j; });
  const B = 3.1, H = 1.1, LZ = 1.32, FA: Farbe[] = ['butter', 'salbei', 'himmel', 'flieder', 'rose', 'butter'];
  const stellen = PLAN.map((p, i) => {
    const kn = knoten(c.faden, 0.33), karte = new T.Group(), o = S[i]; kn.name = `knoten${i}`; kn.geometry.computeBoundingBox();
    const innen = c.ding(blatt(B, H, { feld: b.feld(B, H, (x) => { schreib(x, p.kurz, 0.18, 0.4, 0.23, GROSS, FARBE.tinte, 400, 1.75); schreib(x, ['Stand heute', 'geplant, bald', 'geplant', 'geplant', 'geplant', 'geplant: Juni 2027'][i], 0.18, 0.84, 0.36, HAND, FARBE.tinte, 600, 1.75); }, 150), d: 0.022, r: 0.03, nx: 4, nz: 3 }));
    const kante = fein() ? naht(kontur(B - 0.14, H - 0.14, 0.016).concat(V(-B / 2 + 0.07, 0.016, -H / 2 + 0.07)), '#ffffff', 0.12, 0.009) : [], falz = teil(kasten(B - 0.1, 0.02, 0.05, 0.008), 'pappeD').translate(0, 0.012, H / 2 + 0.03);
    const deckel = new T.Group(), dm = c.ding(fuege([...kante, teil(ring(0.062, 0.015, 8, 20), 'messing', { m: 0.9, r: 0.35 }).rotateX(PI / 2).translate(B / 2 - 0.2, 0.014, 0), blatt(B, H, { feld: b.feld(B, H, (x) => schreib(x, p.kurz, 0.18, 0.7, 0.42, GROSS, FARBE.tinte, 400, B - 0.62), 150), d: 0.022, r: 0.03, nx: 10, nz: 8, farbe: FA[i], unten: 'blatt', biege: (x, z) => V(x, 0.05 * klemm((-z - 0.25) / 0.3) ** 2, z) })]));
    dm.position.z = -H / 2; deckel.add(dm); deckel.position.set(0, 0.034, H / 2); innen.geometry = fuege([innen.geometry, falz]);
    const bild = c.ding(sinnbild(i)); bild.position.set(1.0, 0.026, 0); karte.add(innen, deckel, bild);
    karte.name = `schild${i}`; karte.position.set(o.x, 0.014, o.z + LZ); karte.rotation.y = (i % 2 ? -1 : 1) * 0.02; g.add(kn, karte);
    return { kn, karte, deckel, innen, bild, auf: 0 };
  });
  let zieh = -1, ruhe = 0; const p = V(), a = V(); hoere('plan', () => (ruhe = 0));
  const flaeche = new T.Box3(V(-B / 2, 0, -H / 2), V(B / 2, 0.1, H / 2));
  const griffe: Griff[] = stellen.flatMap((q, i): Griff[] => [
    {
      sofort: true, trifft: (r) => kastenTreffer(r, q.kn, q.kn.geometry.boundingBox!, 0.22),
      start(r) { zieh = i; aufEbene(r, 1, a); seil.fest.set(idx[i], seil.punkt(idx[i]).setY(0.6)); ruhe = 0; },
      zug(r) { aufEbene(r, 1, p); const d = p.clone().sub(a); if (d.length() > 2.4) d.setLength(2.4); seil.fest.set(idx[i], V(S[i].x + d.x, 1, S[i].z + d.z)); if (d.length() > 1.1) setze('plan', i); ruhe = 0; },
      ende() { zieh = -1; seil.fest.delete(idx[i]); ruhe = 0; },
    },
    { trifft: (r) => kastenTreffer(r, q.karte, flaeche, 0.02), start() {}, zug() {}, ende() { setze('plan', w.plan === i ? -1 : i); } },
  ]);
  return {
    gruppe: g, ziel: V(0.1, 0.2, 0.5), rahmen: [new T.Box3(V(-4.6, 0, R[0] - 0.6), V(4.6, 0.3, R[2] + 3))], neig: 1.02, ein: EIN, aus: AUS, einR: V(-2.6, 0, 2.5), ausR: V(-2, 0, 2.4), griffe,
    flecken: stellen.flatMap((q) => [{ o: q.innen as T.Object3D, b: new T.Box3(V(-B / 2, 0, -H / 2), V(B / 2, 0.03, H / 2)), k: 0.8 }, { o: q.kn, b: new T.Box3(V(-0.3, -0.12, -0.3), V(0.3, 0.12, 0.3)) }]),
    schritt(dt) {
      let an = zieh >= 0;
      stellen.forEach((q, i) => {
        const v = q.auf; q.auf = naeher(v, w.plan === i ? 1 : 0, 6.5, dt); if (Math.abs(v - q.auf) > 1e-4) an = true; const e = weich(q.auf);
        q.deckel.rotation.x = e * (PI - 0.03); q.bild.visible = e > 0.6; q.bild.scale.setScalar(Math.max(0.001, weich(e * 2.5 - 1.5)));
        // geöffnet ist der Knoten eine lockere, flache Schlinge
        const s = seil.punkt(idx[i]); q.kn.position.set(s.x, s.y + 0.19 - e * 0.06, s.z); q.kn.scale.set(1 + e * 0.8, 1 - e * 0.35, 1 + e * 0.12); q.kn.rotation.y = i * 1.1 * (1 - e) + e * (Math.round((i * 1.1) / PI) * PI);
      });
      if (an) ruhe = 0; else ruhe += dt; if (ruhe > 1.6) return false; seil.schritt(dt); garn.seil(seil.p, N); return true;
    },
  };
}

export function station7(c: Kontext): Station {
  const PA = '#D6C3A1', g = new T.Group(), UB = 6, UH = 4, KB = 5.3, KH = 3.5, post = new T.Group(); g.add(post);
  // Umschlag, Rückseite nach oben: Rücken, Futter, Tasche mit Falzen, Klappe am oberen Rand
  const rueck = c.ding(fuege([...[-1, 1].map((s) => teil(kasten(0.035, 0.13, UH - 0.1, 0.012), PA).translate(s * (UB / 2 - 0.02), 0.1, 0)), teil(kasten(UB - 0.1, 0.13, 0.035, 0.012), PA).translate(0, 0.1, UH / 2 - 0.02), blatt(UB, UH, { d: 0.03, r: 0.06, nx: 2, nz: 2, farbe: PA }).translate(0, 0.02, 0), blatt(UB - 0.16, UH - 0.16, { d: 0.012, r: 0.04, farbe: 'himmel', nx: 2, nz: 2 }).translate(0, 0.042, 0)]));
  const x1 = UB / 2, z1 = UH / 2;
  const ta = new T.Shape(); ta.moveTo(-x1, -z1 + 0.05); ta.quadraticCurveTo(-x1, -z1, -x1 + 0.05, -z1); ta.lineTo(x1 - 0.05, -z1); ta.quadraticCurveTo(x1, -z1, x1, -z1 + 0.05); ta.lineTo(x1, z1 - 0.05); ta.lineTo(0.25, 0.02); ta.quadraticCurveTo(0, -0.17, -0.25, 0.02); ta.lineTo(-x1, z1 - 0.05); ta.closePath();
  const un = new T.Shape(); un.moveTo(-x1 + 0.05, -z1 + 0.01); un.lineTo(x1 - 0.05, -z1 + 0.01); un.lineTo(0.3, 0.22); un.quadraticCurveTo(0, 0.44, -0.3, 0.22); un.closePath();
  const tasche = c.ding(fuege([teil(form(ta, 0.014, 0.008, 10), PA).rotateX(-PI / 2).translate(0, 0.172, 0), teil(form(un, 0.014, 0.008, 10), '#DDCBAC').rotateX(-PI / 2).translate(0, 0.206, 0), ...(fein() ? [...naht([V(-x1 + 0.12, 0.2, -z1 + 0.18), V(-1.5, 0.2, -0.88), V(-0.35, 0.2, -0.02)], '#a98f63', 0.15, 0.012), ...naht([V(x1 - 0.12, 0.2, -z1 + 0.18), V(1.5, 0.2, -0.88), V(0.35, 0.2, -0.02)], '#a98f63', 0.15, 0.012)] : [])]));
  const drei = (rand: number, tief: number, ab: number) => { const s = new T.Shape(); s.moveTo(-x1 + rand, ab); s.lineTo(x1 - rand, ab); s.lineTo(x1 - rand - 0.05, ab - 0.32); s.lineTo(0.32, -tief + 0.2); s.quadraticCurveTo(0, -tief, -0.32, -tief + 0.2); s.lineTo(-x1 + rand + 0.05, ab - 0.32); s.closePath(); return s; };
  const klappe = new T.Group(); klappe.add(c.ding(fuege([teil(form(drei(0.02, 2.5, 0), 0.016, 0.008, 12), PA).rotateX(-PI / 2), teil(form(drei(0.3, 2.3, -0.06), 0.006, 0.003, 12), 'himmel').rotateX(-PI / 2).translate(0, -0.013, 0)])));
  rueck.name = 'umschlag'; tasche.name = 'tasche'; klappe.name = 'klappe'; klappe.position.set(0, 0.25, -z1 - 0.01); post.add(rueck, tasche, klappe);
  const sn = schnuerung(c.faden, UB, UH, 0.3, 0.085); sn.g.position.y = 0.14; sn.g.children.forEach((q) => (q.name = 'schnur')); post.add(sn.g); sn.wickle(0);

  // liegt unter dem Umschlag und kommt erst zum Vorschein, wenn er abgeflogen ist
  const dank = c.ding(blatt(2.6, 1.7, { feld: c.bogen.feld(2.6, 1.7, (x) => { schreib(x, 'Danke!', 0.45, 0.95, 0.72, HAND, FARBE.tinte, 600); schreib(x, 'Bis bald, ORDO', 0.5, 1.35, 0.27, HAND, FARBE.tinte2, 600); }, 150), farbe: 'butter', d: 0.004, r: 0.02, nx: 2, nz: 2 })); dank.position.y = 0.003; dank.rotation.y = 0.07; dank.castShadow = false; dank.name = 'dank'; g.add(dank);

  // Karte, auf der die getippte Adresse steht
  const s = new Schrift(KB, KH, 170), karte = c.ding(blatt(KB, KH, { feld: s.feld, d: 0.04, r: 0.08, nx: 10, nz: 10, biege: (x, z) => V(x, 0.03 * Math.cos((x / KB) * PI), z) }), s.stoff); karte.name = 'karte'; post.add(karte); let neu = true;
  hoere('mail', (t) => {
    s.male((x) => {
      schreib(x, 'Beta-Bewerbung von', 0.4, 0.78, 0.36, GROSS, FARBE.tinte, 400);
      x.strokeStyle = '#AEB9C1'; x.lineWidth = 0.018; for (const yy of [1.75, 2.55]) { x.beginPath(); x.moveTo(0.4, yy); x.lineTo(KB - (yy > 2 ? 1.7 : 0.4), yy); x.stroke(); }
      x.font = `600 58px ${HAND}`;
      if (x.measureText(t).width / 100 <= KB - 0.9) schreib(x, t, 0.45, 1.64, 0.58, HAND, FARBE.tinte, 600);
      else { const i = t.indexOf('@') > 0 ? t.indexOf('@') : Math.ceil(t.length / 2); schreib(x, t.slice(0, i), 0.45, 1.64, 0.55, HAND, FARBE.tinte, 600, KB - 0.9); schreib(x, t.slice(i), 0.45, 2.44, 0.55, HAND, FARBE.tinte, 600, KB - 2.2); }
      x.strokeStyle = FARBE.tinte2; x.lineWidth = 0.03; x.strokeRect(KB - 1.25, KH - 1.35, 0.85, 1.0); schreib(x, 'ORDO', KB - 1.13, KH - 0.76, 0.24, TEXT, FARBE.tinte2, 650, 0.6);
    }); neu = true;
  }, true);

  // Spule, von der der Faden kommt
  const SP = V(4.45, 0, -2.4), EIN = V(5.2, DICKE, -9.5);
  const spule = c.ding(fuege([teil(drehRund([[0, 0], [0.62, 0], [0.65, 0.07], [0.6, 0.15], [0.33, 0.22], [0.3, 0.7], [0.33, 1.18], [0.6, 1.25], [0.65, 1.33], [0.62, 1.4], [0.13, 1.4], [0.12, 1.2], [0, 1.2]], 70, 40), 'holzD', { r: 0.5 }), teil(drehRund([[0.16, 0], [0.5, 0], [0.5, 0.012], [0.16, 0.012]], 8, 36), 'butter').translate(0, 1.402, 0), teil(ring(0.56, 0.012, 6, 40), 'pappeD').rotateX(PI / 2).translate(0, 1.392, 0)])); spule.position.copy(SP); spule.name = 'spule'; g.add(spule);
  const wk: T.Vector3[] = []; for (let i = 0; i <= 300; i++) { const u = i / 300, a = u * 15 * 2 * PI, l = Math.abs(((u * 3) % 2) - 1); wk.push(V(Math.cos(a) * (0.43 + u * 0.1), 0.37 + l * 0.66, Math.sin(a) * (0.43 + u * 0.1)).add(SP)); }
  g.add(new Garn(900, c.faden, 0.08, 8).kurve(kurve(wk)).mesh, new Garn(200, c.faden).lose(false, true).kurve(kurve([V(SP.x + 0.5, 0.7, SP.z), V(SP.x + 0.55, 0.45, SP.z + 0.7), V(SP.x + 0.3, DICKE, SP.z + 1.8), V(SP.x - 0.45, DICKE, SP.z + 3.2), V(SP.x + 0.35, DICKE, SP.z + 4.5), V(SP.x - 0.2, DICKE, SP.z + 5.8)]), 200, 0).mesh, new Garn(160, c.faden).kurve(kurve([EIN, V(4.7, DICKE, -7.6), V(5.6, DICKE, -5.4), V(5.6, 0.25, -3.4), V(SP.x + 0.5, 0.6, SP.z)]), 160, 0).mesh);

  // Das Fadenende ist aufgedröselt
  { const E = V(SP.x - 0.2, DICKE, SP.z + 5.8), r = c.ding(fuege(Array.from({ length: 11 }, (_, i) => { const a = (i - 5) * 0.085, l = 0.3 + ((i * 7) % 5) * 0.035; return teil(rohr([V(0, 0, 0), V(Math.sin(a) * l * 0.5, 0.012 * (i % 3), l * 0.5), V(Math.sin(a * 1.9) * l, -0.03 + 0.02 * (i % 2), l)], 0.013, 8, 5), 'faden', { r: 0.95 }); }))); r.name = 'faden'; r.position.copy(E).z -= 0.02; r.rotation.y = -0.4; g.add(r); }

  let ein = 0, zu = 0, wi = 0, flug = 0, wackel = 0, ruhe = 0, zieht = false; const z0 = V(), zug = V();
  hoere('post', (v) => { ruhe = 0; if (v === 'fehler') wackel = 1; if (v === 'leer') ein = zu = wi = flug = 0; });
  return {
    gruppe: g, ziel: V(0.75, 0.3, -0.35), rahmen: [new T.Box3(V(-3.05, 0, -4.95), V(3.05, 0.3, 2.05)), new T.Box3(V(SP.x - 0.65, 0, SP.z - 0.65), V(SP.x + 0.65, 1.42, SP.z + 0.65)), new T.Box3(V(SP.x - 0.6, 0, SP.z), V(SP.x + 0.5, 0.1, SP.z + 6.2))], neig: 0.98, ein: EIN, einR: V(-0.5, 0, 1.9),
    griffe: [{
      trifft: (r) => (w.post === 'erfolg' || w.post === 'sendet' ? null : kastenTreffer(r, karte, karte.geometry.boundingBox!)),
      start(r) { zieht = true; aufEbene(r, 0.4, z0); zug.set(0, 0, 0); },
      zug(r) { aufEbene(r, 0.4, zug).sub(z0); zug.set(klemm(zug.x, -0.26, 0.26), 0, klemm(zug.z, -0.6, 3)); ruhe = 0; },
      // Karte in den Umschlag gesteckt = abschicken (die Prüfung macht das Formular)
      ende() { zieht = false; if (zug.z > 1.4) dispatchEvent(new Event('ordo-karte-los')); zug.set(0, 0, 0); ruhe = 0; },
    }],
    flecken: [{ o: rueck, b: new T.Box3(V(-x1, 0, -z1), V(x1, 0.2, z1)) }, { o: spule, b: new T.Box3(V(-0.6, 0, -0.6), V(0.6, 0.3, 0.6)) }, { o: karte, b: karte.geometry.boundingBox!, k: 0.7 }],
    schritt(dt) {
      let an = neu || zieht; neu = false; const ph = w.post, stand = () => [ein, zu, wi, flug, wackel, karte.position.x, karte.position.z], vor = stand();
      ein = naeher(ein, ph === 'sendet' ? 0.55 : ph === 'erfolg' ? 1 : 0, ph === 'erfolg' ? 7 : 5, dt);
      if (ph === 'erfolg') { if (ein > 0.97) zu = Math.min(1, zu + dt / 0.6); if (zu >= 1) wi = Math.min(1, wi + dt / 1.5); if (wi >= 1) flug = Math.min(1, flug + dt / 1.6); }
      wackel = wackel < 0.01 ? 0 : naeher(wackel, 0, 4, dt);
      karte.position.x = naeher(karte.position.x, zug.x + Math.sin(wackel * 22) * wackel * 0.24, 18, dt); karte.position.z = naeher(karte.position.z, misch(-3.05, 0.12, ein) + zug.z, 16, dt);
      const tief = klemm((karte.position.z + 3.05) / 1.6), kipp = misch(0.045, 0, tief); karte.position.y = 0.092 + Math.sin(kipp) * (KH / 2); karte.rotation.set(kipp, 0, 0);
      const kz = weich(zu); klappe.rotation.x = misch(-PI, 0, kz); klappe.position.y = misch(0.045, 0.25, kz); sn.wickle(wi);
      const f = flug * flug; post.position.set(f * 13, 0.32 * kz + Math.sin(Math.min(1, flug * 1.4) * (PI / 2)) * 3.4 + f * 4, -f * 12); post.rotation.set(-f * 0.4, -f * 0.7, -Math.sin(flug * PI) * 0.25); post.visible = flug < 1;
      if (stand().some((v, i) => Math.abs(v - vor[i]) > 1e-4)) an = true;
      return an || (ruhe += dt) < 0.3;
    },
  };
}
