// v94: de maat van de tanden volgt uit het voorbeeld, de kaak en de beethoogte. De hoektanden zijn de referentie.
//  - rimLines: de lijnen die op de waswal staan (middellijn, hoektandlijnen, lachlijn): groeven in de labiale kant;
//  - readTeeth: de tanden van een oude prothese: waar elke tand langs de boog begint en eindigt, dus waar de hoektanden staan
//    en hoe breed elke tand is;
//  - crownRoom: hoe lang een kroon kan zijn tussen het occlusievlak en de kam (de beethoogte).
// Boeken (o.a. Brit Dent J 2000;188:660, "Selecting and setting artificial teeth"): de breedte van de zes voortanden volgt
// uit de afstand tussen de hoektandlijnen op de wal, gemeten langs de boog; de zijtanden vullen de kam van de hoektand tot
// het tuber of de retromolaire pad; de lengte volgt uit de ruimte tussen de kaken, zo lang als past.
// Alles in het boogframe van setup.js; s = booglengte langs `ref` (curveOf in biterim.js) vanaf de middellijn, − = patiënt-rechts.
import { TriBVH } from './bvh.js';

const median = a => { const s = Float64Array.from(a).sort(); return s.length ? (s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : NaN; };

/** Alleen de driehoeken die boven nMin (langs N) uitkomen: de plaat, de kaak en het model doen niet mee. */
function above(soup, F, nMin) {
  const { O, N } = F, n = i => (soup[i] - O[0]) * N[0] + (soup[i + 1] - O[1]) * N[1] + (soup[i + 2] - O[2]) * N[2], keep = [];
  for (let i = 0; i < soup.length; i += 9) if (n(i) > nMin || n(i + 3) > nMin || n(i + 6) > nMin) keep.push(i);
  const out = new Float32Array(keep.length * 9); keep.forEach((i, k) => out.set(soup.subarray(i, i + 9), k * 9)); return out;
}
/**
 * Doorsneden met stralen: de buitenkant (labiaal/buccaal) en de bovenkant langs de boog. Geeft { s(i), n, top[i], lab(i, j) }
 * met lab = afstand van de buitenkant tot `ref` (mm, + = naar buiten) op dhs[j] mm onder de bovenkant.
 */
function outside(soup, F, rim, { step = 0.2, dhs = [1, 1.5, 2, 2.5, 3, 3.5], reach = 12, half = 3, pad = 3 } = {}) {
  const { ref, ds, run: [i0, i1], stations: st, plane } = rim, hMin = Math.min(...st.filter(Boolean).map(x => x.crestH)), B = new TriBVH(above(soup, F, hMin + 1)), { O, X, Y, N } = F;
  const a = i0 * ds - pad, n = Math.round((i1 * ds + pad - a) / step) + 1, top = new Float64Array(n).fill(NaN), lab = new Float64Array(n * dhs.length).fill(NaN), level = new Float64Array(n).fill(NaN);
  const at = (p, h) => [0, 1, 2].map(k => O[k] + X[k] * p[0] + Y[k] * p[1] + N[k] * h);
  for (let i = 0; i < n; i++) {
    const s = a + i * step, q = ref.at(s), hp = plane.a + plane.bx * q.p[0] + plane.by * q.p[1]; level[i] = hp; let t = -Infinity;
    for (let b = -half; b <= half; b++) { const o = at([q.p[0] + q.n[0] * b, q.p[1] + q.n[1] * b], hp + 8), d = B.ray(o[0], o[1], o[2], -N[0], -N[1], -N[2], 0, 30); if (d < Infinity && hp + 8 - d > t) t = hp + 8 - d; }
    if (t > -Infinity) top[i] = t;
  }
  // de buitenkant op vaste dieptes onder het (gladde) occlusievlak: niet onder de top van elke plek, want die zakt tussen de tanden
  const dir = q => [0, 1, 2].map(k => -(X[k] * q.n[0] + Y[k] * q.n[1]));
  for (let i = 0; i < n; i++) { const q = ref.at(a + i * step), d = dir(q); for (let j = 0; j < dhs.length; j++) { const o = at([q.p[0] + q.n[0] * reach, q.p[1] + q.n[1] * reach], level[i] - dhs[j]), t = B.ray(o[0], o[1], o[2], d[0], d[1], d[2], 0, 2 * reach); if (t < Infinity) lab[i * dhs.length + j] = reach - t; } }
  return { n, step, a, sMid: ref.sMid, s: i => a + i * step - ref.sMid, top, level, lab: (i, j) => lab[i * dhs.length + j], dhs, ref, bvh: B };
}
/** Diepte van een dal op plek i: de laagste van de twee hoogste buren (near…far stappen opzij) min de waarde hier. */
function valley(v, i, near, far) {
  let l = -Infinity, r = -Infinity; for (let k = near; k <= far; k++) { const a = v(i - k), b = v(i + k); if (a > l) l = a; if (b > r) r = b; }
  const d = Math.min(l, r) - v(i); return d > 0 && d < Infinity ? d : 0;
}

/**
 * De tanden van een oude prothese langs de boog. rim = analyseRim(...) (kind 'teeth'); widths = breedtes van 1–7 bij maat 1.
 * Tussen twee tanden zit een dal in de buitenkant en een inkeping in de snijrand; kiezen hebben ook zelf groeven. Daarom
 * worden de grenzen in één keer gezocht: de rij grenzen met de diepste dalen waarvan de breedtes bij een gebit horen (één
 * maat voor alle tanden, per tand ± 7 %), en die ophoudt waar de tandenrij ophoudt.
 * Geeft { sure, score, size (maat), sides: { R, L }: { n, bounds[], e[], top[] (hoogte van snijrand of knobbel) }, width[t] (gemiddeld links en rechts, t = 1…7),
 * canine: { R, L }: { s, xy, width }, mid, end: { R, L } } of null.
 */
export function readTeeth(soup, F, rim, widths, { step = 0.2, tol = 0.07 } = {}) {
  if (!rim?.run || !rim.plane) return null;
  const P = outside(soup, F, rim, { step, pad: 7 }), N = P.n, near = Math.round(0.6 / step), far = Math.round(3.2 / step), raw = new Float64Array(N), cut = new Float64Array(N);
  for (let i = 0; i < N; i++) { const v = P.dhs.map((_, j) => valley(k => k >= 0 && k < N ? P.lab(k, j) : NaN, i, near, far)); raw[i] = v.reduce((a, b) => a + Math.min(b, 1.5), 0) / v.length; cut[i] = Math.min(2, valley(k => k >= 0 && k < N ? P.top[k] : NaN, i, near, far)); }
  // hoe diep zijn de dalen in deze prothese? (versleten of glad gescand: ondieper)
  const peaks = v => { const p = []; for (let i = 1; i < N - 1; i++) if (v[i] > 0.05 && v[i] >= v[i - 1] && v[i] > v[i + 1]) p.push(v[i]); return p.sort((a, b) => b - a); }, ref1 = Math.max(0.15, Math.min(0.8, median(peaks(raw).slice(0, 14)) || 0)), ref2 = Math.max(0.3, Math.min(1.2, median(peaks(cut).slice(0, 14)) || 0));
  const e = new Float64Array(N); for (let i = 0; i < N; i++) e[i] = 0.6 * Math.min(1, raw[i] / ref1) + 0.4 * Math.min(1, cut[i] / ref2);
  // einde van de tandenrij: eerst grof (de bovenkant zakt meer dan 2,5 mm: voor onder het occlusievlak, vanaf de premolaren onder de
  // tanden er vlak voor, en komt niet meer terug), dan precies: waar de bovenkant op 30 % tussen het tandvlees erachter en de laatste
  // tand komt. Achter een lage laatste molaar telde het tandvlees anders 1–2 mm mee, en dan werden de zijtanden te breed.
  const mid = Math.round((P.sMid - P.a) / step), highest = (i, d, a, b) => { let m = -Infinity; for (let k = Math.round(a / step); k <= Math.round(b / step); k++) { const t = P.top[i + d * k]; if (t > m) m = t; } return m; }, endOf = dir => {
    let last = mid, gap = 0; for (let i = mid; i >= 0 && i < N && gap * step <= (Math.abs(i - mid) * step < 22 ? 2 : 3.4); i += dir) if (P.top[i] > (Math.abs(i - mid) * step < 22 ? P.level[i] : Math.max(P.level[i] - 1.5, highest(i, -dir, 0.4, 7))) - 2.5) { last = i; gap = 0; } else gap++;
    const crown = highest(last, -dir, 0, 7), v = []; for (let k = Math.round(2 / step); k <= Math.round(6 / step); k++) { const t = P.top[last + dir * k]; if (t === t && t != null) v.push(t); } v.sort((x, y) => x - y);
    const gum = Math.max(crown - 6, v.length >= 5 ? v[v.length >> 1] : -Infinity), lim = gum + 0.3 * (crown - gum); for (let k = Math.round(4 / step); k >= -Math.round(4 / step); k--) if (P.top[last + dir * k] > lim) return Math.abs(last + dir * k - mid); return Math.abs(last - mid);
  }, end = { R: endOf(-1), L: endOf(1) };
  if (Math.min(end.R, end.L) * step < 25) return null;
  const E = (dir, m, j) => e[mid + m + dir * j] ?? 0, M = Math.round(3 / step); let best = null;
  for (let size = 0.8; size <= 1.2501; size += 0.025) {
    const W = widths.map(w => w * size / step), cost = (k, j) => ((j / W[k] - 1) / tol) ** 2 * 0.12, prior = ((size - 1) / 0.2) ** 2 * 0.25;
    for (let m = -M; m <= M; m++) {
      if (E(1, m, 0) < 0.15) continue; let total = E(1, m, 0) - (m * step / 2) ** 2 * 0.3 - prior; const sides = {};
      for (const [key, dir] of [['R', -1], ['L', 1]]) {
        const stop = end[key] - dir * m; let layer = new Map([[0, { v: 0, path: [0] }]]), pick = null; // stop: waar de rij ophoudt, vanaf de middellijn m
        for (let k = 0; k < 7; k++) {
          const next = new Map(), lo = Math.round(W[k] * 0.8), hi = Math.round(W[k] * 1.2);
          for (const [j0, q] of layer) for (let d = lo; d <= hi; d++) { const j = j0 + d; if (j > stop + 8) break; const v = q.v + E(dir, m, j) - 0.3 - cost(k, d), o = next.get(j); if (!o || v > o.v) next.set(j, { v, path: [...q.path, j] }); }
          // alleen de kansrijke plekken verder uitwerken
          layer = new Map([...next].sort((a, b) => b[1].v - a[1].v).slice(0, 24)); if (k >= 4) for (const [j, q] of layer) { const miss = (j - stop) * step, v = q.v + 1.6 * (1 - Math.min(2, (miss / 1.2) ** 2)) + 0.3 - E(dir, m, j) * 0.5; if (!pick || v > pick.v) pick = { v, path: q.path }; }
        }
        if (!pick) { total = -Infinity; break; } total += pick.v; sides[key] = pick.path;
      }
      if (total > (best?.total ?? -Infinity)) best = { total, size, m, sides };
    }
  }
  if (!best) return null;
  // elke grens op de bodem van zijn dal (de score hierboven is afgetopt, dus een halve mm onzeker)
  const depth = i => i > 0 && i < N - 1 ? raw[i] / 0.5 + cut[i] / 1 : 0, settle = i => { let b = i; for (let d = -4; d <= 4; d++) if (depth(i + d) > depth(b) + 1e-6) b = i + d; const a = depth(b - 1), c = depth(b + 1), m2 = a - 2 * depth(b) + c, f = m2 < -1e-9 ? Math.max(-0.5, Math.min(0.5, (a - c) / (2 * m2))) : 0; return depth(b) > 0.1 ? b + f : i; };
  const m0 = settle(mid + best.m), S0 = (m0 - mid) * step; for (const [key, dir] of [['R', -1], ['L', 1]]) best.sides[key] = best.sides[key].map((j, k) => k ? Math.abs((k === best.sides[key].length - 1 ? mid + best.m + dir * j : settle(mid + best.m + dir * j)) - m0) : 0);
  const out = { size: best.size, total: best.total, mid: S0, sides: {}, width: [], canine: {}, end: { R: end.R * step, L: end.L * step }, depth: ref1, ref: P.ref, sMid: P.sMid };
  for (const [key, dir] of [['R', -1], ['L', 1]]) { const path = best.sides[key]; out.sides[key] = { n: path.length - 1, bounds: path.map(j => j * step), e: path.map(j => E(dir, best.m, Math.round(j))) }; const b = out.sides[key].bounds, s = S0 + dir * (b[2] + b[3]) / 2, q = P.ref.at(P.sMid + s); out.canine[key] = { s, xy: q.p, width: b[3] - b[2], label: [0, 1, 2].map(k => b[k + 1] - b[k]) }; }
  for (let t = 1; t <= 7; t++) { const v = ['R', 'L'].map(k => out.sides[k].bounds).filter(b => b.length > t).map(b => b[t] - b[t - 1]); out.width[t] = v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; }
  // bovenkant van elke tand (snijrand of hoogste knobbel), fijn gemeten binnen zijn eigen stuk van de boog
  const { O, X, Y, N: Nv } = F, B = P.bvh, topOf = (s0, s1) => { let t = -Infinity; for (let s = s0; s <= s1; s += 0.3) { const q = P.ref.at(P.sMid + s), hp = rim.plane.a + rim.plane.bx * q.p[0] + rim.plane.by * q.p[1]; for (let b = -4; b <= 4; b += 0.4) { const x = q.p[0] + q.n[0] * b, y = q.p[1] + q.n[1] * b, d = B.ray(O[0] + X[0] * x + Y[0] * y + Nv[0] * (hp + 8), O[1] + X[1] * x + Y[1] * y + Nv[1] * (hp + 8), O[2] + X[2] * x + Y[2] * y + Nv[2] * (hp + 8), -Nv[0], -Nv[1], -Nv[2], 0, 30); if (d < Infinity && hp + 8 - d > t) t = hp + 8 - d; } } return t; };
  for (const [key, dir] of [['R', -1], ['L', 1]]) { const b = out.sides[key].bounds; out.sides[key].top = b.slice(1).map((v, k) => { const m = (b[k] + v) / 2, w = (v - b[k]) * 0.4; return topOf(S0 + dir * m - w, S0 + dir * m + w); }); }
  // zeker genoeg? De grenzen van de voortanden (1|1, 1|2, 2|3, 3|4) moeten duidelijk te zien zijn, en links en rechts even breed
  const reach = k => (out.sides[k].bounds[2] + out.sides[k].bounds[3]) / 2; out.skew = Math.abs(reach('R') - reach('L'));
  const front = ['R', 'L'].flatMap(k => out.sides[k].e.slice(1, 4)).concat(E(1, best.m, 0)); out.score = front.reduce((a, b) => a + b, 0) / front.length; out.weakest = Math.min(...front); out.sure = out.skew <= 1.6 && out.score >= 0.45 && front.filter(v => v >= 0.25).length >= front.length - 1 && raw.some(v => v > 0.12);
  return out;
}

/**
 * Een sterk versleten prothese heeft een vlakke bovenkant, net als een wal. De tanden zijn dan nog te zien aan de labiale kant: zijn daar
 * alle grenzen van de voortanden duidelijk (minstens 0,3 mm diep), dan is het geen wal. Geeft de gelezen tanden, of null.
 */
export function wornTeeth(soup, F, rim, widths) { if (rim?.kind !== 'rim') return null; const r = readTeeth(soup, F, rim, widths); return r?.sure && r.depth >= 0.3 && r.score >= 0.5 && r.weakest >= 0.25 ? r : null; }
/**
 * Waar staat een tand op de oude prothese? r = readTeeth(...). oldPlace(r, 'R' | 'L', type) → { s, p ([x, y] in het boogframe), n (naar
 * buiten), top (snijrand of hoogste knobbel), far ([x, y] van zijn distale grens) } of null. oldHeight(r) → (x, y) → hoogte van de oude
 * tandenrij daar: lijnstukken van top naar top.
 */
export function oldPlace(r, key, type) {
  const sd = r?.sides?.[key], dir = key === 'L' ? 1 : -1; if (!sd || type > sd.n) return null;
  const s = r.mid + dir * (sd.bounds[type - 1] + sd.bounds[type]) / 2, q = r.ref.at(r.sMid + s); return { s, p: q.p, n: q.n, top: sd.top[type - 1], far: r.ref.at(r.sMid + r.mid + dir * sd.bounds[type]).p };
}
export function oldHeight(r) {
  const Q = ['R', 'L'].flatMap(k => r.sides[k].top.map((h, i) => [oldPlace(r, k, i + 1).s, h])).filter(q => Number.isFinite(q[1])).sort((a, b) => a[0] - b[0]);
  return (x, y) => { const s = r.ref.project(x, y).s - r.sMid; if (s <= Q[0][0]) return Q[0][1]; for (let i = 1; i < Q.length; i++) if (s <= Q[i][0]) { const [a, h] = Q[i - 1], [b, g] = Q[i]; return h + (g - h) * (s - a) / Math.max(1e-6, b - a); } return Q.at(-1)[1]; };
}

/**
 * Lijnen op de waswal. De tandarts kerft in de mond de middellijn, de hoektandlijnen en soms de lachlijn in de labiale kant van
 * de wal; in de scan zijn dat groeven van 0,2–1,5 mm diep. rim = analyseRim(...) (kind 'rim'); reach = verwachte booglengte van
 * de middellijn tot de hoektand (gemiddelde tanden). Een groef telt als hij over minstens 4 mm hoogte doorloopt (hooguit
 * 12° scheef). own = { mid, R, L }: waar dit programma zelf zijn lijnen zet (s); ligt er nog een duidelijke lijn naast, dan geldt die.
 * Geeft { mid, R, L, smile, all } met mid/R/L = { s, depth, length } of null; s langs rim.ref, smile = { h (mm onder de
 * bovenkant), depth } of null.
 */
export function rimLines(soup, F, rim, { reach = 21, step = 0.2, least = 0.18, own = null } = {}) {
  const none = { mid: null, R: null, L: null, smile: null, all: [] }; if (rim?.kind !== 'rim' || !rim.plane) return none;
  const dh = 0.5, dhs = Array.from({ length: 27 }, (_, j) => 1 + j * dh), P = outside(soup, F, rim, { step, dhs }), N = P.n, H = dhs.length, near = Math.round(0.6 / step), far = Math.round(1.8 / step);
  // diepte van een smalle groef op elke plek: t.o.v. de wal vlak ernaast (0,6–1,8 mm)
  const G = new Float32Array(N * H), hit = new Uint8Array(N * H); for (let j = 0; j < H; j++) for (let i = 0; i < N; i++) { const b = P.lab(i, j); if (b !== b) continue; hit[i * H + j] = 1; G[i * H + j] = Math.min(1.5, valley(k => k >= 0 && k < N ? P.lab(k, j) : NaN, i, near, far)); }
  const at = (i, j) => { const a = Math.floor(i), f = i - a; return a < 0 || a >= N - 1 ? 0 : (1 - f) * G[a * H + j] + f * G[(a + 1) * H + j]; }, cand = [];
  for (let i = 0; i < N; i++) { let best = null;
    for (let a = -12; a <= 12; a += 2) { const tilt = Math.tan(a * Math.PI / 180) * dh / step; let run = 0, sum = 0, gap = 0, top = { run: 0, sum: 0 };
      for (let j = 0; j < H; j++) { const g = Math.max(at(i + tilt * (j - 6), j), at(i + tilt * (j - 6) - 1, j) * 0.98, at(i + tilt * (j - 6) + 1, j) * 0.98); if (g >= least * 0.6) { run++; sum += g; gap = 0; } else if (++gap > 1) { run = 0; sum = 0; } if (sum > top.sum) top = { run, sum }; }
      const length = top.run * dh, depth = top.run ? top.sum / top.run : 0, v = Math.min(depth, 0.8) * Math.min(length, 8); if (length >= 4 && depth >= least && v > (best?.v ?? 0)) best = { v, s: P.s(i), i, depth, length, tilt: a }; }
    if (best) cand.push(best); }
  // plaatselijk de beste, minstens 1,6 mm uit elkaar; de plek = het midden van de groef (zwaartepunt)
  const all = []; for (const c of cand.sort((a, b) => b.v - a.v)) if (!all.some(q => Math.abs(q.s - c.s) < 1.6)) all.push(c);
  for (const c of all) { let w = 0, m = 0; for (let j = 0; j < H; j++) for (let d = -4; d <= 4; d++) { const g = at(c.i + Math.tan(c.tilt * Math.PI / 180) * dh / step * (j - 6) + d, j); if (g > 0.5 * c.depth) { w += g; m += g * d; } } if (w) c.s += m / w * step; }
  const pick = (lo, hi, want, mine = null) => (Q => { const o = mine == null ? [] : Q.filter(c => Math.abs(c.s - mine) < 0.9), r = Q.filter(c => !o.includes(c)); return o.length && r.some(c => c.v > 0.4 * o[0].v) ? r : Q; })(all.filter(c => c.s >= lo && c.s <= hi)).sort((a, b) => b.v * (1 - 0.06 * Math.abs(b.s - want)) - a.v * (1 - 0.06 * Math.abs(a.s - want)))[0] ?? null, out = { ...none, all };
  out.mid = pick(-4.5, 4.5, 0, own?.mid); const m = out.mid?.s ?? 0; out.R = pick(m - 1.45 * reach, m - 0.68 * reach, m - reach, own?.R); out.L = pick(m + 0.68 * reach, m + 1.45 * reach, m + reach, own?.L);
  // een krasje aan één kant is geen hoektandlijn: allebei, of één samen met de middellijn; en links en rechts hooguit 5 mm verschil
  if (out.R && out.L && Math.abs(Math.abs(out.R.s - m) - Math.abs(out.L.s - m)) > (out.mid ? 5 : 8)) { const weak = out.R.v < out.L.v ? 'R' : 'L'; out[weak] = null; }
  if (!out.mid && !(out.R && out.L)) out.R = out.L = null;
  // lachlijn: een groef evenwijdig aan het occlusievlak, over minstens 12 mm in de front
  const i0 = Math.max(0, Math.round((P.sMid - P.a + m - 10) / step)), i1 = Math.min(N - 1, Math.round((P.sMid - P.a + m + 10) / step)); let sm = null;
  for (let j = 4; j < H - 1; j++) { let n = 0, sum = 0, tot = 0; for (let i = i0; i <= i1; i++) { if (!hit[i * H + j]) continue; tot++; let u = -Infinity, d = -Infinity; for (let k = 1; k <= 4; k++) { const a = j - k >= 0 ? P.lab(i, j - k) : NaN, b = j + k < H ? P.lab(i, j + k) : NaN; if (a > u) u = a; if (b > d) d = b; } const g = Math.min(u, d) - P.lab(i, j); if (g >= least * 0.6 && g < 3) { n++; sum += Math.min(g, 1.5); } } if (tot && n / tot >= 0.6 && sum / n >= least && sum > (sm?.sum ?? 0)) sm = { h: dhs[j], depth: sum / n, sum }; }
  if (sm) out.smile = { h: sm.h, depth: sm.depth }; return out;
}

// ---------- de beethoogte: hoe lang kan elke kroon zijn? ----------
/**
 * Per tand de grootste lengte waarbij hij nog past, met de snijrand of knobbels op hun plek: boven de tandvleesrand blijft de
 * kroon overal minstens `floor` mm van het draagvlak af. teeth: [{ fdi, soup (lokaal: y = lengteas, hals op 0), m (16 getallen,
 * kolommen) }]; surface = draagvlak; over = hoe ver de tandvleesrand over de hals ligt (mm).
 * Geeft Map fdi → { k (grootste factor t.o.v. nu, tussen lo en hi), room (mm over bij de lengte van nu; − = tekort, hooguit 3) }.
 */
export function crownRoom(teeth, surface, F, { floor = 1.15, over = 1, lo = 0.7, hi = 1.35, maxPoints = 140 } = {}) {
  const B = new TriBVH(surface), N = F.N, out = new Map();
  for (const t of teeth) {
    const s = t.soup, e = t.m, seen = new Set(), P = []; let yTop = 0, zTop = 0; for (let i = 0; i < s.length; i += 3) if (s[i + 1] > yTop) { yTop = s[i + 1]; zTop = s[i + 2]; } if (!(yTop > 2)) continue; void zTop;
    for (let i = 0; i < s.length; i += 3) { const y = s[i + 1]; if (y < 0 || y > 0.55 * yTop) continue; const k = `${Math.round(s[i] / 0.8)},${Math.round(y / 0.5)},${Math.round(s[i + 2] / 0.8)}`; if (seen.has(k)) continue; seen.add(k); P.push([s[i], y, s[i + 2]]); }
    const step = Math.max(1, P.length / maxPoints), Q = []; for (let i = 0; i < P.length; i += step) Q.push(P[Math.floor(i)]);
    const axis = [e[4], e[5], e[6]], far = floor + 3;
    // kleinste afstand van de kroon boven de tandvleesrand tot het draagvlak (− = erin) als de kroon k keer zo lang is
    const clear = k => { let m = far; const d = (k - 1) * yTop;
      for (const [x, y, z] of Q) { const yk = y * k; if (yk < over) continue; const p = [0, 1, 2].map(j => e[j] * x + e[4 + j] * yk + e[8 + j] * z + e[12 + j] - axis[j] * d), c = B.closest(p[0], p[1], p[2], m); if (!(c < m)) { if (B.ray(p[0], p[1], p[2], N[0], N[1], N[2], 0, 12) < Infinity) m = Math.min(m, -0.01); continue; }
        m = B.ray(p[0], p[1], p[2], N[0], N[1], N[2], 0, 12) < Infinity ? -c : c; } return m; };
    let a = lo, b = hi; const now = clear(1) - floor; if (clear(hi) >= floor) a = hi; else if (clear(lo) >= floor) { for (let it = 0; it < 7; it++) { const c = (a + b) / 2; if (clear(c) >= floor) a = c; else b = c; } } out.set(t.fdi, { k: a, room: now });
  }
  return out;
}
/**
 * De lengtes kiezen. Past de natuurlijke lengte, dan blijft die; is er meer hoogte, dan langere tanden (minder kunststof in
 * zicht, hooguit 10 %: breedte : lengte van de middelste snijtand blijft zo ≥ 0,74, zoals bij de langste tanden uit de
 * catalogi); is er minder, dan kortere, tot wat past. room = crownRoom bij de natuurlijke lengte; size = { front, back } (maat in
 * breedte); smile = afstand snijrand–lachlijn (mm) of null; height(t) = natuurlijke kroonlengte bij maat 1. De tanden in de
 * front schelen onderling hooguit 6 % in verhouding, de kiezen 10 %, en de eerste premolaar is niet langer dan de hoektand.
 * Geeft { k: Map type → factor, front, back, short (de natuurlijke lengte past ergens niet), tight: [types die ook dan te weinig ruimte houden] }.
 */
export const lengthFor = (fits, most = 1.1) => fits <= 1 ? fits : fits <= 1.08 ? 1 : Math.min(most, 1 + (fits - 1.08) * 0.4);
export function chooseHeights(room, { size = { front: 1, back: 1 }, upper = true, height, smile = null, most = 1.1, least = 0.75, manual = 1 } = {}) {
  const [a, b] = upper ? [1, 2] : [4, 3], allow = t => { const v = [a, b].map(q => room.get(q * 10 + t)?.k).filter(x => x != null); return v.length ? Math.min(...v) : null; }, A = [null, 1, 2, 3, 4, 5, 6, 7].map(t => t ? allow(t) : null), group = (ts, want, play) => { const v = ts.map(t => A[t]).filter(x => x != null); return v.length ? Math.max(least, Math.min(want, lengthFor(Math.min(...v), smile ? 1.2 : most) * manual + play)) : want; };
  // niet langer dan de langste tanden die er zijn: middelste bovensnijtand ± 12,8 mm, onder ± 10,5 mm
  const cap = Math.min(most, (upper ? 12.8 : 10.5) / (height(1) * size.front)); let want = smile ? Math.max(0.85, Math.min(1.2, (smile + 0.5) / (height(1) * size.front))) : cap; want = Math.max(least, Math.min(1.3, want * manual));
  const front = group([1, 2, 3], want, A.slice(1, 4).some(a => a != null && a < 1) ? 0.06 : 0), k = new Map(); for (const t of [1, 2, 3]) if (A[t] != null) k.set(t, Math.max(least, Math.min(front, A[t])));
  const canine = (k.get(3) ?? front) * size.front * height(3), wantB = Math.max(least, Math.min(1.3, Math.min(most * manual, canine / (height(4) * size.back)))), back = group([4, 5, 6], wantB, A.slice(4, 7).some(a => a != null && a < 1) ? 0.1 : 0); for (const t of [4, 5, 6, 7]) if (A[t] != null) k.set(t, Math.max(least, Math.min(back, A[t])));
  return { k, front, back, short: A.some(a => a != null && a < 0.985), tight: [1, 2, 3, 4, 5, 6, 7].filter(t => A[t] != null && A[t] < least - 1e-6) };
}
