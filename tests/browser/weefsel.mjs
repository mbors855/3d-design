// v92: hoe ver steekt een werkstuk in de kaak? Punten van het werkstuk onder het scanoppervlak, de diepste afstand in mm. Het
// pasvlak zelf ligt óp de scan (0). Niet meegeteld: de laatste 1,5 mm langs de scanrand (daar is 'onder' niet te bepalen) en
// 3,5 mm rond een steg (daar ligt de scan bewust onder de uitsparing). Zo kwam in v92 aan het licht dat het handvat tot 3,4 mm
// door de plaat heen in het lipbandje stak, terwijl alle andere controles groen waren.
import '../setup.mjs';
const { TriBVH } = await import('../../js/bvh.js'), { weld, edgeMap, toSoup } = await import('../../js/mesh.js');
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
export function intoTissue(scan, plate, parts = []) {
  const m = weld(scan, 1e-5), V = m.positions, F = m.indices, B = new TriBVH(toSoup(m)), at = v => [V[v * 3], V[v * 3 + 1], V[v * 3 + 2]], T = edgeMap(m), open = new Set(), near = parts.map(p => new TriBVH(p)), P = weld(plate, 1e-5).positions;
  for (let e = 0; e < T.n; e++) if (T.count[e] === 1) open.add(T.from[e]).add(T.to[e]); const rim = [...open].map(at);
  const ring = new Map(); for (let i = 0; i < F.length; i++) { const l = ring.get(F[i]); if (l) l.push(Math.floor(i / 3)); else ring.set(F[i], [Math.floor(i / 3)]); }
  // ligt het dichtstbijzijnde punt op een ribbe of hoekpunt, dan telt de gemiddelde richting van alle facetten die daar samenkomen
  // (naar hoek gewogen); één facet kan daar de verkeerde kant aangeven
  const side = (p, q, face) => {
    const n = [0, 0, 0]; for (const f of new Set([0, 1, 2].flatMap(k => ring.get(F[face * 3 + k])))) { const [a, b, c] = [0, 1, 2].map(k => at(F[f * 3 + k])), nn = unit(cross(sub(b, a), sub(c, a))); if (Math.abs(dot(sub(q, a), nn)) > 1e-4) continue; const T = [a, b, c], inside = T.every((v, k) => dot(cross(sub(T[(k + 1) % 3], v), sub(q, v)), nn) > -1e-5); if (!inside) continue;
      let w = Math.PI * 2; T.forEach((v, k) => { const u = sub(T[(k + 1) % 3], v), t = sub(T[(k + 2) % 3], v); if (Math.hypot(...sub(q, v)) < 1e-4) w = Math.acos(Math.max(-1, Math.min(1, dot(unit(u), unit(t))))); else if (w > 4 && Math.hypot(...cross(unit(u), sub(q, v))) < 1e-4) w = Math.PI; }); for (let k = 0; k < 3; k++) n[k] += nn[k] * w; }
    return dot(sub(p, q), n);
  };
  let depth = 0, points = 0, where = null;
  for (let i = 0; i < P.length; i += 3) {
    const p = [P[i], P[i + 1], P[i + 2]], d = B.closest(...p, 6); if (!(d > 0.03) || d === Infinity) continue; const q = [...B.point]; if (side(p, q, B.face) >= 0) continue;
    if (near.some(N => N.closest(...p, 4) < 3.5) || rim.some(r => Math.hypot(...sub(r, p)) < 1.5 || Math.hypot(...sub(r, q)) < 0.8)) continue; // dichtstbijzijnde punt op de scanrand: boven of onder is daar niet te zeggen
    points++; if (d > depth) { depth = d; where = p.map(v => +v.toFixed(1)); }
  }
  return { depth: +depth.toFixed(2), points, at: where };
}
// v93: randjes op het pasvlak: smalle wandjes die nergens voor dienen (facetten binnen 0,02 mm van de scan die meer dan 37° van de
// scan af kijken), verder dan 1,5 mm van de plaatrand en 3,5 mm van een steg. Te klein om te voelen (0,005 mm), maar in het
// 3D-beeld van de STL een ring van lijntjes rond elke tand, net een barst. Geeft het aantal.
export function ledges(scan, plate, rim = [], parts = []) {
  const B = new TriBVH(scan), near = parts.map(p => new TriBVH(p)), grid = new Map(), key = (x, y, z) => `${Math.floor(x / 2)},${Math.floor(y / 2)},${Math.floor(z / 2)}`; let count = 0;
  for (const p of rim) { const k = key(...p), l = grid.get(k); if (l) l.push(p); else grid.set(k, [p]); }
  const byRim = p => { for (let a = -2; a <= 2; a += 2) for (let b = -2; b <= 2; b += 2) for (let c = -2; c <= 2; c += 2) if (grid.get(key(p[0] + a, p[1] + b, p[2] + c))?.some(q => Math.hypot(...sub(p, q)) < 1.5)) return true; return false; };
  const normal = (s, i) => cross([s[i + 3] - s[i], s[i + 4] - s[i + 1], s[i + 5] - s[i + 2]], [s[i + 6] - s[i], s[i + 7] - s[i + 1], s[i + 8] - s[i + 2]]);
  for (let i = 0; i < plate.length; i += 9) {
    const p = [0, 1, 2].map(k => (plate[i + k] + plate[i + 3 + k] + plate[i + 6 + k]) / 3); if (B.closest(...p, 0.02) === Infinity) continue; const n = normal(plate, i); if (Math.hypot(...n) < 2e-9) continue;
    if (Math.abs(dot(unit(n), unit(normal(scan, B.face * 9)))) < 0.8 && !byRim(p) && !near.some(N => N.closest(...p, 4) < 3.5)) count++;
  }
  return count;
}
