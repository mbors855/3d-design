// v88: kanaal voor een steg (of een ander smal, steil uitgespaard deel) in de weefselzijde van een product.
// Haal je de weefselzijde uit een beetplaat of prothese die over een steg gemaakt is, dan zit de uitsparing voor de
// steg erin: een smalle band met steile wanden, 4–6 mm boven de kam. Voor het ontwerp hoort die erbij (de nieuwe plaat
// moet weer over de steg), maar de analyse zag het plafond van het kanaal als kamtop: het middelste referentiepunt
// kwam 5 mm te hoog en het hele frame kantelde 11°. Hier een kopie van de scan voor de analyse, met dezelfde facetten
// in dezelfde volgorde, waarin het kanaal plat ligt op de hoogte van het tandvlees ernaast (morfologische opening van
// het hoogteveld langs de occlusale as: smalle, steile verhogingen weg; de brede kam blijft).
import { vec } from './analysis.js';

/**
 * soup: scan (Float32Array). axis: occlusale richting (van het weefsel af, naar de tanden).
 * Geeft { soup, area (mm²), rise (hoogste verhoging, mm), moved (punten), near(p) (boven het kanaal?) }; zonder kanaal is
 * soup het origineel.
 */
export function flattenChannels(soup, { axis, cell = 0.5, radius = 3.5, rise = 1.5, steep = 3, minArea = 15, minSpan = 8, minRise = 3, minDrop = 2.5, minWall = 0.4, crown = 0.6 } = {}) {
  const N = vec.norm(axis), U = vec.norm(vec.cross(N, Math.abs(N[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), V = vec.cross(N, U);
  const n = soup.length / 3, u = new Float64Array(n), v = new Float64Array(n), h = new Float64Array(n);
  let u0 = Infinity, v0 = Infinity, u1 = -Infinity, v1 = -Infinity;
  for (let i = 0; i < n; i++) {
    const x = soup[i * 3], y = soup[i * 3 + 1], z = soup[i * 3 + 2];
    u[i] = x * U[0] + y * U[1] + z * U[2]; v[i] = x * V[0] + y * V[1] + z * V[2]; h[i] = x * N[0] + y * N[1] + z * N[2];
    if (u[i] < u0) u0 = u[i]; if (u[i] > u1) u1 = u[i]; if (v[i] < v0) v0 = v[i]; if (v[i] > v1) v1 = v[i];
  }
  const none = { soup, area: 0, rise: 0, moved: 0, near: () => false };
  if (!(u1 - u0 > 4 * radius && v1 - v0 > 4 * radius)) return none;
  const W = Math.ceil((u1 - u0) / cell) + 1, H = Math.ceil((v1 - v0) / cell) + 1, Z = new Float64Array(W * H).fill(NaN);
  // hoogteveld van boven (occlusaal): per cel het hoogste punt van de driehoeken (celmiddens) en van de hoekpunten
  const put = (i, j, z) => { if (i < 0 || j < 0 || i >= W || j >= H) return; const k = j * W + i; if (!(Z[k] >= z)) Z[k] = z; };
  for (let f = 0; f < n; f += 3) {
    const a = f, b = f + 1, c = f + 2;
    for (const k of [a, b, c]) put(Math.round((u[k] - u0) / cell), Math.round((v[k] - v0) / cell), h[k]);
    const i0 = Math.ceil((Math.min(u[a], u[b], u[c]) - u0) / cell), i1 = Math.floor((Math.max(u[a], u[b], u[c]) - u0) / cell);
    const j0 = Math.ceil((Math.min(v[a], v[b], v[c]) - v0) / cell), j1 = Math.floor((Math.max(v[a], v[b], v[c]) - v0) / cell);
    if (i1 < i0 || j1 < j0) continue;
    const d = (v[b] - v[c]) * (u[a] - u[c]) + (u[c] - u[b]) * (v[a] - v[c]); if (Math.abs(d) < 1e-12) continue;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const pu = u0 + i * cell, pv = v0 + j * cell;
      const w1 = ((v[b] - v[c]) * (pu - u[c]) + (u[c] - u[b]) * (pv - v[c])) / d, w2 = ((v[c] - v[a]) * (pu - u[c]) + (u[a] - u[c]) * (pv - v[c])) / d, w3 = 1 - w1 - w2;
      if (w1 < -1e-9 || w2 < -1e-9 || w3 < -1e-9) continue;
      put(i, j, w1 * h[a] + w2 * h[b] + w3 * h[c]);
    }
  }
  // opening met een schijf (straal 'radius'): eerst het minimum, dan het maximum; lege cellen tellen niet mee
  const R = Math.round(radius / cell), disk = [];
  for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) if (di * di + dj * dj <= R * R) disk.push(di, dj);
  const filt = (src, useMin) => {
    const out = new Float64Array(W * H).fill(NaN);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      if (!(Z[j * W + i] === Z[j * W + i])) continue;
      let m = useMin ? Infinity : -Infinity;
      for (let q = 0; q < disk.length; q += 2) {
        const ii = i + disk[q], jj = j + disk[q + 1]; if (ii < 0 || jj < 0 || ii >= W || jj >= H) continue;
        const z = src[jj * W + ii]; if (z === z) m = useMin ? Math.min(m, z) : Math.max(m, z);
      }
      out[j * W + i] = m;
    }
    return out;
  };
  const Zo = filt(filt(Z, true), false);
  // verhoging met steile wanden in de buurt (een kanaal heeft loodrechte wanden; een kam of torus niet)
  const steepCell = new Uint8Array(W * H), wallCell = new Uint8Array(W * H);
  for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
    const k = j * W + i, gx = (Z[k + 1] - Z[k - 1]) / (2 * cell), gy = (Z[k + W] - Z[k - W]) / (2 * cell), g = Math.hypot(gx, gy);
    if (g > steep) steepCell[k] = 1; if (g > 5) wallCell[k] = 1;
  }
  const near = dilate(steepCell, W, H, R), dent = new Uint8Array(W * H);
  for (let k = 0; k < W * H; k++) if (near[k] && Z[k] - Zo[k] > rise) dent[k] = 1;
  // samenhangende stukken van genoeg oppervlak en lengte
  const lab = new Int32Array(W * H).fill(-1), keep = new Uint8Array(W * H); let area = 0, top = 0;
  for (let s0 = 0; s0 < W * H; s0++) {
    if (!dent[s0] || lab[s0] >= 0) continue;
    const comp = [s0]; lab[s0] = s0;
    for (let q = 0; q < comp.length; q++) { const k = comp[q], i = k % W, j = (k / W) | 0;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= W || jj >= H) continue; const kk = jj * W + ii; if (dent[kk] && lab[kk] < 0) { lab[kk] = s0; comp.push(kk); } } }
    let ia = Infinity, ib = -Infinity, ja = Infinity, jb = -Infinity;
    for (const k of comp) { const i = k % W, j = (k / W) | 0; ia = Math.min(ia, i); ib = Math.max(ib, i); ja = Math.min(ja, j); jb = Math.max(jb, j); }
    if (comp.length * cell * cell < minArea || Math.hypot(ib - ia, jb - ja) * cell < minSpan) continue;
    // een kanaal is een tafelberg: ver boven het tandvlees ernaast (mediaan ≥ 3 mm), met loodrechte wanden (binnen 1 mm
    // erbuiten ≥ 2,5 mm lager, en langs de rand vrijwel overal een wand). Een smalle, hoge kam (echte bovenkaak: 2 mm,
    // 0,6–0,9 mm daling, haast geen wand) is geen kanaal; het kanaal van een steg wel (7 mm, 5,9 mm, 84 % wand).
    const med = a => { a.sort((x, y) => x - y); return a.length ? a[a.length >> 1] : 0; };
    const inC = new Set(comp), rises = comp.map(k => Z[k] - Zo[k]), drops = []; let edge = 0, walled = 0;
    for (const k of comp) {
      const i = k % W, j = (k / W) | 0; let onEdge = false;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= W || jj >= H || !inC.has(jj * W + ii)) onEdge = true; }
      if (!onEdge) continue; edge++;
      let w = false; for (let dj = -1; dj <= 1 && !w; dj++) for (let di = -1; di <= 1 && !w; di++) { const ii = i + di, jj = j + dj; if (ii >= 0 && jj >= 0 && ii < W && jj < H && wallCell[jj * W + ii]) w = true; }
      if (w) walled++;
      // de rand rond: hoeveel lager ligt het tandvlees binnen 1 mm buiten het stuk
      for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) { const ii = i + di, jj = j + dj, kk = jj * W + ii; if (ii < 0 || jj < 0 || ii >= W || jj >= H || inC.has(kk) || !(Z[kk] === Z[kk])) continue; drops.push(Z[k] - Z[kk]); }
    }
    if (med(rises) < minRise || med(drops) < minDrop || walled < minWall * edge) continue;
    for (const k of comp) { keep[k] = 1; top = Math.max(top, Z[k] - Zo[k]); }
    area += comp.length * cell * cell;
  }
  if (!area) return none;
  const mask = dilate(keep, W, H, 1);
  // hoogte van het tandvlees onder het kanaal (bilineair; lege cellen: de dichtstbijzijnde van de vier)
  const zo = (pu, pv) => {
    const x = (pu - u0) / cell, y = (pv - v0) / cell, i = Math.max(0, Math.min(W - 2, Math.floor(x))), j = Math.max(0, Math.min(H - 2, Math.floor(y))), fx = x - i, fy = y - j;
    const c = [[Zo[j * W + i], (1 - fx) * (1 - fy)], [Zo[j * W + i + 1], fx * (1 - fy)], [Zo[(j + 1) * W + i], (1 - fx) * fy], [Zo[(j + 1) * W + i + 1], fx * fy]];
    let s = 0, w = 0; for (const [z, k] of c) if (z === z) { s += z * k; w += k; }
    return w > 0 ? s / w : NaN;
  };
  // de opening geeft een vlak plateau (op de hoogte van de lage kant): daarop is de kamtop overal en nergens, de kamlijn
  // knikte en de walanalyse brak daar af ('te kort'). Een rug langs het midden van het kanaal (de steg ligt op de kam):
  // + 0,6 × de afstand tot de rand van het kanaal (bij 3,5 mm halve breedte 2 mm; met 0,3 hing het van de stand af).
  const dist = chamfer(mask, W, H, cell);
  const out = Float32Array.from(soup); let moved = 0;
  for (let k = 0; k < n; k++) {
    const i = Math.round((u[k] - u0) / cell), j = Math.round((v[k] - v0) / cell);
    if (i < 0 || j < 0 || i >= W || j >= H || !mask[j * W + i]) continue;
    const z = zo(u[k], v[k]) + crown * dist[j * W + i]; if (!(z === z) || h[k] <= z + 0.2) continue;
    const dz = z - h[k]; out[k * 3] += N[0] * dz; out[k * 3 + 1] += N[1] * dz; out[k * 3 + 2] += N[2] * dz; moved++;
  }
  // ligt een punt (wereld) boven het kanaal (binnen 2,5 mm ervan, gezien langs de as)?
  const wide = dilate(keep, W, H, Math.ceil(2.5 / cell));
  const over = p => { const i = Math.round((p[0] * U[0] + p[1] * U[1] + p[2] * U[2] - u0) / cell), j = Math.round((p[0] * V[0] + p[1] * V[1] + p[2] * V[2] - v0) / cell); return i >= 0 && j >= 0 && i < W && j < H && !!wide[j * W + i]; };
  return { soup: out, area, rise: top, moved, near: over };
}

// afstand (mm) tot de dichtstbijzijnde cel buiten het masker (chamfer 1 / √2, twee rondes)
function chamfer(m, W, H, cell) {
  const d = new Float64Array(W * H), D = Math.SQRT2;
  for (let k = 0; k < W * H; k++) d[k] = m[k] ? Infinity : 0;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j * W + i; if (!d[k]) continue;
    let v = d[k]; if (i > 0) v = Math.min(v, d[k - 1] + 1); if (j > 0) { v = Math.min(v, d[k - W] + 1); if (i > 0) v = Math.min(v, d[k - W - 1] + D); if (i < W - 1) v = Math.min(v, d[k - W + 1] + D); } d[k] = v; }
  for (let j = H - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) { const k = j * W + i; if (!d[k]) continue;
    let v = d[k]; if (i < W - 1) v = Math.min(v, d[k + 1] + 1); if (j < H - 1) { v = Math.min(v, d[k + W] + 1); if (i < W - 1) v = Math.min(v, d[k + W + 1] + D); if (i > 0) v = Math.min(v, d[k + W - 1] + D); } d[k] = v; }
  for (let k = 0; k < W * H; k++) d[k] = Number.isFinite(d[k]) ? d[k] * cell : 0;
  return d;
}
function dilate(m, W, H, r) {
  if (r <= 0) return m.slice();
  const out = new Uint8Array(W * H), disk = [];
  for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) if (di * di + dj * dj <= r * r) disk.push(di, dj);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    if (!m[j * W + i]) continue;
    for (let q = 0; q < disk.length; q += 2) { const ii = i + disk[q], jj = j + disk[q + 1]; if (ii >= 0 && jj >= 0 && ii < W && jj < H) out[jj * W + ii] = 1; }
  }
  return out;
}
