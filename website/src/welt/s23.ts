/** Kapitel 2 (Fläche mit Tagesfaden) und 3 (Rechner mit eigenem Kopf) */
import * as T from 'three';
import { absatz, blatt, dreh as drehteil, drehRund, FARBE, form, fein, fuege, GROSS, HAND, kasten, klemm, kugel, misch, naeher, naht, niete, ring, roll, rohr, rundRechteck, Schrift, schreib, teil, TEXT, V, weich, type Farbe } from './kit';
import { DICKE, Garn, knoten, Seil } from './faden';
import { aufEbene, kastenTreffer, type Griff, type Kontext, type Station } from './buehne';
import { waescheklammer } from './dinge';
import { hoere, SAETZE, setze, w, type Zettel } from '../zustand';
const PI = Math.PI;
export const kurve = (p: T.Vector3[]) => { const k = new T.CatmullRomCurve3(p, false, 'centripetal'); k.arcLengthDivisions = 300; return k; };
const wendel = (x: number, z: number, y0: number, y1: number, r: number, um: number, start = 0) => Array.from({ length: Math.ceil(Math.abs(um) * 10) + 1 }, (_, i, a = Math.ceil(Math.abs(um) * 10)) => V(x + Math.cos(start + (i / a) * um * 2 * PI) * r, misch(y0, y1, i / a), z + Math.sin(start + (i / a) * um * 2 * PI) * r));

export function station2(c: Kontext): Station {
  const g = new T.Group(), b = c.bogen, H = 2.95, VZ = 4.05;
  const platte = c.ding(fuege([teil(form(rundRechteck(11.4, 7.5, 0.55), 0.03, 0.03, 14), 'blatt', { r: 0.8 }).rotateX(-PI / 2).translate(0, H - 0.06, 0),
    teil(form(rundRechteck(11.44, 7.54, 0.57), 0.1, 0.035, 14), 'holz', { r: 0.55 }).rotateX(-PI / 2).translate(0, H - 0.23, 0), // Umleimer aus Holz
    ...[-1, 1].flatMap((s) => [teil(kasten(9.5, 0.42, 0.13, 0.03), 'holzD', { r: 0.6 }).translate(0, H - 0.46, s * 3), teil(kasten(0.13, 0.42, 5.6, 0.03), 'holzD', { r: 0.6 }).translate(s * 4.9, H - 0.46, 0)]),
    blatt(10.6, 6.3, { d: 0.004, r: 0.35, nx: 2, nz: 2, feld: b.feld(10.6, 6.3, (x) => { x.fillStyle = '#B9C3CA'; for (let i = 0; i < 25; i++) for (let j = 0; j < 15; j++) { x.beginPath(); x.arc(0.5 + i * 0.4, 0.35 + j * 0.4, 0.021, 0, 7); x.fill(); } }, 64) }).translate(0, H + 0.003, -0.3),
    teil(ring(0.34, 0.02, 6, 40, 5.1), '#E2D3BC').scale(1, 1, 0.14).rotateX(PI / 2).translate(4.35, H + 0.004, -2.7), teil(kasten(1, 0.2, 0.06, 0.03), 'holz').translate(0, H - 0.47, 3.08), niete(0.06).rotateX(PI / 2).translate(0, H - 0.47, 3.11), ...[-1, 1].flatMap((x) => [-1, 1].map((z) => teil(drehRund([[0, 0], [0.2, 0], [0.24, 0.05], [0.17, 0.3], [0.13, 1], [0.19, 1.9], [0.24, H - 0.22], [0, H - 0.2]], 40, 24), 'holz', { r: 0.55 }).translate(x * 4.9, 0, z * 3)))]));
  const skala = b.feld(10.8, 0.5, (x) => { for (let i = 0; i <= 10; i++) { const px = 0.4 + i; x.strokeStyle = FARBE.tinte2; x.lineWidth = 0.02; x.beginPath(); x.moveTo(px, 0.36); x.lineTo(px, 0.5); x.stroke(); const s = String(8 + i); schreib(x, s, px - s.length * 0.058, 0.27, 0.2, TEXT, FARBE.tinte2, 550); if (i < 10) { x.lineWidth = 0.014; x.beginPath(); x.moveTo(px + 0.5, 0.43); x.lineTo(px + 0.5, 0.5); x.stroke(); } } }, 120);
  const leiste = c.ding(blatt(10.8, 0.5, { feld: skala, d: 0.01, r: 0.01, nx: 2, nz: 2 })); leiste.position.set(0, H + 0.002, 3.42); leiste.castShadow = false;
  const pfosten = c.ding(fuege([-1, 1].map((x) => teil(drehRund([[0, 0], [0.34, 0], [0.38, 0.06], [0.3, 0.14], [0.11, 0.24], [0.1, 1.2], [0.095, H - 0.6], [0.095, H + 0.06], [0.16, H + 0.2], [0.2, H + 0.34], [0.14, H + 0.48], [0, H + 0.5]], 60, 28), 'holzD', { r: 0.5 }).translate(x * 6.05, 0, VZ)).concat([-1, 1].flatMap((x) => [0.62, 0.72].map((y) => teil(ring(0.108, 0.016, 6, 24), 'messing', { m: 0.9, r: 0.35 }).rotateX(PI / 2).translate(x * 6.05, y, VZ))))));
  platte.name = 'tisch'; leiste.name = 'tisch'; pfosten.name = 'pfosten'; g.add(platte, leiste, pfosten);
  // Faden: herein, um den linken Pfosten, über den Tag, um den rechten, hinaus
  const EIN = V(-6.4, DICKE, -9), AUS = V(5.2, DICKE, 8.2), pr = 0.2;
  const links = wendel(-6.05, VZ, H - 0.45, H, pr, -2.25, PI), rechts = wendel(6.05, VZ, H, H - 0.45, pr, -2.25, PI / 2);
  const A = links.at(-1)!, B = rechts[0];
  g.add(new Garn(260, c.faden).kurve(kurve([EIN, V(-7.2, DICKE, -5), V(-7.5, DICKE, 0), V(-7.0, DICKE, 3), V(-6.5, 0.9, VZ), ...links]), 260, 0).mesh, new Garn(200, c.faden).kurve(kurve([...rechts, V(6.4, 1, VZ + 0.1), V(6.9, DICKE, VZ + 0.8), V(6.6, DICKE, 6.6), AUS]), 200, 0).mesh);
  const N = 72, seil = new Seil(new Float32Array(Array.from({ length: N }, (_, i) => { const t = i / (N - 1); return [misch(A.x, B.x, t), H - 0.35 * Math.sin(t * PI), misch(A.z, B.z, t)]; }).flat()), (A.distanceTo(B) * 1.006) / (N - 1));
  seil.fest.set(0, A); seil.fest.set(N - 1, B); seil.daempf = 0.97; seil.runden = 60; seil.g = -14; const garn = new Garn(2 * N, c.faden); g.add(garn.mesh);
  // jetzt-Knoten mit Schildchen
  const jx = -0.6, jetzt = knoten(c.faden, 0.17); jetzt.rotation.z = PI / 2; const js = c.ding(blatt(0.78, 0.4, { feld: b.feld(0.78, 0.4, (x) => schreib(x, 'jetzt', 0.13, 0.28, 0.27, HAND, FARBE.tinte, 600)), d: 0.016, r: 0.04, nx: 3, nz: 2 })); js.rotation.x = PI / 2; jetzt.name = 'jetzt'; js.name = 'jetztschild'; g.add(jetzt, js);

  const FA: Farbe[] = ['himmel', 'blatt', 'butter', 'rose', 'salbei'], GR = 1.75;
  const malt: ((x: CanvasRenderingContext2D) => void)[] = [
    (x) => { schreib(x, 'Angebot', 0.14, 0.42, 0.34, GROSS, FARBE.tinte, 400); absatz(x, 'Tischlerei, drei Regale, Eiche', 0.14, 0.78, 0.25, 1.5, 1.05); },
    (x) => { schreib(x, 'Material', 0.14, 0.42, 0.32, GROSS, FARBE.tinte, 400); ['Leim', 'Schrauben', 'Schleifpapier'].forEach((s, i) => { x.lineWidth = 0.025; x.strokeStyle = FARBE.tinte2; x.strokeRect(0.15, 0.62 + i * 0.33, 0.19, 0.19); if (!i) { x.strokeStyle = FARBE.tinte; x.lineWidth = 0.045; x.beginPath(); x.moveTo(0.18, 0.7); x.lineTo(0.25, 0.79); x.lineTo(0.42, 0.56); x.stroke(); } schreib(x, s, 0.48, 0.79 + i * 0.33, 0.25); }); },
    (x) => { absatz(x, 'Frau Brandt zurückrufen', 0.14, 0.45, 0.34, 1.5, 1); },
    (x) => { schreib(x, 'Steuer', 0.14, 0.42, 0.32, GROSS, FARBE.tinte, 400); absatz(x, 'Belege bis Ende des Monats', 0.14, 0.78, 0.25, 1.5, 1.05); },
    (x) => { schreib(x, 'Idee fürs Fenster', 0.14, 0.34, 0.24); x.strokeStyle = FARBE.tinte; x.lineWidth = 0.028; x.strokeRect(0.3, 0.6, 1.1, 0.75); x.beginPath(); x.moveTo(0.3, 1.1); x.lineTo(1.4, 1.1); x.moveTo(0.5, 1.1); x.lineTo(0.6, 0.85); x.lineTo(0.8, 0.85); x.lineTo(0.88, 1.1); x.moveTo(1.12, 1.1); x.arc(1.12, 0.98, 0.12, PI / 2, PI * 2.4); x.stroke(); },
  ];
  const ze = w.zettel.map((d, i) => { const m = c.ding(blatt(GR, GR, { farbe: FA[i], feld: b.feld(GR, GR, malt[i], 170), d: 0.022, r: 0.02, nx: 10, nz: 14, biege: roll(GR, i === 1 ? 0.12 : 0.24) })); const kl = c.ding(waescheklammer()); kl.visible = false; m.name = `zettel${i}`; kl.name = `klammer${i}`; g.add(m, kl); return { m, kl, id: d.id, schwung: 0, vs: 0, lage: i, wirkX: 0, wirkZ: 0, da: 0, hang: 0, letztX: 0 }; });
  let ebene = 5, zieh = -1; const zp = V(), ab = V();
  const lege = (i: number, d: Partial<Zettel>) => { ze[i].lage = ebene++; setze('zettel', w.zettel.map((z, j) => (j === i ? { ...z, ...d } : z))); };
  hoere('zettel', () => { ruhe = 0; });
  let ruhe = 0;
  const griffe: Griff[] = ze.map((q, i) => ({
    trifft: (r) => kastenTreffer(r, q.m, q.m.geometry.boundingBox!, 0.05),
    start(r) { zieh = i; aufEbene(r, H + 0.5, zp); ab.set(w.zettel[i].hang ? 0 : q.m.position.x - zp.x, 0, w.zettel[i].hang ? -0.5 : q.m.position.z - zp.z); lege(i, { hang: false, x: zp.x + ab.x, z: klemm(zp.z + ab.z, -3, 4.6) }); },
    zug(r) { aufEbene(r, H + 0.5, zp); setze('zettel', w.zettel.map((z, j) => (j === i ? { ...z, x: klemm(zp.x + ab.x, -5.2, 5.2), z: klemm(zp.z + ab.z, -3, 5) } : z))); },
    ende() { zieh = -1; const z = w.zettel[i]; if (z.z > 2.75) { lege(i, { hang: true, x: klemm(z.x, -5, 5) }); q.vs = 3; } else lege(i, { z: Math.min(z.z, 2.2), x: klemm(z.x, -4.7, 4.7) }); },
  }));
  // am Faden selbst zupfen
  let zi = 0; const zh = V();
  griffe.push({ trifft: (r) => { const n = seil.naechster(r, 0.22, 4, N - 4); return n < 0 ? null : r.origin.distanceTo(seil.punkt(n)); }, start(r) { zi = seil.naechster(r, 0.22, 4, N - 4); this.zug(r); }, zug(r) { const t = (VZ - r.origin.z) / r.direction.z; r.at(t, zh); zh.y = klemm(zh.y, 0.8, H + 1.2); zh.x = klemm(zh.x, -5.6, 5.6); seil.fest.set(zi, zh.clone()); ruhe = 0; }, ende() { seil.fest.delete(zi); ruhe = 0; } });
  const stelle = (dt: number, rel: number) => {
    let an = false; seil.last.clear();
    ze.forEach((q, i) => {
      const d = w.zettel[i], ziel = klemm((rel + 0.62 - i * 0.05) / 0.36), vd = q.da; q.da = ziel; if (vd !== ziel) an = true;
      const vh = q.hang; q.hang = naeher(q.hang, d.hang ? 1 : 0, 11, dt); if (Math.abs(vh - q.hang) > 1e-4) an = true;
      const vx = q.wirkX, vz = q.wirkZ; q.wirkX = naeher(q.wirkX, d.x, zieh === i ? 26 : 9, dt); q.wirkZ = naeher(q.wirkZ, d.z, zieh === i ? 26 : 9, dt); if (Math.abs(vx - q.wirkX) + Math.abs(vz - q.wirkZ) > 1e-4) an = true;
      const si = Math.round(((q.wirkX - A.x) / (B.x - A.x)) * (N - 1)), sp = seil.punkt(klemm(si, 1, N - 2)); if (d.hang) for (let k = -1; k <= 1; k++) seil.last.set(si + k, 5);
      const vel = (q.wirkX - vx) / Math.max(dt, 1e-3), flug = 1 - weich(q.da), hoch = zieh === i ? 0.42 : 0;
      q.vs += (-q.schwung * 60 - q.vs * 2.6) * dt; q.schwung += q.vs * dt; if (Math.abs(q.schwung) + Math.abs(q.vs) > 0.004) an = true;
      const lx = q.wirkX, ly = H + 0.022 + ze.filter((o) => o.lage < q.lage).length * 0.012 + hoch + flug * 6, lz = q.wirkZ - flug * 9;
      const h = weich(q.hang), sw = q.schwung * 0.22, wy = (i % 2 ? 1 : -1) * 0.05 * (1 - h);
      const hy = sp.y - 0.02 - Math.cos(sw) * (GR / 2), hz = sp.z + 0.125 + Math.sin(sw) * GR * 0.5;
      // erst über die Tischkante hinaus, dann vor dem Faden nach unten klappen
      const h1 = weich(q.hang / 0.5), h2 = weich((q.hang - 0.5) / 0.5);
      q.m.position.set(misch(lx, sp.x, h1), misch(ly + 0.5 * h1, hy, h2), misch(misch(lz, VZ + 1.12, h1), hz, h2) + Math.sin(h2 * PI) * 0.22); q.m.rotation.set(misch(flug * 1.3 + (zieh === i ? klemm((q.wirkZ - vz) / Math.max(dt, 1e-3) * 0.025, -0.35, 0.35) : 0), PI / 2 - sw, h2), wy + flug * (i - 2) * 0.6, (zieh === i ? klemm(-vel * 0.025, -0.35, 0.35) : 0) * (1 - h));
      q.kl.visible = h2 > 0.97; q.kl.position.set(sp.x + 0.72, seil.punkt(klemm(si + 5, 1, N - 2)).y + 0.1, sp.z + 0.03); q.kl.rotation.y = PI / 2;
    });
    return an;
  };
  return {
    gruppe: g, ziel: V(0, 1.7, 0.75), rahmen: [new T.Box3(V(-5.75, 0, -3.8), V(5.75, H, 3.8)), new T.Box3(V(-6.3, 0, VZ - 0.2), V(6.3, H + 0.5, VZ + 0.3))], neig: 0.7, griffe, ein: EIN, aus: AUS, einR: V(-0.8, 0, 4), ausR: V(-1.4, 0, 1.6),
    flecken: [{ o: platte, b: new T.Box3(V(-5.4, 0, -3.5), V(5.4, 0.6, 3.5)), k: 0.8 }, { o: pfosten, b: new T.Box3(V(-6.3, 0, VZ - 0.3), V(-5.75, 0.2, VZ + 0.3)) }, { o: pfosten, b: new T.Box3(V(5.75, 0, VZ - 0.3), V(6.3, 0.2, VZ + 0.3)) }, ...ze.map((q) => ({ o: q.m, b: new T.Box3(V(-GR / 2, -0.01, -GR / 2), V(GR / 2, 0.02, GR / 2)), y: H, k: 0.8 }))],
    schritt(dt, rel) {
      const an = stelle(dt, rel); if (an) ruhe = 0; else ruhe += dt; if (ruhe > 2.5) return an;
      seil.schritt(dt); garn.seil(seil.p, N); const s = seil.punkt(Math.round(((jx - A.x) / (B.x - A.x)) * (N - 1))); jetzt.position.copy(s); js.position.set(s.x, s.y - 0.5, s.z + 0.15); return true;
    },
  };
}

function hirn(c: Kontext) {
  const g = new T.Group(), k: T.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    k.push(teil(kugel(1, 28, 20), '#C23421').scale(0.52, 0.78, 0.98).translate(s * 0.46, 0, 0));
    const p: T.Vector3[] = [], R = 11; 
    for (let j = 0; j < R; j++) for (let i = 0; i <= 14; i++) {
      const t = i / 14, q = j & 1 ? 1 - t : t, wel = Math.sin(q * PI * 3.2 + j * 1.7) * 0.34 * Math.sin(t * PI), phi = PI * (0.015 + (0.97 * (j + 0.5 + wel)) / R), psi = PI * misch(-0.1, 0.72, q);
      p.push(V(s * (0.46 + Math.sin(psi) * Math.sin(phi) * 0.56), Math.cos(psi) * Math.sin(phi) * 0.84, Math.cos(phi) * 1.04));
    }
    const m = new Garn(620, c.faden, 0.115, 8).kurve(kurve(p)); g.add(m.mesh);
  }
  // Kleinhirn
  k.push(teil(kugel(0.42, 20, 14), '#A92C1C').scale(1.25, 0.8, 0.9).translate(0, -0.55, -0.62));
  const kl: T.Vector3[] = []; for (let i = 0; i <= 150; i++) { const u = i / 150, a = u * 7.5 * 2 * PI, q = Math.sin((0.08 + 0.84 * u) * PI); kl.push(V(Math.cos(a) * q * 0.5, -0.55 + Math.sin(a) * q * 0.34, -0.62 + (u - 0.5) * -0.72)); } g.add(new Garn(300, c.faden, 0.055, 7).kurve(kurve(kl)).mesh);
  g.add(c.ding(fuege(k))); return g;
}
export function station3(c: Kontext): Station {
  const g = new T.Group(), b = c.bogen, cx = -1.35, W = 5, H = 4.3, TI = 3.2, z1 = 0.9;
  const rahm = (B: number, h: number, r: number, f: number, fr: number, unten: number, tiefe: number, fase = 0.04) => { const s = rundRechteck(B, h, r); s.holes.push(rundRechteck(B - 2 * f, h - unten - f, fr, -B / 2 + f, -h / 2 + unten, new T.Path()) as unknown as T.Path); return form(s, tiefe, fase, 16); };
  const cy = H / 2 + 0.24, t: T.BufferGeometry[] = [];
  const SL = 1.14, bl = rundRechteck(W, H, 0.55); bl.holes.push(rundRechteck(W - 0.8, H - 1.6, 0.42, -W / 2 + 0.4, -H / 2 + 1.2, new T.Path()) as unknown as T.Path, rundRechteck(3.4, 0.32, 0.08, -0.3 - 1.7, SL - cy - 0.16, new T.Path()) as unknown as T.Path);
  t.push(teil(form(bl, 0.16, 0.05, 16), 'blatt', { r: 0.7 }).translate(0, cy, z1 - 0.16)); // Blende mit Fenster und echtem Schlitz
  for (const [y, h] of [[SL + 0.2, 0.03], [SL - 0.23, 0.03]]) t.push(teil(kasten(3.5, h, 1.3, 0.01), 'tinte').translate(-0.3, y, z1 - 0.85)); // Schacht
  for (const x of [-1, 1]) for (const y of [-1, 1]) t.push(niete(0.062, 'metall').rotateX(PI / 2).translate(x * (W / 2 - 0.24), cy + y * (H / 2 - 0.24), z1 + 0.05));
  t.push(...[0, 1, 2].map((i) => teil(drehRund([[0, 0], [0.055, 0], [0.05, 0.03], [0, 0.04]], 8, 16), (['salbei', 'butter', 'rose'] as Farbe[])[i], { r: 0.4 }).rotateX(PI / 2).translate(-1.95 + i * 0.17, 0.62, z1 + 0.05)));
  t.push(...Array.from({ length: 9 }, (_, i) => { const a = -0.7 + (i / 8) * (PI + 1.4); return teil(kasten(0.016, 0.07, 0.012, 0.005), 'tinte2').translate(0, 0.34, 0).rotateZ(a - PI / 2).translate(1.95, 0.93, z1 + 0.056); }));
  t.push(teil(rahm(W - 0.12, H - 0.12, 0.5, 0.14, 0.42, 0.14, TI, 0.03), 'blatt2', { r: 0.75 }).translate(0, cy, z1 - 0.2 - TI)); // Mantel
  const rw = rundRechteck(W - 0.2, H - 0.2, 0.45), oe = new T.Path(); oe.absarc(0, 2.6 - cy, 0.2, 0, 7, true); rw.holes.push(oe); t.push(teil(ring(0.2, 0.035, 10, 30), 'messing', { m: 0.9, r: 0.35 }).translate(0, 2.6, z1 - 0.12 - TI), teil(drehRund([[0.09, 0], [0.16, 0], [0.16, 0.06], [0.12, 0.12], [0.09, 0.12]], 10, 20), 'tinte').rotateZ(-PI / 2).translate(W / 2 - 0.04, 0.75, -1.2)); // Öse für den Faden, Tülle fürs Kabel
  t.push(teil(form(rw, 0.06, 0.02), 'himmel').translate(0, cy, z1 - 0.2 - TI)); // Rückwand
  t.push(teil(kasten(W - 0.4, 0.1, TI - 0.1, 0.03), 'himmel').translate(0, 1.42, z1 - 0.2 - TI / 2)); // Boden innen
  t.push(teil(kasten(3.5, 0.06, 0.22, 0.025), 'blatt').translate(-0.3, 0.84, z1 + 0.13));
  t.push(teil(drehRund([[0, 0], [0.26, 0], [0.27, 0.08], [0.22, 0.16], [0, 0.18]], 16, 32), 'tiefblau', { r: 0.4 }).rotateX(PI / 2).translate(1.95, 0.93, z1 + 0.04), teil(kasten(0.04, 0.2, 0.03, 0.01), 'blatt').translate(1.95, 1.0, z1 + 0.225)); // Drehknopf
  for (let i = 0; i < 9; i++) t.push(teil(kasten(0.1, 0.03, 1.5, 0.014), 'tinte2').translate(-1 + i * 0.25, H + 0.235, z1 - 1.8)); // Lüftung
  if (fein()) t.push(...[-1, 1].flatMap((s) => naht([V(s * 1.6, H + 0.226, z1 - 0.35), V(s * 1.6, H + 0.226, z1 - 1.8), V(s * 1.6, H + 0.226, z1 - TI)], 'holzD')));
  for (const x of [-1.9, 1.9]) for (const z of [z1 - 0.5, z1 - 2.8]) t.push(teil(drehRund([[0, 0], [0.2, 0], [0.25, 0.06], [0.23, 0.26], [0, 0.28]], 14, 24), 'tinte', { r: 0.6 }).translate(x, 0, z));
  t.push(teil(drehRund([[0, 1.46], [0.7, 1.46], [0.74, 1.5], [0.6, 1.56], [0.26, 1.62], [0.24, 1.7], [0.4, 1.8], [0, 1.82]], 40, 36), 'holz', { r: 0.5 }).translate(0, 0, z1 - 1.25)); // Sockel
  t.push(teil(rohr([V(-0.85, H + 0.2, z1 - 0.55), V(-0.85, H + 0.5, z1 - 0.55), V(-0.6, H + 0.62, z1 - 0.55), V(0.6, H + 0.62, z1 - 0.55), V(0.85, H + 0.5, z1 - 0.55), V(0.85, H + 0.2, z1 - 0.55)], 0.075, 50, 12), 'holzD', { r: 0.5 }), ...[-0.85, 0.85].map((x) => teil(drehRund([[0.07, 0], [0.15, 0], [0.15, 0.03], [0.09, 0.06], [0.07, 0.06]], 10, 22), 'messing', { m: 0.9, r: 0.35 }).translate(x, H + 0.235, z1 - 0.55))); // Tragegriff mit Beschlägen
  t.push(blatt(2.1, 0.42, { feld: b.feld(2.1, 0.42, (x) => schreib(x, 'dein Rechner', 0.16, 0.29, 0.27, GROSS, FARBE.tinte, 400)), farbe: 'butter', d: 0.02, r: 0.03, nx: 2, nz: 2 }).rotateX(PI / 2).translate(0.35, 0.52, z1 + 0.07));
  const kas = c.ding(fuege(t)); kas.position.x = cx; kas.name = 'rechner'; g.add(kas);
  const kopf = hirn(c); kopf.position.set(cx + 0.05, 2.86, z1 - 1.25); kopf.rotation.set(0.12, 0.95, 0); kopf.name = 'hirn'; g.add(kopf);

  // Netzdose mit Fähnchen
  const NX = 5.1, NZ = 0.6, dose = c.ding(fuege([teil(kasten(1.7, 0.95, 1.5, 0.16, 4), 'blatt2', { r: 0.7 }).translate(0, 0.52, 0), teil(kasten(0.05, 0.42, 0.5, 0.02), 'tinte').translate(-0.845, 0.5, 0.15), teil(kasten(0.05, 0.42, 0.5, 0.02), 'tinte2').translate(-0.845, 0.5, -0.42), teil(drehteil([[0, 0.98], [0.11, 0.98], [0.12, 1.03], [0.09, 1.08], [0.045, 1.13], [0.036, 3.0], [0.06, 3.03], [0.07, 3.07], [0.045, 3.12], [0, 3.13]], 18), 'holzD', { r: 0.5 }).translate(0.45, 0, 0), ...[-0.6, 0.6].flatMap((x) => [-0.5, 0.5].map((z) => teil(new T.CylinderGeometry(0.1, 0.1, 0.08, 16), 'tinte').translate(x, 0.04, z))), teil(kasten(1.72, 0.02, 1.52, 0.008), 'tinte2').translate(0, 0.42, 0), ...[0, 1].map((i) => teil(drehRund([[0, 0], [0.045, 0], [0.04, 0.025], [0, 0.03]], 8, 14), i ? 'butter' : 'salbei', { r: 0.4 }).translate(-0.6, 0.995, 0.15 - i * 0.57)), ...[-0.62, 0.62].map((z) => niete(0.05, 'metall').rotateZ(PI / 2).translate(-0.85, 0.84, z))])); dose.position.set(NX, 0, NZ); dose.name = 'dose'; g.add(dose);
  const fahne = c.ding(blatt(1.25, 0.66, { feld: b.feld(1.25, 0.66, (x) => schreib(x, 'Netz', 0.3, 0.45, 0.4, HAND, FARBE.tinte, 600)), farbe: 'salbei', unten: 'salbei', d: 0.022, r: 0.02, nx: 12, nz: 3, biege: (x, z) => V(x, 0.06 * Math.sin(x * 4), z) }).rotateX(PI / 2).translate(0.67, 0, 0)); fahne.name = 'fahne'; g.add(fahne);
  // Stecker und Netzkabel
  const stecker = c.ding(fuege([teil(kasten(0.46, 0.3, 0.36, 0.035), 'blatt', { r: 0.35 }).translate(0.12, 0, 0), teil(kasten(0.34, 0.04, 0.13, 0.015), 'blatt', { r: 0.35 }).rotateZ(0.16).translate(0.08, 0.2, 0), ...Array.from({ length: 6 }, (_, i) => teil(kasten(0.14, 0.02, 0.022, 0.006), 'messing', { m: 0.9, r: 0.3 }).translate(0.28, 0.152, -0.12 + i * 0.048)), teil(drehRund([[0, 0], [0.1, 0.0], [0.12, 0.05], [0.17, 0.3], [0.18, 0.4], [0, 0.42]], 20, 20), 'tiefblau', { r: 0.6 }).rotateZ(-PI / 2).translate(-0.5, 0, 0)])); stecker.name = 'stecker'; g.add(stecker);
  const DRIN = V(NX - 1.08, 0.5, NZ + 0.15), DRAUS = V(2.4, 0.2, 3.5), kab = V(cx + W / 2 - 0.02, 0.75, -1.2);
  const kabelStoff = new T.MeshStandardMaterial({ color: '#5E6C78', roughness: 0.55 }), KN = 44;
  const kabel = new Seil(new Float32Array(Array.from({ length: KN }, (_, i) => { const s = i / (KN - 1); return [misch(kab.x, DRIN.x - 0.5, s), 0.6 - 0.5 * Math.sin(s * PI), misch(kab.z, DRIN.z, s) + Math.sin(s * PI) * 1.2]; }).flat()), 5.6 / (KN - 1)); kabel.r = 0.07; kabel.daempf = 0.94; kabel.fest.set(0, kab);
  const kg = new Garn(2 * KN, kabelStoff, 0.07, 10); kg.mesh.name = 'kabel'; g.add(kg.mesh);
  const sp = DRIN.clone(), ziel = DRIN.clone(); let zieht = false, ruhe = 0, fz = 1, dreh = 0; const h = V();
  hoere('netz', (v) => { if (!zieht) ziel.copy(v ? DRIN : DRAUS); ruhe = 0; });
  // Papiere
  const PB = 3.1, PH = 2.15; let naechstes = 0, papN = 0;
  const papiere = [0, 1, 2].map(() => { const s = new Schrift(PB, PH, 200), farben = Object.fromEntries((['himmel', 'butter', 'blatt', 'salbei'] as Farbe[]).map((f) => [f, blatt(PB, PH, { feld: s.feld, farbe: f, d: 0.024, r: 0.04, nx: 12, nz: 16, biege: roll(PH, 0.16) })])); const m = c.ding(farben.blatt, s.stoff); m.visible = false; m.name = `papier${papN++}`; g.add(m); return { m, s, farben, t: -1, alt: 0, altZ: 0, nr: -1 }; });
  let denkt = 0, wartet = -1;
  hoere('satz', ({ i }) => { if (i < 0) return; denkt = 0.75; wartet = i; ruhe = 0; });
  const gib = (i: number) => {
    const d = SAETZE[i], p = papiere[naechstes++ % 3]; papiere.forEach((q) => { if (q !== p && q.t >= 0) q.altZ++; });
    p.m.geometry = p.farben[d.farbe]; p.t = 0; p.alt = p.altZ = 0; p.m.visible = true;
    p.s.male((x) => { schreib(x, d.art, 0.2, 0.38, 0.17, TEXT, FARBE.tinte2, 500); schreib(x, d.titel, 0.2, 0.78, 0.33, GROSS, FARBE.tinte, 400, PB - 0.4); d.zeilen.forEach((s, k) => { const y = 1.2 + k * 0.32; if (d.art === 'Liste') { x.strokeStyle = FARBE.tinte2; x.lineWidth = 0.025; x.strokeRect(0.22, y - 0.17, 0.19, 0.19); schreib(x, s, 0.54, y, 0.28); } else schreib(x, s, 0.2, y, 0.3); }); });
  };
  const EIN = V(-5.6, DICKE, -9.5), AUS = V(-5.4, DICKE, 8);
  g.add(new Garn(160, c.faden).kurve(kurve([EIN, V(-5.6, DICKE, -7), V(-3.4, DICKE, -4.6), V(-1.6, 0.5, -4.1), V(cx, 1.9, -3.5), V(cx, 2.6, -2.75), V(cx, 2.62, -2.2), V(cx, 2.7, -1.4)]), 160, 0).mesh, new Garn(200, c.faden).kurve(kurve([V(cx - 0.75, 2.6, -0.5), V(cx - 1.4, 1.95, 0.1), V(cx - 1.66, 1.66, 0.55), V(cx - 1.75, 1.64, 0.98), V(cx - 1.84, 1.5, 1.17), V(cx - 1.98, 1.0, 1.24), V(cx - 2.2, 0.35, 1.35), V(cx - 2.7, DICKE, 2.0), V(-5.0, DICKE, 3.4), V(-5.6, DICKE, 5.6), AUS]), 200, 0).mesh);
  return {
    gruppe: g, ziel: V(0.9, 1.5, 0.9), rahmen: [new T.Box3(V(cx - W / 2, 0, -2.5), V(cx + W / 2, H + 0.75, 1)), new T.Box3(V(cx - 1.9, 0, 1), V(cx + 2.4, 0.4, 4.3)), new T.Box3(V(NX - 0.85, 0, -0.2), V(NX + 0.9, 1, 1.4)), new T.Box3(V(NX, 2, 0.5), V(NX + 1.75, 3.1, 0.7))], neig: 0.46, ein: EIN, aus: AUS, einR: V(0, 0, 1), ausR: V(0.2, 0, 2.4),
    griffe: [{ sofort: true, trifft: (r) => kastenTreffer(r, stecker, stecker.geometry.boundingBox!, 0.3), start() { zieht = true; }, zug(r) { aufEbene(r, 0.6, h); ziel.set(klemm(h.x, 1.6, DRIN.x), 0.6, klemm(h.z, 0.4, 5)); const weg = ziel.distanceTo(DRIN); setze('netz', weg < 0.75); if (weg < 0.4) ziel.copy(DRIN); ruhe = 0; }, ende() { zieht = false; if (w.netz) ziel.copy(DRIN); else ziel.y = 0.2; ruhe = 0; } }],
    flecken: [{ o: kas, b: new T.Box3(V(-2.4, 0, -2.4), V(2.4, 0.4, 0.95)) }, { o: dose, b: dose.geometry.boundingBox!.clone().setFromCenterAndSize(V(0, 0.5, 0), V(1.7, 0.95, 1.5)) }, { o: stecker, b: stecker.geometry.boundingBox! }, ...papiere.map((p) => ({ o: p.m as T.Object3D, b: new T.Box3(V(-PB / 2, 0, -PH / 2), V(PB / 2, 0.04, PH / 2)) }))],
    schritt(dt) {
      let an = false; if (denkt > 0) { denkt -= dt; an = true; if (denkt <= 0) { gib(wartet); kopf.rotation.set(0.12, 0.95, 0); kopf.scale.setScalar(1); } else { const e = Math.sin((denkt / 0.75) * PI); kopf.rotation.y = 0.95 + Math.sin(denkt * 21) * 0.09 * e; kopf.scale.set(1 + 0.05 * e * Math.sin(denkt * 30), 1 - 0.06 * e * Math.sin(denkt * 30), 1); } }
      for (const p of papiere) if (p.t >= 0) {
        if (p.t < 1) { p.t = Math.min(1, p.t + dt / 0.9); an = true; } const va = p.alt; p.alt = naeher(p.alt, p.altZ, 6, dt); if (Math.abs(va - p.alt) > 1e-4) an = true;
        const s = weich(p.t), f = klemm((s - 0.72) / 0.28), a = Math.min(p.alt, 2); p.m.position.set(cx - 0.3 + a * 0.55 + f * 0.25, misch(0.93, 0.03, f * f) + 0.075 * (2 - a), misch(z1 - 1.1, z1 + 2.15, s) - a * 0.12); p.m.rotation.set(Math.sin(f * PI) * 0.34, -a * 0.13 + f * 0.05, 0);
        if (p.altZ > 2) p.m.visible = false;
      }
      const vf = fz; fz = naeher(fz, w.netz ? 1 : 0, 7, dt); if (Math.abs(vf - fz) > 1e-4) an = true; fahne.position.set(NX + 0.49, misch(2.8, 2.82, fz), NZ + 0.12); fahne.rotation.set(0, 0, misch(-1.2, 0.06, fz));
      const d = sp.distanceTo(ziel); sp.lerp(ziel, 1 - Math.exp(-(zieht ? 24 : 11) * dt)); if (d > 0.003) ruhe = 0; else ruhe += dt; if (ruhe > 2 && !an) return false;
      if (ruhe <= 2) { dreh = naeher(dreh, w.netz ? 0 : klemm((DRIN.z - sp.z) * 0.22, -0.9, 0.9), 8, dt); stecker.position.copy(sp); stecker.rotation.y = dreh; const e = V(-0.5, 0, 0).applyEuler(stecker.rotation).add(sp); kabel.fest.set(KN - 1, e); kabel.fest.set(KN - 2, V(-0.62, 0, 0).applyEuler(stecker.rotation).add(sp)); kabel.schritt(dt); kg.seil(kabel.p, KN); }
      return true;
    },
  };
}
