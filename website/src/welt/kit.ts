import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export const FARBE = {
  grund: '#E6EAEC', blatt: '#FBFBFA', blatt2: '#ECEEEE', tinte: '#1B2229', tinte2: '#55606B', linie: '#C3CBD1',
  butter: '#F3DF9C', salbei: '#B4CDAD', himmel: '#A9C7DF', rose: '#EDC0B4', flieder: '#C6B9DE',
  pappe: '#CDB595', pappeD: '#B0966F', holz: '#D9BC92', holzD: '#C09E70', metall: '#C9CED2', messing: '#C8A964', faden: '#D43A26', tiefblau: '#39566E',
};
export type Farbe = keyof typeof FARBE;
export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export const klemm = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const misch = (a: number, b: number, t: number) => a + (b - a) * t;
export const weich = (t: number) => { t = klemm(t); return t * t * (3 - 2 * t); };
/** Bildraten-unabhängiges Annähern */
export const naeher = (a: number, b: number, k: number, dt: number) => misch(a, b, 1 - Math.exp(-k * dt));
export function zufall(saat: number) { let s = saat >>> 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Detailstufe: 1 am Rechner, kleiner auf Handys und schwachen Geräten. Vor dem Bauen setzen. */
export const STUFE = { k: 1 };
export const fein = () => STUFE.k > 0.8;
const seg = (n: number, min = 3) => Math.max(min, Math.round(n * STUFE.k));

/* ---------- Druckbogen: eine Textur für alles Gedruckte ---------- */
export interface Feld { u0: number; v0: number; u1: number; v1: number }
type Malen = (c: CanvasRenderingContext2D, b: number, h: number) => void;
export class Bogen {
  canvas = document.createElement('canvas');
  c: CanvasRenderingContext2D;
  tex: T.CanvasTexture;
  private x = 8; private y = 8; private zeile = 0;
  constructor(public b = 2048, public h = 3400) {
    this.canvas.width = b; this.canvas.height = h;
    this.c = this.canvas.getContext('2d')!;
    this.tex = new T.CanvasTexture(this.canvas);
    this.tex.colorSpace = T.SRGBColorSpace; this.tex.anisotropy = 8;
  }
  /** b, h in Einheiten der Welt; dichte = Bildpunkte je Einheit */
  feld(b: number, h: number, malen: Malen, dichte = 150): Feld {
    const pb = Math.ceil(b * dichte), ph = Math.ceil(h * dichte);
    if (this.x + pb + 8 > this.b) { this.x = 8; this.y += this.zeile + 12; this.zeile = 0; }
    if (this.y + ph > this.h) console.warn('Druckbogen voll');
    const { c } = this;
    c.save(); c.beginPath(); c.rect(this.x, this.y, pb, ph); c.clip(); c.translate(this.x, this.y); c.scale(dichte, dichte);
    c.fillStyle = c.strokeStyle = FARBE.tinte; c.lineCap = 'round'; c.textBaseline = 'alphabetic';
    malen(c, b, h); c.restore();
    const f = { u0: this.x / this.b, v0: 1 - this.y / this.h, u1: (this.x + pb) / this.b, v1: 1 - (this.y + ph) / this.h };
    this.x += pb + 12; this.zeile = Math.max(this.zeile, ph); this.tex.needsUpdate = true;
    return f;
  }
}
export const GROSS = '"Young Serif"', HAND = 'Caveat', TEXT = '"Geist Variable"';
export function schreib(c: CanvasRenderingContext2D, s: string, x: number, y: number, g: number, schrift = HAND, farbe = FARBE.tinte, gewicht = 500, max?: number) {
  c.fillStyle = farbe; c.font = `${gewicht} ${g * 100}px ${schrift}, sans-serif`;
  c.save(); c.translate(x, y); c.scale(0.01, 0.01); c.fillText(s, 0, 0, max ? max * 100 : undefined); c.restore();
}
/** Umbruch auf Breite, gibt nächste y zurück */
export function absatz(c: CanvasRenderingContext2D, s: string, x: number, y: number, g: number, breite: number, zeile = 1.1, schrift = HAND, farbe = FARBE.tinte) {
  c.font = `500 ${g * 100}px ${schrift}, sans-serif`;
  let z = '';
  const aus = (t: string) => { schreib(c, t, x, y, g, schrift, farbe); y += g * zeile; };
  for (const wort of s.split(/\s+/)) {
    let w2 = wort; c.font = `500 ${g * 100}px ${schrift}, sans-serif`;
    if (z && c.measureText(`${z} ${w2}`).width > breite * 100) { aus(z); z = ''; }
    while (c.measureText(w2).width > breite * 100 && w2.length > 4) { let n = w2.length - 1; while (n > 3 && c.measureText(w2.slice(0, n)).width > breite * 100) n--; aus(w2.slice(0, n)); w2 = w2.slice(n); }
    z = z ? `${z} ${w2}` : w2;
  }
  if (z) aus(z);
  return y;
}
export const zeilen = (c: CanvasRenderingContext2D, x: number, y: number, b: number, n: number, ab = 0.16, dicke = 0.022, farbe = '#B9C2C8') => {
  c.strokeStyle = farbe; c.lineWidth = dicke;
  for (let i = 0; i < n; i++) { c.beginPath(); c.moveTo(x, y + i * ab); c.lineTo(x + b * (i === n - 1 ? 0.6 : 0.92 + 0.08 * Math.sin(i * 7)), y + i * ab); c.stroke(); }
};

/* ---------- Teile zusammensetzen: ein Ding = eine Geometrie = ein Zeichenaufruf ---------- */
/** welle: Schnittkanten zeigen Wellpappe (für `form`-Teile, Tiefe entlang z) */
export interface Teil { m?: number; r?: number; feld?: Feld; druck?: 'oben' | 'vorn'; welle?: boolean }
export function teil(g: T.BufferGeometry, farbe: Farbe | string, o: Teil = {}): T.BufferGeometry {
  const n = g.attributes.position.count;
  const c = new T.Color((FARBE as Record<string, string>)[farbe] ?? farbe);
  const col = new Float32Array(n * 3), mat = new Float32Array(n * 3), loc = new Float32Array(n * 3), a = new Float32Array(n * 2).fill(-1);
  // Werkstoff: 0 Papier, 1 Holz, 2 Schnittkante aus Wellpappe. loc.x läuft mit der Faser.
  g.computeBoundingBox(); const bb = g.boundingBox!, po = g.attributes.position, no = g.attributes.normal, gr = bb.getSize(V()).toArray(), ach = gr.indexOf(Math.max(...gr)), holz = farbe === 'holz' || farbe === 'holzD';
  for (let i = 0; i < n; i++) { c.toArray(col, i * 3); mat[i * 3] = o.m ?? 0; mat[i * 3 + 1] = o.r ?? 0.86; mat[i * 3 + 2] = holz ? 1 : 0; for (let k = 0; k < 3; k++) loc[i * 3 + k] = po.getComponent(i, (ach + k) % 3);
    if (o.welle && Math.abs(no.getZ(i)) < 0.5) { mat[i * 3 + 2] = 2; loc[i * 3] = po.getX(i) + po.getY(i); loc[i * 3 + 1] = (po.getZ(i) - bb.min.z) / gr[2]; }
  }
  const vorhanden = g.attributes.auv as T.BufferAttribute | undefined;
  if (vorhanden) a.set(vorhanden.array as Float32Array);
  else if (o.feld) {
    g.computeBoundingBox(); const b = g.boundingBox!, p = g.attributes.position, nn = g.attributes.normal, f = o.feld, vorn = o.druck === 'vorn';
    for (let i = 0; i < n; i++) {
      if ((vorn ? nn.getZ(i) : nn.getY(i)) < 0.5) continue;
      const u = (p.getX(i) - b.min.x) / (b.max.x - b.min.x);
      const v = vorn ? 1 - (p.getY(i) - b.min.y) / (b.max.y - b.min.y) : (p.getZ(i) - b.min.z) / (b.max.z - b.min.z);
      a[i * 2] = misch(f.u0, f.u1, u); a[i * 2 + 1] = misch(f.v0, f.v1, v);
    }
  }
  const aus = new T.BufferGeometry();
  aus.setAttribute('position', g.attributes.position); aus.setAttribute('normal', g.attributes.normal);
  aus.setAttribute('color', new T.BufferAttribute(col, 3)); aus.setAttribute('mat', new T.BufferAttribute(mat, 3)); aus.setAttribute('loc', new T.BufferAttribute(loc, 3)); aus.setAttribute('auv', new T.BufferAttribute(a, 2));
  aus.setIndex(g.index ?? new T.BufferAttribute(new Uint32Array(n).map((_, i) => i), 1));
  return aus;
}
export function fuege(teile: T.BufferGeometry[]) {
  const g = mergeGeometries(teile)!; g.computeBoundingBox(); return g;
}
export const kasten = (b: number, h: number, t: number, r = 0.05, s = 3) => new RoundedBoxGeometry(b, h, t, s <= 1 ? 1 : seg(s, 2), Math.min(r, b / 2.01, h / 2.01, t / 2.01));
/** Umlaufsinn so drehen, dass die Außenseite außen ist */
const sinn = (p: T.Vector2[]) => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i].x * q.y - q.x * p[i].y; } return a < 0 ? p.reverse() : p; };
export const dreh = (p: [number, number][], s = 40) => new T.LatheGeometry(sinn(p.map(([x, y]) => new T.Vector2(x, y))), seg(s, 10));
/** Drehkörper mit gerundeten Übergängen */
export const drehRund = (p: [number, number][], n = 40, s = 40) => new T.LatheGeometry(sinn(new T.CatmullRomCurve3(p.map(([x, y]) => V(x, y)), false, 'centripetal').getPoints(seg(n, 6)).map((q) => new T.Vector2(Math.max(0, q.x), q.y))), seg(s, 10));
export const rohr = (p: T.Vector3[], r: number, n = 60, s = 8, zu = false) => new T.TubeGeometry(new T.CatmullRomCurve3(p, zu, 'centripetal'), seg(n, 8), r, seg(s, 5), zu);
export const ring = (r: number, d: number, s = 10, u = 32, bogen = Math.PI * 2) => new T.TorusGeometry(r, d, seg(s, 6), seg(u, 12), bogen);
export const kugel = (r: number, u = 28, h = 20) => new T.SphereGeometry(r, seg(u, 12), seg(h, 8));
export function form(f: T.Shape, tiefe: number, fase = 0.02, seg = 10) {
  return new T.ExtrudeGeometry(f, { depth: tiefe, bevelEnabled: true, bevelSize: fase, bevelThickness: fase, bevelSegments: STUFE.k > 0.8 ? 3 : 2, curveSegments: Math.max(4, Math.round(seg * STUFE.k)) });
}
export function rundRechteck(b: number, h: number, r: number, x = -b / 2, y = -h / 2, f: T.Path = new T.Shape()) {
  f.moveTo(x + r, y); f.lineTo(x + b - r, y); f.absarc(x + b - r, y + r, r, -Math.PI / 2, 0, false); f.lineTo(x + b, y + h - r); f.absarc(x + b - r, y + h - r, r, 0, Math.PI / 2, false);
  f.lineTo(x + r, y + h); f.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false); f.lineTo(x, y + r); f.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return f as T.Shape;
}
export interface BlattOpt { d?: number; r?: number; nx?: number; nz?: number; biege?: (x: number, z: number) => T.Vector3; farbe?: Farbe | string; unten?: Farbe | string; feld?: Feld; rau?: number }
/** Ein Blatt mit Dicke, runden Ecken und beliebiger Biegung. Liegt flach, Oberkante bei -z, Druck auf +y. */
export function blatt(b: number, h: number, o: BlattOpt = {}) {
  const { d = 0.018, r = 0.05 } = o, nx = (o.nx ?? 12) > 6 ? seg(o.nx ?? 12, 6) : o.nx!, nz = (o.nz ?? 12) > 6 ? seg(o.nz ?? 12, 6) : o.nz!;
  const S = o.biege ?? ((x, z) => V(x, 0, z));
  const zs: number[] = [];
  const ecke = 4;
  for (let i = 0; i < ecke; i++) zs.push(-h / 2 + r * (1 - Math.cos((i / ecke) * Math.PI / 2)));
  for (let i = 0; i <= nz; i++) zs.push(misch(-h / 2 + r, h / 2 - r, i / nz));
  for (let i = ecke - 1; i >= 0; i--) zs.push(h / 2 - r * (1 - Math.cos((i / ecke) * Math.PI / 2)));
  const nr = zs.length, w = nx + 1, halb = zs.map((z) => { const q = Math.abs(z) - (h / 2 - r); return q > 0 ? b / 2 - r + Math.sqrt(Math.max(0, r * r - q * q)) : b / 2; });
  const pos: number[] = [], nor: number[] = [], auv: number[] = [], idx: number[] = [];
  const e = 0.004, f = o.feld;
  const punkt = (x: number, z: number, seite: number) => {
    const p = S(x, z), n = S(x, z + e).sub(S(x, z - e)).cross(S(x + e, z).sub(S(x - e, z))).normalize();
    p.addScaledVector(n, (seite * d) / 2); return [p, n.multiplyScalar(seite)] as const;
  };
  for (const seite of [1, -1]) {
    const start = pos.length / 3;
    for (let j = 0; j < nr; j++) for (let i = 0; i < w; i++) {
      const x = misch(-halb[j], halb[j], i / nx), [p, n] = punkt(x, zs[j], seite);
      pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z);
      if (seite > 0 && f) auv.push(misch(f.u0, f.u1, x / b + 0.5), misch(f.v0, f.v1, zs[j] / h + 0.5)); else auv.push(-1, -1);
    }
    for (let j = 0; j < nr - 1; j++) for (let i = 0; i < nx; i++) {
      const a = start + j * w + i, c = a + w;
      if (seite > 0) idx.push(a, c, a + 1, a + 1, c, c + 1); else idx.push(a, a + 1, c, a + 1, c + 1, c);
    }
  }
  // Kante
  const rand: [number, number][] = [];
  for (let i = 0; i <= nx; i++) rand.push([misch(-halb[0], halb[0], i / nx), zs[0]]);
  for (let j = 1; j < nr; j++) rand.push([halb[j], zs[j]]);
  for (let i = nx - 1; i >= 0; i--) rand.push([misch(-halb[nr - 1], halb[nr - 1], i / nx), zs[nr - 1]]);
  for (let j = nr - 2; j >= 0; j--) rand.push([-halb[j], zs[j]]);
  const start = pos.length / 3, m = rand.length;
  for (let k = 0; k < m; k++) {
    const [x, z] = rand[k], vor = rand[(k + m - 1) % m], nach = rand[(k + 1) % m];
    const tx = nach[0] - vor[0], tz = nach[1] - vor[1], l = Math.hypot(tx, tz) || 1;
    const aussen = S(x + (tz / l) * e, z - (tx / l) * e).sub(S(x, z)).normalize();
    for (const s of [1, -1]) { const [p] = punkt(x, z, s); pos.push(p.x, p.y, p.z); nor.push(aussen.x, aussen.y, aussen.z); auv.push(-1, -1); }
    const a = start + k * 2, c = start + ((k + 1) % m) * 2;
    idx.push(a, c, a + 1, c, c + 1, a + 1);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('auv', new T.Float32BufferAttribute(auv, 2)); g.setIndex(idx);
  const t = teil(g, o.farbe ?? 'blatt', { r: o.rau ?? 0.9 });
  { // Schnittkante: der helle Kern des Papiers schaut heraus
    const a = t.attributes.color as T.BufferAttribute; for (let i = nr * w * 2; i < a.count; i++) a.setXYZ(i, misch(a.getX(i), 1, 0.45), misch(a.getY(i), 1, 0.45), misch(a.getZ(i), 1, 0.45));
  }
  if (o.unten) { const c = new T.Color((FARBE as Record<string, string>)[o.unten] ?? o.unten), a = t.attributes.color as T.BufferAttribute; for (let i = nr * w; i < nr * w * 2; i++) a.setXYZ(i, c.r, c.g, c.b); }
  return t;
}
/** Haftzettel-Biegung: Unterkante hebt sich */
export const roll = (h: number, staerke: number, schraeg = 0.25) => (x: number, z: number) => { const t = klemm((z + h * 0.1 + x * schraeg) / (h * 0.6)); return V(x, staerke * t * t, z - staerke * 0.35 * t * t); };

/** Naht: kurze Stiche entlang einer Linie */
export function naht(p: T.Vector3[], farbe: Farbe | string = 'blatt', weit = 0.13, r = 0.011, zu = false) {
  const k = new T.CatmullRomCurve3(p, zu, 'centripetal', 0.5), l = k.getLength(), n = Math.max(2, Math.floor(l / weit)), auf = V(0, 1, 0), t: T.BufferGeometry[] = [];
  for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, m = k.getPointAt(u), q = new T.Quaternion().setFromUnitVectors(auf, k.getTangentAt(u)); t.push(teil(new T.CapsuleGeometry(r, weit * 0.55, 1, 5), farbe, { r: 0.8 }).applyQuaternion(q).translate(m.x, m.y, m.z)); }
  return t;
}
/** Kontur eines Rechtecks in der Ebene y, für Nähte und Kanten */
export const kontur = (b: number, h: number, y: number) => { const p: T.Vector3[] = []; for (const [x0, z0, x1, z1] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) for (let i = 0; i < 4; i++) p.push(V((misch(x0, x1, i / 4) * b) / 2, y, (misch(z0, z1, i / 4) * h) / 2)); return p; };
/** Haare und Mützen aus aufgewickelter Wolle: ein Faden läuft als Spirale vom Scheitel bis zum Winkel `bis` */
export function wolle(r: number, bis: number, farbe: string, d = 0.036) {
  const um = Math.max(3, Math.round((bis * r) / (d * 1.75))), n = um * 13, p: T.Vector3[] = [];
  for (let i = 0; i <= n; i++) { const u = i / n, phi = bis * (0.02 + 0.98 * u), a = u * um * 2 * Math.PI, q = r + 0.006 * Math.sin(a * 2.7); p.push(V(Math.sin(phi) * Math.cos(a) * q, Math.cos(phi) * q, Math.sin(phi) * Math.sin(a) * q)); }
  const innen = '#' + new T.Color(farbe).multiplyScalar(0.55).getHexString();
  return [teil(new T.SphereGeometry(r, seg(24, 14), seg(14, 8), 0, Math.PI * 2, 0, bis), innen), teil(rohr(p, d, um * 26, 7), farbe, { r: 0.95 })];
}
/** Kopf einer Schraube oder Niete, Achse +y */
export const niete = (r = 0.05, farbe: Farbe = 'messing') => teil(drehRund([[0, 0.5 * r], [0.6 * r, 0.45 * r], [r, 0.1 * r], [r, 0]], 7, 14), farbe, { m: 0.9, r: 0.35 });

/* ---------- Werkstoffe ---------- */
function kornBild() {
  const s = 256, cv = document.createElement('canvas'); cv.width = cv.height = s; const c = cv.getContext('2d')!, z = zufall(7);
  c.fillStyle = '#808080'; c.fillRect(0, 0, s, s);
  const strich = (hell: number, l: number, a: number) => {
    const x = z() * s, y = z() * s, w = z() * 6.28, k = (z() - 0.5) * l;
    c.strokeStyle = `rgba(${hell},${hell},${hell},${a})`; c.lineWidth = 0.5 + z();
    for (const ox of [-s, 0, s]) for (const oy of [-s, 0, s]) {
      if (x + ox < -40 || x + ox > s + 40 || y + oy < -40 || y + oy > s + 40) continue;
      c.beginPath(); c.moveTo(x + ox, y + oy); c.quadraticCurveTo(x + ox + Math.cos(w) * l * 0.5 + k, y + oy + Math.sin(w) * l * 0.5 - k, x + ox + Math.cos(w) * l, y + oy + Math.sin(w) * l); c.stroke();
    }
  };
  for (let i = 0; i < 2600; i++) strich(z() > 0.5 ? 255 : 0, 6 + z() * 22, 0.05 + z() * 0.1);
  const d = c.getImageData(0, 0, s, s); for (let i = 0; i < d.data.length; i += 4) { const v = (z() - 0.5) * 34; d.data[i] += v; d.data[i + 1] += v; d.data[i + 2] += v; } c.putImageData(d, 0, 0);
  const t = new T.CanvasTexture(cv); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t;
}
let korn: T.Texture | undefined;
export const kornTextur = () => (korn ??= kornBild());

export function papierStoff(atlas: T.Texture, extra: T.MeshStandardMaterialParameters = {}) {
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, ...extra });
  const uAtlas = { value: atlas }; m.userData.atlas = uAtlas;
  m.onBeforeCompile = (s) => {
    s.uniforms.uAtlas = uAtlas; s.uniforms.uKorn = { value: kornTextur() };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 mat; attribute vec3 loc; attribute vec2 auv; varying vec3 vMat; varying vec3 vLoc; varying vec2 vAuv; varying vec3 vObj; varying vec3 vObjN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMat = mat; vLoc = loc; vAuv = auv; vObj = position; vObjN = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uAtlas; uniform sampler2D uKorn; varying vec3 vMat; varying vec3 vLoc; varying vec2 vAuv; varying vec3 vObj; varying vec3 vObjN;
        float gKorn; float gHoch;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 kb = pow(abs(normalize(vObjN)), vec3(4.)); kb /= kb.x + kb.y + kb.z;
        gKorn = texture2D(uKorn, vObj.zy * .55).r * kb.x + texture2D(uKorn, vObj.xz * .55).r * kb.y + texture2D(uKorn, vObj.xy * .55).r * kb.z;
        vec4 dr = texture2D(uAtlas, max(vAuv, vec2(0.)));
        diffuseColor.rgb = mix(diffuseColor.rgb, dr.rgb, dr.a * step(0., vAuv.x));
        float holz = step(.5, vMat.z) * step(vMat.z, 1.5), welle = step(1.5, vMat.z);
        float papier = smoothstep(.55, .85, vMat.y) * (1. - holz);
        // Aus der Ferne verschwindet die Körnung, sonst sieht Papier nach Putz aus
        float nah = 1. - .75 * smoothstep(.0035, .016, length(fwidth(vObj)));
        // Papier: Fasern, dazu ganz schwach fleckig vom Gebrauch
        float alt = texture2D(uKorn, vObj.xz * .06 + vObj.y * .05).r - .5;
        diffuseColor.rgb *= 1. + ((gKorn - .5) * .17 * nah + alt * .13) * papier;
        // Holz: Jahresringe längs aufgeschnitten, darin feine Poren
        float wob = texture2D(uKorn, vec2(vLoc.x * .05, (vLoc.y + vLoc.z) * .09)).r - .5;
        float jahr = sin((length(vLoc.yz - vec2(.9, 1.3)) + wob * .5 + vLoc.x * .03) * 58.);
        float pore = texture2D(uKorn, vec2(vLoc.x * .1, vLoc.y * 1.3 + vLoc.z * .9)).r - .5;
        diffuseColor.rgb *= 1. + holz * (jahr * .07 + pore * .5 - .02); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.93, .82, .7), holz * smoothstep(.3, 1., jahr) * .5);
        // Wellpappe an der Schnittkante: zwei Deckbahnen, dazwischen die Welle
        float zz = .5 - .36 * cos(vLoc.x * 34.), bahn = 1. - smoothstep(.07, .13, min(abs(vLoc.y - zz), min(vLoc.y, 1. - vLoc.y)));
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.3, .21, .13), vec3(.62, .47, .31), bahn), welle);
        // Druck ist leicht ins Papier geprägt
        gHoch = gKorn * papier * nah + pore * holz * .7 - dr.a * step(0., vAuv.x) * .8;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vMat.y;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMat.x;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
          float hx = dFdx(gHoch), hy = dFdy(gHoch);
          vec3 gr = sign(det) * (hx * r1 + hy * r2) * .02; normal = normalize(abs(det) * normal - gr); }`);
  };
  m.customProgramCacheKey = () => 'papier';
  return m;
}
/** Gesponnener Faden: drei Stränge, im Fragment gedreht. uv.y läuft in Welteinheiten. */
export function fadenStoff(farbe = FARBE.faden, straenge = 3, drall = 2.4) {
  const m = new T.MeshStandardMaterial({ color: farbe, roughness: 0.95, metalness: 0 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uKorn = { value: kornTextur() };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 tan3; attribute vec2 fuv; varying vec2 vF; varying vec3 vTan;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvF = fuv; vTan = normalMatrix * tan3;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uKorn; varying vec2 vF; varying vec3 vTan; float gF;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        gF = fract(vF.x * ${straenge.toFixed(1)} + vF.y * ${drall.toFixed(2)}) - .5;
        float faser = texture2D(uKorn, vec2(gF * .5 + vF.y * .1, vF.y * .16 - vF.x * .3)).r;
        float fein = sin((gF * 5. + vF.y * 3.1) * 6.283);
        float rinne = cos(gF * 3.1416);
        diffuseColor.rgb *= mix(.42, 1.12, pow(rinne, .55)) * (.86 + faser * .3) * (1. + fein * .05);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 ta = normalize(vTan), um = normalize(cross(ta, normal)); vec3 quer = normalize(um * .86 + ta * .5);
          normal = normalize(normal + quer * gF * 1.7 + quer * fein * .12); }`)
      .replace('#include <opaque_fragment>', `float samt = pow(1. - saturate(dot(normalize(vViewPosition), normal)), 3.); outgoingLight += diffuseColor.rgb * samt * .25;
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `faden${straenge}-${drall}`;
  return m;
}
export function umgebung(r: T.WebGLRenderer) {
  const s = new T.Scene(), b = (x: number, y: number, z: number, bx: number, by: number, i: number, ton = '#fff') => {
    const m = new T.Mesh(new T.PlaneGeometry(bx, by), new T.MeshBasicMaterial({ color: new T.Color(ton).multiplyScalar(i), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  s.background = new T.Color('#8d989f');
  b(0, -8, 0, 40, 40, 0.75, '#dfe4e7'); b(-9, 9, 3, 11, 8, 3.2, '#fffaf2'); b(10, 5, 5, 5, 11, 1.4, '#eaf3fb'); b(0, 6, -12, 16, 3, 1.5); b(2, 12, 0, 6, 6, 1.6);
  const p = new T.PMREMGenerator(r), t = p.fromScene(s, 0.05).texture; p.dispose(); return t;
}

/* ---------- Kontaktschatten: weiche Flecken unter allem, ein Zeichenaufruf ---------- */
export interface Fleck { o: T.Object3D; b: T.Box3; y?: number; k?: number }
export class Flecken {
  mesh: T.InstancedMesh; private staerke: T.InstancedBufferAttribute; private masse: T.InstancedBufferAttribute;
  constructor(private max = 72) {
    const g = new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.staerke = new T.InstancedBufferAttribute(new Float32Array(max), 1); this.masse = new T.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    g.setAttribute('st', this.staerke); g.setAttribute('ma', this.masse);
    const m = new T.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: 'attribute float st; attribute vec3 ma; varying vec2 p; varying vec3 vm; varying float s; void main(){ vm = ma; s = st; p = position.xz * (ma.xy + ma.z); gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(p.x, 0., p.y, 1.); }',
      fragmentShader: 'varying vec2 p; varying vec3 vm; varying float s; void main(){ vec2 q = abs(p) - vm.xy + vm.z * .35; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.); float a = 1. - smoothstep(-vm.z * .9, vm.z * 1.3, d); gl_FragColor = vec4(.09, .13, .17, a * a * s); }',
    });
    this.mesh = new T.InstancedMesh(g, m, max); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.count = 0;
  }
  private a = V(); private M = new T.Matrix4(); private R = new T.Matrix4();
  setze(liste: Fleck[]) {
    let n = 0; const { a, M, R } = this;
    for (const f of liste) {
      if (n >= this.max) break;
      if (!f.o.visible) continue;
      const e = f.o.matrixWorld.elements, b = f.b, hx = (b.max.x - b.min.x) / 2, hy = (b.max.y - b.min.y) / 2, hz = (b.max.z - b.min.z) / 2;
      a.set((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, (b.min.z + b.max.z) / 2).applyMatrix4(f.o.matrixWorld);
      const hoch = Math.abs(e[1]) * hx + Math.abs(e[5]) * hy + Math.abs(e[9]) * hz;
      const unten = a.y - hoch - (f.y ?? 0), nah = 1 - klemm(unten / 1.6);
      if (nah <= 0.02 || unten < -1) continue;
      const lx = Math.hypot(e[0], e[2]) * hx, lz = Math.hypot(e[8], e[10]) * hz;
      const w = lx >= lz ? Math.atan2(-e[2], e[0]) : Math.atan2(-e[10], e[8]) + Math.PI / 2;
      const co = Math.cos(w), si = Math.sin(w), an = (x: number, z: number) => Math.abs(x * co - z * si), qu = (x: number, z: number) => Math.abs(x * si + z * co);
      const mx = an(e[0], e[2]) * hx + an(e[4], e[6]) * hy + an(e[8], e[10]) * hz, mz = qu(e[0], e[2]) * hx + qu(e[4], e[6]) * hy + qu(e[8], e[10]) * hz;
      M.makeTranslation(a.x, (f.y ?? 0) + 0.004, a.z).multiply(R.makeRotationY(w)); this.mesh.setMatrixAt(n, M);
      this.masse.setXYZ(n, mx, mz, 0.16 + Math.min(0.5, hoch * 0.35) + Math.max(0, unten) * 0.5); this.staerke.setX(n, 0.42 * nah * nah * (f.k ?? 1)); n++;
    }
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = this.masse.needsUpdate = this.staerke.needsUpdate = true;
  }
}

/** Beschreibbares Papier: eigene kleine Leinwand, eigener Stoff */
export class Schrift {
  bogen: Bogen; stoff: T.MeshStandardMaterial; feld: Feld;
  constructor(public b: number, public h: number, private dichte = 200) {
    this.bogen = new Bogen(Math.ceil(b * dichte) + 20, Math.ceil(h * dichte) + 20); this.feld = this.bogen.feld(b, h, () => {}, dichte); this.stoff = papierStoff(this.bogen.tex);
  }
  male(f: Malen) { const { c, canvas } = this.bogen; c.clearRect(0, 0, canvas.width, canvas.height); c.save(); c.translate(8, 8); c.scale(this.dichte, this.dichte); c.beginPath(); c.rect(0, 0, this.b, this.h); c.clip(); c.lineCap = 'round'; f(c, this.b, this.h); c.restore(); this.bogen.tex.needsUpdate = true; }
}
