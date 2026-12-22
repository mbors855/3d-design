// v87: projectcode in de polijstzijde van de prothese graveren (identificatie van de prothese).
// Waar: zoals de forensische literatuur aanraadt op de polijstzijde, in de bovenkaak posterolateraal in het verhemelte,
// in de onderkaak linguaal bij de molaren. Nooit in de middellijn (daar breekt een bovenprothese het eerst), niet tegen
// de elementen, alleen waar de basis na het graveren nog dik genoeg blijft, en op een gelijkmatig vlak (niet over een
// festoen of papil: dan is de tekst niet te lezen).
// Hoe: enkellijnsletters zoals van een graveermachine, met een vaste lijndikte. De omtrek van de lijnen (marching
// squares) wordt een stempel: bovenkant 0,4 mm boven het oppervlak, bodem 'diepte' eronder, elk punt langs dezelfde
// richting op het werkelijke oppervlak gelegd (de bodem volgt het oppervlak). De stempel gaat er met Manifold af.
import * as THREE from 'three';
import { TriBVH } from './bvh.js';

// ---------- letters: raster 4 × 6 (hoofdletterhoogte 6), smalle tekens 1,2–2 breed ----------
const arc = (cx, cy, rx, ry, a0, a1, n = 12) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });
const ring = (cx, cy, rx, ry, n = 24) => arc(cx, cy, rx, ry, 90, 450, n);
const turn = s => s.map(l => l.map(([x, y]) => [4 - x, 6 - y]));
const SIX = [arc(2, 3, 2, 3, 50, 200, 10), ring(2, 1.9, 1.9, 1.9, 20)];
const P_BOWL = [[0, 0], [0, 6], [2.4, 6], ...arc(2.4, 4.4, 1.6, 1.6, 90, -90, 10).slice(1), [0, 2.8]];
export const GLYPHS = {
  A: [[[0, 0], [2, 6], [4, 0]], [[0.7, 2.1], [3.3, 2.1]]],
  B: [[[0, 0], [0, 6], [2.2, 6], ...arc(2.2, 4.5, 1.5, 1.5, 90, -90, 8).slice(1), [0, 3]], [[0, 3], [2.4, 3], ...arc(2.4, 1.5, 1.6, 1.5, 90, -90, 8).slice(1), [0, 0]]],
  C: [arc(2, 3, 2, 3, 40, 320, 18)],
  D: [[[0, 0], [0, 6], [1.6, 6], ...arc(1.6, 3, 2.4, 3, 90, -90, 14).slice(1), [0, 0]]],
  E: [[[4, 6], [0, 6], [0, 0], [4, 0]], [[0, 3], [3, 3]]],
  F: [[[4, 6], [0, 6], [0, 0]], [[0, 3], [3, 3]]],
  G: [[...arc(2, 3, 2, 3, 40, 345, 18), [4, 2.7], [2.3, 2.7]]],
  H: [[[0, 0], [0, 6]], [[4, 0], [4, 6]], [[0, 3], [4, 3]]],
  I: [[[0, 0], [2, 0]], [[1, 0], [1, 6]], [[0, 6], [2, 6]]],
  J: [[[3.6, 6], [3.6, 1.6], ...arc(1.9, 1.6, 1.7, 1.6, 0, -180, 10).slice(1)]],
  K: [[[0, 0], [0, 6]], [[3.9, 6], [0, 2.1]], [[1.3, 3.4], [4, 0]]],
  L: [[[0, 6], [0, 0], [4, 0]]],
  M: [[[0, 0], [0, 6], [2, 2.2], [4, 6], [4, 0]]],
  N: [[[0, 0], [0, 6], [4, 0], [4, 6]]],
  O: [ring(2, 3, 2, 3, 28)],
  P: [P_BOWL],
  Q: [ring(2, 3, 2, 3, 28), [[2.5, 1.4], [4.1, -0.3]]],
  R: [P_BOWL, [[2.1, 2.8], [4, 0]]],
  S: [[...arc(2, 4.5, 1.9, 1.5, 20, 270, 14), ...arc(2, 1.5, 2, 1.5, 90, -160, 16).slice(1)]],
  T: [[[0, 6], [4, 6]], [[2, 6], [2, 0]]],
  U: [[[0, 6], [0, 2], ...arc(2, 2, 2, 2, 180, 360, 12).slice(1), [4, 6]]],
  V: [[[0, 6], [2, 0], [4, 6]]],
  W: [[[0, 6], [1, 0], [2, 4.2], [3, 0], [4, 6]]],
  X: [[[0, 0], [4, 6]], [[0, 6], [4, 0]]],
  Y: [[[0, 6], [2, 3], [4, 6]], [[2, 3], [2, 0]]],
  Z: [[[0, 6], [4, 6], [0, 0], [4, 0]]],
  0: [ring(2, 3, 2, 3, 28), [[3.1, 5.1], [0.9, 0.9]]], // met schuine streep: niet te verwarren met de O
  1: [[[0.9, 4.7], [2.3, 6], [2.3, 0]], [[1, 0], [3.6, 0]]],
  2: [[...arc(2, 4.2, 1.9, 1.8, 165, -25, 14), [0, 0], [4, 0]]],
  3: [[...arc(2, 4.5, 1.8, 1.5, 150, -90, 12), ...arc(2, 1.5, 2, 1.5, 90, -150, 14).slice(1)]],
  4: [[[3, 0], [3, 6], [0, 1.7], [4, 1.7]]],
  5: [[[3.8, 6], [0.6, 6], ...arc(2, 1.95, 2, 1.95, 135, -150, 16)]],
  6: SIX,
  7: [[[0, 6], [4, 6], [1.5, 0]]],
  8: [ring(2, 4.5, 1.7, 1.5, 20), ring(2, 1.55, 2, 1.55, 24)],
  9: turn(SIX),
  '-': [[[0.6, 3], [3.4, 3]]],
  '.': [[[0.6, 0.3], [0.6, 0.4]]],
  ':': [[[0.6, 0.9], [0.6, 1]], [[0.6, 4], [0.6, 4.1]]],
  '/': [[[0.2, 0], [3.8, 6]]],
  '+': [[[2, 1.2], [2, 4.8]], [[0.2, 3], [3.8, 3]]],
};
const WIDTH = { I: 2, '.': 1.2, ':': 1.2, ' ': 2.4 };
const GAP = 1.6, LEAD = 0.5;

/** Tekst voor de gravure uit de projectcode: hoofdletters, alleen tekens die het lettertype kent, hooguit 'max' tekens
 *  (de eerste woorden: '1234 jansen beetplaat bk' → '1234 JANSEN'). */
export function labelFor(code, max = 14) {
  const clean = String(code ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/_/g, '-');
  const toks = [...clean].filter(c => GLYPHS[c] || /\s/.test(c)).join('').split(/\s+/).filter(Boolean);
  if (!toks.length) return '';
  let out = toks[0].slice(0, max);
  for (const t of toks.slice(1)) { if (out.length + 1 + t.length > max) break; out += ' ' + t; }
  return out;
}

const lineUnits = l => [...l].reduce((s, c) => s + (WIDTH[c] ?? 4), 0) + Math.max(0, l.length - 1) * GAP;
/** Twee regels: splitsen bij de spatie of het streepje het dichtst bij het midden (het streepje blijft op regel 1). */
export function splitTwo(text) {
  let best = -1, bd = Infinity;
  for (let i = 1; i < text.length - 1; i++) if (text[i] === ' ' || text[i] === '-') { const d = Math.abs(i - text.length / 2); if (d < bd) { bd = d; best = i; } }
  if (best < 0) return null;
  return text[best] === ' ' ? [text.slice(0, best), text.slice(best + 1)] : [text.slice(0, best + 1), text.slice(best + 1)];
}
/** Lijnen van de tekst in mm, gecentreerd op (0, 0): { polys, width, height }. h = hoofdletterhoogte. */
export function layoutText(lines, h) {
  const u = h / 6, polys = [], widths = lines.map(lineUnits), H = lines.length * 6 + (lines.length - 1) * LEAD * 6;
  lines.forEach((l, k) => {
    let x = -widths[k] / 2; const y0 = H / 2 - 6 - k * 6 * (1 + LEAD);
    for (const c of l) {
      for (const s of GLYPHS[c] ?? []) polys.push(s.map(([px, py]) => [(x + px) * u, (y0 + py) * u]));
      x += (WIDTH[c] ?? 4) + GAP;
    }
  });
  return { polys, width: Math.max(...widths) * u, height: H * u };
}
/** Lijndikte bij hoofdletterhoogte h (mm): 0,35–0,5 mm. */
export const strokeWidth = h => Math.max(0.35, Math.min(0.5, 0.15 * h));

// ---------- omtrek van de lijnen: marching squares op de afstand tot de lijnen ----------
/** Gesloten lussen (mm) rond de lijnen met halve dikte 'half': de lijn ligt links (buitenlussen tegen de klok in,
 *  gaten met de klok mee). */
export function strokeLoops(polys, half, { res = 0.04, tol = 0.006 } = {}) {
  const segs = [];
  for (const p of polys) { if (p.length === 1) segs.push([p[0][0], p[0][1], p[0][0], p[0][1]]); for (let i = 1; i < p.length; i++) segs.push([p[i - 1][0], p[i - 1][1], p[i][0], p[i][1]]); }
  if (!segs.length) return [];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of segs) { x0 = Math.min(x0, s[0], s[2]); x1 = Math.max(x1, s[0], s[2]); y0 = Math.min(y0, s[1], s[3]); y1 = Math.max(y1, s[1], s[3]); }
  const pad = half + 3 * res; x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
  const nx = Math.ceil((x1 - x0) / res) + 1, ny = Math.ceil((y1 - y0) / res) + 1;
  // emmers van 1 mm met de lijnstukken die er dichtbij liggen
  const B = 1, bx = Math.ceil((x1 - x0) / B) + 1, by = Math.ceil((y1 - y0) / B) + 1, buckets = Array.from({ length: bx * by }, () => []), r = half + 2 * res;
  segs.forEach((s, k) => {
    const i0 = Math.max(0, Math.floor((Math.min(s[0], s[2]) - r - x0) / B)), i1 = Math.min(bx - 1, Math.floor((Math.max(s[0], s[2]) + r - x0) / B));
    const j0 = Math.max(0, Math.floor((Math.min(s[1], s[3]) - r - y0) / B)), j1 = Math.min(by - 1, Math.floor((Math.max(s[1], s[3]) + r - y0) / B));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) buckets[j * bx + i].push(k);
  });
  const f = new Float64Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + i * res, y = y0 + j * res, list = buckets[Math.min(by - 1, Math.floor((y - y0) / B)) * bx + Math.min(bx - 1, Math.floor((x - x0) / B))];
    let d2 = Infinity;
    for (const k of list) {
      const s = segs[k], ex = s[2] - s[0], ey = s[3] - s[1], l2 = ex * ex + ey * ey;
      const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - s[0]) * ex + (y - s[1]) * ey) / l2)) : 0;
      const dx = x - s[0] - t * ex, dy = y - s[1] - t * ey, q = dx * dx + dy * dy; if (q < d2) d2 = q;
    }
    const v = Math.sqrt(d2) - half; f[j * nx + i] = v === 0 ? 1e-9 : v;
  }
  // per cel de randen tegen de klok in (onder, rechts, boven, links); een snijpunt is 'uit' als de lijn daar de cel
  // uit gaat. Het stukje omtrek loopt van 'uit' naar 'in', met de lijn links. Zadel: het midden beslist.
  const H = ny * (nx - 1), hid = (i, j) => j * (nx - 1) + i, vid = (i, j) => H + j * nx + i;
  const pts = new Map(), next = new Map();
  const cross = (id, p, q) => { if (pts.has(id)) return; const t = f[p] / (f[p] - f[q]), pi = p % nx, pj = (p / nx) | 0, qi = q % nx, qj = (q / nx) | 0; pts.set(id, [x0 + (pi + t * (qi - pi)) * res, y0 + (pj + t * (qj - pj)) * res]); };
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = j * nx + i, b = a + 1, c = a + nx + 1, d = a + nx;
    const ia = f[a] < 0, ib = f[b] < 0, ic = f[c] < 0, idd = f[d] < 0;
    if (ia === ib && ib === ic && ic === idd) continue;
    const E = [[a, b, ia, ib, hid(i, j)], [b, c, ib, ic, vid(i + 1, j)], [c, d, ic, idd, hid(i, j + 1)], [d, a, idd, ia, vid(i, j)]], cr = [];
    for (const [p, q, ip, iq, id] of E) if (ip !== iq) { cr.push({ out: ip, id }); cross(id, p, q); }
    if (cr.length === 2) { const o = cr[0].out ? cr[0] : cr[1], n = cr[0].out ? cr[1] : cr[0]; next.set(o.id, n.id); }
    else { const mid = f[a] + f[b] + f[c] + f[d] < 0; for (let m = 0; m < 4; m++) if (cr[m].out) next.set(cr[m].id, cr[(m + (mid ? 1 : 3)) % 4].id); }
  }
  const loops = [], seen = new Set();
  for (const start of next.keys()) {
    if (seen.has(start)) continue;
    const loop = []; let cur = start;
    while (cur !== undefined && !seen.has(cur)) { seen.add(cur); loop.push(pts.get(cur)); cur = next.get(cur); }
    if (cur === start && loop.length >= 3) loops.push(simplifyClosed(loop, tol));
  }
  return loops.filter(l => l.length >= 3 && Math.abs(loopArea(l)) > 1e-4);
}
export const loopArea = l => { let a = 0; for (let i = 0, n = l.length; i < n; i++) { const p = l[i], q = l[(i + 1) % n]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
// Douglas–Peucker op een gesloten lus (twee ankers: punt 0 en het verste punt daarvan)
function simplifyClosed(p, tol) {
  const n = p.length; if (n < 8) return p;
  let far = 0, fd = -1; for (let i = 1; i < n; i++) { const d = (p[i][0] - p[0][0]) ** 2 + (p[i][1] - p[0][1]) ** 2; if (d > fd) { fd = d; far = i; } }
  const keep = new Uint8Array(n); keep[0] = keep[far] = 1;
  const stack = [[0, far], [far, n]];
  while (stack.length) {
    const [s, e] = stack.pop(); if (e - s < 2) continue;
    const A = p[s], Bq = p[e % n], ex = Bq[0] - A[0], ey = Bq[1] - A[1], l = Math.hypot(ex, ey) || 1e-12;
    let worst = -1, wd = tol;
    for (let i = s + 1; i < e; i++) { const d = Math.abs((p[i][0] - A[0]) * ey - (p[i][1] - A[1]) * ex) / l; if (d > wd) { wd = d; worst = i; } }
    if (worst >= 0) { keep[worst] = 1; stack.push([s, worst], [worst, e]); }
  }
  return p.filter((_, i) => keep[i]);
}
const inPoly = (pt, l) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) { const a = l[i], b = l[j]; if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < (b[0] - a[0]) * (pt[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
/** Lussen groeperen: elke buitenlus met de gaten erin. */
export function groupLoops(loops) {
  const outers = loops.filter(l => loopArea(l) > 0).map(l => ({ outer: l, area: loopArea(l), holes: [] }));
  for (const h of loops.filter(l => loopArea(l) < 0)) {
    let best = null; for (const o of outers) if (inPoly(h[0], o.outer) && (!best || o.area < best.area)) best = o;
    if (best) best.holes.push(h);
  }
  return outers;
}

// ---------- stempel ----------
/** Gesloten stempel uit de vormen: place(u, v) → { s: punt op het oppervlak, w: richting naar buiten } of null.
 *  Bovenkant 'lift' buiten het oppervlak, bodem 'depth' erin; wanden langs w. Geeft een soup of null. */
export function stampSoup(shapes, place, { depth = 0.35, lift = 0.4 } = {}) {
  const P = [], tris = [];
  for (const sh of shapes) {
    const rings = [sh.outer, ...sh.holes], ids = [];
    for (const r of rings) {
      const ri = [];
      for (const [u, v] of r) {
        const q = place(u, v); if (!q) return null;
        ri.push(P.length / 3);
        P.push(q.s[0] + q.w[0] * lift, q.s[1] + q.w[1] * lift, q.s[2] + q.w[2] * lift, q.s[0] - q.w[0] * depth, q.s[1] - q.w[1] * depth, q.s[2] - q.w[2] * depth);
      }
      ids.push(ri);
    }
    const flat = rings.flat(), fid = ids.flat();
    const faces = THREE.ShapeUtils.triangulateShape(sh.outer.map(p => new THREE.Vector2(p[0], p[1])), sh.holes.map(h => h.map(p => new THREE.Vector2(p[0], p[1]))));
    for (const [a, b, c] of faces) {
      const pa = flat[a], pb = flat[b], pc = flat[c], ar = (pb[0] - pa[0]) * (pc[1] - pa[1]) - (pc[0] - pa[0]) * (pb[1] - pa[1]);
      const [A, Bq, Cq] = ar >= 0 ? [fid[a], fid[b], fid[c]] : [fid[a], fid[c], fid[b]];
      tris.push(A, Bq, Cq, A + 1, Cq + 1, Bq + 1); // bovenkant naar buiten, bodem naar binnen (punt + 1 = bodem)
    }
    for (const ri of ids) for (let k = 0; k < ri.length; k++) { const i0 = ri[k], i1 = ri[(k + 1) % ri.length]; tris.push(i0 + 1, i1 + 1, i1, i0 + 1, i1, i0); }
  }
  const out = new Float32Array(tris.length * 3);
  for (let i = 0; i < tris.length; i++) { const v = tris[i] * 3; out[i * 3] = P[v]; out[i * 3 + 1] = P[v + 1]; out[i * 3 + 2] = P[v + 2]; }
  return out;
}

// ---------- plek zoeken ----------
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const nrm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const comb = (p, ...t) => { const o = p.slice(); for (let i = 0; i < t.length; i += 2) for (let k = 0; k < 3; k++) o[k] += t[i][k] * t[i + 1]; return o; };
function faceN(s, f) { const o = f * 9; return nrm(cross3([s[o + 3] - s[o], s[o + 4] - s[o + 1], s[o + 5] - s[o + 2]], [s[o + 6] - s[o], s[o + 7] - s[o + 1], s[o + 8] - s[o + 2]])); }
/** Tekstvarianten van groot naar klein: één regel 3 / 2,5 mm, twee regels 2,5 mm, één regel 2 mm, twee regels 2 mm. */
export function labelConfigs(text) {
  const one = [text], two = splitTwo(text), out = [{ lines: one, h: 3 }, { lines: one, h: 2.5 }];
  if (two) out.push({ lines: two, h: 2.5 });
  out.push({ lines: one, h: 2 });
  if (two) out.push({ lines: two, h: 2 });
  return out;
}
const REASON = { edge: 'geen gesloten vlak (rand van de basis)', curved: 'niet vlak genoeg', thin: 'basis te dun', teeth: 'te dicht bij de elementen', none: 'geen zijdelingse elementen' };

/**
 * Plek voor de gravure op de polijstzijde van 'soup' (gesloten, naar buiten gericht).
 * frame: boogframe ({ O, X (patiënt-links), Y (anterior), N (occlusaal), jaw }); teeth: [{ fdi, p: halspunt in wereld }];
 * teethSoup: alle elementen (afstand ≥ 1,2 mm). De basis moet onder de tekst minstens depth + minLeft dik zijn.
 * Geeft { ok, C, U (leesrichting), V (boven), W (naar buiten), lines, h, side (+1 links, −1 rechts), fdi } of
 * { ok: false, reason }.
 */
export async function findLabelSite(soup, { frame, teeth = [], teethSoup = null, text, depth = 0.35, minLeft = 1.5, bvh = null, pause = null, log = null } = {}) {
  if (!text) return { ok: false, reason: 'geen tekst' };
  const T = bvh ?? new TriBVH(soup), TB = teethSoup?.length ? new TriBVH(teethSoup) : null;
  const { O, X, Y, N } = frame, upper = frame.jaw === 'upper';
  const fp = (x, y, n) => [0, 1, 2].map(i => O[i] + X[i] * x + Y[i] * y + N[i] * n);
  const tf = p => { const d = sub(p, O); return [dot(d, X), dot(d, Y), dot(d, N)]; };
  const ray = (o, d, tMin = 0, tMax = 60) => T.ray(o[0], o[1], o[2], d[0], d[1], d[2], tMin, tMax);
  // aanzetpunten per kant: midden van de 5 en 6, de 6, de 4 en 5, de 6 en 7
  const anchors = side => {
    const quad = upper ? (side > 0 ? 2 : 1) : (side > 0 ? 3 : 4);
    const post = teeth.filter(t => ((t.fdi / 10) | 0) === quad && t.fdi % 10 >= 4).map(t => ({ type: t.fdi % 10, fdi: t.fdi, f: tf(t.p) }));
    const at = k => post.find(p => p.type === k), mid = (a, b) => a && b ? { fdi: b.fdi, f: a.f.map((v, i) => (v + b.f[i]) / 2) } : null;
    let cs = [mid(at(5), at(6)), at(6), mid(at(4), at(5)), mid(at(6), at(7))].filter(Boolean); const out = [];
    // zonder zijdelingse elementen (lepel, beetplaat): uit het boogframe. R en L liggen achter op de kam (y = 0), M voor
    // (y = depth); de molaarstreek ligt rond 0–⅓ van de diepte, de kam op n ≈ 0
    const bare = !cs.length && !post.length;
    if (bare) cs = [0.2, 0.32, 0.08].map(k => ({ fdi: null, f: [side * (frame.width ?? 40) / 2, k * (frame.depth ?? 30), 0] }));
    // onderkaak: hoogte van de tekst onder de hals (met elementen) of onder de kamtop (lepel, beetplaat: een korte
    // linguale flens, bij een ondiep gescand model soms maar 6 mm hoog)
    const drops = bare ? [1.5, 3, 0, 4.5, 6] : [4, 5.5, 3, 7, 2];
    // bovenkaak: verhemelte op 7,5–12 mm van de middellijn, van onderen; onderkaak: linguale flens 3–7 mm onder de hals,
    // vanuit de tongruimte (middellijn) naar opzij
    for (const c of cs) {
      if (upper) for (const m of [9, 7.5, 10.5, 12]) out.push({ fdi: c.fdi, o: fp(side * m, c.f[1], c.f[2] + 15), d: N.map(v => -v) });
      else for (const dn of drops) out.push({ fdi: c.fdi, o: fp(0, c.f[1], c.f[2] - dn), d: X.map(v => v * side) });
    }
    return out;
  };
  const count = {}; let tries = 0;
  const validate = (C, U, V, W, Wt, Ht) => {
    const mg = 0.7, step = 0.7, nu = Math.max(2, Math.ceil((Wt + 2 * mg) / step)), nv = Math.max(2, Math.ceil((Ht + 2 * mg) / step));
    // eerst de randen en het midden (snel afwijzen), dan de rest
    const order = []; for (let a = 0; a <= nu; a++) for (let b = 0; b <= nv; b++) order.push([a, b, (a === 0 || a === nu || b === 0 || b === nv || 2 * b === nv) ? 0 : 1]);
    order.sort((p, q) => p[2] - q[2]);
    let lo = Infinity, hi = -Infinity, nMin = 1;
    for (const [a, b] of order) {
      const u = -Wt / 2 - mg + (Wt + 2 * mg) * a / nu, v = -Ht / 2 - mg + (Ht + 2 * mg) * b / nv;
      const o = comb(C, U, u, V, v, W, 4), t = ray(o, W.map(x => -x), 0, 9);
      if (!Number.isFinite(t)) return { bad: 'edge' };
      if (Math.abs(4 - t) > 2.5) return { bad: 'curved' };
      const n = faceN(T.soup, T.face), nd = dot(n, W); if (nd < 0.72) return { bad: 'curved' };
      const p = comb(o, W, -t), th = ray(comb(p, n, -0.01), n.map(x => -x), 0.02, 8);
      if (th < depth + minLeft) return { bad: 'thin' };
      if (TB && TB.closest(p[0], p[1], p[2], 1.2) < 1.2) return { bad: 'teeth' };
      lo = Math.min(lo, 4 - t); hi = Math.max(hi, 4 - t); nMin = Math.min(nMin, nd);
    }
    // hoe ongelijk: hoogteverschil onder de tekst plus de grootste kanteling van het oppervlak
    return { bad: null, rough: hi - lo + 4 * (1 - nMin) };
  };
  // per tekstvariant (groot naar klein) alle plekken bekijken en de gelijkmatigste nemen; rechts bij gelijke stand
  for (const cfg of labelConfigs(text)) {
    const lay = layoutText(cfg.lines, cfg.h); let best = null;
    for (const side of [-1, 1]) {
      const an = anchors(side); if (!an.length) { count.none = (count.none ?? 0) + 1; continue; }
      for (const a of an) {
        if (pause && ++tries % 8 === 0) await pause();
        const t = ray(a.o, a.d); if (!Number.isFinite(t)) { count.edge = (count.edge ?? 0) + 1; continue; }
        const n0 = faceN(T.soup, T.face); if (dot(n0, a.d) > -0.3) { count.curved = (count.curved ?? 0) + 1; continue; }
        const C = comb(a.o, a.d, t);
        // normaal over 3 × 3 mm gemiddeld (één scheef facet geeft geen scheve tekst)
        const t1 = nrm(cross3(n0, Math.abs(n0[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), t2 = cross3(n0, t1); let W = [0, 0, 0], good = 0;
        for (const du of [-1.5, 0, 1.5]) for (const dv of [-1.5, 0, 1.5]) {
          const o = comb(C, t1, du, t2, dv, n0, 3), tt = ray(o, n0.map(x => -x), 0, 6); if (!Number.isFinite(tt)) continue;
          const nn = faceN(T.soup, T.face); if (dot(nn, n0) > 0.5) { W = comb(W, nn, 1); good++; }
        }
        if (good < 7) { count.curved = (count.curved ?? 0) + 1; continue; }
        W = nrm(W);
        // boven: onderkaak naar occlusaal, bovenkaak naar de tanden (opzij); leesrichting zo dat de tekst van buiten
        // gezien niet gespiegeld is (U × V = W)
        const V0 = upper ? X.map(v => v * side) : N, frameFor = w => { const v0 = comb(V0, w, -dot(V0, w)); if (Math.hypot(...v0) < 0.3) return null; const u = nrm(cross3(v0, w)); return [u, cross3(w, u)]; };
        let UV = frameFor(W); if (!UV) { count.curved = (count.curved ?? 0) + 1; continue; }
        // vlak van de hele tekst: de gemiddelde normaal onder de tekst (op een gebogen flens staat de tekst dan zo
        // recht mogelijk; met alleen de normaal in het midden liepen de uiteinden scheef weg)
        { let Wa = [0, 0, 0], k = 0; const nW = W.map(x => -x);
          for (let a = -1; a <= 1; a += 0.25) for (let b = -1; b <= 1; b += 0.5) {
            const o = comb(C, UV[0], a * lay.width / 2, UV[1], b * lay.height / 2, W, 4), tt = ray(o, nW, 0, 9); if (!Number.isFinite(tt)) continue;
            const nn = faceN(T.soup, T.face); if (dot(nn, W) > 0.5) { Wa = comb(Wa, nn, 1); k++; }
          }
          if (k >= 20) { const W2 = nrm(Wa), UV2 = frameFor(W2); if (UV2) { W = W2; UV = UV2; } } }
        const [U, V] = UV;
        const r = validate(C, U, V, W, lay.width, lay.height);
        log?.({ h: cfg.h, lines: cfg.lines.length, side, fdi: a.fdi, o: a.o, C, W, ...r });
        if (r.bad) { count[r.bad] = (count[r.bad] ?? 0) + 1; continue; }
        const score = r.rough + (side < 0 ? 0 : 0.05);
        if (!best || score < best.score) best = { ok: true, C, U, V, W, lines: cfg.lines, h: cfg.h, side, fdi: a.fdi, width: lay.width, height: lay.height, rough: r.rough, score, bvh: T };
      }
    }
    if (best) return best;
  }
  const worst = Object.entries(count).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'none';
  return { ok: false, reason: REASON[worst] ?? worst };
}

/** Stempel voor een gevonden plek (gesloten soup) of null. */
export function labelStamp(site, { depth = 0.35, lift = 0.4 } = {}) {
  const { C, U, V, W, lines, h, bvh } = site, lay = layoutText(lines, h);
  const shapes = groupLoops(strokeLoops(lay.polys, strokeWidth(h) / 2));
  const nW = W.map(x => -x);
  const place = (u, v) => { const o = comb(C, U, u, V, v, W, 4), t = bvh.ray(o[0], o[1], o[2], nW[0], nW[1], nW[2], 0, 9); return Number.isFinite(t) ? { s: comb(o, W, -t), w: W } : null; };
  return stampSoup(shapes, place, { depth, lift });
}
