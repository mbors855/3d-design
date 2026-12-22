// v89: dunne vinnen van een product uit een weefselzijde halen.
// Bij het halen van de weefselzijde uit een gescande beetplaat of prothese (intaglio.js) komt een dun flapje van het
// product (pers- of slijprest, een uitlopende flensrand) met beide kanten mee: twee lagen van het oppervlak rug aan
// rug, 0,2–0,4 mm uit elkaar, die van de weefselzijde naar de weefselkant steken. Een werkstuk dat erop gebouwd
// wordt, krijgt daar snijdende driehoeken (de echte beetplaat V_binnenkant_wal: 456 paren in de monoblock, labiaal
// van de voorkam). Herkennen: de normalen van de scan wijzen het product in (zoals overal in het programma), dus vanaf
// een laag van zo'n vin raakt een straal langs de normaal binnen `gap` mm de andere laag, met een tegengestelde
// normaal. Een glad oppervlak, ook een diepe plooi of het kanaal voor een steg (v88, wanden ≥ 2,4 mm uit elkaar),
// doet dat niet. Weghalen: de vin plus `rings` ring facetten eromheen (punt en voet), losse oortjes, vlinders en een
// steil randje dat nog aan het oppervlak hangt (voet van een aangedrukt flapje). Het gat waar de vin stond wordt
// dichtgeritst (kleinste oppervlak) en volgt daarna de kromming van de scan eromheen (fairFill); aangevuld, dus paars.
// Een vin dwars op de scanrand laat een smalle inham achter: die gaat dicht, een brede inham blijft rand.
// De rest van de scan blijft precies gelijk (zelfde facetten in dezelfde volgorde).
import { weld, EdgeTable, boundaryLoops } from './mesh.js';
import { TriBVH } from './bvh.js';

/**
 * Facetten van dunne vinnen zoeken. soup: Float32Array (normalen het product in).
 * Geeft Uint8Array (1 = laag van een vin): elk facet waarvan een straal langs de normaal binnen gap mm een facet met
 * een tegengestelde normaal (cos < −opposite) raakt, en dat geraakte facet.
 */
export function findFins(soup, { gap = 0.45, opposite = 0.5, bvh = null } = {}) {
  const nf = soup.length / 9, mark = new Uint8Array(nf), N = new Float32Array(nf * 3), ok = new Uint8Array(nf);
  for (let f = 0; f < nf; f++) {
    const o = f * 9, ux = soup[o + 3] - soup[o], uy = soup[o + 4] - soup[o + 1], uz = soup[o + 5] - soup[o + 2], vx = soup[o + 6] - soup[o], vy = soup[o + 7] - soup[o + 1], vz = soup[o + 8] - soup[o + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz);
    if (l > 1e-12) { N[f * 3] = nx / l; N[f * 3 + 1] = ny / l; N[f * 3 + 2] = nz / l; ok[f] = 1; }
  }
  const T = bvh ?? new TriBVH(soup);
  for (let f = 0; f < nf; f++) {
    if (!ok[f]) continue;
    const o = f * 9, cx = (soup[o] + soup[o + 3] + soup[o + 6]) / 3, cy = (soup[o + 1] + soup[o + 4] + soup[o + 7]) / 3, cz = (soup[o + 2] + soup[o + 5] + soup[o + 8]) / 3;
    const nx = N[f * 3], ny = N[f * 3 + 1], nz = N[f * 3 + 2];
    // alle lagen binnen gap: een flapje dat in het oppervlak gedrukt is (de scan snijdt zichzelf), heeft er een
    // laag van het oppervlak tussen (zelfde richting); daar voorbij kijken
    let t0 = 1e-4;
    for (let k = 0; k < 4; k++) {
      const t = T.ray(cx, cy, cz, nx, ny, nz, t0, gap), g = T.face;
      if (!Number.isFinite(t) || g < 0) break;
      if (g !== f && ok[g] && nx * N[g * 3] + ny * N[g * 3 + 1] + nz * N[g * 3 + 2] < -opposite) { mark[f] = 1; mark[g] = 1; break; }
      t0 = t + 1e-4;
    }
  }
  return mark;
}

/**
 * Dunne vinnen weghalen (zie boven). designedFrom: eerste aangevulde (niet gescande) facet of null; de facetten
 * houden hun volgorde, de dichtgeritste gaten komen achteraan (aangevuld).
 * Geeft { soup, designedFrom, report: { fins, faces, filled, open, passes } } (fins = aantal vinnen, faces = weggehaalde
 * facetten, filled = dichtgeritste gaten, open = gaten aan de scanrand of te groot om dicht te ritsen).
 */
export function removeFins(soup, { gap = 0.45, opposite = 0.5, minFaces = 6, rings = 1, maxHoleEdges = 400, passes = 3, designedFrom = null } = {}) {
  const report = { fins: 0, faces: 0, filled: 0, open: 0, passes: 0 };
  let cur = soup, df = designedFrom;
  for (let pass = 0; pass < passes; pass++) {
    const r = finPass(cur, { gap, opposite, minFaces, rings, maxHoleEdges, designedFrom: df });
    if (!r) break;
    cur = r.soup; df = r.designedFrom; report.passes++;
    report.fins += r.fins; report.faces += r.faces; report.filled += r.filled; report.open += r.open;
  }
  return { soup: cur, designedFrom: report.passes ? df : designedFrom, report };
}

function finPass(soup, { gap, opposite, minFaces, rings, maxHoleEdges, designedFrom }) {
  const mesh = weld(soup, 1e-5), P = mesh.positions, I = mesh.indices, nf = I.length / 3, nv = P.length / 3;
  const mark = findFins(soup, { gap, opposite });
  let any = false; for (let f = 0; f < nf; f++) if (mark[f]) { any = true; break; }
  if (!any) return null;
  const T = new EdgeTable(mesh);
  // samenhangende stukken van gemarkeerde facetten (via gedeelde randen); te kleine stukken zijn ruis
  const parent = new Int32Array(nf).map((_, i) => i);
  const find = x => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  for (let e = 0; e < T.n; e++) if (T.count[e] === 2 && mark[T.f0[e]] && mark[T.f1[e]]) { const a = find(T.f0[e]), b = find(T.f1[e]); if (a !== b) parent[a] = b; }
  const size = new Map(); for (let f = 0; f < nf; f++) if (mark[f]) { const r = find(f); size.set(r, (size.get(r) ?? 0) + 1); }
  const drop = new Uint8Array(nf); let seeds = 0;
  for (let f = 0; f < nf; f++) if (mark[f] && size.get(find(f)) >= minFaces) { drop[f] = 1; seeds++; }
  if (!seeds) return null;
  // facetten per punt
  const vs = new Int32Array(nv + 1); for (let i = 0; i < I.length; i++) vs[I[i] + 1]++;
  for (let v = 0; v < nv; v++) vs[v + 1] += vs[v];
  const vf = new Int32Array(I.length), fill = vs.slice(0, nv); for (let i = 0; i < I.length; i++) vf[fill[I[i]]++] = (i / 3) | 0;
  const grow = () => { const add = []; for (let f = 0; f < nf; f++) if (drop[f]) for (let k = 0; k < 3; k++) { const v = I[f * 3 + k]; for (let j = vs[v]; j < vs[v + 1]; j++) if (!drop[vf[j]]) add.push(vf[j]); } for (const f of add) drop[f] = 1; return add.length; };
  for (let r = 0; r < rings; r++) grow();
  // de oorspronkelijke scanrand (een gat dat die raakt, blijft open)
  const onRim = new Uint8Array(nv); for (let e = 0; e < T.n; e++) if (T.count[e] === 1) { onRim[T.from[e]] = 1; onRim[T.to[e]] = 1; }
  // Per vin de richting van het oppervlak eromheen: oppervlaktegewogen normaal van de gehouden facetten tot 1,5 mm
  // (langs het oppervlak) van wat weggaat. Een flapje dat in het oppervlak gedrukt was, laat na het weghalen nog een
  // steil randje aan het oppervlak hangen (de voet: geen straal raakte daar de overkant); dat wordt hieronder afgepeld,
  // maar alleen binnen gap mm van de gevonden lagen (een steil frenulum of de plooi ernaast blijft staan).
  const fn = new Float64Array(nf * 3), farea = new Float64Array(nf);
  for (let f = 0; f < nf; f++) {
    const a = I[f * 3] * 3, b = I[f * 3 + 1] * 3, c = I[f * 3 + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z);
    farea[f] = l / 2; if (l > 0) { fn[f * 3] = x / l; fn[f * 3 + 1] = y / l; fn[f * 3 + 2] = z / l; }
  }
  const comp = new Int32Array(nf).fill(-1), refs = [];
  { const par = new Int32Array(nf).map((_, i) => i), fd = x => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
    for (let f = 0; f < nf; f++) if (drop[f]) for (let k = 0; k < 3; k++) { const v = I[f * 3 + k]; for (let j = vs[v]; j < vs[v + 1]; j++) if (drop[vf[j]]) { const a = fd(f), b = fd(vf[j]); if (a !== b) par[a] = b; } }
    const id = new Map(); for (let f = 0; f < nf; f++) if (drop[f]) { const r = fd(f); if (!id.has(r)) id.set(r, id.size); comp[f] = id.get(r); }
    // afstand langs de ribben vanaf de punten van elke vin (tot 1,5 mm), per vin apart
    const dist = new Float64Array(nv).fill(Infinity), owner = new Int32Array(nv).fill(-1), queue = [];
    for (let f = 0; f < nf; f++) if (drop[f]) for (let k = 0; k < 3; k++) { const v = I[f * 3 + k]; if (dist[v] > 0) { dist[v] = 0; owner[v] = comp[f]; queue.push(v); } }
    for (let qi = 0; qi < queue.length; qi++) {
      const v = queue[qi];
      for (let j = vs[v]; j < vs[v + 1]; j++) { const f = vf[j]; for (let k = 0; k < 3; k++) { const w = I[f * 3 + k], d = dist[v] + Math.hypot(P[w * 3] - P[v * 3], P[w * 3 + 1] - P[v * 3 + 1], P[w * 3 + 2] - P[v * 3 + 2]); if (d < dist[w] && d <= 1.5) { dist[w] = d; owner[w] = owner[v]; queue.push(w); } } }
    }
    for (let k = 0; k < id.size; k++) refs.push([0, 0, 0]);
    for (let f = 0; f < nf; f++) { if (drop[f]) continue; const o = owner[I[f * 3]]; if (o < 0 || !Number.isFinite(dist[I[f * 3 + 1]]) || !Number.isFinite(dist[I[f * 3 + 2]])) continue; for (let k = 0; k < 3; k++) refs[o][k] += fn[f * 3 + k] * farea[f]; }
    for (const r of refs) { const l = Math.hypot(r[0], r[1], r[2]); if (l > 0) for (let k = 0; k < 3; k++) r[k] /= l; } }
  const layerSoup = new Float32Array(seeds * 9); { let k = 0; for (let f = 0; f < nf; f++) if (mark[f] && size.get(find(f)) >= minFaces) layerSoup.set(soup.subarray(f * 9, f * 9 + 9), 9 * k++); }
  const layers = new TriBVH(layerSoup), closeToLayer = new Int8Array(nv); // 1 = binnen gap van een gevonden laag
  const nearLayer = v => { if (!closeToLayer[v]) closeToLayer[v] = layers.closest(P[v * 3], P[v * 3 + 1], P[v * 3 + 2], gap) <= gap ? 1 : -1; return closeToLayer[v] > 0; };
  // nieuwe rand opschonen: oortjes (≥ 2 randzijden), vlinders (punt met > 2 randribben) en steile facetten (> 60° van
  // het oppervlak rond de vin, vlak bij een gevonden laag) naast het weggehaalde deel, tot er niets meer verandert
  for (let it = 0; it < 12; it++) {
    const keep = []; for (let f = 0; f < nf; f++) if (!drop[f]) keep.push(f);
    const idx = new Uint32Array(keep.length * 3); keep.forEach((f, i) => { idx[i * 3] = I[f * 3]; idx[i * 3 + 1] = I[f * 3 + 1]; idx[i * 3 + 2] = I[f * 3 + 2]; });
    const E = new EdgeTable({ positions: P, indices: idx }), bc = new Int32Array(nv), side = new Int32Array(keep.length);
    for (let e = 0; e < E.n; e++) if (E.count[e] === 1) { bc[E.from[e]]++; bc[E.to[e]]++; side[E.f0[e]]++; }
    const near = new Int32Array(nv).fill(-1); for (let f = 0; f < nf; f++) if (drop[f]) for (let k = 0; k < 3; k++) near[I[f * 3 + k]] = comp[f];
    const add = [];
    keep.forEach((f, i) => {
      const a = I[f * 3], b = I[f * 3 + 1], c = I[f * 3 + 2], k = near[a] >= 0 ? near[a] : near[b] >= 0 ? near[b] : near[c];
      if (k < 0) return;
      const r = refs[k], steep = r && fn[f * 3] * r[0] + fn[f * 3 + 1] * r[1] + fn[f * 3 + 2] * r[2] < 0.5 && nearLayer(a) && nearLayer(b) && nearLayer(c);
      if (side[i] >= 2 || bc[a] > 2 || bc[b] > 2 || bc[c] > 2 || steep) add.push([f, k]);
    });
    if (!add.length) break;
    for (const [f, k] of add) { drop[f] = 1; comp[f] = k; }
  }
  // stukjes die los kwamen te liggen: alleen het grootste deel houden
  { const par = new Int32Array(nf).map((_, i) => i), fd = x => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
    for (let e = 0; e < T.n; e++) { const fs = T.count[e] === 2 ? [T.f0[e], T.f1[e]] : null; if (fs && !drop[fs[0]] && !drop[fs[1]]) { const a = fd(fs[0]), b = fd(fs[1]); if (a !== b) par[a] = b; } }
    const cnt = new Map(); for (let f = 0; f < nf; f++) if (!drop[f]) { const r = fd(f); cnt.set(r, (cnt.get(r) ?? 0) + 1); }
    let best = -1, bn = -1; for (const [r, c] of cnt) if (c > bn) { bn = c; best = r; }
    for (let f = 0; f < nf; f++) if (!drop[f] && fd(f) !== best) drop[f] = 1; }
  // aantal vinnen: samenhangende stukken van wat weggaat
  let fins = 0, faces = 0;
  { const par = new Int32Array(nf).map((_, i) => i), fd = x => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
    for (let f = 0; f < nf; f++) if (drop[f]) { faces++; for (let k = 0; k < 3; k++) { const v = I[f * 3 + k]; for (let j = vs[v]; j < vs[v + 1]; j++) if (drop[vf[j]]) { const a = fd(f), b = fd(vf[j]); if (a !== b) par[a] = b; } } }
    for (let f = 0; f < nf; f++) if (drop[f] && fd(f) === f) fins++; }
  // gaten waar een vin stond dichtritsen; aan de scanrand alleen een smalle inham (zie onder)
  const keep = []; for (let f = 0; f < nf; f++) if (!drop[f]) keep.push(f);
  const idx = new Uint32Array(keep.length * 3); keep.forEach((f, i) => { idx[i * 3] = I[f * 3]; idx[i * 3 + 1] = I[f * 3 + 1]; idx[i * 3 + 2] = I[f * 3 + 2]; });
  const km = { positions: P, indices: idx }, E = new EdgeTable(km);
  const near = new Uint8Array(nv); for (let f = 0; f < nf; f++) if (drop[f]) for (let k = 0; k < 3; k++) near[I[f * 3 + k]] = 1;
  const edgeKey = (a, b) => a < b ? a * nv + b : b * nv + a, has = new Set();
  for (let e = 0; e < E.n; e++) has.add(edgeKey(E.from[e], E.to[e]));
  const added = [];
  let filled = 0, open = 0;
  // gehouden facetten per punt (voor de omgeving van een gat)
  const keptOf = v => { const r = []; for (let j = vs[v]; j < vs[v + 1]; j++) if (!drop[vf[j]]) r.push(vf[j]); return r; };
  const zip = poly => { // rand a→b bestaat; de vulling gebruikt b→a (zoals fillHoles)
    const rev = poly.slice().reverse(), tris = poly.length <= maxHoleEdges ? fillLoop(P, rev, (a, b) => has.has(edgeKey(a, b))) : null;
    if (!tris) return false;
    for (const t of tris) { has.add(edgeKey(t[0], t[1])); has.add(edgeKey(t[1], t[2])); has.add(edgeKey(t[0], t[2])); }
    for (const t of fairFill(P, rev, tris, keptOf, I)) added.push(t);
    return true;
  };
  const dist = (a, b) => Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]);
  for (const loop of boundaryLoops(km, E).loops) {
    if (!loop.some(v => near[v])) continue; // bestaande rand of gat: niet van ons
    if (!loop.some(v => onRim[v])) { if (zip(loop)) filled++; else open++; continue; }
    // vin aan de scanrand: elk stuk nieuwe rand tussen twee punten a en b van de oude scanrand is een inham. Een smalle
    // inham (langs de nieuwe rand ≥ 2× zo lang als de opening, opening ≤ 5 mm: een vin dwars op de rand) wordt
    // dichtgeritst, met a–b als nieuwe rand; een brede (een vin langs de rand, een omgeslagen flensrand) blijft rand.
    const n = loop.length, s0 = loop.findIndex(v => onRim[v]), L = loop.slice(s0).concat(loop.slice(0, s0));
    for (let k = 0; k < n; k++) {
      if (!onRim[L[k]] || onRim[L[(k + 1) % n]]) continue;
      let m = k + 1; while (m < n && !onRim[L[m]]) m++;
      const a = L[k], b = L[m % n], poly = L.slice(k, m).concat([b]);
      let path = 0; for (let j = 0; j + 1 < poly.length; j++) path += dist(poly[j], poly[j + 1]);
      const chord = dist(a, b);
      if (a !== b && poly.length >= 4 && chord <= 5 && path >= 2 * chord && !has.has(edgeKey(a, b)) && zip(poly)) filled++; else open++;
      k = m - 1;
    }
  }
  // nieuwe soup: gehouden facetten in de oude volgorde, dan de vulling (aangevuld)
  const out = new Float32Array((keep.length + added.length) * 9);
  keep.forEach((f, i) => out.set(soup.subarray(f * 9, f * 9 + 9), i * 9));
  added.forEach((t, i) => out.set(t, (keep.length + i) * 9));
  let df = null;
  if (designedFrom != null) { df = 0; for (const f of keep) if (f < designedFrom) df++; }
  else if (added.length) df = keep.length;
  if (df != null && df >= out.length / 9) df = null;
  return { soup: out, designedFrom: df, fins, faces, filled, open };
}

/**
 * Vulling van een gat (driehoeken op de lus, uit fillLoop) die de kromming van het oppervlak eromheen volgt: een vlakke
 * rits over een plooi (hol) lag tot 0,2 mm boven het echte oppervlak, over de kam (bol) zou ze erin liggen.
 * Ribben binnen de vulling langer dan de ribben van de scan eromheen worden gehalveerd (de lus zelf blijft, dus geen
 * T-knopen), en elk nieuw punt komt op een kwadratisch vlak door de scan eromheen (zie onder). Past dat vlak daar slecht
 * (rms > 0,05 mm: onrustige anatomie, een smal frenulum) of ligt er niet aan drie kanten scan, dan blijft dat punt op de
 * vlakke rits; zou een driehoek omklappen, dan blijft de hele rits vlak. Geeft driehoeken als Float32Array(9).
 */
function fairFill(P, loop, tris, keptOf, I) {
  const flat = () => tris.map(t => Float32Array.from([...t].flatMap(v => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]])));
  // omgeving: punten van gehouden facetten tot 2 mm (langs de ribben) van de lus
  const dist = new Map(), queue = []; for (const v of loop) { dist.set(v, 0); queue.push(v); }
  const faces = new Set();
  for (let qi = 0; qi < queue.length; qi++) {
    const v = queue[qi];
    for (const f of keptOf(v)) { faces.add(f); for (let k = 0; k < 3; k++) { const w = I[f * 3 + k], d = dist.get(v) + Math.hypot(P[w * 3] - P[v * 3], P[w * 3 + 1] - P[v * 3 + 1], P[w * 3 + 2] - P[v * 3 + 2]); if (d <= 2 && !(dist.get(w) <= d)) { dist.set(w, d); queue.push(w); } } }
  }
  if (dist.size < 15) return flat();
  // lokaal assenstelsel: W = gemiddelde normaal van de omgeving, oorsprong = midden van de lus
  const W = [0, 0, 0], lens = [];
  for (const f of faces) {
    const a = I[f * 3] * 3, b = I[f * 3 + 1] * 3, c = I[f * 3 + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    W[0] += uy * vz - uz * vy; W[1] += uz * vx - ux * vz; W[2] += ux * vy - uy * vx; lens.push(Math.hypot(ux, uy, uz));
  }
  const wl = Math.hypot(...W); if (!(wl > 0)) return flat();
  for (let k = 0; k < 3; k++) W[k] /= wl;
  const U = Math.abs(W[0]) < 0.9 ? [0, -W[2], W[1]] : [-W[2], 0, W[0]], ul = Math.hypot(...U); for (let k = 0; k < 3; k++) U[k] /= ul;
  const V = [W[1] * U[2] - W[2] * U[1], W[2] * U[0] - W[0] * U[2], W[0] * U[1] - W[1] * U[0]];
  const O = [0, 0, 0]; for (const v of loop) for (let k = 0; k < 3; k++) O[k] += P[v * 3 + k] / loop.length;
  const local = p => { const d = [p[0] - O[0], p[1] - O[1], p[2] - O[2]]; return [d[0] * U[0] + d[1] * U[1] + d[2] * U[2], d[0] * V[0] + d[1] * V[1] + d[2] * V[2], d[0] * W[0] + d[1] * W[1] + d[2] * W[2]]; };
  const samples = [...dist.keys()].map(v => local([P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]));
  // verfijnen: ribben binnen de vulling langer dan h halveren
  lens.sort((a, b) => a - b);
  const h = Math.min(0.8, Math.max(0.2, 1.2 * lens[lens.length >> 1]));
  const pts = [], id = new Map(), T = [];
  const vid = v => { if (!id.has(v)) { id.set(v, pts.length); pts.push([P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]); } return id.get(v); };
  for (const t of tris) T.push([vid(t[0]), vid(t[1]), vid(t[2])]);
  const nLoop = pts.length, border = new Set(), key = (a, b) => a < b ? a + ',' + b : b + ',' + a;
  for (let i = 0; i < loop.length; i++) border.add(key(id.get(loop[i]), id.get(loop[(i + 1) % loop.length])));
  const len = (a, b) => Math.hypot(pts[a][0] - pts[b][0], pts[a][1] - pts[b][1], pts[a][2] - pts[b][2]);
  for (let pass = 0; pass < 8; pass++) {
    const edges = new Map(); // ongerichte rib → driehoeken
    T.forEach((t, i) => { for (let k = 0; k < 3; k++) { const e = key(t[k], t[(k + 1) % 3]); if (!edges.has(e)) edges.set(e, []); edges.get(e).push(i); } });
    const long = [...edges.entries()].filter(([e, ts]) => !border.has(e) && ts.length === 2).map(([e, ts]) => { const [a, b] = e.split(',').map(Number); return [len(a, b), a, b]; }).filter(x => x[0] > h).sort((x, y) => y[0] - x[0]);
    if (!long.length || T.length > 20000) break;
    const done = new Set();
    for (const [, a, b] of long) {
      const ts = edges.get(key(a, b)); if (ts.some(i => done.has(i))) continue;
      const m = pts.length; pts.push([(pts[a][0] + pts[b][0]) / 2, (pts[a][1] + pts[b][1]) / 2, (pts[a][2] + pts[b][2]) / 2]);
      for (const i of ts) { // driehoek (a, b, c) in zijn eigen volgorde → (a, m, c) en (m, b, c)
        const t = T[i], k = [0, 1, 2].find(j => (t[j] === a && t[(j + 1) % 3] === b) || (t[j] === b && t[(j + 1) % 3] === a));
        const p = t[k], q = t[(k + 1) % 3], r = t[(k + 2) % 3];
        T[i] = [p, m, r]; T.push([m, q, r]); done.add(i); done.add(T.length - 1);
      }
    }
  }
  if (pts.length === nLoop) return flat();
  // nieuwe punten op het oppervlak leggen: per punt een kwadratisch vlak w = c0 + c1 du + c2 dv + c3 du² + c4 du dv + c5 dv²
  // door de scan eromheen (gewicht exp(−(d/1 mm)²), tot 2 mm; midden in een breder gat ruimer), alleen als er scan aan
  // minstens drie kanten ligt
  // (anders zou het extrapoleren, bv. in de opening van een inham aan de rand) en het vlak goed past (rms ≤ 0,05 mm)
  const normal = t => { const [a, b, c] = t.map(i => pts[i]), ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; return (uy * vz - uz * vy) * W[0] + (uz * vx - ux * vz) * W[1] + (ux * vy - uy * vx) * W[2]; };
  const before = T.map(normal);
  for (let i = nLoop; i < pts.length; i++) {
    const [u0, v0, w0] = local(pts[i]), A = Array.from({ length: 6 }, () => new Float64Array(7)), rows = [], quad = [0, 0, 0, 0];
    // venster: 2 mm, of ruimer midden in een breed gat (2× de afstand tot de dichtstbijzijnde scan)
    let dmin = Infinity; for (const [u, v] of samples) dmin = Math.min(dmin, (u - u0) ** 2 + (v - v0) ** 2);
    const R2 = Math.max(4, 4 * dmin), s2 = R2 / 4;
    for (const [u, v, w] of samples) {
      const du = u - u0, dv = v - v0, d2 = du * du + dv * dv; if (d2 > R2) continue;
      const g = Math.exp(-d2 / s2), r = [1, du, dv, du * du, du * dv, dv * dv]; rows.push([r, w, g]);
      quad[(du >= 0 ? 1 : 0) + (dv >= 0 ? 2 : 0)]++;
      for (let a = 0; a < 6; a++) { for (let b = 0; b < 6; b++) A[a][b] += g * r[a] * r[b]; A[a][6] += g * r[a] * w; }
    }
    if (rows.length < 10 || quad.filter(q => q >= 2).length < 3) continue;
    let ok = true;
    for (let a = 0; a < 6 && ok; a++) {
      let piv = a; for (let r = a + 1; r < 6; r++) if (Math.abs(A[r][a]) > Math.abs(A[piv][a])) piv = r;
      [A[a], A[piv]] = [A[piv], A[a]]; if (Math.abs(A[a][a]) < 1e-12) { ok = false; break; }
      for (let r = 0; r < 6; r++) if (r !== a) { const m = A[r][a] / A[a][a]; for (let j = a; j < 7; j++) A[r][j] -= m * A[a][j]; }
    }
    if (!ok) continue;
    const C = A.map((row, a) => row[6] / row[a]);
    let rss = 0, gs = 0; for (const [r, w, g] of rows) { const f = C[0] + C[1] * r[1] + C[2] * r[2] + C[3] * r[3] + C[4] * r[4] + C[5] * r[5]; rss += g * (w - f) ** 2; gs += g; }
    if (Math.sqrt(rss / gs) > 0.05) continue;
    const dw = Math.max(-0.5, Math.min(0.5, C[0] - w0));
    for (let k = 0; k < 3; k++) pts[i][k] += dw * W[k];
  }
  if (T.some((t, i) => Math.sign(normal(t)) !== Math.sign(before[i]) && Math.abs(before[i]) > 1e-9)) return flat();
  return T.map(t => Float32Array.from(t.flatMap(i => pts[i])));
}

/**
 * Triangulatie van een randlus zoals minAreaTriangulation (mesh.js: kleinste oppervlak, dynamisch programmeren), met een
 * kleine straf voor platte driehoeken: langs de rechte zijkant van een gat liggen punten op een lijn, en daar koos de
 * kleinste oppervlakte driehoeken zonder oppervlak (drie punten op één lijn). Die gaven bij het verfijnen hieronder
 * dubbele ribben. Straf: 0,01 mm² × (1 − vorm), vorm = 4√3·opp / Σ ribben² (1 = gelijkzijdig, 0 = plat).
 */
function fillLoop(positions, loop, forbid) {
  const n = loop.length; if (n < 3) return null; if (n === 3) return [[loop[0], loop[1], loop[2]]];
  const X = new Float64Array(n * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) X[i * 3 + k] = positions[loop[i] * 3 + k];
  const cost = (a, b, c) => {
    const ux = X[b * 3] - X[a * 3], uy = X[b * 3 + 1] - X[a * 3 + 1], uz = X[b * 3 + 2] - X[a * 3 + 2], vx = X[c * 3] - X[a * 3], vy = X[c * 3 + 1] - X[a * 3 + 1], vz = X[c * 3 + 2] - X[a * 3 + 2];
    const wx = vx - ux, wy = vy - uy, wz = vz - uz, area = 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    const s2 = ux * ux + uy * uy + uz * uz + vx * vx + vy * vy + vz * vz + wx * wx + wy * wy + wz * wz;
    return area + 0.01 * (1 - (s2 > 0 ? 4 * Math.sqrt(3) * area / s2 : 0));
  };
  const bad = forbid ? (i, j) => j - i >= 2 && !(i === 0 && j === n - 1) && forbid(loop[i], loop[j]) : () => false;
  const W = new Float64Array(n * n), K = new Int32Array(n * n).fill(-1);
  for (let len = 2; len < n; len++) for (let i = 0; i + len < n; i++) {
    const j = i + len; let best = Infinity, bk = -1;
    if (!bad(i, j)) for (let k = i + 1; k < j; k++) { const w = W[i * n + k] + W[k * n + j] + cost(i, k, j); if (w < best) { best = w; bk = k; } }
    W[i * n + j] = best; K[i * n + j] = bk;
  }
  if (!Number.isFinite(W[n - 1])) return null;
  const tris = [], stack = [0, n - 1];
  while (stack.length) { const j = stack.pop(), i = stack.pop(); if (j - i < 2) continue; const k = K[i * n + j]; tris.push([loop[i], loop[k], loop[j]]); stack.push(i, k, k, j); }
  return tris;
}
