// v92: de laserlijn in beeld vinden en omrekenen naar punten in 3D. De lijn op de wandkaart en op de schijf (bekende vlakken)
// geeft samen het laservlak; elk ander punt van de lijn ligt op het model, waar zijn kijkstraal dat vlak snijdt.
import { ray, apply, unapply } from './camera.js';
import { DISC, WALL, MARKERS } from './blad.js';

const M = { n: 0 };
// Laserscore per pixel: de laserkleur boven de andere twee, opgeteld over 3 × 3 pixels (ruis een derde: bij veel licht is de lijn
// op wit papier maar net te zien), min dezelfde waarde aan weerszijden (gips, huidkleurige kunststof en geel licht geven overal
// een beetje rood: dat valt zo weg). red = rode laser, anders groen.
// Geeft pieken als Float32Array van [u, v, sterkte, breedte] in beeldpunten.
export function laserPeaks(rgba, w, h, { box = [0, 0, w, h], d = 8, thr = 12, red = true } = {}) {
  const n = w * h, U = 9; if (M.n < n) { M.n = n; M.s = new Int16Array(n); M.h = new Int16Array(n); } const S = M.s, R = M.h, [x0, y0, x1, y1] = [Math.max(1, box[0] | 0), Math.max(1, box[1] | 0), Math.min(w - 1, box[2] | 0), Math.min(h - 1, box[3] | 0)], a = red ? 0 : 1, b = red ? 1 : 0; if (Math.min(x1 - x0, y1 - y0) < 4 * d + 4) { const none = new Float32Array(0); none.split = 0; return none; }
  for (let y = y0 - 1; y <= y1; y++) { // per rij: score, meteen opgeteld over drie naast elkaar
    let o = (y * w + x0 - 1) * 4, p = (rgba[o + a] << 1) - rgba[o + b] - rgba[o + 2], q = (rgba[o + 4 + a] << 1) - rgba[o + 4 + b] - rgba[o + 6]; o += 8;
    for (let i = y * w + x0, e = y * w + x1; i < e; i++, o += 4) { const r = (rgba[o + a] << 1) - rgba[o + b] - rgba[o + 2]; R[i] = p + q + r; p = q; q = r; }
  }
  for (let y = y0; y < y1; y++) for (let i = y * w + x0, e = y * w + x1; i < e; i++) S[i] = R[i - w] + R[i] + R[i + w];
  // drempel: ruim boven de ruis van dit beeld (mediaan van de verschillen, op een steekproef)
  const dev = []; for (let y = y0 + 1; y < y1 - d; y += 7) for (let x = x0 + d; x < x1 - d; x += 13) { const i = y * w + x; dev.push(Math.abs(S[i] - (S[i - d] + S[i + d]) / 2)); }
  thr *= U; if (dev.length) { dev.sort((p, q) => p - q); thr = Math.max(thr, 5.5 * 1.48 * dev[dev.length >> 1]); }
  // hoe breed is de lijn hier? Een waterpaslaser geeft van dichtbij al gauw 2–3 mm; het zoekvenster groeit mee (tot 3 × zo breed)
  const wide = [], far = 3 * d; const span = (base, across, A0, A1) => { for (let k = A0 + 1; k < A1 - 1; k++) { const v = S[base + k * across]; if (v < 3 * thr || v < S[base + (k - 1) * across] || v <= S[base + (k + 1) * across]) continue; let a = 1, b = 1; while (a < far && k - a >= A0 && S[base + (k - a) * across] > 0.25 * v) { if (S[base + (k - a) * across] > v) { a = far; break; } a++; } if (a >= far) continue; while (b < far && k + b < A1 && S[base + (k + b) * across] > 0.25 * v) { if (S[base + (k + b) * across] > v) { b = far; break; } b++; } if (b < far) wide.push(a + b - 1); } };
  for (let y = y0 + 3; y < y1; y += 6) span(y * w, 1, x0, x1); for (let x = x0 + 3; x < x1; x += 6) span(x, w, y0, y1);
  if (wide.length >= 20) { wide.sort((p, q) => p - q); d = Math.max(d, Math.min(far, Math.round(0.75 * wide[wide.length >> 1] + 1))); }
  const out = [], D2 = Math.round(1.65 * d), res = { c: 0, peak: 0, wd: 0 }; if (Math.min(x1 - x0, y1 - y0) < 2 * D2 + 8) { const none = new Float32Array(0); none.split = 0; return none; }
  // midden van de lijn rond k, met aan weerszijden D pixels ruimte: 1 = gevonden, 0 = geen lijn, 2 = breder dan het venster
  const probe = (base, across, along, k, D, e, A0, A1) => {
    const i = base + k * across, v = S[i]; let lo = S[i - D * across], hi = S[i + D * across], at = k;
    // hoger dan béide kanten: een kleurgrens (bruine tafel naast wit papier) is een trap, geen lijn
    if (v - (lo + hi) / 2 < thr || v - Math.max(lo, hi) < 0.5 * (v - (lo + hi) / 2)) return 0;
    // dwars op de lijn valt de score sneller weg dan erlangs; anders telt de andere richting
    const fall = S[i - e * across] + S[i + e * across], keep = S[i - e * along] + S[i + e * along]; if (fall > keep || (fall === keep && across === 1)) return 0;
    // zwaartepunt; daarna het venster één keer bijschuiven naar het midden. Bij een duidelijke lijn telt alleen haar heldere kern (core):
    // de randen van de lijn vallen op een kam of in een plooi net ernaast en trekken het midden scheef (kam te laag, plooi te ondiep)
    for (let r = 0; r < 2; r++) {
      const j0 = base + at * across, half = D - 1; lo = S[j0 - D * across]; hi = S[j0 + D * across]; const bg = (lo + hi) / 2, peak = v - bg, core = peak * (D > d ? 0.25 : Math.max(0.25, Math.min(0.55, 0.1 * peak / thr))); let m = 0, q = 0, wd = 0; for (let j = -half; j <= half; j++) { const g = S[j0 + j * across] - bg; if (g > peak * 0.25) wd++; if (g > core) { m += g - core; q += (g - core) * j; } }
      if (wd >= 2 * half) return 2; if (m <= 0 || peak < thr) return 0; res.c = at + q / m; res.peak = peak; res.wd = wd; const n = Math.round(res.c); if (n < A0 + D2 || n >= A1 - D2) return 0; at = n;
    }
    return 1;
  };
  const scan = (along, across, A0, A1, B0, B1) => { // across: richting dwars op de lijn
    for (let B = B0 + D2; B < B1 - D2; B++) {
      const base = B * along; let last = -99;
      for (let k = A0 + D2; k < A1 - D2; k++) {
        const i = base + k * across, v = S[i]; if (v < thr || v < S[i - across] || v < S[i + across] || (v === S[i - across])) continue;
        // op fel verlicht papier is de lijn verzadigd: een platte top van ± 3 mm, dan een ruimer venster (alleen voor een sterke lijn:
        // een zwakke brede band is een strook gips tussen papier en schaduw)
        if (probe(base, across, along, k, d, 3, A0, A1) !== 1 && (v < 2.2 * thr || probe(base, across, along, k, D2, Math.round(0.6 * D2), A0, A1) !== 1 || res.peak < 2.2 * thr)) continue; if (Math.abs(res.c - last) < 0.5 * res.wd) continue;
        last = res.c; out.push(across === 1 ? last : B, across === 1 ? B : last, res.peak / U, res.wd);
      }
    }
  };
  scan(w, 1, x0, x1, y0, y1); const split = out.length / 4; scan(1, w, y0, y1, x0, x1); const pk = Float32Array.from(out); pk.split = split; pk.d = d; return pk; // tot `split` per beeldrij gezocht, daarna per kolom
}
// Losse spikkels weg: alleen doorlopende lijntjes van minstens `min` pieken blijven. Per piek geven de buren de richting van de
// lijn; alleen de zoekrichting die daar dwars op staat telt. Waar een rand of schaduw de lijn schuin afsnijdt ligt haar midden
// scheef (aan het eind, of waar breedte of sterkte ineens verandert): zo'n piek krijgt een lage sterkte, zodat hij alleen
// meetelt waar niets beters gemeten is.
export function keepChains(pk, min = 9) {
  const n = pk.length / 4, split = pk.split ?? n, grid = new Map(), key = (x, y) => (y | 0) * 8192 + (x | 0); for (let i = 0; i < n; i++) { const k = key(pk[i * 4], pk[i * 4 + 1]); const l = grid.get(k); if (l) l.push(i); else grid.set(k, [i]); }
  const id = new Int32Array(n).fill(-1), size = [], st = [];
  for (let i = 0; i < n; i++) { if (id[i] >= 0) continue; const c = size.length; size.push(0); id[i] = c; st.push(i); while (st.length) { const a = st.pop(), x = pk[a * 4], y = pk[a * 4 + 1]; size[c]++; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) for (const b of grid.get(key(x + dx, y + dy)) ?? []) if (id[b] < 0 && Math.abs(pk[b * 4] - x) < 2.3 && Math.abs(pk[b * 4 + 1] - y) < 2.3) { id[b] = c; st.push(b); } } }
  const CELL = 16, big = new Map(), at = (x, y) => ((y / CELL) | 0) * 1024 + ((x / CELL) | 0); for (let i = 0; i < n; i++) if (size[id[i]] >= min) { const k = at(pk[i * 4], pk[i * 4 + 1]), l = big.get(k); if (l) l.push(i); else big.set(k, [i]); }
  const out = []; for (let i = 0; i < n; i++) {
    if (size[id[i]] < min) continue; const x = pk[i * 4], y = pk[i * 4 + 1], hard = pk[i * 4 + 2], wd = pk[i * 4 + 3], R = Math.min(CELL, 1.2 * wd + 3), near = []; let m = 0, sx = 0, sy = 0, xx = 0, xy = 0, yy = 0, c = 0, sw = 0, sh = 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) for (const j of big.get(at(x + a * CELL, y + b * CELL)) ?? []) { if (id[j] !== id[i]) continue; const u = pk[j * 4] - x, v = pk[j * 4 + 1] - y; if (u * u + v * v > R * R) continue; near.push(u, v); m++; sx += u; sy += v; xx += u * u; xy += u * v; yy += v * v; if (j < split === i < split) { c++; sw += pk[j * 4 + 3]; sh += pk[j * 4 + 2]; } }
    if (m < 6) continue; sx /= m; sy /= m; const th = 0.5 * Math.atan2(2 * (xy / m - sx * sy), xx / m - sx * sx - (yy / m - sy * sy)), tx = Math.cos(th), ty = Math.sin(th); if (i < split ? Math.abs(tx) > 1.25 * Math.abs(ty) : Math.abs(ty) > 1.25 * Math.abs(tx)) continue;
    let lo = 0, hi = 0; for (let j = 0; j < near.length; j += 2) { const t = near[j] * tx + near[j + 1] * ty, o = near[j + 1] * tx - near[j] * ty; if (Math.abs(o) > 0.5 * wd + 1) continue; if (t < lo) lo = t; if (t > hi) hi = t; } const end = (Math.min(hi, -lo) - 0.5) / wd; if (end < 0.3) continue;
    const dw = Math.max(0, Math.abs(wd * c / sw - 1) - 1 / wd) / 0.12, dh = (hard * c / sh - 1) / 0.2, fit = Math.max(0.03, Math.min(1, 2.2 * (end - 0.1)) * Math.exp(-dw * dw - dh * dh));
    out.push(x, y, hard * fit, wd);
  }
  return Float32Array.from(out);
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const hitSheet = (p, r) => { const n = [p.R[2], p.R[5], p.R[8]], q = dot(n, r); if (Math.abs(q) < 1e-6) return null; const s = dot(n, p.t) / q; return s > 0 ? unapply(p, [r[0] * s, r[1] * s, r[2] * s]) : null; };
// rechte lijn door punten in een vlak die er grotendeels op liggen (RANSAC), tol in mm. through: de lijn gaat door dit punt
function ransacLine(pts, tol, minLen, through = null) {
  if (pts.length < 12) return null; let best = null, seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 160; k++) {
    const a = through ?? pts[Math.floor(rnd() * pts.length)], b = pts[Math.floor(rnd() * pts.length)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < minLen) continue; const nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l, c = nx * a[0] + ny * a[1]; let n = 0; for (const p of pts) if (Math.abs(nx * p[0] + ny * p[1] - c) < tol) n++; if (!best || n > best.n) best = { n, nx, ny, c };
  }
  if (!best) return null; let inl = []; for (let r = 0; r < 4; r++) { const t = r ? Math.min(0.25, tol * 0.7) : tol; inl = pts.filter(p => Math.abs(best.nx * p[0] + best.ny * p[1] - best.c) < t); if (inl.length < 10) return null; let x = 0, y = 0; for (const p of inl) { x += p[0]; y += p[1]; } x /= inl.length; y /= inl.length; let A = 0, B = 0, C = 0; for (const p of inl) { const u = p[0] - x, v = p[1] - y; A += u * u; B += u * v; C += v * v; } const th = 0.5 * Math.atan2(2 * B, A - C); best = { n: inl.length, nx: -Math.sin(th), ny: Math.cos(th), c: -Math.sin(th) * x + Math.cos(th) * y }; }
  const along = inl.map(p => -best.ny * p[0] + best.nx * p[1]), len = Math.max(...along) - Math.min(...along); return len >= minLen ? { ...best, inl, len } : null;
}
// vlak door twee lijnen (op wand en schijf): elke lijn telt even zwaar, per lijn de uiteinden van zijn rechte
function planeFrom(lines) {
  const P = []; for (const { p, line } of lines) { const a = line.inl.map(q => -line.ny * q[0] + line.nx * q[1]), lo = Math.min(...a), hi = Math.max(...a); for (const s of [lo, (lo + hi) / 2, hi]) P.push(apply(p, [line.nx * line.c - line.ny * s, line.ny * line.c + line.nx * s, 0])); }
  const c = [0, 1, 2].map(k => P.reduce((s, q) => s + q[k], 0) / P.length), A = [0, 0, 0, 0, 0, 0]; for (const q of P) { const d = q.map((v, k) => v - c[k]); A[0] += d[0] * d[0]; A[1] += d[0] * d[1]; A[2] += d[0] * d[2]; A[3] += d[1] * d[1]; A[4] += d[1] * d[2]; A[5] += d[2] * d[2]; }
  // kleinste eigenvector: omgekeerde iteratie met een kleine verschuiving
  let n = [0.577, 0.577, 0.577]; const e = 1e-7 * (A[0] + A[3] + A[5]), a = A[0] + e, b = A[1], d = A[2], f = A[3] + e, g = A[4], h = A[5] + e; for (let k = 0; k < 40; k++) { const c00 = f * h - g * g, c01 = d * g - b * h, c02 = b * g - d * f, c11 = a * h - d * d, c12 = b * d - a * g, c22 = a * f - b * b; const m = [c00 * n[0] + c01 * n[1] + c02 * n[2], c01 * n[0] + c11 * n[1] + c12 * n[2], c02 * n[0] + c12 * n[1] + c22 * n[2]], l = Math.hypot(...m) || 1; n = m.map(v => v / l); }
  const k = dot(n, c); return { n, d: k, err: Math.max(...P.map(q => Math.abs(dot(n, q) - k))) };
}
// Ligt dit punt van een blad op blanco papier, minstens m mm van een merkteken? Een brede lijn die half over zwart loopt, ligt scheef.
function blank(on, x, y, m) {
  if (on === 'wall') return !WALL_MARKS.some(q => Math.abs(x - q[0]) < WALL.size / 2 + m && Math.abs(y - q[1]) < WALL.size / 2 + m);
  const st = 2 * Math.PI / DISC.count, a = Math.atan2(y, x), da = a - Math.round(a / st) * st, r = Math.hypot(x, y), h = DISC.size / 2 + m; return Math.abs(r * Math.cos(da) - DISC.ring) > h || Math.abs(r * Math.sin(da)) > h;
}
const WALL_MARKS = MARKERS.filter(m => m.on === 'wall').map(m => [(m.c[0][0] + m.c[2][0]) / 2, (m.c[0][1] + m.c[2][1]) / 2]);
// Eén beeld: pieken + standen → punten op het model, in schijfcoördinaten (mm). Geeft ook waarom een beeld niet meetelt.
export function triangulate(K, disc, wall, peaks, { maxErr = 0.6, minAngle = 12, top = 75 } = {}) {
  const n = peaks.length / 4, rays = new Array(n), onWall = [], onDisc = [], mm = p => p.t[2] / K.f;
  for (let i = 0; i < n; i++) {
    const r = ray(K, peaks[i * 4], peaks[i * 4 + 1]), half = 0.5 * peaks[i * 4 + 3]; rays[i] = r;
    const a = hitSheet(wall, r); if (a && Math.abs(a[0]) < WALL.width / 2 - 1 && a[1] > 2 && a[1] < WALL.height - 1) onWall.push([a[0], a[1], i, blank('wall', a[0], a[1], half * mm(wall))]);
    const b = hitSheet(disc, r); if (b && Math.hypot(b[0], b[1]) < DISC.radius - 1) onDisc.push([b[0], b[1], i, blank('disc', b[0], b[1], half * mm(disc))]);
  }
  // een echte lijn is dicht bezet met pieken, al is het maar over een paar stukken; losse ruis op een rij (te veel licht) niet:
  // dan telt het beeld niet mee. need = hoeveel mm er minstens dicht bezet moet zijn
  const solid = (l, p, need) => { if (!l) return false; const bins = new Map(); for (const q of l.inl) { const k = Math.floor((-l.ny * q[0] + l.nx * q[1]) / 2); bins.set(k, (bins.get(k) ?? 0) + 1); } let full = 0; for (const c of bins.values()) if (c >= 1 / mm(p)) full++; return 2 * full >= need && full >= 0.5 * bins.size; };
  // eerst alleen op blanco papier zoeken, lukt dat niet dan ook over de merktekens heen
  const find = (pts, p, tol, len, need, through) => { for (const list of [pts.filter(q => q[3]), pts]) { const l = ransacLine(list, tol, len, through); if (solid(l, p, need)) return l; } return null; };
  const lw = find(onWall, wall, 0.35, 18, 12); if (!lw) return { why: 'wand', points: [] };
  // de lijn op de wand wijst aan waar de lijn de schijf raakt: alleen een lijn door dat punt is van dezelfde laser (een recht stuk
  // over een vlak model lijkt er ook op)
  const foot = t => unapply(disc, apply(wall, [lw.nx * lw.c - lw.ny * t, lw.ny * lw.c + lw.nx * t, 0])), f0 = foot(0), f1 = foot(1), ft = -f0[2] / (f1[2] - f0[2]), Q = [f0[0] + ft * (f1[0] - f0[0]), f0[1] + ft * (f1[1] - f0[1])];
  const ld = find(onDisc, disc, 0.6, 12, 8, Q.every(Number.isFinite) ? Q : null); if (!ld) return { why: 'schijf', points: [] };
  const pl = planeFrom([{ p: wall, line: lw }, { p: disc, line: ld }]); if (pl.err > maxErr) return { why: 'vlak', err: pl.err, points: [] };
  const used = new Set([...lw.inl, ...ld.inl].map(p => p[2])), cam = unapply(disc, [0, 0, 0]), nd = [0, 1, 2].map(k => disc.R[k] * pl.n[0] + disc.R[3 + k] * pl.n[1] + disc.R[6 + k] * pl.n[2]), s0 = Math.sin(minAngle * Math.PI / 180), points = []; let ang = 0;
  for (let i = 0; i < n; i++) {
    if (used.has(i)) continue; const r = rays[i], q = dot(pl.n, r), s = Math.abs(q) / Math.hypot(...r); if (s < s0) continue; const t = pl.d / q; if (!(t > 0)) continue;
    const X = unapply(disc, [r[0] * t, r[1] * t, r[2] * t]); if (X[2] < 0.6 || X[2] > top || Math.hypot(X[0], X[1]) > DISC.free + 4) continue; points.push([X[0], X[1], X[2], s, peaks[i * 4 + 2], i]); ang += s;
  }
  const ws = lw.inl.map(q => peaks[q[2] * 4 + 3]).sort((a, b) => a - b), width = Math.max(0.4, (ws[ws.length >> 1] - 2.9) * mm(wall) * Math.abs(lw.nx) / 1.23); // zichtbare breedte van de lijn op de wandkaart in mm (onscherpte en overstraling eraf, geijkt op de nabootsing)
  return { points, cam, width, lines: { wall: lw, disc: ld }, normal: nd, off: Math.abs(dot(pl.n, disc.t) - pl.d) / (Math.hypot(nd[0], nd[1]) || 1), err: pl.err, angle: points.length ? Math.asin(Math.min(1, ang / points.length)) * 180 / Math.PI : 0 };
}
