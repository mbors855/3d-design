// Scananalyse: occlusale as, automatische referentiepunten, ondersnijdingen.
import * as THREE from 'three';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
export const vec = { sub, dot, cross, norm, add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], scale: (a, s) => a.map(v => v * s) };

function eigenSymmetric3(m) {
  // Jacobi-rotaties voor een symmetrische 3×3-matrix.
  const a = m.map(r => r.slice()), v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let sweep = 0; sweep < 50; sweep++) {
    let off = 0; for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) off += a[i][j] ** 2;
    if (off < 1e-18) break;
    for (let p = 0; p < 3; p++) for (let q = p + 1; q < 3; q++) {
      if (Math.abs(a[p][q]) < 1e-15) continue;
      const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]), t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
      const c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < 3; k++) { const akp = a[k][p], akq = a[k][q]; a[k][p] = c * akp - s * akq; a[k][q] = s * akp + c * akq; }
      for (let k = 0; k < 3; k++) { const apk = a[p][k], aqk = a[q][k]; a[p][k] = c * apk - s * aqk; a[q][k] = s * apk + c * aqk; }
      for (let k = 0; k < 3; k++) { const vkp = v[k][p], vkq = v[k][q]; v[k][p] = c * vkp - s * vkq; v[k][q] = s * vkp + c * vkq; }
    }
  }
  const values = [a[0][0], a[1][1], a[2][2]], vectors = [0, 1, 2].map(i => [v[0][i], v[1][i], v[2][i]]);
  const order = [0, 1, 2].sort((i, j) => values[i] - values[j]);
  return { values: order.map(i => values[i]), vectors: order.map(i => vectors[i]) };
}

// Occlusale as: kleinste hoofdas van de vlakverdeling, gericht naar de gemiddelde facetnormaal.
export function occlusalAxis(soup) {
  const n = soup.length / 9;
  let A = 0; const c = [0, 0, 0], avgN = [0, 0, 0];
  const step = Math.max(1, Math.floor(n / 60000));
  const faces = [];
  for (let f = 0; f < n; f += step) {
    const o = f * 9, a = [soup[o], soup[o + 1], soup[o + 2]], b = [soup[o + 3], soup[o + 4], soup[o + 5]], d = [soup[o + 6], soup[o + 7], soup[o + 8]];
    const nn = cross(sub(b, a), sub(d, a)), area = Math.hypot(...nn) / 2;
    if (!(area > 0)) continue;
    const cen = [(a[0] + b[0] + d[0]) / 3, (a[1] + b[1] + d[1]) / 3, (a[2] + b[2] + d[2]) / 3];
    faces.push([cen, area]); A += area; for (let k = 0; k < 3; k++) { c[k] += cen[k] * area; avgN[k] += nn[k] / 2; }
  }
  for (let k = 0; k < 3; k++) c[k] /= A;
  const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const [p, w] of faces) { const d = sub(p, c); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) M[i][j] += w * d[i] * d[j]; }
  const { vectors } = eigenSymmetric3(M);
  let axis = norm(vectors[0]);
  if (dot(axis, avgN) < 0) axis = axis.map(v => -v);
  return { axis, centroid: c, major: norm(vectors[2]) };
}

// Automatische referentiepunten op de kamlijn: rechts distaal, midden, links distaal.
// min/max zonder spread: veilig voor honderdduizenden punten (spread geeft dan een stack overflow)
function range(a) { let lo = Infinity, hi = -Infinity; for (const v of a) { if (v < lo) lo = v; if (v > hi) hi = v; } return [lo, hi]; }

// v76: middellijn uit de spiegelsymmetrie van het hoogteveld (verhemelte, kam, plooi). De hoofdas van de puntenwolk
// lag bij een echte scan 15° gedraaid en het distale kampunt werd 'het meest zijdelingse punt langs die as': M kwam
// 7–8 mm naast het midden en de hele opstelling liep scheef, met aan één kant de molaren voorbij het tuber.
// pts: [{ u, v, h }] in het occlusale vlak. Geeft { d, n, c, cost, overlap } (d langs de middellijn, n = [d1, -d0],
// lijn: p·n = c) of null. Zoekt rond twee beginrichtingen (V en U), want de hoofdas kan ook voor-achter liggen.
export function symmetryAxis(pts, { cell = 0.6, maxAngle = 25, maxOffset = 15, samples = 3000 } = {}) {
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const q of pts) { if (q.u < u0) u0 = q.u; if (q.u > u1) u1 = q.u; if (q.v < v0) v0 = q.v; if (q.v > v1) v1 = q.v; }
  if (!(u1 - u0 > 10 && v1 - v0 > 10)) return null;
  while ((u1 - u0) * (v1 - v0) / (cell * cell) > 3e6) cell *= 1.5;
  const W = Math.ceil((u1 - u0) / cell) + 1, H = Math.ceil((v1 - v0) / cell) + 1, hf = new Float32Array(W * H).fill(NaN);
  for (const q of pts) { const k = Math.floor((q.v - v0) / cell) * W + Math.floor((q.u - u0) / cell); if (!(hf[k] >= q.h)) hf[k] = q.h; }
  const look = (u, v) => { const i = Math.floor((u - u0) / cell), j = Math.floor((v - v0) / cell); return i < 0 || j < 0 || i >= W || j >= H ? NaN : hf[j * W + i]; };
  let defined = 0; for (let k = 0; k < hf.length; k++) if (hf[k] === hf[k]) defined++;
  // v76: grof zoeken met ~1/3 van de cellen (sneller: 0,5 s → 0,15 s), verfijnen met alle
  const sampleSet = n => { const stride = Math.max(1, Math.floor(defined / n)), out = []; for (let k = 0, m = 0; k < hf.length; k++) if (hf[k] === hf[k] && m++ % stride === 0) out.push(u0 + (k % W + 0.5) * cell, v0 + (Math.floor(k / W) + 0.5) * cell, hf[k]); return out; };
  const fine = sampleSet(samples), coarseS = sampleSet(Math.round(samples / 3));
  let S = coarseS, count = S.length / 3;
  const errs = new Float64Array(fine.length / 3);
  let cu = 0, cv = 0; for (let k = 0; k < fine.length; k += 3) { cu += fine[k]; cv += fine[k + 1]; } cu /= fine.length / 3; cv /= fine.length / 3;
  const evaluate = (dir0, deg, off) => {
    const a = deg * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
    const d = [dir0[0] * ca - dir0[1] * sa, dir0[0] * sa + dir0[1] * ca], n = [d[1], -d[0]], c = cu * n[0] + cv * n[1] + off;
    let m = 0;
    for (let k = 0; k < S.length; k += 3) {
      const u = S[k], v = S[k + 1], s = u * n[0] + v * n[1] - c, hm = look(u - 2 * s * n[0], v - 2 * s * n[1]);
      if (hm === hm) errs[m++] = Math.abs(S[k + 2] - hm);
    }
    if (m < count * 0.45) return null;
    const e = errs.subarray(0, m).sort(), keep = Math.max(1, Math.floor(m * 0.8));
    let sum = 0; for (let i = 0; i < keep; i++) sum += e[i];
    return { d, n, c, cost: sum / keep, overlap: m / count, deg, off, dir0 };
  };
  let best = null;
  for (const dir0 of [[0, 1], [1, 0]]) for (let deg = -maxAngle; deg <= maxAngle; deg += 1.5) for (let off = -maxOffset; off <= maxOffset; off += 0.75) {
    const r = evaluate(dir0, deg, off); if (r && (!best || r.cost < best.cost)) best = r;
  }
  if (!best) return null;
  const coarse = best; S = fine; count = S.length / 3; best = evaluate(coarse.dir0, coarse.deg, coarse.off) ?? coarse;
  for (let deg = coarse.deg - 1.5; deg <= coarse.deg + 1.5; deg += 0.25) for (let off = coarse.off - 0.75; off <= coarse.off + 0.75; off += 0.125) {
    const r = evaluate(coarse.dir0, deg, off); if (r && r.cost < best.cost) best = r;
  }
  // zelfde links/rechts-conventie als de oude u (n wijst ongeveer langs +u)
  if (best.n[0] < 0) best = { ...best, d: best.d.map(x => -x), n: best.n.map(x => -x), c: -best.c };
  return best;
}

// v76: kamtop op één hoogte langs de middellijn (pts met u/v t.o.v. de symmetrie-as): het hoogste duidelijke maximum,
// met naar buiten binnen 6 mm ≥ 0,8 mm daling. Niet zomaar het hoogste punt: bij een ongelijk geresorbeerde kaak lag
// de buccale scanrand (die naar de rand toe blijft stijgen) hoger dan de lage kam.
function crestTopAt(pts, lvl, side, { band = 0.75, bin = 0.5, drop = 0.8 } = {}) {
  const nb = Math.ceil(45 / bin), best = new Array(nb).fill(null);
  for (const q of pts) {
    if (Math.abs(q.v - lvl) >= band) continue;
    const a = q.u * side; if (a < 3 || a >= 45) continue;
    const k = Math.floor(a / bin); if (!best[k] || q.h > best[k].h) best[k] = q;
  }
  const H = best.map(q => q ? q.h : NaN), look = Math.round(6 / bin);
  let top = null;
  for (let i = 2; i < nb - 2; i++) {
    if (!(H[i] === H[i])) continue;
    let isMax = true; for (let j = i - 2; j <= i + 2; j++) if (H[j] > H[i]) isMax = false;
    if (!isMax) continue;
    let lo = Infinity; for (let j = i + 1; j <= Math.min(nb - 1, i + look); j++) if (H[j] === H[j]) lo = Math.min(lo, H[j]);
    if (H[i] - lo >= drop && (!top || H[i] > top.h)) top = best[i];
  }
  return top;
}

export function autoLandmarks(soup, axisInfo = occlusalAxis(soup)) {
  const { axis: N, centroid: C } = axisInfo;
  let U = axisInfo.major; U = norm(sub(U, vec.scale(N, dot(U, N)))); const V = cross(N, U);
  const n = soup.length / 3, step = Math.max(1, Math.floor(n / 150000)), pts = [];
  for (let i = 0; i < n; i += step) { const p = [soup[i * 3], soup[i * 3 + 1], soup[i * 3 + 2]], d = sub(p, C); pts.push({ p, u: dot(d, U), v: dot(d, V), h: dot(d, N) }); }
  // v76: u = zijdelings t.o.v. de symmetrie-as (0 op de middellijn), v = langs de middellijn
  const sym = axisInfo.symmetry === false ? null : symmetryAxis(pts);
  if (sym) for (const q of pts) { const u = q.u, v = q.v; q.u = u * sym.n[0] + v * sym.n[1] - sym.c; q.v = u * sym.d[0] + v * sym.d[1]; }
  // Kamtop: per cel in het vlak het hoogste punt; daarvan de hoogste 35%.
  const us = pts.map(q => q.u), vs = pts.map(q => q.v);
  const [u0, u1] = range(us), [v0, v1] = range(vs);
  const span = Math.max(u1 - u0, v1 - v0);
  const cell = span / 40, cells = new Map();
  for (const q of pts) { const k = Math.floor(q.u / cell) + ':' + Math.floor(q.v / cell), b = cells.get(k); if (!b || q.h > b.h) cells.set(k, q); }
  const tops = [...cells.values()].sort((a, b) => b.h - a.h);
  const crest = tops.slice(0, Math.max(10, Math.floor(tops.length * 0.35)));
  // Boog ligt langs de hoofdrichting U met de top (midden) aan één kant van V.
  const [uMin, uMax] = range(crest.map(q => q.u)), mid = sym ? 0 : (uMin + uMax) / 2, w = sym ? 2 * Math.max(-uMin, uMax) : uMax - uMin;
  const center = crest.filter(q => Math.abs(q.u - mid) < w * 0.12), ends = crest.filter(q => Math.abs(q.u - mid) > w * 0.35);
  if (!center.length || !ends.length) throw Error('Kamlijn niet automatisch herkend. Zet de punten handmatig.');
  const vCenter = center.reduce((s, q) => s + q.v, 0) / center.length, vEnds = ends.reduce((s, q) => s + q.v, 0) / ends.length;
  const sign = Math.sign(vCenter - vEnds) || 1;
  const M = center.reduce((b, q) => (q.v * sign > b.v * sign ? q : b), center[0]);
  const near = q => q.v * sign < vEnds * sign + w * 0.15;
  const pick = side => {
    const pool = crest.filter(q => (side < 0 ? q.u < mid : q.u > mid) && near(q));
    // in het distale gebied is de kam het hoogst; een omslag van de wang ligt lager → alleen punten tot 2 mm onder de top
    const top = pool.reduce((m, q) => Math.max(m, q.h), -Infinity);
    const extreme = pool.reduce((b, q) => (side < 0 ? q.u < b.u : q.u > b.u) ? q : b, pool[0]);
    return extreme.h < top - 3 ? pool.filter(q => q.h >= top - 2) : pool;
  };
  const left = pick(-1), right = pick(1);
  if (!left.length || !right.length) throw Error('Distale kampunten niet gevonden. Zet de punten handmatig.');
  const A = left.reduce((b, q) => (q.u < b.u ? q : b), left[0]), B = right.reduce((b, q) => (q.u > b.u ? q : b), right[0]);
  // Verfijnen: de kam is altijd hoger dan een omslag van lip/wang of een frenulum in het vestibulum.
  //  M = hoogste punt op de middellijn (van het midden tussen R/L tot iets voorbij M), R/L = hoogste punt binnen 8 mm.
  const O = sym ? { u: 0, v: (A.v + B.v) / 2 } : { u: (A.u + B.u) / 2, v: (A.v + B.v) / 2 };
  let ax = sym ? [0, sign] : [M.u - O.u, M.v - O.v], len = sym ? Math.abs(M.v - O.v) || 1 : Math.hypot(...ax) || 1; if (!sym) ax = [ax[0] / len, ax[1] / len];
  // v72: de middellijn is de middelloodlijn van R-L. Bij een scheve of ongelijke boog (één kant langer gescand) lag
  // het midden van de kambreedte naast het front: M kwam dan 10–15 mm opzij te liggen en de hele omtrek liep scheef.
  if (!sym) { let b = [-(B.v - A.v), B.u - A.u]; const l = Math.hypot(...b) || 1; b = [b[0] / l, b[1] / l]; if (b[0] * ax[0] + b[1] * ax[1] < 0) b = [-b[0], -b[1]];
    let far = 0; for (const q of crest) { const du = q.u - O.u, dv = q.v - O.v, along = du * b[0] + dv * b[1], across = Math.abs(du * b[1] - dv * b[0]); if (across < 4 && along > far) far = along; }
    if (far > len * 0.5 && b[0] * ax[0] + b[1] * ax[1] > Math.cos(40 * Math.PI / 180)) { ax = b; len = far; } }
  let M2 = null;
  // v76: met de symmetrie-as M óp de middellijn (±0,8 mm), ook als daar een frenulum-inkeping ligt
  for (const band of sym ? [0.8, 3] : [3]) {
    for (const q of pts) { const du = q.u - O.u, dv = q.v - O.v, along = du * ax[0] + dv * ax[1], across = Math.abs(du * ax[1] - dv * ax[0]); if (across < band && along > len * 0.4 && along < len + 6 && (!M2 || q.h > M2.h)) M2 = q; }
    if (M2) break;
  }
  M2 ??= M;
  const refine = (P, r = 8) => { let b = P; for (const q of pts) if (Math.hypot(q.u - P.u, q.v - P.v) < r && q.h > b.h) b = q; return b; };
  let RA = refine(A), RB = refine(B);
  // v76: R en L op dezelfde hoogte langs de middellijn, elk op de eigen kamtop (een kaak is zijdelings zelden precies
  // spiegelbeeldig: een gespiegeld punt lag op een echte scan 3 mm buccaal op de helling, 8 mm lager, en het
  // occlusievlak kantelde 10°). De richting van de middellijn gaat apart mee (dir); archFrame legt O daarop.
  let dir = null;
  if (sym) {
    const lvl = (RA.v + RB.v) / 2;
    RA = crestTopAt(pts, lvl, -1) ?? RA; RB = crestTopAt(pts, lvl, 1) ?? RB;
    const d3 = [0, 1, 2].map(i => (sym.d[0] * U[i] + sym.d[1] * V[i]) * sign);
    dir = norm(d3);
  }
  // Rechts/links volgens de rechtshandige conventie met de occlusale as (zie setup.js).
  // v93: M precies óp de middellijn. Het hoogste scanpunt binnen 0,8 mm ervan lag er op een volmaakt symmetrische bovenkaak
  // 0,5–1 mm naast, en archFrame legt de middellijn door M: alle tanden stonden dan zoveel opzij.
  const onAxis = q => { const u = sym.n[0] * sym.c + sym.d[0] * q.v, v = sym.n[1] * sym.c + sym.d[1] * q.v; return [0, 1, 2].map(i => C[i] + U[i] * u + V[i] * v + N[i] * q.h); };
  return { R: RA.p, M: sym ? onAxis(M2) : M2.p, L: RB.p, ...(dir ? { dir } : {}), axis: N, symmetry: sym ? { cost: sym.cost, overlap: sym.overlap } : null };
}

// Ondersnijdingen t.o.v. de invoerrichting (richting waarin de plaat op de kaak schuift is -dir).
// Een facet is bereikbaar als het naar dir kijkt en een straal langs dir de scan niet opnieuw raakt.
export function undercutMarks(mesh, dir) {
  const pos = mesh.geometry.getAttribute('position').array, n = pos.length / 9;
  const marks = new Uint8Array(n), d = new THREE.Vector3(...dir).normalize();
  const ray = new THREE.Raycaster(); ray.firstHitOnly = true;
  const o = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), nn = new THREE.Vector3();
  let count = 0, area = 0;
  const box = new THREE.Box3().setFromBufferAttribute(mesh.geometry.getAttribute('position')), eps = box.getSize(new THREE.Vector3()).length() * 1e-4;
  for (let f = 0; f < n; f++) {
    const k = f * 9;
    a.set(pos[k], pos[k + 1], pos[k + 2]); b.set(pos[k + 3], pos[k + 4], pos[k + 5]); c.set(pos[k + 6], pos[k + 7], pos[k + 8]);
    nn.subVectors(b, a).cross(c.clone().sub(a));
    const ar = nn.length() / 2; nn.normalize();
    let blocked = nn.dot(d) < -0.02;
    if (!blocked) {
      o.copy(a).add(b).add(c).multiplyScalar(1 / 3).addScaledVector(d, eps);
      ray.set(o, d);
      blocked = ray.intersectObject(mesh, false).length > 0;
    }
    if (blocked) { marks[f] = 1; count++; area += ar; }
  }
  return { marks, count, area };
}

export function planeFrom3(a, b, c) { return norm(cross(sub(b, a), sub(c, a))); }

// Herhaald: as uit het vlak door R, M, L halen en de punten opnieuw zoeken. Corrigeert een scheve
// gemiddelde-normaal-as (bv. bij een volledige scan met diep labiaal vestibulum).
export function autoLandmarksRefined(soup, axisInfo = occlusalAxis(soup), rounds = 3) {
  let info = { ...axisInfo }, lm = autoLandmarks(soup, info);
  for (let k = 0; k < rounds; k++) {
    const n = norm(cross(sub(lm.M, lm.R), sub(lm.L, lm.R)));
    const N = dot(n, info.axis) < 0 ? n.map(v => -v) : n;
    if (dot(N, info.axis) > 0.99995) break;
    // alleen accepteren als de nieuwe as niet absurd ver afwijkt (max 25°)
    if (dot(N, axisInfo.axis) < Math.cos(25 * Math.PI / 180)) break;
    info = { ...info, axis: N };
    try { lm = autoLandmarks(soup, info); } catch { break; }
  }
  return { ...lm, axis: info.axis };
}
