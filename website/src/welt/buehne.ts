import * as T from 'three';
import { Bogen, FARBE, fadenStoff, Flecken, klemm, kornTextur, misch, naeher, papierStoff, STUFE, umgebung, V, weich, type Fleck } from './kit';
import { DICKE, Garn } from './faden';

export interface Griff { trifft(r: T.Ray): number | null; start(r: T.Ray): void; zug(r: T.Ray): void; ende(): void; sofort?: boolean }
export interface Station {
  gruppe: T.Group; ziel: T.Vector3; /** Kästen, die immer ganz zu sehen sein müssen (örtlich) */ rahmen: T.Box3[]; neig: number; dreh?: number; griffe: Griff[]; flecken: Fleck[];
  /** wo der Faden ankommt und weiterläuft (örtlich) */ ein?: T.Vector3; aus?: T.Vector3; /** Richtung des Fadens dort */ einR?: T.Vector3; ausR?: T.Vector3;
  /** rel: Lage der Kamera zur Station, -1 = eine davor, 0 = hier */ schritt(dt: number, rel: number): boolean;
}
export interface Kontext { stoff: T.MeshStandardMaterial; faden: T.Material; bogen: Bogen; ding(g: T.BufferGeometry, m?: T.Material): T.Mesh }
const X = [0, 3, -3, 3, -3, 3, -3, 2, 0], ABSTAND = 25;

/** Strahl gegen gedrehten Kasten, mit etwas Rand für Finger */
export function kastenTreffer(r: T.Ray, m: T.Object3D, b: T.Box3, rand = 0.12): number | null {
  m.updateWorldMatrix(true, false);
  const lokal = m.matrix, inv = new T.Matrix4().copy(lokal).invert(), q = r.clone().applyMatrix4(inv), p = q.intersectBox(b.clone().expandByScalar(rand), V());
  return p ? p.applyMatrix4(lokal).distanceTo(r.origin) : null;
}
export function aufEbene(r: T.Ray, y: number, aus = V()) { const t = (y - r.origin.y) / r.direction.y; return r.at(Math.max(0, t), aus); }

export class Buehne {
  r: T.WebGLRenderer; szene = new T.Scene(); cam = new T.PerspectiveCamera(26, 1, 4, 220); stationen: Station[] = [];
  k: Kontext; sonne = new T.DirectionalLight('#fffaf3', 3.1); flecken = new Flecken(); private boden: T.Mesh;
  private auslauf: T.Mesh[] = []; private wege: { mesh: T.Mesh; kurve: T.Curve<T.Vector3> }[] = [];
  private b = 1; private h = 1; private dpr: number; private maxDpr: number; private schmutz = 4; private aktiv?: { g: Griff; o: T.Vector3 };
  private zeiten: number[] = []; laeuft = true; anhalten = false; /** eine Seite liegt ganz davor */ verdeckt = false; /** die Leinwand wird gerade hinausgeschoben */ verschoben = false; c = 0; private cZiel = 0; private maus = new T.Vector2(); private neigX = 0; private neigY = 0;
  frei: (i: number) => { x: number; y: number; b: number; h: number }; lage: () => number;
  constructor(public canvas: HTMLCanvasElement, frei: Buehne['frei'], lage: () => number) {
    this.frei = frei; this.lage = lage;
    const handy = matchMedia('(pointer: coarse)').matches || innerWidth < 800;
    this.maxDpr = Math.min(devicePixelRatio || 1, handy ? 1.75 : 2); STUFE.k = handy || (navigator.hardwareConcurrency || 8) <= 4 ? 0.62 : 1; { const st = /[?&]stufe=([\d.]+)/.exec(location.search); if (st) STUFE.k = klemm(+st[1], 0.4, 1); } this.dpr = this.maxDpr;
    const r = (this.r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }));
    r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap;
    // Neutrales Tone-Mapping: Papierfarben bleiben, was sie sind; nur Glanzlichter laufen weich aus.
    r.toneMapping = T.NeutralToneMapping; r.toneMappingExposure = 1; r.info.autoReset = false;
    const s = this.szene; s.background = new T.Color(FARBE.grund); s.environment = umgebung(r); s.environmentIntensity = 0.5;
    const so = this.sonne; so.castShadow = true; so.shadow.mapSize.setScalar(handy ? 1024 : 2048); const sc = so.shadow.camera; sc.left = sc.bottom = -11.5; sc.right = sc.top = 11.5; sc.near = 4; sc.far = 50; so.shadow.radius = handy ? 3 : 5; so.shadow.normalBias = 0.03; so.shadow.bias = -0.0006;
    s.add(so, so.target);
    const bogen = new Bogen(), stoff = papierStoff(bogen.tex);
    this.k = { bogen, stoff, faden: fadenStoff(), ding: (g, m = stoff) => { const d = new T.Mesh(g, m); d.castShadow = d.receiveShadow = true; g.boundingBox ?? g.computeBoundingBox(); return d; } };
    this.boden = this.baueBoden(); s.add(this.boden, this.flecken.mesh);
    this.zeiger(); addEventListener('resize', () => this.groesse()); this.groesse();
  }
  /** 1 = Tisch ohne Körnung und Lichtverlauf, damit Standbilder ohne Rand auf der Seite liegen */ flach = { value: 0 };
  private baueBoden() {
    const m = new T.ShadowMaterial({ opacity: 0.5, color: '#1d2b38' }); m.toneMapped = false; m.transparent = false;
    m.onBeforeCompile = (s) => {
      s.uniforms.uF = this.flach; s.uniforms.uK = { value: kornTextur() }; s.uniforms.uG = { value: new T.Color(FARBE.grund) };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec2 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xyz; vL = position.xz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec2 vL; uniform sampler2D uK; uniform vec3 uG; uniform float uF;')
        .replace(/gl_FragColor = .*;/, 'float ko = texture2D(uK, vW.xz * .16).r + texture2D(uK, vW.zx * .043).r - 1.; vec3 gb = uG * mix((1. + ko * .07) * mix(1.045, .93, smoothstep(3., 19., length(vL))), 1., uF); gl_FragColor = vec4(mix(gb, gb * color * 2.2, opacity * (1. - getShadowMask())), 1.);');
    };
    const b = new T.Mesh(new T.PlaneGeometry(160, 160).rotateX(-Math.PI / 2), m); b.receiveShadow = true; return b;
  }
  stelle(s: Station) {
    const i = this.stationen.length; s.gruppe.position.set(X[i], 0, i * ABSTAND); this.szene.add(s.gruppe); this.stationen.push(s); s.gruppe.updateMatrixWorld(true); this.schmutz = 3;
    const vor = this.stationen[i - 1];
    if (vor?.aus && s.ein) {
      const a = vor.aus.clone().add(vor.gruppe.position), e = s.ein.clone().add(s.gruppe.position), m = a.clone().lerp(e, 0.5), y = DICKE, d = e.x >= a.x ? 1 : -1, r = 1.55;
      // weich hinaus, eine lockere Schlaufe, die sich selbst überquert, weich hinein
      const p: T.Vector3[] = [], bez = (A: T.Vector3, B: T.Vector3, C: T.Vector3, D: T.Vector3, n: number) => { const q = new T.CubicBezierCurve3(A, B, C, D); for (let j = 0; j < n; j++) p.push(q.getPoint(j / n)); };
      const weg = Math.abs(e.x - a.x), lang = weg < 6 ? Math.min(4.5, a.distanceTo(e) * 0.36) : 4.5, ab = a.clone().addScaledVector((vor.ausR ?? V(0, 0, 1)).clone().normalize(), lang), an = e.clone().addScaledVector((s.einR ?? V(0, 0, 1)).clone().normalize(), -lang);
      if (weg < 6) bez(a, ab, an, e, 24); // zu eng für eine Schlaufe
      else {
        const zug = Math.min(3.4, (weg / 2 - 0.6) * 0.6), hin = V(m.x - d * 0.6, y, m.z + r * 0.8), her = V(m.x + d * 0.6, y, m.z + r * 0.8);
        bez(a, ab, V(hin.x - d * zug, y, hin.z), hin, 9);
        for (let j = 0; j < 16; j++) { const f = (j / 16) * Math.PI * 2; p.push(V(m.x + d * (r * Math.sin(f) + 1.2 * (j / 16) - 0.6), y + DICKE * 2.1 * Math.max(0, Math.cos(f - Math.PI * 1.78)) ** 4, m.z + r * 0.8 * Math.cos(f))); }
        bez(her, V(her.x + d * zug, y, her.z), an, e, 10);
      }
      p.push(e);
      const kurve = new T.CatmullRomCurve3(p, false, 'centripetal'); kurve.arcLengthDivisions = 400;
      const g = new Garn(280, this.k.faden).kurve(kurve); this.szene.add(g.mesh); this.wege.push({ mesh: g.mesh, kurve });
      // Ist die Station davor ausgeblendet, läuft der Faden trotzdem bis zum Horizont weiter, statt mitten im Bild zu enden
      const zur = (vor.ausR ?? V(0, 0, 1)).clone().normalize(), fern = new T.CubicBezierCurve3(V(a.x + d * 7, y, a.z - 34), V(a.x - d * 3, y, a.z - 20), a.clone().addScaledVector(zur, -9), a), h = new Garn(120, this.k.faden).kurve(fern); h.mesh.visible = false; this.szene.add(h.mesh); this.auslauf.push(h.mesh);
    }
  }
  groesse() { this.b = innerWidth; this.h = this.canvas.clientHeight || innerHeight; this.r.setPixelRatio(this.dpr); this.r.setSize(this.b, this.h, false); this.schmutz = 3; }
  wecke(n = 2) { this.schmutz = Math.max(this.schmutz, n); }
  private pose(i: number) {
    // Abstand so wählen, dass alle Kästen genau in das freie Fenster passen, egal wie es geschnitten ist
    const s = this.stationen[i], f = this.frei(i), F = this.h / (2 * Math.tan((this.cam.fov * Math.PI) / 360)), n = s.neig, a = s.dreh ?? 0, sa = Math.sin(a), ca = Math.cos(a), sn = Math.sin(n), cn = Math.cos(n), p: number[] = [];
    for (const q of s.rahmen) for (let j = 0; j < 8; j++) { const x = (j & 1 ? q.max.x : q.min.x) - s.ziel.x, y = (j & 2 ? q.max.y : q.min.y) - s.ziel.y, z = (j & 4 ? q.max.z : q.min.z) - s.ziel.z, v = x * sa + z * ca; p.push(x * ca - z * sa, y * cn - v * sn, y * sn + v * cn); }
    const e = [0, 0, 0, 0], mass = (d: number) => { e[0] = e[1] = 1e9; e[2] = e[3] = -1e9; for (let j = 0; j < p.length; j += 3) { const k = F / Math.max(1, d - p[j + 2]), x = p[j] * k, y = -p[j + 1] * k; e[0] = Math.min(e[0], x); e[1] = Math.min(e[1], y); e[2] = Math.max(e[2], x); e[3] = Math.max(e[3], y); } return Math.max((e[2] - e[0]) / Math.max(40, f.b), (e[3] - e[1]) / Math.max(40, f.h)); };
    let u = 14, o = 120; for (let j = 0; j < 18; j++) { const m = (u + o) / 2; if (mass(m) > 0.985) u = m; else o = m; } mass(o);
    return { z: s.ziel.clone().add(s.gruppe.position), d: o, n, a, ox: f.x + f.b / 2 - this.b / 2 - (e[0] + e[2]) / 2, oy: f.y + f.h / 2 - this.h / 2 - (e[1] + e[3]) / 2 };
  }
  private kamera() {
    const n = this.stationen.length - 1, c = klemm(this.c, 0, n), i = Math.min(n, Math.floor(c)), e = c - i, A = this.pose(i), B = this.pose(Math.min(n, i + 1)), t = weich(e);
    const z = A.z.clone().lerp(B.z, t), bogen = Math.sin(e * Math.PI);
    const weg = this.wege[i]; if (e > 0 && weg) { const p = weg.kurve.getPoint(klemm(t)); z.x = misch(z.x, p.x, bogen * 0.55); z.y *= 1 - bogen * 0.4; }
    const d = misch(A.d, B.d, t) * (1 - bogen * 0.16), ne = misch(A.n, B.n, t) + bogen * 0.06 + this.neigY * 0.025, a = misch(A.a, B.a, t) + this.neigX * 0.035;
    const cam = this.cam; cam.position.set(z.x + Math.sin(a) * Math.cos(ne) * d, z.y + Math.sin(ne) * d, z.z + Math.cos(a) * Math.cos(ne) * d); cam.lookAt(z);
    cam.aspect = this.b / this.h; cam.setViewOffset(this.b, this.h, -misch(A.ox, B.ox, t), -misch(A.oy, B.oy, t), this.b, this.h); cam.updateMatrixWorld();
    const l = this.sonne; l.target.position.set(Math.round(z.x * 4) / 4, 0, Math.round(z.z * 4) / 4); l.position.copy(l.target.position).add(V(-9, 16, 8)); l.target.updateMatrixWorld();
    this.boden.position.set(z.x, 0, z.z);
    this.stationen.forEach((s, j) => (s.gruppe.visible = Math.abs(j - c) < 0.93)); this.wege.forEach((q, j) => (q.mesh.visible = c > j - 0.6 && c < j + 1.6)); this.auslauf.forEach((m, j) => (m.visible = c >= j + 0.93 && c < j + 1.6));
  }
  /** ein Schritt ohne Zeichnen; true = etwas hat sich bewegt */
  schritt(dt: number) {
    let an = false; this.cZiel = this.lage(); const vor = this.c;
    this.c = this.verdeckt || Math.abs(this.cZiel - this.c) < 0.0006 ? this.cZiel : naeher(this.c, this.cZiel, 9, dt); if (this.c !== vor) an = true;
    const nx = naeher(this.neigX, this.maus.x, 4, dt), ny = naeher(this.neigY, this.maus.y, 4, dt); if (Math.abs(nx - this.neigX) + Math.abs(ny - this.neigY) > 0.0008) an = true; this.neigX = nx; this.neigY = ny;
    this.stationen.forEach((s, j) => { if (Math.abs(j - this.c) < 0.93 && s.schritt(dt, this.c - j)) an = true; });
    return an;
  }
  zeichne() {
    this.kamera(); this.szene.updateMatrixWorld(); const l: Fleck[] = []; for (const s of this.stationen) if (s.gruppe.visible) l.push(...s.flecken);
    this.flecken.setze(l); this.r.info.reset(); this.r.render(this.szene, this.cam);
  }
  /** löst auf, wenn alle Stationen stehen */ fertig: Promise<void> = Promise.resolve();
  private letzte = 0;
  start() {
    const lauf = (t: number) => {
      if (!this.laeuft) return; requestAnimationFrame(lauf);
      const dt = Math.min(0.05, (t - this.letzte) / 1000 || 0.016), roh = t - this.letzte; this.letzte = t; if (this.anhalten || document.hidden) return;
      const an = this.schritt(dt); if (an) this.schmutz = 2;
      if (this.schmutz > 0 && !this.verdeckt) { this.schmutz--; this.zeichne(); this.guete(roh); }
    };
    requestAnimationFrame(lauf);
  }
  /** Bildzeit beobachten und Auflösung anpassen */
  private guete(ms: number) {
    if (ms > 250) return; this.zeiten.push(ms); if (this.zeiten.length < 40) return;
    const m = this.zeiten.sort((a, b) => a - b)[20]; this.zeiten = [];
    if (m > 27 && this.dpr > 0.9) { this.dpr = Math.max(0.85, this.dpr * 0.8); if (this.dpr < 1.2 && this.sonne.shadow.mapSize.x > 1024) { this.sonne.shadow.mapSize.setScalar(1024); this.sonne.shadow.map?.dispose(); this.sonne.shadow.map = null; } this.groesse(); }
    else if (m < 13 && this.dpr < this.maxDpr) { this.dpr = Math.min(this.maxDpr, this.dpr * 1.12); this.groesse(); }
  }
  private strahl(x: number, y: number) { const rc = new T.Raycaster(); rc.setFromCamera(new T.Vector2((x / this.b) * 2 - 1, 1 - (y / this.h) * 2), this.cam); return rc.ray; }
  private finde(x: number, y: number) {
    const i = Math.round(this.c), s = this.stationen[i]; if (!s || this.verschoben || Math.abs(this.c - i) > 0.35) return;
    const r = this.strahl(x, y); r.origin.sub(s.gruppe.position); let best: Griff | undefined, d = Infinity;
    for (const g of s.griffe) { const t = g.trifft(r); if (t !== null && t < d) { d = t; best = g; } }
    return best && { g: best, o: s.gruppe.position, r };
  }
  private zeiger() {
    const c = this.canvas; let warte: { x: number; y: number; t: number } | undefined;
    const los = (x: number, y: number) => { const f = this.finde(x, y); if (!f) return false; this.aktiv = f; f.g.start(f.r); this.wecke(); document.documentElement.classList.add('greift'); return true; };
    const zug = (x: number, y: number) => { if (!this.aktiv) return; const r = this.strahl(x, y); r.origin.sub(this.aktiv.o); this.aktiv.g.zug(r); this.wecke(); };
    const ende = () => { warte = undefined; if (!this.aktiv) return; this.aktiv.g.ende(); this.aktiv = undefined; this.wecke(); document.documentElement.classList.remove('greift'); };
    c.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' || e.button) return; if (los(e.clientX, e.clientY)) { e.preventDefault(); c.setPointerCapture(e.pointerId); } });
    c.addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return; if (this.aktiv) zug(e.clientX, e.clientY); else c.style.cursor = this.finde(e.clientX, e.clientY) ? 'grab' : ''; });
    addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') { this.maus.set((e.clientX / this.b) * 2 - 1, (e.clientY / this.h) * 2 - 1); } }, { passive: true });
    c.addEventListener('pointerup', (e) => e.pointerType !== 'touch' && ende()); c.addEventListener('lostpointercapture', (e) => e.pointerType !== 'touch' && ende());
    // Finger: Greifen nur auf Dingen. Ein schneller senkrechter Wisch bleibt Scrollen, außer das Ding will gezogen werden.
    c.addEventListener('touchstart', (e) => { if (e.touches.length > 1) return ende(); const t = e.touches[0], f = this.finde(t.clientX, t.clientY); if (!f) return; if (f.g.sofort) { e.preventDefault(); los(t.clientX, t.clientY); } else warte = { x: t.clientX, y: t.clientY, t: e.timeStamp }; }, { passive: false });
    c.addEventListener('touchmove', (e) => {
      const t = e.touches[0];
      if (warte && !this.aktiv) { const dx = Math.abs(t.clientX - warte.x), dy = Math.abs(t.clientY - warte.y); if ((dy > dx && e.timeStamp - warte.t < 170) || !e.cancelable) { warte = undefined; return; } los(warte.x, warte.y); }
      if (this.aktiv) { if (e.cancelable) e.preventDefault(); zug(t.clientX, t.clientY); }
    }, { passive: false });
    c.addEventListener('touchend', () => { if (warte && !this.aktiv && los(warte.x, warte.y)) ende(); ende(); }); c.addEventListener('touchcancel', ende);
    c.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.laeuft = false; dispatchEvent(new Event('ordo-kein-3d')); });
  }
  /** Bildschirmpunkt eines örtlichen Punkts, für Prüfungen */
  wo(i: number, name: string, h = 0) { const g = this.stationen[i].gruppe, p = g.getObjectByName(name)!.getWorldPosition(V()).sub(g.position); p.y += h; return this.bildpunkt(i, p); }
  /** Umriss aller festen Körper einer Station auf dem Bildschirm (ohne Faden), für Prüfungen */
  umriss(i: number) { const v = V(), r = [1e9, 1e9, -1e9, -1e9]; this.stationen[i].gruppe.traverse((m) => { if (!(m instanceof T.Mesh) || m.userData.faden || m.userData.rand === false) return; for (let p: T.Object3D | null = m; p; p = p.parent) if (!p.visible) return; const a = m.geometry.attributes.position; for (let j = 0; j < a.count; j += 3) { v.fromBufferAttribute(a, j).applyMatrix4(m.matrixWorld).project(this.cam); const x = ((v.x + 1) / 2) * this.b, y = ((1 - v.y) / 2) * this.h; r[0] = Math.min(r[0], x); r[1] = Math.min(r[1], y); r[2] = Math.max(r[2], x); r[3] = Math.max(r[3], y); } }); return r.map(Math.round); }
  bildpunkt(i: number, p: T.Vector3) { const v = p.clone().add(this.stationen[i].gruppe.position).project(this.cam); return { x: ((v.x + 1) / 2) * this.b, y: ((1 - v.y) / 2) * this.h }; }
}
