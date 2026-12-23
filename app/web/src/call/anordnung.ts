/* Wer sitzt wo? Reine Rechnung ohne Bildschirm, damit sie sich für jede Größe prüfen lässt.
   Grundlage ist die Bahn: eine geschlossene Linie knapp innerhalb der Tischkante. Auf ihr liegt der Faden, außen an ihr sitzen
   die Menschen, innen liegt, was gezeigt wird. So kann der Faden weder Gesichter noch Zettel noch den Bildschirm kreuzen.
   Bis 8 sitzen am Tisch, alle weiteren in Rängen rundherum. (Die Verbindungen tragen zurzeit 6, siehe docs/ANRUF.md.) */
export interface P2 { x: number; y: number }
export interface Feld { x: number; y: number; w: number; h: number }
/** f = Anteil des Wegs um den Tisch, 0 = unten Mitte, im Uhrzeigersinn */
export interface Sitz { id: string; f: number }
/** x, y = Mitte des Bilds, d = Durchmesser, tag = Höhe des Namens darunter, rang 0 = am Tisch, u = Stelle auf der Bahn (0…1) */
export interface Platz { id: string; x: number; y: number; d: number; tag: number; rang: number; u: number }
export interface Plan { W: number; H: number; bahn: P2[]; platte: Feld & { r: number }; mitte: Feld; plaetze: Platz[]; schirm: Feld | null; ablage: Feld | null; dreh: number }
export interface Wunsch { W: number; H: number; sitze: Sitz[]; raenge?: string[]; /** Seitenverhältnis des gezeigten Bildschirms */ schirm?: number | null; /** es liegen Zettel neben dem Bildschirm */ ablage?: boolean; fest?: string | null }

export const AM_TISCH = 8;
/** kleine Bildschirme: sechs am Tisch, damit die Ränge nicht zu klein werden */
export const amTisch = (W: number, H: number): number => Math.min(W, H) < 430 ? 6 : AM_TISCH;
export const LUFT = 6;             // Abstand Faden – Bild
const N = 240, UEBER = 18;         // Punkte der Bahn; so weit ragt die Platte über die Bahn hinaus
const mod = (a: number): number => ((a % 1) + 1) % 1;
const klemm = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));

/* ---------- Bahn ---------- */
/** gleichmäßig verteilte Punkte, Beginn unten Mitte, im Uhrzeigersinn */
function gleich(roh: P2[]): P2[] {
  const l = [0]; for (let i = 1; i <= roh.length; i++) { const a = roh[i - 1]!, b = roh[i % roh.length]!; l.push(l[i - 1]! + Math.hypot(b.x - a.x, b.y - a.y)); }
  const out: P2[] = []; let j = 0;
  for (let i = 0; i < N; i++) { const s = l[l.length - 1]! * i / N; while (l[j + 1]! < s) j++; const a = roh[j]!, b = roh[(j + 1) % roh.length]!, t = (s - l[j]!) / ((l[j + 1]! - l[j]!) || 1); out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }); }
  return out;
}
/** weiche Tafel: zwischen Oval und Rechteck */
function oval(cx: number, cy: number, a: number, b: number): P2[] { const e = 2 / 2.6; return gleich(Array.from({ length: 720 }, (_, i) => { const w = Math.PI / 2 + i / 720 * 2 * Math.PI, c = Math.cos(w), s = Math.sin(w); return { x: cx + a * Math.sign(c) * Math.abs(c) ** e, y: cy + b * Math.sign(s) * Math.abs(s) ** e }; })); }
function ecke(cx: number, cy: number, a: number, b: number, r: number): P2[] {
  const roh: P2[] = [{ x: cx, y: cy + b }]; r = Math.min(r, a, b);
  for (const [sx, sy, w0] of [[-1, 1, 0.5], [-1, -1, 1], [1, -1, 1.5], [1, 1, 2]] as const) for (let i = 0; i <= 16; i++) { const w = (w0 + i / 32) * Math.PI; roh.push({ x: cx + sx * (a - r) + r * Math.cos(w), y: cy + sy * (b - r) + r * Math.sin(w) }); }
  return gleich(roh);
}
/** Punkt, Richtung und Außenseite an der Stelle u */
export function stelle(bahn: P2[], u: number): { x: number; y: number; tx: number; ty: number; nx: number; ny: number } {
  const n = bahn.length, s = mod(u) * n, i = Math.floor(s) % n, t = s - Math.floor(s), a = bahn[i]!, b = bahn[(i + 1) % n]!, z = bahn[(i + n - 1) % n]!, c = bahn[(i + 2) % n]!;
  const ux = (b.x - z.x) * (1 - t) + (c.x - a.x) * t, uy = (b.y - z.y) * (1 - t) + (c.y - a.y) * t, l = Math.hypot(ux, uy) || 1, tx = ux / l, ty = uy / l;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, tx, ty, nx: ty, ny: -tx };
}
export const umfang = (bahn: P2[]): number => bahn.reduce((s, p, i) => { const q = bahn[(i + 1) % bahn.length]!; return s + Math.hypot(q.x - p.x, q.y - p.y); }, 0);
export function naechste(bahn: P2[], x: number, y: number): number { let b = 0, m = Infinity; bahn.forEach((p, i) => { const q = bahn[(i + 1) % bahn.length]!, dx = q.x - p.x, dy = q.y - p.y, t = klemm(((x - p.x) * dx + (y - p.y) * dy) / (dx * dx + dy * dy || 1), 0, 1), d = Math.hypot(p.x + dx * t - x, p.y + dy * t - y); if (d < m) { m = d; b = i + t; } }); return mod(b / bahn.length); }

/* ---------- Überlappung ---------- */
/** Fläche, die eine Person braucht: Bild und Name darunter */
export const kachel = (p: Pick<Platz, 'x' | 'y' | 'd' | 'tag'>): Feld => ({ x: p.x - p.d / 2, y: p.y - p.d / 2, w: p.d, h: p.d + p.tag });
export const stossen = (a: Feld, b: Feld, luft = 0): boolean => a.x < b.x + b.w + luft && b.x < a.x + a.w + luft && a.y < b.y + b.h + luft && b.y < a.y + a.h + luft;
const sitzt = (bahn: P2[], id: string, u: number, d: number, tag: number): Platz => { const s = stelle(bahn, u), R = d / 2 + LUFT; return { id, x: s.x + s.nx * R, y: s.y + s.ny * R, d, tag, rang: 0, u: mod(u) }; };
/** nebeneinanderrücken, bis niemand mehr anstößt; verschoben wird nur entlang der Tischkante */
function ruecken(bahn: P2[], l: Platz[], fest: string | null, luft: number): Platz[] | null {
  const lang = umfang(bahn);
  for (let k = 0; k < 160; k++) {
    let ruhig = true;
    l.sort((a, b) => a.u - b.u);
    for (let i = 0; i < l.length && l.length > 1; i++) {
      const j = (i + 1) % l.length, a = l[i]!, b = l[j]!; if (!stossen(kachel(a), kachel(b), luft)) continue; ruhig = false;
      const s = 4 / lang; const va = a.id === fest ? 0 : b.id === fest ? 2 : 1;
      l[i] = sitzt(bahn, a.id, a.u - s * va, a.d, a.tag); l[j] = sitzt(bahn, b.id, b.u + s * (2 - va), b.d, b.tag);
    }
    if (ruhig) { for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) if (stossen(kachel(l[i]!), kachel(l[j]!), luft - 1)) return null; return l; }
  }
  return null;
}

/* ---------- Am Tisch, nichts Großes in der Mitte ---------- */
const DECKEL = [0, 220, 320, 224, 206, 190, 178, 160, 148];
function rund(B: Feld, sitze: Sitz[], fest: string | null): Plan {
  const { w: W, h: H } = B, n = Math.max(1, sitze.length), flach = H < 430, tag = Math.min(W, H) < 330 ? 11 : 14, dreh = n === 2 && flach && W > H ? 0.75 : 0, luft = Math.min(W, H) < 430 ? 8 : 14;
  const bau = (d: number, ich: number): { bahn: P2[]; a: number; b: number; cx: number; cy: number } => {
    const oben = n === 1 || dreh ? 22 : d + LUFT, unten = dreh ? 22 : (n > 2 ? d : ich) + LUFT + tag, seite = dreh ? 0 : n > 2 ? d + LUFT : UEBER;
    const li = dreh ? d + LUFT + 4 : seite + 4, re = dreh ? ich + LUFT + 4 : seite + 4, a = Math.min((W - li - re) / 2, n > 2 ? 620 : 500), b = Math.min((H - oben - unten - 8) / 2, n > 2 ? 330 : 260), frei = H - oben - unten - 8 - 2 * b;
    const cx = B.x + (dreh ? li + (W - li - re) / 2 : W / 2), cy = B.y + 4 + oben + frei / 2 + b;
    return { bahn: oval(cx, cy, Math.max(10, a), Math.max(10, b)), a, b, cx, cy };
  };
  const groesse = (d: number) => n === 1 ? d : n === 2 ? klemm(d * 0.44, Math.min(64, d), 130) : d * 0.88;
  const setze = (d: number, eben: boolean): { g: ReturnType<typeof bau>; l: Platz[] | null } => {
    const ich = groesse(d), g = bau(d, ich), roh = sitze.map((s, i) => sitzt(g.bahn, s.id, mod((eben ? i / n : s.f) + dreh), i ? d : ich, tag));
    return { g, l: ruecken(g.bahn, roh, eben ? null : fest, luft) };
  };
  let d = n === 1 ? klemm(Math.min(W * 0.44, H * 0.34), 60, 210) : n === 2 ? klemm(Math.min(W * 0.6, H * (dreh ? 0.56 : 0.41)), 60, DECKEL[2]!) : 0;
  if (n > 2) { let lo = 24, hi = klemm(Math.min(W * 0.285, H * 0.29), 26, DECKEL[Math.min(8, n)]!); const geht = (x: number) => { const s = setze(x, true); return !!s.l && s.g.a > 24 && s.g.b > 24; }; if (geht(hi)) lo = hi; else for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; if (geht(m)) lo = m; else hi = m; } d = lo; }
  let s = setze(d, false); if (!s.l) s = setze(d, true);
  const { bahn, a, b, cx, cy } = s.g, l = s.l ?? sitze.map((x, i) => sitzt(bahn, x.id, i / n + dreh, d, tag));
  /* Hat jemand den Platz gewechselt, bleibt unten oder oben etwas frei: alles zusammen wieder in die Mitte rücken */
  const o0 = Math.min(cy - b - UEBER, ...l.map((p) => p.y - p.d / 2)), u0 = Math.max(cy + b + UEBER + 6, ...l.map((p) => p.y + p.d / 2 + p.tag)), dy = n > 2 && o0 > B.y - 1 && u0 < B.y + H + 1 ? B.y + (H - (u0 - o0)) / 2 - o0 : 0; if (Math.abs(dy) > 1) { for (const p of [...bahn, ...l]) p.y += dy; } const my = cy + (Math.abs(dy) > 1 ? dy : 0);
  const [fa, fb] = a > b ? [0.62, 0.88] : [0.88, 0.62], ia = Math.max(20, a - 14) * fa, ib = Math.max(20, b - 12) * fb;
  return { W, H, bahn, platte: { x: cx - a - UEBER, y: my - b - UEBER, w: 2 * (a + UEBER), h: 2 * (b + UEBER), r: 0 }, mitte: { x: cx - ia, y: my - ib, w: 2 * ia, h: 2 * ib }, plaetze: ordnung(sitze, l), schirm: null, ablage: null, dreh };
}
const ordnung = (s: Sitz[], l: Platz[]): Platz[] => s.map((x) => l.find((p) => p.id === x.id)!);

/* ---------- Bildschirm auf dem Tisch ----------
   So groß wie möglich; die Gesichter rücken an die Seiten, die am wenigsten kosten, und werden so groß, wie es ohne Verlust geht. */
type Seiten = [links: number, oben: number, rechts: number, unten: number];
function mitSchirm(B: Feld, sitze: Sitz[], r: number, ablage: boolean): Plan {
  const { w: W, h: H } = B, n = sitze.length, eng = Math.min(W, H) < 430, tag = eng ? 11 : 14, rand = eng ? 14 : 18, luft = eng ? 6 : 12, fuss = 26, zh = ablage ? (eng ? 50 : 60) : 0, klein = Math.min(eng ? 50 : 84, 260 / n + 30);
  const h2 = Math.ceil(n / 2), wahl: Seiten[] = n < 2 ? [[0, 0, 1, 0], [0, 0, 0, 1]] : [[n - h2, 0, h2, 0], [0, 0, n, 0], [0, h2, 0, n - h2], [0, n, 0, 0]];
  const mess = ([li, ob, re, un]: Seiten, d: number) => {
    const rx = (k: number) => k ? d + LUFT + 4 : eng ? 5 : 16, ry = (k: number, t: number) => k ? d + LUFT + 4 + t : eng ? (t ? 14 : 10) : 16;
    const spalte = Math.max(li, re) * (d + tag + luft) - luft + 8, zeile = Math.max(ob, un) * (d + luft) - luft + 8; if (spalte > H || zeile > W) return null;
    const bw = W - rx(li) - rx(re) - 2 * rand, bh = H - ry(ob, 0) - ry(un, tag) - 2 * rand - fuss - zh, w = Math.min(bw, bh * r); return w > 40 ? { w, h: w / r, L: rx(li), O: ry(ob, 0), R: rx(re), U: ry(un, tag) } : null;
  };
  let best: Seiten = wahl[0]!, d = 0, fl = 0;
  for (let k = klein; !fl && k > 20; k *= 0.85) for (const s of wahl) { const m = mess(s, k); if (m && m.w * m.h > fl * 1.04) { fl = m.w * m.h; best = s; d = k; } }
  for (let x = d; x <= (eng ? 128 : 156); x += 2) { const m = mess(best, x); if (!m || m.w * m.h < fl * 0.93) break; d = x; }
  const m = mess(best, d) ?? { w: W * 0.5, h: W * 0.5 / r, L: 5, O: 10, R: 5, U: 14 }, [li, ob, re, un] = best;
  const cx = B.x + m.L + (W - m.L - m.R) / 2, ih = m.h + fuss + zh, cy = B.y + m.O + (H - m.O - m.U) / 2, rund = eng ? 16 : 26;
  const l: P2[] = [], reihe = (k: number, i: number, schritt: number) => (i - (k - 1) / 2) * schritt;
  /* Uhrzeigersinn: links von unten nach oben, oben, rechts von oben nach unten, unten von rechts nach links; man selbst sitzt am Schluss */
  const sy = (k: number) => Math.min((H - 8 - d - tag) / Math.max(1, k - 1), (d + tag + luft) * 1.35), sx = (k: number) => Math.min((W - 8 - d) / Math.max(1, k - 1), (d + luft) * 1.5);
  const my = (k: number) => klemm(cy - tag / 2, B.y + 4 + d / 2 + (k - 1) / 2 * sy(k), B.y + H - 4 - d / 2 - tag - (k - 1) / 2 * sy(k)), mx = B.x + W / 2;
  /* hochkant gezeigt: der Tisch reicht trotzdem so weit wie die Reihe daran */
  const a = Math.max(m.w / 2 + rand, Math.min((Math.max(ob, un) - 1) / 2 * sx(Math.max(ob, un)) + rund, W / 2 - 5)), b = Math.max(ih / 2 + rand, Math.min((Math.max(li, re) - 1) / 2 * sy(Math.max(li, re)) + rund + tag / 2, H / 2 - 5));
  /* wer außen sitzt, sitzt noch am geraden Stück, nicht schon in der Rundung */
  const halb = Math.max(ob, un) > 1 ? a - (Math.max(ob, un) - 1) / 2 * sx(Math.max(ob, un)) - 8 : rund, R = d / 2 + LUFT, bahn = ecke(cx, cy, a, b, klemm(halb, 6, rund));
  for (let i = 0; i < li; i++) l.push({ x: cx - a - R, y: my(li) - reihe(li, i, sy(li)) });
  for (let i = 0; i < ob; i++) l.push({ x: mx + reihe(ob, i, sx(ob)), y: cy - b - R });
  for (let i = 0; i < re; i++) l.push({ x: cx + a + R, y: my(re) + reihe(re, i, sy(re)) });
  for (let i = 0; i < un; i++) l.push({ x: mx - reihe(un, i, sx(un)), y: cy + b + R });
  const rundum = [...sitze.slice(1).sort((p, q) => p.f - q.f), sitze[0]!].filter(Boolean);
  const pl = rundum.map((s, i): Platz => ({ id: s.id, x: l[i]!.x, y: l[i]!.y, d, tag, rang: 0, u: naechste(bahn, l[i]!.x, l[i]!.y) }));
  const x = cx - m.w / 2, y = cy - ih / 2;
  return { W, H, bahn, platte: { x: cx - a - UEBER * 0.6, y: cy - b - UEBER * 0.6, w: 2 * (a + UEBER * 0.6), h: 2 * (b + UEBER * 0.6), r: eng ? 26 : 38 }, mitte: { x, y, w: m.w, h: ih }, plaetze: ordnung(sitze, pl), schirm: { x, y, w: m.w, h: m.h + fuss }, ablage: ablage ? { x, y: y + m.h + fuss + 8, w: m.w, h: zh - 8 } : null, dreh: 0 };
}

/* ---------- Ränge ----------
   Ineinanderliegende Ringe, gerechnet in Kacheln (jede Person ist 1×1). Jeder Ring ist der vorige, um genau eine Kachel nach außen
   geschoben, die Ecken bleiben gleich rund. Deshalb können sich zwei Ringe nie berühren. Wo der Bildschirm endet, endet der Ring. */
const mass = (d: number) => { const s = klemm(d * 0.26, 10, 13); return { w: d + 7, h: d + s * 1.3 + 7, tag: s * 1.3 + 1 }; };
const fern = (a: P2, b: P2) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
/** so viele passen im Abstand s hintereinander auf ein Stück Ring */
function lauf(z: P2[], s: number, zu: boolean, max = 1e9): number[] { const out = [0]; for (let i = 1; i < z.length && out.length < max; i++) if (fern(z[i]!, z[out[out.length - 1]!]!) >= s) out.push(i); if (zu) while (out.length > 1 && fern(z[out[out.length - 1]!]!, z[0]!) < s) out.pop(); return out; }
interface Stueck { z: P2[]; zu: boolean; kann: number; rang: number }
function ringe(W: number, H: number, bw: number, bh: number, d: number, rho: number): Stueck[] {
  const k = mass(d), A = bw / 2 / k.w, B = bh / 2 / k.h, X = (W / 2 - 3) / k.w - 0.5, Y = (H / 2 - 3) / k.h - 0.5, r = Math.min(A, B) * rho, out: Stueck[] = [];
  for (let j = 0; j < 40; j++) {
    const a = A + j + 0.5, b = B + j + 0.5; if (a > X && b > Y) break;
    const z = ecke(0, 0, a, b, r + 0.001).flatMap((p, i, l) => { const q = l[(i + 1) % l.length]!; return [0, 0.25, 0.5, 0.75].map((t) => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t })); }).map((p) => ({ x: p.x, y: -p.y })); // Beginn oben Mitte
    const drin = z.map((p) => Math.abs(p.x) <= X && Math.abs(p.y) <= Y);
    if (drin.every(Boolean)) { out.push({ z, zu: true, kann: lauf(z, 1.0001, true).length, rang: j + 1 }); continue; }
    const s0 = drin.indexOf(false); let cur: P2[] = [];
    for (let i = 1; i <= z.length; i++) { const q = (s0 + i) % z.length; if (drin[q]) cur.push(z[q]!); if ((!drin[q] || i === z.length) && cur.length) { out.push({ z: cur, zu: false, kann: lauf(cur, 1.0001, false).length, rang: j + 1 }); cur = []; } }
  }
  return out;
}
/** der innerste Ring soll wirklich um den Tisch führen, nicht nur in den Ecken stehen */
function umringt(W: number, H: number, bw: number, bh: number, d: number, rho: number): boolean { const s = ringe(W, H, bw, bh, d, rho).filter((x) => x.rang === 1), k = mass(d); return s.reduce((n, x) => n + x.kann, 0) >= 0.5 * 2 * (bw / k.w + bh / k.h); }
/** m Personen gleichmäßig auf ein Stück Ring */
function verteile(s: Stueck, m: number): P2[] {
  if (m === 1 && !s.zu) return [s.z[Math.floor(s.z.length / 2)]!];
  let lo = 1.0001, hi = s.zu ? 60 : Math.max(1.0002, s.z.reduce((n, p, i) => i ? n + fern(p, s.z[i - 1]!) : 0, 0) / m); for (let i = 0; i < 26; i++) { const x = (lo + hi) / 2; if (lauf(s.z, x, s.zu).length >= m) lo = x; else hi = x; }
  const l = lauf(s.z, lo, s.zu, m), rest = s.zu ? 0 : Math.floor((s.z.length - 1 - l[l.length - 1]!) / 2), geschoben = l.map((i) => s.z[i + rest]!);
  return geschoben.every((p, i) => !i || fern(p, geschoben[i - 1]!) >= 1) ? geschoben : l.map((i) => s.z[i]!);
}
const merk = new Map<string, { bw: number; bh: number; d: number; rho: number }>();
function saal(o: Wunsch): Plan {
  const { W, H, sitze } = o, raenge = o.raenge!, m = raenge.length, key = [W, H, sitze.length, m, o.schirm ? o.schirm.toFixed(2) : 0, !!o.ablage].join();
  const tisch = (bw: number, bh: number) => { const B = { x: (W - bw) / 2, y: (H - bh) / 2, w: bw, h: bh }; return o.schirm ? mitSchirm(B, sitze, o.schirm, !!o.ablage) : rund(B, sitze, o.fest ?? null); };
  let best = merk.get(key);
  if (!best) {
    let wert = -1;
    for (const fx of [1, 0.9, 0.8, 0.7, 0.62, 0.55, 0.48, 0.42]) for (const fy of [1, 0.9, 0.8, 0.72, 0.64, 0.56, 0.5, 0.44, 0.38]) {
      if (fx > 0.85 && fy > 0.85) continue; const bw = W * fx, bh = H * fy; if (bw < 200 || bh < 170) continue;
      for (const rho of [0.7, 0.2]) {
        const kann = (d: number) => ringe(W, H, bw, bh, d, rho).reduce((s, x) => s + x.kann, 0) >= m; let lo = 14, hi = 92; if (!kann(lo)) continue;
        if (kann(hi)) lo = hi; else for (let i = 0; i < 7; i++) { const x = (lo + hi) / 2; if (kann(x)) lo = x; else hi = x; }
        const t = tisch(bw, bh), dt = Math.min(...t.plaetze.map((p) => p.d)), v = Math.min(lo, 64) * 2.2 + Math.min(dt, 120) * 0.8 + (t.schirm ? Math.sqrt(t.schirm.w * t.schirm.h) * 0.35 : Math.sqrt(t.mitte.w * t.mitte.h) * 0.08) - (dt < lo * 1.1 ? 200 : 0) - (umringt(W, H, bw, bh, lo, rho) ? 0 : 70) - Math.max(0, 32 - lo) * 12 - Math.max(0, 46 - dt) * 20;
        if (v <= wert) continue;
        if (setze(ringe(W, H, bw, bh, lo, rho), raenge, lo, W, H).some((p) => t.plaetze.some((q) => stossen(kachel(p), kachel(q), 2)))) continue;
        wert = v; best = { bw, bh, d: lo, rho };
      }
    }
    best ??= { bw: W * 0.55, bh: H * 0.5, d: 14, rho: 0 }; if (merk.size > 40) merk.clear(); merk.set(key, best);
  }
  const t = tisch(best.bw, best.bh);
  return { ...t, W, H, plaetze: [...t.plaetze, ...setze(ringe(W, H, best.bw, best.bh, best.d, best.rho), raenge, best.d, W, H)] };
}
/** von innen nach außen füllen; im letzten Ring sitzen alle gleichmäßig verteilt */
function setze(st: Stueck[], ids: string[], d: number, W: number, H: number): Platz[] {
  const k = mass(d), out: Platz[] = []; let i = 0;
  for (let rang = 1; i < ids.length && rang <= 40; rang++) {
    const l = st.filter((s) => s.rang === rang), kann = l.reduce((s, x) => s + x.kann, 0); if (!kann) { if (st.every((s) => s.rang < rang)) break; continue; }
    const m = Math.min(kann, ids.length - i), teil = l.map((s) => Math.floor(m * s.kann / kann)); let rest = m - teil.reduce((a, b) => a + b, 0);
    for (const j of l.map((_, j) => j).sort((a, b) => m * l[b]!.kann / kann % 1 - m * l[a]!.kann / kann % 1)) if (rest && teil[j]! < l[j]!.kann) { teil[j]!++; rest--; }
    l.forEach((s, j) => { if (teil[j]) for (const p of verteile(s, teil[j]!)) out.push({ id: ids[i++]!, x: W / 2 + p.x * k.w, y: H / 2 + p.y * k.h - k.tag / 2, d, tag: k.tag, rang, u: -1 }); });
  }
  return out;
}

/** Der ganze Plan. sitze[0] ist man selbst. */
export function ordne(o: Wunsch): Plan {
  if (o.raenge?.length) return saal(o);
  const B = { x: 0, y: 0, w: o.W, h: o.H };
  return o.schirm ? mitSchirm(B, o.sitze, o.schirm, !!o.ablage) : rund(B, o.sitze, o.fest ?? null);
}

/** Wer sitzt am Tisch, wer im Rang? Man selbst immer vorn, dazu wer zuletzt gesprochen hat oder dran ist. Wer sitzt, bleibt sitzen, bis jemand den Platz braucht. */
export function vorne(alle: string[], ich: string, zuletzt: (id: string) => number, bisher: string[], max = AM_TISCH): string[] {
  if (alle.length <= max) return alle;
  const da = bisher.filter((i) => alle.includes(i) && i !== ich).slice(0, max - 1), dazu = alle.filter((i) => i !== ich && !da.includes(i)).sort((a, b) => zuletzt(b) - zuletzt(a));
  while (da.length < max - 1 && dazu.length) da.push(dazu.shift()!);
  for (const d of dazu) { if (zuletzt(d) <= 0) break; let s = 0; da.forEach((i, j) => { if (zuletzt(i) < zuletzt(da[s]!)) s = j; }); if (zuletzt(da[s]!) < zuletzt(d)) da[s] = d; else break; }
  return [ich, ...da];
}

/* ---------- Knoten und Spule: freie Stellen auf der Bahn ---------- */
export function freieStellen(p: Plan, luft: number, auch: P2[] = [], ab = 0.02): number[] {
  const l: number[] = [];
  for (let i = 0; i < p.bahn.length; i++) {
    const u = mod(ab + i / p.bahn.length), s = stelle(p.bahn, u); if (s.x < luft || s.y < luft || s.x > p.W - luft || s.y > p.H - luft) continue;
    if (p.plaetze.some((q) => q.rang === 0 && (Math.hypot(q.x - s.x, q.y - s.y) < q.d / 2 + luft + LUFT || stossen({ x: s.x - luft, y: s.y - luft, w: 2 * luft, h: 2 * luft }, { x: q.x - q.d / 2, y: q.y + q.d / 2 - 12, w: q.d, h: q.tag + 12 })))) continue;
    if (auch.some((q) => Math.hypot(q.x - s.x, q.y - s.y) < luft + 24)) continue; l.push(u);
  }
  return l;
}

/* ---------- Vor der Tür ----------
   Ein Strich Boden: links die Tür, rechts man selbst. Der eigene Faden führt schon unter der Tür durch. */
export interface Flur { bahn: P2[]; von: number; lang: number; ich: Platz; tuer: Feld; text: number }
export function flur(W: number, H: number): Flur {
  const boden = Math.round(H * (H < 430 ? 0.56 : 0.5)), d = klemm(Math.min(W * 0.34, H * 0.34, boden - 24), 60, 220), h = Math.min(d * 1.55, boden - 10), w = h / 1.5, weit = klemm(W * 0.25, (w + d) / 4 + 24, 190), bahn = ecke(W / 2, boden + 60, W / 2 + 230, 60, 8);
  const von = naechste(bahn, W / 2 - weit, boden), ich = sitzt(bahn, '', naechste(bahn, W / 2 + weit, boden), d, 14);
  return { bahn, von, lang: mod(naechste(bahn, W + 200, boden) - von), ich, tuer: { x: W / 2 - weit - w / 2, y: boden - h, w, h }, text: boden + 34 };
}
/** Platz für die Spule (Bild: breit × hoch), möglichst nah an der Stelle `soll` und möglichst genau auf der Bahn. Zettel, Bildschirm und Menschen bleiben frei. */
export function spulenOrt(p: Plan, soll: number, breit = 36, hoch = 44, meide: Feld[] = []): { x: number; y: number; u: number } | null {
  const weg = (u: number) => Math.abs((((u - soll) % 1) + 1.5) % 1 - 0.5), zu = [...meide, ...(p.schirm ? [p.schirm] : [])]; let best: { x: number; y: number; u: number; w: number } | null = null;
  for (const raus of p.schirm ? [0, 4, 8, 12] : [0]) p.bahn.forEach((_, i) => {
    const u = i / p.bahn.length, s = stelle(p.bahn, u), x = s.x + s.nx * raus, y = s.y + s.ny * raus - 2, w = weg(u) + raus * 0.012, tast = { x: x - 22, y: y - 24, w: 44, h: 48 }; if (best && w >= best.w) return;
    if (tast.x < 0 || tast.y < 0 || tast.x + 44 > p.W || tast.y + 48 > p.H || p.plaetze.some((m) => stossen(tast, kachel(m), 2)) || zu.some((m) => stossen({ x: x - breit / 2, y: y - hoch / 2, w: breit, h: hoch }, m, 1))) return;
    best = { x: tast.x, y: tast.y, u, w };
  });
  return best;
}
