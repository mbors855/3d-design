// v95: camerastanden uit gevolgde punten, zonder scanblad. Twee beelden met genoeg verschil in kijkrichting leggen het begin
// vast, daarna komt er steeds een beeld bij; tussendoor en aan het eind worden alle standen, punten en het brandpunt samen
// vereffend (bundle adjustment). De maat is hier nog vrij: die komt van het scanblad of van één gemeten afstand.
import { rodrigues, mul, chol, cholSolve, ray, refinePose } from './camera.js';

// De som: camera's (R, t), punten X en waarnemingen (camera, punt, u, v), op volgorde van punt.
// oq = gewicht per waarneming (1 = gewoon). Werkt S bij en geeft de fout in pixels (wortel van het gemiddelde kwadraat, zachte begrenzing bij `soft` pixels).
export function bundle(S, { free = null, lens = 1, rounds = 20, soft = 1, hold = null, stop = 1e-5 } = {}) {
  const { K, R, t, X, oc, op, ou, ov, nc, np } = S, n = oc.length, col = new Int32Array(nc).fill(-1); let N = 0; for (let c = 0; c < nc; c++) if (S.on[c] && (!free || free[c])) { col[c] = N; N += 6; } const kf = lens > 0 ? N++ : -1, kk = lens > 1 ? N++ : -1;
  const A = new Float64Array(N * N), g = new Float64Array(N), W = new Float64Array(n * 18), V = new Float64Array(np * 6), gp = new Float64Array(np * 3), Wk = new Float64Array(np * 6), Y = new Float64Array(18), first = S.first, fix = S.fixed; // fixed: punten die vastliggen (scanblad)
  const gw = S.oq ?? new Float64Array(n).fill(1), s2 = 1 / (soft * soft), cost = (R, t, X, f, k1) => { let s = 0; for (let i = 0; i < n; i++) { const c = oc[i]; if (!S.on[c]) continue; const r = c * 9, u = c * 3, p = op[i] * 3, a = X[p], b = X[p + 1], d = X[p + 2], z = R[r + 6] * a + R[r + 7] * b + R[r + 8] * d + t[u + 2]; if (!(z > 1e-6)) { s += 1e4; continue; } const x = (R[r] * a + R[r + 1] * b + R[r + 2] * d + t[u]) / z, y = (R[r + 3] * a + R[r + 4] * b + R[r + 5] * d + t[u + 1]) / z, q = f * (1 + k1 * (x * x + y * y)), eu = ou[i] - K.cx - x * q, ev = ov[i] - K.cy - y * q; s += 2 * (Math.sqrt(1 + (eu * eu + ev * ev) * s2 * gw[i]) - 1); } return s; };
  let best = cost(R, t, X, K.f, K.k1), lam = 1e-4, used = 0; for (let i = 0; i < n; i++) if (S.on[oc[i]]) used++;
  for (let it = 0; it < rounds; it++) {
    A.fill(0); g.fill(0); W.fill(0); V.fill(0); gp.fill(0); Wk.fill(0); const f = K.f, k1 = K.k1;
    for (let i = 0; i < n; i++) {
      const c = oc[i]; if (!S.on[c]) continue; const r = c * 9, ti = c * 3, pi = op[i], p = pi * 3, a = X[p], b = X[p + 1], d = X[p + 2], r0 = R[r], r1 = R[r + 1], r2 = R[r + 2], r3 = R[r + 3], r4 = R[r + 4], r5 = R[r + 5], r6 = R[r + 6], r7 = R[r + 7], r8 = R[r + 8];
      const q0 = r0 * a + r1 * b + r2 * d, q1 = r3 * a + r4 * b + r5 * d, q2 = r6 * a + r7 * b + r8 * d, cz = q2 + t[ti + 2]; if (!(cz > 1e-6)) continue; const iz = 1 / cz, x = (q0 + t[ti]) * iz, y = (q1 + t[ti + 1]) * iz, rr = x * x + y * y, dd = 1 + k1 * rr, eu = ou[i] - K.cx - f * x * dd, ev = ov[i] - K.cy - f * y * dd, w = gw[i] / Math.sqrt(1 + (eu * eu + ev * ev) * s2 * gw[i]);
      const ux = f * (dd + 2 * k1 * x * x) * iz, uy = f * 2 * k1 * x * y * iz, vy = f * (dd + 2 * k1 * y * y) * iz, u2 = -(ux * x + uy * y), v2 = -(uy * x + vy * y); // afgeleide van (u, v) naar het punt in cameracoördinaten
      const ju = J6, jv = J7; ju[0] = -uy * q2 + u2 * q1; ju[1] = ux * q2 - u2 * q0; ju[2] = -ux * q1 + uy * q0; ju[3] = ux; ju[4] = uy; ju[5] = u2; jv[0] = -vy * q2 + v2 * q1; jv[1] = uy * q2 - v2 * q0; jv[2] = -uy * q1 + vy * q0; jv[3] = uy; jv[4] = vy; jv[5] = v2;
      const a0 = ux * r0 + uy * r3 + u2 * r6, a1 = ux * r1 + uy * r4 + u2 * r7, a2 = ux * r2 + uy * r5 + u2 * r8, b0 = uy * r0 + vy * r3 + v2 * r6, b1 = uy * r1 + vy * r4 + v2 * r7, b2 = uy * r2 + vy * r5 + v2 * r8, cf = col[c], solid = fix?.[pi], fu = f * x * dd, fv = f * y * dd, hu = f * x * rr, hv = f * y * rr;
      if (cf >= 0) { for (let u = 0; u < 6; u++) { const U = w * ju[u], Vv = w * jv[u], row = (cf + u) * N + cf; g[cf + u] += U * eu + Vv * ev; for (let v = 0; v <= u; v++) A[row + v] += U * ju[v] + Vv * jv[v]; if (!solid) { const o = i * 18 + u * 3; W[o] = U * a0 + Vv * b0; W[o + 1] = U * a1 + Vv * b1; W[o + 2] = U * a2 + Vv * b2; } if (kf >= 0) A[kf * N + cf + u] += U * fu + Vv * fv; if (kk >= 0) A[kk * N + cf + u] += U * hu + Vv * hv; } }
      if (!solid) { const o = pi * 6; V[o] += w * (a0 * a0 + b0 * b0); V[o + 1] += w * (a0 * a1 + b0 * b1); V[o + 2] += w * (a0 * a2 + b0 * b2); V[o + 3] += w * (a1 * a1 + b1 * b1); V[o + 4] += w * (a1 * a2 + b1 * b2); V[o + 5] += w * (a2 * a2 + b2 * b2); gp[p] += w * (a0 * eu + b0 * ev); gp[p + 1] += w * (a1 * eu + b1 * ev); gp[p + 2] += w * (a2 * eu + b2 * ev); if (kf >= 0) { Wk[o] += w * (fu * a0 + fv * b0); Wk[o + 1] += w * (fu * a1 + fv * b1); Wk[o + 2] += w * (fu * a2 + fv * b2); } if (kk >= 0) { Wk[o + 3] += w * (hu * a0 + hv * b0); Wk[o + 4] += w * (hu * a1 + hv * b1); Wk[o + 5] += w * (hu * a2 + hv * b2); } }
      if (kf >= 0) { A[kf * N + kf] += w * (fu * fu + fv * fv); g[kf] += w * (fu * eu + fv * ev); } if (kk >= 0) { A[kk * N + kk] += w * (hu * hu + hv * hv); A[kk * N + kf] += w * (hu * fu + hv * fv); g[kk] += w * (hu * eu + hv * ev); }
    }
    let better = false;
    for (let tr = 0; tr < 7 && !better; tr++) {
      const M = A.slice(), b = g.slice(), Vi = new Float64Array(np * 6); for (let i = 0; i < N; i++) M[i * N + i] = M[i * N + i] * (1 + lam) + 1e-9; if (hold != null && col[hold[0]] >= 0) { const h = col[hold[0]] + 3 + hold[1]; M[h * N + h] += 1e15; }
      for (let p = 0; p < np; p++) {
        if (fix?.[p]) continue; const o = p * 6, a = V[o] * (1 + lam) + 1e-12, b1 = V[o + 1], c = V[o + 2], d = V[o + 3] * (1 + lam) + 1e-12, e = V[o + 4], h = V[o + 5] * (1 + lam) + 1e-12, c0 = d * h - e * e, c1 = c * e - b1 * h, c2 = b1 * e - c * d, D = a * c0 + b1 * c1 + c * c2; if (!(Math.abs(D) > 1e-300)) continue; const iD = 1 / D, v0 = c0 * iD, v1 = c1 * iD, v2 = c2 * iD, v3 = (a * h - c * c) * iD, v4 = (b1 * c - a * e) * iD, v5 = (a * d - b1 * b1) * iD; Vi[o] = v0; Vi[o + 1] = v1; Vi[o + 2] = v2; Vi[o + 3] = v3; Vi[o + 4] = v4; Vi[o + 5] = v5;
        const G0 = gp[p * 3], G1 = gp[p * 3 + 1], G2 = gp[p * 3 + 2], s = first[p], q = first[p + 1];
        for (let i = s; i < q; i++) {
          const ci = col[oc[i]]; if (ci < 0) continue; for (let u = 0; u < 6; u++) { const w0 = W[i * 18 + u * 3], w1 = W[i * 18 + u * 3 + 1], w2 = W[i * 18 + u * 3 + 2], y0 = Y[u * 3] = w0 * v0 + w1 * v1 + w2 * v2, y1 = Y[u * 3 + 1] = w0 * v1 + w1 * v3 + w2 * v4, y2 = Y[u * 3 + 2] = w0 * v2 + w1 * v4 + w2 * v5; b[ci + u] -= y0 * G0 + y1 * G1 + y2 * G2; if (kf >= 0) M[kf * N + ci + u] -= y0 * Wk[o] + y1 * Wk[o + 1] + y2 * Wk[o + 2]; if (kk >= 0) M[kk * N + ci + u] -= y0 * Wk[o + 3] + y1 * Wk[o + 4] + y2 * Wk[o + 5]; }
          for (let j = s; j < q; j++) { const cj = col[oc[j]]; if (cj < 0 || cj > ci) continue; for (let u = 0; u < 6; u++) { const y0 = Y[u * 3], y1 = Y[u * 3 + 1], y2 = Y[u * 3 + 2], row = (ci + u) * N + cj; for (let v = 0, z = j * 18; v < 6; v++, z += 3) M[row + v] -= y0 * W[z] + y1 * W[z + 1] + y2 * W[z + 2]; } }
        }
        for (const [k, z] of [[kf, 0], [kk, 3]]) { if (k < 0) continue; const w0 = Wk[o + z], w1 = Wk[o + z + 1], w2 = Wk[o + z + 2], y0 = w0 * v0 + w1 * v1 + w2 * v2, y1 = w0 * v1 + w1 * v3 + w2 * v4, y2 = w0 * v2 + w1 * v4 + w2 * v5; b[k] -= y0 * G0 + y1 * G1 + y2 * G2; M[k * N + k] -= y0 * w0 + y1 * w1 + y2 * w2; if (k === kk && kf >= 0) M[kk * N + kf] -= y0 * Wk[o] + y1 * Wk[o + 1] + y2 * Wk[o + 2]; }
      }
      if (!chol(M, N)) { lam = Math.max(1e-8, lam * 10); continue; } cholSolve(M, N, b);
      const R2 = R.slice(), t2 = t.slice(), X2 = X.slice(), f2 = kf >= 0 ? K.f * (1 + b[kf]) : K.f, k2 = kk >= 0 ? K.k1 + b[kk] : K.k1; for (let c = 0; c < nc; c++) { const q = col[c]; if (q < 0) continue; const m = mul(rodrigues([b[q], b[q + 1], b[q + 2]]), R.subarray(c * 9, c * 9 + 9)); for (let k = 0; k < 9; k++) R2[c * 9 + k] = m[k]; for (let k = 0; k < 3; k++) t2[c * 3 + k] += b[q + 3 + k]; }
      for (let p = 0; p < np; p++) { if (fix?.[p]) continue; const o = p * 6; let a = gp[p * 3], d = gp[p * 3 + 1], e = gp[p * 3 + 2]; for (let i = first[p]; i < first[p + 1]; i++) { const ci = col[oc[i]]; if (ci < 0) continue; for (let u = 0; u < 6; u++) { const z = i * 18 + u * 3, v = b[ci + u]; a -= W[z] * v; d -= W[z + 1] * v; e -= W[z + 2] * v; } } if (kf >= 0) { a -= Wk[o] * b[kf]; d -= Wk[o + 1] * b[kf]; e -= Wk[o + 2] * b[kf]; } if (kk >= 0) { a -= Wk[o + 3] * b[kk]; d -= Wk[o + 4] * b[kk]; e -= Wk[o + 5] * b[kk]; } X2[p * 3] += Vi[o] * a + Vi[o + 1] * d + Vi[o + 2] * e; X2[p * 3 + 1] += Vi[o + 1] * a + Vi[o + 3] * d + Vi[o + 4] * e; X2[p * 3 + 2] += Vi[o + 2] * a + Vi[o + 4] * d + Vi[o + 5] * e; }
      const c2 = cost(R2, t2, X2, f2, k2); if (c2 < best) { const gain = best - c2; best = c2; R.set(R2); t.set(t2); X.set(X2); K.f = f2; K.k1 = k2; lam = Math.max(1e-10, lam / 8); better = true; if (gain < stop * best) it = rounds; } else lam = Math.max(1e-8, lam * 8);
    }
    if (!better) break;
  }
  S.cost = best; return rms(S);
}
const J6 = new Float64Array(6), J7 = new Float64Array(6);

// fout per waarneming (pixels); e krijgt ze allemaal. Geeft de wortel van het gemiddelde kwadraat.
export function rms(S, e = null) { const { K, R, t, X, oc, op, ou, ov } = S; let s = 0, m = 0; for (let i = 0; i < oc.length; i++) { const c = oc[i]; if (!S.on[c]) { if (e) e[i] = NaN; continue; } const r = c * 9, p = op[i] * 3, a = X[p], b = X[p + 1], d = X[p + 2], z = R[r + 6] * a + R[r + 7] * b + R[r + 8] * d + t[c * 3 + 2], x = (R[r] * a + R[r + 1] * b + R[r + 2] * d + t[c * 3]) / z, y = (R[r + 3] * a + R[r + 4] * b + R[r + 5] * d + t[c * 3 + 1]) / z, q = K.f * (1 + K.k1 * (x * x + y * y)), v = z > 0 ? (ou[i] - K.cx - x * q) ** 2 + (ov[i] - K.cy - y * q) ** 2 : 1e6; if (e) e[i] = Math.sqrt(v); s += v; m++; } return Math.sqrt(s / Math.max(1, m)); }

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
export const centre = p => { const { R, t } = p; return [-(R[0] * t[0] + R[3] * t[1] + R[6] * t[2]), -(R[1] * t[0] + R[4] * t[1] + R[7] * t[2]), -(R[2] * t[0] + R[5] * t[1] + R[8] * t[2])]; };
// Punt uit zijn stralen: eerst het dichtst bij alle stralen, dan op de beeldfout. views: [{ p: {R,t}, u, v }]
// geeft { X, err (grootste beeldfout), angle (grootste hoek tussen twee stralen, graden) }
export function spot(K, views) {
  const A = [0, 0, 0, 0, 0, 0], b = [0, 0, 0], D = []; for (const v of views) { const q = ray(K, v.u, v.v), R = v.p.R, d = unit([R[0] * q[0] + R[3] * q[1] + R[6], R[1] * q[0] + R[4] * q[1] + R[7], R[2] * q[0] + R[5] * q[1] + R[8]]), C = v.c ?? centre(v.p); D.push(d); const m = [1 - d[0] * d[0], -d[0] * d[1], -d[0] * d[2], 1 - d[1] * d[1], -d[1] * d[2], 1 - d[2] * d[2]]; for (let k = 0; k < 6; k++) A[k] += m[k]; b[0] += m[0] * C[0] + m[1] * C[1] + m[2] * C[2]; b[1] += m[1] * C[0] + m[3] * C[1] + m[4] * C[2]; b[2] += m[2] * C[0] + m[4] * C[1] + m[5] * C[2]; }
  let cosA = 1; for (let i = 0; i < D.length; i++) for (let j = i + 1; j < D.length; j++) cosA = Math.min(cosA, dot(D[i], D[j])); const X = sym3(A, b); if (!X) return null;
  let err = 0; for (let it = 0; it <= 4; it++) {
    const H = [0, 0, 0, 0, 0, 0], g = [0, 0, 0]; err = 0;
    for (const v of views) { const { R, t } = v.p, c0 = R[0] * X[0] + R[1] * X[1] + R[2] * X[2] + t[0], c1 = R[3] * X[0] + R[4] * X[1] + R[5] * X[2] + t[1], c2 = R[6] * X[0] + R[7] * X[1] + R[8] * X[2] + t[2]; if (!(c2 > 1e-9)) return null; const iz = 1 / c2, x = c0 * iz, y = c1 * iz, d = 1 + K.k1 * (x * x + y * y), eu = v.u - K.cx - K.f * x * d, ev = v.v - K.cy - K.f * y * d, e2 = eu * eu + ev * ev, w = 1 / Math.sqrt(1 + e2), s = K.f * d * iz; if (e2 > err) err = e2; const a = [s * (R[0] - x * R[6]), s * (R[1] - x * R[7]), s * (R[2] - x * R[8])], e = [s * (R[3] - y * R[6]), s * (R[4] - y * R[7]), s * (R[5] - y * R[8])]; H[0] += w * (a[0] * a[0] + e[0] * e[0]); H[1] += w * (a[0] * a[1] + e[0] * e[1]); H[2] += w * (a[0] * a[2] + e[0] * e[2]); H[3] += w * (a[1] * a[1] + e[1] * e[1]); H[4] += w * (a[1] * a[2] + e[1] * e[2]); H[5] += w * (a[2] * a[2] + e[2] * e[2]); for (let k = 0; k < 3; k++) g[k] += w * (a[k] * eu + e[k] * ev); }
    if (it === 4) break; const s = sym3(H, g); if (!s) return null; for (let k = 0; k < 3; k++) X[k] += s[k];
  }
  return { X, err: Math.sqrt(err), angle: Math.acos(Math.min(1, cosA)) * 180 / Math.PI };
}
function sym3(A, b) { const [a, c, d, e, f, h] = A, c0 = e * h - f * f, c1 = d * f - c * h, c2 = c * f - d * e, D = a * c0 + c * c1 + d * c2; if (!(Math.abs(D) > 1e-14 * (a + e + h) ** 3)) return null; return [(c0 * b[0] + c1 * b[1] + c2 * b[2]) / D, (c1 * b[0] + (a * h - d * d) * b[1] + (c * d - a * f) * b[2]) / D, (c2 * b[0] + (c * d - a * f) * b[1] + (a * e - c * c) * b[2]) / D]; }

// Stand van beeld 2 ten opzichte van beeld 1 uit overeenkomstige punten (uv1, uv2), brandpunt ongeveer bekend. Vanuit veel
// beginrichtingen de afstand tot de epipolaire lijn zo klein mogelijk maken; geeft de beste paar verschillende oplossingen.
export function twoView(K, a, b, { keep = 3 } = {}) {
  const n = a.length, P = new Float64Array(n * 4); for (let i = 0; i < n; i++) { const p = ray(K, a[i][0], a[i][1]), q = ray(K, b[i][0], b[i][1]); P[i * 4] = p[0]; P[i * 4 + 1] = p[1]; P[i * 4 + 2] = q[0]; P[i * 4 + 3] = q[1]; }
  const sig = 1 / K.f, dirs = []; for (let k = 0; k < 24; k++) { const z = (k + 0.5) / 24, ph = k * 2.39996, s = Math.sqrt(1 - z * z); dirs.push([s * Math.cos(ph), s * Math.sin(ph), z]); }
  const score = (R, T, st, H, g) => { // fout, en eventueel het stelsel voor een stap (3 draaiing, 2 richting)
    const E = [T[1] * R[6] - T[2] * R[3], T[1] * R[7] - T[2] * R[4], T[1] * R[8] - T[2] * R[5], T[2] * R[0] - T[0] * R[6], T[2] * R[1] - T[0] * R[7], T[2] * R[2] - T[0] * R[8], T[0] * R[3] - T[1] * R[0], T[0] * R[4] - T[1] * R[1], T[0] * R[5] - T[1] * R[2]]; let sum = 0, t1, t2; if (H) { H.fill(0); g.fill(0); t1 = unit(Math.abs(T[0]) < 0.8 ? [0, T[2], -T[1]] : [-T[2], 0, T[0]]); t2 = cross(T, t1); }
    for (let i = 0; i < n; i += st) {
      const x = P[i * 4], y = P[i * 4 + 1], u = P[i * 4 + 2], v = P[i * 4 + 3], l0 = E[0] * x + E[1] * y + E[2], l1 = E[3] * x + E[4] * y + E[5], l2 = E[6] * x + E[7] * y + E[8], m0 = E[0] * u + E[3] * v + E[6], m1 = E[1] * u + E[4] * v + E[7], r = u * l0 + v * l1 + l2, q = Math.sqrt(l0 * l0 + l1 * l1 + m0 * m0 + m1 * m1) + 1e-12, e = r / q / sig, w = 1 / (1 + e * e / 4); sum += 4 * Math.log(1 + e * e / 4);
      if (H) { const X = [R[0] * x + R[1] * y + R[2], R[3] * x + R[4] * y + R[5], R[6] * x + R[7] * y + R[8]], bq = [u, v, 1], k = cross(X, bq), J = [0, 0, 0, 0, 0], s = 1 / (q * sig); // r = b · (T × Xr) = T · (Xr × b)
        const c = cross(bq, T), d = cross(X, c); J[0] = d[0] * s; J[1] = d[1] * s; J[2] = d[2] * s; J[3] = dot(t1, k) * s; J[4] = dot(t2, k) * s; for (let a1 = 0; a1 < 5; a1++) { g[a1] -= w * J[a1] * e; for (let b1 = 0; b1 <= a1; b1++) H[a1 * 5 + b1] += w * J[a1] * J[b1]; } }
    }
    return { sum: sum * st / n, t1, t2 };
  };
  const H = new Float64Array(25), g = new Float64Array(5), step = (R, T, st, rounds) => { let lam = 1e-3, cur = score(R, T, st, H, g); for (let it = 0; it < rounds; it++) { const M = H.slice(), b = g.slice(); for (let k = 0; k < 5; k++) M[k * 6] = M[k * 6] * (1 + lam) + 1e-9; if (!chol(M, 5)) { lam *= 10; continue; } cholSolve(M, 5, b); const R2 = mul(rodrigues([b[0], b[1], b[2]]), R), T2 = unit(T.map((v, k) => v + b[3] * cur.t1[k] + b[4] * cur.t2[k])), c = score(R2, T2, st); if (c.sum < cur.sum) { const d = cur.sum - c.sum; R = R2; T = T2; cur = score(R, T, st, H, g); lam /= 8; if (d < 1e-6) break; } else { lam *= 8; if (lam > 1e6) break; } } return { R, T, sum: cur.sum }; };
  const st = Math.max(1, Math.floor(n / 150)), all = dirs.map(d => step([1, 0, 0, 0, 1, 0, 0, 0, 1], d, st, 12)).sort((p, q) => p.sum - q.sum), out = [];
  for (const c of all) { if (out.length >= keep || c.sum > 3 * all[0].sum + 0.5) break; if (out.some(o => Math.abs(dot(o.T, c.T)) > 0.985 && turn(o.R, c.R) < 0.02)) continue; const f = step(c.R, c.T, 1, 10); let front = 0; for (let i = 0; i < n; i++) { const x = P[i * 4], y = P[i * 4 + 1], X = [f.R[0] * x + f.R[1] * y + f.R[2], f.R[3] * x + f.R[4] * y + f.R[5], f.R[6] * x + f.R[7] * y + f.R[8]], bq = [P[i * 4 + 2], P[i * 4 + 3], 1], c1 = cross(bq, X), c2 = cross(bq, f.T); front += dot(c1, c2) < 0 ? 1 : -1; } if (front < 0) f.T = f.T.map(v => -v); out.push(f); } // diepte vóór de camera
  return out.sort((p, q) => p.sum - q.sum);
}
export const turn = (A, B) => { let tr = 0; for (let k = 0; k < 9; k++) tr += A[k] * B[k]; return Math.acos(Math.max(-1, Math.min(1, (tr - 1) / 2))); };
// Schuiven, draaien en schalen dat A zo goed mogelijk op B legt (paren punten): { s, R, t, err (per paar), to(p) }. Paren die er
// ver naast liggen tellen steeds minder mee.
export function similar(A, B, rounds = 6) {
  const n = A.length; if (n < 3) return null; let w = new Array(n).fill(1), out = null;
  for (let it = 0; it < rounds; it++) {
    let W = 0; const a = [0, 0, 0], b = [0, 0, 0]; for (let i = 0; i < n; i++) { W += w[i]; for (let k = 0; k < 3; k++) { a[k] += w[i] * A[i][k]; b[k] += w[i] * B[i][k]; } } for (let k = 0; k < 3; k++) { a[k] /= W; b[k] /= W; }
    const S = [0, 0, 0, 0, 0, 0, 0, 0, 0]; let va = 0; for (let i = 0; i < n; i++) { const p = [A[i][0] - a[0], A[i][1] - a[1], A[i][2] - a[2]], q = [B[i][0] - b[0], B[i][1] - b[1], B[i][2] - b[2]]; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) S[r * 3 + c] += w[i] * p[r] * q[c]; va += w[i] * dot(p, p); } if (!(va > 0)) return null;
    const N = [[S[0] + S[4] + S[8], S[5] - S[7], S[6] - S[2], S[1] - S[3]], [S[5] - S[7], S[0] - S[4] - S[8], S[1] + S[3], S[6] + S[2]], [S[6] - S[2], S[1] + S[3], -S[0] + S[4] - S[8], S[5] + S[7]], [S[1] - S[3], S[6] + S[2], S[5] + S[7], -S[0] - S[4] + S[8]]]; // grootste eigenvector = draaiing als quaternion (Horn)
    const V = eig4(N), [c, x, y, z] = V, R = [1 - 2 * (y * y + z * z), 2 * (x * y - c * z), 2 * (x * z + c * y), 2 * (x * y + c * z), 1 - 2 * (x * x + z * z), 2 * (y * z - c * x), 2 * (x * z - c * y), 2 * (y * z + c * x), 1 - 2 * (x * x + y * y)], go = p => [R[0] * p[0] + R[1] * p[1] + R[2] * p[2], R[3] * p[0] + R[4] * p[1] + R[5] * p[2], R[6] * p[0] + R[7] * p[1] + R[8] * p[2]];
    let num = 0; for (let i = 0; i < n; i++) num += w[i] * dot(go([A[i][0] - a[0], A[i][1] - a[1], A[i][2] - a[2]]), [B[i][0] - b[0], B[i][1] - b[1], B[i][2] - b[2]]); const s = num / va, m = go(a), t = [b[0] - s * m[0], b[1] - s * m[1], b[2] - s * m[2]], to = p => { const q = go(p); return [s * q[0] + t[0], s * q[1] + t[1], s * q[2] + t[2]]; };
    const err = A.map((p, i) => { const q = to(p); return Math.hypot(q[0] - B[i][0], q[1] - B[i][1], q[2] - B[i][2]); }), lim = 2.5 * err.slice().sort((p, q) => p - q)[n >> 1] + 1e-12; out = { s, R, t, err, to }; w = err.map(e => 1 / (1 + (e / lim) ** 4));
  }
  return out;
}
function eig4(N) { const V = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], A = N.flat(); for (let sweep = 0; sweep < 30; sweep++) { let off = 0; for (let p = 0; p < 3; p++) for (let q = p + 1; q < 4; q++) { const g = A[p * 4 + q]; off += g * g; if (Math.abs(g) < 1e-300) continue; const th = 0.5 * Math.atan2(2 * g, A[q * 5] - A[p * 5]), c = Math.cos(th), s = Math.sin(th); for (let k = 0; k < 4; k++) { const x = A[k * 4 + p], y = A[k * 4 + q]; A[k * 4 + p] = c * x - s * y; A[k * 4 + q] = s * x + c * y; } for (let k = 0; k < 4; k++) { const x = A[p * 4 + k], y = A[q * 4 + k]; A[p * 4 + k] = c * x - s * y; A[q * 4 + k] = s * x + c * y; } for (let k = 0; k < 4; k++) { const x = V[k * 4 + p], y = V[k * 4 + q]; V[k * 4 + p] = c * x - s * y; V[k * 4 + q] = s * x + c * y; } } if (off < 1e-24 * (A[0] ** 2 + A[5] ** 2 + A[10] ** 2 + A[15] ** 2 + 1e-300)) break; } let b = 0; for (let k = 1; k < 4; k++) if (A[k * 5] > A[b * 5]) b = k; const v = [0, 1, 2, 3].map(k => V[k * 4 + b]), l = Math.hypot(...v); return v.map(x => x / l); } // Jacobi
