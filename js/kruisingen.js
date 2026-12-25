// v98: een scan die zichzelf kruist eerst schoonmaken, en aanvullen zonder nieuwe kruisingen te maken.
// Een echte scan (mond of model) heeft aan de rand flarden wang, tong en mondbodem die over elkaar heen liggen. De
// nagemaakte testkaken hebben dat niet. Een plaat die op zo'n dubbele laag gebouwd wordt, snijdt zichzelf en steekt in
// de kaak (echt model met steg, v96: 16.117 snijdende paren, 2,1 mm in de kaak). Er worden nooit scanpunten verschoven:
// de kruisende facetten gaan eruit en het gat wordt daarna gedicht (border.js).
import { weld, toSoup, compact, tidySheet } from './mesh.js';
import { selfIntersections } from './meshcheck.js';
import { extendBorder } from './prep.js';
import { TriBVH } from './bvh.js';

const faceKeys = soup => { const n = soup.length / 9, out = new Array(n); for (let t = 0; t < n; t++) { const v = [0, 3, 6].map(k => `${Math.round(soup[t * 9 + k] * 1e4)},${Math.round(soup[t * 9 + k + 1] * 1e4)},${Math.round(soup[t * 9 + k + 2] * 1e4)}`); out[t] = v.sort().join('|'); } return out; };

// Plekken waar de scan door zichzelf loopt (hoogstens één punt per mm): daar is hij onbetrouwbaar en wordt de rand ruimer bijgewerkt.
function spotsOf(mesh, hit) {
  const P = mesh.positions, I = mesh.indices, out = [];
  for (let t = 0; t < hit.length; t++) if (hit[t]) { const v = I[t * 3] * 3, q = [P[v], P[v + 1], P[v + 2]]; if (!out.some(o => Math.hypot(o[0] - q[0], o[1] - q[1], o[2] - q[2]) < 1)) out.push(q); }
  return out;
}

/** Kruisende facetten met `rings` ringen buren eruit, tot de scan zichzelf nergens meer kruist. Geeft { soup, designedFrom,
 *  report: { pairs, left, faces } }; zonder kruisingen komt precies dezelfde soup terug. */
export function cutCrossings(soup, { designedFrom = null, rings = 1, passes = 8 } = {}) {
  let mesh = weld(soup, 1e-5), si = selfIntersections(mesh, { maxPairs: 2e7 }); const pairs = si.pairs, n0 = soup.length / 9, spots = [];
  if (!pairs) return { soup, designedFrom, report: { pairs: 0, left: 0, faces: 0, spots } };
  for (let pass = 0; pass < passes && si.pairs; pass++) {
    const I = mesh.indices, nf = I.length / 3, hit = new Uint8Array(mesh.positions.length / 3); let drop = si.faces;
    if (!pass) spots.push(...spotsOf(mesh, drop));
    for (let r = 0; r < rings; r++) {
      hit.fill(0); for (let t = 0; t < nf; t++) if (drop[t]) hit[I[t * 3]] = hit[I[t * 3 + 1]] = hit[I[t * 3 + 2]] = 1;
      const next = new Uint8Array(nf); for (let t = 0; t < nf; t++) if (hit[I[t * 3]] || hit[I[t * 3 + 1]] || hit[I[t * 3 + 2]]) next[t] = 1; drop = next;
    }
    const keep = []; for (let t = 0; t < nf; t++) if (!drop[t]) keep.push(I[t * 3], I[t * 3 + 1], I[t * 3 + 2]);
    mesh = tidySheet(compact({ positions: mesh.positions, indices: Uint32Array.from(keep) })).mesh;
    si = selfIntersections(mesh, { maxPairs: 2e7 });
  }
  const out = toSoup(mesh), n = out.length / 9; let df = null, res = out;
  if (designedFrom != null && designedFrom < n0) { // aangevulde facetten blijven achteraan (paars)
    const was = new Set(faceKeys(soup.subarray(designedFrom * 9))), keys = faceKeys(out), a = [], b = []; for (let t = 0; t < n; t++) (was.has(keys[t]) ? b : a).push(t);
    res = new Float32Array(out.length); [...a, ...b].forEach((t, i) => res.set(out.subarray(t * 9, t * 9 + 9), i * 9)); df = b.length ? a.length : null;
  }
  return { soup: res, designedFrom: df, report: { pairs, left: si.pairs, faces: n0 - n, spots } };
}

// v101: waar liggen twee stukken aanvulling (van verschillende plekken langs de rand) boven elkaar, gezien langs de occlusale as? In een
// diepe inham groeien ze van twee kanten over elkaar heen zonder te kruisen; het werkstuk krijgt daar dan twee lagen pasvlak.
// Geeft de kolommen (randpunten) van beide lagen.
function layeredColumns(e, up, { near = 3, high = 6 } = {}) {
  const from = e.report.designedFrom, S = e.soup.subarray(from * 9), n = S.length / 9, col = e.report.columns, cum = e.report.arc, total = cum[cum.length - 1], B = new TriBVH(S), hit = new Set();
  for (let t = 0; t < n; t++) {
    const c = [0, 1, 2].map(k => (S[t * 9 + k] + S[t * 9 + 3 + k] + S[t * 9 + 6 + k]) / 3 + up[k] * 0.02), d = B.ray(...c, ...up); if (!(d < high)) continue;
    const a = col[t], b = col[B.face], x = Math.abs(cum[a] - cum[b]); if (Math.min(x, total - x) > near) hit.add(a).add(b);
  }
  return hit;
}

/** extendBorder, maar zonder omklappen: waar de aanvulling zichzelf of de scan kruist, wordt hij daar (en vloeiend
 *  ernaast) korter gemaakt en opnieuw geprobeerd; v101: ook waar twee stukken aanvulling boven elkaar komen (met opts.down). report.shorter = mm rand met minder dan de helft van de lengte,
 *  report.crossing = facetten die dan nog kruisen (0 = goed). */
export function extendBorderSafe(soup, opts = {}, { rounds = 7 } = {}) {
  let scale = null, e = null, bad = 0, best = null;
  for (let r = 0; r < rounds; r++) {
    e = extendBorder(soup, { ...opts, scale }); if (!e.report.added) return e;
    const si = selfIntersections(weld(e.soup, 1e-6), { maxPairs: 2e7 }), col = e.report.columns, cum = e.report.arc, m = cum.length - 1, total = cum[m], hit = new Set();
    bad = 0; for (let t = e.report.designedFrom; t < si.faces.length; t++) if (si.faces[t]) { bad++; hit.add(col[t - e.report.designedFrom]); }
    const laps = opts.down ? layeredColumns(e, opts.down) : hit, score = bad * 1e4 + (opts.down ? laps.size : 0); for (const c of laps) hit.add(c);
    if (!best || score < best.score) best = { e, bad, scale, score }; if (!score) break;
    const s = scale ? scale.slice() : new Float64Array(m).fill(1), at = [...hit].map(i => cum[i]), low = r >= rounds - 3 ? 0 : 0.6;
    for (let i = 0; i < m; i++) { let d = Infinity; for (const a of at) { const x = Math.abs(cum[i] - a); d = Math.min(d, x, total - x); } if (d < 10) { const t = Math.max(0, d - 3) / 7, w = t * t * (3 - 2 * t); s[i] *= low + (1 - low) * w; } }
    scale = s;
  }
  const { cum, sc } = { cum: best.e.report.arc, sc: best.scale }; let shorter = 0; if (sc) for (let i = 0; i < sc.length; i++) if (sc[i] < 0.5) shorter += cum[i + 1] - cum[i];
  return { soup: best.e.soup, report: { ...best.e.report, crossing: best.bad, shorter } };
}
