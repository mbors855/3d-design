// v95: dieptebeeld bij één filmbeeld. Vanuit de gevolgde punten groeit het oppervlak van vakje naar vakje: elk vakje is een
// klein scheef vlak (diepte en twee hellingen) dat zo gelegd wordt dat het stukje beeld in de andere beelden op dezelfde plek
// uitkomt. Waar het beeld te weinig tekening heeft of de beelden elkaar tegenspreken, blijft het leeg: er wordt niets verzonnen.
import { ray, apply, project } from './camera.js';
import { centre } from './standen.js';

const N2 = 31 * 31, T = new Float32Array(N2), PH = new Float32Array(N2 * 6), RAW = new Float32Array(33 * 33), G = new Float64Array(36), Mn = new Float64Array(6), Tn = new Float64Array(6), bb = new Float64Array(6), Q = new Float64Array(8);
// plek en afgeleide van een punt in beeld c: Q = [u, v, du/dX (3), dv/dX (3)]
function look(K, p, X, Y, Z) {
  const R = p.R, t = p.t, a = R[0] * X + R[1] * Y + R[2] * Z + t[0], b = R[3] * X + R[4] * Y + R[5] * Z + t[1], c = R[6] * X + R[7] * Y + R[8] * Z + t[2]; if (!(c > 1e-9)) return false;
  const iz = 1 / c, x = a * iz, y = b * iz, rr = x * x + y * y, d = 1 + K.k1 * rr, f = K.f, ux = f * (d + 2 * K.k1 * x * x) * iz, uy = f * 2 * K.k1 * x * y * iz, vy = f * (d + 2 * K.k1 * y * y) * iz, u2 = -(ux * x + uy * y), v2 = -(uy * x + vy * y);
  Q[0] = K.cx + f * x * d; Q[1] = K.cy + f * y * d; Q[2] = ux * R[0] + uy * R[3] + u2 * R[6]; Q[3] = ux * R[1] + uy * R[4] + u2 * R[7]; Q[4] = ux * R[2] + uy * R[5] + u2 * R[8]; Q[5] = uy * R[0] + vy * R[3] + v2 * R[6]; Q[6] = uy * R[1] + vy * R[4] + v2 * R[7]; Q[7] = uy * R[2] + vy * R[5] + v2 * R[8]; return true;
}

// Welke beelden helpen bij beeld r? Veel gedeelde punten, een kijkhoek van ± 5–20° ertussen, en van verschillende kanten.
export function partners(K, cams, pts, r, { most = 8, size, ideal = 10 } = {}) {
  const C = cams.map(c => c && centre(c)), seen = (c, X) => { const Y = apply(cams[c], X); if (!(Y[2] > 0)) return false; const [u, v] = project(K, cams[c], X); return u > 8 && v > 8 && u < size[0] - 9 && v < size[1] - 9; }, P = pts.filter(X => seen(r, X)); if (!P.length) return [];
  const st = Math.max(1, Math.floor(P.length / 400)), L = []; for (let c = 0; c < cams.length; c++) { if (c === r || !cams[c]) continue; let s = 0, n = 0, dx = 0, dy = 0; for (let i = 0; i < P.length; i += st) { const X = P[i]; if (!seen(c, X)) continue; const a = [0, 1, 2].map(k => C[r][k] - X[k]), b = [0, 1, 2].map(k => C[c][k] - X[k]), la = Math.hypot(...a), lb = Math.hypot(...b), an = Math.acos(Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / la / lb)) * 180 / Math.PI, q = la / lb; s += Math.exp(-((an - ideal) ** 2) / (2 * (an < ideal ? 0.45 : 0.75) ** 2 * ideal ** 2)) * Math.min(q, 1 / q) ** 2; n++; } if (n < 10) continue; const e = apply(cams[r], C[c]); dx = e[0]; dy = e[1]; L.push({ c, s: s * st, a: Math.atan2(dy, dx) }); }
  const out = []; while (out.length < most && L.length) { let b = -1, bs = -1; L.forEach((q, i) => { let k = q.s; for (const o of out) { const d = Math.abs(Math.sin((q.a - o.a) / 2)); k *= 0.55 + 0.45 * Math.min(1, d * 2.2); } if (k > bs) { bs = k; b = i; } }); if (bs < 0.02 * P.length * 0.2) break; out.push(L.splice(b, 1)[0]); } return out.map(q => q.c);
}

// frames: [{ L: piramide }], cams: [{R, t}], ref = beeldnummer, src = partners, seeds: [{ X, n }] punten met richting
export class Diepte {
  constructor({ K, cams, frames, ref, src, size, l = 1, r = 4, step = 2, near = 0.45, views = 3, roi = null }) { // roi(X): hoort dit punt erbij?
    Object.assign(this, { K, cams, frames, ref, src, l, r, step, near, views, roi }); this.s = 2 ** l; const A = frames[ref].L[l]; this.W = A.w; this.H = A.h; this.gw = Math.floor((A.w - 1) / step); this.gh = Math.floor((A.h - 1) / step); const n = this.gw * this.gh; this.h = new Float32Array(n); this.hs = new Float32Array(n); this.ht = new Float32Array(n); this.q = new Float32Array(n); this.info = new Float32Array(n); this.side = new Float32Array(n); this.C = centre(cams[ref]); this.out = { h: 0, hs: 0, ht: 0, q: 0, info: 0, n: 0 }; this.on = new Uint8Array(src.length); this.size = size;
  }
  dir(u, v) { const c = ray(this.K, u, v), R = this.cams[this.ref].R; return [R[0] * c[0] + R[3] * c[1] + R[6], R[1] * c[0] + R[4] * c[1] + R[7], R[2] * c[0] + R[5] * c[1] + R[8]]; }
  // plek van vakje i in de ruimte
  point(i, h = this.h[i]) { const gx = i % this.gw, gy = (i - gx) / this.gw, d = this.dir(((gx + 1) * this.step + 0.5) * this.s - 0.5, ((gy + 1) * this.step + 0.5) * this.s - 0.5), C = this.C; return [C[0] + h * d[0], C[1] + h * d[1], C[2] + h * d[2]]; }
  // Eén vakje passend leggen. (x, y): midden in pixels van dit niveau; h = diepte, hs en ht = helling per pixel.
  fit(x, y, h, hs, ht, { r = this.r, rounds = 8, l = this.l } = {}) {
    const { K, cams, frames, ref, src } = this, s = 2 ** l, A = frames[ref].L[l], n = (2 * r + 1) ** 2, m = 2 * r + 3, i0 = Math.floor(x), j0 = Math.floor(y), o = this.out; if (i0 < r + 1 || j0 < r + 1 || i0 + r + 2 >= A.w || j0 + r + 2 >= A.h) return false;
    { const u = x - i0, v = y - j0, a = (1 - u) * (1 - v), b = u * (1 - v), c = (1 - u) * v, e = u * v, d = A.d, w = A.w; let k = 0; for (let q = j0 - r - 1; q <= j0 + r + 1; q++) for (let p = q * w + i0 - r - 1, end = p + 2 * r + 2; p <= end; p++) RAW[k++] = a * d[p] + b * d[p + 1] + c * d[p + w] + e * d[p + w + 1]; }
    let mean = 0, va = 0; for (let j = 0, k = 0; j < 2 * r + 1; j++) for (let i = 0, p = (j + 1) * m + 1; i < 2 * r + 1; i++, p++, k++) { const t = T[k] = RAW[p]; mean += t; va += t * t; } mean /= n; const sd = Math.sqrt(Math.max(0, va / n - mean * mean)); if (!(sd > 1e-3)) return false; const is = 1 / sd, ih = is / 2;
    Mn.fill(0); Tn.fill(0); G.fill(0); for (let j = -r, k = 0; j <= r; j++) for (let i = -r, p = (j + r + 1) * m + 1; i <= r; i++, p++, k++) { const t = T[k] = (T[k] - mean) * is, gx = (RAW[p + 1] - RAW[p - 1]) * ih, gy = (RAW[p + m] - RAW[p - m]) * ih, z = k * 6; PH[z] = gx; PH[z + 1] = gx * i; PH[z + 2] = gx * j; PH[z + 3] = gy; PH[z + 4] = gy * i; PH[z + 5] = gy * j; for (let a = 0; a < 6; a++) { const q = PH[z + a]; Mn[a] += q; Tn[a] += q * t; for (let b = a; b < 6; b++) G[a * 6 + b] += q * PH[z + b]; } }
    for (let a = 0; a < 6; a++) { Mn[a] /= n; Tn[a] /= n; } for (let a = 0; a < 6; a++) for (let b = a; b < 6; b++) { G[a * 6 + b] -= n * (Mn[a] * Mn[b] + Tn[a] * Tn[b]); G[b * 6 + a] = G[a * 6 + b]; }
    const U = (x + 0.5) * s - 0.5, V = (y + 0.5) * s - 0.5, d0 = this.dir(U, V), dx = this.dir(U + s, V).map((v, k) => v - d0[k]), dy = this.dir(U, V + s).map((v, k) => v - d0[k]), C = this.C, on = this.on; on.fill(1); const size2 = 2 * r * 0.71;
    let good = 0, sum = 0, H00 = 0, conv = false; const is2 = 1 / s;
    for (let it = 0; it <= rounds; it++) {
      let h00 = 0, h01 = 0, h02 = 0, h11 = 0, h12 = 0, h22 = 0, b0 = 0, b1 = 0, b2 = 0, span = 0; good = 0; sum = 0; const X = C[0] + h * d0[0], Y = C[1] + h * d0[1], Z = C[2] + h * d0[2], ax = hs * d0[0] + h * dx[0], ay = hs * d0[1] + h * dx[1], az = hs * d0[2] + h * dx[2], bx = ht * d0[0] + h * dy[0], by = ht * d0[1] + h * dy[1], bz = ht * d0[2] + h * dy[2];
      for (let c = 0; c < src.length; c++) {
        if (!on[c]) continue; if (!look(K, cams[src[c]], X, Y, Z)) { on[c] = 0; continue; } const B = frames[src[c]].L[l], w = B.w, d = B.d, ux = (Q[0] + 0.5) * is2 - 0.5, uy = (Q[1] + 0.5) * is2 - 0.5, m0 = (Q[2] * ax + Q[3] * ay + Q[4] * az) * is2, m1 = (Q[2] * bx + Q[3] * by + Q[4] * bz) * is2, m2 = (Q[5] * ax + Q[6] * ay + Q[7] * az) * is2, m3 = (Q[5] * bx + Q[6] * by + Q[7] * bz) * is2, e0 = (Q[2] * d0[0] + Q[3] * d0[1] + Q[4] * d0[2]) * is2, e1 = (Q[5] * d0[0] + Q[6] * d0[1] + Q[7] * d0[2]) * is2, D = m0 * m3 - m1 * m2;
        const ex = r * (Math.abs(m0) + Math.abs(m1)) + 1, ey = r * (Math.abs(m2) + Math.abs(m3)) + 1; if (!(D > 0.15 && D < 6) || !(ux - ex >= 0 && uy - ey >= 0 && ux + ex < w - 1 && uy + ey < B.h - 1)) { on[c] = 0; continue; }
        let mI = 0, sI = 0, cr = 0, c0 = 0, c1 = 0, c2 = 0, c3 = 0, c4 = 0, c5 = 0; for (let j = -r, k = 0, y6 = 0; j <= r; j++) { let px = ux - r * m0 + j * m1, py = uy - r * m2 + j * m3; for (let i = -r; i <= r; i++, k++, y6 += 6, px += m0, py += m2) { const X0 = px | 0, Y0 = py | 0, u = px - X0, v = py - Y0, q = Y0 * w + X0, f = d[q], f1 = d[q + w], g = f + u * (d[q + 1] - f), z = g + v * (f1 + u * (d[q + w + 1] - f1) - g); mI += z; sI += z * z; cr += z * T[k]; c0 += z * PH[y6]; c1 += z * PH[y6 + 1]; c2 += z * PH[y6 + 2]; c3 += z * PH[y6 + 3]; c4 += z * PH[y6 + 4]; c5 += z * PH[y6 + 5]; } }
        mI /= n; const si = Math.sqrt(Math.max(1e-9, sI / n - mI * mI)), ncc = cr / n / si; if (it > 1 && ncc < 0.35) { on[c] = 0; continue; } if (ncc > this.near) { good++; sum += ncc; }
        const D0 = (m3 * e0 - m1 * e1) / D, D1 = (m0 * e1 - m2 * e0) / D, W = Math.max(0.05, ncc) ** 2, ii = 1 / si, mn = n * mI, tn = n * ncc; span = Math.max(span, Math.hypot(e0, e1)); c0 = (c0 - mn * Mn[0]) * ii - tn * Tn[0]; c1 = (c1 - mn * Mn[1]) * ii - tn * Tn[1]; c2 = (c2 - mn * Mn[2]) * ii - tn * Tn[2]; c3 = (c3 - mn * Mn[3]) * ii - tn * Tn[3]; c4 = (c4 - mn * Mn[4]) * ii - tn * Tn[4]; c5 = (c5 - mn * Mn[5]) * ii - tn * Tn[5];
        const aa = W * D0 * D0, ab = W * D0 * D1, bq = W * D1 * D1; h00 += aa * G[0] + 2 * ab * G[3] + bq * G[21]; h01 += aa * G[1] + ab * (G[4] + G[9]) + bq * G[22]; h02 += aa * G[2] + ab * (G[5] + G[15]) + bq * G[23]; h11 += aa * G[7] + 2 * ab * G[10] + bq * G[28]; h12 += aa * G[8] + ab * (G[11] + G[16]) + bq * G[29]; h22 += aa * G[14] + 2 * ab * G[17] + bq * G[35]; b0 += W * (D0 * c0 + D1 * c3); b1 += W * (D0 * c1 + D1 * c4); b2 += W * (D0 * c2 + D1 * c5);
      }
      let left = 0; for (let c = 0; c < src.length; c++) left += on[c]; if (left < this.views) return false; if (it === rounds || conv) { H00 = h00; break; }
      const pr = 2e-3 * h00 * r * r; h11 += pr; h22 += pr; const k0 = h11 * h22 - h12 * h12, k1 = h12 * h02 - h01 * h22, k2 = h01 * h12 - h11 * h02, det = h00 * k0 + h01 * k1 + h02 * k2; if (!(det > 0)) return false; let g0 = (k0 * b0 + k1 * b1 + k2 * b2) / det, g1 = (k1 * b0 + (h00 * h22 - h02 * h02) * b1 + (h01 * h02 - h00 * h12) * b2) / det, g2 = (k2 * b0 + (h01 * h02 - h00 * h12) * b1 + (h00 * h11 - h01 * h01) * b2) / det;
      const q = Math.max(Math.abs(g0), (Math.abs(g1) + Math.abs(g2)) * r) * span; if (q > 1.2) { const k = 1.2 / q; g0 *= k; g1 *= k; g2 *= k; } h -= g0; hs -= g1; ht -= g2; if (!(h > 0)) return false; if (q < 0.03) conv = true;
    }
    if (good < this.views) return false; o.h = h; o.hs = hs; o.ht = ht; o.n = good; o.q = sum / good; const rest = Math.max(2e-3, 2 * (1 - o.q)); o.info = H00 / rest; return true; // info ≈ 1 / (spreiding van de diepte)²
  }
  // laten groeien vanaf de bekende punten, het zekerste vakje steeds eerst
  grow(seeds, { tell = () => {} } = {}) {
    const { gw, gh, step, s, C, K } = this, B = Array.from({ length: 30 }, () => []), p = this.cams[this.ref], bin = q => Math.max(0, Math.min(29, Math.floor((q - 0.7) * 100))); let done = 0, tries = 0; this.tries = 0;
    const put = (gx, gy, h, hs, ht) => { const i = gy * gw + gx; tries++; if (!this.fit((gx + 1) * step, (gy + 1) * step, h, hs, ht)) return; const o = this.out; if (o.q <= this.q[i] + (this.q[i] ? 0.02 : 0)) return; if (this.roi && !this.roi(this.point(i, o.h))) { this.side[i] = o.h; return; } if (!this.q[i]) done++; this.q[i] = o.q; this.h[i] = o.h; this.hs[i] = o.hs; this.ht[i] = o.ht; this.info[i] = o.info; B[bin(o.q)].push(i); };
    for (const { X, n } of seeds) { const Y = apply(p, X); if (!(Y[2] > 0)) continue; const [u, v] = project(K, p, X), gx = Math.round(((u + 0.5) / s - 0.5) / step) - 1, gy = Math.round(((v + 0.5) / s - 0.5) / step) - 1; if (gx < 0 || gy < 0 || gx >= gw || gy >= gh || this.q[gy * gw + gx] > 0.85) continue; const at = (a, b) => { const d = this.dir(a, b); return ((X[0] - C[0]) * n[0] + (X[1] - C[1]) * n[1] + (X[2] - C[2]) * n[2]) / (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]); }, U = ((gx + 1) * step + 0.5) * s - 0.5, V = ((gy + 1) * step + 0.5) * s - 0.5, h = at(U, V), hs = at(U + s, V) - h, ht = at(U, V + s) - h; if (h > 0 && Math.abs(hs) * 400 < h && Math.abs(ht) * 400 < h) put(gx, gy, h, hs, ht); else put(gx, gy, Y[2], 0, 0); }
    const tried = new Float32Array(gw * gh); // beste buur vanwaar al geprobeerd is
    for (let b = 29; b >= 0;) { if (!B[b].length) { b--; continue; } const i = B[b].pop(), gx = i % gw, gy = (i - gx) / gw, q = this.q[i]; if (bin(q) !== b) continue; for (let k = 0; k < 4; k++) { const ax = gx + (k === 0 ? 1 : k === 1 ? -1 : 0), ay = gy + (k === 2 ? 1 : k === 3 ? -1 : 0); if (ax < 0 || ay < 0 || ax >= gw || ay >= gh) continue; const j = ay * gw + ax; if (this.q[j] >= q - 0.02 || tried[j] >= q - 0.02) continue; tried[j] = q; const was = B[29].length; put(ax, ay, this.h[i] + (ax - gx) * step * this.hs[i] + (ay - gy) * step * this.ht[i], this.hs[i], this.ht[i]); if (this.q[j] > q) b = Math.max(b, bin(this.q[j])); } if ((done & 4095) === 0) tell(done / (gw * gh)); }
    this.tries = tries; return done;
  }
  // Langs een rand waar de achtergrond veel verder ligt, loopt het venster over de rand heen en lijkt het model te breed: de
  // vakjes tot een half venster van zo'n sprong vervallen (van een andere kant gefilmd staat de rand er wél goed op).
  trim(reach = Math.ceil(this.r / this.step), jump = 5) {
    const { gw, gh, step, K, s } = this, off = new Uint8Array(gw * gh); let n = 0; for (let y = 0, i = 0; y < gh; y++) for (let x = 0; x < gw; x++, i++) { if (!this.q[i]) continue; const h = this.h[i], lim = jump * s * h / K.f; // 5 pixels van dit niveau, in mm
      for (let b = -reach; b <= reach && !off[i]; b++) for (let a = -reach; a <= reach; a++) { const u = x + a, v = y + b; if (u < 0 || v < 0 || u >= gw || v >= gh) continue; const j = v * gw + u, g = this.q[j] ? this.h[j] : this.side[j]; if (!(g > 0)) continue; const d = g - h - a * step * this.hs[i] - b * step * this.ht[i]; if (d > lim || (d < -lim && Math.abs(a) + Math.abs(b) < 2)) { off[i] = 1; n++; break; } } }
    for (let i = 0; i < off.length; i++) if (off[i]) this.q[i] = this.h[i] = this.info[i] = 0; return n;
  }
  // De gaten vullen met een groter venster: op een glad stuk geeft dat meer houvast, met minder fijne vorm. Begint bij de randen
  // van wat er al ligt en komt niet aan wat al gevonden is.
  widen(r = 7) {
    const { gw, gh, step } = this, r0 = this.r, wide = this.wide = new Uint8Array(gw * gh), Q1 = [], seen = new Uint8Array(gw * gh); for (let i = 0; i < gw * gh; i++) if (this.q[i]) { const x = i % gw; if ((x && !this.q[i - 1]) || (x < gw - 1 && !this.q[i + 1]) || (i >= gw && !this.q[i - gw]) || (i < gw * (gh - 1) && !this.q[i + gw])) Q1.push(i); } let add = 0;
    for (let a = 0; a < Q1.length; a++) { const i = Q1[a], gx = i % gw, gy = (i - gx) / gw; for (let k = 0; k < 4; k++) { const ax = gx + (k === 0 ? 1 : k === 1 ? -1 : 0), ay = gy + (k === 2 ? 1 : k === 3 ? -1 : 0), j = ay * gw + ax; if (ax < 0 || ay < 0 || ax >= gw || ay >= gh || this.q[j] || seen[j] >= 2) continue; seen[j]++; if (!this.fit((ax + 1) * step, (ay + 1) * step, this.h[i] + (ax - gx) * step * this.hs[i] + (ay - gy) * step * this.ht[i], this.hs[i], this.ht[i], { r })) continue; const o = this.out; if (this.roi && !this.roi(this.point(j, o.h))) continue; this.q[j] = o.q; this.h[j] = o.h; this.hs[j] = o.hs; this.ht[j] = o.ht; this.info[j] = o.info * 0.5; wide[j] = 1; add++; Q1.push(j); } }
    this.r = r0; return add;
  }
}

// Alle dieptebeelden samen: een punt telt als minstens `least` andere beelden het op dezelfde plek zien, en vervalt als meer
// beelden er dwars doorheen kijken. De plek wordt het gewogen gemiddelde van wat die beelden zien; put(x, y, z, camera, gewicht)
// krijgt elk goed punt. near = hoe ver twee beelden uit elkaar mogen liggen (mm); zonder opgave volgt dat uit de beelden zelf.
export function merge({ K, cams, maps, l = 1, step = 2, least = 2, near = null, roi = null }, put) {
  const s = 2 ** l, by = new Map(maps.map(m => [m.ref, m])), C = new Map(maps.map(m => [m.ref, centre(cams[m.ref])])), pairs = maps.map(m => { const o = m.src.map(r => by.get(r)).filter(Boolean); for (const q of maps) if (q !== m && q.src.includes(m.ref) && !o.includes(q)) o.push(q); return o; }); // wie kijkt er naar hetzelfde stuk?
  let X, Y, Z, d0, d1, d2; const place = (m, i, h) => { const c = C.get(m.ref), R = cams[m.ref].R, gx = i % m.gw, q = ray(K, ((gx + 1) * step + 0.5) * s - 0.5, (((i - gx) / m.gw + 1) * step + 0.5) * s - 0.5); d0 = R[0] * q[0] + R[3] * q[1] + R[6]; d1 = R[1] * q[0] + R[4] * q[1] + R[7]; d2 = R[2] * q[0] + R[5] * q[1] + R[8]; X = c[0] + h * d0; Y = c[1] + h * d1; Z = c[2] + h * d2; };
  // hoeveel verder weg (mm) ziet beeld o het oppervlak dan dit punt? NaN = daar is niets gemeten
  let weight = 0; const differ = o => { const p = cams[o.ref]; if (!look(K, p, X, Y, Z)) return NaN; const u = (Q[0] + 0.5) / s - 0.5, v = (Q[1] + 0.5) / s - 0.5, a = Math.round(u / step) - 1, b = Math.round(v / step) - 1; if (a < 0 || b < 0 || a >= o.gw || b >= o.gh) return NaN; const j = b * o.gw + a, g = o.h[j]; if (!(g > 0)) return NaN; weight = o.info[j]; return g + (u - (a + 1) * step) * o.hs[j] + (v - (b + 1) * step) * o.ht[j] - (p.R[6] * X + p.R[7] * Y + p.R[8] * Z + p.t[2]); };
  if (!near) { const e = []; maps.forEach((m, k) => { for (let i = 17 * k % 97; i < m.h.length; i += 97) { if (!(m.h[i] > 0)) continue; place(m, i, m.h[i]); for (const o of pairs[k]) { const d = Math.abs(differ(o)); if (d < 4) e.push(d); } } }); e.sort((a, b) => a - b); near = Math.max(0.25, Math.min(1.2, 2.5 * (e[e.length >> 1] ?? 0.1))); }
  let kept = 0, all = 0; maps.forEach((m, k) => {
    const c = C.get(m.ref); for (let i = 0; i < m.h.length; i++) {
      const h = m.h[i]; if (!(h > 0)) continue; all++; place(m, i, h); let yes = 0, no = 0, w = m.info[i], sum = 0; for (const o of pairs[k]) { const e = differ(o); if (e !== e) continue; if (Math.abs(e) < near) { yes++; sum += weight * e; w += weight; } else if (e > 4 * near) no++; }
      if (yes < least || no > yes) continue; const t = h + sum / w, sd = 2.5 / Math.sqrt(w); if (sd > near / 2) continue; const x = c[0] + t * d0, y = c[1] + t * d1, z = c[2] + t * d2; if (roi && !roi([x, y, z])) continue; kept++; put(x, y, z, c, Math.min(1, (0.12 * near / sd) ** 2) + 0.02);
    }
  });
  return { all, kept, near };
}
