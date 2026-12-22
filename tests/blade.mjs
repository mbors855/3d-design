// Testhulp (v89): een dun flapje van een product in een open oppervlak zetten, zoals dat bij het halen van de
// weefselzijde meekomt (intaglio.js neemt dan beide kanten mee): twee lagen rug aan rug, t mm uit elkaar, die van het
// oppervlak naar de weefselkant (−z) steken. De normalen van de lagen wijzen naar elkaar toe (het product zit
// ertussen), net als bij een echte weefselzijde (normalen het product in).
// Het oppervlak moet een regelmatig raster zijn met de lijn op rasterpunten (zoals de demo-kaak, stap 0,5 mm).
//   axis 'x': langs de rasterlijn y = at, van x = from tot to;  axis 'y': langs x = at, van y = from tot to.
//   shape 'blade': rechte vin naar beneden, depth in het midden (loopt naar de uiteinden af), met een punt eronder.
//   shape 'flap': omgeslagen flapje: eerst c + t omlaag, dan `width` mm opzij (naar +dwars) evenwijdig aan het
//     oppervlak, met een spleet van c mm (c < 0: het flapje is in het oppervlak gedrukt, de lagen snijden elkaar,
//     zoals een scanner dat van een aangedrukt flapje maakt).
// Geeft een nieuwe mesh { positions, indices }: één stuk, consequent georiënteerd (zelfde kant als het oppervlak).
import { orient } from '../js/mesh.js';

export function insertBlade(mesh, { axis = 'x', at, from, to, shape = 'blade', depth = 1.5, t = 0.3, width = 1.5, c = 0.1 } = {}) {
  const P = [], F = [];
  for (let i = 0; i < mesh.positions.length; i += 3) P.push([mesh.positions[i], mesh.positions[i + 1], mesh.positions[i + 2]]);
  for (let i = 0; i < mesh.indices.length; i += 3) F.push([mesh.indices[i], mesh.indices[i + 1], mesh.indices[i + 2]]);
  const u = axis === 'x' ? 0 : 1, w = 1 - u; // u: langs de lijn, w: dwars
  // hoogte van het oppervlak op het raster (vóór het openknippen), voor een flapje dat het oppervlak volgt
  const key = (a, b) => `${Math.round(a * 1000)},${Math.round(b * 1000)}`, Z = new Map();
  for (const p of P) Z.set(key(p[u], p[w]), p[2]);
  const step = (() => { let s = Infinity; for (let i = 0; i < 50 && i < F.length; i++) { const a = P[F[i][0]], b = P[F[i][1]]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d > 1e-6) s = Math.min(s, d); } return s; })();
  const zAt = (uu, ww) => { // lineair tussen de rasterpunten dwars op de lijn
    const k = Math.floor((ww - at) / step + 1e-9), w0 = at + k * step, a = Z.get(key(uu, w0)), b = Z.get(key(uu, w0 + step));
    if (a === undefined || b === undefined) throw Error('vin: flapje valt buiten de scan');
    return a + (b - a) * (ww - w0) / step;
  };
  const line = [];
  P.forEach((p, i) => { if (Math.abs(p[w] - at) < 1e-4 && p[u] >= from - 1e-4 && p[u] <= to + 1e-4) line.push(i); });
  line.sort((a, b) => P[a][u] - P[b][u]);
  const n = line.length - 1;
  if (n < 3) throw Error('vin: te weinig rasterpunten op de lijn');
  for (let i = 0; i < n; i++) if (Math.abs(P[line[i + 1]][u] - P[line[i]][u] - step) > 1e-4) throw Error('vin: de lijn is niet regelmatig (gat in het raster?)');
  const inner = line.slice(1, -1), isInner = new Set(inner), dup = new Map();
  for (const v of inner) { dup.set(v, P.length); P.push(P[v].slice()); }
  // facetten aan de +kant van de lijn krijgen de kopieën: het oppervlak gaat langs de lijn open
  for (const f of F) {
    if (!f.some(v => isInner.has(v))) continue;
    if ((P[f[0]][w] + P[f[1]][w] + P[f[2]][w]) / 3 > at) for (let k = 0; k < 3; k++) if (isInner.has(f[k])) f[k] = dup.get(f[k]);
  }
  for (const v of inner) { P[v][w] -= t / 2; P[dup.get(v)][w] += t / 2; }
  // doorsnede per rasterpunt: van L (links) door het flapje naar R (rechts); [dwars, z] t.o.v. de lijn
  const K = 4, M = Math.max(2, Math.ceil(width / 0.3));
  const profile = (uu, z0, i) => {
    const pts = [[-t / 2, z0]];
    if (shape === 'blade') {
      const d = depth * Math.sin(Math.PI * i / n);
      for (let k = 1; k <= K; k++) pts.push([-t / 2, z0 - d * k / K]);
      pts.push([0, z0 - d - t / 2]);
      for (let k = K; k >= 1; k--) pts.push([t / 2, z0 - d * k / K]);
    } else {
      const zs = ww => zAt(uu, at + ww);
      for (let k = 1; k <= K; k++) pts.push([-t / 2, z0 + (zs(-t / 2) - c - t - z0) * k / K]);
      for (let m = 1; m <= M; m++) { const ww = -t / 2 + (width + t) * m / M; pts.push([ww, zs(ww) - c - t]); }  // onderlaag
      for (let m = M; m >= 1; m--) { const ww = t / 2 + width * m / M; pts.push([ww, zs(ww) - c]); }          // bovenlaag terug
      pts.push([t / 2, zs(t / 2) - c]);
    }
    pts.push([t / 2, z0]);
    return pts;
  };
  const sec = [];
  for (let i = 1; i < n; i++) {
    const L = line[i], R = dup.get(L), uu = P[L][u], z0 = P[L][2], pr = profile(uu, z0, i), s = [L];
    for (let j = 1; j + 1 < pr.length; j++) { const q = [0, 0, pr[j][1]]; q[u] = uu; q[w] = at + pr[j][0]; s.push(P.length); P.push(q); }
    s.push(R); sec.push(s);
  }
  for (let i = 0; i + 1 < sec.length; i++) { const A = sec[i], B = sec[i + 1]; for (let j = 0; j + 1 < A.length; j++) { F.push([A[j], B[j], B[j + 1]]); F.push([A[j], B[j + 1], A[j + 1]]); } }
  // uiteinden: driehoekje bovenop (eindpunt, L, R) en de doorsnede zelf dicht (oorknippen in het vlak dwars op de lijn)
  const cap = (E, s) => {
    F.push([E, s[0], s[s.length - 1]]);
    const q = s.map(v => [P[v][w], P[v][2]]), idx = s.map((_, j) => j);
    let area = 0; for (let j = 0; j < q.length; j++) { const a = q[j], b = q[(j + 1) % q.length]; area += a[0] * b[1] - b[0] * a[1]; }
    const sg = Math.sign(area) || 1, cr = (a, b, d) => (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
    let guard = 0;
    while (idx.length > 3 && guard++ < 10000) {
      let cut = false;
      for (let j = 0; j < idx.length; j++) {
        const ia = idx[(j + idx.length - 1) % idx.length], ib = idx[j], ic = idx[(j + 1) % idx.length];
        if (sg * cr(q[ia], q[ib], q[ic]) <= 1e-12) continue;
        if (idx.some(m => m !== ia && m !== ib && m !== ic && sg * cr(q[ia], q[ib], q[m]) >= 0 && sg * cr(q[ib], q[ic], q[m]) >= 0 && sg * cr(q[ic], q[ia], q[m]) >= 0)) continue;
        F.push([s[ia], s[ib], s[ic]]); idx.splice(j, 1); cut = true; break;
      }
      if (!cut) throw Error('vin: doorsnede niet te sluiten');
    }
    F.push([s[idx[0]], s[idx[1]], s[idx[2]]]);
  };
  cap(line[0], sec[0]); cap(line[n], sec[sec.length - 1]);
  // oriëntatie: zoals het oppervlak (facet 0 is een gewoon facet van het raster)
  return orient({ positions: Float32Array.from(P.flat()), indices: Uint32Array.from(F.flat()) }).mesh;
}

// Plat raster (x, y in [0, size], stap step, z = h(x, y)), normalen naar +z. Voor kleine unit tests.
export function gridSheet({ size = 12, step = 0.5, h = () => 0 } = {}) {
  const n = Math.round(size / step) + 1, P = [], F = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i * step, y = j * step; P.push(x, y, h(x, y)); }
  for (let j = 0; j + 1 < n; j++) for (let i = 0; i + 1 < n; i++) { const a = j * n + i, b = a + 1, c = a + n + 1, d = a + n; F.push(a, b, c, a, c, d); }
  return { positions: Float32Array.from(P), indices: Uint32Array.from(F) };
}
