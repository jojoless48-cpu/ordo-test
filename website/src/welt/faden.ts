import * as T from 'three';
import { STUFE, V } from './kit';

export const DICKE = 0.085;
/** Schlauchgeometrie, deren Punkte sich jedes Bild ändern dürfen */
export class Garn {
  mesh: T.Mesh; private pos: Float32Array; private nor: Float32Array; private tan: Float32Array; private fuv: Float32Array;
  private kreis: number[] = [];
  /** lose Enden laufen dünn aus, Anschlüsse bleiben voll */ spitz = [false, false];
  private s: number;
  constructor(public max: number, stoff: T.Material, public r = DICKE, s = 10) {
    this.s = s = Math.max(5, Math.round(s * Math.min(1, STUFE.k * 1.05)));
    const n = max * (s + 1); this.pos = new Float32Array(n * 3); this.nor = new Float32Array(n * 3); this.tan = new Float32Array(n * 3); this.fuv = new Float32Array(n * 2);
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(this.pos, 3)); g.setAttribute('normal', new T.BufferAttribute(this.nor, 3)); g.setAttribute('tan3', new T.BufferAttribute(this.tan, 3)); g.setAttribute('fuv', new T.BufferAttribute(this.fuv, 2));
    const idx: number[] = [], w = s + 1;
    for (let i = 0; i < max - 1; i++) for (let j = 0; j < s; j++) { const a = i * w + j, b = a + w; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    g.setIndex(idx);
    for (let j = 0; j <= s; j++) this.kreis.push(Math.cos((j / s) * Math.PI * 2), Math.sin((j / s) * Math.PI * 2));
    this.mesh = new T.Mesh(g, stoff); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.userData.faden = true; this.mesh.name = 'faden';
  }
  /** p: xyz hintereinander; n Punkte; laenge = Versatz der Drehung */
  setze(p: ArrayLike<number>, n: number, versatz = 0) {
    n = Math.min(n, this.max); const { pos, nor, tan, fuv, s, kreis, r } = this;
    let nx = 0, ny = 1, nz = 0, v = versatz;
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1) * 3, b = Math.min(n - 1, i + 1) * 3, o = i * 3;
      let tx = p[b] - p[a], ty = p[b + 1] - p[a + 1], tz = p[b + 2] - p[a + 2]; let l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
      let d = nx * tx + ny * ty + nz * tz; nx -= d * tx; ny -= d * ty; nz -= d * tz; l = Math.hypot(nx, ny, nz);
      if (l < 1e-3) { nx = 1 - tx * tx; ny = -tx * ty; nz = -tx * tz; l = Math.hypot(nx, ny, nz) || 1; } nx /= l; ny /= l; nz /= l;
      const bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx;
      if (i) v += Math.hypot(p[o] - p[o - 3], p[o + 1] - p[o - 2], p[o + 2] - p[o - 1]);
      const rr = (i === 0 && this.spitz[0]) || (i === n - 1 && this.spitz[1]) ? r * 0.25 : r;
      for (let j = 0; j <= s; j++) {
        const c = kreis[j * 2], q = kreis[j * 2 + 1], k = i * (s + 1) + j, k3 = k * 3;
        const x = nx * c + bx * q, y = ny * c + by * q, z = nz * c + bz * q;
        nor[k3] = x; nor[k3 + 1] = y; nor[k3 + 2] = z; pos[k3] = p[o] + x * rr; pos[k3 + 1] = p[o + 1] + y * rr; pos[k3 + 2] = p[o + 2] + z * rr;
        tan[k3] = tx; tan[k3 + 1] = ty; tan[k3 + 2] = tz; fuv[k * 2] = j / s; fuv[k * 2 + 1] = v;
      }
    }
    const g = this.mesh.geometry; g.setDrawRange(0, Math.max(0, n - 1) * s * 6);
    for (const k of ['position', 'normal', 'tan3', 'fuv']) (g.attributes[k] as T.BufferAttribute).needsUpdate = true;
  }
  private weichP = new Float32Array(0);
  /** Seilpunkte geglättet und doppelt so fein zeichnen (max muss 2n sein) */
  seil(p: Float32Array, n: number, versatz = 0) {
    const m = 2 * n - 1; if (this.weichP.length < (n + m) * 3) this.weichP = new Float32Array((n + m) * 3);
    const a = this.weichP.subarray(0, n * 3), o = this.weichP.subarray(n * 3);
    for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const k = i * 3 + j; a[k] = i && i < n - 1 ? p[k] * 0.4 + (p[k - 3] + p[k + 3]) * 0.3 : p[k]; }
    for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) {
      const k = i * 3 + j, g = i * 6 + j; o[g] = a[k];
      if (i < n - 1) { const v = i ? a[k - 3] : a[k], z = i < n - 2 ? a[k + 6] : a[k + 3]; o[g + 3] = (9 * (a[k] + a[k + 3]) - v - z) / 16; }
    }
    this.setze(o, m, versatz);
  }
  lose(a: boolean, b: boolean) { this.spitz = [a, b]; return this; }
  /** boden: der Faden liegt auf, taucht also nie unter diese Höhe */
  kurve(k: T.Curve<T.Vector3>, n = this.max, boden = -Infinity) { const a = abtasten(k, n); if (boden > -Infinity) for (let i = 1; i < a.length; i += 3) a[i] = Math.max(a[i], boden + this.r); this.setze(a, n); return this; }
}
export function abtasten(k: T.Curve<T.Vector3>, n: number) { const a = new Float32Array(n * 3), v = V(); for (let i = 0; i < n; i++) k.getPointAt(i / (n - 1), v).toArray(a, i * 3); return a; }

export interface Hindernis { inv: T.Matrix4; welt: T.Matrix4; b: T.Box3; stoss?: (p: T.Vector3, d: T.Vector3) => void }
/** Seil nach Verlet: Längen halten, Boden, Kästen, Ziele */
export class Seil {
  p: Float32Array; q: Float32Array; fest = new Map<number, T.Vector3>(); last = new Map<number, number>(); hindernisse: Hindernis[] = [];
  ziel?: Float32Array; zielKraft = 0; boden: (x: number, z: number) => number = () => 0; g = -26; daempf = 0.985; r = DICKE; runden = 10; unruhe = 1;
  constructor(start: Float32Array, public l: number) { this.p = start.slice(); this.q = start.slice(); }
  get n() { return this.p.length / 3; }
  punkt(i: number, v = V()) { return v.fromArray(this.p, i * 3); }
  setze(a: ArrayLike<number>) { this.p.set(a); this.q.set(a); this.unruhe = 1; }
  private rest = 0;
  schritt(dt: number) {
    this.rest = Math.min(this.rest + dt, 0.05); let n = 0;
    while (this.rest >= 1 / 90 && n < 4) { this.teil(1 / 90); this.rest -= 1 / 90; n++; }
  }
  private a = V(); private b = V(); private c = V();
  private teil(h: number) {
    const { p, q, n, l, fest, ziel } = this, r = this.r, rd = r * 1.6, k = this.zielKraft; let mx = 0;
    for (let i = 0; i < n; i++) {
      const o = i * 3; if (fest.has(i)) continue;
      const g = this.g * (1 + (this.last.get(i) ?? 0)) * (1 - k) * h * h;
      for (let j = 0; j < 3; j++) { const x = p[o + j]; let v = (x - q[o + j]) * this.daempf; v = Math.max(-0.35, Math.min(0.35, v)); q[o + j] = x; p[o + j] = x + v + (j === 1 ? g : 0); if (j !== 1 || Math.abs(v) > 0.004) mx = Math.max(mx, Math.abs(v)); }
      if (ziel && k > 0) for (let j = 0; j < 3; j++) { const d = (ziel[o + j] - p[o + j]) * 0.16 * k; p[o + j] += d; q[o + j] += d * 0.55; }
    }
    const steif = ziel ? 1 - k * 0.85 : 1;
    for (let m = 0; m < this.runden; m++) {
      for (let s = 0; s < n - 1; s++) {
        const i = m & 1 ? n - 2 - s : s, o = i * 3, dx = p[o + 3] - p[o], dy = p[o + 4] - p[o + 1], dz = p[o + 5] - p[o + 2], d = Math.hypot(dx, dy, dz) || 1e-6;
        const A = fest.has(i), B = fest.has(i + 1); if (A && B) continue;
        const f = ((d - l) / d) * steif, fa = A ? 0 : B ? 1 : 0.5, fb = B ? 0 : A ? 1 : 0.5;
        p[o] += dx * f * fa; p[o + 1] += dy * f * fa; p[o + 2] += dz * f * fa; p[o + 3] -= dx * f * fb; p[o + 4] -= dy * f * fb; p[o + 5] -= dz * f * fb;
      }
      // leichte Biegesteife
      if (m % 3 === 0) for (let i = 0; i < n - 2; i++) { const o = i * 3, dx = p[o + 6] - p[o], dy = p[o + 7] - p[o + 1], dz = p[o + 8] - p[o + 2], d = Math.hypot(dx, dy, dz) || 1e-6, min = l * 1.78; if (d < min) { const f = ((d - min) / d) * 0.32 * steif; if (!fest.has(i)) { p[o] += dx * f; p[o + 1] += dy * f; p[o + 2] += dz * f; } if (!fest.has(i + 2)) { p[o + 6] -= dx * f; p[o + 7] -= dy * f; p[o + 8] -= dz * f; } } }
      fest.forEach((v, i) => v.toArray(p, i * 3));
    }
    const { a, b, c } = this;
    for (let i = 0; i < n; i++) {
      const o = i * 3; if (fest.has(i)) continue;
      if (k < 0.5) for (const H of this.hindernisse) {
        a.fromArray(p, o).applyMatrix4(H.inv); const B = H.b;
        const x0 = a.x - B.min.x + rd, x1 = B.max.x + rd - a.x, y0 = a.y - B.min.y + rd, y1 = B.max.y + rd - a.y, z0 = a.z - B.min.z + rd, z1 = B.max.z + rd - a.z; // etwas Luft, weil der Faden zwischen zwei Punkten Ecken abkürzt
        let t = Math.min(x0, x1, y0, y1, z0, z1); if (t <= 0) continue;
        // Auf flachen Dingen liegt der Faden obenauf, nie mittendurch
        if (B.max.y - B.min.y < 0.5 && t >= Math.min(y0, y1)) t = H.welt.elements[5] >= 0 ? y1 : y0;
        if (t === x0) a.x -= t; else if (t === x1) a.x += t; else if (t === y0) a.y -= t; else if (t === y1) a.y += t; else if (t === z0) a.z -= t; else a.z += t;
        a.applyMatrix4(H.welt); b.fromArray(p, o); c.subVectors(b, a); if (H.stoss && c.lengthSq() > 1e-4) H.stoss(a, c);
        a.toArray(p, o); for (let j = 0; j < 3; j++) q[o + j] += (p[o + j] - q[o + j]) * 0.35;
      }
      const y = this.boden(p[o], p[o + 2]) + r * 0.9;
      if (p[o + 1] < y) { p[o + 1] = y; q[o] += (p[o] - q[o]) * 0.3; q[o + 2] += (p[o + 2] - q[o + 2]) * 0.3; q[o + 1] = y; }
    }
    if (k < 0.5) this.entwirre();
    this.unruhe = mx;
  }
  /** Der Faden darf dünne Dinge (Karten, Zettel) nicht durchstechen: Liegt ein Stück auf beiden Seiten, rutscht es über die nächste Kante, am liebsten oben drüber. */
  private entwirre() {
    const { p, q, n, fest, a, b, c } = this;
    for (const H of this.hindernisse) {
      const min = H.b.min, max = H.b.max; c.subVectors(max, min); const d = c.y < 0.45 ? 'y' : c.x < 0.45 ? 'x' : c.z < 0.45 ? 'z' : null; if (!d) continue;
      const mitte = (min[d] + max[d]) / 2, [u, v] = d === 'y' ? (['x', 'z'] as const) : d === 'x' ? (['y', 'z'] as const) : (['x', 'y'] as const), e = H.welt.elements, hoch = { x: e[1], y: e[5], z: e[9] };
      a.fromArray(p, 0).applyMatrix4(H.inv);
      for (let i = 0; i < n - 1; i++, a.copy(b)) {
        b.fromArray(p, (i + 1) * 3).applyMatrix4(H.inv); const da = a[d] - mitte, db = b[d] - mitte; if (da * db >= 0) continue;
        const t = da / (da - db), pu = a[u] + (b[u] - a[u]) * t, pv = a[v] + (b[v] - a[v]) * t; if (pu <= min[u] || pu >= max[u] || pv <= min[v] || pv >= max[v]) continue;
        let best = Infinity, ax: 'x' | 'y' | 'z' = u, s = 1, weg = 0;
        for (const [k, pk] of [[u, pu], [v, pv]] as const) for (const si of [-1, 1]) { const w = si > 0 ? max[k] - pk : pk - min[k], ho = hoch[k] * si, kosten = (w + 0.05) / (1 + 3 * Math.max(0, ho)) + (ho < -0.4 ? 9 : 0); if (kosten < best) { best = kosten; ax = k; s = si; weg = w; } }
        const m = Math.min(0.09, weg + this.r) * s, col = ax === 'x' ? 0 : ax === 'y' ? 4 : 8;
        for (const j of [i, i + 1]) if (!fest.has(j)) for (let l = 0; l < 3; l++) { p[j * 3 + l] += e[col + l] * m; q[j * 3 + l] += e[col + l] * m; }
      }
    }
  }
  /** nächster Seilpunkt zu einem Strahl */
  naechster(ray: T.Ray, max: number, ab = 0, bis = this.n) { let best = -1, bd = max * max; for (let i = ab; i < bis; i++) { const d = ray.distanceSqToPoint(this.punkt(i, this.a)); if (d < bd) { bd = d; best = i; } } return best; }
}

/** Ein Überhandknoten als eigene kleine Fadenschlinge */
export function knotenKurve(r = 0.2) { const p: T.Vector3[] = []; for (let i = 0; i < 40; i++) { const t = (i / 40) * Math.PI * 2; p.push(V((Math.sin(t) + 2 * Math.sin(2 * t)) * r * 0.42, Math.sin(3 * t) * r * 0.5, (Math.cos(t) - 2 * Math.cos(2 * t)) * r * 0.42)); } p.push(p[0].clone(), p[1].clone()); return new T.CatmullRomCurve3(p, false, 'centripetal'); }
export const knoten = (stoff: T.Material, r = 0.2, dick = DICKE) => new Garn(110, stoff, dick).kurve(knotenKurve(r)).mesh;
