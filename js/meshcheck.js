// Zelfdoorsnijding zoeken (v69): driehoeken van één gesloten mesh die elkaar snijden. Een slicer (Asiga Composer)
// en de booleaanse bewerkingen (beetwal, handvat) gaan daar slecht mee om; een ontwerp hoort er geen te hebben.
// Uniform raster over de begrenzingsdozen, per kandidaatpaar zonder gedeeld hoekpunt een driehoek-driehoek-test
// (elke rib van de ene tegen de andere driehoek).

import { weld, quality, toSoup, compact, boundaryLoops, minAreaTriangulation } from './mesh.js';
import { TriBVH } from './bvh.js';

/** mesh: { positions, indices } (gelast). Geeft { pairs, faces: Uint8Array (1 = snijdt), checked }. */
export function selfIntersections(mesh, { cell = 0, maxPairs = 2e8 } = {}) {
  const p = mesh.positions, f = mesh.indices, nf = f.length / 3;
  if (!nf) return { pairs: 0, faces: new Uint8Array(0), checked: 0 };
  if (!cell) { // gemiddelde ribbelengte × 2
    let s = 0; const k = Math.min(nf, 5000);
    for (let t = 0; t < k; t++) { const a = f[t * 3] * 3, b = f[t * 3 + 1] * 3; s += Math.hypot(p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]); }
    cell = Math.max(1e-3, 2 * s / k);
  }
  const inv = 1 / cell, grid = new Map();
  const box = new Float64Array(nf * 6);
  for (let t = 0; t < nf; t++) {
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let k = 0; k < 3; k++) { const v = f[t * 3 + k] * 3; x0 = Math.min(x0, p[v]); y0 = Math.min(y0, p[v + 1]); z0 = Math.min(z0, p[v + 2]); x1 = Math.max(x1, p[v]); y1 = Math.max(y1, p[v + 1]); z1 = Math.max(z1, p[v + 2]); }
    box.set([x0, y0, z0, x1, y1, z1], t * 6);
    const i0 = Math.floor(x0 * inv), i1 = Math.floor(x1 * inv), j0 = Math.floor(y0 * inv), j1 = Math.floor(y1 * inv), k0 = Math.floor(z0 * inv), k1 = Math.floor(z1 * inv);
    if ((i1 - i0 + 1) * (j1 - j0 + 1) * (k1 - k0 + 1) > 4096) continue; // zeer grote driehoek: overslaan
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) {
      const key = i * 73856093 ^ j * 19349663 ^ k * 83492791, kk = key + ':' + i + ',' + j + ',' + k;
      let l = grid.get(kk); if (!l) grid.set(kk, l = []); l.push(t);
    }
  }
  const hit = new Uint8Array(nf), seen = new Set();
  let pairs = 0, checked = 0;
  for (const list of grid.values()) {
    for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) {
      const s = list[a], t = list[b];
      // dozen overlappen?
      const os = s * 6, ot = t * 6;
      if (box[os] > box[ot + 3] || box[ot] > box[os + 3] || box[os + 1] > box[ot + 4] || box[ot + 1] > box[os + 4] || box[os + 2] > box[ot + 5] || box[ot + 2] > box[os + 5]) continue;
      const fs0 = f[s * 3], fs1 = f[s * 3 + 1], fs2 = f[s * 3 + 2], ft0 = f[t * 3], ft1 = f[t * 3 + 1], ft2 = f[t * 3 + 2];
      if (fs0 === ft0 || fs0 === ft1 || fs0 === ft2 || fs1 === ft0 || fs1 === ft1 || fs1 === ft2 || fs2 === ft0 || fs2 === ft1 || fs2 === ft2) continue;
      const key = s < t ? s * nf + t : t * nf + s;
      if (seen.has(key)) continue; seen.add(key);
      if (++checked > maxPairs) return { pairs, faces: hit, checked, truncated: true };
      if (triTri(p, f, s, t)) { pairs++; hit[s] = 1; hit[t] = 1; }
    }
  }
  return { pairs, faces: hit, checked };
}

// Snijden twee driehoeken? Een rib van de ene door het binnenste van de andere (of omgekeerd).
function triTri(p, f, s, t) {
  for (let k = 0; k < 3; k++) {
    if (segTri(p, f[s * 3 + k], f[s * 3 + (k + 1) % 3], f, t)) return true;
    if (segTri(p, f[t * 3 + k], f[t * 3 + (k + 1) % 3], f, s)) return true;
  }
  return false;
}
// Möller–Trumbore op een lijnstuk a→b tegen driehoek t (strikt binnen, met een kleine marge tegen afrondingsruis).
function segTri(p, ia, ib, f, t) {
  const a = ia * 3, b = ib * 3, v0 = f[t * 3] * 3, v1 = f[t * 3 + 1] * 3, v2 = f[t * 3 + 2] * 3;
  const dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2];
  const e1x = p[v1] - p[v0], e1y = p[v1 + 1] - p[v0 + 1], e1z = p[v1 + 2] - p[v0 + 2], e2x = p[v2] - p[v0], e2y = p[v2 + 1] - p[v0 + 1], e2z = p[v2 + 2] - p[v0 + 2];
  const hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hz = dx * e2y - dy * e2x, det = e1x * hx + e1y * hy + e1z * hz;
  const scale = Math.hypot(e1x, e1y, e1z) * Math.hypot(e2x, e2y, e2z) * Math.hypot(dx, dy, dz);
  if (Math.abs(det) <= 1e-9 * scale) return false; // evenwijdig (coplanair telt niet mee)
  const inv = 1 / det, sx = p[a] - p[v0], sy = p[a + 1] - p[v0 + 1], sz = p[a + 2] - p[v0 + 2];
  const u = (sx * hx + sy * hy + sz * hz) * inv; if (u <= 1e-7 || u >= 1 - 1e-7) return false;
  const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
  const v = (dx * qx + dy * qy + dz * qz) * inv; if (v <= 1e-7 || u + v >= 1 - 1e-7) return false;
  const w = (e2x * qx + e2y * qy + e2z * qz) * inv;
  return w > 1e-7 && w < 1 - 1e-7;
}

/**
 * v82: een handvol snijdende driehoeken herstellen (na het samenvoegen bleven er soms 1–32 over: een plooitje in het
 * pasvlak, een smalle inham bij de scanrand). De snijdende driehoeken en een ring buren gaan eruit, het gat wordt met
 * de kleinste-oppervlak-triangulatie dichtgemaakt (alleen bestaande punten, geen ribben die de mesh al heeft). Lukt
 * het niet met één ring, dan met een grotere. Ook een enkele niet-manifold rib (twee delen die elkaar op een rib
 * raken) gaat zo mee. Alleen aanvaard als het daarna gesloten en manifold is, uit evenveel delen bestaat en minder
 * (liefst geen) snijdende paren heeft. Geeft { soup, before, after, removed, changed, nmBefore, maxDev }.
 */
export function repairSelfIntersections(soup, { maxPairs = 1500, rounds = 4, maxNonManifold = 20 } = {}) {
  const M = { weld, quality, toSoup, compact, boundaryLoops, minAreaTriangulation };
  let m = M.weld(soup, 1e-6); const q0 = M.quality(m);
  let r = selfIntersections(m);
  const out = { before: r.pairs, after: r.pairs, removed: 0, changed: false, nmBefore: q0.nonManifold };
  if ((!r.pairs && !q0.nonManifold) || q0.open) return { soup, ...out };
  if (r.pairs > maxPairs || q0.nonManifold > maxNonManifold) return repairSpots(soup, m, r, q0, out);
  const flagsOf = (mesh, rr) => { const fl = rr.faces.slice(); for (const t of nonManifoldFaces(mesh)) fl[t] = 1; return fl; };
  // score: een niet-manifold rib weegt zwaarder dan een snijdend paar
  const score = (pairs, nm) => pairs + 50 * nm;
  let best = null, cur = { mesh: m, r, nm: q0.nonManifold };
  for (let round = 0; round < rounds && (cur.r.pairs || cur.nm); round++) {
    const res = cutAndFill(M, cur.mesh, flagsOf(cur.mesh, cur.r), round + 1); if (!res) continue;
    const q = M.quality(res.mesh); if (q.open || q.components !== q0.components) continue;
    const r2 = selfIntersections(res.mesh);
    if (!q.nonManifold && score(r2.pairs, 0) < (best ? best.pairs : score(out.before, q0.nonManifold))) best = { mesh: res.mesh, pairs: r2.pairs, removed: (best?.removed ?? 0) + res.removed };
    if (!r2.pairs && !q.nonManifold) break;
    if (score(r2.pairs, q.nonManifold) <= score(cur.r.pairs, cur.nm)) cur = { mesh: res.mesh, r: r2, nm: q.nonManifold };
  }
  if (!best || best.pairs) { // v98: alles tegelijk lukt niet: plek voor plek
    const base = best ? best.mesh : m, spots = repairSpots(soup, base, best ? selfIntersections(base) : r, M.quality(base), out);
    if (spots.changed || !best) return spots;
  }
  const fixed = M.toSoup(best.mesh);
  return { soup: fixed, before: out.before, after: best.pairs, removed: best.removed, changed: true, nmBefore: q0.nonManifold, maxDev: patchDeviation(soup, fixed) };
}
/**
 * v98: snijdende plekken één voor één herstellen. Op een echte scan met een rafelige tongrand zitten er tien plekken in een
 * plaat; één lastige plek hield dan het herstel van alle andere tegen. Per plek: de snijdende vlakken met 1–8 ringen buren
 * eruit, het gat dicht met het kleinste oppervlak, en alleen houden als het daar gesloten is en niets meer snijdt.
 */
function repairSpots(soup, mesh, r, q0, out, { passes = 4, maxFaces = 40000 } = {}) {
  let P = mesh.positions, I = mesh.indices, removed = 0, pairs = r.pairs, best = { I, pairs, nm: q0.nonManifold }, faces = r.faces;
  for (let pass = 0; pass < passes && (pairs || best.nm); pass++) {
    const nf = I.length / 3, nv = P.length / 3, flag = faces.slice(); for (const t of nonManifoldFaces({ positions: P, indices: I })) flag[t] = 1;
    const start = new Int32Array(nv + 1); for (const v of I) start[v + 1]++; for (let v = 0; v < nv; v++) start[v + 1] += start[v];
    const vf = new Int32Array(I.length), fill = start.slice(0, nv); for (let i = 0; i < I.length; i++) vf[fill[I[i]]++] = (i / 3) | 0;
    const ring = set => { const next = new Set(set); for (const t of set) for (let k = 0; k < 3; k++) { const v = I[t * 3 + k]; for (let j = start[v]; j < start[v + 1]; j++) next.add(vf[j]); } return next; };
    // plekken: gemarkeerde vlakken die binnen 0,6 mm bij elkaar liggen
    const list = []; for (let t = 0; t < nf; t++) if (flag[t]) list.push(t); if (list.length > maxFaces) break;
    const cen = t => [0, 1, 2].map(k => (P[I[t * 3] * 3 + k] + P[I[t * 3 + 1] * 3 + k] + P[I[t * 3 + 2] * 3 + k]) / 3), cells = new Map(), par = list.map((_, i) => i), find = x => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; };
    list.forEach((t, i) => { const c = cen(t).map(x => Math.floor(x / 0.6)); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let d = -1; d <= 1; d++) { const o = cells.get(`${c[0] + a},${c[1] + b},${c[2] + d}`); if (o !== undefined) par[find(i)] = find(o); } cells.set(c.join(), i); });
    const spots = new Map(); list.forEach((t, i) => { const k = find(i); (spots.get(k) ?? spots.set(k, new Set()).get(k)).add(t); });
    const dead = new Uint8Array(nf), added = [], busy = new Uint8Array(nf);
    for (const spot of spots.values()) {
      let reg = spot;
      for (let k = 1; k <= 8 + pass * 3; k++) {
        reg = ring(reg);
        // een lap mag geen stuk van het werkstuk afhappen: het gebied blijft klein (hoogstens 3 mm in elke richting groter dan de plek zelf)
        { const ext = set => { let d = 0; for (let q = 0; q < 3; q++) { let a = Infinity, b = -Infinity; for (const t of set) for (let e = 0; e < 3; e++) { const x = P[I[t * 3 + e] * 3 + q]; if (x < a) a = x; if (x > b) b = x; } d = Math.max(d, b - a); } return d; }; if (ext(reg) > Math.min(6, ext(spot) + 3)) break; }
        let clash = false; for (const t of reg) if (busy[t]) { clash = true; break; } if (clash) break;
        // losse eilandjes binnen het gat horen er ook bij: rand van het gebied volgen
        const next = new Map(); let bow = false;
        for (const t of reg) for (let e = 0; e < 3; e++) { const a = I[t * 3 + e], b = I[t * 3 + (e + 1) % 3]; let twin = false; for (let j = start[a]; j < start[a + 1] && !twin; j++) { const u = vf[j]; if (u !== t && reg.has(u)) for (let q = 0; q < 3; q++) if (I[u * 3 + q] === b && I[u * 3 + (q + 1) % 3] === a) twin = true; } if (!twin) { if (next.has(a)) bow = true; next.set(a, b); } }
        if (bow || !next.size) continue;
        const loops = [], seen = new Set(); let ok = true;
        for (const s of next.keys()) { if (seen.has(s)) continue; const l = []; let v = s; while (!seen.has(v)) { seen.add(v); l.push(v); v = next.get(v); if (v === undefined) { ok = false; break; } } if (!ok || v !== s) { ok = false; break; } loops.push(l); }
        if (!ok || loops.some(l => l.length > 500)) continue;
        // ribben die buiten het gebied al bestaan mogen niet nog eens gebruikt worden
        const key = (a, b) => a < b ? a * nv + b : b * nv + a, has = new Set();
        for (const l of loops) for (const v of l) for (let j = start[v]; j < start[v + 1]; j++) { const u = vf[j]; if (!reg.has(u)) for (let q = 0; q < 3; q++) has.add(key(I[u * 3 + q], I[u * 3 + (q + 1) % 3])); }
        const tris = []; for (const l of loops) { const tr = minAreaTriangulation(P, l, (a, b) => has.has(key(a, b))); if (!tr) { ok = false; break; } for (const t of tr) { tris.push(t); for (let q = 0; q < 3; q++) has.add(key(t[q], t[(q + 1) % 3])); } }
        if (!ok) continue;
        // snijdt de lap iets in de buurt?
        const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (const t of tris) for (const v of t) for (let q = 0; q < 3; q++) { lo[q] = Math.min(lo[q], P[v * 3 + q]); hi[q] = Math.max(hi[q], P[v * 3 + q]); }
        const sub = tris.flat(), n1 = tris.length, inBox = (a, b, c) => { for (let q = 0; q < 3; q++) if (Math.min(P[a * 3 + q], P[b * 3 + q], P[c * 3 + q]) > hi[q] || Math.max(P[a * 3 + q], P[b * 3 + q], P[c * 3 + q]) < lo[q]) return false; return true; };
        for (let t = 0; t < nf; t++) if (!dead[t] && !reg.has(t) && inBox(I[t * 3], I[t * 3 + 1], I[t * 3 + 2])) sub.push(I[t * 3], I[t * 3 + 1], I[t * 3 + 2]);
        for (const t of added) if (inBox(...t)) sub.push(...t);
        const c = selfIntersections({ positions: P, indices: Uint32Array.from(sub) }); let bad = false; for (let t = 0; t < n1; t++) if (c.faces[t]) { bad = true; break; } if (bad) continue;
        { const lap = new Float32Array(n1 * 9); tris.forEach((t, i) => t.forEach((v, j) => { for (let q = 0; q < 3; q++) lap[i * 9 + j * 3 + q] = P[v * 3 + q]; })); const B = new TriBVH(lap); let far = false; for (const t of reg) if (!spot.has(t)) { const c = cen(t); if (B.closest(c[0], c[1], c[2], 1) > 0.8) { far = true; break; } } if (far) continue; } // weggehaald oppervlak hooguit 0,8 mm van de lap
        for (const t of reg) dead[t] = 1; for (const t of ring(reg)) busy[t] = 1; removed += reg.size; added.push(...tris); break;
      }
    }
    if (!added.length) break;
    const keep = []; for (let t = 0; t < nf; t++) if (!dead[t]) keep.push(I[t * 3], I[t * 3 + 1], I[t * 3 + 2]); for (const t of added) keep.push(...t);
    const clean = compact({ positions: P, indices: Uint32Array.from(keep) }), q = quality(clean), s = selfIntersections(clean);
    if (q.open || q.components !== q0.components || q.nonManifold > best.nm || s.pairs + 50 * q.nonManifold >= best.pairs + 50 * best.nm) break;
    P = clean.positions; I = clean.indices; pairs = s.pairs; faces = s.faces; best = { P, I, pairs, nm: q.nonManifold };
  }
  if (pairs && pairs <= 200) { const r = relaxSpots({ positions: P, indices: I }, faces, pairs); if (r) { P = r.positions; best = { P, I, pairs: r.pairs, nm: best.nm }; } }
  if (!best.P) return { soup, ...out };
  const fixed = toSoup({ positions: best.P, indices: best.I });
  return { soup: fixed, before: out.before, after: best.pairs, removed, changed: true, nmBefore: out.nmBefore, maxDev: patchDeviation(soup, fixed) };
}
// v98: een laatste spikkel: de punten van de snijdende vlakken en twee ringen eromheen gladstrijken, hooguit 0,15 mm per punt
function relaxSpots(mesh, faces, pairs, { limit = 0.15 } = {}) {
  const I = mesh.indices, P0 = mesh.positions, P = P0.slice(), nv = P.length / 3, nf = I.length / 3; let best = null, fl = faces;
  for (let round = 0; round < 6; round++) {
    let on = new Uint8Array(nv); for (let t = 0; t < nf; t++) if (fl[t]) for (let k = 0; k < 3; k++) on[I[t * 3 + k]] = 1;
    for (let r = 0; r < 2; r++) { const nx = on.slice(); for (let t = 0; t < nf; t++) if (on[I[t * 3]] || on[I[t * 3 + 1]] || on[I[t * 3 + 2]]) nx[I[t * 3]] = nx[I[t * 3 + 1]] = nx[I[t * 3 + 2]] = 1; on = nx; }
    const near = []; for (let t = 0; t < nf; t++) if (on[I[t * 3]] || on[I[t * 3 + 1]] || on[I[t * 3 + 2]]) near.push(t);
    for (let it = 0; it < 5; it++) {
      const S = new Map(); for (const t of near) for (let k = 0; k < 3; k++) { const v = I[t * 3 + k]; if (!on[v]) continue; const s = S.get(v) ?? S.set(v, [0, 0, 0, 0]).get(v); for (const w of [I[t * 3 + (k + 1) % 3], I[t * 3 + (k + 2) % 3]]) { for (let q = 0; q < 3; q++) s[q] += P[w * 3 + q]; s[3]++; } }
      for (const [v, s] of S) { const d = [0, 1, 2].map(q => 0.5 * P[v * 3 + q] + 0.5 * s[q] / s[3] - P0[v * 3 + q]), l = Math.hypot(...d), c = l > limit ? limit / l : 1; for (let q = 0; q < 3; q++) P[v * 3 + q] = P0[v * 3 + q] + d[q] * c; }
    }
    const r = selfIntersections({ positions: P, indices: I }); if (r.pairs < (best?.pairs ?? pairs)) best = { positions: P.slice(), pairs: r.pairs }; if (!r.pairs) break; fl = r.faces;
  }
  return best;
}
// vlakken aan een rib met meer dan twee vlakken
function nonManifoldFaces(mesh) {
  const I = mesh.indices, nv = mesh.positions.length / 3, cnt = new Map(), out = [];
  const key = (a, b) => a < b ? a * nv + b : b * nv + a;
  for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) { const e = key(I[t + k], I[t + (k + 1) % 3]); cnt.set(e, (cnt.get(e) ?? 0) + 1); }
  for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) if (cnt.get(key(I[t + k], I[t + (k + 1) % 3])) > 2) { out.push(t / 3); break; }
  return out;
}
// hoe ver de nieuwe driehoeken (niet in het origineel) hooguit van het oorspronkelijke oppervlak liggen (mm)
function patchDeviation(before, after) {
  const key = (a, i) => { let k = ''; for (let j = 0; j < 9; j++) k += a[i + j].toFixed(5) + ','; return k; };
  const old = new Set(); for (let i = 0; i < before.length; i += 9) old.add(key(before, i));
  const bvh = new TriBVH(before); let max = 0;
  for (let i = 0; i < after.length; i += 9) {
    if (old.has(key(after, i))) continue;
    for (const [u, v] of [[1 / 3, 1 / 3], [0.5, 0.25], [0.25, 0.5], [0.25, 0.25], [0.5, 0], [0, 0.5], [0.5, 0.5]]) {
      const p = [0, 1, 2].map(k => after[i + k] + u * (after[i + 3 + k] - after[i + k]) + v * (after[i + 6 + k] - after[i + k]));
      max = Math.max(max, Math.min(5, bvh.closest(p[0], p[1], p[2], 5))); // v93: closest geeft al mm; hier stond de wortel ervan (0,06 mm heette 0,24)
    }
  }
  return max;
}
// snijdende vlakken + rings buren weg, gaten dicht; null als een gat niet netjes te dichten is
function cutAndFill(M, m, flags, rings) {
  const I = m.indices, nf = I.length / 3, nv = m.positions.length / 3;
  const vf = Array.from({ length: nv }, () => []); for (let t = 0; t < nf; t++) for (let k = 0; k < 3; k++) vf[I[t * 3 + k]].push(t);
  let mark = new Uint8Array(nf); for (let t = 0; t < nf; t++) if (flags[t]) mark[t] = 1;
  for (let ring = 0; ring < rings; ring++) { const nx = mark.slice(); for (let t = 0; t < nf; t++) if (mark[t]) for (let k = 0; k < 3; k++) for (const u of vf[I[t * 3 + k]]) nx[u] = 1; mark = nx; }
  // vlakken waarvan alle hoekpunten al aan de rand van het gat liggen ook weg (geen bruggetjes of vlinderpunten)
  const touched = new Uint8Array(nv); for (let t = 0; t < nf; t++) if (mark[t]) for (let k = 0; k < 3; k++) touched[I[t * 3 + k]] = 1;
  for (let t = 0; t < nf; t++) if (!mark[t] && touched[I[t * 3]] && touched[I[t * 3 + 1]] && touched[I[t * 3 + 2]]) mark[t] = 1;
  const keep = []; let removed = 0;
  for (let t = 0; t < nf; t++) { if (mark[t]) { removed++; continue; } keep.push(I[t * 3], I[t * 3 + 1], I[t * 3 + 2]); }
  const open = M.compact({ positions: m.positions, indices: Uint32Array.from(keep) });
  const { loops } = M.boundaryLoops(open);
  const edges = new Set(), oi = open.indices, n2 = open.positions.length / 3, key = (a, b) => a < b ? a * n2 + b : b * n2 + a;
  for (let t = 0; t < oi.length; t += 3) for (let k = 0; k < 3; k++) edges.add(key(oi[t + k], oi[t + (k + 1) % 3]));
  const idx = Array.from(oi);
  for (const loop of loops) {
    if (new Set(loop).size !== loop.length || loop.length > 400) return null; // vlinderpunt of te groot: grotere ring proberen
    const tris = M.minAreaTriangulation(open.positions, loop.slice().reverse(), (a, b) => edges.has(key(a, b)));
    if (!tris) return null;
    for (const t of tris) { idx.push(...t); for (let k = 0; k < 3; k++) edges.add(key(t[k], t[(k + 1) % 3])); }
  }
  return { mesh: { positions: open.positions, indices: Uint32Array.from(idx) }, removed };
}
