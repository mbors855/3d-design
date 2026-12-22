// v93: de hoektanden in de modelanalyse. Waar hoort op dit model de hoektand, en past de front daartussen?
//
// Regels (modelanalyse voor de volledige prothese):
//  - BK: de hoektandpunten liggen op één lijn met de papilla incisiva (hoektand–papil–hoektand), loodrecht op de middellijn.
//    Bij betande kaken loopt die lijn bij 79% door het midden van de papil en bij 14% door de achterrand (250 kaken,
//    Solomon & Arunachalam 2012). De papil wordt hier op de scan gezocht; zonder papil wordt niets verondersteld.
//  - OK: de eerste premolaar staat waar het wangbandje de kam raakt; de hoektand één premolaarbreedte meer naar voren
//    (modelanalyse volgens P. Lerch).
//  - Is er geen houvast, dan het gemiddelde: de breedte van 1 + 2 + een halve 3 langs de boog. Dat heet dan ook 'geschat' en
//    verandert niets aan de opstelling.
// Alles in frame-coördinaten ([x, y] in het boogvlak, x = patiënt-links, y = naar voren); s = booglengte vanaf de middellijn
// langs de tandboog (setupArch), rechts en links allebei positief.
import { toothDimensions } from './teeth.js';
import { crestArch, setupArch, surfaceAt } from './anatomy.js';
import { framePoint } from './setup.js';

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const GAP = 0.15;
/** Breedtes van 1–7 (gemiddelde van links en rechts) bij maat 1. */
export function toothWidths(jaw, widthOf = id => toothDimensions(id, 1).md) {
  const [a, b] = jaw === 'upper' ? [1, 2] : [4, 3]; return [1, 2, 3, 4, 5, 6, 7].map(t => ((widthOf(a * 10 + t) ?? 0) + (widthOf(b * 10 + t) ?? 0)) / 2);
}
/** Afstand van de middellijn tot het midden van de hoektand langs de boog, bij een frontmaat. */
export const canineReach = (w, scale = 1) => (w[0] + w[1] + w[2] / 2) * scale + 2 * GAP;

// Een boog (polylineArch) als twee kanten met booglengte vanaf de middellijn: side −1 = rechts, 1 = links.
export function archSides(arch) {
  const P = arch.points, cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const mid = arch.sMid, total = cum.at(-1), at = g => { g = Math.max(0, Math.min(total, g)); let i = 1; while (i < P.length - 1 && cum[i] < g) i++; const f = (g - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1); return [P[i - 1][0] + f * (P[i][0] - P[i - 1][0]), P[i - 1][1] + f * (P[i][1] - P[i - 1][1])]; };
  return {
    len: side => side < 0 ? mid : total - mid, at: (side, s) => at(mid + side * s),
    /** dichtstbijzijnde plek op de boog: { side, s, d } */
    near(x, y) { let best = { d: Infinity }; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1, u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2)), d = Math.hypot(x - a[0] - u * dx, y - a[1] - u * dy); if (d < best.d) best = { d, g: cum[i - 1] + u * (cum[i] - cum[i - 1]) }; } return { side: best.g < mid ? -1 : 1, s: Math.abs(best.g - mid), d: best.d }; },
    /** waar de boog aan deze kant voor het eerst tot hoogte y terugloopt (booglengte), of null */
    crossY(side, y) { const L = side < 0 ? mid : total - mid; let a = at(mid); if (a[1] <= y) return null; for (let s = 0.25; s <= L; s += 0.25) { const b = at(mid + side * s); if (b[1] <= y) return s - 0.25 * (y - b[1]) / ((a[1] - b[1]) || 1); a = b; } return null; },
  };
}

/**
 * Papilla incisiva: een bultje van een paar mm, achter (of bij een geslonken kam op) de kamtop. Het weefsel rondom elke plek
 * (straal 7 mm) wordt beschreven met een vloeiend vlak (4e graad) plus een raphe; daarbovenop mag één rond of langwerpig
 * bultje met een vlakke top (± 4,5 × 4,5 tot 6 × 10 mm). De papil is de plek waar dat bultje het meeste verklaart ten opzichte van wat er daarna nog aan onrust overblijft
 * (sure = hoogte / onrust). Torus, smal verhemelte, scheve middellijn en lipbandje vallen zo af; losse plooien ook, want
 * die laten veel onrust over. Het midden mag tot `aside` mm naast de middellijn van de referentiepunten liggen.
 * Geeft { x, y, behind, height, sure, p } of null.
 */
export function findPapilla(cast, an, { aside = 3, win = 7, step = 0.5, least = 0.6, need = 8.5 } = {}) {
  const f = an.frame, crest = crestArch(an); if (f.jaw !== 'upper' || !crest) return null;
  const y0 = crest(0)[1], X0 = -aside - 1 - win, D0 = -3, nx = Math.round(2 * (aside + 1 + win) / step) + 1, nd = Math.round((13 + win - D0) / step) + 1, H = new Float64Array(nx * nd).fill(NaN);
  for (let j = 0; j < nd; j++) for (let i = 0; i < nx; i++) { const p = surfaceAt(cast, f, framePoint(f, X0 + i * step, y0 - D0 - j * step)); if (p) H[j * nx + i] = dot(sub(p, f.O), f.N); }
  const pow = []; for (let a = 0; a <= 4; a++) for (let b = 0; a + b <= 4; b++) pow.push([a, b]); const n = pow.length + 2, SHAPES = [[2.4, 2.4, 1.2], [2.5, 3.8, 1.5], [3, 5, 1.5]], m = n + SHAPES.length + 1, t = new Float64Array(m); // [vlak, raphe | bultjes | hoogte]
  const fit = (cx, cd) => { // → beste bultje op deze plek
    const A = Array.from({ length: m }, () => new Float64Array(m)); let sw = 0, side = [0, 0, 0, 0];
    for (let j = Math.max(0, Math.ceil((cd - win - D0) / step)); j < nd; j++) { const w = (D0 + j * step - cd) / win; if (w > 1) break; for (let i = Math.max(0, Math.ceil((cx - win - X0) / step)); i < nx; i++) { const u = (X0 + i * step - cx) / win, r2 = u * u + w * w, h = H[j * nx + i]; if (u > 1) break; if (r2 >= 1 || h !== h) continue;
      const q = 1 - r2, uu = u * win, ww = w * win; let k = 0; const U = [1, u, u * u, u ** 3, u ** 4], W = [1, w, w * w, w ** 3, w ** 4]; for (const [a, b] of pow) t[k++] = U[a] * W[b]; const R = Math.exp(-((uu / 1.3) ** 2)); t[k++] = R; t[k++] = R * w; for (const [su, sv, p] of SHAPES) t[k++] = Math.exp(-(((uu / su) ** 2 + (ww / sv) ** 2) ** p)); t[k] = h;
      for (let a = 0; a < m; a++) { const v = q * t[a], row = A[a]; for (let b = a; b < m; b++) row[b] += v * t[b]; } sw += q; side[(u > 0 ? 1 : 0) + (w > 0 ? 2 : 0)] += q; } }
    if (sw < 120 || Math.min(side[0], side[1]) < 8 || Math.min(side[2], side[3]) < 25) return null; // te weinig scan rond deze plek
    for (let k = 0; k < n; k++) { const d = A[k][k]; if (d < 1e-9) return null; for (let a = k + 1; a < m; a++) { const v = A[k][a] / d; if (v) for (let b = a; b < m; b++) A[a][b] -= v * A[k][b]; } } // het vlak en de raphe eruit
    const sse = A[m - 1][m - 1]; let best = null; for (let k = n; k < m - 1; k++) { const tt = A[k][k], th = A[k][m - 1], height = th / tt; if (!(height > 0)) continue; const rms = Math.sqrt(Math.max(1e-9, sse - th * th / tt) / sw), sure = height / Math.max(0.03, rms); if (!best || sure > best.sure) best = { cx, cd, height, rms, sure, shape: k - n }; }
    return best;
  };
  // grof rooster; alleen een plek die zekerder is dan alle plekken eromheen telt (aan de rand van het zoekgebied loopt het
  // bultje nog door: dan is het een plooi of de tandwal, niet de papil)
  const W = aside + 1, grid = []; for (let cd = -2; cd <= 13; cd++) { const row = []; for (let cx = -W; cx <= W; cx++) row.push(fit(cx, cd)); grid.push(row); } const val = (j, i) => grid[j]?.[i]?.sure ?? 0; let best = null;
  for (let j = 1; j < grid.length - 1; j++) for (let i = 1; i < 2 * W; i++) { const q = grid[j][i]; if (!q || q.height < least || (best && q.sure <= best.sure)) continue; let top = true; for (let b = -1; b <= 1 && top; b++) for (let a = -1; a <= 1; a++) if ((a || b) && val(j + b, i + a) > q.sure) { top = false; break; } if (top) best = q; }
  if (!best) return null;
  for (const h of [0.5, 0.25]) for (let again = true; again;) { again = false; for (const [a, b] of [[h, 0], [-h, 0], [0, h], [0, -h]]) { const q = fit(best.cx + a, best.cd + b); if (q && q.height >= least && q.sure > best.sure + 1e-6) { best = q; again = true; } } }
  if (best.sure < need) return null;
  const y = y0 - best.cd; return { x: best.cx, y, behind: best.cd, height: best.height, sure: best.sure, p: surfaceAt(cast, f, framePoint(f, best.cx, y)) };
}

/**
 * Hoektandpunten op dit model. opts: scale (tandmaat waarop de gemiddelde plek hoort), concept, front (labiale afstand);
 * hand: { R, L, P } = punten die de gebruiker zelf gezet heeft (3D, op de scan): hoektand rechts, links en de papil;
 * widthOf voor een eigen tandenbibliotheek.
 * Geeft { jaw, source, sure, points: { R, L }, premolar, papilla, doubt, mean, arch, widths, width, reach, skew }; null als
 * er geen bruikbare boog is.
 *  source: 'papil' (BK), 'bandje' (OK), 'hand' of 'geschat' (gemiddelde maat; sure = false, verandert niets aan de opstelling)
 *  points[k]: { fdi, s, xy, p, hand }; width: hoektand–hoektand (mm, recht gemeten); reach: middellijn–hoektand langs de
 *  tandboog (gemiddeld); skew: hoeveel mm de rechter hoektand verder naar voren staat dan de linker.
 */
export function canineAnalysis(cast, an, { scale = 1, concept = 'gysi', front = null, hand = null, widthOf } = {}) {
  const f = an.frame, upper = f.jaw === 'upper', arch = setupArch(an, { concept, front, scale, extend: 6 }); if (!arch) return null;
  const sides = archSides(arch), w = toothWidths(f.jaw, widthOf), mean = canineReach(w, scale), KEY = { R: -1, L: 1 }, flat = p => { const d = sub(p, f.O); return [dot(d, f.X), dot(d, f.Y)]; };
  const ok = (s, lo = 0.75, hi = 1.3) => s != null && s > lo * mean && s < hi * mean, found = { R: null, L: null }, doubt = []; let source = 'geschat', papilla = null;
  if (upper) { // lijn door het midden van de papil, loodrecht op de middellijn
    if (hand?.P) { const [x, y] = flat(hand.P), c = crestArch(an); papilla = { x, y, behind: c ? c(0)[1] - y : null, height: null, p: hand.P, hand: true }; } else papilla = findPapilla(cast, an);
    if (papilla) { const r = sides.crossY(-1, papilla.y), l = sides.crossY(1, papilla.y), m = papilla.hand ? [0.6, 1.5] : []; if (ok(r, ...m) && ok(l, ...m)) { found.R = r; found.L = l; source = 'papil'; } else doubt.push('papil'); }
  } else { // eerste premolaar bij het wangbandje, de hoektand één premolaarbreedte meer naar voren
    const step = (w[2] / 2 + w[3] / 2) * scale + GAP;
    for (const k of ['R', 'L']) { const b = an.frena.filter(q => q.side === 'buccal' && q.t * KEY[k] > 0.2 && Math.abs(q.t) < 0.8).sort((a, c) => c.deficit - a.deficit)[0]; if (!b) continue; const s = sides.near(...flat(b.at)).s - step; if (ok(s)) found[k] = s; else doubt.push('bandje'); }
    if (found.R != null || found.L != null) { source = 'bandje'; found.R ??= found.L; found.L ??= found.R; }
  }
  const point = (k, s, own = null) => { const xy = own ? flat(own) : sides.at(KEY[k], s), p = own ?? surfaceAt(cast, f, framePoint(f, xy[0], xy[1])) ?? framePoint(f, xy[0], xy[1]); return { fdi: (upper ? { R: 13, L: 23 } : { R: 43, L: 33 })[k], s, xy, p, hand: !!own }; }, points = {}, premolar = {};
  for (const k of ['R', 'L']) { const own = hand?.[k]; points[k] = own ? point(k, sides.near(...flat(own)).s, own) : point(k, Math.min(found[k] ?? mean, sides.len(KEY[k]) - 1)); }
  if (hand?.R || hand?.L) source = 'hand';
  for (const k of ['R', 'L']) { const q = point(k, Math.min(points[k].s + (w[2] / 2 + w[3] / 2) * scale + GAP, sides.len(KEY[k]))); premolar[k] = { ...q, fdi: q.fdi + 1 }; }
  const A = points.R.xy, B = points.L.xy; return { jaw: f.jaw, source, sure: source !== 'geschat', points, premolar, papilla, doubt: [...new Set(doubt)], mean, arch, widths: w, width: Math.hypot(A[0] - B[0], A[1] - B[1]), reach: (points.R.s + points.L.s) / 2, skew: A[1] - B[1] };
}

/**
 * Frontmaat en maat van de zijtanden uit de hoektandpunten: de front (1–3) vult de ruimte van de middellijn tot het
 * hoektandpunt (gemiddelde van links en rechts: beide kanten dezelfde tanden), de zijtanden de rest tot het tuber of de pad.
 * Front en zijtanden schelen hooguit `spread` in maat; is er achter te weinig kam, dan wordt de front iets kleiner.
 * fit: uitkomst van fitDentition (avail = beschikbare booglengte per kant). Geeft { front, back, omit7, want, limited } of null.
 */
export function fitToCanines(can, fit, { min = 0.88, max = 1.1, backMax = 1.05, omitBelow = 0.92, spread = 0.1 } = {}) {
  if (!can?.sure || !fit) return null;
  const w = can.widths, F = w[0] + w[1] + w[2], P6 = w[3] + w[4] + w[5], avail = Math.min(...fit.avail), want = (can.reach - 2 * GAP) / (w[0] + w[1] + w[2] / 2), clamp = v => Math.max(min, Math.min(max, v));
  let front = clamp(want); const rest = (P, n) => (avail - F * front - n * GAP) / P, omit7 = rest(P6 + w[6], 6) < omitBelow, P = omit7 ? P6 : P6 + w[6], n = omit7 ? 5 : 6;
  let back = rest(P, n); if (back < front - spread) { back = (avail - n * GAP - spread * F) / (F + P); front = clamp(back + spread); }
  back = Math.max(min, Math.min(back, omit7 ? 1 : backMax, front + spread));
  return { front, back, omit7, want, limited: want - front > 0.01 ? (front >= max - 1e-9 ? 'maat' : 'kam') : front - want > 0.01 ? 'maat' : null };
}
