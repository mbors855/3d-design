// v95: punten volgen in een gewone film (zonder laser). Elk beeld krijgt een reeks verkleiningen; een punt wordt van grof naar
// fijn teruggevonden in het volgende beeld (Lucas-Kanade) en dan nagemeten tegen het beeld waarin het voor het eerst gezien is,
// zodat de fout niet van beeld tot beeld oploopt. Beeldpunten tellen vanaf het midden van de pixel linksboven.
import { chol, cholSolve } from './camera.js';

// Verkleiningen van een beeld. Met de lamp van de telefoon aan schuift de schaduwverloop over het model mee met de camera;
// daarop volgen geeft een verkeerde diepte. Daarom zijn de twee fijnste niveaus alleen de tekening (elk punt vergeleken met het
// gemiddelde eromheen) en de grovere het gewone beeld, om grote verplaatsingen te vinden.
const half = (a, k) => { const s = a.d, W = a.w >> 1, H = a.h >> 1, d = new Uint16Array(W * H); for (let y = 0, o = 0; y < H; y++) { let p = y * 2 * a.w, q = p + a.w; for (let x = 0; x < W; x++, p += 2, q += 2) d[o++] = (s[p] + s[p + 1] + s[q] + s[q + 1]) * k; } return { w: W, h: H, d }; };
const SOFT = (() => { const t = new Uint8Array(4096); for (let i = 0; i < 4096; i++) { const x = i / 1024 - 1; t[i] = Math.round(128 + 127 * x / (Math.abs(x) + 0.12)); } return t; })(); // verhouding tot de omgeving (0–4) → 0–255, zwakke tekening versterkt
export function detail(gray, w, h, r = 4) {
  const n = w * h, k = 2 * r + 1, out = new Uint8Array(n); if (!blurA || blurA.length < n) { blurA = new Float32Array(n); blurB = new Float32Array(n); } const A = blurA, B = blurB, run = (src, dst) => { // gemiddelde over k × k
    for (let y = 0; y < h; y++) { const o = y * w; let s = src[o] * r; for (let x = 0; x <= r; x++) s += src[o + x]; for (let x = 0; x < w; x++) { B[o + x] = s; s += src[o + Math.min(w - 1, x + r + 1)] - src[o + Math.max(0, x - r)]; } }
    const q = 1 / (k * k), S = colSum.length < w ? (colSum = new Float64Array(w)) : colSum; for (let x = 0; x < w; x++) { S[x] = B[x] * r; for (let y = 0; y <= r; y++) S[x] += B[y * w + x]; } for (let y = 0; y < h; y++) { const o = y * w, a = Math.min(h - 1, y + r + 1) * w, b = Math.max(0, y - r) * w; for (let x = 0; x < w; x++) { dst[o + x] = S[x] * q; S[x] += B[a + x] - B[b + x]; } }
  };
  run(gray, A); run(A, A); for (let i = 0; i < n; i++) out[i] = SOFT[Math.min(4095, ((gray[i] + 2) / (A[i] + 2) * 1024) | 0)]; return out; // + 2: donkere hoeken niet opblazen
}
let blurA = null, blurB = null, colSum = new Float64Array(0);
export function pyramid(gray, w, h, levels = 5) {
  const raw = { w, h, d: gray }, r1 = half(raw, 32), D = { w, h, d: detail(gray, w, h) }, L = [D, half(D, 32)]; let a = r1;
  for (let l = 2; l < levels && Math.min(a.w, a.h) >= 48; l++) { a = half(a, 0.25); L.push(a); }
  return { w, h, L, raw, sharp: crisp(r1, L[3] ?? a) };
}
// scherpte van een beeld: hoeveel fijne tekening er is vergeleken met grove (onafhankelijk van licht en contrast)
const crisp = (fine, rough) => { const g = A => { const { w, h, d } = A; let s = 0, n = 0; for (let y = 1; y < h - 1; y += 2) for (let x = 1, o = y * w + 1; x < w - 1; x += 2, o += 2) { const u = d[o + 1] - d[o - 1], v = d[o + w] - d[o - w]; s += u * u + v * v; n++; } return s / n; }; return g(fine) / (g(rough) || 1); };

// Goede volgpunten: overal in beeld een hoek of vlek die in twee richtingen houvast geeft (kleinste eigenwaarde), hooguit één
// per vakje. busy = vakjes waar al een punt gevolgd wordt.
let tmp = null;
export function corners(F, { cell = 32, l = 1, r = 3, busy = null, border = 20, floor = 0.04 } = {}) {
  const { w, h, d } = F.L[l], n = w * h; if (!tmp || tmp[0].length < n) tmp = [0, 1, 2, 3].map(() => new Float32Array(n)); const [A, B, C, E] = tmp, k = 2 * r + 1;
  for (const a of [A, B, C]) a.fill(0, 0, n);
  for (let y = 1; y < h - 1; y++) for (let x = 1, o = y * w + 1; x < w - 1; x++, o++) { const gx = d[o + 1] - d[o - 1], gy = d[o + w] - d[o - w]; A[o] = gx * gx; B[o] = gx * gy; C[o] = gy * gy; }
  for (const a of [A, B, C]) { // som over k × k: eerst rijen, dan kolommen
    for (let y = 0; y < h; y++) { const o = y * w; let s = 0; for (let x = 0; x < k; x++) s += a[o + x]; for (let x = r; x < w - r; x++) { E[o + x] = s; s += (x + r + 1 < w ? a[o + x + r + 1] : 0) - a[o + x - r]; } }
    for (let x = r; x < w - r; x++) { let s = 0; for (let y = 0; y < k; y++) s += E[y * w + x]; for (let y = r; y < h - r; y++) { a[y * w + x] = s; s += (y + r + 1 < h ? E[(y + r + 1) * w + x] : 0) - E[(y - r) * w + x]; } }
  }
  const s = 2 ** l, cols = Math.ceil(F.w / cell), rows = Math.ceil(F.h / cell), best = new Float32Array(cols * rows), at = new Int32Array(cols * rows), b = Math.max(r + 2, Math.ceil(border / s));
  for (let y = b; y < h - b; y++) { const cy = Math.floor((y + 0.5) * s / cell) * cols; for (let x = b, o = y * w + b; x < w - b; x++, o++) { const a = A[o], c = C[o], e = 0.5 * (a + c - Math.sqrt((a - c) * (a - c) + 4 * B[o] * B[o])), q = cy + Math.floor((x + 0.5) * s / cell); if (e > best[q]) { best[q] = e; at[q] = o; } } }
  const order = Float32Array.from(best).sort(), lim = floor * order[Math.floor(order.length * 0.9)], out = [];
  for (let q = 0; q < best.length; q++) if (best[q] > lim && !busy?.[q]) { const x = at[q] % w, y = Math.floor(at[q] / w); out.push([(x + 0.5) * s - 0.5, (y + 0.5) * s - 0.5, best[q]]); }
  return out.sort((p, q) => q[2] - p[2]);
}

// venster met een vaste verschuiving (bilineair); geeft false als het buiten beeld valt
function window(A, x, y, r, out) {
  const i = Math.floor(x), j = Math.floor(y), { w, h, d } = A; if (!(i - r >= 0 && j - r >= 0 && i + r + 1 < w && j + r + 1 < h)) return false;
  const u = x - i, v = y - j, a = (1 - u) * (1 - v), b = u * (1 - v), c = (1 - u) * v, e = u * v; let k = 0;
  for (let q = j - r; q <= j + r; q++) for (let o = q * w + i - r, end = o + 2 * r; o <= end; o++) out[k++] = a * d[o] + b * d[o + 1] + c * d[o + w] + e * d[o + w + 1];
  return true;
}
// hetzelfde, maar het venster is vervormd: a…d zet een verschuiving in het venster om naar het beeld
function skewed(A, x, y, r, a, b, c, e, out) {
  const { w, h, d } = A, ex = r * (Math.abs(a) + Math.abs(b)), ey = r * (Math.abs(c) + Math.abs(e)); if (!(x - ex >= 0 && y - ey >= 0 && x + ex < w - 1 && y + ey < h - 1)) return false; let k = 0;
  for (let j = -r; j <= r; j++) { let X = x - r * a + j * b, Y = y - r * c + j * e; for (let i = -r; i <= r; i++, X += a, Y += c) { const X0 = X | 0, Y0 = Y | 0, u = X - X0, v = Y - Y0, o = Y0 * w + X0, f = d[o], f1 = d[o + w], g = f + u * (d[o + 1] - f); out[k++] = g + v * (f1 + u * (d[o + w + 1] - f1) - g); } } return true;
}
const W1 = new Float32Array(41 * 41), W2 = new Float32Array(41 * 41), GX = new Float32Array(41 * 41), GY = new Float32Array(41 * 41), hit = { x: 0, y: 0, ncc: 0, move: 0 };
// Punt (x, y) uit beeld A terugvinden in B, beginnend bij (x2, y2). Verschil in licht en contrast telt niet mee. M = verwachte
// draaiing en vervorming [a, b, c, d] van A naar B.
export function klt(A, B, x, y, x2, y2, { r = 7, top = 4, low = 0, rounds = 12, M = null } = {}) {
  let mi = null; if (M) { const D = M[0] * M[3] - M[1] * M[2]; if (!(D > 0.1)) return null; mi = [M[3] / D, -M[1] / D, -M[2] / D, M[0] / D]; }
  top = Math.min(top, A.L.length - 1); const n = (2 * r + 1) ** 2, m = 2 * r + 3; let px = x2, py = y2; hit.ncc = -1;
  for (let l = top; l >= low; l--) {
    const s = 2 ** l, la = A.L[l], lb = B.L[l], ax = (x + 0.5) / s - 0.5, ay = (y + 0.5) / s - 0.5; let bx = (px + 0.5) / s - 0.5, by = (py + 0.5) / s - 0.5;
    if (!(mi ? skewed(la, ax, ay, r + 1, mi[0], mi[1], mi[2], mi[3], W1) : window(la, ax, ay, r + 1, W1))) { if (l > low) continue; return null; }
    let mT = 0, xx = 0, xy = 0, yy = 0, gx = 0, gy = 0, sT = 0; for (let j = 0, k = 0; j < 2 * r + 1; j++) for (let i = 0, o = (j + 1) * m + 1; i < 2 * r + 1; i++, o++, k++) { const a = (W1[o + 1] - W1[o - 1]) / 2, b = (W1[o + m] - W1[o - m]) / 2, t = W1[o]; GX[k] = a; GY[k] = b; gx += a; gy += b; mT += t; sT += t * t; W2[k] = t; }
    mT /= n; gx /= n; gy /= n; sT = Math.sqrt(Math.max(1e-9, sT / n - mT * mT)); for (let k = 0; k < n; k++) { const a = GX[k] -= gx, b = GY[k] -= gy; xx += a * a; xy += a * b; yy += b * b; W2[k] -= mT; }
    const det = xx * yy - xy * xy; if (!(det > 1e-9 * (xx + yy) ** 2)) { if (l > low) continue; return null; }
    let ok = false; for (let it = 0; it < rounds; it++) {
      if (!window(lb, bx, by, r, W1)) { if (l > low) break; return null; }
      let mI = 0, sI = 0, c = 0; for (let k = 0; k < n; k++) { const v = W1[k]; mI += v; sI += v * v; c += v * W2[k]; } mI /= n; sI = Math.sqrt(Math.max(1e-9, sI / n - mI * mI)); const g = sT / sI; hit.ncc = c / n / (sT * sI);
      let bX = 0, bY = 0; for (let k = 0; k < n; k++) { const e = g * (W1[k] - mI) - W2[k]; bX += GX[k] * e; bY += GY[k] * e; }
      let dx = (yy * bX - xy * bY) / det, dy = (xx * bY - xy * bX) / det; const q = Math.hypot(dx, dy); if (q > 2) { dx *= 2 / q; dy *= 2 / q; } bx -= dx; by -= dy; ok = true; if (q < 0.02) break;
    }
    if (ok) { const nx = (bx + 0.5) * s - 0.5, ny = (by + 0.5) * s - 0.5; if (Math.hypot(nx - px, ny - py) < (r + 4) * s) { px = nx; py = ny; } }
  }
  hit.x = px; hit.y = py; return hit;
}

// Een stukje beeld als mal: het wordt teruggezocht met een verschuiving én een vervorming (het vlak staat in het andere beeld
// scheef), weer los van licht en contrast.
export class Mal {
  constructor(F, x, y, { r = 8, l = 0 } = {}) {
    this.x = x; this.y = y; this.r = r; this.l = l; this.ok = false; const s = 2 ** l, n = (2 * r + 1) ** 2, m = 2 * r + 3; if (!window(F.L[l], (x + 0.5) / s - 0.5, (y + 0.5) / s - 0.5, r + 1, W1)) return;
    const T = this.T = new Float32Array(n), S = this.S = new Float32Array(n * 6); let mean = 0, v = 0; for (let j = 0, k = 0; j < 2 * r + 1; j++) for (let i = 0, o = (j + 1) * m + 1; i < 2 * r + 1; i++, o++, k++) { T[k] = W1[o]; mean += T[k]; } mean /= n; for (let k = 0; k < n; k++) { T[k] -= mean; v += T[k] * T[k]; } this.sd = Math.sqrt(v / n); if (!(this.sd > 1e-6)) return; for (let k = 0; k < n; k++) T[k] /= this.sd;
    for (let j = -r, k = 0; j <= r; j++) for (let i = -r, o = (j + r + 1) * m + 1; i <= r; i++, o++, k += 6) { const a = (W1[o + 1] - W1[o - 1]) / (2 * this.sd), b = (W1[o + m] - W1[o - m]) / (2 * this.sd), u = i / r, w = j / r; S[k] = a; S[k + 1] = b; S[k + 2] = a * u; S[k + 3] = a * w; S[k + 4] = b * u; S[k + 5] = b * w; }
    for (let c = 0; c < 6; c++) { let a = 0, b = 0; for (let k = 0; k < n; k++) { a += S[k * 6 + c]; b += S[k * 6 + c] * T[k]; } a /= n; b /= n; for (let k = 0; k < n; k++) S[k * 6 + c] -= a + b * T[k]; } // licht en contrast eruit
    const H = this.H = new Float64Array(36), H2 = this.H2 = new Float64Array(4); for (let k = 0; k < n; k++) for (let a = 0; a < 6; a++) for (let b = 0; b <= a; b++) H[a * 6 + b] += S[k * 6 + a] * S[k * 6 + b];
    H2[0] = H[0]; H2[2] = H[6]; H2[3] = H[7]; this.weak = 0.5 * (H[0] + H[7] - Math.sqrt((H[0] - H[7]) ** 2 + 4 * H[6] ** 2)) / n; const t = (H[0] + H[7]) * 5e-3; for (let a = 2; a < 6; a++) H[a * 7] += t; this.ok = chol(H, 6) && chol(H2, 2);
  }
  // zoek in beeld B vanaf plek p = [x, y, a, b, c, d] (a…d: vervorming, u' = a·u + b·v, v' = c·u + d·v); past p aan, geeft de gelijkenis
  find(B, p, { rounds = 10, affine = true, reach = 6 } = {}) {
    const { r, l, T, S } = this, s = 2 ** l, n = T.length, { w, h, d } = B.L[l], g = this.g ??= new Float64Array(6); let x = (p[0] + 0.5) / s - 0.5, y = (p[1] + 0.5) / s - 0.5, a = p[2], b = p[3], c = p[4], e = p[5]; const x0 = x, y0 = y; let ncc = -1, last = 9;
    for (let it = 0; it <= rounds; it++) {
      const ex = r * (Math.abs(a) + Math.abs(b)) + 1, ey = r * (Math.abs(c) + Math.abs(e)) + 1; if (!(x - ex >= 0 && y - ey >= 0 && x + ex < w - 1 && y + ey < h - 1)) return -1;
      let m = 0, q = 0, t = 0; for (let j = -r, k = 0; j <= r; j++) { let X = x - r * a + j * b, Y = y - r * c + j * e; for (let i = -r; i <= r; i++, k++, X += a, Y += c) { const X0 = X | 0, Y0 = Y | 0, u = X - X0, v = Y - Y0, o = Y0 * w + X0, f = d[o], f1 = d[o + w], z = f + u * (d[o + 1] - f) + v * (f1 + u * (d[o + w + 1] - f1) - f - u * (d[o + 1] - f)); W1[k] = z; m += z; q += z * z; t += z * T[k]; } }
      m /= n; const sd = Math.sqrt(Math.max(1e-9, q / n - m * m)); ncc = t / n / sd; if (it === rounds || last < 0.01) break;
      g.fill(0); for (let k = 0, o = 0; k < n; k++, o += 6) { const E = (W1[k] - m) / sd - T[k]; g[0] += S[o] * E; g[1] += S[o + 1] * E; if (affine) { g[2] += S[o + 2] * E; g[3] += S[o + 3] * E; g[4] += S[o + 4] * E; g[5] += S[o + 5] * E; } }
      if (affine) cholSolve(this.H, 6, g); else cholSolve(this.H2, 2, g); const q2 = Math.hypot(g[0], g[1]); if (q2 > 1.5) for (let k = 0; k < 6; k++) g[k] *= 1.5 / q2;
      if (affine) { // W ← W ∘ ΔW⁻¹
        const m0 = 1 + g[2] / r, m1 = g[3] / r, m2 = g[4] / r, m3 = 1 + g[5] / r, D = m0 * m3 - m1 * m2; if (!(D > 0.2)) return -1; const i0 = m3 / D, i1 = -m1 / D, i2 = -m2 / D, i3 = m0 / D, A = a * i0 + b * i2, Bn = a * i1 + b * i3, C = c * i0 + e * i2, En = c * i1 + e * i3; a = A; b = Bn; c = C; e = En;
        const det = a * e - b * c; if (!(det > 0.15 && det < 7)) return -1;
      }
      const dx = a * g[0] + b * g[1], dy = c * g[0] + e * g[1]; x -= dx; y -= dy; last = Math.hypot(dx, dy); if (Math.hypot(x - x0, y - y0) > reach) return -1;
    }
    p[0] = (x + 0.5) * s - 0.5; p[1] = (y + 0.5) * s - 0.5; p[2] = a; p[3] = b; p[4] = c; p[5] = e; return ncc;
  }
}
