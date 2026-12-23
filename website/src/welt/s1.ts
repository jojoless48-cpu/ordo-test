/** Kapitel 1: der Haufen. Ziehen am Faden legt alles in Reih und Glied; der Faden schreibt „unyo". */
import * as T from 'three';
import * as C from 'cannon-es';
import { klemm, misch, naeher, V, weich, zufall } from './kit';
import { abtasten, DICKE, Garn, Seil, type Hindernis } from './faden';
import { aufEbene, kastenTreffer, type Griff, type Kontext, type Station } from './buehne';
import * as D from './dinge';
import { hoere, setze, w } from '../zustand';

/** „unyo" als ein Strich: x nach rechts, y nach oben, x-Höhe 1 (hier um 1 angehoben, damit die Unterlänge des y Platz hat); dritter Wert hebt an Kreuzungen */
const WORT: [number, number, number?][] = [
  [-0.5, 0.05], [-0.3, 1.5], [-0.12, 1.9], [0.05, 2.0], [0.14, 1.85], [0.14, 1.4], [0.18, 1.15], [0.32, 1.0], [0.55, 1.0], [0.78, 1.15], [0.92, 1.5], [0.98, 2.0], [0.98, 1.5], [1.0, 1.15], [1.1, 1.0], [1.3, 1.02], [1.42, 1.4], [1.5, 1.8], [1.62, 1.98], [1.78, 1.92], [1.86, 1.6], [1.86, 1.02], [1.88, 1.55, 0.5], [2.04, 1.9], [2.22, 2.0], [2.38, 1.85], [2.42, 1.5], [2.42, 1.15], [2.55, 1.0], [2.8, 1.2], [2.98, 1.62], [3.06, 1.98], [3.06, 1.4], [3.12, 1.12], [3.28, 1.0], [3.5, 1.04], [3.72, 1.3], [3.86, 1.98], [3.86, 1.3], [3.83, 0.5], [3.7, 0.0], [3.45, -0.15], [3.28, 0.05], [3.45, 0.4, 1.3], [3.9, 0.75], [4.3, 1.12], [4.62, 1.72], [5.0, 2.02], [4.66, 1.9, 1.3], [4.46, 1.5, 1.2], [4.62, 1.1], [5.0, 0.98], [5.38, 1.14], [5.52, 1.52], [5.38, 1.9], [5.08, 2.03, 1.4], [5.08, 1.84, 1.5], [5.41, 1.72, 1.4], [5.84, 1.8], [6.45, 0.9],
];
export const ordoKurve = (g: number, mx: number, mz: number, schluss: T.Vector3[] = [], anfang: T.Vector3[] = []) => {
  const k = new T.CatmullRomCurve3([...anfang, ...WORT.map(([x, y, h]) => V((x - 2.75) * g + mx, DICKE * (1 + (h ?? 0) * 1.5), -(y - 0.8) * g + mz)), ...schluss], false, 'centripetal'); k.arcLengthDivisions = 600; return k;
};
interface Koerper { m: T.Mesh; k: C.Body; reihe: number; slot: T.Vector3; dreh: T.Quaternion; von: T.Vector3; vonQ: T.Quaternion; o: number; ordnung: boolean; hoch: number; rang: number; aufQ: T.Quaternion; zieh?: T.Vector3; hind: Hindernis }

const RAND = { x0: 4.75, x1: 4.95, z0: 4.05, z1: 4.15 };
export function station1(c: Kontext): Station {
  const g = new T.Group(), b = c.bogen, z = zufall(7);
  const liste: [T.BufferGeometry, number, number?][] = [
    [D.klemmbrett(b), 0], [D.ordner(b), 0], [D.umschlag(b, 'blatt', 'Rechnung'), 0], [D.kalender(b), 0], [D.handy(), 0], [D.bon(b), 0],
    [D.hoerer(), 1], [D.umschlag(b, 'himmel', 'Angebot'), 1], [D.tasse(), 1], [D.visitenkarte(b, 'E. Brandt', 'Tischlerei'), 1], [D.stempel(), 1], [D.block(b, 'butter', 'Rückruf Brandt!'), 1],
    [D.haftzettel(b, 'rose', 'Wer hat den Schlüssel?', 0.23), 2], [D.bleistift('salbei'), 2], [D.haftzettel(b, 'himmel', 'Passwort??', 0.24, 0.26), 2], [D.schluessel(b), 2], [D.haftzettel(b, 'flieder', 'Freitag ab 15 Uhr frei'), 2], [D.klammer(), 2, Math.PI / 2], [D.klammer('messing'), 2, Math.PI / 2], [D.klammer(), 2, Math.PI / 2], [D.knuell(), 2], [D.visitenkarte(b, 'Jo Reuter', 'Steuerbüro', 'butter'), 2],
  ];
  const welt = new C.World({ gravity: new C.Vec3(0, -24, 0) }); welt.allowSleep = true; (welt.solver as C.GSSolver).iterations = 14; welt.broadphase = new C.SAPBroadphase(welt);
  welt.defaultContactMaterial.friction = 0.45; welt.defaultContactMaterial.restitution = 0.12; welt.defaultContactMaterial.contactEquationStiffness = 5e6; welt.defaultContactMaterial.contactEquationRelaxation = 4;
  const wand = (x: number, y: number, zz: number, q: [number, number, number, number]) => { const k = new C.Body({ mass: 0, shape: new C.Plane() }); k.position.set(x, y, zz); k.quaternion.setFromAxisAngle(new C.Vec3(q[0], q[1], q[2]), q[3]); welt.addBody(k); };
  wand(0, 0, 0, [1, 0, 0, -Math.PI / 2]); // Die Wände stehen da, wo das Bild endet; so liegt nie etwas halb draußen.
  wand(-RAND.x0, 0, 0, [0, 1, 0, Math.PI / 2]); wand(RAND.x1, 0, 0, [0, 1, 0, -Math.PI / 2]); wand(0, 0, -RAND.z0, [0, 1, 0, 0]); wand(0, 0, RAND.z1, [0, 1, 0, Math.PI]);

  const reihen = [{ z: -4.35, b: 12 }, { z: 2.25, b: 11.6 }, { z: 4.45, b: 12 }];
  const koerper: Koerper[] = liste.map(([geo, reihe, yaw = 0], i) => {
    const m = c.ding(geo), bb = geo.boundingBox!, mitte = bb.getCenter(V()), halb = bb.getSize(V()).multiplyScalar(0.5);
    const k = new C.Body({ mass: 0.5 + halb.x * halb.z * 0.7, linearDamping: 0.12, angularDamping: 0.3 }); k.allowSleep = true; k.sleepSpeedLimit = 0.35; k.sleepTimeLimit = 0.4;
    const hy = Math.max(0.09, halb.y), form = i === 20 ? new C.Sphere(0.46) : new C.Box(new C.Vec3(halb.x * 0.99, hy, halb.z * 0.99));
    k.addShape(form, new C.Vec3(mitte.x, mitte.y, mitte.z));
    const s: Koerper = { m, k, reihe, slot: V(), dreh: new T.Quaternion().setFromAxisAngle(V(0, 1, 0), yaw), von: V(), vonQ: new T.Quaternion(), o: 0, ordnung: false, hoch: 0, rang: 0, aufQ: new T.Quaternion(), hind: { inv: new T.Matrix4(), welt: m.matrix, b: bb } };
    m.name = `ding${i}`; s.hind.stoss = (p, d) => { if (k.type === C.Body.DYNAMIC && !s.ordnung) { k.applyImpulse(new C.Vec3(d.x * 0.5, d.y * 0.5, d.z * 0.5), new C.Vec3(p.x - k.position.x, p.y - k.position.y, p.z - k.position.z)); } };
    g.add(m); return s;
  });
  // Reihen im Blocksatz: gleiche Abstände, Mitten auf einer Linie
  reihen.forEach((r, ri) => {
    const in_ = koerper.filter((k) => k.reihe === ri), br = in_.map((k) => { const s = k.m.geometry.boundingBox!; return k.dreh.y > 0.1 ? s.max.z - s.min.z : s.max.x - s.min.x; }), luft = (r.b - br.reduce((a, x) => a + x, 0)) / (in_.length - 1);
    let x = -r.b / 2; in_.forEach((k, i) => { const s = k.m.geometry.boundingBox!, mi = s.getCenter(V()).applyQuaternion(k.dreh); k.slot.set(x + br[i] / 2 - mi.x, -s.min.y + 0.01, r.z - mi.z); x += br[i] + luft; });
  });

  const AUS = V(0.4, DICKE, 8.6), kurve = ordoKurve(1.66, -0.35, -0.5, [V(6.75, DICKE, 0.4), V(6.95, DICKE, 2.4), V(6.7, DICKE, 4.8), V(5.3, DICKE, 6.2), V(2.6, DICKE, 6.4), V(0.8, DICKE, 7.2), AUS], [V(-6.9, DICKE, -0.6), V(-6.3, DICKE, 0.6)]);
  const N = 230, ziel = abtasten(kurve, N), zielJ = ziel.slice(), L = kurve.getLength() / (N - 1);
  // so viele Windungen, dass die ganze Fadenlänge im Haufen steckt und das Ende glatt ausläuft
  const wirr = () => { const p: T.Vector3[] = []; let k: T.CatmullRomCurve3; do { const i = p.length, a = i * 2.4 + z(), r = 1 + z() * 3; p.push(V(Math.cos(a) * r, 12 + z() * 2.4, Math.sin(a) * r * 0.85)); k = new T.CatmullRomCurve3([...p, V(2.6, 1, 3.4), V(1.6, DICKE, 6), V(0.5, DICKE, 7.7), AUS], false, 'centripetal'); } while (k.getLength() < L * (N - 1) && p.length < 60); return abtasten(k, N); };
  let zug = 0, zugZiel = 0, ruhe = 0, still = 0;
  const seil = new Seil(wirr(), L); seil.ziel = zielJ; for (let i = N - 4; i < N; i++) seil.fest.set(i, V().fromArray(ziel, i * 3)); seil.hindernisse = koerper.map((k) => k.hind); seil.runden = 8;
  const garn = new Garn(2 * N, c.faden).lose(true, false); g.add(garn.mesh);
  const schild = c.ding(D.anhaenger(b, 'zieh mal', 1.45)); schild.name = 'schild'; g.add(schild); const anhang = () => N - 27 + Math.round(4 * weich(zug));

  const wuerfel = () => koerper.forEach((k, i) => {
    const a = i * 2.39996, r = 0.4 + Math.sqrt(i / koerper.length) * 4.3; k.k.position.set(Math.cos(a) * r, 1.2 + i * 0.42, Math.sin(a) * r * 0.8); k.k.velocity.set(0, -4, 0);
    k.k.quaternion.setFromEuler((z() - 0.5) * 1.3, z() * 6.28, (z() - 0.5) * 1.3); k.k.angularVelocity.set((z() - 0.5) * 6, (z() - 0.5) * 4, (z() - 0.5) * 6); k.k.wakeUp();
  });
  wuerfel(); koerper.forEach((k) => welt.addBody(k.k));

  /* Ordnen in drei Zügen: anheben, in eigener Höhe hinüber, absetzen. Wessen Wege sich kreuzen, der fliegt in einer anderen Höhe; so stößt nichts durcheinander. */
  const LOS = 0.12, stuetzen = Array.from({ length: 16 }, (_, j) => j / 15), ecke = V(), q0 = new T.Quaternion(); let p = 0, gipfel = 3;
  const spanne = (b: T.Box3, q: T.Quaternion) => { let lo = 1e9, hi = -1e9; for (let j = 0; j < 8; j++) { ecke.set(j & 1 ? b.max.x : b.min.x, j & 2 ? b.max.y : b.min.y, j & 4 ? b.max.z : b.min.z).applyQuaternion(q); lo = Math.min(lo, ecke.y); hi = Math.max(hi, ecke.y); } return [lo, hi]; };
  const plane = () => {
    const da: { k: Koerper; lo: number; hi: number; r: number; w: T.Vector3[] }[] = []; gipfel = 3;
    // wer auf wem liegt, sagen die Berührungen der Physik
    const lage = new Map(koerper.map((k) => [k.k, k.m.geometry.boundingBox!.getCenter(ecke).applyQuaternion(k.m.quaternion).y + k.m.position.y]));
    for (let n = 0; n < 22; n++) for (const q of welt.contacts) { const a = lage.get(q.bi), b = lage.get(q.bj); if (a === undefined || b === undefined || Math.abs(q.ni.y) < 0.15) continue; if (q.ni.y > 0 && b <= a) lage.set(q.bj, a + 0.01); if (q.ni.y < 0 && a <= b) lage.set(q.bi, b + 0.01); }
    for (const k of [...koerper].sort((x, y) => lage.get(x.k)! - lage.get(y.k)!)) {
      k.von.copy(k.m.position); k.vonQ.copy(k.m.quaternion); k.o = 1; const b = k.m.geometry.boundingBox!, A = spanne(b, k.vonQ), B = spanne(b, k.dreh), s = b.getSize(V()), m = b.getCenter(V()), lo = Math.min(A[0], B[0]) - 0.05, hi = Math.max(A[1], B[1]) + 0.05, r = Math.hypot(s.x, s.z) / 2 + 0.05;
      const w0 = m.clone().applyQuaternion(k.vonQ).add(k.von), w1 = m.clone().applyQuaternion(k.dreh).add(k.slot), wege = stuetzen.map((j) => w0.clone().lerp(w1, j).setY(0));
      let h = Math.max(k.von.y + 0.1, 0.4 - lo + s.length() * 0.22); for (let n = 0; n < 40; n++) { const im = da.find((d) => h + lo < d.k.hoch + d.hi && h + hi > d.k.hoch + d.lo && wege.some((v, j) => v.distanceTo(d.w[j]) < r + d.r)); if (!im) break; h = im.k.hoch + im.hi - lo + 0.02; }
      k.hoch = h; k.rang = da.length / koerper.length; gipfel = Math.max(gipfel, h + hi); da.push({ k, lo, hi, r, w: wege });
    }
  };
  const richte = (an: boolean, wurf: boolean) => koerper.forEach((k) => {
    if (k.ordnung === an) return; k.ordnung = an; if (an) return welt.removeBody(k.k);
    const P = k.m.position, q = k.m.quaternion; k.k.position.set(P.x, P.y + (wurf ? 0.3 : 0), P.z); k.k.quaternion.set(q.x, q.y, q.z, q.w); k.k.velocity.setZero(); k.k.angularVelocity.setZero();
    if (wurf) { k.k.velocity.set((z() - 0.5) * 7 - P.x * 1.1, 7 + z() * 6, (z() - 0.5) * 7 - P.z * 1.1); k.k.angularVelocity.set((z() - 0.5) * 12, (z() - 0.5) * 8, (z() - 0.5) * 12); } welt.addBody(k.k); k.k.wakeUp();
  });
  const setzeZiel = () => { const auf = weich(p / 0.16) * (1 - weich((p - 0.72) / 0.28)) * (gipfel + 0.6); for (let i = 0; i < N; i++) zielJ[i * 3 + 1] = ziel[i * 3 + 1] + auf * klemm((N - 14 - i) / 40); };
  garn.mesh.name = 'faden'; hoere('ordnung', (v) => { zugZiel = v ? 1 : 0; ruhe = 0; if (!v) { zug = p = 0; richte(false, true); setzeZiel(); seil.zielKraft = 0; for (let i = 0; i < N - 24; i++) seil.q[i * 3 + 1] -= 0.17 * klemm((N - 24 - i) / 30); } });

  const griffe: Griff[] = koerper.map((k) => {
    const p = V(), ab = V(); let hoehe = 1;
    return { trifft: (r) => kastenTreffer(r, k.m, k.m.geometry.boundingBox!), start(r) { hoehe = k.ordnung ? 1.35 - k.m.geometry.boundingBox!.min.y : Math.max(1.5, k.m.position.y + 0.7); aufEbene(r, k.m.position.y, p); ab.set(k.m.position.x - p.x, 0, k.m.position.z - p.z); k.zieh = k.m.position.clone().setY(hoehe); k.k.wakeUp(); },
      zug(r) { aufEbene(r, hoehe, p); k.zieh!.set(klemm(p.x + ab.x, ...(k.ordnung ? [-6, 6] : [-RAND.x0, RAND.x1]) as [number, number]), hoehe, klemm(p.z + ab.z, ...(k.ordnung ? [-5, 5] : [-RAND.z0, RAND.z1]) as [number, number])); }, ende() { k.zieh = undefined; const v = k.k.velocity, s = v.length(); if (s > 16) v.scale(16 / s, v); } };
  });
  const sg = (() => { let i = 0, h = 1; const p = V(), a = V(); let ziehend = false;
    const f: Griff & { an: () => boolean } = { sofort: true, an: () => ziehend, trifft: (r) => { const s = kastenTreffer(r, schild, schild.geometry.boundingBox!, 0.2); const n = seil.naechster(r, 0.38); if (s === null && n < 0) return null; i = s !== null ? anhang() : Math.min(N - 2, n); return s ?? r.origin.distanceTo(seil.punkt(i)) - 0.6; },
      start(r) { ziehend = true; ruhe = 0; h = Math.max(0.5, seil.punkt(i).y + 0.35); aufEbene(r, h, a); seil.fest.set(i, a.clone()); },
      zug(r) { aufEbene(r, h, p); seil.fest.set(i, p.clone()); if (!w.ordnung) { zugZiel = klemm(p.distanceTo(a) / 5.2); if (zugZiel > 0.97) setze('ordnung', true); } },
      ende() { ziehend = false; ruhe = 0; seil.fest.delete(i); if (!w.ordnung) { if (zugZiel > 0.4) setze('ordnung', true); else zugZiel = 0; } } };
    return f; })();
  griffe.push(sg);

  const tb = new T.Box3(), e2 = V(); const setzeSchild = () => { const si = anhang(), p = seil.punkt(si), q = seil.punkt(si + 3), y = Math.max(0.03, p.y - 0.05); schild.position.set(p.x, y + 0.03, p.z); const d = Math.atan2(-(q.z - p.z), q.x - p.x); const soll = w.ordnung ? -0.55 : d * 0.25; schild.rotation.set(0, soll, w.ordnung ? 0 : klemm(-(p.y - 0.1) * 0.55, -0.7, 0)); schild.position.x -= 0.16 * Math.cos(soll);
    // auf dem, was darunter liegt, nicht darin
    if (zug < 0.9) for (let n = 0; n < 8; n++) { schild.updateMatrix(); if (![0.2, 0.75, 1.35].some((x) => [-0.25, 0.25].some((q) => { ecke.set(x, -0.03, q).applyMatrix4(schild.matrix); return koerper.some((k) => tb.copy(k.m.geometry.boundingBox!).expandByScalar(0.07).containsPoint(e2.copy(ecke).applyMatrix4(k.hind.inv))); }))) break; schild.position.y += 0.09; schild.rotation.z *= 0.7; } };
  const haufen = new T.Box3(V(-RAND.x0, 0, -RAND.z0), V(RAND.x1, 1.5, RAND.z1)), reihe = new T.Box3(V(-6.1, 0, -5.8), V(7.0, 0.4, 6.5)), rahmen = haufen.clone();
  return {
    gruppe: g, ziel: V(0, 0.2, 0.1), rahmen: [rahmen], neig: 0.98, griffe, aus: AUS, ausR: V(-0.4, 0, 1.4),
    flecken: koerper.map((k, i) => ({ o: k.m, b: k.m.geometry.boundingBox!, k: [15, 17, 18, 19].includes(i) ? 0.3 : i === 6 ? 0.6 : 1 })), // Schlüssel, Klammern und Hörer füllen ihren Kasten nicht aus
    schritt(dt) {
      let an = false;
      const vor = zug; zug = zugZiel > zug ? Math.min(zugZiel, zug + dt * (sg.an() ? 1.1 : 0.36)) : Math.max(zugZiel, zug - dt * 1.5); if (zug !== vor) an = true;
      const nah = weich(zug); rahmen.min.lerpVectors(haufen.min, reihe.min, nah); rahmen.max.lerpVectors(haufen.max, reihe.max, nah);
      if (zug > LOS && !koerper[0].ordnung) { plane(); richte(true, false); } else if (zug <= LOS && koerper[0].ordnung) richte(false, false);
      const pv = p; p = klemm((zug - LOS) / (1 - LOS)); if (p !== pv) setzeZiel();
      const h2 = weich((p - 0.38) / 0.38), h3 = weich((p - 0.76) / 0.24);
      for (const k of koerper) {
        if (k.ordnung) {
          if (k.zieh) { const P = k.m.position, f = 1 - Math.exp(-14 * dt), oben = klemm((P.y - k.slot.y) / (k.zieh.y - k.slot.y) * 1.5 - 0.5); P.y = misch(P.y, k.zieh.y, f); P.x = misch(P.x, k.zieh.x, f * oben); P.z = misch(P.z, k.zieh.z, f * oben); // erst anheben, dann hinüber
            k.m.quaternion.slerp(k.dreh, 0.1); k.von.copy(k.m.position); k.aufQ.copy(k.m.quaternion); k.o = 0; an = true; }
          else if (k.o < 1) { k.o = Math.min(1, k.o + dt / 0.8); const t = weich(k.o), s = weich(k.o * 1.35); k.m.position.set(misch(k.von.x, k.slot.x, s), misch(k.von.y, k.slot.y, weich(k.o * 2.2 - 1.2)), misch(k.von.z, k.slot.z, s)); k.m.quaternion.slerpQuaternions(k.aufQ, k.dreh, t); an = true; }
          else if (p < 1 || pv < 1) { k.m.position.set(misch(k.von.x, k.slot.x, h2), misch(misch(k.von.y, k.hoch, weich((p - 0.12 - 0.15 * (1 - k.rang)) / 0.11)), k.slot.y, h3), misch(k.von.z, k.slot.z, h2)); k.m.quaternion.copy(q0.slerpQuaternions(k.vonQ, k.dreh, h2)); }
        } else if (k.zieh) { const q = k.k.position, v = k.k.velocity; v.set((k.zieh.x - q.x) * 13, (k.zieh.y - q.y) * 13, (k.zieh.z - q.z) * 13); const s = v.length(); if (s > 26) v.scale(26 / s, v); k.k.angularVelocity.scale(0.9, k.k.angularVelocity); an = true; }
      }
      if (!koerper[0].ordnung) {
        welt.step(1 / 60, dt, 3);
        // Haufen ohne nennenswerte Bewegung schlafen legen
        const wach = koerper.filter((k) => !k.ordnung && k.k.sleepState !== C.Body.SLEEPING); still = wach.some((k) => k.zieh || k.k.velocity.length() > 0.9 || k.k.angularVelocity.length() > 1.6) ? 0 : still + dt; if (still > 1.5) wach.forEach((k) => k.k.sleep());
        for (const k of koerper) if (!k.ordnung) {
          if (k.k.sleepState !== C.Body.SLEEPING) an = true; const q = k.k.position; if (q.y < -2 || Math.abs(q.x) > 9 || Math.abs(q.z) > 9) { q.set(z() * 2 - 1, 5, z() * 2 - 1); k.k.velocity.setZero(); }
          k.m.position.set(q.x, q.y, q.z); k.m.quaternion.set(k.k.quaternion.x, k.k.quaternion.y, k.k.quaternion.z, k.k.quaternion.w);
        }
      }
      for (const k of koerper) { k.m.updateMatrix(); k.hind.inv.copy(k.m.matrix).invert(); }
      const kraft = klemm((zug - 0.02) / 0.14); seil.zielKraft = naeher(seil.zielKraft, kraft * kraft, 6, dt);
      // Nach kurzer Ruhe schläft auch der Faden, sonst würde für unsichtbares Zittern gezeichnet
      ruhe = an || sg.an() ? 0 : ruhe + dt;
      if (ruhe < (seil.unruhe > 0.004 ? 5 : 1.5)) { seil.schritt(dt); garn.seil(seil.p, N); setzeSchild(); an = true; }
      return an;
    },
  };
}
