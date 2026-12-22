/** Kapitel 5: am Tisch. Gedrechselte Figuren, Nähe macht laut, Festhalten flüstert, der Gesprächsfaden wächst. */
import * as T from 'three';
import { blatt, drehRund, FARBE, form, fuege, GROSS, HAND, kasten, klemm, misch, naeher, schreib, teil, V, weich, type Farbe } from './kit';
import { DICKE, Garn, knoten } from './faden';
import { aufEbene, kastenTreffer, type Griff, type Kontext, type Station } from './buehne';
import { kurve } from './s23';
import { hoere, setze, w } from '../zustand';
const PI = Math.PI;
interface Figur { g: T.Group; kopf: T.Object3D; hoehe: number; a: number; za: number; nick: number; lehn: number }

export function station5(c: Kontext): Station {
  const g = new T.Group(), b = c.bogen, R = 2.75, TY = 1.5, RS = 3.75, AMAX = 2.75, AMIN = 0.68, LUFT = 0.58;
  const tisch = c.ding(fuege([
    teil(drehRund([[0, TY - 0.16], [R - 0.08, TY - 0.16], [R, TY - 0.08], [R - 0.05, TY], [R - 0.2, TY + 0.005], [0, TY + 0.005]], 60, 72), 'blatt', { r: 0.7 }),
    teil(drehRund([[0, 0], [1.25, 0], [1.3, 0.08], [1.0, 0.18], [0.34, 0.36], [0.24, 0.75], [0.34, 1.2], [0.9, TY - 0.17], [0, TY - 0.16]], 60, 40), 'holz', { r: 0.5 }),
  ])); g.add(tisch);
  // Kleinkram auf dem Tisch
  const becher = (x: number, z: number, f: Farbe) => teil(drehRund([[0, 0], [0.17, 0], [0.2, 0.03], [0.24, 0.42], [0.225, 0.44], [0.21, 0.4], [0.17, 0.06], [0, 0.06]], 40, 28), f, { r: 0.4 }).translate(x, TY, z);
  const notiz = b.feld(1.5, 1.05, (x) => { schreib(x, 'Regale Eiche', 0.13, 0.32, 0.24, GROSS, FARBE.tinte, 400); schreib(x, 'Liefertermin klären', 0.13, 0.6, 0.2); schreib(x, 'Leim reicht noch', 0.13, 0.85, 0.2); });
  g.add(c.ding(fuege([becher(-1.75, 1.05, 'himmel'), becher(2.05, -0.75, 'butter'), becher(-1.25, -1.75, 'rose'), blatt(1.5, 1.05, { feld: notiz, farbe: 'butter', d: 0.018, r: 0.02 }).rotateY(0.12).translate(0.35, TY + 0.02, -1.55), blatt(0.9, 1.2, { farbe: 'blatt2', d: 0.018, r: 0.02 }).rotateY(0.35).translate(-1.55, TY + 0.02, -0.55)])));
  const spule = c.ding(fuege([teil(drehRund([[0, 0], [0.3, 0], [0.31, 0.05], [0.17, 0.1], [0.15, 0.4], [0.17, 0.62], [0.31, 0.67], [0.3, 0.72], [0.06, 0.72], [0.06, 0.6], [0, 0.6]], 50, 32), 'holzD', { r: 0.5 })])); spule.position.y = TY; g.add(spule);
  const wk: T.Vector3[] = []; for (let i = 0; i <= 220; i++) { const u = i / 220, a = u * 12 * 2 * PI, l = Math.abs(((u * 3) % 2) - 1); wk.push(V(Math.cos(a) * (0.2 + u * 0.05), TY + 0.13 + l * 0.46, Math.sin(a) * (0.2 + u * 0.05))); }
  g.add(new Garn(520, c.faden, 0.045, 7).kurve(kurve(wk)).mesh);

  // Gesprächsfaden: liegt in Bögen auf dem Tisch und wächst, solange gesprochen wird
  const y = TY + 0.06, gk = kurve([V(0.24, TY + 0.3, 0), V(0.5, y, 0.18), V(0.95, y, 0.1), V(1.35, y, 0.45), V(0.9, y, 0.95), V(0.3, y, 0.75), V(-0.3, y, 0.95), V(-0.35, y, 1.5), V(0.3, y, 1.8), V(1.1, y, 1.6), V(1.75, y, 1.25), V(2.1, y, 0.7), V(2.25, y, 0.1)]);
  const GN = 260, gf = new Garn(GN, c.faden, 0.055, 8).kurve(gk); g.add(gf.mesh);
  let laenge = 0, zl = 0.3; const geknuepft: { m: T.Mesh; s: T.Mesh; t: number }[] = [];
  const etikett = Object.fromEntries((['Entscheidung', 'Aufgabe', 'Frage'] as const).map((n, i) => { const l = [1.5, 1.1, 0.85][i]; return [n, blatt(l, 0.4, { feld: b.feld(l, 0.4, (x) => schreib(x, n, 0.12, 0.28, 0.28, HAND, FARBE.tinte, 600, l - 0.2)), farbe: (['salbei', 'himmel', 'flieder'] as Farbe[])[i], d: 0.018, r: 0.04, nx: 3, nz: 2 })]; }));
  hoere('knoten', (l) => {
    ruhe = 0; if (l.length < geknuepft.length) { geknuepft.forEach((q) => g.remove(q.m, q.s)); geknuepft.length = 0; }
    for (let i = geknuepft.length; i < l.length; i++) {
      const p = gk.getPointAt(Math.min(0.97, zl)), m = knoten(c.faden, 0.13), s = c.ding(etikett[l[i]]);
      m.position.copy(p); s.position.set(p.x + (i % 2 ? -0.75 : 0.95), p.y + 0.1 + i * 0.012, p.z + (i % 2 ? 0.32 : -0.05)); s.rotation.set(0.45, (i % 2 ? 1 : -1) * 0.12, 0); g.add(m, s); geknuepft.push({ m, s, t: 0 }); zl = Math.min(1, zl + 0.17);
    }
  });

  // Figuren: gedrechselt und mit Papier angezogen. Bewusst ohne Gesicht.
  const kopf = (f: string, h: number, r = 0.4) => teil(new T.SphereGeometry(r, 32, 24), f, { r: 0.55 }).scale(1, 1.06, 1).translate(0, h, 0);
  const haube = (r: number, bis: number, f: string, kipp: number, h: number, vor = -0.02) => teil(new T.SphereGeometry(r, 32, 22, 0, 2 * PI, 0, bis), f).rotateX(kipp).translate(0, h, vor);
  const kragen = (h: number, r: number, f: Farbe, n = 9) => { const s = new T.Shape(); for (let i = 0; i <= n * 8; i++) { const a = (i / (n * 8)) * 2 * PI, q = r * (1 + 0.09 * Math.cos(a * n)); if (i) s.lineTo(Math.cos(a) * q, Math.sin(a) * q); else s.moveTo(q, 0); } return teil(form(s, 0.03, 0.012), f).rotateX(-PI / 2).translate(0, h, 0); };
  const leib = (p: [number, number][], f: Farbe) => teil(drehRund(p, 50, 40), f);
  const teile: [T.BufferGeometry[], T.BufferGeometry[]][] = [
    // Mira: schlank, Dutt, Schal
    [[leib([[0, 0], [0.72, 0], [0.76, 0.08], [0.62, 0.7], [0.42, 1.5], [0.26, 2.05], [0.18, 2.2], [0, 2.22]], 'flieder'), teil(new T.TorusGeometry(0.25, 0.105, 12, 36), 'butter').rotateX(PI / 2).scale(1, 1.1, 1).translate(0, 2.12, 0), teil(kasten(0.2, 0.62, 0.07, 0.03), 'butter').rotateZ(0.12).rotateX(-0.18).translate(0.16, 1.78, 0.36)],
      [kopf('#C99A6E', 2.62), haube(0.43, 1.45, '#3B2C25', -0.42, 2.66), teil(new T.SphereGeometry(0.2, 20, 16), '#3B2C25').translate(0, 3.12, -0.16), teil(new T.TorusGeometry(0.13, 0.03, 8, 20), 'butter').rotateX(PI / 2 - 0.35).translate(0, 2.98, -0.12)]],
    // Jonas: breit, Mütze, Bart
    [[leib([[0, 0], [0.86, 0], [0.94, 0.1], [0.98, 0.8], [0.82, 1.4], [0.5, 1.78], [0.24, 1.86], [0, 1.88]], 'salbei'), ...[0.55, 0.95, 1.35].map((h, i) => teil(drehRund([[0, 0], [0.07, 0], [0.06, 0.04], [0, 0.05]], 8, 14), 'blatt').rotateX(PI / 2 - 0.12).translate(0, h, [0.965, 0.955, 0.84][i]))],
      [kopf('#E3B992', 2.24, 0.43), haube(0.45, 1.25, FARBE.tiefblau, -0.2, 2.32, 0), teil(new T.TorusGeometry(0.42, 0.075, 10, 36), '#2F495F').rotateX(PI / 2 - 0.2).translate(0, 2.44, -0.01), teil(new T.SphereGeometry(0.1, 14, 12), '#2F495F').translate(0, 2.8, -0.08), teil(new T.SphereGeometry(0.33, 24, 16), '#8A5A34').scale(1, 0.82, 0.7).translate(0, 2.02, 0.2)]],
    // Aylin: Glocke, Bob, große Ohrringe
    [[leib([[0, 0], [0.98, 0], [1.02, 0.08], [0.8, 0.5], [0.52, 1.1], [0.4, 1.7], [0.22, 1.92], [0, 1.94]], 'himmel'), kragen(1.84, 0.44, 'blatt')],
      [kopf('#A9764C', 2.34), haube(0.47, 1.95, '#231D1C', -0.62, 2.38, -0.05), ...[-1, 1].map((s) => teil(new T.TorusGeometry(0.11, 0.024, 8, 24), 'messing', { m: 0.9, r: 0.3 }).rotateY(PI / 2 - 0.4 * s).translate(s * 0.44, 2.1, 0.1))]],
    // Tom: lang, Hut, Schnurrbart
    [[leib([[0, 0], [0.6, 0], [0.64, 0.08], [0.6, 1.2], [0.5, 2.0], [0.24, 2.36], [0, 2.38]], 'butter'), teil(kasten(0.17, 0.95, 0.05, 0.02), 'tiefblau').rotateX(-0.09).translate(0, 1.7, 0.6)],
      [kopf('#F0CDAA', 2.74, 0.38), teil(drehRund([[0, 0], [0.66, 0], [0.68, 0.04], [0.42, 0.07], [0.37, 0.4], [0.3, 0.46], [0, 0.42]], 40, 40), 'pappeD').rotateX(-0.12).translate(0, 2.95, -0.03), teil(new T.TorusGeometry(0.4, 0.035, 8, 36), 'tinte').rotateX(PI / 2 - 0.12).translate(0, 3.05, -0.03), ...[-1, 1].map((s) => teil(new T.CapsuleGeometry(0.05, 0.16, 6, 12), '#6b4a30').rotateZ(PI / 2 + s * 0.35).translate(s * 0.11, 2.62, 0.36))]],
    // Du, mit Schildchen am Rücken
    [[leib([[0, 0], [0.78, 0], [0.82, 0.08], [0.7, 0.8], [0.5, 1.45], [0.24, 1.8], [0, 1.82]], 'tinte'), kragen(1.72, 0.4, 'blatt', 7), blatt(0.62, 0.36, { feld: b.feld(0.62, 0.36, (x) => schreib(x, 'du', 0.17, 0.27, 0.32, HAND, FARBE.tinte, 600)), d: 0.02, r: 0.03, nx: 3, nz: 2 }).rotateX(PI / 2 - 0.25).translate(0, 0, 0).rotateY(PI).translate(0, 1.0, -0.72)],
      [kopf('#D9A77C', 2.2), haube(0.43, 1.5, '#5A4334', -0.35, 2.23)]],
  ];
  const seite = [-1, -1, 1, 1], winkel = (n: number) => misch(AMAX, AMIN, n);
  const fig: Figur[] = teile.map(([l, k], i) => {
    const q = new T.Group(), o = new T.Group(), ko = c.ding(fuege(k)), hy = ko.geometry.boundingBox!.min.y; ko.position.y = -hy; o.position.y = hy; o.add(ko); q.add(c.ding(fuege(l)), o); q.name = `figur${i}`; g.add(q);
    const a = i < 4 ? seite[i] * winkel(w.naehe[i]) : 0; return { g: q, kopf: o, hoehe: hy, a, za: a, nick: 0, lehn: 0 };
  });

  // Schallbögen aus Papier: drei, wenn jemand laut zu hören ist, einer beim Flüstern
  const boegen = [0, 1, 2].map((i) => { const m = c.ding(fuege([teil(new T.TorusGeometry(0.72 + i * 0.27, 0.03, 6, 30, 1).rotateZ(-0.5), 'tinte2').scale(1, 1, 1.6)])); m.visible = false; g.add(m); return m; });
  const klang = [0, 0, 0]; let beben = 0, ruhe = 0, halte = -1, seit = 0, bewegt = false, selbst = false; const von = V(), h = V();
  /** Abstand zwischen den Plätzen wahren; fest = wer gerade gezogen wird */
  const loese = (fest: number) => { for (let n = 0; n < 6; n++) for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { if (i === j || i === fest) continue; const d = fig[i].za - fig[j].za; if (Math.abs(d) < LUFT) fig[i].za = klemm(fig[j].za + (d < 0 ? -LUFT : LUFT), -AMAX, AMAX); } };
  hoere('naehe', (n) => { ruhe = 0; if (selbst) return; n.forEach((v, i) => { if (Math.abs(winkel(v) - Math.abs(fig[i].za)) > 0.02) { fig[i].za = (Math.sign(fig[i].za) || 1) * winkel(v); loese(i); } }); });
  hoere('fluestern', () => (ruhe = 0)); hoere('spricht', () => (ruhe = 0));
  const sitz = new T.Box3(V(-0.8, 0, -0.8), V(0.8, 3, 0.8));
  const griffe: Griff[] = fig.slice(0, 4).map((f, i) => ({
    trifft: (r) => kastenTreffer(r, f.g, sitz, 0),
    start(r) { halte = i; seit = 0; bewegt = false; aufEbene(r, 0.8, von); setze('wahl', i); },
    zug(r) { aufEbene(r, 0.8, h); if (w.fluestern || (!bewegt && h.distanceTo(von) < 0.35)) return; bewegt = true; const a = Math.atan2(h.x, h.z); f.za = Math.sign(a || 1) * klemm(Math.abs(a), AMIN, AMAX); loese(i); selbst = true; setze('naehe', fig.slice(0, 4).map((q) => +klemm((AMAX - Math.abs(q.za)) / (AMAX - AMIN)).toFixed(2))); selbst = false; ruhe = 0; },
    ende() { halte = -1; setze('fluestern', false); ruhe = 0; },
  }));
  const EIN = V(-5.8, DICKE, -9.5), AUS = V(-4.8, DICKE, 8);
  g.add(new Garn(260, c.faden).kurve(kurve([EIN, V(-6, DICKE, -6.5), V(-5.7, DICKE, -3), V(-6.1, DICKE, 0.6), V(-5.3, DICKE, 3.2), V(-5.7, DICKE, 5.6), AUS])).mesh);

  return {
    gruppe: g, ziel: V(0, 1.25, 0.1), masse: [11, 8.6], neig: 0.66, griffe, ein: EIN, aus: AUS, einR: V(-0.2, 0, 3), ausR: V(0.9, 0, 2.4),
    flecken: [{ o: tisch, b: new T.Box3(V(-1.1, 0, -1.1), V(1.1, 0.3, 1.1)) }, ...fig.map((f) => ({ o: f.g as T.Object3D, b: new T.Box3(V(-0.66, 0, -0.66), V(0.66, 0.8, 0.66)) })), { o: spule, b: spule.geometry.boundingBox!, y: TY }],
    schritt(dt) {
      let an = false; beben += dt;
      if (halte >= 0 && !bewegt && !w.fluestern) { an = true; if ((seit += dt) > 0.38) setze('fluestern', true); }
      const s = w.spricht;
      fig.forEach((f, i) => {
        const va = f.a, vl = f.lehn, redet = w.ton && s === i;
        f.a = naeher(f.a, f.za, 12, dt); f.nick = naeher(f.nick, redet ? 1 : 0, 8, dt);
        // beim Flüstern lehnt ihr euch zueinander
        const ziel = !w.fluestern ? 0 : i === 4 ? -Math.sign(fig[w.wahl].a) * 0.17 : i === w.wahl ? 0.2 : 0; f.lehn = naeher(f.lehn, ziel, 7, dt);
        f.g.position.set(Math.sin(f.a) * RS, 0, Math.cos(f.a) * RS); f.g.rotation.set(i === 4 ? 0 : f.lehn, f.a + PI, i === 4 ? -f.lehn : 0, 'YXZ');
        f.kopf.rotation.x = Math.sin(beben * 9 + i) * 0.09 * f.nick; f.kopf.position.y = f.hoehe + Math.abs(Math.sin(beben * 7 + i)) * 0.05 * f.nick;
        if (Math.abs(va - f.a) + Math.abs(vl - f.lehn) > 1e-4 || f.nick > 0.004) an = true;
      });
      const laut = s >= 0 && w.ton ? (w.fluestern ? (s === w.wahl ? 0.25 : 0) : 0.25 + 0.75 * w.naehe[s]) : 0;
      boegen.forEach((m, i) => {
        const v = klang[i]; klang[i] = naeher(v, laut > i * 0.3 ? 1 : 0, 12, dt); if (Math.abs(v - klang[i]) > 1e-3) an = true; m.visible = klang[i] > 0.03; if (s < 0) return;
        const f = fig[s], du = fig[4].g.position, o = f.g.position; m.position.set(o.x, f.hoehe + 0.42, o.z); m.rotation.set(-0.5, Math.atan2(-(du.z - o.z), du.x - o.x), 0, 'YXZ'); m.scale.setScalar(klang[i] * (1 + 0.04 * Math.sin(beben * 12 - i)));
      });
      if (w.ton && s >= 0) zl = Math.min(1, zl + dt * 0.012);
      const vl = laenge; laenge = naeher(laenge, zl, 3, dt); if (Math.abs(vl - laenge) > 1e-5) { an = true; gf.mesh.geometry.setDrawRange(0, Math.floor((GN - 1) * laenge) * 8 * 6); }
      for (const q of geknuepft) if (q.t < 1) { q.t = Math.min(1, q.t + dt / 0.45); an = true; const e = weich(q.t); q.m.scale.setScalar(misch(1.9, 1, e)); q.m.rotation.y = (1 - e) * 2; q.s.scale.setScalar(Math.max(0.01, e)); }
      return an || (ruhe += dt) < 0.4;
    },
  };
}
