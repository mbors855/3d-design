// v85: losse elementen in sockets basaal aanpassen aan de kam (zoals 'Under teeth min. thickness' bij exocad).
// Tot nu toe werden de sockets met de hele elementen uitgesneden, wortelstift en al. Die stiften stonden 1–3 mm in de
// kaak (de wortellengte wordt bij het opstellen geschat en de elementen schuiven daarna nog), dus elke socket ging dwars
// door de basis: onder elk element een gat in het pasvlak (demo-onderkaak: 80 % van het pasvlak binnen 0,05 mm, 99 %
// tot 2,2 mm), en de losse elementen staken door het pasvlak heen.
// Nu: alles van een element dat dichter dan (ruimte + bodem) bij de scan komt, gaat eraf, langs een oppervlak dat de
// kam op die afstand volgt. Onder elke socket blijft zo overal minstens 'bodem' mm basis over, en het element staat met
// zijn onderkant op de bodem van de socket.
import { TriBVH } from './bvh.js';
import { subtractSoups } from './csg.js';

const det3 = (a, b, c) => a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);

/**
 * Blok onder één element: alles tot 'r' mm boven de scan (en eronder), als gesloten driehoekensoep in wereldcoördinaten,
 * en hoeveel er langs N van het element af gaat ({ soup, depth, topAt }); null als er niets af hoeft. Hoogteveld langs N (de scan gezien vanaf de tanden, eerste raakpunt),
 * dan uitgezet met een bol van straal r: de bovenkant ligt overal precies r van de bemonsterde scan.
 * F: boogframe { O, X, Y, N } met N van de kaak naar de tanden.
 */
export function floorBlock(toothSoup, bvh, F, r, { cell = 0.25, margin = 0.6 } = {}) {
  const O = F.O, X = F.X, Y = F.Y, N = F.N;
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity, w0 = Infinity, w1 = -Infinity;
  for (let i = 0; i < toothSoup.length; i += 3) {
    const px = toothSoup[i] - O[0], py = toothSoup[i + 1] - O[1], pz = toothSoup[i + 2] - O[2];
    const u = px * X[0] + py * X[1] + pz * X[2], v = px * Y[0] + py * Y[1] + pz * Y[2], w = px * N[0] + py * N[1] + pz * N[2];
    if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; if (w < w0) w0 = w; if (w > w1) w1 = w;
  }
  const pad = r + margin;
  u0 -= pad; v0 -= pad; u1 += pad; v1 += pad;
  const nu = Math.max(2, Math.ceil((u1 - u0) / cell) + 1), nv = Math.max(2, Math.ceil((v1 - v0) / cell) + 1);
  // 1. hoogteveld van de scan (w langs N); straal van boven het element naar de kaak
  const top = w1 + 2, H = new Float32Array(nu * nv).fill(-Infinity);
  let hits = 0;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const u = u0 + i * cell, v = v0 + j * cell;
    const ox = O[0] + u * X[0] + v * Y[0] + top * N[0], oy = O[1] + u * X[1] + v * Y[1] + top * N[1], oz = O[2] + u * X[2] + v * Y[2] + top * N[2];
    const t = bvh.ray(ox, oy, oz, -N[0], -N[1], -N[2], 0, Infinity);
    if (t < Infinity) { H[j * nu + i] = top - t; hits++; }
  }
  if (!hits) return null;
  // 2. uitzetten met een bol (Minkowski): T(p) = max over q binnen r van H(q) + √(r² − |p − q|²)
  const k = Math.ceil(r / cell), ker = [];
  for (let dj = -k; dj <= k; dj++) for (let di = -k; di <= k; di++) { const d2 = (di * cell) ** 2 + (dj * cell) ** 2; if (d2 <= r * r) ker.push(di, dj, Math.sqrt(r * r - d2)); }
  const T = new Float32Array(nu * nv).fill(-Infinity);
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    let best = -Infinity;
    for (let q = 0; q < ker.length; q += 3) {
      const ii = i + ker[q], jj = j + ker[q + 1]; if (ii < 0 || jj < 0 || ii >= nu || jj >= nv) continue;
      const h = H[jj * nu + ii]; if (h === -Infinity) continue;
      const c = h + ker[q + 2]; if (c > best) best = c;
    }
    T[j * nu + i] = best;
  }
  // 3. gesloten blok: bovenkant T (waar geen scan is: net boven de bodem, dus geen snede), bodem ruim onder het element
  let tMin = Infinity; for (const t of T) if (t > -Infinity && t < tMin) tMin = t;
  const bot = Math.min(w0, tMin) - 2, eps = 0.05;
  for (let i = 0; i < T.length; i++) if (!(T[i] > bot + eps)) T[i] = bot + eps;
  // bovenkant van het blok op een plek (bilineair in het raster): ligt een punt op het snijvlak?
  const topAt = (x, y, z) => {
    const px = x - O[0], py = y - O[1], pz = z - O[2];
    const fu = Math.max(0, Math.min(nu - 1.001, ((px * X[0] + py * X[1] + pz * X[2]) - u0) / cell)), fv = Math.max(0, Math.min(nv - 1.001, ((px * Y[0] + py * Y[1] + pz * Y[2]) - v0) / cell));
    const i = Math.floor(fu), j = Math.floor(fv), a = fu - i, b = fv - j;
    return { top: (T[j * nu + i] * (1 - a) + T[j * nu + i + 1] * a) * (1 - b) + (T[(j + 1) * nu + i] * (1 - a) + T[(j + 1) * nu + i + 1] * a) * b, w: px * N[0] + py * N[1] + pz * N[2] };
  };
  // hoeveel er (langs N) van het element af gaat: het diepste hoekpunt onder de bovenkant van het blok
  let depth = 0;
  for (let i = 0; i < toothSoup.length; i += 3) { const t = topAt(toothSoup[i], toothSoup[i + 1], toothSoup[i + 2]), d = t.top - t.w; if (d > depth) depth = d; }
  if (!(depth > 1e-3)) return null; // het element blijft overal boven de bodem
  const right = det3(X, Y, N) > 0;
  const P = (i, j, w) => { const u = u0 + i * cell, v = v0 + j * cell; return [O[0] + u * X[0] + v * Y[0] + w * N[0], O[1] + u * X[1] + v * Y[1] + w * N[1], O[2] + u * X[2] + v * Y[2] + w * N[2]]; };
  const tris = [];
  // driehoek met de buitennormaal zoals in een rechtshandig (u, v, w)-stelsel; bij een linkshandig frame omgedraaid
  const tri = (a, b, c) => { if (right) tris.push(...a, ...b, ...c); else tris.push(...a, ...c, ...b); };
  const tp = (i, j) => P(i, j, T[j * nu + i]), bp = (i, j) => P(i, j, bot);
  for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) {
    tri(tp(i, j), tp(i + 1, j), tp(i + 1, j + 1)); tri(tp(i, j), tp(i + 1, j + 1), tp(i, j + 1)); // boven (+w)
    tri(bp(i, j), bp(i + 1, j + 1), bp(i + 1, j)); tri(bp(i, j), bp(i, j + 1), bp(i + 1, j + 1)); // onder (−w)
  }
  for (let i = 0; i < nu - 1; i++) {
    tri(bp(i, 0), bp(i + 1, 0), tp(i + 1, 0)); tri(bp(i, 0), tp(i + 1, 0), tp(i, 0)); // v = v0 (−v)
    tri(bp(i, nv - 1), tp(i + 1, nv - 1), bp(i + 1, nv - 1)); tri(bp(i, nv - 1), tp(i, nv - 1), tp(i + 1, nv - 1)); // v = v1 (+v)
  }
  for (let j = 0; j < nv - 1; j++) {
    tri(bp(0, j), tp(0, j + 1), bp(0, j + 1)); tri(bp(0, j), tp(0, j), tp(0, j + 1)); // u = u0 (−u)
    tri(bp(nu - 1, j), bp(nu - 1, j + 1), tp(nu - 1, j + 1)); tri(bp(nu - 1, j), tp(nu - 1, j + 1), tp(nu - 1, j)); // u = u1 (+u)
  }
  return { soup: Float32Array.from(tris), depth, topAt };
}

/**
 * Elementen (wereldsoepen { fdi, soup, cervix? }) inkorten tot (ruimte + bodem) boven de scan. Geeft { teeth, cut, deepest, thinnest, crown }:
 * cut = aantal ingekorte elementen, deepest = hoeveel er (langs N) het meest van een element af ging (mm),
 * thinnest = { d, fdi }: kleinste afstand van een ingekort element tot de scan min de ruimte (≈ bodem); crown = [{ fdi, d }]:
 * elementen waarvan ook de kroon korter wordt (te weinig ruimte boven de kam), d = hoe ver boven de hals (mm langs de as).
 */
export async function trimToFloor(teeth, surface, F, { gap = 0, floor = 1, cell = 0.25, pause = null } = {}) {
  // 0,05 mm extra: het hoogteveld is bemonsterd (raster 0,25 mm); op een helling ligt de scan tussen de punten iets hoger
  const bvh = new TriBVH(surface), r = gap + floor + 0.05, out = [], crown = [];
  let cut = 0, deepest = 0, thinnest = null;
  // dikte van de bodem: afstand van wat overblijft tot het pasvlak; alleen boven het pasvlak (een element dat buiten de
  // basisrand uitsteekt, ligt daar naast de rand van de scan, niet boven een bodem)
  const minOver = soup => {
    let dmin = Infinity;
    for (let i = 0; i < soup.length; i += 3) {
      const d = bvh.closest(soup[i], soup[i + 1], soup[i + 2], r + 1); if (!(d < dmin)) continue;
      if (bvh.ray(soup[i], soup[i + 1], soup[i + 2], -F.N[0], -F.N[1], -F.N[2], 0, r + 3) < Infinity) dmin = d;
    }
    return dmin;
  };
  for (let k = 0; k < teeth.length; k++) {
    const t = teeth[k];
    // op een steile helling (tuber) mist het bemonsterde hoogteveld een stukje: dan nog eens, met de straal zoveel groter
    // als de bodem tekortkwam (hooguit 3 keer)
    let rr = r, block = null, soup = null, dmin = Infinity;
    for (let tries = 0; tries < 4; tries++) {
      const b = floorBlock(t.soup, bvh, F, rr, { cell }); if (!b) break;
      let s2 = null;
      try { s2 = await subtractSoups(t.soup, [b.soup]); } catch (e) { console.warn('element basaal inkorten', t.fdi, e); }
      if (!s2?.length) break;
      block = b; soup = s2; dmin = minOver(soup);
      const short = gap + floor - dmin; if (!(short > 0.01)) break;
      rr += short + 0.02;
    }
    if (!block || !soup) { out.push(t); continue; }
    deepest = Math.max(deepest, block.depth);
    // wordt ook de kroon korter? hoogste punt van het snijvlak boven het halsvlak (cervix: { c, a }, halsmidden en as);
    // het maximum van een hoogte over een veelvlak ligt op een hoekpunt, ook als vlakke stukken zijn samengevoegd
    if (t.cervix) {
      const { c, a } = t.cervix; let hi = 0;
      for (let i = 0; i < soup.length; i += 3) {
        const h = (soup[i] - c[0]) * a[0] + (soup[i + 1] - c[1]) * a[1] + (soup[i + 2] - c[2]) * a[2]; if (!(h > hi)) continue;
        const q = block.topAt(soup[i], soup[i + 1], soup[i + 2]); if (Math.abs(q.top - q.w) < 0.02) hi = h;
      }
      if (hi > 0.05) crown.push({ fdi: t.fdi, d: hi });
    }
    if (dmin - gap < (thinnest?.d ?? Infinity)) thinnest = { d: dmin - gap, fdi: t.fdi };
    out.push({ ...t, soup }); cut++;
    if (pause && k % 3 === 2) await pause();
  }
  crown.sort((a, b) => b.d - a.d);
  return { teeth: out, cut, deepest, thinnest, crown };
}

/**
 * Alleen meten (monoblock): welke kronen komen dichter dan (ruimte + bodem) bij het pasvlak? Geeft [{ fdi, d }] met d =
 * hoe ver boven de hals (langs de as) die grens in de kroon komt, grootste eerst. Zelfde inkorten, de vorm blijft.
 */
export async function crownClearance(teeth, surface, F, { gap = 0, floor = 1, pause = null } = {}) {
  return (await trimToFloor(teeth.filter(t => t.cervix), surface, F, { gap, floor: Math.max(0, floor - 0.05), pause })).crown;
}

/**
 * v86: ruimte boven de kam bij het opstellen. need: Map fdi → mm die de kroon te laag staat (boven de tandvleesrand
 * minder dan de bodem boven het pasvlak); tOf: Map fdi → plek langs de boog (0 voor, 1 achter). Een 7 met een eigen
 * bult (≥ 1 mm, en ≥ 1 mm meer dan de 6 ernaast: tuber, pad) valt weg (niet als de elementen gekozen zijn); voor de
 * rest de kleinste rechte verhoging Δ(t) = Δv (1 − t) + Δa t ≥ nodig + 0,05 (som zo klein mogelijk, elk ≤ cap).
 * Geeft { omit: [fdi], raise: { dv, da } | null, capped }.
 */
export function roomPlan(need, tOf, { explicit = false, cap = 2.5, step = 0.05 } = {}) {
  const left = new Map([...need].filter(([, d]) => d > 0.1));
  const omit = explicit ? [] : [...left].filter(([f, d]) => f % 10 === 7 && d >= 1 && d >= (left.get(f - 1) ?? 0) + 1).map(([f]) => f);
  for (const f of omit) left.delete(f);
  const rows = [...left].map(([f, d]) => [tOf.get(f) ?? 0.5, d + 0.05]);
  let best = null;
  for (let dv = 0; rows.length && dv <= cap + 1e-9; dv += step) {
    let da = 0;
    for (const [t, d] of rows) { const r = d - dv * (1 - t); if (r > 1e-9) da = Math.max(da, t > 0.05 ? r / t : Infinity); }
    if (!(da <= cap + 1e-9)) continue;
    if (!best || dv + da < best.dv + best.da - 1e-9) best = { dv, da };
  }
  const capped = rows.length > 0 && !best;
  if (capped) best = { dv: cap, da: cap }; // past het niet: zo hoog als mag (Controle meldt de rest)
  return { omit: omit.sort((a, b) => a - b), raise: best && (best.dv > 0.02 || best.da > 0.02) ? best : null, capped };
}
