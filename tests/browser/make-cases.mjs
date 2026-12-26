// v73: synthetische testscans: demo-onderkaak en -bovenkaak met een gefreesde steg op implantaten, ook met een scan die
// vlak naast de steg ophoudt, een inham onder de steg, of een scan die onder én naast de steg ontbreekt.
// Gebruik: node tests/browser/make-cases.mjs [uitvoermap]   (standaard tests/browser/out/cases)
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
const here = path.dirname(new URL(import.meta.url).pathname);
const outdir = process.argv[2] || path.join(here, 'out', 'cases'); mkdirSync(outdir, { recursive: true });
const J = path.resolve(here, '../../js') + '/';
const { anatomicJaw } = await import(J + 'demo.js');
const { loadManifold, fromManifold } = await import(J + 'csg.js');
const { writeSTL } = await import(J + 'stl.js');
const { quality, weld, toSoup } = await import(J + 'mesh.js');
const { insertBlade } = await import(path.resolve(here, '../blade.mjs'));
const w = await loadManifold();

// gefreesde steg langs de kamlijn: profiel (b = buccaal, z) geveegd langs y = y0 - k x², met abutments (cilinders)
function bar({ y0, k, x0 = -13, x1 = 13, zBot = 1.8, h = 4, width = 2.4, implants = [-12.5, 12.5], rImpl = 2.25, zImpl = -2.5, step = 1 }) {
  const hw = width / 2, prof = [[-hw, zBot], [hw, zBot], [hw, zBot + h - 1.1], [hw * 0.55, zBot + h - 0.25], [0, zBot + h], [-hw * 0.55, zBot + h - 0.25], [-hw, zBot + h - 1.1]];
  const crest = x => [x, y0 - k * x * x];
  const ring = x => { const [cx, cy] = crest(x), tx = 1, ty = -2 * k * x, l = Math.hypot(tx, ty), bx = -ty / l, by = tx / l; // normaal (buccaal = +y voor)
    return prof.map(([b, z]) => [cx + bx * b, cy + by * b, z]); };
  const segs = [];
  for (let x = x0; x < x1 - 1e-9; x += step) { const xe = Math.min(x1, x + step); segs.push(w.Manifold.hull([...ring(x - 0.03), ...ring(xe + 0.03)])); }
  for (const xi of implants) { const [cx, cy] = crest(xi); const c = w.Manifold.cylinder(zBot + 1.5 - zImpl, rImpl, rImpl, 40).translate([cx, cy, zImpl]); segs.push(c); }
  const u = w.Manifold.union(segs); const soup = fromManifold(u); u.delete(); for (const s of segs) s.delete();
  return soup;
}
const crestDist = (x, y, y0, k) => { let best = Infinity, sgn = 1; for (let t = -30; t <= 30; t += 0.05) { const d = Math.hypot(x - t, y - (y0 - k * t * t)); if (d < best) { best = d; sgn = y > y0 - k * t * t ? 1 : -1; } } return best * sgn; };
function filterSoup(soup, keep) { const out = []; for (let i = 0; i < soup.length; i += 9) { const cx = (soup[i] + soup[i + 3] + soup[i + 6]) / 3, cy = (soup[i + 1] + soup[i + 4] + soup[i + 7]) / 3; if (keep(cx, cy)) for (let k = 0; k < 9; k++) out.push(soup[i + k]); } return Float32Array.from(out); }
const cat = (...a) => { const o = new Float32Array(a.reduce((n, x) => n + x.length, 0)); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };
function save(name, soup) { const buf = writeSTL(soup, name); const data = buf instanceof Uint8Array ? buf : new Uint8Array(buf.buffer ? buf.buffer : buf); writeFileSync(`${outdir}/${name}.stl`, data); console.log(name, soup.length / 9, 'facetten'); }

// A: onderkaak, steg 33–43 langs de kam, volledige scan
{
  const { soup, truth } = anatomicJaw({ jaw: 'lower' }), { y0, k } = truth.archY;
  const b = bar({ y0, k }); const q = quality(weld(b, 1e-5)); console.log('steg A', JSON.stringify(q));
  save('ok_steg_volledig', cat(soup, b));
  // B: zelfde, maar de scan houdt linguaal vlak naast de steg op (front) en onder de steg zit een gat
  const scanB = filterSoup(soup, (x, y) => { const d = crestDist(x, y, y0, k); if (Math.abs(x) < 14.5 && d < -2.3) return false; if (Math.abs(x) < 13.2 && Math.abs(d) < 1.6) return false; return true; });
  save('ok_steg_scanrand', cat(scanB, b));
  // B2: scan houdt linguaal 1 mm naast de steg op (front), onder de steg wel gescand
  const scanB2 = filterSoup(soup, (x, y) => { const d = crestDist(x, y, y0, k); return !(Math.abs(x) < 14.5 && d < -2.2); });
  save('ok_steg_linguaal1mm', cat(scanB2, b));
  // B3: zoals B2, plus een inham onder de steg vanuit linguaal (8 mm breed, tot onder de buccale kant van de steg)
  const scanB3 = filterSoup(soup, (x, y) => { const d = crestDist(x, y, y0, k); if (Math.abs(x) < 14.5 && d < -2.2) return false; if (Math.abs(x) < 4 && d < 1.0) return false; return true; });
  save('ok_steg_inham', cat(scanB3, b));
}
// K (v100): grotere onderkaak met steg waarvan de scan linksachter aan de wangzijde al op de kam ophoudt (zoals op een echte scan
// waar flarden weg zijn): bij wang langs 36 én 37, bij zeven alleen bij de 37
{
  const { soup: s0, truth } = anatomicJaw({ jaw: 'lower', xEnd: 29 }), g = 1.14, soup = s0.map((v, i) => i % 3 < 2 ? v * g : v), y0 = truth.archY.y0 * g, k = truth.archY.k / g, b = bar({ y0, k });
const kort = keep => cat(filterSoup(soup, (x, y) => !(x < -22 && keep(y) && crestDist(x, y, y0, k) > -2)), b);
  save('ok_kort_wang', kort(() => true)); save('ok_kort_zeven', kort(y => y < 9));
}
// G (v101): onderkaak met steg waarvan de scanrand aan de wangzijde grillig is, met een diepe inham bij de hoektanden (zoals waar
// flarden wang weg zijn). Tot v100 sloeg de vulling van de inham daar dubbel over de scan
{
  const { soup, truth } = anatomicJaw({ jaw: 'lower' }), { y0, k } = truth.archY;
  const lim = t => Math.max(1.5, 5.2 + [[1.1, 1.3, 1.9], [0.45, 4.1, 1.2], [0.8, 2.6, 1.5]].reduce((s, [f, p, a]) => s + a * Math.sin(f * t * 1.6 + p), 0));
  const foot = (x, y) => { let b = Infinity, bt = 0; for (let t = -32; t <= 32; t += 0.1) { const d = Math.hypot(x - t, y - (y0 - k * t * t)); if (d < b) { b = d; bt = t; } } return [y > y0 - k * bt * bt ? b : -b, bt]; };
  save('ok_grillig', cat(filterSoup(soup, (x, y) => { const [d, t] = foot(x, y); return !(Math.abs(t) > 13 && d > lim(t + (t > 0 ? 40 : 0))); }), bar({ y0, k })));
}
// C: bovenkaak met torus, steg op 4 implantaten (14–24)
{
  const { soup, truth } = anatomicJaw({ jaw: 'upper', torus: true }), { y0, k } = truth.archY;
  const b = bar({ y0, k, x0: -16, x1: 16, implants: [-15, -6, 6, 15], zBot: 1.6, h: 3.6 }); const q = quality(weld(b, 1e-5)); console.log('steg C gesloten', q.watertight, 'niet-manifold', q.nonManifold);
  save('bk_steg_4impl', cat(soup, b));
}
// W (v83): bovenkaak en onderkaak in occlusie, elk met een beetwal; de wallen raken elkaar in het occlusievlak.
// Wereld = assen van de bovenkaak (occlusaal +z). De onderkaak staat 180° om y gedraaid met de kam op z = H.
// Het contactvlak loopt voor iets hoger (10,7 mm boven de bovenkam) dan achter (9,3 mm) en kantelt zijdelings 0,9°.
{
  const H = 20, plane = (x, y) => 10 + 0.05 * (y - 18) + 0.015 * x;
  const up = anatomicJaw({ jaw: 'upper' }), lo = anatomicJaw({ jaw: 'lower' });
  const toWorld = s => { const o = new Float32Array(s.length); for (let i = 0; i < s.length; i += 3) { o[i] = -s[i]; o[i + 1] = s[i + 1]; o[i + 2] = H - s[i + 2]; } return o; };
  // wal langs y = y0 − k x² (eigen assen van de kaak): voor `front` mm labiaal van de kam, 6 mm breed voor, 9 mm achter;
  // onderkant 2 mm onder de kam, bovenkant top(x, y) per hoekpunt (vlak, met afgeronde randen)
  function rim({ y0, k, x0, x1, top, front, wF = 6, wB = 9, step = 1, bottom = null }) {
    const ring = x => {
      const cy = y0 - k * x * x, tx = 1, ty = -2 * k * x, l = Math.hypot(tx, ty), bx = -ty / l, by = tx / l;
      const u = Math.min(1, Math.abs(x) / 16), f = 1 - u * u * (3 - 2 * u), off = front * f, wd = wF + (wB - wF) * (1 - f), r = 1, hw = wd / 2; // glad (een wal heeft geen knik)
      const P = (b, dz, fromTop) => { const px = x + bx * (off + b), py = cy + by * (off + b); return [px, py, fromTop ? top(px, py) - dz : bottom ? bottom(px, py, dz) : dz]; };
      return [P(-hw, -2, false), P(hw, -2, false), P(hw, r, true), P(hw - 0.3 * r, 0.3 * r, true), P(hw - r, 0, true), P(-hw + r, 0, true), P(-hw + 0.3 * r, 0.3 * r, true), P(-hw, r, true)];
    };
    const segs = [];
    for (let x = x0; x < x1 - 1e-9; x += step) { const xe = Math.min(x1, x + step); segs.push(w.Manifold.hull([...ring(x - 0.03), ...ring(xe + 0.03)])); }
    const u = w.Manifold.union(segs), soup = fromManifold(u); u.delete(); for (const s of segs) s.delete();
    return soup;
  }
  const rU = rim({ y0: up.truth.archY.y0, k: up.truth.archY.k, x0: -22, x1: 22, top: (x, y) => plane(x, y), front: 4 });
  const rL = toWorld(rim({ y0: lo.truth.archY.y0, k: lo.truth.archY.k, x0: -24, x1: 24, top: (x, y) => H - plane(-x, y), front: 2 }));
  for (const [n, s] of [['BK-wal', rU], ['OK-wal', rL]]) { const q = quality(weld(s, 1e-5)); console.log(n, 'gesloten', q.watertight, 'delen', q.components); }
  save('w_bk', up.soup); save('w_ok', toWorld(lo.soup)); save('w_wallen', cat(rU, rL));
  // T (v90): een langere bovenkaak (kam tot 29 mm opzij: ruimte voor de 7-en; de demokaken zijn daarvoor te kort) met een
  // hangend tuber: 3,5 mm bult op het einde van de kam, onder het distale deel van de 7 (demo.js). Met één bovenwal
  // (vlak als bij W, onderkant 2 mm onder de kam en op het tuber mee omhoog), en dezelfde kaak zonder tuber.
  const upT = anatomicJaw({ jaw: 'upper', xEnd: 29, tuber: 3.5 }), upL = anatomicJaw({ jaw: 'upper', xEnd: 29 });
  const rUT = rim({ y0: upT.truth.archY.y0, k: upT.truth.archY.k, x0: -27, x1: 27, top: (x, y) => plane(x, y), front: 4, bottom: (x, y, dz) => Math.max(dz, upT.truth.heightAt(x, y) + dz) });
  { const q = quality(weld(rUT, 1e-5)); console.log('BK-wal tuber gesloten', q.watertight, 'delen', q.components); }
  save('t_bk_tuber', upT.soup); save('t_wal_tuber', rUT); save('t_bk_lang', upL.soup);
}
// F (v89): weefselzijde van een product met dunne vinnen: flapjes van 0,2–0,4 mm dik (beide kanten meegenomen), zoals
// bij de echte gescande beetplaat (V_binnenkant_wal, labiaal van de voorkam). Demo-bovenkaak als weefselzijde met twee
// rechte vinnen (labiaal in het front, buccaal rechts), twee omgeslagen flapjes langs het oppervlak (labiaal links met
// een spleet van 0,08 mm; labiaal rechts aangedrukt: de lagen snijden het oppervlak, zoals een scanner dat maakt) en
// een vin dwars over de plooi (wordt bij het bijsnijden een vin aan de rand). Plus dezelfde weefselzijde zonder
// vinnen: die moet precies hetzelfde blijven als zonder v89.
{
  const { soup } = anatomicJaw({ jaw: 'upper' });
  let m = weld(soup, 1e-5);
  for (const o of [
    { axis: 'x', at: 38, from: -6, to: 6, depth: 1.5, t: 0.3 },                       // labiaal, front (12 mm)
    { axis: 'y', at: -16, from: 21, to: 27, depth: 1.2, t: 0.2 },                     // buccaal rechts
    { axis: 'x', at: 36, from: 8, to: 14, shape: 'flap', width: 1.5, t: 0.4, c: 0.08 },  // omgeslagen, labiaal links
    { axis: 'x', at: 37, from: -14, to: -8, shape: 'flap', width: 1.2, t: 0.3, c: -0.04 }, // aangedrukt, labiaal rechts
    { axis: 'y', at: 17, from: 30, to: 40, depth: 1.2, t: 0.3 },                      // dwars over de plooi links
  ]) m = insertBlade(m, o);
  const q = quality(m); console.log('vinnen: niet-manifold', q.nonManifold, 'omgedraaid', q.flipped, 'delen', q.components, 'randen', q.holes);
  save('bk_vinnen_weefselzijde', toSoup(m));
  save('bk_glad_weefselzijde', soup);
}
// L (v94): voorbeelden waaruit de maat van de tanden moet volgen. Waswallen met de lijnen die een tandarts erin kerft (middellijn,
// hoektanden op een bekende booglengte, lachlijn) en een oude prothese met tanden van een bekende maat, op de lange bovenkaak (T) en de
// demo-onderkaak.
{
  const { placeTeeth, archFrame } = await import(J + 'setup.js'), { occlusalAxis, autoLandmarks } = await import(J + 'analysis.js'), A = await import(J + 'anatomy.js'), { TriBVH } = await import(J + 'bvh.js'), { biteRim } = await import(J + 'construct.js'), { ArchRow, contactPack } = await import(J + 'arrange.js'), THREE = await import('three');
  const upper = anatomicJaw({ jaw: 'upper', xEnd: 29 }), lower = anatomicJaw({ jaw: 'lower' }), plane = h => (x, y) => h + 0.05 * (y - 18) + 0.01 * x;
  function lined({ y0, k }, { x1, top, front, lines, smile = null, wF = 6, wB = 9 }) {
    const at = x => { const l = Math.hypot(1, 2 * k * x), b = [2 * k * x / l, 1 / l], u = Math.min(1, Math.abs(x) / 16), f = 1 - u * u * (3 - 2 * u), o = front * f; return { c: [x + b[0] * o, y0 - k * x * x + b[1] * o], b, t: [1 / l, -2 * k * x / l], hw: (wF + (wB - wF) * (1 - f)) / 2 }; };
    const ring = x => { const q = at(x), h = q.hw, P = (b, dz, up) => { const px = q.c[0] + q.b[0] * b, py = q.c[1] + q.b[1] * b; return [px, py, up ? top(px, py) - dz : dz]; }; return [P(-h, -2, false), P(h, -2, false), P(h, 1, true), P(h - 0.3, 0.3, true), P(h - 1, 0, true), P(-h + 1, 0, true), P(-h + 0.3, 0.3, true), P(-h, 1, true)]; };
    const segs = []; for (let x = -x1; x < x1 - 1e-9; x++) segs.push(w.Manifold.hull([...ring(x - 0.03), ...ring(Math.min(x1, x + 1) + 0.03)])); let u = w.Manifold.union(segs);
    const edge = x => { const q = at(x); return [q.c[0] + q.b[0] * q.hw, q.c[1] + q.b[1] * q.hw]; }, xOf = s => { let a = 0, x = 0, p = edge(0); while (a < Math.abs(s)) { x += 0.05; const n = edge(x); a += Math.hypot(n[0] - p[0], n[1] - p[1]); p = n; } return Math.sign(s) * x; }, cut = []; // s = booglengte langs de labiale rand
    for (const s of lines) { const q = at(xOf(s)), z = top(...edge(xOf(s))), d = 0.6, v = 0.5 * (1 + 1 / d); cut.push(w.Manifold.hull([z + 1, z - 8].flatMap(h => [[q.hw + 1, v], [q.hw + 1, -v], [q.hw - d, 0]].map(([b, t]) => [q.c[0] + q.b[0] * b + q.t[0] * t, q.c[1] + q.b[1] * b + q.t[1] * t, h])))); }
    if (smile) for (let x = -13; x < 13; x++) cut.push(w.Manifold.hull([x - 0.02, x + 1.02].flatMap(g => { const q = at(g), z = top(...edge(g)) - smile; return [[q.hw + 1, 1.5], [q.hw + 1, -1.5], [q.hw - 0.5, 0]].map(([b, dz]) => [q.c[0] + q.b[0] * b, q.c[1] + q.b[1] * b, z + dz]); })));
    const c = w.Manifold.union(cut), n = u.subtract(c), soup = fromManifold(n); u.delete(); c.delete(); n.delete(); return soup;
  }
  save('t_wal_lijnen', lined(upper.truth.archY, { x1: 27, top: plane(13), front: 4, lines: [0, -24, 24], smile: 11 })); save('ok_wal_lijnen', lined(lower.truth.archY, { x1: 24, top: plane(9), front: 2, lines: [0, -17, 17] }));
  // oude prothese: tanden van 92 % met een strook tandvlees ertussen, op de kam van dezelfde kaak
  const info = occlusalAxis(upper.soup), F = archFrame(autoLandmarks(upper.soup, info), 'upper', info.axis), T = new TriBVH(upper.soup), cast = (o, d) => { const t = T.ray(...o, ...d, 1e-6, 1e5); return Number.isFinite(t) ? { point: o.map((v, i) => v + d[i] * t) } : null; }, { an } = A.analyseJaw(cast, F, {}), arch = A.setupArch(an, { concept: 'gysi', scale: 0.92, extend: 6 });
  const ids = [1, 2, 3, 4, 5, 6, 7].flatMap(t => [10 + t, 20 + t]), objs = placeTeeth(ids, F, { arch, scale: 0.92, occlusalHeight: s => 12.5 - s * 0.07 }).map(t => { const o = new THREE.Object3D(); o.position.copy(t.position); o.quaternion.copy(t.quaternion); o.userData = { fdi: t.fdi, soup: t.soup }; o.updateMatrix(); return o; }); contactPack(new ArchRow(F, arch), objs, { overlap: 0.05 }); // buren raken elkaar, zoals in een echte prothese
  const teeth = objs.map(q => { q.updateMatrix(); const t = q.userData, m = q.matrix, v = new THREE.Vector3(), o = new Float32Array(t.soup.length); for (let i = 0; i < o.length; i += 3) v.set(t.soup[i], t.soup[i + 1], t.soup[i + 2]).applyMatrix4(m).toArray(o, i); return o; });
  save('t_oud_92', cat(...teeth, biteRim(F, { width: 9, height: 4.5, embed: 1, arch })));
  // beetplaat met een waswal met lijnen, apart gescand: een halve slag gedraaid, ondersteboven en 60 mm verderop. Het programma moet hem
  // zelf weer op de kaak passen (passen.js)
  const { trimByOutline } = await import(J + 'trim.js'), { shell } = await import(J + 'shell.js'), under = trimByOutline(upper.soup, A.proposeOutline(cast, an, 'beetplaat').points, F.N).soup, wax = lined(upper.truth.archY, { x1: 26, top: plane(12), front: 4, lines: [0, -22.5, 22.5] });
  const loose = cat(shell(under, { gap: 0, wall: 2 }), wax.map((v, i) => i % 3 === 2 ? Math.max(v, 1) : v)), turn = new THREE.Matrix4().makeTranslation(60, -25, 40).multiply(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(0.7, 0.5, 0.2).normalize(), 2.6)), v = new THREE.Vector3(); for (let i = 0; i < loose.length; i += 3) v.set(loose[i], loose[i + 1], loose[i + 2]).applyMatrix4(turn).toArray(loose, i);
  save('t_plaat_los', loose);
}
