// Rij-logica voor de tandopstelling: boog als polylijn in het boogvlak, elementen langs de boog schuiven,
// aansluiten (approximale contacten) en herschikken terwijl er één element of een groep wordt versleept.
// Werkt op three.js-objecten (elementen) in wereldcoördinaten van hun groep; frame = { O, X, Y, N }.
import * as THREE from 'three';
import { contactsFor } from './contacts.js';
import { weld } from './mesh.js';
import { signedDistanceTo } from './gingiva.js';

const _v = new THREE.Vector3(), _q = new THREE.Quaternion();

export class ArchRow {
  // curve: t ∈ [-1, 1] → [x, y] in het frame (x = patiënt-links, y = anterior); t = 0 = middellijn
  constructor(frame, curve, samples = 600) {
    this.frame = frame;
    this.pts = []; this.cum = [0];
    for (let i = 0; i <= samples; i++) this.pts.push(curve(-1 + 2 * i / samples));
    for (let i = 1; i <= samples; i++) this.cum.push(this.cum[i - 1] + Math.hypot(this.pts[i][0] - this.pts[i - 1][0], this.pts[i][1] - this.pts[i - 1][1]));
    this.mid = this.cum[samples / 2];
    this.length = this.cum[samples];
  }
  // booglengte (0 = middellijn) → punt, raaklijn (richting van t = -1 naar t = +1) en buitenwaartse normaal
  at(s) {
    const c = this.cum, n = c.length - 1, a = Math.max(0, Math.min(c[n], s + this.mid));
    let lo = 1, hi = n; while (lo < hi) { const m = (lo + hi) >> 1; if (c[m] < a) lo = m + 1; else hi = m; }
    const i = Math.max(1, lo), t = (a - c[i - 1]) / ((c[i] - c[i - 1]) || 1), A = this.pts[i - 1], B = this.pts[i];
    let tx = B[0] - A[0], ty = B[1] - A[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    // extrapolatie voorbij de uiteinden (langs de laatste raaklijn)
    const over = s + this.mid - a;
    const p = [A[0] + t * (B[0] - A[0]) + tx * over, A[1] + t * (B[1] - A[1]) + ty * over];
    // buitenwaarts = weg van het boogcentrum (achter het midden)
    let nx = ty, ny = -tx;
    const cy = this.pts[n >> 1][1] - 30;
    if ((p[0]) * nx + (p[1] - cy) * ny < 0) { nx = -nx; ny = -ny; }
    return { p, t: [tx, ty], n: [nx, ny] };
  }
  // 2D-punt → { s, d } (d = afstand buitenwaarts van de boog)
  project(x, y) {
    let best = Infinity, bi = 1, bt = 0;
    for (let i = 1; i < this.pts.length; i++) {
      const A = this.pts[i - 1], B = this.pts[i], dx = B[0] - A[0], dy = B[1] - A[1], L = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((x - A[0]) * dx + (y - A[1]) * dy) / L));
      const d = (A[0] + t * dx - x) ** 2 + (A[1] + t * dy - y) ** 2;
      if (d < best) { best = d; bi = i; bt = t; }
    }
    const s = this.cum[bi - 1] + bt * (this.cum[bi] - this.cum[bi - 1]) - this.mid;
    const f = this.at(s);
    return { s, d: (x - f.p[0]) * f.n[0] + (y - f.p[1]) * f.n[1] };
  }
  to2D(w) { const f = this.frame, d = [w[0] - f.O[0], w[1] - f.O[1], w[2] - f.O[2]]; return [d[0] * f.X[0] + d[1] * f.X[1] + d[2] * f.X[2], d[0] * f.Y[0] + d[1] * f.Y[1] + d[2] * f.Y[2], d[0] * f.N[0] + d[1] * f.N[1] + d[2] * f.N[2]]; }
  to3D(x, y, h) { const f = this.frame; return [0, 1, 2].map(i => f.O[i] + f.X[i] * x + f.Y[i] * y + f.N[i] * h); }
  angleOf(t) { return Math.atan2(t[1], t[0]); }
}

// Positie van een element in de rij (gebruikt de oorsprong = halsmidden).
export function rowState(row, obj) {
  const [x, y, h] = row.to2D(obj.position.toArray());
  return { ...row.project(x, y), h };
}

// Lokale steekproef van kroonpunten (boven 30 % van de hoogte) voor extenties langs de boog.
function samplePoints(obj) {
  const g = obj.geometry;
  if (g.userData.crownSample && g.userData.crownSampleVersion === g.userData.version) return g.userData.crownSample;
  const pos = g.getAttribute('position'), h = obj.userData.dims?.height ?? 8, out = [];
  const stride = Math.max(1, Math.floor(pos.count / 1500));
  for (let i = 0; i < pos.count; i += stride) if (pos.getY(i) > h * 0.3) out.push(pos.getX(i), pos.getY(i), pos.getZ(i));
  g.userData.crownSample = Float32Array.from(out); g.userData.crownSampleVersion = g.userData.version;
  return g.userData.crownSample;
}

// Mesiale/distale uitbreiding van de kroon langs de boog, t.o.v. de oorsprong (in mm booglengte).
export function extents(row, obj) {
  obj.updateMatrixWorld();
  const st = rowState(row, obj), f = row.at(st.s), T = row.frame, smp = samplePoints(obj);
  const t3 = [0, 1, 2].map(i => T.X[i] * f.t[0] + T.Y[i] * f.t[1]);
  const o = obj.position; let lo = Infinity, hi = -Infinity;
  const m = obj.matrix; // positie/rotatie/schaal t.o.v. de groep
  for (let i = 0; i < smp.length; i += 3) {
    _v.set(smp[i], smp[i + 1], smp[i + 2]).applyMatrix4(m);
    const d = (_v.x - o.x) * t3[0] + (_v.y - o.y) * t3[1] + (_v.z - o.z) * t3[2];
    if (d < lo) lo = d; if (d > hi) hi = d;
  }
  return { s: st.s, lo, hi, d: st.d, h: st.h };
}

// Element langs de boog naar booglengte s verplaatsen; afstand tot de boog (d) en hoogte blijven,
// de rotatie om de occlusale as volgt de raaklijn.
export function moveAlong(row, obj, s, d = null) {
  const st = rowState(row, obj), f0 = row.at(st.s), f1 = row.at(s), dd = d ?? st.d;
  const p = row.to3D(f1.p[0] + f1.n[0] * dd, f1.p[1] + f1.n[1] * dd, st.h);
  const da = row.angleOf(f1.t) - row.angleOf(f0.t);
  // v83: draaien om X × Y (de hoeken zijn in het X,Y-vlak gemeten). Het frame van de tegenkaak is gespiegeld (N omgekeerd,
  // X en Y gelijk): om N draaide een element van de tegenkaak bij elke verschuiving langs de boog de verkeerde kant op
  // (hoektand en molaren tot 12–17° verdraaid).
  if (Math.abs(da) > 1e-9) { const X = row.frame.X, Y = row.frame.Y; _q.setFromAxisAngle(_v.set(X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]).normalize(), da); obj.quaternion.premultiply(_q); }
  obj.position.set(...p); obj.updateMatrix(); obj.updateMatrixWorld();
}

/**
 * v83: elk element in het vlak (om X × Y) zo draaien dat zijn buccale as (lokale z) loodrecht op de boog staat, op de
 * plek waar het nu staat. Na veel kleine verschuivingen langs een boog uit 1-mm-stukjes (aansluiten, op de wal zetten,
 * middellijn) stond een hoektand soms tot 6° scheef; zo blijft de stand van het element los van de weg ernaartoe.
 * Alleen kleine afwijkingen (< maxDeg) worden rechtgezet. Geeft het aantal gedraaide elementen.
 * chord: loodrecht op de koorde tussen de mesiale en distale kant van het element op de boog (niet op de raaklijn in
 * het midden): een element staat op de boog tussen zijn contactpunten, en een golfje in de boog korter dan het element
 * draait het dan niet mee.
 */
export function alignToRow(row, items, { maxDeg = 15, chord = true } = {}) {
  const F = row.frame, ax = [F.X[1] * F.Y[2] - F.X[2] * F.Y[1], F.X[2] * F.Y[0] - F.X[0] * F.Y[2], F.X[0] * F.Y[1] - F.X[1] * F.Y[0]];
  let n = 0;
  for (const o of items) {
    o.updateMatrix(); const e = o.matrix.elements, z = [e[8], e[9], e[10]];
    const zx = z[0] * F.X[0] + z[1] * F.X[1] + z[2] * F.X[2], zy = z[0] * F.Y[0] + z[1] * F.Y[1] + z[2] * F.Y[2];
    if (Math.hypot(zx, zy) < 0.3) continue; // as staat (bijna) loodrecht op het vlak: niets te meten
    const st = rowState(row, o), f = row.at(st.s); let nx = f.n[0], ny = f.n[1];
    if (chord) {
      const e2 = extents(row, o), a = row.at(st.s + e2.lo).p, b = row.at(st.s + e2.hi).p;
      let cx = -(b[1] - a[1]), cy = b[0] - a[0]; const l = Math.hypot(cx, cy);
      if (l > 2 && e2.hi - e2.lo > 2) { if (cx * nx + cy * ny < 0) { cx = -cx; cy = -cy; } nx = cx / l; ny = cy / l; }
    }
    let d = Math.atan2(ny, nx) - Math.atan2(zy, zx); d = Math.atan2(Math.sin(d), Math.cos(d));
    if (Math.abs(d) < 1e-4 || Math.abs(d) > maxDeg * Math.PI / 180) continue;
    _q.setFromAxisAngle(_v.set(...ax).normalize(), d); o.quaternion.premultiply(_q); o.updateMatrix(); o.updateMatrixWorld(); n++;
  }
  return n;
}

// v84: wereldpunten van een element (elk stride-de hoekpunt)
const _fv = new THREE.Vector3();
function worldPts(o, stride = 3) {
  o.updateMatrixWorld();
  const p = o.geometry.getAttribute('position'), out = new Float32Array(Math.ceil(p.count / stride) * 3);
  let k = 0; for (let i = 0; i < p.count; i += stride) { _fv.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); out[k++] = _fv.x; out[k++] = _fv.y; out[k++] = _fv.z; }
  return out.subarray(0, k);
}
/**
 * v84: de front van de ene kaak t.o.v. die van de andere. Bij een volledige prothese raakt de front in centrische
 * occlusie niet (anders duwt hij de bovenprothese los): overbeet (verticale overlap van de snijranden) en overjet
 * (horizontaal, van de snijrand van boven tot het labiale vlak van onder) volgens het opstelconcept, 1–2 mm, met speling.
 * objs: elementen van de kaak die zich instelt (rij row, occlusale richting dir: naar de andere kaak); targets: alle
 * elementen van de andere kaak. upper: objs zijn van de bovenkaak (die staan labiaal). keepHorizontal: de horizontale
 * stand blijft (die komt van de wal, de lipsteun); anders eerst de overjet oj (snijtanden). Is er dan met overbeet ob
 * te weinig speling (clr), dan eerst minder overbeet (tot 0) en daarna horizontaal weg van de andere kaak, tot 3 mm.
 * measureOnly: alleen meten. Geeft per element { fdi, overlap, overjet, clearance, vert, hor }.
 */
export function frontRelation(objs, targets, dir, row, opts = {}) {
  const { ob = 1, oj = 1.5, clr = 0.3, keepHorizontal = false, upper = false, measureOnly = false } = opts;
  const clearance = opts.clearance ?? (o => contactsFor(o, targets, { max: 2.5, stride: 2, color: false }).min);
  const isAnt = o => { const t = (o.userData?.fdi ?? 0) % 10; return t >= 1 && t <= 3; };
  const ants = objs.filter(isAnt), tAnts = targets.filter(isAnt), out = [];
  if (!ants.length || !tAnts.length) return out;
  const F = row.frame, d = dir.clone().normalize();
  const ext = new Map(); for (const o of [...ants, ...tAnts]) ext.set(o, extents(row, o));
  const overl = (a, b) => Math.min(a.s + a.hi, b.s + b.hi) - Math.max(a.s + a.lo, b.s + b.lo);
  // de elementen van de andere kaak die (langs de boog) met dit element overlappen
  const partners = A => {
    const e = ext.get(A), r = tAnts.filter(t => overl(e, ext.get(t)) > 0.5);
    return r.length ? r : [tAnts.reduce((b, t) => (Math.abs(ext.get(t).s - e.s) < Math.abs(ext.get(b).s - e.s) ? t : b))];
  };
  const n3At = A => { const f = row.at(rowState(row, A).s); return new THREE.Vector3(F.X[0] * f.n[0] + F.Y[0] * f.n[1], F.X[1] * f.n[0] + F.Y[1] * f.n[1], F.X[2] * f.n[0] + F.Y[2] * f.n[1]).normalize(); };
  const measure = (A, Ts, n3) => {
    const pa = worldPts(A), H = (P, i) => P[i] * d.x + P[i + 1] * d.y + P[i + 2] * d.z, L = (P, i) => P[i] * n3.x + P[i + 1] * n3.y + P[i + 2] * n3.z;
    let tipA = -Infinity; for (let i = 0; i < pa.length; i += 3) tipA = Math.max(tipA, H(pa, i));
    let labA = -Infinity; for (let i = 0; i < pa.length; i += 3) if (H(pa, i) >= tipA - 2) labA = Math.max(labA, L(pa, i));
    const PT = Ts.map(t => worldPts(t));
    let tipT = Infinity; for (const P of PT) for (let i = 0; i < P.length; i += 3) tipT = Math.min(tipT, H(P, i));
    let labT = -Infinity; for (const P of PT) for (let i = 0; i < P.length; i += 3) if (H(P, i) <= tipT + 1) labT = Math.max(labT, L(P, i));
    return { overlap: tipA - tipT, overjet: upper ? labA - labT : labT - labA };
  };
  const move = (A, v, amt) => { if (!amt) return; A.position.addScaledVector(v, amt); A.updateMatrix(); A.updateMatrixWorld(); };
  for (const A of ants) {
    const Ts = partners(A), n3 = n3At(A), away = n3.clone().multiplyScalar(upper ? 1 : -1);
    let m = measure(A, Ts, n3), c, vert = 0, hor = 0;
    if (!measureOnly) {
      // de overjet alleen voor de snijtanden: bij de hoektand is 'de snijrand van boven' niet eenduidig (die staat
      // tussen de laterale snijtand en de hoektand van de andere kaak); die houdt zijn plek op de boog
      if (!keepHorizontal && A.userData.fdi % 10 <= 2) { move(A, away, oj - m.overjet); m = measure(A, Ts, n3); }
      move(A, d, ob - m.overlap);
      c = clearance(A);
      // te weinig speling: eerst minder overbeet (bij een volledige prothese liever een vlakke incisale geleiding), dan
      // pas horizontaal (de overjet bepaalt de lipsteun). v87: de overbeet eerst tot de helft, dan hooguit 1 mm meer
      // overjet, dan pas de rest van de overbeet. Sloot de bovenfront (onderkaak ontworpen), dan bleef er anders
      // 0,1–0,2 mm overbeet over: de snijrand van een bovensnijtand is dikker dan die van een ondersnijtand. Met wallen
      // blijft de horizontale stand van de wal zo lang mogelijk staan (eerst de hele overbeet).
      const steps = keepHorizontal ? [['v', Math.max(0, ob)], ['h', 3]] : [['v', Math.max(0, ob) / 2], ['h', 1], ['v', Math.max(0, ob) / 2], ['h', 2]];
      for (const [kind, lim] of steps) {
        if (!(c < clr)) break;
        const v = kind === 'v' ? d.clone().negate() : away;
        if (!(lim > 0)) continue;
        // kleinste stap met genoeg speling (binair zoeken); lukt het binnen de grens niet, dan de hele grens
        move(A, v, lim); const cl = clearance(A); move(A, v, -lim);
        let step = lim;
        if (cl >= clr) { let lo = 0, hi = lim; for (let k = 0; k < 8; k++) { const mid = (lo + hi) / 2; move(A, v, mid); const cm = clearance(A); move(A, v, -mid); if (cm >= clr) hi = mid; else lo = mid; } step = hi; }
        move(A, v, step); c = clearance(A);
        if (kind === 'v') vert += step; else hor += step;
      }
      // na een horizontale stap: overbeet terug zolang de speling blijft. Minder overbeet helpt alleen bij een schuin
      // palatinaal vlak; bij een steil vlak (of een stompe snijrand) gaf het niets en bleef de overbeet onnodig weg.
      if (vert > 0 && hor > 0 && c >= clr) {
        let back = 0;
        move(A, d, vert); const cv = clearance(A); move(A, d, -vert);
        if (cv >= clr) back = vert;
        else { let lo = 0, hi = vert; for (let k = 0; k < 8; k++) { const mid = (lo + hi) / 2; move(A, d, mid); const cm = clearance(A); move(A, d, -mid); if (cm >= clr) lo = mid; else hi = mid; } back = lo; }
        if (back > 0) { move(A, d, back); vert -= back; c = clearance(A); }
      }
      m = measure(A, Ts, n3);
    } else c = clearance(A);
    out.push({ fdi: A.userData.fdi, overlap: m.overlap, overjet: m.overjet, clearance: c, vert, hor });
  }
  return out;
}

// Rij-indeling (aansluiten). items: objecten van één kaak. fixed: Set van objecten die blijven staan.
// float: object dat de gebruiker vasthoudt — het krijgt een plek in de volgorde, maar wordt niet verplaatst.
// Zonder fixed: contact tussen de twee middelste elementen ligt op de middellijn (s = midShift).
// Geeft per object de doel-s terug.
export function packRow(row, items, { fixed = new Set(), float = null, gap = 0, midShift = 0 } = {}) {
  const info = items.map(o => ({ o, ...extents(row, o) }));
  info.sort((a, b) => a.s - b.s);
  const target = new Map(), n = info.length;
  if (!n) return target;
  const fixedIdx = info.map((x, i) => fixed.has(x.o) ? i : -1).filter(i => i >= 0);
  let s;
  if (fixedIdx.length) {
    const a = Math.min(...fixedIdx), b = Math.max(...fixedIdx);
    for (let i = a; i <= b; i++) target.set(info[i].o, info[i].s);
    s = info[a].s + info[a].lo; for (let i = a - 1; i >= 0; i--) { const c = s - gap - info[i].hi; target.set(info[i].o, c); s = c + info[i].lo; }
    s = info[b].s + info[b].hi; for (let i = b + 1; i < n; i++) { const c = s + gap - info[i].lo; target.set(info[i].o, c); s = c + info[i].hi; }
  } else {
    // splitsing: eerste element met s ≥ midShift (rechts van de middellijn in booglengte)
    let k = info.findIndex(x => x.s >= midShift); if (k < 0) k = n;
    // als alle elementen aan één kant staan, sluit aan op de middellijn
    s = midShift + gap / 2; for (let i = k; i < n; i++) { const c = s - info[i].lo; target.set(info[i].o, c); s = c + info[i].hi + gap; }
    s = midShift - gap / 2; for (let i = k - 1; i >= 0; i--) { const c = s - info[i].hi; target.set(info[i].o, c); s = c + info[i].lo - gap; }
  }
  for (const [o, ts] of target) if (o !== float && !fixed.has(o)) moveAlong(row, o, ts);
  // Nameting per contact (de boog is gebogen; extenties langs één raaklijn zijn een benadering):
  // de werkelijke spleet tussen buren meten in de richting van hun middens en bijschuiven, vanaf het anker naar buiten.
  // het vastgehouden element doet niet mee aan de nameting; over zijn plek heen wordt zijn breedte als ruimte aangehouden
  const fi = float ? info.findIndex(x => x.o === float) : -1, fw = fi >= 0 ? info[fi].hi - info[fi].lo + 2 * gap : 0;
  const seq = info.filter(x => x.o !== float).map(x => x.o), m = seq.length;
  const across = i => fi >= 0 && info.findIndex(x => x.o === seq[i]) < fi && info.findIndex(x => x.o === seq[i + 1]) > fi; // tussen seq[i] en seq[i+1]
  const want = i => gap + (across(i) ? fw : 0);
  const movable = o => !fixed.has(o);
  const shift = (o, ds) => { if (movable(o) && Math.abs(ds) > 1e-4) moveAlong(row, o, rowState(row, o).s + ds); };
  const seqFixed = seq.map((o, i) => fixed.has(o) ? i : -1).filter(i => i >= 0);
  for (let it = 0; it < 3 && m > 1; it++) {
    let a, b;
    if (seqFixed.length) { a = Math.min(...seqFixed); b = Math.max(...seqFixed); }
    else {
      const sNow = seq.map(o => rowState(row, o).s);
      let k = sNow.findIndex(v => v >= midShift); if (k < 0) k = m;
      if (k > 0 && k < m) { const g = gapBetween(row, seq[k - 1], seq[k]) - want(k - 1); shift(seq[k - 1], g / 2); shift(seq[k], -g / 2); }
      a = k - 1; b = k;
    }
    for (let i = b + 1; i < m; i++) { const g = gapBetween(row, seq[i - 1], seq[i]) - want(i - 1); for (let j = i; j < m; j++) shift(seq[j], -g); }
    for (let i = a - 1; i >= 0; i--) { const g = gapBetween(row, seq[i], seq[i + 1]) - want(i); for (let j = i; j >= 0; j--) shift(seq[j], g); }
  }
  return target;
}

// Werkelijke spleet tussen twee buren (negatief = overlap), gemeten langs de lijn tussen hun middens in het boogvlak.
export function gapBetween(row, A, B) {
  const T = row.frame, N = new THREE.Vector3(...T.N);
  const ca = A.position.clone(), cb = B.position.clone();
  const dir = cb.clone().sub(ca); dir.addScaledVector(N, -dir.dot(N)); const L = dir.length(); if (L < 1e-6) return 0; dir.multiplyScalar(1 / L);
  let maxA = -Infinity, minB = Infinity;
  const sa = samplePoints(A), sb = samplePoints(B);
  for (let i = 0; i < sa.length; i += 3) { _v.set(sa[i], sa[i + 1], sa[i + 2]).applyMatrix4(A.matrix); const d = _v.sub(ca).dot(dir); if (d > maxA) maxA = d; }
  for (let i = 0; i < sb.length; i += 3) { _v.set(sb[i], sb[i + 1], sb[i + 2]).applyMatrix4(B.matrix); const d = _v.sub(ca).dot(dir); if (d < minB) minB = d; }
  return minB - maxA;
}

// Groepen voor selectie: front 3–3 of de zijdelingse delen per kwadrant.
export function groupOf(fdi, all) {
  const q = Math.floor(fdi / 10), t = fdi % 10, upper = q <= 2;
  if (t <= 3) return all.filter(f => (Math.floor(f / 10) <= 2) === upper && f % 10 <= 3);
  return all.filter(f => Math.floor(f / 10) === q && f % 10 >= 4);
}

// Morph: schaal per element in lokale assen (x = mesiodistaal, y = hoogte, z = buccolinguaal), rond de hals.
export function morph(obj, fx, fy = fx, fz = fx, limits = [0.6, 1.6]) {
  const c = v => Math.max(limits[0], Math.min(limits[1], v));
  obj.scale.set(c(obj.scale.x * fx), c(obj.scale.y * fy), c(obj.scale.z * fz));
  obj.updateMatrix(); obj.updateMatrixWorld();
}

// Draaien om een lokale as (x = torque, y = om de lengteas, z = angulatie/tip), in graden.
export function rotateLocal(obj, axis, deg) {
  const a = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }[axis];
  obj.quaternion.multiply(_q.setFromAxisAngle(_v.set(...a), deg * Math.PI / 180));
  obj.updateMatrix(); obj.updateMatrixWorld();
}

// ---------- v78: approximale contacten met de echte kronen, voor alle tandvormen ----------
// De opstelling legt elementen langs de boog op hun mesiodistale breedte; op een gebogen boog en met de echte
// kroonvorm drongen buren tot 1 mm in elkaar (15↔16), en losse elementen pasten dan niet zonder slijpen in de
// sockets. Hier wordt per paar de werkelijke kleinste afstand tussen de kronen gemeten (getekend: negatief =
// indringing) en schuift het element (met alles distaal ervan) langs de boog tot die gelijk is aan −overlap:
// een kleine contactvlakte (na het samenvoegen geen spleet en geen punt-contact), geen diepe overlap.
const CONTACT = new WeakMap();
function contactData(obj) {
  const soup = obj.userData?.soup; if (!soup) return null;
  let c = CONTACT.get(soup); if (c) return c;
  const m = weld(soup, 1e-5), P = m.positions, pts = [];
  for (let i = 0; i < P.length; i += 3) if (P[i + 1] > 0.2) pts.push(P[i], P[i + 1], P[i + 2]); // kroon: lokaal boven de hals
  // v84: ook alle punten (met hals en wortelstift): losse elementen in sockets mogen elkaar nergens raken; in het smalle
  // onderfront kwamen de halzen van buren 0,1 mm in elkaar terwijl de kronen 0,02 mm vrij stonden
  c = { sd: signedDistanceTo(soup), pts: Float32Array.from(pts), ptsAll: Float32Array.from(P) };
  CONTACT.set(soup, c); return c;
}
const _ma = new THREE.Matrix4(), _mi = new THREE.Matrix4();
/**
 * v78: kroonpunten die toch wegvallen tellen niet mee voor het contact — bij een prothese over een steg wordt het
 * element ingekort waar de steg zit (soms tot halverwege de kroon); het contact moet dan op het deel dat overblijft.
 * exclude = { sd: getekende afstand tot de uitsparing (negatief erin, met .box), world: matrixWorld van de groep, margin }.
 * margin: punten met een afstand tot de uitsparing kleiner dan margin vallen weg (contactPack: 0,05 bij overlap; bij
 * speling geen masker). Het masker hangt van de stand af: contactPack maakt het per element opnieuw als het verschoven is.
 * Geeft per element een masker (1 = overslaan); elementen zonder weggevallen punten ontbreken.
 */
export function contactMasks(items, exclude, all = false) {
  const out = new Map(); if (!exclude?.sd) return out;
  const W = exclude.world ?? new THREE.Matrix4(), M = new THREE.Matrix4(), [lo, hi] = exclude.sd.box, mg = exclude.margin ?? 0;
  for (const o of items) {
    const c = contactData(o); if (!c) continue;
    o.updateMatrix(); M.multiplyMatrices(W, o.matrix);
    const e = M.elements, s = all ? c.ptsAll : c.pts, mask = new Uint8Array(s.length / 3); let any = 0;
    for (let i = 0, j = 0; i < s.length; i += 3, j++) {
      const x = e[0] * s[i] + e[4] * s[i + 1] + e[8] * s[i + 2] + e[12], y = e[1] * s[i] + e[5] * s[i + 1] + e[9] * s[i + 2] + e[13], z = e[2] * s[i] + e[6] * s[i + 1] + e[10] * s[i + 2] + e[14];
      if (x < lo[0] - mg || y < lo[1] - mg || z < lo[2] - mg || x > hi[0] + mg || y > hi[1] + mg || z > hi[2] + mg) continue;
      if (exclude.sd(x, y, z) < mg) { mask[j] = 1; any++; }
    }
    if (any) out.set(o, mask);
  }
  return out;
}
/** Kleinste getekende afstand tussen de kronen van A en B (mm; negatief = indringing; Infinity = verder dan bound). */
export function crownDistance(A, B, bound = 6, masks = null, all = false) {
  A.updateMatrix(); B.updateMatrix();
  let best = Infinity;
  for (const [P, Q] of [[A, B], [B, A]]) {
    const cp = contactData(P), cq = contactData(Q); if (!cp || !cq) return Infinity;
    _mi.copy(Q.matrix).invert(); _ma.multiplyMatrices(_mi, P.matrix);
    const e = _ma.elements, [lo, hi] = cq.sd.box, s = all ? cp.ptsAll : cp.pts, b = Math.min(bound, best === Infinity ? bound : Math.max(0.5, best + 0.5)), mk = masks?.get(P);
    for (let i = 0; i < s.length; i += 3) {
      if (mk && mk[i / 3]) continue;
      const x = e[0] * s[i] + e[4] * s[i + 1] + e[8] * s[i + 2] + e[12], y = e[1] * s[i] + e[5] * s[i + 1] + e[9] * s[i + 2] + e[13], z = e[2] * s[i] + e[6] * s[i + 1] + e[10] * s[i + 2] + e[14];
      if (x < lo[0] - b || y < lo[1] - b || z < lo[2] - b || x > hi[0] + b || y > hi[1] + b || z > hi[2] + b) continue;
      const d = cq.sd(x, y, z, b); if (d < best) best = d;
    }
  }
  return best;
}
/**
 * Aansluiten op de echte kronen. items: elementen van één kaak (three-objecten met userData.soup, lokaal: y = lengteas).
 * Vanaf de middellijn naar buiten; het middelste paar schuift symmetrisch. Geeft { pairs: [{ a, b, before, after }] }.
 * overlap: gewenste indringing in het contactpunt (mm). due(): true = even de beurt teruggeven (async-variant via onPair).
 */
export function contactPack(row, items, { overlap = 0.05, midShift = 0, maxIter = 10, tol = 0.015, maxShift = 3, exclude = null } = {}) {
  const info = items.map(o => ({ o, s: rowState(row, o).s })).sort((a, b) => a.s - b.s), n = info.length, out = { pairs: [] };
  if (n < 2) return out;
  // v84: het masker hangt van de stand af (de uitsparing ligt vast, het element schuift): per element opnieuw als het
  // verschoven is. Eén masker vooraf liet een contactpunt meetellen dat na het verschuiven in de uitsparing lag; het
  // uitsnijden nam het contact dan weg (tandboog in drie delen, 0,1 mm spleet bij 33/34 en 43/44).
  const maskCache = new Map(), keyOf = o => `${o.position.x.toFixed(4)},${o.position.y.toFixed(4)},${o.position.z.toFixed(4)},${o.quaternion.x.toFixed(5)},${o.quaternion.y.toFixed(5)},${o.quaternion.z.toFixed(5)}`;
  // Met overlap (monoblock) telt alleen wat het uitsnijden zeker overleeft (0,05 mm buiten de uitsparing): daar moet het
  // contact liggen. Met speling (losse elementen in sockets): de speling tussen wat overblijft (masker −0,03), maar
  // daarnaast nergens in elkaar, ook niet met hals en wortelstift of in de uitsparing: elk element wordt apart
  // ingekort, en staken twee buren daar in elkaar, dan lagen hun snijvlakken op elkaar (73 snijdende paren).
  const gapMode = overlap <= 0, exM = exclude ? { ...exclude, margin: exclude.margin ?? (gapMode ? -0.03 : 0.05) } : null;
  const maskOf = o => { const k = keyOf(o); let c = maskCache.get(o); if (!c || c.k !== k) { c = { k, m: contactMasks([o], exM).get(o) ?? null }; maskCache.set(o, c); } return c.m; };
  const masked = (a, b) => { const mm = new Map(); for (const o of [a, b]) { const m = maskOf(o); if (m) mm.set(o, m); } return crownDistance(a, b, 6, mm); };
  const crownDistance_ = !gapMode ? (exM ? masked : (a, b) => crownDistance(a, b, 6, null))
    : (a, b) => Math.min(exM ? masked(a, b) : crownDistance(a, b, 6, null), crownDistance(a, b, 6, null, true) + target - 0.005);
  let k = info.findIndex(x => x.s >= midShift); if (k < 0) k = n;
  const target = -overlap;
  const shift = (from, dir, ds) => { for (let j = from; dir > 0 ? j < n : j >= 0; j += dir) moveAlong(row, info[j].o, rowState(row, info[j].o).s + ds); };
  const fdi = o => o.userData?.fdi;
  // één paar oplossen: f(ds) = afstand na verschuiven; secant met begrenzing
  const solve = (a, b, apply) => {
    const before = crownDistance_(a, b); let d = before, total = 0;
    if (!Number.isFinite(d)) { out.pairs.push({ a: fdi(a), b: fdi(b), before, after: d }); return; }
    let prevDs = null, prevD = null; const seen = [[0, d]];
    for (let it = 0; it < maxIter && Math.abs(d - target) > tol; it++) {
      let ds = target - d; // eerste schatting: afstand verandert ± even hard als de verschuiving
      if (prevDs !== null && Math.abs(d - prevD) > 1e-4) ds = (target - d) * prevDs / (d - prevD); // secant
      ds = Math.max(-1.5, Math.min(1.5, ds));
      if (Math.abs(total + ds) > maxShift) break;
      apply(ds); total += ds; prevDs = ds; prevD = d; d = crownDistance_(a, b);
      if (!Number.isFinite(d)) { apply(-ds); total -= ds; d = prevD; break; }
      seen.push([total, d]);
    }
    // v84: springt de afstand (een knobbeltje dat bij 0,05 mm verschuiven vrijkomt: −0,015 → +0,13 mm), dan haalt de
    // secant de tolerantie niet en bleef de laatste stand staan, soms net in elkaar. Dan de beste stand aan de goede kant:
    // bij speling (sockets) niet in elkaar, bij overlap (monoblock) wel contact.
    if (Math.abs(d - target) > tol) {
      const ok = ([, x]) => (target > 0 ? x >= target - tol : x <= target + tol);
      const best = seen.filter(ok).sort((p, q) => Math.abs(p[1] - target) - Math.abs(q[1] - target))[0];
      if (best && !ok([total, d])) { apply(best[0] - total); total = best[0]; d = crownDistance_(a, b); }
    }
    out.pairs.push({ a: fdi(a), b: fdi(b), before, after: d, shift: total });
  };
  if (k > 0 && k < n) solve(info[k - 1].o, info[k].o, ds => { shift(k, +1, ds / 2); shift(k - 1, -1, -ds / 2); });
  for (let i = k + 1; i < n; i++) solve(info[i - 1].o, info[i].o, ds => shift(i, +1, ds));
  for (let i = k - 2; i >= 0; i--) solve(info[i + 1].o, info[i].o, ds => shift(i, -1, -ds));
  return out;
}

// Afstand (getekend, buitenwaarts +) van elk element tot de kam (polylijn [[x, y], …] in het boogvlak).
export function crestOffsets(row, items, crest) {
  const out = new Map(); if (!crest?.length) return out;
  for (const o of items) {
    const st = rowState(row, o), f = row.at(st.s), [x, y] = row.to2D(o.position.toArray());
    let best = Infinity, q = null;
    for (let i = 1; i < crest.length; i++) {
      const A = crest[i - 1], B = crest[i], dx = B[0] - A[0], dy = B[1] - A[1], L = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((x - A[0]) * dx + (y - A[1]) * dy) / L)), px = A[0] + t * dx, py = A[1] + t * dy, d = (x - px) ** 2 + (y - py) ** 2;
      if (d < best) { best = d; q = [px, py]; }
    }
    out.set(o, (x - q[0]) * f.n[0] + (y - q[1]) * f.n[1]);
  }
  return out;
}
// Na het aansluiten: elk element weer op zijn eigen afstand tot de kam (zoals opgesteld). Schuift een element langs
// de getrapte boog (front labiaal van de kam, zijdelings erop), dan kwam de eerste premolaar anders in de overgang
// naar de hoektand terecht (2,6 mm buccaal).
export function restoreCrestOffsets(row, items, crest, before) {
  const now = crestOffsets(row, items, crest); let moved = 0;
  for (const o of items) {
    const d0 = before.get(o), d1 = now.get(o); if (d0 == null || d1 == null || Math.abs(d0 - d1) < 0.02) continue;
    const st = rowState(row, o); moveAlong(row, o, st.s, st.d + (d0 - d1)); moved++;
  }
  return moved;
}
/** contactPack + elk element op zijn afstand tot de kam houden (twee rondes). */
export function contactPackOnCrest(row, items, crest, opts = {}) {
  const before = crestOffsets(row, items, crest);
  let rep = contactPack(row, items, opts);
  for (let r = 0; r < 2 && crest?.length; r++) { if (!restoreCrestOffsets(row, items, crest, before)) break; rep = contactPack(row, items, opts); }
  return rep;
}
