// v92: van losse gemeten punten naar een scanoppervlak. Elk punt krijgt een richting (uit zijn buren, naar de camera toe);
// het oppervlak is de plek waar het gewogen gemiddelde van de plaatselijke raakvlakken nul is, op een fijn raster. Waar te
// weinig gemeten is blijft een gat: er wordt niets verzonnen.

// Puntenwolk als groeiende arrays: p (xyz), c (camerapositie per punt, voor de richting) en w (gewicht: hoek × helderheid)
export class Cloud {
  constructor() { this.n = 0; this.p = new Float32Array(30000); this.c = new Float32Array(30000); this.w = new Float32Array(10000); }
  add(x, y, z, cx, cy, cz, w) { if (this.n * 3 + 3 > this.p.length) { for (const k of ['p', 'c', 'w']) { const a = new Float32Array(this[k].length * 2); a.set(this[k]); this[k] = a; } } this.set(this.n++, x, y, z, cx, cy, cz, w); }
  set(i, x, y, z, cx, cy, cz, w) { const o = i * 3; this.p[o] = x; this.p[o + 1] = y; this.p[o + 2] = z; this.c[o] = cx; this.c[o + 1] = cy; this.c[o + 2] = cz; this.w[i] = w; }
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
// kleinste eigenvector van een symmetrische 3×3 (xx, xy, xz, yy, yz, zz): [x, y, z, kleinste, middelste, grootste spreiding]
function smallest(a, b, c, d, e, f) {
  const q = (a + d + f) / 3, p1 = b * b + c * c + e * e, p2 = (a - q) ** 2 + (d - q) ** 2 + (f - q) ** 2 + 2 * p1, p = Math.sqrt(p2 / 6) || 1e-12, A = (a - q) / p, B = b / p, C = c / p, D = (d - q) / p, E = e / p, F = (f - q) / p, r = Math.max(-1, Math.min(1, (A * (D * F - E * E) - B * (B * F - E * C) + C * (B * E - D * C)) / 2)), ph = Math.acos(r) / 3, l = q + 2 * p * Math.cos(ph + 2 * Math.PI / 3), top = q + 2 * p * Math.cos(ph);
  const r0 = [a - l, b, c], r1 = [b, d - l, e], r2 = [c, e, f - l], cr = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; let best = [0, 0, 1], m = 0; for (const v of [cr(r0, r1), cr(r0, r2), cr(r1, r2)]) { const s = v[0] ** 2 + v[1] ** 2 + v[2] ** 2; if (s > m) { m = s; best = v; } } const n = Math.sqrt(m) || 1; return [best[0] / n, best[1] / n, best[2] / n, l, 3 * q - l - top, top];
}
// Uitbijters weg en richtingen bepalen. Een punt blijft als het in een vlakje van zijn buren past. Liggen de buren allemaal op
// één laserlijn (snel gedraaid, ver van het midden), dan wordt verder gekeken tot er een tweede lijn bij zit.
export function orient(cloud, { radii = [0.9, 1.5, 2.4, 3.6], minN = 10, tell = () => {} } = {}) {
  const { p, c, w, n } = cloud, N = new Float32Array(n * 3), keep = new Uint8Array(n), res = []; let kept = 0, todo = Uint32Array.from({ length: n }, (_, i) => i);
  // een twijfelachtig punt (laag gewicht: aan de rand van een laserlijn) telt niet als heel punt mee bij 'zijn er hier genoeg?'
  const some = []; for (let i = 0; i < n; i += Math.max(1, n >> 12)) some.push(w[i]); some.sort((a, b) => a - b); const half = 0.5 * some[some.length >> 1] || 1, full = new Float32Array(n); for (let i = 0; i < n; i++) full[i] = Math.min(1, w[i] / half);
  const last = radii[radii.length - 1]; for (const R of radii) {
    const G = new Grid(p, n, R), r2 = R * R, next = []; let x, y, z, m, me, s, sx, sy, sz, xx, xy, xz, yy, yz, zz;
    const add = j => { const a = p[j * 3] - x, b = p[j * 3 + 1] - y, d = p[j * 3 + 2] - z, q = a * a + b * b + d * d; if (q > r2) return; const k = (1 - q / r2) * w[j]; m++; me += full[j]; s += k; sx += k * a; sy += k * b; sz += k * d; xx += k * a * a; xy += k * a * b; xz += k * a * d; yy += k * b * b; yz += k * b * d; zz += k * d * d; };
    for (let u = 0; u < todo.length; u++) {
      const i = todo[u]; x = p[i * 3]; y = p[i * 3 + 1]; z = p[i * 3 + 2]; m = me = s = sx = sy = sz = xx = xy = xz = yy = yz = zz = 0; G.each(x, y, z, add); if (R === radii[0] && (u & 16383) === 0) tell(u / n);
      if ((me < minN && (R !== last || m < minN)) || !(s > 0)) { next.push(i); continue; } sx /= s; sy /= s; sz /= s; const e = smallest(xx / s - sx * sx, xy / s - sx * sy, xz / s - sx * sz, yy / s - sy * sy, yz / s - sy * sz, zz / s - sz * sz); if (e[4] < 0.07 * e[5]) { next.push(i); continue; } // nog maar één lijn
      const sd = Math.sqrt(Math.max(0, e[3])); if (e[3] > 0.25 * (e[4] + e[5])) continue; // geen vlakje maar een wolk
      const off = -(sx * e[0] + sy * e[1] + sz * e[2]); if (Math.abs(off) > 2.5 * sd + 0.06) continue; const f = (c[i * 3] - x) * e[0] + (c[i * 3 + 1] - y) * e[1] + (c[i * 3 + 2] - z) * e[2] < 0 ? -1 : 1; N[i * 3] = f * e[0]; N[i * 3 + 1] = f * e[1]; N[i * 3 + 2] = f * e[2]; keep[i] = 1; kept++; if (R === radii[0] && i % 17 === 0) res.push(sd);
    }
    todo = next; if (!todo.length) break;
  }
  res.sort((a, b) => a - b); return { N, keep, kept, full, noise: res.length ? res[res.length >> 1] : 0 };
}
// Oppervlak (open, met gaten waar niet gemeten is) als driehoeken: surface nets op een raster. Het begint bij de punten en
// groeit van cel naar cel; waar de lijnen verder uit elkaar liggen kijkt het ruimer (tot `reach` mm), maar alleen tússen
// gemeten punten, niet erbuiten.
export function surface(cloud, { N, keep, full }, { step = 0.4, reach = 3, enough = 14 } = {}) {
  const idx = []; for (let i = 0; i < cloud.n; i++) if (keep[i]) idx.push(i); const n = idx.length; if (n < 50) return new Float32Array(0);
  const p = new Float32Array(n * 3), q = new Float32Array(n * 3), w = new Float32Array(n), part = new Float32Array(n); idx.forEach((i, k) => { for (let a = 0; a < 3; a++) { p[k * 3 + a] = cloud.p[i * 3 + a]; q[k * 3 + a] = N[i * 3 + a]; } w[k] = cloud.w[i]; part[k] = full?.[i] ?? 1; });
  const R = [0.8, 1.4, 2.2, reach], G = R.map(r => new Grid(p, n, r)), lo = G[0].lo.map(v => v + R[0] - reach - step), D = [0, 1, 2].map(k => Math.ceil((G[0].lo[k] + G[0].d[k] * R[0] + reach - lo[k]) / step) + 3), sy = D[0], sz = D[0] * D[1], total = sz * D[2], OPEN = 1e9, val = new Float32Array(total).fill(OPEN), vert = new Int32Array(total).fill(-1);
  let X, Y, Z, r2, m = 0, ids = new Int32Array(8192), dist = new Float32Array(8192);
  const take = j => { const a = X - p[j * 3], b = Y - p[j * 3 + 1], c = Z - p[j * 3 + 2], e = a * a + b * b + c * c; if (e > r2 || m >= 8192) return; ids[m] = j; dist[m++] = e; };
  const value = k => { // getekende afstand tot de plaatselijke raakvlakken; NaN = te weinig gemeten
    let v = val[k]; if (v !== OPEN) return v; X = lo[0] + (k % sy) * step; Y = lo[1] + (Math.floor(k / sy) % D[1]) * step; Z = lo[2] + Math.floor(k / sz) * step; v = NaN;
    for (let l = 0; l < R.length; l++) {
      r2 = R[l] * R[l]; m = 0; G[l].each(X, Y, Z, take); let me = 0; for (let t = 0; t < m; t++) me += part[ids[t]]; if (me < enough && l < R.length - 1) continue; if (m < 6) break; let rr = r2; if (l) { const e = Array.from({ length: m }, (_, t) => t).sort((a, b) => dist[a] - dist[b]); let sum = 0, t = 0; while (t < m - 1 && (sum += part[ids[e[t]]]) < enough) t++; rr = Math.min(r2, Math.max(R[0] * R[0], 1.7 * dist[e[t]])); }
      // punten van de achterkant van een smalle kam (tegengestelde richting) tellen niet mee
      let near = 0; for (let t = 1; t < m; t++) if (dist[t] < dist[near]) near = t; const o = ids[near] * 3, n0 = q[o], n1 = q[o + 1], n2 = q[o + 2]; let s = 0, d = 0, nx = 0, ny = 0, nz = 0;
      for (let t = 0; t < m; t++) { if (dist[t] >= rr) continue; const j = ids[t] * 3; if (q[j] * n0 + q[j + 1] * n1 + q[j + 2] * n2 < -0.25) continue; const h = 1 - dist[t] / rr, g = h * h * w[ids[t]]; s += g; d += g * ((X - p[j]) * q[j] + (Y - p[j + 1]) * q[j + 1] + (Z - p[j + 2]) * q[j + 2]); nx += g * q[j]; ny += g * q[j + 1]; nz += g * q[j + 2]; }
      if (s > 0 && Math.hypot(nx, ny, nz) > 0.5 * s) v = d / s; break;
    }
    val[k] = v; return v;
  };
  const C = [0, 1, sy, sy + 1, sz, sz + 1, sz + sy, sz + sy + 1], CX = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], V = [], cells = [], seen = new Uint8Array(total), v8 = new Float64Array(8), queue = [];
  // Is er hier echt gemeten? Vlakbij (in het vlak van het oppervlak gezien) moet een meetpunt liggen, of anders rondom
  // (12 richtingen) punten van hetzelfde oppervlak: een gat tussen twee laserlijnen mag dicht, over een rand heen groeien niet.
  const measured = (x, y, z, gx, gy, gz) => {
    X = x; Y = y; Z = z; const k1 = Math.abs(gx) < 0.7 ? [0, gz, -gy] : [-gz, 0, gx], kl = Math.hypot(...k1), ex = k1[0] / kl, ey = k1[1] / kl, ez = k1[2] / kl, fx = gy * ez - gz * ey, fy = gz * ex - gx * ez, fz = gx * ey - gy * ex;
    for (let l = 0; l < R.length; l++) {
      r2 = R[l] * R[l]; m = 0; G[l].each(X, Y, Z, take); let mask = 0;
      for (let t = 0; t < m; t++) { const j = ids[t] * 3; if (q[j] * gx + q[j + 1] * gy + q[j + 2] * gz < 0.2) continue; const a = p[j] - X, b = p[j + 1] - Y, c = p[j + 2] - Z, up = Math.abs(a * gx + b * gy + c * gz), u = a * ex + b * ey + c * ez, v = a * fx + b * fy + c * fz, e = Math.hypot(u, v); if (e < 0.4 && up < 0.35) return true; if (up < 0.3 + 0.5 * e) mask |= 1 << Math.min(11, Math.floor((Math.atan2(v, u) + Math.PI) * 1.9098)); }
      let gap = 0, run = 0; for (let t = 0; t < 24; t++) { if (mask >> (t % 12) & 1) run = 0; else gap = Math.max(gap, ++run); } if (gap < 5) return true;
    }
    return false;
  };
  const visit = k => { // geeft true als het oppervlak door deze cel gaat
    let neg = 0; for (let a = 0; a < 8; a++) { const v = value(k + C[a]); if (v !== v) return false; v8[a] = v; if (v < 0) neg++; } if (!neg || neg === 8) return false;
    let vx = 0, vy = 0, vz = 0, c = 0, gx = 0, gy = 0, gz = 0; for (const [a, b] of E) if ((v8[a] < 0) !== (v8[b] < 0)) { const t = v8[a] / (v8[a] - v8[b]), A = CX[a], B = CX[b]; vx += A[0] + t * (B[0] - A[0]); vy += A[1] + t * (B[1] - A[1]); vz += A[2] + t * (B[2] - A[2]); c++; }
    for (let a = 0; a < 8; a++) { gx += CX[a][0] ? v8[a] : -v8[a]; gy += CX[a][1] ? v8[a] : -v8[a]; gz += CX[a][2] ? v8[a] : -v8[a]; } const gl = Math.hypot(gx, gy, gz) || 1, x = lo[0] + (k % sy + vx / c) * step, y = lo[1] + (Math.floor(k / sy) % D[1] + vy / c) * step, z = lo[2] + (Math.floor(k / sz) + vz / c) * step;
    if (!measured(x, y, z, gx / gl, gy / gl, gz / gl)) return false; vert[k] = V.length / 3; cells.push(k); V.push(x, y, z); return true;
  };
  const push = k => { if (!seen[k]) { seen[k] = 1; queue.push(k); } }, around = [1, -1, sy, -sy, sz, -sz];
  for (let i = 0; i < n; i++) {
    const a = [0, 1, 2].map(k => Math.floor((p[i * 3 + k] - lo[k]) / step)), k0 = a[2] * sz + a[1] * sy + a[0]; if (seen[k0]) continue; push(k0); for (const d of around) push(k0 + d);
    while (queue.length) { const k = queue.pop(); if (visit(k)) for (const d of around) push(k + d); }
  }
  const out = []; const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; const t = flip ? [a, d, c, a, c, b] : [a, b, c, a, c, d]; for (const i of t) out.push(V[i * 3], V[i * 3 + 1], V[i * 3 + 2]); };
  for (const k of cells) { const o = val[k], g = d => vert[k + d]; for (const [e1, a, b, c] of [[1, -sy, -sy - sz, -sz], [sy, -sz, -1 - sz, -1], [sz, -1, -1 - sy, -sy]]) { const e = val[k + e1]; if ((o < 0) === (e < 0) || o !== o || e !== e) continue; quad(vert[k], g(a), g(b), g(c), o >= 0); } }
  return Float32Array.from(out);
}
// Randen waar alleen twijfelachtige punten liggen er weer af, ring voor ring (hooguit `rings`): de laserlijn loopt aan de rand
// van het model door in de lucht. Midden in de scan blijft alles staan, en een scan met weinig beelden ook.
export function peel(soup, cloud, { keep, full }, { radius = 1, least = 5, rings = 10 } = {}) {
  const idx = []; for (let i = 0; i < cloud.n; i++) if (keep[i]) idx.push(i); const n = idx.length, T = soup.length / 9; if (!n || !T) return soup; const p = new Float32Array(n * 3); idx.forEach((i, k) => { p[k * 3] = cloud.p[i * 3]; p[k * 3 + 1] = cloud.p[i * 3 + 1]; p[k * 3 + 2] = cloud.p[i * 3 + 2]; });
  const G = new Grid(p, n, radius), [dx, dy, dz] = G.d, r2 = radius * radius, id = new Map(), V = new Int32Array(T * 3), ok = []; // per hoekpunt: genoeg goede punten binnen `radius`?
  const inside = (x, y, z) => x > G.lo[0] && y > G.lo[1] && z > G.lo[2] && x < G.lo[0] + dx * radius && y < G.lo[1] + dy * radius && z < G.lo[2] + dz * radius;
  for (let i = 0; i < T * 3; i++) { const x = soup[i * 3], y = soup[i * 3 + 1], z = soup[i * 3 + 2], k = `${x},${y},${z}`; let v = id.get(k); if (v === undefined) { v = ok.length; id.set(k, v); let sum = 0; if (inside(x, y, z)) G.each(x, y, z, j => { if ((p[j * 3] - x) ** 2 + (p[j * 3 + 1] - y) ** 2 + (p[j * 3 + 2] - z) ** 2 < r2) sum += full[idx[j]]; }); ok.push(sum); } V[i] = v; }
  const mid = ok.slice().sort((a, b) => a - b)[ok.length >> 1]; if (mid < 8) return soup; for (let v = 0; v < ok.length; v++) ok[v] = ok[v] >= Math.min(least, 0.25 * mid);
  const nv = ok.length, dead = new Uint8Array(T); let left = T;
  for (let r = 0; r < rings; r++) {
    const ribs = new Map(); for (let t = 0; t < T; t++) if (!dead[t]) for (let e = 0; e < 3; e++) { const a = V[t * 3 + e], b = V[t * 3 + (e + 1) % 3], k = a < b ? a * nv + b : b * nv + a; ribs.set(k, (ribs.get(k) ?? 0) + 1); }
    const rim = new Uint8Array(nv); for (const [k, c] of ribs) if (c === 1) { rim[Math.floor(k / nv)] = 1; rim[k % nv] = 1; }
    let gone = 0; for (let t = 0; t < T; t++) if (!dead[t]) for (let e = 0; e < 3; e++) { const v = V[t * 3 + e]; if (rim[v] && !ok[v]) { dead[t] = 1; gone++; break; } } left -= gone; if (!gone) break;
  }
  if (left === T) return soup; const out = new Float32Array(left * 9); let o = 0; for (let t = 0; t < T; t++) if (!dead[t]) { out.set(soup.subarray(t * 9, t * 9 + 9), o); o += 9; } return out;
}
