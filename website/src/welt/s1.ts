/** Kapitel 1: der Haufen. Ziehen am Faden legt alles in Reih und Glied; der Faden schreibt „ordo". */
import * as T from 'three';
import * as C from 'cannon-es';
import { klemm, misch, naeher, V, weich, zufall } from './kit';
import { abtasten, DICKE, Garn, Seil, type Hindernis } from './faden';
import { aufEbene, kastenTreffer, type Griff, type Kontext, type Station } from './buehne';
import * as D from './dinge';
import { hoere, setze, w } from '../zustand';

/** „ordo" als ein Strich: x nach rechts, y nach oben, x-Höhe 1; dritter Wert hebt an Kreuzungen */
const ORDO: [number, number, number?][] = [
  [-0.5, 0.05], [-0.1, 0.38], [0.22, 0.86], [0.56, 1.02], [0.2, 0.9, 1.3], [0, 0.5, 0.4], [0.16, 0.1], [0.54, -0.02], [0.92, 0.14], [1.06, 0.52], [0.92, 0.9], [0.62, 1.03, 1.4], [0.62, 0.84, 1.5], [0.95, 0.72, 1.4], [1.3, 0.8],
  [1.56, 1.02], [1.7, 1.2], [1.8, 1.06], [2.04, 0.98], [2.18, 0.84], [2.12, 0.45], [2.16, 0.12], [2.42, 0.0], [2.72, 0.24], [3.0, 0.72], [3.36, 1.0], [3.74, 0.93], [3.34, 1.02, 1.5], [3.0, 0.82, 1.3], [2.87, 0.42, 0.6], [3.06, 0.05], [3.4, 0.02], [3.72, 0.34], [3.88, 0.95], [3.97, 1.65], [3.92, 2.12], [3.8, 2.02], [3.8, 1.4, 0.6], [3.84, 0.75, 1.5], [3.92, 0.2], [4.16, -0.01], [4.46, 0.2], [4.78, 0.72],
  [5.16, 1.02], [4.82, 0.9, 1.3], [4.62, 0.5, 1.2], [4.78, 0.1], [5.16, -0.02], [5.54, 0.14], [5.68, 0.52], [5.54, 0.9], [5.24, 1.03, 1.4], [5.24, 0.84, 1.5], [5.57, 0.72, 1.4], [6.0, 0.8], [6.45, 0.9],
];
export const ordoKurve = (g: number, mx: number, mz: number, schluss: T.Vector3[] = [], anfang: T.Vector3[] = []) => {
  const k = new T.CatmullRomCurve3([...anfang, ...ORDO.map(([x, y, h]) => V((x - 2.75) * g + mx, DICKE * (1 + (h ?? 0) * 1.5), -(y - 0.8) * g + mz)), ...schluss], false, 'centripetal'); k.arcLengthDivisions = 600; return k;
};
interface Koerper { m: T.Mesh; k: C.Body; reihe: number; slot: T.Vector3; dreh: T.Quaternion; von: T.Vector3; vonQ: T.Quaternion; o: number; ordnung: boolean; schwelle: number; zieh?: T.Vector3; hind: Hindernis }

export function station1(c: Kontext): Station {
  const g = new T.Group(), b = c.bogen, z = zufall(22);
  const liste: [T.BufferGeometry, number, number?][] = [
    [D.klemmbrett(b), 0], [D.ordner(b), 0], [D.umschlag(b, 'blatt', 'Rechnung'), 0], [D.kalender(b), 0], [D.handy(), 0], [D.bon(b), 0],
    [D.hoerer(), 1], [D.umschlag(b, 'himmel', 'Angebot'), 1], [D.tasse(), 1], [D.visitenkarte(b, 'E. Brandt', 'Tischlerei'), 1], [D.stempel(), 1], [D.block(b, 'butter', 'Rückruf Brandt!'), 1],
    [D.haftzettel(b, 'rose', 'Wer hat den Schlüssel?', 0.23), 2], [D.bleistift('salbei'), 2], [D.haftzettel(b, 'himmel', 'Passwort??', 0.24, 0.26), 2], [D.schluessel(b), 2], [D.haftzettel(b, 'flieder', 'Freitag ab 15 Uhr frei'), 2], [D.klammer(), 2, Math.PI / 2], [D.klammer('messing'), 2, Math.PI / 2], [D.klammer(), 2, Math.PI / 2], [D.knuell(), 2], [D.visitenkarte(b, 'Jo Reuter', 'Steuerbüro', 'butter'), 2],
  ];
  const welt = new C.World({ gravity: new C.Vec3(0, -24, 0) }); welt.allowSleep = true; (welt.solver as C.GSSolver).iterations = 8; welt.broadphase = new C.SAPBroadphase(welt);
  welt.defaultContactMaterial.friction = 0.45; welt.defaultContactMaterial.restitution = 0.12; welt.defaultContactMaterial.contactEquationStiffness = 5e6; welt.defaultContactMaterial.contactEquationRelaxation = 4;
  const wand = (x: number, y: number, zz: number, q: [number, number, number, number]) => { const k = new C.Body({ mass: 0, shape: new C.Plane() }); k.position.set(x, y, zz); k.quaternion.setFromAxisAngle(new C.Vec3(q[0], q[1], q[2]), q[3]); welt.addBody(k); };
  wand(0, 0, 0, [1, 0, 0, -Math.PI / 2]); wand(-5.6, 0, 0, [0, 1, 0, Math.PI / 2]); wand(5.6, 0, 0, [0, 1, 0, -Math.PI / 2]); wand(0, 0, -5.4, [0, 1, 0, 0]); wand(0, 0, 5.2, [0, 1, 0, Math.PI]);

  const reihen = [{ z: -4.35, b: 12 }, { z: 2.25, b: 11.6 }, { z: 4.45, b: 12 }];
  const koerper: Koerper[] = liste.map(([geo, reihe, yaw = 0], i) => {
    const m = c.ding(geo), bb = geo.boundingBox!, mitte = bb.getCenter(V()), halb = bb.getSize(V()).multiplyScalar(0.5);
    const k = new C.Body({ mass: 0.5 + halb.x * halb.z * 0.7, linearDamping: 0.12, angularDamping: 0.3 }); k.allowSleep = true; k.sleepSpeedLimit = 0.35; k.sleepTimeLimit = 0.4;
    const hy = Math.max(0.09, halb.y * (reihe === 1 && i === 8 ? 1 : 0.92)), form = i === 20 ? new C.Sphere(0.42) : new C.Box(new C.Vec3(halb.x * 0.96, hy, halb.z * 0.96));
    k.addShape(form, new C.Vec3(mitte.x, mitte.y, mitte.z));
    const s: Koerper = { m, k, reihe, slot: V(), dreh: new T.Quaternion().setFromAxisAngle(V(0, 1, 0), yaw), von: V(), vonQ: new T.Quaternion(), o: 0, ordnung: false, schwelle: 0, hind: { inv: new T.Matrix4(), welt: m.matrix, b: bb } };
    m.name = `ding${i}`; s.hind.stoss = (p, d) => { if (k.type === C.Body.DYNAMIC && !s.ordnung) { k.applyImpulse(new C.Vec3(d.x * 0.5, d.y * 0.5, d.z * 0.5), new C.Vec3(p.x - k.position.x, p.y - k.position.y, p.z - k.position.z)); } };
    g.add(m); return s;
  });
  // Reihen im Blocksatz: gleiche Abstände, Mitten auf einer Linie
  reihen.forEach((r, ri) => {
    const in_ = koerper.filter((k) => k.reihe === ri), br = in_.map((k) => { const s = k.m.geometry.boundingBox!; return k.dreh.y > 0.1 ? s.max.z - s.min.z : s.max.x - s.min.x; }), luft = (r.b - br.reduce((a, x) => a + x, 0)) / (in_.length - 1);
    let x = -r.b / 2; in_.forEach((k, i) => { const s = k.m.geometry.boundingBox!, mi = s.getCenter(V()).applyQuaternion(k.dreh); k.slot.set(x + br[i] / 2 - mi.x, -s.min.y + 0.01, r.z - mi.z); x += br[i] + luft; });
  });
  koerper.forEach((k) => (k.schwelle = klemm(0.12 + ((k.slot.x + 6) / 12) * 0.55 + k.reihe * 0.07)));

  const AUS = V(0.4, DICKE, 8.6), kurve = ordoKurve(1.66, -0.35, -0.5, [V(6.75, DICKE, 0.4), V(6.95, DICKE, 2.4), V(6.7, DICKE, 4.8), V(5.3, DICKE, 6.2), V(2.6, DICKE, 6.4), V(0.8, DICKE, 7.2), AUS], [V(-6.9, DICKE, -0.6), V(-6.3, DICKE, 0.6)]);
  const N = 230, ziel = abtasten(kurve, N), L = kurve.getLength() / (N - 1);
  // so viele Windungen, dass die ganze Fadenlänge im Haufen steckt und das Ende glatt ausläuft
  const wirr = () => { const p: T.Vector3[] = []; let k: T.CatmullRomCurve3; do { const i = p.length, a = i * 2.4 + z(), r = 1 + z() * 3; p.push(V(Math.cos(a) * r, 2.4 + z() * 2.4, Math.sin(a) * r * 0.85)); k = new T.CatmullRomCurve3([...p, V(2.6, 1, 3.4), V(1.6, DICKE, 6), V(0.5, DICKE, 7.7), AUS], false, 'centripetal'); } while (k.getLength() < L * (N - 1) && p.length < 60); return abtasten(k, N); };
  let zug = 0, zugZiel = 0, ruhe = 0, still = 0;
  const seil = new Seil(wirr(), L); seil.ziel = ziel; for (let i = N - 4; i < N; i++) seil.fest.set(i, V().fromArray(ziel, i * 3)); seil.hindernisse = koerper.map((k) => k.hind); seil.runden = 8;
  const garn = new Garn(2 * N, c.faden).lose(true, false); g.add(garn.mesh);
  const schild = c.ding(D.anhaenger(b, 'zieh mal', 1.45)); schild.name = 'schild'; g.add(schild); const anhang = () => N - 27 + Math.round(4 * weich(zug));

  const wuerfel = () => koerper.forEach((k, i) => {
    const a = i * 2.39996, r = 0.4 + Math.sqrt(i / koerper.length) * 4.3; k.k.position.set(Math.cos(a) * r, 1.2 + i * 0.42, Math.sin(a) * r * 0.8); k.k.velocity.set(0, -4, 0);
    k.k.quaternion.setFromEuler((z() - 0.5) * 1.3, z() * 6.28, (z() - 0.5) * 1.3); k.k.angularVelocity.set((z() - 0.5) * 6, (z() - 0.5) * 4, (z() - 0.5) * 6); k.k.wakeUp();
  });
  wuerfel(); koerper.forEach((k) => welt.addBody(k.k));

  const richte = (k: Koerper, an: boolean) => {
    if (k.ordnung === an) return; k.ordnung = an; k.von.copy(k.m.position); k.vonQ.copy(k.m.quaternion);
    if (an) { k.o = 0; welt.removeBody(k.k); } else { k.k.position.set(k.m.position.x, k.m.position.y + 0.3, k.m.position.z); k.k.quaternion.set(k.m.quaternion.x, k.m.quaternion.y, k.m.quaternion.z, k.m.quaternion.w); k.k.velocity.set((z() - 0.5) * 7 - k.m.position.x * 1.1, 7 + z() * 6, (z() - 0.5) * 7 - k.m.position.z * 1.1); k.k.angularVelocity.set((z() - 0.5) * 12, (z() - 0.5) * 8, (z() - 0.5) * 12); welt.addBody(k.k); k.k.wakeUp(); }
  };
  hoere('ordnung', (v) => { zugZiel = v ? 1 : 0; if (!v) zug = 0; });

  const griffe: Griff[] = koerper.map((k) => {
    const p = V(), ab = V(); let hoehe = 1;
    return { trifft: (r) => kastenTreffer(r, k.m, k.m.geometry.boundingBox!), start(r) { hoehe = Math.max(1.5, k.m.position.y + 0.7); aufEbene(r, k.m.position.y, p); ab.set(k.m.position.x - p.x, 0, k.m.position.z - p.z); k.zieh = k.m.position.clone().setY(hoehe); k.k.wakeUp(); },
      zug(r) { aufEbene(r, hoehe, p); k.zieh!.set(klemm(p.x + ab.x, -7, 7), hoehe, klemm(p.z + ab.z, -7, 6.5)); }, ende() { k.zieh = undefined; const v = k.k.velocity, s = v.length(); if (s > 16) v.scale(16 / s, v); } };
  });
  const sg = (() => { let i = 0, h = 1; const p = V(), a = V(); let ziehend = false;
    const f: Griff & { an: () => boolean } = { sofort: true, an: () => ziehend, trifft: (r) => { const s = kastenTreffer(r, schild, schild.geometry.boundingBox!, 0.2); const n = seil.naechster(r, 0.38); if (s === null && n < 0) return null; i = s !== null ? anhang() : Math.min(N - 2, n); return s ?? r.origin.distanceTo(seil.punkt(i)) - 0.6; },
      start(r) { ziehend = true; ruhe = 0; h = Math.max(0.5, seil.punkt(i).y + 0.35); aufEbene(r, h, a); seil.fest.set(i, a.clone()); },
      zug(r) { aufEbene(r, h, p); seil.fest.set(i, p.clone()); if (!w.ordnung) { zugZiel = klemm(p.distanceTo(a) / 5.2); if (zugZiel > 0.97) setze('ordnung', true); } },
      ende() { ziehend = false; ruhe = 0; seil.fest.delete(i); if (!w.ordnung) { if (zugZiel > 0.4) setze('ordnung', true); else zugZiel = 0; } } };
    return f; })();
  griffe.push(sg);

  const setzeSchild = () => { const si = anhang(), p = seil.punkt(si), q = seil.punkt(si + 3), y = Math.max(0.03, p.y - 0.05); schild.position.set(p.x, y + 0.03, p.z); const d = Math.atan2(-(q.z - p.z), q.x - p.x); const soll = w.ordnung ? -0.55 : d * 0.25; schild.rotation.set(0, soll, w.ordnung ? 0 : klemm(-(p.y - 0.1) * 0.55, -0.7, 0)); schild.position.x -= 0.16 * Math.cos(soll); };
  const masse: [number, number] = [11.6, 11];
  return {
    gruppe: g, ziel: V(0, 0.2, 0.1), masse, neig: 0.98, griffe, aus: AUS, ausR: V(-0.4, 0, 1.4),
    flecken: koerper.map((k) => ({ o: k.m, b: k.m.geometry.boundingBox! })),
    schritt(dt) {
      let an = false;
      const vor = zug; zug = zugZiel > zug ? Math.min(zugZiel, zug + dt * (sg.an() ? 2.4 : 0.62)) : Math.max(zugZiel, zug - dt * 2); if (zug !== vor) an = true;
      const nah = weich(zug); masse[0] = misch(12, 14.6, nah); masse[1] = misch(10.8, 12.3, nah);
      for (const k of koerper) {
        richte(k, zug > k.schwelle);
        if (k.ordnung) {
          if (k.o < 1) { k.o = Math.min(1, k.o + dt / 0.95); an = true; }
          const t = weich(k.o), y = Math.sin(t * Math.PI) * (1.1 + k.reihe * 0.4);
          if (k.zieh) { k.m.position.lerp(k.zieh, 1 - Math.exp(-14 * dt)); k.von.copy(k.m.position); k.vonQ.copy(k.m.quaternion); k.o = 0; an = true; }
          else if (k.o < 1 || k.m.position.distanceToSquared(k.slot) > 1e-8) { k.m.position.lerpVectors(k.von, k.slot, t); k.m.position.y += k.von.distanceTo(k.slot) > 0.1 ? y : 0; k.m.quaternion.slerpQuaternions(k.vonQ, k.dreh, t); }
        } else if (k.zieh) { const q = k.k.position, v = k.k.velocity; v.set((k.zieh.x - q.x) * 13, (k.zieh.y - q.y) * 13, (k.zieh.z - q.z) * 13); const s = v.length(); if (s > 26) v.scale(26 / s, v); k.k.angularVelocity.scale(0.9, k.k.angularVelocity); an = true; }
      }
      if (zug < 1) {
        welt.step(1 / 60, dt, 3);
        // Haufen ohne nennenswerte Bewegung schlafen legen
        const wach = koerper.filter((k) => !k.ordnung && k.k.sleepState !== C.Body.SLEEPING); still = wach.some((k) => k.zieh || k.k.velocity.length() > 0.9 || k.k.angularVelocity.length() > 1.6) ? 0 : still + dt; if (still > 1.5) wach.forEach((k) => k.k.sleep());
        for (const k of koerper) if (!k.ordnung) {
          if (k.k.sleepState !== C.Body.SLEEPING) an = true; const q = k.k.position; if (q.y < -2 || Math.abs(q.x) > 9 || Math.abs(q.z) > 9) { q.set(z() * 2 - 1, 5, z() * 2 - 1); k.k.velocity.setZero(); }
          k.m.position.set(q.x, q.y, q.z); k.m.quaternion.set(k.k.quaternion.x, k.k.quaternion.y, k.k.quaternion.z, k.k.quaternion.w);
        }
      }
      for (const k of koerper) { k.m.updateMatrix(); k.hind.inv.copy(k.m.matrix).invert(); }
      const kraft = klemm((zug - 0.12) / 0.7); seil.zielKraft = naeher(seil.zielKraft, kraft * kraft, 6, dt);
      // Nach kurzer Ruhe schläft auch der Faden, sonst würde für unsichtbares Zittern gezeichnet
      ruhe = an || sg.an() ? 0 : ruhe + dt;
      if (ruhe < (seil.unruhe > 0.004 ? 5 : 1.5)) { seil.schritt(dt); garn.seil(seil.p, N); setzeSchild(); an = true; }
      return an;
    },
  };
}
