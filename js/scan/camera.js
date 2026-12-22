// v92: camerameetkunde voor de lijnscan: van merktekens in beeld naar brandpunt, stand en stralen. Camera: x rechts,
// y omlaag, z van de camera af. K = { f, cx, cy, k1 } (vierkante pixels, hoofdpunt in het midden, één vervormingsterm).
export const rodrigues = w => { // draaivector → matrix (rijen)
  const a = Math.hypot(...w); if (a < 1e-12) return [1, 0, 0, 0, 1, 0, 0, 0, 1]; const [x, y, z] = w.map(v => v / a), c = Math.cos(a), s = Math.sin(a), t = 1 - c;
  return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c];
};
export const mul = (A, B) => { const o = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]; return o; };
export const apply = (p, X) => { const { R, t } = p; return [R[0] * X[0] + R[1] * X[1] + R[2] * X[2] + t[0], R[3] * X[0] + R[4] * X[1] + R[5] * X[2] + t[1], R[6] * X[0] + R[7] * X[1] + R[8] * X[2] + t[2]]; };
export const unapply = (p, Y) => { const { R, t } = p, d = [Y[0] - t[0], Y[1] - t[1], Y[2] - t[2]]; return [R[0] * d[0] + R[3] * d[1] + R[6] * d[2], R[1] * d[0] + R[4] * d[1] + R[7] * d[2], R[2] * d[0] + R[5] * d[1] + R[8] * d[2]]; };
export function project(K, p, X) { const c = apply(p, X), x = c[0] / c[2], y = c[1] / c[2], d = 1 + K.k1 * (x * x + y * y); return [K.cx + K.f * x * d, K.cy + K.f * y * d]; }
// pixel → richting (x, y, 1) in cameracoördinaten, zonder lensvervorming
export function ray(K, u, v) { const xd = (u - K.cx) / K.f, yd = (v - K.cy) / K.f; let x = xd, y = yd; for (let i = 0; i < 4; i++) { const d = 1 + K.k1 * (x * x + y * y); x = xd / d; y = yd / d; } return [x, y, 1]; }

// symmetrisch stelsel oplossen (Gauss met spil)
export function solve(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) { let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; if (Math.abs(M[p][c]) < 1e-14) return null; [M[c], M[p]] = [M[p], M[c]]; for (let r = 0; r < n; r++) if (r !== c) { const k = M[r][c] / M[c][c]; if (k) for (let j = c; j <= n; j++) M[r][j] -= k * M[c][j]; } }
  return M.map((r, i) => r[n] / r[i]);
}
// Cholesky op een Float64Array (rijen achter elkaar, alleen de onderste helft telt); geeft false als het stelsel niet positief is
export function chol(A, n) { for (let j = 0; j < n; j++) { const J = j * n; let s = A[J + j]; for (let k = 0; k < j; k++) s -= A[J + k] * A[J + k]; if (!(s > 0)) return false; const d = A[J + j] = Math.sqrt(s), q = 1 / d; for (let i = j + 1; i < n; i++) { const I = i * n; let t = A[I + j]; for (let k = 0; k < j; k++) t -= A[I + k] * A[J + k]; A[I + j] = t * q; } } return true; }
export function cholSolve(L, n, b) { for (let i = 0; i < n; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= L[i * n + k] * b[k]; b[i] = s / L[i * n + i]; } for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let k = i + 1; k < n; k++) s -= L[k * n + i] * b[k]; b[i] = s / L[i * n + i]; } return b; }
// homografie van vlakke punten (X[0], X[1]) naar het beeld; u, v gecentreerd en geschaald voor de rekenprecisie
export function homography(pts, uv, K) {
  const s = K.f, A = Array.from({ length: 8 }, () => new Array(8).fill(0)), b = new Array(8).fill(0); let m = 0; for (const X of pts) m = Math.max(m, Math.abs(X[0]), Math.abs(X[1])); m ||= 1;
  for (let i = 0; i < pts.length; i++) {
    const x = pts[i][0] / m, y = pts[i][1] / m, [rx, ry] = ray(K, uv[i][0], uv[i][1]);
    for (const [row, r] of [[[x, y, 1, 0, 0, 0, -rx * x, -rx * y], rx], [[0, 0, 0, x, y, 1, -ry * x, -ry * y], ry]]) for (let j = 0; j < 8; j++) { b[j] += row[j] * r; for (let k = 0; k < 8; k++) A[j][k] += row[j] * row[k]; }
  }
  const h = solve(A, b); if (!h) return null; return [h[0] / m, h[1] / m, h[2], h[3] / m, h[4] / m, h[5], h[6] / m, h[7] / m, 1, s];
}
// stand van een vlak blad uit zijn punten: homografie → eerste schatting → kleinste kwadraten op de beeldfout
export function planarPose(K, pts, uv, start = null) {
  let p = start;
  if (!p) {
    const h = homography(pts, uv, K); if (!h) return null;
    let a = [h[0], h[3], h[6]], b = [h[1], h[4], h[7]], t = [h[2], h[5], h[8]]; let l = (Math.hypot(...a) + Math.hypot(...b)) / 2; if (t[2] / l < 0) l = -l; a = a.map(v => v / l); b = b.map(v => v / l); t = t.map(v => v / l);
    const n = v => { const q = Math.hypot(...v); return v.map(x => x / q); }, cr = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], dt = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
    a = n(a); const k = dt(a, b); b = n(b.map((v, i) => v - k * a[i])); const c = cr(a, b); p = { R: [a[0], b[0], c[0], a[1], b[1], c[1], a[2], b[2], c[2]], t };
  }
  return refinePose(K, p, pts, uv);
}
export function refinePose(K, p0, pts, uv, rounds = 12) {
  let p = p0, best = cost(K, p, pts, uv), lam = 1e-3;
  for (let it = 0; it < rounds; it++) {
    const A = Array.from({ length: 6 }, () => new Array(6).fill(0)), g = new Array(6).fill(0);
    for (let i = 0; i < pts.length; i++) {
      const X = pts[i], q = [p.R[0] * X[0] + p.R[1] * X[1] + p.R[2] * X[2], p.R[3] * X[0] + p.R[4] * X[1] + p.R[5] * X[2], p.R[6] * X[0] + p.R[7] * X[1] + p.R[8] * X[2]], c = [q[0] + p.t[0], q[1] + p.t[1], q[2] + p.t[2]], iz = 1 / c[2], x = c[0] * iz, y = c[1] * iz, r2 = x * x + y * y, d = 1 + K.k1 * r2;
      const eu = uv[i][0] - K.cx - K.f * x * d, ev = uv[i][1] - K.cy - K.f * y * d, w = 1 / Math.sqrt(1 + (eu * eu + ev * ev) / 4); // zachte begrenzing: één slecht hoekpunt trekt de stand niet scheef
      const ux = K.f * (d + 2 * K.k1 * x * x), uy = K.f * 2 * K.k1 * x * y, vy = K.f * (d + 2 * K.k1 * y * y); // d(u,v)/d(x,y)
      const dX = [[0, q[2], -q[1]], [-q[2], 0, q[0]], [q[1], -q[0], 0]]; // ∂c/∂ω = −[q]× → per kolom hieronder
      const J = k => { const dc = k < 3 ? [dX[0][k] * -1 * -1, dX[1][k], dX[2][k]] : [k === 3 ? 1 : 0, k === 4 ? 1 : 0, k === 5 ? 1 : 0]; const dx = (dc[0] - x * dc[2]) * iz, dy = (dc[1] - y * dc[2]) * iz; return [ux * dx + uy * dy, uy * dx + vy * dy]; };
      const j = [0, 1, 2, 3, 4, 5].map(J); for (let a = 0; a < 6; a++) { g[a] += w * (j[a][0] * eu + j[a][1] * ev); for (let b = a; b < 6; b++) A[a][b] += w * (j[a][0] * j[b][0] + j[a][1] * j[b][1]); }
    }
    for (let a = 0; a < 6; a++) for (let b = 0; b < a; b++) A[a][b] = A[b][a];
    let ok = false;
    for (let tr = 0; tr < 6 && !ok; tr++) { const s = solve(A.map((r, i) => r.map((v, j) => i === j ? v * (1 + lam) + 1e-12 : v)), g); if (!s) { lam *= 10; continue; } const q = { R: mul(rodrigues([s[0], s[1], s[2]]), p.R), t: [p.t[0] + s[3], p.t[1] + s[4], p.t[2] + s[5]] }, c = cost(K, q, pts, uv); if (c < best) { const gain = best - c; p = q; best = c; lam = Math.max(1e-9, lam / 10); ok = true; if (gain < 1e-9 * best) it = rounds; } else lam *= 10; }
    if (!ok) break;
  }
  return { ...p, rms: Math.sqrt(best / pts.length) };
}
function cost(K, p, pts, uv) { let s = 0; for (let i = 0; i < pts.length; i++) { const [u, v] = project(K, p, pts[i]), e = (u - uv[i][0]) ** 2 + (v - uv[i][1]) ** 2; s += 8 * (Math.sqrt(1 + e / 4) - 1); } return s; }

// Brandpunt en vervorming uit een aantal beelden met schijf én wand (twee vlakken met een hoek ertussen leggen het brandpunt
// vast). views: [{ disc: { pts, uv }, wall: { pts, uv } }]
export function calibrate(views, w, h) {
  const sheets = views.flatMap(v => [v.disc, v.wall].filter(s => s && s.pts.length >= 8)); if (sheets.length < 2) return null;
  let K = { f: 0.8 * Math.max(w, h), cx: w / 2, cy: h / 2, k1: 0 };
  // startwaarde: h1 ⟂ h2 en |h1| = |h2| voor elke homografie → 1/f² in de kleinste kwadraten
  let aa = 0, ab = 0; const unit = { f: 1000, cx: w / 2, cy: h / 2, k1: 0 };
  for (const s of sheets) { const H = homography(s.pts, s.uv, unit); if (!H) continue; const n = Math.hypot(H[0], H[3]) * Math.hypot(H[1], H[4]) || 1; for (const [a, b] of [[(H[0] * H[1] + H[3] * H[4]) / n, H[6] * H[7] / n], [(H[0] ** 2 + H[3] ** 2 - H[1] ** 2 - H[4] ** 2) / n, (H[6] ** 2 - H[7] ** 2) / n]]) { aa += a * a; ab -= a * b; } }
  const k = ab / aa; if (k > 0) { const f = 1000 / Math.sqrt(k); if (f > 0.4 * Math.max(w, h) && f < 4 * Math.max(w, h)) K.f = f; }
  const poses = sheets.map(() => null), total = (f, k1, it = 4) => { const Q = { ...K, f, k1 }; let s = 0, n = 0; sheets.forEach((sh, i) => { const p = poses[i] ? refinePose(Q, poses[i], sh.pts, sh.uv, it) : planarPose(Q, sh.pts, sh.uv); if (!p) return; poses[i] = p; s += p.rms ** 2 * sh.pts.length; n += sh.pts.length; }); return s / Math.max(1, n); };
  // brandpunt en k1 om de beurt, met steeds kleinere stappen (parabool door drie punten)
  let f = K.f, k1 = 0, sf = f * 0.04, sk = 0.04, c = total(f, k1, 10);
  for (let r = 0; r < 14; r++) for (const which of [0, 1]) {
    const st = which ? sk : sf, a = which ? total(f, k1 - st) : total(f - st, k1), b = which ? total(f, k1 + st) : total(f + st, k1), den = a + b - 2 * c; let d = den > 0 ? st * (a - b) / (2 * den) : a < b ? -st : st; d = Math.max(-2 * st, Math.min(2 * st, d));
    const nc = which ? total(f, k1 + d) : total(f + d, k1); if (nc < c) { if (which) k1 += d; else f += d; c = nc; } if (which) sk = Math.max(1e-4, sk * 0.6); else sf = Math.max(f * 1e-5, sf * 0.6);
  }
  K = { ...K, f, k1 }; return { K, rms: Math.sqrt(c), sheets: sheets.length };
}
