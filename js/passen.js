// v94: een voorbeeld (oude prothese, beetplaat met waswal) dat in een andere stand gescand is, op de kaak passen. De binnenkant van
// het voorbeeld past op de kaak: elk punt van de kaak onder de prothese hoort een vlak van het voorbeeld tegenover zich te hebben dat
// de andere kant op kijkt. Ligt het al goed, dan blijft het liggen. Anders eerst grof vanuit 24 standen (boven- of onderkant naar de
// kaak, twaalf richtingen), dan de beste precies (punt-naar-vlak-ICP). Geen stand die overtuigend past (een wal zonder binnenkant, de
// andere kaak, een ander model): niets doen.
import * as THREE from 'three';
import { TriBVH } from './bvh.js';

/** Punten met normalen, gelijkmatig over het oppervlak (n stuks, vast zaad: elke keer dezelfde). */
export function surfaceSamples(soup, n) {
  const nf = soup.length / 9, cum = new Float64Array(nf), nrm = new Float32Array(nf * 3); let A = 0;
  for (let f = 0; f < nf; f++) {
    const o = f * 9, ux = soup[o + 3] - soup[o], uy = soup[o + 4] - soup[o + 1], uz = soup[o + 5] - soup[o + 2], vx = soup[o + 6] - soup[o], vy = soup[o + 7] - soup[o + 1], vz = soup[o + 8] - soup[o + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z); A += l / 2; cum[f] = A; if (l > 0) { nrm[f * 3] = x / l; nrm[f * 3 + 1] = y / l; nrm[f * 3 + 2] = z / l; }
  }
  const P = new Float64Array(n * 3), N = new Float64Array(n * 3);
  for (let i = 0, f = 0; i < n; i++) {
    const a = (i + 0.5) / n * A; while (f < nf - 1 && cum[f] < a) f++; // oplopend: één keer door de lijst
    let u = (0.5 + (i + 1) * 0.7548776662466927) % 1, v = (0.5 + (i + 1) * 0.5698402909980532) % 1; if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const o = f * 9; for (let k = 0; k < 3; k++) { P[i * 3 + k] = soup[o + k] + u * (soup[o + 3 + k] - soup[o + k]) + v * (soup[o + 6 + k] - soup[o + k]); N[i * 3 + k] = nrm[f * 3 + k]; }
  }
  return { P, N, n };
}
const faceNormals = soup => { const nf = soup.length / 9, o = new Float32Array(nf * 3); for (let f = 0; f < nf; f++) { const q = f * 9, ux = soup[q + 3] - soup[q], uy = soup[q + 4] - soup[q + 1], uz = soup[q + 5] - soup[q + 2], vx = soup[q + 6] - soup[q], vy = soup[q + 7] - soup[q + 1], vz = soup[q + 8] - soup[q + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1; o[f * 3] = x / l; o[f * 3 + 1] = y / l; o[f * 3 + 2] = z / l; } return o; };

// 6×6 oplossen (Gauss met pivot); null als het stelsel niet te bepalen is
function solve6(A, b) {
  const M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < 6; c++) { let p = c; for (let r = c + 1; r < 6; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; if (Math.abs(M[p][c]) < 1e-12) return null; [M[c], M[p]] = [M[p], M[c]]; for (let r = c + 1; r < 6; r++) { const f = M[r][c] / M[c][c]; for (let k = c; k <= 6; k++) M[r][k] -= f * M[c][k]; } }
  const x = new Array(6).fill(0); for (let r = 5; r >= 0; r--) { let s = M[r][6]; for (let k = r + 1; k < 6; k++) s -= M[r][k] * x[k]; x[r] = s / M[r][r]; } return x;
}

/**
 * Past example (soup) op de kaak. jaw = het oppervlak van de kaak dat onder een prothese ligt (soup, normalen van de kaak af).
 * Geeft { M (Matrix4: voorbeeld → kaak), cover (deel van de kaak met het voorbeeld binnen 1 mm), median (mm), angle (°), moved (mm), was
 * (cover zoals het lag), same (het lag al goed, M = niets doen) } of null als er geen stand is die overtuigend past. Generator: pauzeert met yield als due() waar is.
 */
export function* fitOnJawSteps(example, jaw, { due = () => false, minCover = 0.6, log = null } = {}) {
  const bvh = new TriBVH(example), fn = faceNormals(example); if (due()) yield 'voorbeeld op de kaak passen';
  const many = surfaceSamples(jaw, 1500), few = surfaceSamples(jaw, 260), E = surfaceSamples(example, 3000);
  const mean = S => { const c = [0, 0, 0]; for (let i = 0; i < S.n; i++) for (let k = 0; k < 3; k++) c[k] += S.P[i * 3 + k] / S.n; return c; }, cJ = mean(few), cE = mean(E);
  // de vlakke richting van een puntenwolk: de as met de kleinste spreiding (onderkaak en bovenkaak zijn allebei veel breder dan hoog)
  const flat = (S, c) => { const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; for (let i = 0; i < S.n; i++) { const d = [0, 1, 2].map(k => S.P[i * 3 + k] - c[k]); for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) C[a][b] += d[a] * d[b] / S.n; }
    // kleinste eigenvector: machtsmethode op (spoor·I − C)
    const t = C[0][0] + C[1][1] + C[2][2]; let v = [0.3, 0.5, 0.8]; for (let it = 0; it < 80; it++) { const w = [0, 1, 2].map(a => t * v[a] - C[a].reduce((s, q, b) => s + q * v[b], 0)), l = Math.hypot(...w) || 1; v = w.map(q => q / l); } return v; };
  const nJ = flat(few, cJ), nE = flat(E, cE), V = a => new THREE.Vector3(...a);
  // één ICP-ronde: T (kaak → voorbeeld) verbeteren; geeft { cover, median } van vóór de stap
  const p = new THREE.Vector3(), n = new THREE.Vector3(), R = new THREE.Matrix3();
  const pairs = (S, T, maxD) => { R.setFromMatrix4(T); const out = []; for (let i = 0; i < S.n; i++) { p.set(S.P[i * 3], S.P[i * 3 + 1], S.P[i * 3 + 2]).applyMatrix4(T); const d = bvh.closest(p.x, p.y, p.z, maxD); if (!(d < maxD)) continue; const f = bvh.face; n.set(S.N[i * 3], S.N[i * 3 + 1], S.N[i * 3 + 2]).applyMatrix3(R); const q = [bvh.point[0], bvh.point[1], bvh.point[2]], m = [fn[f * 3], fn[f * 3 + 1], fn[f * 3 + 2]]; if (n.x * m[0] + n.y * m[1] + n.z * m[2] > -0.35) continue; out.push({ p: [p.x, p.y, p.z], q, m, d }); } return out; };
  const step = (S, T, maxD, trim) => {
    const L = pairs(S, T, maxD); if (L.length < 20) return false; L.sort((a, b) => a.d - b.d); const use = L.slice(0, Math.max(20, Math.floor(L.length * trim))), c = [0, 0, 0]; for (const u of use) for (let k = 0; k < 3; k++) c[k] += u.p[k] / use.length;
    const A = Array.from({ length: 6 }, () => new Array(6).fill(0)), b = new Array(6).fill(0), add = (J, r, w) => { for (let i = 0; i < 6; i++) { b[i] += w * J[i] * r; for (let k = 0; k < 6; k++) A[i][k] += w * J[i] * J[k]; } };
    for (const u of use) { const [x, y, z] = u.p.map((v, k) => v - c[k]), e = u.q.map((v, k) => v - u.p[k]), m = u.m; add([y * m[2] - z * m[1], z * m[0] - x * m[2], x * m[1] - y * m[0], ...m], e[0] * m[0] + e[1] * m[1] + e[2] * m[2], 1); const w = 0.03; add([0, z, -y, 1, 0, 0], e[0], w); add([-z, 0, x, 0, 1, 0], e[1], w); add([y, -x, 0, 0, 0, 1], e[2], w); }
    for (let i = 0; i < 6; i++) A[i][i] += 1e-3 * use.length; const x = solve6(A, b); if (!x) return false; const ang = Math.hypot(x[0], x[1], x[2]), G = new THREE.Matrix4(); if (ang > 1e-12) G.makeRotationAxis(new THREE.Vector3(x[0] / ang, x[1] / ang, x[2] / ang), Math.min(ang, 0.35));
    T.premultiply(new THREE.Matrix4().makeTranslation(...c.map((v, k) => v + x[3 + k])).multiply(G).multiply(new THREE.Matrix4().makeTranslation(...c.map(v => -v)))); return Math.hypot(x[3], x[4], x[5]) + ang * 25;
  };
  const score = (S, T) => { const L = pairs(S, T, 2.5), near = L.filter(u => u.d <= 1).length / S.n, D = L.map(u => u.d).sort((a, b) => a - b); return { cover: near, wide: L.length / S.n, median: D.length ? D[D.length >> 1] : Infinity }; };
  const was = score(many, new THREE.Matrix4()).cover; if (was >= minCover) return { M: new THREE.Matrix4(), cover: was, median: score(many, new THREE.Matrix4()).median, angle: 0, moved: 0, was, same: true };
  // vier ronden, steeds minder standen met meer punten: grof (24 richtingen, en elk ook 22° gekanteld: de platste richting van een
  // gehemelte en die van een plaat met een wal erop schelen soms 20–30°), twee keer de beste, dan precies
  const soft = (S, T) => pairs(S, T, 5).reduce((a, u) => a + Math.exp(-((u.d / 1.5) ** 2)), 0) / S.n, Q = []; const tiny = surfaceSamples(jaw, 110); let list = [];
  const perp = new THREE.Vector3(1, 0, 0).cross(V(nE)).lengthSq() > 0.1 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), ax = perp.cross(V(nE)).normalize(), ay = V(nE).cross(ax).normalize(); for (const [a, g] of [[ax, 0], [ax, 0.38], [ax, -0.38], [ay, 0.38], [ay, -0.38]]) Q.push(new THREE.Quaternion().setFromAxisAngle(a, g));
  for (const up of [1, -1]) for (let k = 0; k < 12; k++) for (const tilt of Q) {
    const q = new THREE.Quaternion().setFromUnitVectors(V(nJ), V(nE).multiplyScalar(up)); q.premultiply(new THREE.Quaternion().setFromAxisAngle(V(nE), k * Math.PI / 6)).premultiply(tilt);
    const T = new THREE.Matrix4().makeTranslation(...cE).multiply(new THREE.Matrix4().makeRotationFromQuaternion(q)).multiply(new THREE.Matrix4().makeTranslation(...cJ.map(v => -v)));
    for (let it = 0; it < 7; it++) if (step(tiny, T, 14 - 8 * it / 6, 0.8) === false) break; list.push({ T, v: soft(tiny, T) }); if (due()) yield 'voorbeeld op de kaak passen';
  }
  const best4 = (L, n) => L.sort((a, b) => b.v - a.v).slice(0, n); list = best4(list, 18); log?.('grof', list.slice(0, 8).map(c => c.v.toFixed(2)).join(' '));
  for (const c of list) { for (let it = 0; it < 12; it++) if (step(few, c.T, 6 - 3.5 * it / 11, 0.8) === false) break; c.v = soft(few, c.T); if (due()) yield 'voorbeeld op de kaak passen'; }
  list = best4(list, 4); log?.('beter', list.map(c => c.v.toFixed(2)).join(' ')); let best = null;
  for (const c of list) { for (let it = 0; it < 40; it++) { const m = step(many, c.T, Math.max(1, 5 - 4 * it / 20), 0.8); if (m === false || (it > 20 && m < 1e-3)) break; if (due()) yield 'voorbeeld op de kaak passen'; } const s = score(many, c.T); log?.('fijn', s.cover.toFixed(2), s.median.toFixed(3)); if (!best || s.cover > best.cover) best = { ...s, T: c.T }; if (best.cover > 0.97) break; }
  if (!best || best.cover < minCover || best.cover < was + 0.3) return null; // een beetje beter is geen reden om iets te verplaatsen
  const M = best.T.clone().invert(), pos = new THREE.Vector3(), rot = new THREE.Quaternion(), sc = new THREE.Vector3(); M.decompose(pos, rot, sc);
  const c = V(cE), moved = c.clone().applyMatrix4(M).distanceTo(c); return { M, cover: best.cover, median: best.median, was, same: false, angle: 2 * Math.acos(Math.min(1, Math.abs(rot.w))) * 180 / Math.PI, moved };
}
/** Zelfde, in één keer (voor de tests). */
export function fitOnJaw(example, jaw, opts = {}) { const g = fitOnJawSteps(example, jaw, opts); let r = g.next(); while (!r.done) r = g.next(); return r.value; }
