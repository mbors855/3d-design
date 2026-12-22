// v95: nagebootste film voor het scannen zonder laser: een gipsmodel van een demokaak op het scanblad, gefilmd uit de hand met
// de lamp van de telefoon aan (het licht beweegt dus mee), met onscherpte, ruis en gamma zoals in een echte telefoonfilm. De
// vorm is precies bekend, dus de uitkomst is in mm na te meten. Tekenen gaat per driehoek met een dieptebuffer.
import { plaster, texture } from './lijnsim.mjs';
import { DISC } from '../js/scan/blad.js';

const N3 = v => { const l = Math.hypot(...v); return v.map(x => x / l); }, X3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], D3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const GAM = Uint8Array.from({ length: 4097 }, (_, i) => { const c = i / 4096; return Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)); });
const rng = seed => { let s = (seed * 2654435761 + 1) >>> 0; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };
// herhalend blokje ruis (64³), glad ertussen
const TILE = (() => { const r = rng(5), t = new Float32Array(64 ** 3); for (let i = 0; i < t.length; i++) t[i] = r() + r() + r() - 1.5; return t; })();
function grain(x, y, z) { const a = Math.floor(x), b = Math.floor(y), c = Math.floor(z), u = x - a, v = y - b, w = z - c, i = a & 63, j = (b & 63) << 6, k = (c & 63) << 12, i1 = (a + 1) & 63, j1 = ((b + 1) & 63) << 6, k1 = ((c + 1) & 63) << 12, T = TILE, p = (T[k + j + i] * (1 - u) + T[k + j + i1] * u) * (1 - v) + (T[k + j1 + i] * (1 - u) + T[k + j1 + i1] * u) * v, q = (T[k1 + j + i] * (1 - u) + T[k1 + j + i1] * u) * (1 - v) + (T[k1 + j1 + i] * (1 - u) + T[k1 + j1 + i1] * u) * v; return p * (1 - w) + q * w; }

// surf: 'gips' (fijne korrel en wat poriën), 'stippen' (gips met spetters, zoals occlusiespray van een afstand), 'zwak' (fijn, glad gips), 'glad' (bijna geen tekening)
const SKIN = { gips: { fine: 0.035, coarse: 0.02, dots: 0.06 }, stippen: { fine: 0.02, coarse: 0.02, dots: 1.1 }, zwak: { fine: 0.012, coarse: 0.012, dots: 0.02 }, glad: { fine: 0.004, coarse: 0.004, dots: 0 } };
export class FilmSim {
  constructor({ w = 1080, h = 1920, f = 0.886, k1 = 0.006, jaw = 'upper', surf = 'stippen', sheet = true, dist = 200, el = [52, 62], turns = 1, frames = 72, noise = 1.2, blur = 0.75, shake = 1, seed = 3, ss = 2, soup = null, bump = 0.06, lamp = null, dots = null } = {}) { // lamp: vaste plek van het licht (anders de lamp van de telefoon)
    Object.assign(this, { w, h, jaw, sheet, dist, el, turns, n: frames, noise, blur, shake, seed, ss, bump }); this.skin = { ...SKIN[surf], ...(dots ? { dots } : {}) }; this.lamp = lamp; this.K = { f: f * Math.max(w, h), cx: (w - 1) / 2, cy: (h - 1) / 2, k1 }; this.model = soup ? { soup, tissue: soup } : plaster({ jaw }); this.td = texture('disc', 2 * DISC.radius, 2 * DISC.radius, DISC.radius, DISC.radius);
    const M = this.model.soup, n = M.length / 9, N = this.N = new Float32Array(M.length), id = new Map(), sum = []; const key = i => `${Math.round(M[i] * 500)},${Math.round(M[i + 1] * 500)},${Math.round(M[i + 2] * 500)}`, V = new Int32Array(n * 3); // ronde normalen, scherp bij randen
    const fn = new Float32Array(n * 3); for (let t = 0; t < n; t++) { const o = t * 9, c = X3([M[o + 3] - M[o], M[o + 4] - M[o + 1], M[o + 5] - M[o + 2]], [M[o + 6] - M[o], M[o + 7] - M[o + 1], M[o + 8] - M[o + 2]]); fn.set(c, t * 3); for (let k = 0; k < 3; k++) { const q = key(o + k * 3); let v = id.get(q); if (v === undefined) { v = sum.length; id.set(q, v); sum.push([0, 0, 0]); } V[t * 3 + k] = v; for (let a = 0; a < 3; a++) sum[v][a] += c[a]; } }
    for (let t = 0; t < n; t++) { const f0 = N3([fn[t * 3], fn[t * 3 + 1], fn[t * 3 + 2]].map(v => v || 1e-12)); for (let k = 0; k < 3; k++) { const s = N3(sum[V[t * 3 + k]].map(v => v || 1e-12)), g = D3(s, f0) > 0.6 ? s : f0; N.set(g, (t * 3 + k) * 3); } }
  }
  // camera i: rond het model, vrij steil van boven, met een beetje handbeweging; kijkt ongeveer naar het midden
  pose(i) {
    const u = i / Math.max(1, this.n - 1), r = rng(this.seed * 977 + 13), wob = k => { let s = 0; for (let q = 1; q <= 4; q++) s += Math.sin(2 * Math.PI * (u * (1.3 + q * 1.7) * this.turns + r())) * (r() - 0.5) / Math.sqrt(q); return s * k * this.shake; };
    const az = 2 * Math.PI * this.turns * u - 1.2, el = (this.el[0] + (this.el[1] - this.el[0]) * (0.5 - 0.5 * Math.cos(2 * Math.PI * u * 2))) * Math.PI / 180, d = this.dist + wob(14), tgt = [wob(7), wob(7), 14 + wob(3)], c = [d * Math.cos(el) * Math.cos(az), d * Math.cos(el) * Math.sin(az), 14 + d * Math.sin(el)], z = N3(tgt.map((v, k) => v - c[k])), roll = wob(0.12), x0 = N3(X3(z, [0, 0, 1])), y0 = X3(z, x0), x = x0.map((v, k) => v * Math.cos(roll) + y0[k] * Math.sin(roll)), y = X3(z, x);
    return { R: [...x, ...y, ...z], t: [-D3(x, c), -D3(y, c), -D3(z, c)], c };
  }
  // één beeld als grijswaarden (Uint8Array w × h)
  frame(i) {
    const { w, h, ss, K, skin } = this, W = w * ss, H = h * ss, p = this.pose(i), { R, t, c } = p, zb = this.zb ??= new Float32Array(W * H), img = new Float32Array(w * h), M = this.model.soup, N = this.N, n = M.length / 9, f = K.f * ss, cx = (K.cx + 0.5) * ss - 0.5, cy = (K.cy + 0.5) * ss - 0.5, part = 1 / (ss * ss); zb.fill(1e9);
    const [q0, q1, q2] = this.lamp ?? c, P = new Float64Array(9), U = new Float64Array(6), amb = 0.28, lamp = 0.62 * (this.lamp ? q0 * q0 + q1 * q1 + q2 * q2 : 200 * 200), shade = (x, y, z, nx, ny, nz, alb) => { const lx = q0 - x, ly = q1 - y, lz = q2 - z, d2 = lx * lx + ly * ly + lz * lz, co = Math.max(0, (nx * lx + ny * ly + nz * lz) / Math.sqrt(d2)); return alb * (amb * (0.75 + 0.25 * nz) + lamp * co / d2); };
    // ondergrond: het scanblad op een tafel met wat tekening
    const floor = (X, Y) => { const x = (X - cx) / f, y = (Y - cy) / f; let a = x, b = y; for (let k = 0; k < 3; k++) { const d = 1 + K.k1 * (a * a + b * b); a = x / d; b = y / d; } const dx = R[0] * a + R[3] * b + R[6], dy = R[1] * a + R[4] * b + R[7], dz = R[2] * a + R[5] * b + R[8]; if (dz >= -1e-6) return 0.1; const s = -c[2] / dz, px = c[0] + dx * s, py = c[1] + dy * s, rr = px * px + py * py; let alb; if (this.sheet && rr < DISC.radius ** 2) alb = this.td.at(px, py) ? 0.05 : 0.84 + 0.006 * grain(px * 3, py * 3, 1.5); else alb = 0.36 + 0.05 * grain(px * 0.35, py * 2.2, 3.5) + 0.04 * grain(px * 1.9, py * 1.9, 9.5) + 0.03 * grain(px * 0.11, py * 0.13, 5.5); return shade(px, py, 0, 0, 0, 1, alb); };
    const sh = this.sh ??= new Float32Array(W * H); sh.fill(-1);
    for (let q = 0; q < n; q++) {
      const o = q * 9; let bad = false; for (let k = 0; k < 3; k++) { const x = M[o + k * 3], y = M[o + k * 3 + 1], z = M[o + k * 3 + 2], a = R[0] * x + R[1] * y + R[2] * z + t[0], b = R[3] * x + R[4] * y + R[5] * z + t[1], e = R[6] * x + R[7] * y + R[8] * z + t[2]; if (e < 5) { bad = true; break; } const u = a / e, v = b / e, d = 1 + K.k1 * (u * u + v * v); U[k * 2] = cx + f * u * d; U[k * 2 + 1] = cy + f * v * d; P[k] = 1 / e; } if (bad) continue;
      const x0 = U[0], y0 = U[1], x1 = U[2], y1 = U[3], x2 = U[4], y2 = U[5], D = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (!(D > 1e-9 || D < -1e-9)) continue; const ax = Math.max(0, Math.ceil(Math.min(x0, x1, x2))), bx = Math.min(W - 1, Math.floor(Math.max(x0, x1, x2))), ay = Math.max(0, Math.ceil(Math.min(y0, y1, y2))), by = Math.min(H - 1, Math.floor(Math.max(y0, y1, y2)));
      for (let Y = ay; Y <= by; Y++) for (let X = ax; X <= bx; X++) {
        const w1 = ((X - x0) * (y2 - y0) - (x2 - x0) * (Y - y0)) / D, w2 = ((x1 - x0) * (Y - y0) - (X - x0) * (y1 - y0)) / D, w0 = 1 - w1 - w2; if (w0 < -1e-7 || w1 < -1e-7 || w2 < -1e-7) continue; const iz = w0 * P[0] + w1 * P[1] + w2 * P[2], z = 1 / iz, k = Y * W + X; if (z >= zb[k]) continue; zb[k] = z;
        const a = w0 * P[0] * z, b = w1 * P[1] * z, e = w2 * P[2] * z, px = a * M[o] + b * M[o + 3] + e * M[o + 6], py = a * M[o + 1] + b * M[o + 4] + e * M[o + 7], pz = a * M[o + 2] + b * M[o + 5] + e * M[o + 8]; let nx = a * N[o] + b * N[o + 3] + e * N[o + 6], ny = a * N[o + 1] + b * N[o + 4] + e * N[o + 7], nz = a * N[o + 2] + b * N[o + 5] + e * N[o + 8];
        const g1 = grain(px * 3.1, py * 3.1, pz * 3.1), g2 = grain(px * 0.6 + 7, py * 0.6, pz * 0.6); let alb = 0.72 * (1 + skin.fine * 1.4 * g1 + skin.coarse * 1.4 * g2); if (this.bump) { nx += this.bump * grain(px * 2.2 + 11, py * 2.2, pz * 2.2); ny += this.bump * grain(px * 2.2, py * 2.2 + 23, pz * 2.2); nz += this.bump * grain(px * 2.2, py * 2.2, pz * 2.2 + 31); }
        if (skin.dots) { const G = 1.1, i0 = Math.floor(px / G), j0 = Math.floor(py / G), k0 = Math.floor(pz / G); for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) for (let s = -1; s <= 1; s++) { const A = i0 + u, B = j0 + v, C = k0 + s, hsh = Math.imul(A * 73856093 ^ B * 19349663 ^ C * 83492791, 2654435761) >>> 0; if ((hsh & 1023) / 1023 > skin.dots * 0.55) continue; const qx = (A + (hsh >>> 10 & 127) / 127) * G - px, qy = (B + (hsh >>> 17 & 127) / 127) * G - py, qz = (C + (hsh >>> 24 & 127) / 127) * G - pz, rd = 0.14 + 0.3 * ((hsh >>> 5 & 63) / 63) ** 2, d2 = qx * qx + qy * qy + qz * qz; if (d2 < rd * rd) alb *= 0.42; } }
        const l = Math.hypot(nx, ny, nz); sh[k] = shade(px, py, pz, nx / l, ny / l, nz / l, alb);
      }
    }
    for (let Y = 0, k = 0; Y < H; Y++) { const r = Math.floor(Y / ss) * w; for (let X = 0; X < W; X++, k++) { const v = sh[k] >= 0 ? sh[k] : floor(X, Y); img[r + Math.floor(X / ss)] += v * part; } }
    return this.develop(img, i);
  }
  develop(img, i) { // onscherpte, gamma, ruis
    const { w, h } = this, s = this.blur, g = [0, 1, 2, 3].map(k => Math.exp(-k * k / (2 * s * s))), q = g[0] + 2 * (g[1] + g[2] + g[3]), tmp = new Float32Array(w * h), out = new Uint8Array(w * h), rnd = rng(this.seed * 31 + i * 7919 + 5);
    for (let y = 0; y < h; y++) for (let x = 0, o = y * w; x < w; x++, o++) { let v = g[0] * img[o]; for (let k = 1; k < 4; k++) v += g[k] * (img[y * w + Math.max(0, x - k)] + img[y * w + Math.min(w - 1, x + k)]); tmp[o] = v / q; }
    for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o++) { let v = g[0] * tmp[o]; for (let k = 1; k < 4; k++) v += g[k] * (tmp[Math.max(0, y - k) * w + x] + tmp[Math.min(h - 1, y + k) * w + x]); v = GAM[Math.max(0, Math.min(4096, Math.round(v / q * 4096)))] + this.noise * (rnd() + rnd() + rnd() + rnd() - 2) * 1.732; out[o] = Math.max(0, Math.min(255, Math.round(v))); }
    return out;
  }
}
