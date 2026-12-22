// v81: opstelling overnemen van een oude prothese (kopieprothese). De nieuwe elementen komen op de plek van de oude:
// eerst de hele opstelling als één geheel, daarna elk element apart, naar de kronen van de oude prothese gepast
// (punt-naar-vlak-ICP op de zichtbare kroon). De oude prothese en de kaak delen hetzelfde assenstelsel: de kaak is de
// weefselzijde van dezelfde STL (stap Scan & mesh: 'Weefselzijde uit product halen').
import * as THREE from 'three';
import { TriBVH } from './bvh.js';
import { weld, vertexNormals } from './mesh.js';

const SAMPLES = new WeakMap();
/** Kroonpunten (lokaal) met normalen: boven de hals (lokale y > crownFrom), hooguit maxPoints, gelijkmatig verdeeld. */
export function crownSamples(soup, { crownFrom = 1.5, maxPoints = 500 } = {}) {
  const key = SAMPLES.get(soup); if (key && key.crownFrom === crownFrom && key.maxPoints === maxPoints) return key.s;
  const m = weld(soup, 1e-5), N = vertexNormals(m), P = m.positions, keep = [];
  for (let v = 0; v < P.length / 3; v++) if (P[v * 3 + 1] > crownFrom) keep.push(v);
  // gelijkmatig uitdunnen over een raster van 0,6 mm (dichte punten bij de knobbels tellen niet dubbel)
  const cell = 0.6, seen = new Set(), pick = [];
  for (const v of keep) { const k = `${Math.floor(P[v * 3] / cell)},${Math.floor(P[v * 3 + 1] / cell)},${Math.floor(P[v * 3 + 2] / cell)}`; if (!seen.has(k)) { seen.add(k); pick.push(v); } }
  const step = Math.max(1, pick.length / maxPoints), out = { p: [], n: [] };
  for (let i = 0; i < pick.length; i += step) { const v = pick[Math.floor(i)]; out.p.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); out.n.push(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]); }
  const s = { p: Float64Array.from(out.p), n: Float64Array.from(out.n) };
  SAMPLES.set(soup, { crownFrom, maxPoints, s });
  return s;
}

/** Referentie (oude prothese): BVH en facetnormalen. */
export function referenceOf(soup) {
  const bvh = new TriBVH(soup), nf = soup.length / 9, fn = new Float32Array(nf * 3);
  for (let f = 0; f < nf; f++) {
    const o = f * 9, ux = soup[o + 3] - soup[o], uy = soup[o + 4] - soup[o + 1], uz = soup[o + 5] - soup[o + 2], vx = soup[o + 6] - soup[o], vy = soup[o + 7] - soup[o + 1], vz = soup[o + 8] - soup[o + 2];
    let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1; fn[f * 3] = x / l; fn[f * 3 + 1] = y / l; fn[f * 3 + 2] = z / l;
  }
  return { bvh, fn };
}

// punten (wereld) van een set elementen met hun matrices
function worldPoints(entries) {
  const P = [], Nn = [], owner = [];
  for (let k = 0; k < entries.length; k++) {
    const { s, M } = entries[k], e = M.elements;
    for (let i = 0; i < s.p.length; i += 3) {
      const x = s.p[i], y = s.p[i + 1], z = s.p[i + 2], nx = s.n[i], ny = s.n[i + 1], nz = s.n[i + 2];
      P.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
      let a = e[0] * nx + e[4] * ny + e[8] * nz, b = e[1] * nx + e[5] * ny + e[9] * nz, c = e[2] * nx + e[6] * ny + e[10] * nz; const l = Math.hypot(a, b, c) || 1;
      Nn.push(a / l, b / l, c / l); owner.push(k);
    }
  }
  return { P, N: Nn, owner };
}

// lineair 6×6 oplossen (Gauss met pivot)
function solve6(A, b) {
  const n = 6, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-12) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = c + 1; r < n; r++) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) { let s = M[r][n]; for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k]; x[r] = s / M[r][r]; }
  return x;
}

/**
 * Eén ICP-stap (punt-naar-vlak, met een beetje punt-naar-punt voor de stabiliteit) voor een set punten.
 * Geeft { T (Matrix4, wereld), rms, inliers, n } of null.
 */
function icpStep(ref, pts, maxDist, { trim = 0.8, minDot = 0.4, lambda = 1e-3, rotReg = 0, rotNow = null, lockDir = null, lock = 50 } = {}) {
  const { P, N } = pts, n = P.length / 3, pairs = [];
  for (let i = 0; i < n; i++) {
    const d = ref.bvh.closest(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], maxDist); if (!(d < maxDist)) continue;
    const f = ref.bvh.face, rn = [ref.fn[f * 3], ref.fn[f * 3 + 1], ref.fn[f * 3 + 2]];
    if (rn[0] * N[i * 3] + rn[1] * N[i * 3 + 1] + rn[2] * N[i * 3 + 2] < minDot) continue; // andere kant (bv. linguaal ↔ labiaal)
    pairs.push({ i, d, q: [ref.bvh.point[0], ref.bvh.point[1], ref.bvh.point[2]], n: rn });
  }
  if (pairs.length < 12) return null;
  pairs.sort((a, b) => a.d - b.d);
  const use = pairs.slice(0, Math.max(12, Math.floor(pairs.length * trim)));
  let cx = 0, cy = 0, cz = 0; for (const u of use) { cx += P[u.i * 3]; cy += P[u.i * 3 + 1]; cz += P[u.i * 3 + 2]; } cx /= use.length; cy /= use.length; cz /= use.length;
  const A = [...Array(6)].map(() => new Array(6).fill(0)), b = new Array(6).fill(0);
  const add = (J, r, w) => { for (let a = 0; a < 6; a++) { b[a] += w * J[a] * r; for (let c = 0; c < 6; c++) A[a][c] += w * J[a] * J[c]; } };
  let ss = 0;
  for (const u of use) {
    const px = P[u.i * 3] - cx, py = P[u.i * 3 + 1] - cy, pz = P[u.i * 3 + 2] - cz, [nx, ny, nz] = u.n;
    const ex = u.q[0] - P[u.i * 3], ey = u.q[1] - P[u.i * 3 + 1], ez = u.q[2] - P[u.i * 3 + 2];
    // punt-naar-vlak: (p × n)·r + n·t = (q − p)·n
    add([py * nz - pz * ny, pz * nx - px * nz, px * ny - py * nx, nx, ny, nz], ex * nx + ey * ny + ez * nz, 1);
    // punt-naar-punt (licht): per as
    const w2 = 0.05;
    add([0, pz, -py, 1, 0, 0], ex, w2); add([-pz, 0, px, 0, 1, 0], ey, w2); add([py, -px, 0, 0, 0, 1], ez, w2);
    ss += u.d * u.d;
  }
  for (let a = 0; a < 6; a++) A[a][a] += lambda * use.length;
  // draaien t.o.v. de beginstand kost iets (per element): een ronde kroon kan anders vrij om een as blijven draaien
  // zonder dat de afstand merkbaar verandert (bij elke nieuwe poging weer 10–19° verder). rotNow: huidige draaiing
  // (as × hoek) t.o.v. de beginstand; minimaliseer |fout|² + rotReg·n·|rotNow + x|².
  if (rotReg) for (let a = 0; a < 3; a++) { A[a][a] += rotReg * use.length; b[a] -= rotReg * use.length * (rotNow ? rotNow[a] : 0); }
  // v81: per element niet langs de boog schuiven (mesiodistaal): de plek langs de boog volgt uit de contacten. Anders
  // sprong een premolaar soms naar de oude buurman (3 mm overlap aan de ene kant, 5 mm spleet aan de andere).
  if (lockDir) for (let a = 0; a < 3; a++) for (let c = 0; c < 3; c++) A[3 + a][3 + c] += lock * use.length * lockDir[a] * lockDir[c];
  const x = solve6(A, b); if (!x) return null;
  const ang = Math.hypot(x[0], x[1], x[2]), R = new THREE.Matrix4();
  if (ang > 1e-12) R.makeRotationAxis(new THREE.Vector3(x[0] / ang, x[1] / ang, x[2] / ang), ang);
  const T = new THREE.Matrix4().makeTranslation(cx + x[3], cy + x[4], cz + x[5]).multiply(R).multiply(new THREE.Matrix4().makeTranslation(-cx, -cy, -cz));
  return { T, rms: Math.sqrt(ss / use.length), inliers: pairs.length, n, angle: ang, shift: Math.hypot(x[3], x[4], x[5]) };
}

function* runIcp(ref, entries, { iters = 25, from = 4, to = 1, trim = 0.8, maxAngle = Infinity, rotReg = 0, lockMesial = false, due = () => false } = {}) {
  let last = null, total = new THREE.Matrix4(), angleSum = 0;
  const q0 = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(entries[0].M)), qn = new THREE.Quaternion();
  for (let k = 0; k < iters; k++) {
    if (due()) yield 'opstelling overnemen';
    const maxDist = from + (to - from) * Math.min(1, k / Math.max(1, iters * 0.6));
    // huidige draaiing t.o.v. het begin (as × hoek, wereld)
    qn.setFromRotationMatrix(new THREE.Matrix4().extractRotation(entries[0].M)).multiply(q0.clone().invert());
    const ang = 2 * Math.acos(Math.min(1, Math.abs(qn.w))), sgn = qn.w < 0 ? -1 : 1, sl = Math.sqrt(Math.max(1e-16, 1 - qn.w * qn.w));
    const rotNow = ang > 1e-9 ? [sgn * qn.x / sl * ang, sgn * qn.y / sl * ang, sgn * qn.z / sl * ang] : [0, 0, 0];
    let lockDir = null;
    if (lockMesial) { const e = entries[0].M.elements, l = Math.hypot(e[0], e[1], e[2]) || 1; lockDir = [e[0] / l, e[1] / l, e[2] / l]; }
    const st = icpStep(ref, worldPoints(entries), maxDist, { trim, rotReg, rotNow, lockDir }); if (!st) break;
    if (ang + st.angle > maxAngle) break;
    angleSum += st.angle;
    for (const e of entries) e.M.premultiply(st.T);
    total.premultiply(st.T); last = st;
    if (st.angle < 2e-5 && st.shift < 2e-4 && k > 4) break;
  }
  return { last, total, angleSum };
}

// dekking: deel van de kroonpunten met een tegenhanger op ≤ tol mm (zelfde kant), en de rms daarvan
function coverage(ref, e, tol) {
  const W = worldPoints([e]); let hit = 0, ss = 0;
  for (let i = 0; i < W.P.length / 3; i++) {
    const d = ref.bvh.closest(W.P[i * 3], W.P[i * 3 + 1], W.P[i * 3 + 2], tol); if (!(d < tol)) continue;
    const f = ref.bvh.face; if (ref.fn[f * 3] * W.N[i * 3] + ref.fn[f * 3 + 1] * W.N[i * 3 + 1] + ref.fn[f * 3 + 2] * W.N[i * 3 + 2] < 0.4) continue;
    hit++; ss += d * d;
  }
  return { cover: hit / Math.max(1, W.P.length / 3), rms: hit ? Math.sqrt(ss / hit) : Infinity };
}

/**
 * Pas de elementen aan de oude prothese aan. items: [{ fdi, soup (lokaal), M (Matrix4, wereld) }] — M wordt aangepast.
 * Geeft per element { fdi, rms, cover (deel van de kroonpunten met een tegenhanger ≤ 0,6 mm), moved (mm), angle (°), ok }
 * en voor het geheel { rms, moved }.
 */
export function fitToReference(items, refSoup, opts = {}) {
  const g = fitSteps(items, refSoup, opts); let r = g.next();
  while (!r.done) r = g.next();
  return r.value;
}
/** Zelfde als fitToReference, als generator (pauzeert met yield als due() waar is). */
export function* fitSteps(items, refSoup, { crownFrom = 1.5, maxPoints = 400, perTooth = true, whole = true, due = () => false } = {}) {
  const ref = referenceOf(refSoup);
  if (due()) yield 'opstelling overnemen';
  const entries = items.map(it => ({ fdi: it.fdi, s: crownSamples(it.soup, { crownFrom, maxPoints }), M: it.M, M0: it.M.clone() }));
  // 1. de hele opstelling (behoudt onderlinge stand): grof naar fijn. v94: niet als elk element al op zijn eigen oude tand staat
  // (whole = false): steile labiale vlakken geven weinig houvast in de hoogte, en de rij kon dan 2–3 mm kantelen
  const g = whole ? yield* runIcp(ref, entries, { iters: 30, from: 5, to: 1.2, trim: 0.75, due }) : { last: null, total: new THREE.Matrix4() };
  const afterGlobal = entries.map(e => e.M.clone());
  // heeft het voorbeeld wel tanden? (een lepel of beetplaat met wal niet): mediane dekking op 1 mm
  const cov = entries.map(e => coverage(ref, e, 1.0).cover).sort((a, b) => a - b), med = cov[Math.floor(cov.length / 2)] ?? 0;
  if (med < 0.25) { for (const e of entries) e.M.copy(e.M0); return { aborted: true, reason: 'geen tanden', coverage: med, teeth: [], global: { rms: g.last?.rms ?? null, moved: 0 } }; }
  // 2. elk element apart (hooguit 15° draaien t.o.v. de stand na stap 1; draaien kost iets, zie icpStep)
  const per = [];
  for (let k = 0; k < entries.length; k++) {
    const e = entries[k];
    if (perTooth) yield* runIcp(ref, [e], { iters: 30, from: 1.6, to: 0.6, trim: 0.85, maxAngle: 15 * Math.PI / 180, rotReg: 1.3, lockMesial: true, due });
    const { cover, rms } = coverage(ref, e, 0.6);
    const p0 = new THREE.Vector3().setFromMatrixPosition(e.M0), p1 = new THREE.Vector3().setFromMatrixPosition(e.M);
    const q0 = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(e.M0)), q1 = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(e.M));
    // weinig houvast (bv. een 7 waar de oude prothese alleen basis had): terug naar de stand na stap 1
    const ok = cover >= 0.2;
    if (!ok) e.M.copy(afterGlobal[k]);
    per.push({ fdi: e.fdi, rms, cover, moved: p0.distanceTo(p1), angle: q0.angleTo(q1) * 180 / Math.PI, ok });
  }
  return { teeth: per, global: { rms: g.last?.rms ?? null, moved: new THREE.Vector3().setFromMatrixPosition(g.total).length() } };
}
