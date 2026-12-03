// v82: opstellen op een beetwal.
// De tandarts past de beetwal in de mond aan: de bovenkant wordt het occlusievlak (voor op de lachlijn, achter
// evenwijdig aan de lijn van Camper), de labiale kant geeft de lipsteun, de wal zijdelings de plek van de zijdelingse
// tanden. Het lab scant de wal op het model (zelfde assenstelsel als de kaakscan) of haalt de kaak uit de binnenkant
// van de wal (stap Scan & mesh: 'Weefselzijde uit product halen').
//  - analyseRim: per boogpositie de bovenkant, de labiale/buccale en de linguale kant van de wal, het occlusievlak, en
//    of het voorbeeld wel een wal is (of een oude prothese met tanden, of een lepel/beetplaat zonder wal);
//  - rimPlan: boog (tandcentra) en hoogte voor placeTeeth: front met het labiale vlak op de labiale walrand, zijdelings
//    het tandcentrum op het midden van de wal, de knobbels/snijranden op de bovenkant;
//  - rimToothFit: per frontelement het labiale vlak precies op de walrand en de snijrand op de bovenkant (meten en
//    verschuiven), en voor de rapportage per element hoe ver het van de wal staat.
import { polylineArch, toothType, toothDimensions } from './teeth.js';
import { crownSamples } from './copysetup.js';

const pct = (sorted, f) => sorted.length ? sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(f * (sorted.length - 1))))] : NaN;
const smoothstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const median = a => { const s = Float64Array.from(a).sort(); return s.length ? (s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : NaN; };

/**
 * Polylijn in het boogvlak (frame-coördinaten [x, y] of [x, y, h]) met booglengte, buitenwaartse (buccale/labiale)
 * normalen en projectie van een punt: { s (booglengte vanaf het rechteruiteinde), b (+ = buccaal), d (afstand) }.
 * sMid = booglengte bij x = 0 (middellijn van het frame).
 */
export function curveOf(points) {
  const P = points.map(p => p.slice());
  if (P[0][0] > P.at(-1)[0]) P.reverse();
  const n = P.length, cum = new Float64Array(n), hasH = P[0].length > 2;
  for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
  const ys = P.map(p => p[1]), cy = Math.min(...ys) + 0.35 * (Math.max(...ys) - Math.min(...ys));
  const Nn = P.map((p, i) => {
    const a = P[Math.max(0, i - 2)], b = P[Math.min(n - 1, i + 2)], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1;
    let nx = ty / l, ny = -tx / l; if (nx * p[0] + ny * (p[1] - cy) < 0) { nx = -nx; ny = -ny; }
    return [nx, ny];
  });
  let sMid = cum[n - 1] / 2;
  for (let i = 1; i < n; i++) if ((P[i - 1][0] <= 0) !== (P[i][0] <= 0)) { const f = P[i - 1][0] / ((P[i - 1][0] - P[i][0]) || 1); sMid = cum[i - 1] + f * (cum[i] - cum[i - 1]); break; }
  const seg = s => {
    s = Math.max(0, Math.min(cum[n - 1], s));
    let lo = 1, hi = n - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < s) lo = m + 1; else hi = m; }
    return [lo, (s - cum[lo - 1]) / ((cum[lo] - cum[lo - 1]) || 1)];
  };
  const lerp = (A, i, f, k) => A[i - 1][k] + f * (A[i][k] - A[i - 1][k]);
  const at = s => {
    const [i, f] = seg(s);
    let nx = lerp(Nn, i, f, 0), ny = lerp(Nn, i, f, 1); const l = Math.hypot(nx, ny) || 1;
    return { p: [lerp(P, i, f, 0), lerp(P, i, f, 1)], n: [nx / l, ny / l], h: hasH ? lerp(P, i, f, 2) : 0 };
  };
  const K = Math.max(1, Math.floor(n / 80));
  const project = (x, y) => {
    let bi = 0, bd = Infinity;
    for (let i = 0; i < n; i += K) { const d = (P[i][0] - x) ** 2 + (P[i][1] - y) ** 2; if (d < bd) { bd = d; bi = i; } }
    let best = Infinity, bs = 1, bt = 0;
    for (let i = Math.max(1, bi - 2 * K); i <= Math.min(n - 1, bi + 2 * K); i++) {
      const A = P[i - 1], B = P[i], dx = B[0] - A[0], dy = B[1] - A[1], L = dx * dx + dy * dy || 1e-12;
      const t = Math.max(0, Math.min(1, ((x - A[0]) * dx + (y - A[1]) * dy) / L)), d = (x - A[0] - t * dx) ** 2 + (y - A[1] - t * dy) ** 2;
      if (d < best) { best = d; bs = i; bt = t; }
    }
    let nx = lerp(Nn, bs, bt, 0), ny = lerp(Nn, bs, bt, 1); const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
    const px = lerp(P, bs, bt, 0), py = lerp(P, bs, bt, 1);
    return { s: cum[bs - 1] + bt * (cum[bs] - cum[bs - 1]), b: (x - px) * nx + (y - py) * ny, d: Math.sqrt(best), end: (bs === 1 && bt === 0) || (bs === n - 1 && bt === 1) };
  };
  return { P, cum, length: cum[n - 1], sMid, at, project };
}

// polylijn aan beide uiteinden ext mm doortrekken langs de eindrichting (de hoogte, als die er is, blijft gelijk)
function extendPolyline(P, ext, step = 1) {
  if (!(ext > 0)) return P.map(p => p.slice());
  const ray = (a, b) => { const d = [a[0] - b[0], a[1] - b[1]], l = Math.hypot(d[0], d[1]) || 1, out = []; for (let e = step; e <= ext + 1e-9; e += step) out.push([a[0] + d[0] / l * e, a[1] + d[1] / l * e, ...a.slice(2)]); return out; };
  const head = ray(P[0], P[Math.min(3, P.length - 1)]).reverse(), tail = ray(P.at(-1), P[Math.max(0, P.length - 4)]);
  return [...head, ...P.map(p => p.slice()), ...tail];
}

/**
 * Oppervlaktepunten in frame-coördinaten, ongeveer één per cell mm² (ook op grote vlakke facetten), met |normaal · N|.
 * Alleen facetten met een hoekpunt boven nMin (langs N): de kaak en het model vallen meteen af.
 */
export function surfacePoints(soup, frame, { cell = 0.12, nMin = -Infinity } = {}) {
  const { O, X, Y, N } = frame, nf = soup.length / 9;
  let cap = 1 << 16, x = new Float64Array(cap), y = new Float64Array(cap), h = new Float64Array(cap), nz = new Float32Array(cap), count = 0, acc = 0;
  const grow = () => { cap *= 2; const g = (A, T) => { const B = new T(cap); B.set(A); return B; }; x = g(x, Float64Array); y = g(y, Float64Array); h = g(h, Float64Array); nz = g(nz, Float32Array); };
  const R1 = 0.7548776662466927, R2 = 0.5698402909980532; // R2-reeks: gelijkmatig verdeeld binnen een driehoek
  const v = new Float64Array(9);
  for (let f = 0; f < nf; f++) {
    const o = f * 9;
    for (let k = 0; k < 3; k++) {
      const dx = soup[o + 3 * k] - O[0], dy = soup[o + 3 * k + 1] - O[1], dz = soup[o + 3 * k + 2] - O[2];
      v[3 * k] = dx * X[0] + dy * X[1] + dz * X[2]; v[3 * k + 1] = dx * Y[0] + dy * Y[1] + dz * Y[2]; v[3 * k + 2] = dx * N[0] + dy * N[1] + dz * N[2];
    }
    if (v[2] < nMin && v[5] < nMin && v[8] < nMin) continue;
    const ux = v[3] - v[0], uy = v[4] - v[1], uz = v[5] - v[2], wx = v[6] - v[0], wy = v[7] - v[1], wz = v[8] - v[2];
    const cx = uy * wz - uz * wy, cy = uz * wx - ux * wz, cz = ux * wy - uy * wx, a2 = Math.hypot(cx, cy, cz);
    if (!(a2 > 1e-12)) continue;
    acc += a2 / 2 / cell; const k = Math.floor(acc); acc -= k;
    const fz = Math.abs(cz) / a2;
    for (let j = 1; j <= k; j++) {
      let a = (0.5 + j * R1) % 1, b = (0.5 + j * R2) % 1; if (a + b > 1) { a = 1 - a; b = 1 - b; }
      if (count === cap) grow();
      x[count] = v[0] + a * ux + b * wx; y[count] = v[1] + a * uy + b * wy; h[count] = v[2] + a * uz + b * wz; nz[count] = fz; count++;
    }
  }
  return { x, y, n: h, nz, count };
}

// robuust vlak n = a + bx·x + by·y (gewogen kleinste kwadraten met Tukey-gewichten)
function fitPlane(X, Y, Z, iters = 5) {
  const m = X.length, w = new Float64Array(m).fill(1);
  let sol = [median(Z), 0, 0], scale = 1;
  for (let it = 0; it < iters; it++) {
    const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], r = [0, 0, 0];
    for (let k = 0; k < m; k++) {
      if (!w[k]) continue;
      const v = [1, X[k], Y[k]];
      for (let a = 0; a < 3; a++) { r[a] += w[k] * v[a] * Z[k]; for (let b = 0; b < 3; b++) A[a][b] += w[k] * v[a] * v[b]; }
    }
    const s = solve3(A, r); if (!s) break; sol = s;
    const res = new Float64Array(m); for (let k = 0; k < m; k++) res[k] = Z[k] - (sol[0] + sol[1] * X[k] + sol[2] * Y[k]);
    scale = Math.max(0.05, 1.4826 * median(res.map(Math.abs)));
    const c = 4.685 * scale; for (let k = 0; k < m; k++) { const u = res[k] / c; w[k] = Math.abs(u) < 1 ? (1 - u * u) ** 2 : 0; }
  }
  let ss = 0, nn = 0; for (let k = 0; k < m; k++) if (w[k] > 0) { const e = Z[k] - (sol[0] + sol[1] * X[k] + sol[2] * Y[k]); ss += e * e; nn++; }
  return { a: sol[0], bx: sol[1], by: sol[2], rms: Math.sqrt(ss / Math.max(1, nn)), inliers: nn / Math.max(1, m) };
}
function solve3(A, b) {
  const M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < 3; c++) {
    let p = c; for (let r = c + 1; r < 3; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-12) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = c + 1; r < 3; r++) { const f = M[r][c] / M[c][c]; for (let k = c; k < 4; k++) M[r][k] -= f * M[c][k]; }
  }
  const x = [0, 0, 0];
  for (let r = 2; r >= 0; r--) { let s = M[r][3]; for (let k = r + 1; k < 3; k++) s -= M[r][k] * x[k]; x[r] = s / M[r][r]; }
  return x;
}
// voortschrijdend gemiddelde over ±h stations (alleen bestaande waarden)
function smoothArr(v, h) {
  return v.map((_, i) => { let s = 0, c = 0; for (let j = i - h; j <= i + h; j++) if (Number.isFinite(v[j])) { s += v[j]; c++; } return c ? s / c : NaN; });
}

/**
 * Lees de beetwal uit een scan (wereldcoördinaten, zelfde stand als de kaakscan).
 * frame: boogframe (O, X, Y, N; N occlusaal). crest: crestArch(an) (t → [x, y], met heightAt).
 * Geeft { kind: 'rim' | 'teeth' | 'none', reason, stations[], run: [i0, i1], plane, front, back, roll, pitch, rms,
 * stats, midline, ref, ds } — stations[i] = { s, p, n, top, lab, lin, center, width, crestH } (b-waarden in mm
 * buccaal van de kam, hoogtes langs N vanaf het boogvlak).
 */
export function analyseRim(soup, frame, crest, { ds = 1, rise = 4, reach = 16, cell = 0.12, extend = 15 } = {}) {
  const C = [];
  for (let i = 0; i <= 240; i++) { const t = -1 + 2 * i / 240, p = crest(t); C.push([p[0], p[1], crest.heightAt ? crest.heightAt(t) : 0]); }
  const ref = curveOf(extendPolyline(C, extend)), hMin = Math.min(...C.map(p => p[2]));
  const pts = surfacePoints(soup, frame, { cell, nMin: hMin + rise });
  const nSt = Math.floor(ref.length / ds) + 1, bins = Array.from({ length: nSt }, () => []);
  const PB = new Float64Array(pts.count);
  for (let k = 0; k < pts.count; k++) {
    const pr = ref.project(pts.x[k], pts.y[k]);
    if ((pr.end && pr.d > Math.abs(pr.b) + 0.5) || Math.abs(pr.b) > reach) continue; // voorbij het (verlengde) einde of te ver opzij
    if (pts.n[k] < ref.at(pr.s).h + rise) continue; // plaat, kaak, model: niet de wal
    PB[k] = pr.b; bins[Math.min(nSt - 1, Math.round(pr.s / ds))].push(k);
  }
  const st = new Array(nSt).fill(null);
  for (let i = 0; i < nSt; i++) {
    const B = bins[i]; if (B.length < 12) continue;
    const top = pct(B.map(k => pts.n[k]).sort((a, b) => a - b), 0.97);
    const band = B.filter(k => pts.n[k] >= top - 4.5 && pts.n[k] <= top - 1.2);
    if (band.length < 8) continue;
    const bs = band.map(k => PB[k]).sort((a, b) => a - b), lab = pct(bs, 0.97), lin = pct(bs, 0.03), a = ref.at(i * ds);
    // bovenvlak: punten vlak onder de top, niet op de afgeronde randen
    const tz = B.filter(k => pts.n[k] >= top - 0.6 && PB[k] >= lin + 1.2 && PB[k] <= lab - 1.2);
    st[i] = { i, s: i * ds, p: a.p, n: a.n, crestH: a.h, top, lab, lin, center: (lab + lin) / 2, width: lab - lin, count: B.length, tz, flat: tz.length ? tz.filter(k => pts.nz[k] > 0.95).length / tz.length : 0 };
  }
  const ok = i => { const x = st[i]; return !!x && x.width >= 2.5 && x.width <= 16 && x.top - x.crestH >= 5; };
  // aaneengesloten stuk wal (gaatjes tot 3 mm toegestaan), bij voorkeur over de middellijn
  const runs = []; let cur = null, gap = 0;
  for (let i = 0; i < nSt; i++) {
    if (ok(i)) { if (!cur) cur = [i, i]; else cur[1] = i; gap = 0; }
    else if (cur && ++gap > 3) { runs.push(cur); cur = null; gap = 0; }
  }
  if (cur) runs.push(cur);
  const iMid = Math.round(ref.sMid / ds);
  const run = runs.find(r => r[0] <= iMid + 5 && r[1] >= iMid - 5) ?? runs.sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]))[0] ?? null;
  const base = { ref, ds, extend, sMid: ref.sMid, stations: st };
  if (!run) return { ...base, kind: 'none', reason: 'geen wal boven de kam gevonden' };
  const [i0, i1] = run, spanR = (iMid - i0) * ds, spanL = (i1 - iMid) * ds;
  // gaatjes in het stuk opvullen (lineair tussen de buren)
  for (let i = i0; i <= i1; i++) if (!ok(i)) {
    let a = i - 1; while (a > i0 && !ok(a)) a--; let b = i + 1; while (b < i1 && !ok(b)) b++;
    const A = st[a], Bq = st[b], f = (i - a) / (b - a), lp = k => A[k] + f * (Bq[k] - A[k]), r = ref.at(i * ds);
    st[i] = { i, s: i * ds, p: r.p, n: r.n, crestH: r.h, top: lp('top'), lab: lp('lab'), lin: lp('lin'), center: lp('center'), width: lp('width'), count: 0, tz: [], flat: NaN, filled: true };
  }
  // kenmerken: een wal heeft een vlak, glad verlopend bovenvlak; tanden hebben knobbels en tandzwikken (de top
  // springt tussen de elementen 1–3 mm omlaag)
  // robuust (mediaan, zonder de afgeronde uiteinden van de wal): één station op een afgerond waluiteinde (3 mm lager)
  // telde anders als 'knobbelig'
  const tops = []; for (let i = i0; i <= i1; i++) tops.push(st[i].top);
  const sm = smoothArr(tops, Math.max(1, Math.round(3 / ds))), trim = Math.round(3 / ds), dev = [];
  for (let k = trim; k < tops.length - trim; k++) dev.push(Math.abs(tops[k] - sm[k]));
  const rough = dev.length ? 1.4826 * median(dev) : Infinity;
  let fz = 0, fc = 0; for (let i = i0; i <= i1; i++) if (st[i].tz.length) { fz += st[i].flat * st[i].tz.length; fc += st[i].tz.length; }
  const flat = fc ? fz / fc : 0;
  // occlusievlak: robuust vlak door de bovenvlakpunten (hooguit ~20.000)
  const all = []; for (let i = i0; i <= i1; i++) for (const k of st[i].tz) all.push(k);
  const stepK = Math.max(1, Math.ceil(all.length / 20000)), PX = [], PY = [], PZ = [];
  for (let j = 0; j < all.length; j += stepK) { const k = all[j]; PX.push(pts.x[k]); PY.push(pts.y[k]); PZ.push(pts.n[k]); }
  const plane = PX.length >= 30 ? fitPlane(PX, PY, PZ) : null;
  // hoogte boven het vlak per station (wat het vlak niet volgt: bv. een front die de tandarts lager wilde), glad;
  // spreiding binnen het bovenvlak per station (wal: vlak; knobbels en snijranden: tot 0,6 mm)
  const resid = new Float64Array(nSt).fill(NaN), spreads = [];
  if (plane) {
    for (let i = i0; i <= i1; i++) {
      const tz = st[i].tz; if (tz.length < 5) continue;
      const r = tz.map(k => pts.n[k] - (plane.a + plane.bx * pts.x[k] + plane.by * pts.y[k])), m = median(r);
      resid[i] = m; spreads.push(median(r.map(v => Math.abs(v - m))));
    }
    const r2 = smoothArr(Array.from(resid), Math.max(1, Math.round(2.5 / ds)));
    for (let i = 0; i < nSt; i++) resid[i] = i >= i0 && i <= i1 && Number.isFinite(r2[i]) ? Math.max(-1.5, Math.min(1.5, r2[i])) : NaN;
  }
  const spread = spreads.length ? median(spreads) : NaN;
  const stats = { rough, flat, spread, spanR, spanL, points: pts.count, stations: i1 - i0 + 1, planeRms: plane?.rms ?? null };
  // wal: vlakke, glad verlopende bovenkant (facetnormalen langs N, of weinig spreiding bij een ruisende scan) over
  // minstens 25 mm aan elke kant; tanden (oude prothese): ver genoeg doorlopend (premolaren en molaren, ≥ 32 mm);
  // al het andere (kap over een steg, handvat van een lepel, beetplaat zonder wal) telt niet
  let kind = 'rim', reason = '';
  const flatTop = flat >= 0.6 || spread <= 0.08, long = Math.min(spanR, spanL);
  if (!plane) { kind = 'none'; reason = 'geen bovenvlak gevonden'; }
  else if (rough <= 0.2 && flatTop && long >= 25) kind = 'rim';
  else if (long >= 32 && !(rough <= 0.2 && flatTop)) { kind = 'teeth'; reason = `geen vlakke bovenkant (ruwheid ${rough.toFixed(2)} mm, vlak ${(flat * 100).toFixed(0)} %)`; }
  else { kind = 'none'; reason = long < 25 ? `te kort (${spanR.toFixed(0)} mm rechts, ${spanL.toFixed(0)} mm links van de middellijn)` : `geen wal en geen tanden (ruwheid ${rough.toFixed(2)} mm, vlak ${(flat * 100).toFixed(0)} %)`; }
  // gladde walmaten (labiaal, lingual, midden, top) voor de boog
  for (const key of ['lab', 'lin', 'center', 'top']) {
    const v = []; for (let i = i0; i <= i1; i++) v.push(st[i][key]);
    const s2 = smoothArr(v, Math.max(1, Math.round(2 / ds)));
    for (let i = i0; i <= i1; i++) st[i][key + 'S'] = s2[i - i0];
  }
  const planeAt = (x, y) => plane.a + plane.bx * x + plane.by * y;
  const out = { ...base, kind, reason, run, plane, resid, stats };
  if (plane) {
    const m = st[Math.max(i0, Math.min(i1, iMid))], back = [st[i0], st[i1]];
    const lp = (x, off) => [x.p[0] + x.n[0] * off, x.p[1] + x.n[1] * off];
    out.front = planeAt(...lp(m, m.centerS)) + (resid[m.i] || 0);
    out.back = back.reduce((s, x) => s + planeAt(...lp(x, x.centerS)) + (resid[x.i] || 0), 0) / 2;
    out.backR = planeAt(...lp(back[0], back[0].centerS)); out.backL = planeAt(...lp(back[1], back[1].centerS));
    // kanteling t.o.v. het boogvlak: zijdelings (rollen; + = links hoger langs N) en voor-achter
    out.roll = Math.atan(plane.bx) * 180 / Math.PI; out.pitch = Math.atan(plane.by) * 180 / Math.PI;
    out.midline = rimMidline(out);
  }
  return out;
}

/** Symmetrie van de labiale walrand rond de middellijn: verschuiving (mm langs de boog, + = naar patiënt-links). */
export function rimMidline(rim) {
  const { stations: st, run: [i0, i1], ds, sMid } = rim;
  const labAt = s => { const f = s / ds, i = Math.floor(f), g = f - i; if (i < i0 || i + 1 > i1) return NaN; return st[i].labS + g * (st[i + 1].labS - st[i].labS); };
  let best = null;
  for (let m = -6; m <= 6.001; m += 0.25) {
    let e = 0, c = 0;
    for (let d = 4; d <= 18; d += 0.5) { const a = labAt(sMid + m + d), b = labAt(sMid + m - d); if (Number.isFinite(a) && Number.isFinite(b)) { e += (a - b) ** 2; c++; } }
    if (c >= 15 && (!best || e / c < best.e)) best = { m, e: e / c };
  }
  return best ? { shift: best.m, rms: Math.sqrt(best.e) } : null;
}

/**
 * Boog en hoogte voor placeTeeth uit de wal.
 *  - front (tot de hoektand): het tandcentrum labialDepth mm binnen de labiale walrand (het labiale vlak op de wal;
 *    rimToothFit zet het daarna precies);
 *  - zijdelings (vanaf de eerste premolaar): het tandcentrum op het midden van de wal; daartussen vloeiend;
 *  - hoogte: het occlusievlak van de wal (vlak + wat de wal plaatselijk hoger/lager is), op de plek van het element.
 * widthOf(fdi) → mesiodistale breedte bij maat 1 (voor waar de hoektand en de premolaar langs de boog komen).
 * Geeft { arch (t → [x, y], zoals setupArch), rule ({ front, back, at(s, sMax, pos), notes, rim: true }) }.
 */
export function rimPlan(rim, { jaw = 'upper', widthOf = null, scale = 1, labialDepth = null, extend = 15 } = {}) {
  const { stations: st, run: [i0, i1], ds, ref } = rim;
  const q = jaw === 'upper' ? 1 : 4, w = k => ((widthOf ? widthOf(q * 10 + k) : null) ?? toothDimensions(q * 10 + k, 1).md) * scale;
  const sCan = w(1) + w(2) + w(3) * 0.5, sPre = w(1) + w(2) + w(3) + w(4) * 0.5;
  const dLab = labialDepth ?? (jaw === 'upper' ? 3.2 : 2.6) * scale;
  // de boog loopt minstens zo ver als de kam (zonder de verlenging uit analyseRim): voorbij het einde van de wal met
  // de walmaat van het uiteinde, zodat ook een element achter een korte wal en de gingivaband een boog hebben
  const ext = rim.extend ?? 15, iA = Math.min(i0, Math.ceil(ext / ds)), iB = Math.max(i1, Math.floor((ref.length - ext) / ds));
  const build = arcOf => {
    const pts = [];
    for (let i = iA; i <= iB; i++) {
      const e = st[Math.max(i0, Math.min(i1, i))], a = i < i0 || i > i1 ? ref.at(i * ds) : e;
      const wgt = 1 - smoothstep(sCan, sPre, arcOf(i)), off = wgt * (e.labS - dLab) + (1 - wgt) * e.centerS;
      pts.push([a.p[0] + a.n[0] * off, a.p[1] + a.n[1] * off]);
    }
    return pts;
  };
  // eerst booglengte langs de kam, dan langs de tandboog zelf (die is in het front langer: labiaal van de kam)
  let pts = build(i => Math.abs(i * ds - rim.sMid));
  for (let pass = 0; pass < 2; pass++) {
    const c = curveOf(pts), cum = c.cum, flip = pts[0][0] > pts.at(-1)[0];
    pts = build(i => { const j = flip ? iB - i : i - iA; return Math.abs(cum[j] - c.sMid); });
  }
  const arch = polylineArch(pts, { extend });
  const planeAt = (x, y) => rim.plane.a + rim.plane.bx * x + rim.plane.by * y;
  // plaatselijke afwijking van het vlak, buiten de wal in 6 mm naar 0
  const residAt = s => {
    const f = s / ds, i = Math.floor(f), g = f - i;
    if (i >= i0 && i + 1 <= i1) { const a = rim.resid[i], b = rim.resid[i + 1]; return Number.isFinite(a) && Number.isFinite(b) ? a + g * (b - a) : (Number.isFinite(a) ? a : Number.isFinite(b) ? b : 0); }
    const edge = i < i0 ? i0 : i1, d = Math.abs(f - edge) * ds, r = rim.resid[edge];
    return Number.isFinite(r) ? r * Math.max(0, 1 - d / 6) : 0;
  };
  const heightAt = (x, y) => planeAt(x, y) + residAt(ref.project(x, y).s);
  const rule = {
    rim: true, edge: false, notes: [], front: rim.front, back: rim.back,
    at: (s, sMax, pos) => pos ? heightAt(pos[0], pos[1]) : rim.front + (rim.back - rim.front) * Math.max(0, Math.min(1, s / (sMax || 1))),
  };
  return { arch, rule, heightAt, sCan, sPre, dLab };
}

// labiale walrand en bovenkant op booglengte s (glad); NaN buiten de wal
function rimAt(rim, s, key) {
  const { stations: st, run: [i0, i1], ds } = rim, f = s / ds, i = Math.floor(f), g = f - i;
  if (i < i0 || i + 1 > i1) return NaN;
  return st[i][key] + g * (st[i + 1][key] - st[i][key]);
}

/**
 * Per element meten hoe het t.o.v. de wal staat, en voor de front (types) de verschuiving die het labiale vlak op de
 * labiale walrand en de snijrand op de bovenkant zet.
 * items: [{ fdi, soup (lokaal), M (THREE.Matrix4 of 16 getallen, kolomvolgorde) }]; plan: rimPlan(...).
 * Geeft per element { fdi, labial (mm buiten de walrand, front), level (snijrand/knobbel t.o.v. de bovenkant),
 * center (zijdelings: tandcentrum t.o.v. het midden van de wal), move: [dx, dy, dz] (wereld, front) }.
 */
export function rimToothFit(rim, plan, items, frame, { types = [1, 2, 3], band = [0.8, 4.5] } = {}) {
  const { O, X, Y, N } = frame, ref = rim.ref, out = [];
  for (const it of items) {
    const e = it.M.elements ?? it.M, type = toothType(it.fdi), s = crownSamples(it.soup, { crownFrom: 1.5, maxPoints: 700 });
    const F = []; let top = -Infinity, topK = 0;
    for (let i = 0; i < s.p.length; i += 3) {
      const x = s.p[i], y = s.p[i + 1], z = s.p[i + 2];
      const wx = e[0] * x + e[4] * y + e[8] * z + e[12] - O[0], wy = e[1] * x + e[5] * y + e[9] * z + e[13] - O[1], wz = e[2] * x + e[6] * y + e[10] * z + e[14] - O[2];
      const f = [wx * X[0] + wy * X[1] + wz * X[2], wx * Y[0] + wy * Y[1] + wz * Y[2], wx * N[0] + wy * N[1] + wz * N[2]];
      if (f[2] > top) { top = f[2]; topK = F.length; }
      F.push(f);
    }
    const cx = e[12] - O[0], cy = e[13] - O[1], cz = e[14] - O[2];
    const c2 = [cx * X[0] + cy * X[1] + cz * X[2], cx * Y[0] + cy * Y[1] + cz * Y[2]], pc = ref.project(c2[0], c2[1]), nrm = ref.at(pc.s).n;
    const tp = F[topK], level = top - plan.heightAt(tp[0], tp[1]);
    const r = { fdi: it.fdi, level, labial: null, center: null, move: null, inRim: Number.isFinite(rimAt(rim, pc.s, 'labS')) };
    if (types.includes(type)) {
      let prot = -Infinity;
      for (const f of F) {
        if (f[2] < top - band[1] || f[2] > top - band[0]) continue;
        const pr = ref.project(f[0], f[1]), lab = rimAt(rim, pr.s, 'labS');
        if (Number.isFinite(lab)) prot = Math.max(prot, pr.b - lab);
      }
      if (Number.isFinite(prot)) {
        r.labial = prot;
        const mx = -prot * nrm[0], my = -prot * nrm[1], mz = -level;
        r.move = [0, 1, 2].map(k => X[k] * mx + Y[k] * my + N[k] * mz);
      }
    } else {
      const cen = rimAt(rim, pc.s, 'centerS');
      if (Number.isFinite(cen)) r.center = pc.b - cen;
    }
    out.push(r);
  }
  return out;
}

/** Korte samenvatting voor de meldingen: { front (gem. |labiaal|), incisal (11/21 of 31/41), side (gem. |midden|), n }. */
export function rimSummary(fit) {
  const mean = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : null;
  const front = fit.filter(r => r.labial != null), side = fit.filter(r => r.center != null);
  const inc = fit.filter(r => toothType(r.fdi) === 1);
  return {
    front: mean(front.map(r => Math.abs(r.labial))), frontMax: front.reduce((a, r) => Math.abs(r.labial) > Math.abs(a?.labial ?? 0) ? r : a, null),
    incisal: mean(inc.map(r => Math.abs(r.level))), side: mean(side.map(r => Math.abs(r.center))), n: fit.length,
  };
}
