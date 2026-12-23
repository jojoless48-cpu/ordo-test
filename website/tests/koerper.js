/* Läuft in der Seite. Findet Körper einer Station, die sich wirklich durchdringen: Dreieck gegen Dreieck, nicht nur Kasten gegen Kasten.
   Jede Oberfläche wird vorher um `tol` nach innen gerückt; bloßes Berühren und Aufliegen zählt also nicht. */
window.durchdringung = function (gruppe, erlaubt = [], tol = 0.005) {
  gruppe.updateMatrixWorld(true);
  const sichtbar = (o) => { for (let p = o; p; p = p.parent) { if (!p.visible) return false; if (p === gruppe) break; } return true; };
  const wer = (m) => { for (let p = m; p && p !== gruppe; p = p.parent) if (p.name) return p.name; return '#' + m.id; };
  const K = []; gruppe.traverse((m) => {
    if (!m.isMesh || !sichtbar(m)) return; const g = m.geometry, P = g.attributes.position.array, N = g.attributes.normal.array, I = g.index.array, n = Math.min(I.length, g.drawRange.start + g.drawRange.count), e = m.matrixWorld.elements, W = new Float32Array(P.length);
    const s = Math.hypot(e[0], e[1], e[2]) || 1; if (s < 0.02) return;
    for (let i = 0; i < P.length; i += 3) { const x = P[i] - (N[i] * tol) / s, y = P[i + 1] - (N[i + 1] * tol) / s, z = P[i + 2] - (N[i + 2] * tol) / s; W[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; W[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; W[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; }
    const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const v = W[I[i] * 3 + k]; if (v < a[k]) a[k] = v; if (v > b[k]) b[k] = v; }
    if (n > 0) K.push({ wer: wer(m), W, I, n, a, b, y: a[1] });
  });
  /** Kanten von A gegen Dreiecke von B */
  const kanten = (A, B, lo, hi, punkte) => {
    const im = (K, t) => { for (let k = 0; k < 3; k++) { const x = K.W[K.I[t] * 3 + k], y = K.W[K.I[t + 1] * 3 + k], z = K.W[K.I[t + 2] * 3 + k]; if (Math.max(x, y, z) < lo[k] || Math.min(x, y, z) > hi[k]) return false; } return true; };
    const zelle = Math.max(0.06, Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 40), G = new Map(), key = (x, y, z) => x * 73856093 ^ y * 19349663 ^ z * 83492791, c = (v, k) => Math.floor((v - lo[k]) / zelle), lim = (v, k) => Math.max(0, Math.min(c(hi[k], k), v));
    const kasten = (K, ids, f) => { const l = [0, 0, 0], h = [0, 0, 0]; for (let k = 0; k < 3; k++) { let a = 1e9, b = -1e9; for (const i of ids) { const v = K.W[i * 3 + k]; a = Math.min(a, v); b = Math.max(b, v); } l[k] = lim(c(a, k), k); h[k] = lim(c(b, k), k); } for (let x = l[0]; x <= h[0]; x++) for (let y = l[1]; y <= h[1]; y++) for (let z = l[2]; z <= h[2]; z++) f(key(x, y, z)); };
    for (let t = 0; t < B.n; t += 3) if (im(B, t)) kasten(B, [B.I[t], B.I[t + 1], B.I[t + 2]], (k) => { const l = G.get(k); l ? l.push(t) : G.set(k, [t]); });
    if (!G.size) return; const gesehen = new Set();
    for (let t = 0; t < A.n; t += 3) { if (!im(A, t)) continue; for (let q = 0; q < 3; q++) {
      let i = A.I[t + q], j = A.I[t + ((q + 1) % 3)]; if (i > j) [i, j] = [j, i]; const s = i * 1048576 + j; if (gesehen.has(s)) continue; gesehen.add(s); const w = A.W, ox = w[i * 3], oy = w[i * 3 + 1], oz = w[i * 3 + 2], dx = w[j * 3] - ox, dy = w[j * 3 + 1] - oy, dz = w[j * 3 + 2] - oz, dran = new Set();
      kasten(A, [i, j], (k) => { const l = G.get(k); if (l) for (const u of l) dran.add(u); });
      for (const u of dran) { const W = B.W, a = B.I[u] * 3, b = B.I[u + 1] * 3, d = B.I[u + 2] * 3, e1x = W[b] - W[a], e1y = W[b + 1] - W[a + 1], e1z = W[b + 2] - W[a + 2], e2x = W[d] - W[a], e2y = W[d + 1] - W[a + 1], e2z = W[d + 2] - W[a + 2];
        const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-12) continue; const sx = ox - W[a], sy = oy - W[a + 1], sz = oz - W[a + 2], U = (sx * px + sy * py + sz * pz) / det; if (U < 0 || U > 1) continue;
        const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, V = (dx * qx + dy * qy + dz * qz) / det; if (V < 0 || U + V > 1) continue; const T = (e2x * qx + e2y * qy + e2z * qz) / det; if (T >= 0 && T <= 1) punkte.push([ox + dx * T, oy + dy * T, oz + dz * T]); }
    } }
  };
  const darf = (a, b) => a === b || erlaubt.some(([x, y]) => (new RegExp(`^(${x})$`).test(a) && new RegExp(`^(${y})$`).test(b)) || (new RegExp(`^(${x})$`).test(b) && new RegExp(`^(${y})$`).test(a)));
  const aus = {}; for (const k of K) if (k.y < -0.03) aus[`${k.wer} | Boden`] = +(-k.y).toFixed(2);
  for (let i = 0; i < K.length; i++) for (let j = i + 1; j < K.length; j++) {
    const A = K[i], B = K[j]; if (darf(A.wer, B.wer)) continue; const lo = [0, 1, 2].map((k) => Math.max(A.a[k], B.a[k])), hi = [0, 1, 2].map((k) => Math.min(A.b[k], B.b[k])); if (lo.some((v, k) => v >= hi[k])) continue;
    const p = []; kanten(A, B, lo, hi, p); kanten(B, A, lo, hi, p); if (!p.length) continue; const m = [0, 1, 2].map((k) => Math.max(...p.map((q) => q[k])) - Math.min(...p.map((q) => q[k]))); aus[`${A.wer} | ${B.wer}`] = +Math.hypot(...m).toFixed(2);
  }
  return aus;
};
