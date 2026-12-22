// v92: nagebootste camerabeelden voor de lijnscan: draaischijf en wandkaart met merktekens, een gipsmodel van een demokaak en
// een lijnlaser, gezien door een telefoon (perspectief, lichte lensvervorming, onscherpte, ruis, gamma). Zo is de hele meting
// te toetsen tegen een kaak waarvan de vorm precies bekend is.
import { MARKERS, DISC, WALL, inkAt } from '../js/scan/blad.js';
import { rodrigues, mul, apply } from '../js/scan/camera.js';
import { anatomicJaw } from '../js/demo.js';
import { weld, boundaryLoops } from '../js/mesh.js';
import { TriBVH } from '../js/bvh.js';

// kaakoppervlak met zijwanden en bodem, bodem op z = 0, midden op de as
export function plaster({ jaw = 'upper', base = 10, ...o } = {}) {
  const soup = anatomicJaw({ jaw, ...o }).soup; let zmin = Infinity, cx = 0, cy = 0; const n = soup.length / 3; for (let i = 0; i < soup.length; i += 3) { zmin = Math.min(zmin, soup[i + 2]); cx += soup[i] / n; cy += soup[i + 1] / n; }
  const S = new Float32Array(soup.length); for (let i = 0; i < soup.length; i += 3) { S[i] = soup[i] - cx; S[i + 1] = soup[i + 1] - cy; S[i + 2] = soup[i + 2] - zmin + base; }
  const m = weld(S, 1e-5), P = m.positions, loops = boundaryLoops(m).loops.sort((a, b) => b.length - a.length), L = loops[0], extra = [], p = i => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]; let c = [0, 0, 0]; for (const v of L) { const q = p(v); c[0] += q[0] / L.length; c[1] += q[1] / L.length; }
  for (let k = 0; k < L.length; k++) { const a = p(L[k]), b = p(L[(k + 1) % L.length]), a0 = [a[0], a[1], 0], b0 = [b[0], b[1], 0]; extra.push(...a, ...a0, ...b, ...b, ...a0, ...b0, ...c, ...b0, ...a0); }
  const all = new Float32Array(S.length + extra.length); all.set(S); all.set(extra, S.length); return { soup: all, tissue: S };
}
const N3 = v => { const l = Math.hypot(...v); return v.map(x => x / l); }, X3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], D3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// merktekens als kaartje van 0,25 mm per vakje, zodat een beeldpunt in één stap zijn kleur heeft
export const RES = 8, texture = (on, w, h, ox, oy) => { const T = new Uint8Array(w * RES * h * RES); for (const m of MARKERS.filter(q => q.on === on)) { const [a, b, , d] = m.c, e = [b[0] - a[0], b[1] - a[1]], f = [d[0] - a[0], d[1] - a[1]], s2 = e[0] ** 2 + e[1] ** 2, xs = m.c.map(q => q[0]), ys = m.c.map(q => q[1]); for (let j = Math.floor((Math.min(...ys) + oy) * RES); j <= (Math.max(...ys) + oy) * RES; j++) for (let i = Math.floor((Math.min(...xs) + ox) * RES); i <= (Math.max(...xs) + ox) * RES; i++) { const x = (i + 0.5) / RES - ox - a[0], y = (j + 0.5) / RES - oy - a[1], u = (x * e[0] + y * e[1]) / s2, v = (x * f[0] + y * f[1]) / s2; if (u >= 0 && v >= 0 && u < 1 && v < 1 && inkAt(m.id, u, v)) T[j * w * RES + i] = 1; } } return { T, w: w * RES, at: (x, y) => T[Math.floor((y + oy) * RES) * w * RES + Math.floor((x + ox) * RES)] }; };
const GAMMA = Uint8ClampedArray.from({ length: 4097 }, (_, i) => { const c = i / 4096; return 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055) + 0.5; });

export class LijnSim {
  constructor({ w = 540, h = 960, frames = 120, turns = 1, jaw = 'upper', f = 1.351, k1 = 0.03, dist = 285, el = 58, noise = 0.02, seed = 3, laser = 1.5, sigma = 0.34, color = 'red', wallTilt = 2, soup = null, lamp = [150, -185, 340], aim = 2 } = {}) { // standaard: telefoon rechtop, vrij steil van boven, zoals de uitleg zegt
    Object.assign(this, { w, h, n: frames, turns, noise, laser, sigma, color, seed, lamp, aim }); this.model = soup ? { soup, tissue: soup } : plaster({ jaw }); this.bvh = new TriBVH(this.model.soup); this.K = { f: f * w, cx: w / 2, cy: h / 2, k1 };
    const e = el * Math.PI / 180, tgt = [0, 12, 18], c = [8, tgt[1] - dist * Math.cos(e), tgt[2] + dist * Math.sin(e)], z = N3(tgt.map((v, k) => v - c[k])), x = N3(X3(z, [0, 0, 1])), y = X3(z, x); this.cam = c; this.R = [...x, ...y, ...z]; this.t = [-D3(x, c), -D3(y, c), -D3(z, c)];
    const tl = wallTilt * Math.PI / 180; this.wall = { o: [3, 86, -1.2], x: [1, 0, 0], y: [0, Math.sin(tl), Math.cos(tl)] }; this.wall.n = X3(this.wall.x, this.wall.y);
    this.td = texture('disc', 2 * DISC.radius, 2 * DISC.radius, DISC.radius, DISC.radius); this.tw = texture('wall', WALL.width, WALL.height, WALL.width / 2, 0); this.fixed();
  }
  // Per beeldpunt 2 × 2 stralen naar de vaste omgeving (scherpe randen van de merktekens), één keer uitrekenen; het model krijgt
  // één straal per beeldpunt.
  fixed() {
    const { w, h, K, R, cam, wall } = this, n = w * h * 4; this.hitT = new Float32Array(n); this.kind = new Uint8Array(n); this.ua = new Float32Array(n); this.ub = new Float32Array(n); this.dir = new Float32Array(w * h * 3); this.near = [];
    const dirAt = (u, v) => { const xd = (u - K.cx) / K.f, yd = (v - K.cy) / K.f; let X = xd, Y = yd; for (let k = 0; k < 4; k++) { const d = 1 + K.k1 * (X * X + Y * Y); X = xd / d; Y = yd / d; } return N3([R[0] * X + R[3] * Y + R[6], R[1] * X + R[4] * Y + R[7], R[2] * X + R[5] * Y + R[8]]); };
    for (let y = 0, i = 0, c = 0; y < h; y++) for (let x = 0; x < w; x++, c++) {
      const dc = dirAt(x, y); this.dir.set(dc, c * 3); const oc = [cam[0], cam[1], cam[2] - 18], bb = D3(oc, dc); if (bb * bb - (D3(oc, oc) - 58 * 58) > 0) this.near.push(c);
      for (let s = 0; s < 4; s++, i++) {
        const d = dirAt(x - 0.25 + 0.5 * (s & 1), y - 0.25 + 0.5 * (s >> 1)); let t = 1e9, kind = 0, a = 0, b = 0;
        if (d[2] < 0) { const q = -cam[2] / d[2], px = cam[0] + d[0] * q, py = cam[1] + d[1] * q; if (px * px + py * py < DISC.radius ** 2) { t = q; kind = 1; a = px; b = py; } else { t = (-1.2 - cam[2]) / d[2]; kind = 2; } }
        const dn = D3(d, wall.n); if (Math.abs(dn) > 1e-6) { const q = D3(wall.o.map((v2, k) => v2 - cam[k]), wall.n) / dn; if (q > 0 && q < t) { const p = cam.map((v2, k) => v2 + d[k] * q - wall.o[k]), A = D3(p, wall.x), B = D3(p, wall.y); if (Math.abs(A) < WALL.width / 2 - 0.1 && B > 0 && B < WALL.height - 0.1) { t = q; kind = 3; a = A; b = B; } } }
        this.hitT[i] = t; this.kind[i] = kind; this.ua[i] = a; this.ub[i] = b;
      }
    }
  }
  pose(i) { const u = i / this.n, ph = u * 5, side = u < 0.5 || this.turns < 2 ? -1 : 1, [lx, ly, lz] = this.lamp, src = [side * lx + 1.2 * Math.sin(9 * ph), ly + Math.cos(7 * ph), lz + 0.8 * Math.sin(11 * ph)], aim = [this.aim * Math.sin(2 * Math.PI * ph), 0, 15], dir = N3(aim.map((v, k) => v - src[k])); return { ang: 2 * Math.PI * this.turns * u, src, n: N3(X3(dir, N3([0.02 * Math.sin(5 * ph), 0, 1]))) }; }
  frame(i, { laser = this.laser } = {}) {
    const { w, h, cam, wall, sigma } = this, { ang, src, n: ln } = this.pose(i), ca = Math.cos(ang), sa = Math.sin(ang), lamp = N3([-0.35, -0.55, 0.8]), L0 = D3(src, ln); let s = (this.seed * 7919 + i * 104729 + 1) >>> 0; const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
    this.tb ??= new Float32Array(w * h); this.face ??= new Int32Array(w * h); const tb = this.tb, face = this.face; face.fill(-1); const o2 = [cam[0] * ca + cam[1] * sa, -cam[0] * sa + cam[1] * ca, cam[2]]; // model draait mee met de schijf
    for (const k of this.near) { const dx = this.dir[k * 3], dy = this.dir[k * 3 + 1], dz = this.dir[k * 3 + 2], far = this.hitT[k * 4], t = this.bvh.ray(o2[0], o2[1], o2[2], dx * ca + dy * sa, -dx * sa + dy * ca, dz, 1e-4, far); if (t < far) { tb[k] = t; face[k] = this.bvh.face; } }
    const img = new Float32Array(w * h * 3), M = this.model.soup, red = this.color === 'red';
    for (let c = 0; c < w * h; c++) {
      const f = face[c], many = f >= 0 ? 1 : 4, dx = this.dir[c * 3], dy = this.dir[c * 3 + 1], dz = this.dir[c * 3 + 2];
      for (let q = 0; q < many; q++) {
        const k = c * 4 + q, kind = f >= 0 ? 4 : this.kind[k]; if (!kind) continue; const t = f >= 0 ? tb[c] : this.hitT[k]; let px = cam[0] + dx * t, py = cam[1] + dy * t, pz = cam[2] + dz * t, r, g, b, nx = 0, ny = 0, nz = 1;
        if (kind === 1) { const a = this.ua[k], e = this.ub[k]; px = a; py = e; pz = 0; r = g = b = this.td.at(a * ca + e * sa, -a * sa + e * ca) ? 0.05 : 0.86; } else if (kind === 2) { r = 0.34; g = 0.27; b = 0.2; } else if (kind === 3) { const a = this.ua[k], e = this.ub[k]; r = g = b = this.tw.at(a, e) ? 0.05 : 0.86; [nx, ny, nz] = wall.n; px = wall.o[0] + a * wall.x[0] + e * wall.y[0]; py = wall.o[1] + a * wall.x[1] + e * wall.y[1]; pz = wall.o[2] + a * wall.x[2] + e * wall.y[2]; }
        else { const o = f * 9, e1 = [M[o + 3] - M[o], M[o + 4] - M[o + 1], M[o + 5] - M[o + 2]], e2 = [M[o + 6] - M[o], M[o + 7] - M[o + 1], M[o + 8] - M[o + 2]], v = N3(X3(e1, e2)); nx = v[0] * ca - v[1] * sa; ny = v[0] * sa + v[1] * ca; nz = v[2]; if (nx * dx + ny * dy + nz * dz > 0) { nx = -nx; ny = -ny; nz = -nz; } r = 0.83; g = 0.78; b = 0.68; }
        const lit = 0.3 + 0.55 * Math.max(0, nx * lamp[0] + ny * lamp[1] + nz * lamp[2]); let las = 0; const dd = px * ln[0] + py * ln[1] + pz * ln[2] - L0;
        if (laser && Math.abs(dd) < 3.5 * sigma) { const lx = src[0] - px, ly = src[1] - py, lz = src[2] - pz, len = Math.hypot(lx, ly, lz), cs = (nx * lx + ny * ly + nz * lz) / len; if (cs > 0) { const qx = px + nx * 0.03, qy = py + ny * 0.03, qz = pz + nz * 0.03; this.bvh.ray(qx * ca + qy * sa, -qx * sa + qy * ca, qz, (lx * ca + ly * sa) / len, (-lx * sa + ly * ca) / len, lz / len, 1e-4, len - 1); if (this.bvh.face < 0) las = laser * cs * Math.exp(-dd * dd / (2 * sigma * sigma)) * (0.65 + 0.7 * rnd()); } }
        const p = c * 3, part = 1 / many; img[p] += r * (lit + las * (red ? 1 : 0.06)) * part; img[p + 1] += g * (0.96 * lit + las * (red ? 0.07 : 1)) * part; img[p + 2] += b * (0.88 * lit + las * 0.06) * part;
      }
    }
    // onscherpte (σ ± 0,7 pixel), ruis, gamma
    const tmp = new Float32Array(img.length), out = new Uint8ClampedArray(w * h * 4), G = [0.0266, 0.2297, 0.4874]; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) { const a = (X) => img[(y * w + Math.min(w - 1, Math.max(0, X))) * 3 + c]; tmp[(y * w + x) * 3 + c] = G[2] * a(x) + G[1] * (a(x - 1) + a(x + 1)) + G[0] * (a(x - 2) + a(x + 2)); }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { for (let c = 0; c < 3; c++) { const a = (Y) => tmp[(Math.min(h - 1, Math.max(0, Y)) * w + x) * 3 + c]; let v = G[2] * a(y) + G[1] * (a(y - 1) + a(y + 1)) + G[0] * (a(y - 2) + a(y + 2)); v += this.noise * Math.sqrt(0.5 * v + 0.02) * (rnd() + rnd() + rnd() - 1.5) * 2; out[(y * w + x) * 4 + c] = GAMMA[Math.max(0, Math.min(4096, Math.round(v * 4096)))]; } out[(y * w + x) * 4 + 3] = 255; }
    return out;
  }
}
