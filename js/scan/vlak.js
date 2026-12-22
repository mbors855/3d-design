// v92: van losse gemeten punten naar een scanoppervlak. Elk punt krijgt een richting (uit zijn buren, naar de camera toe);
// het oppervlak is de plek waar het gewogen gemiddelde van de plaatselijke raakvlakken nul is, op een fijn raster. Waar te
// weinig gemeten is blijft een gat: er wordt niets verzonnen.

// Puntenwolk als groeiende arrays: p (xyz), c (camerapositie per punt, voor de richting) en w (gewicht: hoek × helderheid)
export class Cloud {
  constructor() { this.n = 0; this.p = new Float32Array(30000); this.c = new Float32Array(30000); this.w = new Float32Array(10000); }
  add(x, y, z, cx, cy, cz, w) { if (this.n * 3 + 3 > this.p.length) { for (const k of ['p', 'c', 'w']) { const a = new Float32Array(this[k].length * 2); a.set(this[k]); this[k] = a; } } const o = this.n * 3; this.p[o] = x; this.p[o + 1] = y; this.p[o + 2] = z; this.c[o] = cx; this.c[o + 1] = cy; this.c[o + 2] = cz; this.w[this.n++] = w; }
}
class Grid { // punten in vakjes, gesorteerd (telsort), zodat buren zoeken geen geheugen kost
  constructor(p, n, h) {
    this.h = h; let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < n * 3; i++) { const k = i % 3; if (p[i] < lo[k]) lo[k] = p[i]; if (p[i] > hi[k]) hi[k] = p[i]; }
    this.lo = lo.map(v => v - h); this.d = hi.map((v, k) => Math.ceil((v - this.lo[k]) / h) + 2); const m = this.d[0] * this.d[1] * this.d[2]; this.start = new Uint32Array(m + 1); this.cell = new Uint32Array(n);
    for (let i = 0; i < n; i++) { const c = this.at(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); this.cell[i] = c; this.start[c + 1]++; } for (let c = 0; c < m; c++) this.start[c + 1] += this.start[c];
    const fill = this.start.slice(0, m); this.idx = new Uint32Array(n); for (let i = 0; i < n; i++) this.idx[fill[this.cell[i]]++] = i;
  }
  at(x, y, z) { const a = Math.floor((x - this.lo[0]) / this.h), b = Math.floor((y - this.lo[1]) / this.h), c = Math.floor((z - this.lo[2]) / this.h); return (c * this.d[1] + b) * this.d[0] + a; }
  each(x, y, z, f) { const a = Math.floor((x - this.lo[0]) / this.h), b = Math.floor((y - this.lo[1]) / this.h), c = Math.floor((z - this.lo[2]) / this.h), [dx, dy, dz] = this.d; for (let k = Math.max(0, c - 1); k <= Math.min(dz - 1, c + 1); k++) for (let j = Math.max(0, b - 1); j <= Math.min(dy - 1, b + 1); j++) { const r = (k * dy + j) * dx, s = this.start[r + Math.max(0, a - 1)], e = this.start[r + Math.min(dx - 1, a + 1) + 1]; for (let q = s; q < e; q++) f(this.idx[q]); } }
}
// kleinste eigenvector van een symmetrische 3×3 (xx, xy, xz, yy, yz, zz)
function smallest(a, b, c, d, e, f) {
  const q = (a + d + f) / 3, p1 = b * b + c * c + e * e, p2 = (a - q) ** 2 + (d - q) ** 2 + (f - q) ** 2 + 2 * p1, p = Math.sqrt(p2 / 6) || 1e-12, A = (a - q) / p, B = b / p, C = c / p, D = (d - q) / p, E = e / p, F = (f - q) / p, r = Math.max(-1, Math.min(1, (A * (D * F - E * E) - B * (B * F - E * C) + C * (B * E - D * C)) / 2)), ph = Math.acos(r) / 3, l = q + 2 * p * Math.cos(ph + 2 * Math.PI / 3);
  const r0 = [a - l, b, c], r1 = [b, d - l, e], r2 = [c, e, f - l], cr = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; let best = [0, 0, 1], m = 0; for (const v of [cr(r0, r1), cr(r0, r2), cr(r1, r2)]) { const s = v[0] ** 2 + v[1] ** 2 + v[2] ** 2; if (s > m) { m = s; best = v; } } const n = Math.sqrt(m) || 1; return [best[0] / n, best[1] / n, best[2] / n, l, 3 * q];
}
// Uitbijters weg en richtingen bepalen. Een punt blijft als het in een vlakje van zijn buren past.
export function orient(cloud, { radius = 0.9, minN = 10 } = {}) {
  const { p, c, w, n } = cloud, G = new Grid(p, n, radius), N = new Float32Array(n * 3), keep = new Uint8Array(n), r2 = radius * radius; let kept = 0; const res = [];
  for (let i = 0; i < n; i++) {
    const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2]; let m = 0, s = 0, sx = 0, sy = 0, sz = 0, xx = 0, xy = 0, xz = 0, yy = 0, yz = 0, zz = 0;
    G.each(x, y, z, j => { const a = p[j * 3] - x, b = p[j * 3 + 1] - y, d = p[j * 3 + 2] - z, q = a * a + b * b + d * d; if (q > r2) return; const k = (1 - q / r2) * w[j]; m++; s += k; sx += k * a; sy += k * b; sz += k * d; xx += k * a * a; xy += k * a * b; xz += k * a * d; yy += k * b * b; yz += k * b * d; zz += k * d * d; });
    if (m < minN || !(s > 0)) continue; sx /= s; sy /= s; sz /= s; const e = smallest(xx / s - sx * sx, xy / s - sx * sy, xz / s - sx * sz, yy / s - sy * sy, yz / s - sy * sz, zz / s - sz * sz), sd = Math.sqrt(Math.max(0, e[3])); if (e[3] > 0.2 * e[4]) continue; // geen vlakje maar een wolk
    const off = -(sx * e[0] + sy * e[1] + sz * e[2]); if (Math.abs(off) > 2.5 * sd + 0.06) continue; const f = (c[i * 3] - x) * e[0] + (c[i * 3 + 1] - y) * e[1] + (c[i * 3 + 2] - z) * e[2] < 0 ? -1 : 1; N[i * 3] = f * e[0]; N[i * 3 + 1] = f * e[1]; N[i * 3 + 2] = f * e[2]; keep[i] = 1; kept++; if (i % 17 === 0) res.push(sd);
  }
  res.sort((a, b) => a - b); return { N, keep, kept, noise: res.length ? res[res.length >> 1] : 0 };
}
// Oppervlak (open, met gaten waar niet gemeten is) als driehoeken: surface nets op een dun gevuld raster
export function surface(cloud, { N, keep }, { step = 0.4, radius = 0.8, minW = 3 } = {}) {
  const idx = []; for (let i = 0; i < cloud.n; i++) if (keep[i]) idx.push(i); const n = idx.length; if (n < 50) return new Float32Array(0);
  const p = new Float32Array(n * 3), q = new Float32Array(n * 3), w = new Float32Array(n); idx.forEach((i, k) => { for (let a = 0; a < 3; a++) { p[k * 3 + a] = cloud.p[i * 3 + a]; q[k * 3 + a] = N[i * 3 + a]; } w[k] = cloud.w[i]; });
  const G = new Grid(p, n, radius), lo = [0, 1, 2].map(k => G.lo[k] - step), D = [0, 1, 2].map(k => Math.ceil((G.d[k] * radius + 2 * step) / step) + 2), id = (x, y, z) => (z * D[1] + y) * D[0] + x, val = new Map(), r2 = radius * radius;
  const value = (x, y, z) => { // getekende afstand tot de plaatselijke raakvlakken; NaN = te weinig gemeten
    const k = id(x, y, z); let v = val.get(k); if (v !== undefined) return v; const X = lo[0] + x * step, Y = lo[1] + y * step, Z = lo[2] + z * step; let s = 0, d = 0, m = 0, nx = 0, ny = 0, nz = 0;
    G.each(X, Y, Z, j => { const a = X - p[j * 3], b = Y - p[j * 3 + 1], c = Z - p[j * 3 + 2], e = a * a + b * b + c * c; if (e > r2) return; const t = 1 - e / r2, g = t * t * w[j]; s += g; d += g * (a * q[j * 3] + b * q[j * 3 + 1] + c * q[j * 3 + 2]); nx += g * q[j * 3]; ny += g * q[j * 3 + 1]; nz += g * q[j * 3 + 2]; m++; });
    v = m >= minW && Math.hypot(nx, ny, nz) > 0.55 * s ? d / s : NaN; val.set(k, v); return v;
  };
  // alleen cellen vlak bij punten bekijken
  const cells = new Set(); for (let i = 0; i < n; i++) { const a = [0, 1, 2].map(k => Math.floor((p[i * 3 + k] - lo[k]) / step)); for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) cells.add(id(a[0] + dx, a[1] + dy, a[2] + dz)); }
  const vert = new Map(), V = []; const C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (const k of cells) {
    const x = k % D[0], y = Math.floor(k / D[0]) % D[1], z = Math.floor(k / (D[0] * D[1])), v = C.map(o => value(x + o[0], y + o[1], z + o[2])); let neg = 0, bad = false; for (const a of v) { if (Number.isNaN(a)) { bad = true; break; } if (a < 0) neg++; } if (bad || !neg || neg === 8) continue;
    let sx = 0, sy = 0, sz = 0, m = 0; for (const [a, b] of E) if ((v[a] < 0) !== (v[b] < 0)) { const t = v[a] / (v[a] - v[b]); sx += C[a][0] + t * (C[b][0] - C[a][0]); sy += C[a][1] + t * (C[b][1] - C[a][1]); sz += C[a][2] + t * (C[b][2] - C[a][2]); m++; }
    vert.set(k, V.length / 3); V.push(lo[0] + (x + sx / m) * step, lo[1] + (y + sy / m) * step, lo[2] + (z + sz / m) * step);
  }
  const out = [], quad = (a, b, c, d, flip) => { if (a === undefined || b === undefined || c === undefined || d === undefined) return; const t = flip ? [a, d, c, a, c, b] : [a, b, c, a, c, d]; for (const i of t) out.push(V[i * 3], V[i * 3 + 1], V[i * 3 + 2]); };
  for (const k of vert.keys()) {
    const x = k % D[0], y = Math.floor(k / D[0]) % D[1], z = Math.floor(k / (D[0] * D[1])), g = (a, b, c) => vert.get(id(a, b, c)), o = value(x, y, z);
    for (const [ax, f] of [[0, [[0, -1, 0], [0, -1, -1], [0, 0, -1]]], [1, [[0, 0, -1], [-1, 0, -1], [-1, 0, 0]]], [2, [[-1, 0, 0], [-1, -1, 0], [0, -1, 0]]]]) { const e = value(x + (ax === 0), y + (ax === 1), z + (ax === 2)); if ((o < 0) === (e < 0) || Number.isNaN(o) || Number.isNaN(e)) continue; quad(g(x, y, z), g(x + f[0][0], y + f[0][1], z + f[0][2]), g(x + f[1][0], y + f[1][1], z + f[1][2]), g(x + f[2][0], y + f[2][1], z + f[2][2]), o >= 0); }
  }
  return Float32Array.from(out);
}
