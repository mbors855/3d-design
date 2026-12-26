// Headless tests (Node 20+):  node tests/run.mjs      (--snel, --alleen=<tekst>, --taken=<n>; zie tests/verdeel.mjs)
// Dekken de rekenmodules die in v61 zijn toegevoegd of op echte scans zijn aangepast.
import assert from 'node:assert/strict';
import './setup.mjs';
import { runParallel, claim, report, finish } from './verdeel.mjs';
await runParallel(new URL(import.meta.url).pathname); // hoofdproces: verdeelt en eindigt hier; een kopie gaat door
const J = '../js/';
const { parseName, parse3ox, parseInf, universalToFDI, jawOfTooth, analyseOrders, simulatePrint, classifyGeometry, levenshtein, orderStem } = await import(J + 'orders.js');
const { listZip, readZipEntry } = await import(J + 'unzip.js');
const { makeZip } = await import(J + 'zip.js');
const { weld, quality, tidySheet, boundaryLoops, pointToSurfaceDistances, toSoup: toSoupOf } = await import(J + 'mesh.js');
const { shell } = await import(J + 'shell.js');
const { extractIntaglio } = await import(J + 'intaglio.js');
const { demoJaw } = await import(J + 'demo.js');
const { autoLandmarks, occlusalAxis } = await import(J + 'analysis.js');
const { Sculpt } = await import(J + 'sculpt.js');
const { anatomicJaw } = await import(J + 'demo.js');
const { archFrame } = await import(J + 'setup.js');
const A = await import(J + 'anatomy.js');
const { validContour } = await import(J + 'contour.js');
// eenvoudige 'straal van boven' voor hoogtevelden (z = occlusaal), zonder three.js
function verticalCaster(soup, cell = 1) {
  const grid = new Map(), key = (x, y) => Math.floor(x / cell) + ',' + Math.floor(y / cell);
  for (let f = 0; f < soup.length / 9; f++) { const o = f * 9, xs = [soup[o], soup[o + 3], soup[o + 6]], ys = [soup[o + 1], soup[o + 4], soup[o + 7]];
    for (let x = Math.floor(Math.min(...xs) / cell); x <= Math.floor(Math.max(...xs) / cell); x++) for (let y = Math.floor(Math.min(...ys) / cell); y <= Math.floor(Math.max(...ys) / cell); y++) { const k = x + ',' + y; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(f); } }
  return (o, d) => {
    let best = null;
    for (const f of grid.get(key(o[0], o[1])) ?? []) {
      const b = f * 9, ax = soup[b], ay = soup[b + 1], bx = soup[b + 3], by = soup[b + 4], cx = soup[b + 6], cy = soup[b + 7];
      const det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(det) < 1e-12) continue;
      const w1 = ((by - cy) * (o[0] - cx) + (cx - bx) * (o[1] - cy)) / det, w2 = ((cy - ay) * (o[0] - cx) + (ax - cx) * (o[1] - cy)) / det, w3 = 1 - w1 - w2;
      if (w1 < -1e-9 || w2 < -1e-9 || w3 < -1e-9) continue;
      const z = w1 * soup[b + 2] + w2 * soup[b + 5] + w3 * soup[b + 8];
      if (z < o[2] && (!best || z > best[2])) best = [o[0], o[1], z];
    }
    return best ? { point: best } : null;
  };
}

// blok = tests met gedeelde voorbereiding: één testproces neemt het hele blok (de voorbereiding draait dan één keer)
let topNo = 0, blokNo = 0, inBlok = null;
async function blok(fn) {
  const names = [...fn.toString().matchAll(/await test\((['"`])((?:(?!\1).)*)\1/g)].map(m => m[2]), no = blokNo++;
  if (!await claim(`b${no}`, names)) return;
  inBlok = { no, n: 0 }; try { await fn(); } finally { inBlok = null; }
}
async function test(name, fn) {
  if (!await claim(inBlok ? `b${inBlok.no}.${inBlok.n++}` : `t${topNo++}`, name)) return;
  const t0 = performance.now(); let error = null;
  try { await fn(); } catch (e) { error = e?.message ?? String(e); }
  report({ name, ok: error == null, error, ms: performance.now() - t0 });
}

await test('naam: patiënt eerst', () => { const n = parseName('jansen 1234 beetplaat ok_0.stl'); assert.equal(n.orderNo, '1234'); assert.equal(n.product, 'beetplaat'); assert.equal(n.jaw, 'ok'); assert.equal(n.patient, 'jansen'); });
await test('naam: product eerst + hoofdletters', () => { const n = parseName('Lepel bk 5678 Pietersen_0_01.stl'); assert.equal(n.base, 'Lepel bk 5678 Pietersen'); assert.equal(n.jaw, 'bk'); assert.equal(n.patient, 'pietersen'); });
await test('naam: kaak vastgeplakt', () => { const n = parseName('devriesbk 0042.stl'); assert.equal(n.jaw, 'bk'); assert.equal(n.patient, 'devries'); });
await test('naam: ACTA met datum', () => { const n = parseName('bakker_bk_acta_19_11_2026.stl'); assert.equal(n.date, '2026-11-19'); assert.equal(n.orderNo, null); assert.equal(orderStem('bakker_bk_acta_19_11_2026.stl'), 'bakker_bk_acta_19_11_2026'); });
await test('naam: vp/vb en kleur', () => { assert.equal(parseName('van den linde vp copydenture 0123_1.stl').jaw, 'ok+bk'); const n = parseName('smit po a3.5 0777_2.stl'); assert.equal(n.shade, 'A3.5'); assert.equal(n.product, 'provisorium'); });
await test('universeel → FDI', () => { assert.equal(universalToFDI(18), 37); assert.equal(universalToFDI(1), 18); assert.equal(universalToFDI(16), 28); assert.equal(universalToFDI(32), 48); assert.equal(jawOfTooth(46), 'ok'); assert.equal(jawOfTooth(16), 'bk'); });
await test('3ox en inf lezen', () => {
  const ox = parse3ox(`<OrderInfo><ThreeShapeOrderNo>x 1234 lepel ok</ThreeShapeOrderNo><OperatorID>paula</OperatorID><CaseTypeID>Customized impression tray 37</CaseTypeID><DeliveryDate>2026-11-16T10:00:00Z</DeliveryDate><Material>"Denture base"</Material></OrderInfo><ModelElement displayName="Tray"><TypeID uNN="18" typeID="a" typeClass="CustomImpressionTray"/><Material displayName="Denture base" materialFamily="None">m</Material><CAMFile path="\\\\NAS\\x 1234 lepel ok_0.stl"/></ModelElement>`);
  assert.equal(ox.operator, 'paula'); assert.equal(ox.delivery, '2026-11-16'); assert.deepEqual(ox.elements[0].teeth, [37]); assert.deepEqual(ox.elements[0].cam, ['x 1234 lepel ok_0.stl']);
  const inf = parseInf('ThreeShapeOrderNo: x\r\nTooth No. / Type of restoration: 46/Temporary\r\nDelivery date: 2026-11-17\r\n'); assert.equal(inf.tooth, 46); assert.equal(inf.restorationType, 'Temporary');
});
await test('controles: kaak tegen FDI, spelling, fragment', () => {
  const m = (v, t = 5000) => ({ triangles: t, watertight: true, open: 0, nonManifold: 0, components: 1, volume: v, area: v, dims: [60, 50, 20], meanWall: 2, flatUp: 10 });
  const r = analyseOrders([
    { name: 'jansen 1111 lepel ok_0.stl', metrics: m(6000) }, { name: 'jansen 1111 lepel ok_0.inf', text: 'Tooth No. / Type of restoration: 16/Not specified' },
    { name: 'jansn 1111 lepel bk_0_00.stl', metrics: m(6000) }, { name: 'jansn 1111 lepel bk_0_01.stl', metrics: m(0.1, 100) },
  ], { today: '2026-01-01' });
  const all = r.orders.flatMap(o => o.issues.map(i => i[1])).join('\n');
  assert.match(all, /Naam zegt OK/); assert.match(all, /Spelling patiëntnaam/); assert.match(all, /mini-fragment/);
  assert.equal(r.patients.length, 1);
});
await test('levenshtein', () => { assert.equal(levenshtein('pietersen', 'pitersen'), 1); assert.equal(levenshtein('vandenberg', 'vandenbreg'), 2); });
await test('printsimulatie verdeelt over platen', () => {
  const parts = Array.from({ length: 20 }, (_, i) => ({ id: 'p' + i, label: 'p' + i, dims: [68, 55, 22], volume: 8000 }));
  const s = simulatePrint(parts, { printer: 'ultra50', orientation: 'staand' });
  assert.ok(s.plates.length >= 2 && s.plates.length <= 4, 'platen ' + s.plates.length); assert.equal(s.tooBig.length, 0);
  assert.equal(s.plates.reduce((a, p) => a + p.items.length, 0), 20); assert.ok(Math.abs(s.resinMl - 20 * 8 * 1.35) < 1);
});
await test('zip: schrijven en stapsgewijs lezen', async () => {
  const zip = makeZip([{ name: 'a.inf', data: 'hallo' }, { name: 'map/b.stl', data: new Uint8Array([1, 2, 3]) }]);
  const buf = zip instanceof Blob ? await zip.arrayBuffer() : (zip.buffer ? zip.buffer.slice(zip.byteOffset, zip.byteOffset + zip.byteLength) : zip);
  const e = await listZip(buf); assert.deepEqual(e.map(x => x.name), ['a.inf', 'map/b.stl']);
  assert.equal(new TextDecoder().decode(await readZipEntry(buf, e[0])), 'hallo');
});
await test('tidySheet: vlinderpunt wordt opgelost', () => {
  // twee driehoeken die elkaar in één punt raken + een los driehoekje
  // twee fijne vlakjes (raster) die elkaar in één hoekpunt raken + een los driehoekje
  const grid = (ox, oy, n = 6) => { const o = []; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = ox + i, y = oy + j; o.push(x, y, 0, x + 1, y, 0, x + 1, y + 1, 0, x, y, 0, x + 1, y + 1, 0, x, y + 1, 0); } return o; };
  const soup = Float32Array.from([...grid(0, 0), ...grid(-6, -6, 6), 50, 50, 0, 51, 50, 0, 50, 51, 0]);
  const before = weld(soup, 1e-6); assert.equal(boundaryLoops(before).branching, true);
  const t = tidySheet(before); assert.equal(boundaryLoops(t.mesh).branching, false); assert.ok(t.mesh.indices.length / 3 >= 60, 'faces ' + t.mesh.indices.length / 3);
});
const jaw = demoJaw();
const plate = shell(jaw, { gap: 0, wall: 2 });
await test('schaal op demo-kaak gesloten', () => { assert.equal(quality(weld(plate, 1e-5)).watertight, true); });
await test('weefselzijde terug uit gesloten plaat ≈ originele kaak', () => {
  const z = s => { let t = 0; for (let i = 2; i < s.length; i += 3) t += s[i]; return t / (s.length / 3); };
  const side = z(plate) > z(jaw) ? -1 : 1;
  const { soup } = extractIntaglio(plate, { side });
  const qa = quality(weld(soup, 1e-5)), qj = quality(weld(jaw, 1e-5));
  assert.ok(Math.abs(qa.area - qj.area) / qj.area < 0.08, `oppervlak ${qa.area.toFixed(0)} vs ${qj.area.toFixed(0)}`);
  const again = shell(soup, { gap: 0, wall: 2 }); assert.equal(quality(weld(again, 1e-5)).watertight, true);
  assert.ok(z(again) * -side > z(soup) * -side - 1e-6, 'nieuwe plaat groeit van het weefsel af');
});
await test('autoLandmarks: geen stack overflow bij veel punten', () => {
  const big = new Float32Array(jaw.length * 4); for (let k = 0; k < 4; k++) big.set(jaw, k * jaw.length);
  const lm = autoLandmarks(big, occlusalAxis(big)); assert.ok(lm.R && lm.M && lm.L);
});
await test('wand nergens dunner dan ingesteld (v69: buitenkant op de afstand tot de scan)', () => {
  const rep = { debug: true }; shell(jaw, { gap: 0, wall: 2 }, rep);
  assert.equal(rep.method, 'iso');
  const d = pointToSurfaceDistances(rep.outerSoup, jaw, { maxDist: 5 });
  let min = Infinity, max = 0; for (const x of d) { if (x < min) min = x; if (x > max && x !== Infinity) max = x; }
  assert.ok(min >= 2 - 0.02, 'dunste plek ' + min.toFixed(3));
  assert.ok(max <= 2 + 1.2, 'dikste plek ' + max.toFixed(3));
  // oude methode blijft beschikbaar (weefselblok)
  const r2 = {}; shell(jaw, { gap: 0, wall: 2, method: 'normal' }, r2); assert.ok(r2.maxScale >= 1 && r2.maxScale <= 1.3 + 1e-6);
});
await test('geometrie-indeling', () => {
  assert.equal(classifyGeometry({ volume: 0.5, triangles: 100, dims: [1, 1, 1] }), 'fragment');
  assert.equal(classifyGeometry({ volume: 150, triangles: 9000, dims: [8, 9, 7], meanWall: 1.3, flatUp: 2 }), 'provisorium');
  assert.equal(classifyGeometry({ volume: 15000, triangles: 9e4, dims: [65, 55, 25], meanWall: 3, flatUp: 600 }), 'beetwal');
  assert.equal(classifyGeometry({ volume: 5000, triangles: 9e4, dims: [65, 55, 20], meanWall: 1.9, flatUp: 60 }), 'plaat');
});

await test('penselen: toevoegen/wegnemen/gladmaken, pasvlak beschermd, blijft gesloten, ongedaan maken', () => {
  const vol = s => Math.abs(quality(weld(s, 1e-5)).volume);
  // pasvlak = punten die op de kaak liggen (binnenkant van de plaat)
  const onJaw = new Set(); const jw = weld(jaw, 1e-5); for (let i = 0; i < jw.positions.length; i += 3) onJaw.add(jw.positions[i].toFixed(3) + ',' + jw.positions[i + 1].toFixed(3) + ',' + jw.positions[i + 2].toFixed(3));
  const sc = new Sculpt(plate, { protect: (i, x, y, z) => onJaw.has(x.toFixed(3) + ',' + y.toFixed(3) + ',' + z.toFixed(3)) });
  assert.ok(sc.lockedCount > 0 && sc.lockedCount < sc.count, 'beschermd ' + sc.lockedCount);
  const locked = []; for (let i = 0; i < sc.count; i++) if (sc.locked[i]) locked.push(i, sc.positions[i * 3 + 2]);
  // midden van de buitenkant zoeken: hoogste niet-beschermde punt
  let top = -1; for (let i = 0; i < sc.count; i++) if (!sc.locked[i] && (top < 0 || sc.positions[i * 3 + 2] > sc.positions[top * 3 + 2])) top = i;
  const c = [sc.positions[top * 3], sc.positions[top * 3 + 1], sc.positions[top * 3 + 2]], n = [sc.normals[top * 3], sc.normals[top * 3 + 1], sc.normals[top * 3 + 2]];
  const v0 = vol(sc.toSoup());
  sc.begin(); for (let k = 0; k < 5; k++) sc.dab('add', c, n, { radius: 5, strength: 0.3 }); sc.end();
  const v1 = vol(sc.toSoup()); assert.ok(v1 > v0 + 5, `toevoegen ${v0.toFixed(0)} → ${v1.toFixed(0)}`);
  sc.begin(); for (let k = 0; k < 10; k++) sc.dab('remove', c, n, { radius: 5, strength: 0.3 }); sc.end();
  assert.ok(vol(sc.toSoup()) < v0, 'wegnemen');
  sc.begin(); for (let k = 0; k < 5; k++) sc.dab('smooth', c, n, { radius: 6, strength: 0.8 }); sc.end();
  for (let k = 0; k < locked.length; k += 2) assert.equal(sc.positions[locked[k] * 3 + 2], locked[k + 1], 'pasvlak bewoog');
  assert.equal(quality(weld(sc.toSoup(), 1e-5)).open, 0, 'open randen na bewerken');
  sc.undo(); sc.undo(); sc.undo(); assert.ok(Math.abs(vol(sc.toSoup()) - v0) < 1e-3, 'ongedaan maken');
  sc.redo(); assert.ok(Math.abs(vol(sc.toSoup()) - v1) < 1e-3, 'opnieuw');
  // verschuiven met symmetrie
  sc.grab(c, 4, { O: [0, c[1], 0], X: [1, 0, 0] }); sc.dragTo([0, 0, 1]); sc.release();
  assert.ok(sc.positions[top * 3 + 2] > c[2] + 0.5, 'verschuiven');
});

for (const jawName of ['upper', 'lower']) {
  await test(`anatomie ${jawName}: plooi, frenula, omtrek, zones, ideaal`, () => {
    const { soup, truth } = anatomicJaw({ jaw: jawName, torus: jawName === 'upper' });
    const lm = autoLandmarks(soup, { ...occlusalAxis(soup), axis: [0, 0, 1] });
    assert.ok(Math.abs(lm.M[1] - truth.M[1]) < 3, `M op de kam (y ${lm.M[1].toFixed(1)} vs ${truth.M[1]})`);
    const frame = archFrame(lm, jawName, [0, 0, 1]), cast = verticalCaster(soup);
    const an = A.analyseArch(cast, frame);
    const sd = an.profiles.filter(p => p.buccal?.sulcus).map(p => p.buccal.sulcus.d).sort((a, b) => a - b), med = sd[Math.floor(sd.length / 2)];
    assert.ok(Math.abs(med - truth.sulcusD) < 1, `plooi-afstand ${med.toFixed(1)} vs ${truth.sulcusD}`);
    assert.ok(Math.abs(an.stats.sulcusDepthMedian - truth.sulcusDepth) < 1, 'plooidiepte');
    const labial = an.frena.filter(f => f.side === 'buccal' && Math.abs(f.at[0]) < 4);
    assert.ok(labial.length >= 1, 'labiaal frenulum gevonden');
    assert.ok(an.frena.filter(f => f.side === 'buccal').length >= 3, 'drie buccale/labiale frenula');
    if (jawName === 'lower') assert.ok(an.frena.some(f => f.side === 'lingual'), 'tongriem gevonden');
    for (const kind of ['lepel', 'beetplaat']) { const o = A.proposeOutline(cast, an, kind); assert.ok(validContour(o.points.map(p => [p[0] * 10, p[1] * 10])), 'omtrek ' + kind + ' kruist zichzelf'); }
    // lepel ligt binnen de beetplaat (2 mm korter dan de plooi): gemiddeld hoger (dichter bij de kam)
    const h = pts => pts.reduce((t, p) => t + p[2], 0) / pts.length;
    assert.ok(h(A.proposeOutline(cast, an, 'lepel').points) > h(A.proposeOutline(cast, an, 'beetplaat').points) + 0.8, 'lepelrand korter dan beetplaatrand');
    const zi = A.tissueZones(soup, an);
    assert.equal(!!zi.torus, jawName === 'upper', 'torus-herkenning');
    const cnt = z => zi.zones.filter(v => v === z).length;
    assert.ok(cnt(A.ZONE.primary) > 0 && cnt(A.ZONE.relief) > 0 && cnt(A.ZONE.seal) > 0, 'alle zonetypes aanwezig');
    const id = A.idealizeScan(soup, zi, { frame });
    assert.ok(id.report.relieved > 0, 'ontlast'); if (jawName === 'upper') assert.ok(id.report.postDam > 0, 'post-dam');
    assert.equal(id.soup.length, soup.length, 'zelfde topologie');
  });
}

// ---------- v63: kamlijn, opstelling op de kam, plooiregel ----------
const T = await import(J + 'teeth.js');
const C = await import(J + 'construct.js');
const { placeTeeth } = await import(J + 'setup.js');
function crestSetup(jawName, asym = 1) {
  const { soup, truth } = anatomicJaw({ jaw: jawName, asym });
  const lm = autoLandmarks(soup, { ...occlusalAxis(soup), axis: [0, 0, 1] });
  const frame = archFrame(lm, jawName, [0, 0, 1]), cast = verticalCaster(soup);
  const { an } = A.analyseJaw(cast, frame);
  const world = (x, y) => [0, 1].map(i => frame.O[i] + frame.X[i] * x + frame.Y[i] * y);
  const dTruth = ([wx, wy]) => { let b = Infinity; for (let x = -truth.archY.xEnd; x <= truth.archY.xEnd; x += 0.1) b = Math.min(b, Math.hypot(wx - x, wy - truth.crestY(x))); return b; };
  const err = arch => { const e = []; for (let t = -0.85; t <= 0.85; t += 0.05) { const w = world(...arch(t)); if (Math.abs(w[0]) < truth.archY.xEnd - 2) e.push(dTruth(w)); } return Math.max(...e); };
  return { soup, truth, frame, cast, an, world, dTruth, err };
}
for (const jawName of ['upper', 'lower']) {
  await test(`kamlijn ${jawName}: gemeten boog volgt een scheve kam (beter dan parabool)`, () => {
    const { soup, frame, an, err } = crestSetup(jawName);
    const crest = A.crestArch(an), eC = err(crest);
    assert.ok(eC < 0.8, `kamlijn max ${eC.toFixed(2)} mm`);
    // een parabool door de klassieke referentiepunten (uiterste kampunten, zonder symmetrie-as) past slecht
    const lm0 = autoLandmarks(soup, { ...occlusalAxis(soup), axis: [0, 0, 1], symmetry: false }), f0 = archFrame(lm0, jawName, [0, 0, 1]);
    const par = T.formArch({ width: f0.width, depth: f0.depth }), toF = t => { const [x, y] = par(t); const w = [0, 1].map(i => f0.O[i] + f0.X[i] * x + f0.Y[i] * y); const d = [w[0] - frame.O[0], w[1] - frame.O[1]]; return [d[0] * frame.X[0] + d[1] * frame.X[1], d[0] * frame.Y[0] + d[1] * frame.Y[1]]; };
    const eP = err(toF);
    assert.ok(eP > eC + 0.3, `parabool ${eP.toFixed(2)} vs kamlijn ${eC.toFixed(2)}`);
  });
  await test(`opstelling ${jawName}: zijdelingse tanden boven de kam, front labiaal, occlusievlak volgens plooiregel`, () => {
    const { frame, an, world, dTruth, truth } = crestSetup(jawName);
    const arch = A.setupArch(an, { concept: 'gysi' }), rule = A.occlusalPlaneRule(an);
    const exp = jawName === 'upper' ? [-9 + 22, -9 + 18] : [-8 + 18, null];
    assert.ok(Math.abs(rule.front - exp[0]) < 1.5, `voor ${rule.front.toFixed(1)} vs ${exp[0]}`);
    if (exp[1] != null) assert.ok(Math.abs(rule.back - exp[1]) < 2, `achter ${rule.back.toFixed(1)}`);
    assert.ok(rule.back < rule.front, 'occlusievlak achter lager dan voor (t.o.v. de kam)');
    // v76: maat en aantal uit de kamlengte (tuber/pad vrij); de scheve kaak is kort: zonder 7-en, kleinere maat
    const fit = A.fitDentition(an);
    assert.ok(fit && fit.scale >= 0.88 && fit.scale <= 1.05, 'maat ' + fit?.scale);
    const ids = (jawName === 'upper' ? T.FDI_UPPER : T.FDI_LOWER).filter(i => i % 10 <= (fit.omit7 ? 6 : 7));
    const placed = placeTeeth(ids, frame, { arch: A.setupArch(an, { concept: 'gysi', scale: fit.scale }), occlusalHeight: rule.at, concept: 'gysi', scale: fit.scale });
    for (const t of placed) {
      const w = world(...t.arch2d), d = dTruth(w), type = t.fdi % 10;
      if (type >= 4 && type <= 6) assert.ok(d < (type === 4 ? 1.6 : 1.2), `${t.fdi} ${d.toFixed(2)} mm naast de kam`);
      if (type === 1 && jawName === 'upper') assert.ok(d > 2.5 && d < 5.5 && w[1] > truth.crestY(w[0]), `${t.fdi} labiaal ${d.toFixed(2)} mm`);
    }
    const last = Math.max(...placed.map(t => t.fdi % 10));
    const front = placed.find(t => t.fdi % 10 === 1).planeHeight, back = placed.find(t => t.fdi % 10 === last).planeHeight;
    assert.ok(Math.abs(front - rule.front) < 0.8 && back < front, `vlak ${front.toFixed(1)} → ${back.toFixed(1)}`);
    // beetwal op dezelfde boog met plooiregel-hoogte: gesloten
    const rim = C.biteRim(frame, { arch, height: t => rule.at(Math.abs(t), 1), width: 8, anteriorWidth: 5 });
    assert.ok(quality(weld(rim, 1e-6)).watertight, 'beetwal gesloten');
  });
}

await test('statiek: boven de kam ok, 3 mm buccaal en voorbij de kam worden gemeld', () => {
  const { frame, an } = crestSetup('lower', 0);
  const arch = A.setupArch(an), ids = T.FDI_LOWER;
  const placed = placeTeeth(ids, frame, { arch, occlusalHeight: 10 });
  const teeth = placed.map(t => ({ fdi: t.fdi, x: t.arch2d[0], y: t.arch2d[1] }));
  const rep = A.staticsReport(teeth, an);
  for (const r of rep.filter(r => [4, 5, 6].includes(r.fdi % 10))) assert.equal(r.level, 'ok', `${r.fdi}: ${r.msg}`);
  assert.ok(rep.some(r => r.fdi % 10 === 8 && r.beyond > 2 && r.level === 'warn'), 'verstandskies voorbij de pad gemeld');
  const t46 = placed.find(t => t.fdi === 46), ys = A.crestArch(an).points.map(p => p[1]); // verschuif 3 mm weg van het boogmidden
  const c = [0, Math.min(...ys) + 0.35 * (Math.max(...ys) - Math.min(...ys))], v = [t46.arch2d[0] - c[0], t46.arch2d[1] - c[1]], l = Math.hypot(...v);
  const moved = A.staticsReport([{ fdi: 46, x: t46.arch2d[0] + v[0] / l * 3, y: t46.arch2d[1] + v[1] / l * 3 }], an)[0];
  assert.equal(moved.level, 'warn', moved.msg); assert.ok(moved.offset > 2, 'buccaal');
});

// ---------- v64: scan voorbereiden, exacte uitsnede, aanvullen ----------
const PR = await import(J + 'prep.js');
const TR = await import(J + 'trim.js');
function dirtyJaw(jawName = 'upper') {
  const { soup, truth } = anatomicJaw({ jaw: jawName });
  const extra = [];
  const tri = (a, b, c) => extra.push(...a, ...b, ...c);
  // los eilandje (scanvlek) boven de kaak, sokkelplaat (groot!) 12 mm onder de kaak, dubbele facetten
  for (let i = 0; i < 6; i++) tri([60 + i, 0, 5], [61 + i, 0, 5], [60 + i, 1, 5]);
  for (let x = -40; x < 40; x += 4) for (let y = -25; y < 50; y += 4) { tri([x, y, -14], [x, y + 4, -14], [x + 4, y, -14]); tri([x + 4, y, -14], [x, y + 4, -14], [x + 4, y + 4, -14]); }
  for (let k = 0; k < 90; k++) extra.push(soup[k]);
  const all = new Float32Array(soup.length + extra.length); all.set(soup); all.set(extra, soup.length);
  // spikes: drie punten 3 mm omhoog trekken
  const spiked = all.slice(); const targets = [[0, 20], [10, 25], [-12, 22]];
  for (const [tx, ty] of targets) { let best = -1, bd = 1e9; for (let i = 0; i < soup.length; i += 3) { const d = Math.hypot(soup[i] - tx, soup[i + 1] - ty); if (d < bd) { bd = d; best = i; } }
    const ox = soup[best], oy = soup[best + 1], oz = soup[best + 2]; for (let i = 0; i < soup.length; i += 3) if (soup[i] === ox && soup[i + 1] === oy && soup[i + 2] === oz) spiked[i + 2] = oz + 3; }
  return { soup: spiked, clean: soup, truth };
}
await test('scan voorbereiden: eilandjes, spikes, dubbele facetten weg; punten niet verschoven', () => {
  const { soup, clean: orig } = dirtyJaw();
  const a = PR.analyzeScan(soup);
  assert.ok(a.components >= 3 && a.spikes >= 3, `analyse: ${a.components} delen, ${a.spikes} spikes`);
  const { soup: rep, report } = PR.repairScan(soup);
  assert.ok(report.spikes >= 3 && report.duplicate >= 10 && report.islands >= 1, JSON.stringify(report));
  const set = new Set(); for (let i = 0; i < orig.length; i += 3) set.add(orig[i] + ',' + orig[i + 1] + ',' + orig[i + 2]);
  for (let i = 0; i < report.designedFrom * 9; i += 3) assert.ok(set.has(rep[i] + ',' + rep[i + 1] + ',' + rep[i + 2]) || rep[i + 2] === -14, 'punt verschoven');
});
for (const jawName of ['upper', 'lower']) await test(`uitsnede ${jawName}: langs de omtrek, sokkel weg, pasvlak exact, één rand`, () => {
  const { soup } = dirtyJaw(jawName);
  const { soup: rep } = PR.repairScan(soup);
  const lm = autoLandmarks(rep, { ...occlusalAxis(rep), axis: [0, 0, 1] });
  const frame = archFrame(lm, jawName, [0, 0, 1]), cast = verticalCaster(rep);
  const an = A.analyseArch(cast, frame), ol = A.proposeOutline(cast, an, 'basis');
  const t = TR.trimByOutline(rep, ol.points, frame.N, { margin: 0 });
  const m = weld(t.soup, 1e-6), q = quality(m);
  assert.equal(q.holes, 1, `${q.holes} randen`); assert.equal(q.nonManifold, 0);
  let minZ = Infinity; for (let i = 2; i < t.soup.length; i += 3) minZ = Math.min(minZ, t.soup[i]);
  assert.ok(minZ > -13, 'sokkel verwijderd');
  assert.ok(t.report.kept > 1000 && t.report.clipped > 50, JSON.stringify(t.report));
  // rand ligt op de omtrek: geprojecteerde randpunten op ≤ 0,05 mm van de gladde lijn
  const basis = TR.axisBasis(frame.N), field = new TR.PolygonField(t.polygon), loops = boundaryLoops(m).loops;
  const origV = new Set(); for (let i = 0; i < rep.length; i += 3) origV.add(rep[i] + ',' + rep[i + 1] + ',' + rep[i + 2]);
  let worst = 0, onLine = 0, scanEdge = 0;
  for (const v of loops[0]) { const P = [m.positions[v * 3], m.positions[v * 3 + 1], m.positions[v * 3 + 2]], [u, w] = basis.project(P), d = field.distance(u, w);
    if (origV.has(P.join(',')) && d > 0.05) { scanEdge++; continue; } // omtrek ligt hier buiten de scan: rand = scanrand
    worst = Math.max(worst, d); onLine++; }
  assert.ok(worst < 0.05, `rand ${worst.toFixed(3)} mm naast de lijn`);
  assert.ok(onLine > scanEdge, `${onLine} op de lijn, ${scanEdge} op de scanrand`);
  // met marge 4 mm: groter
  const t4 = TR.trimByOutline(rep, ol.points, frame.N, { margin: 4 });
  assert.ok(t4.soup.length > t.soup.length * 1.1, 'marge vergroot de uitsnede');
});
await test('aanvullen: scan die vóór de plooi ophoudt wordt verlengd (ontworpen deel apart, geen naden)', () => {
  const { soup } = anatomicJaw({ jaw: 'upper' });
  const lm = autoLandmarks(soup, { ...occlusalAxis(soup), axis: [0, 0, 1] });
  const frame = archFrame(lm, 'upper', [0, 0, 1]), cast = verticalCaster(soup);
  const an = A.analyseArch(cast, frame);
  // scan houdt 3 mm buccaal van de kam op (zoals de weefselzijde van een 3Shape-beetplaat): omtrek op 3 mm
  const pts = an.profiles.filter(p => p.buccal?.pts?.length > 8).map(p => p.buccal.pts.find(q => q.d >= 3).p);
  const pal = [[0, 5, 0]]; // palatinaal binnen de boog: omtrek sluiten via de achterkant
  const short = TR.trimByOutline(soup, [...pts, [pts.at(-1)[0], pts.at(-1)[1] - 6, 0], [pts[0][0], pts[0][1] - 6, 0]], frame.N).soup;
  const an2 = A.analyseArch(verticalCaster(short), frame);
  assert.ok(an2.stats.edge > an2.stats.profiles * 0.6, 'plooi niet gescand');
  const ext = PR.extendBorder(short, { length: 6 });
  const m = weld(ext.soup, 1e-6), q = quality(m);
  assert.equal(q.nonManifold, 0); assert.equal(q.holes, 1);
  assert.ok(ext.soup.length / 9 > ext.report.designedFrom + 100, 'ontworpen facetten toegevoegd');
  const an3 = A.analyseArch(verticalCaster(ext.soup), frame);
  const reach = s => Math.max(...s.profiles.filter(p => p.buccal?.pts?.length).map(p => p.buccal.pts.at(-1).d));
  assert.ok(reach(an3) > reach(an2) + 3, `verder gescand: ${reach(an2).toFixed(1)} → ${reach(an3).toFixed(1)} mm`);
});

await test('was: ondersnijdingen langs een schuine insteekas opvullen, bewerken, scan onveranderd', async () => {
  const { WaxLayer } = await import(J + 'wax.js');
  const { soup } = anatomicJaw({ jaw: 'upper' });
  const a = 30 * Math.PI / 180, axis = [0, Math.sin(a), Math.cos(a)];
  const overhang = s2 => { let n = 0, tot = 0; for (let i = 0; i < s2.length; i += 9) { const u = [s2[i + 3] - s2[i], s2[i + 4] - s2[i + 1], s2[i + 5] - s2[i + 2]], v = [s2[i + 6] - s2[i], s2[i + 7] - s2[i + 1], s2[i + 8] - s2[i + 2]];
    const nn = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...nn); if (l < 1e-9) continue; tot += l; if ((nn[0] * axis[0] + nn[1] * axis[1] + nn[2] * axis[2]) / l < -0.02) n += l; } return n / tot; };
  const w = new WaxLayer(soup, axis), before = overhang(soup), r = w.blockout(2);
  assert.ok(before > 0.005 && r.changed > 50, `ondersnijding ${(before * 100).toFixed(1)}%, ${r.changed} punten was`);
  const after = overhang(w.waxedSoup());
  assert.ok(after < before * 0.4, `na uitblokken ${(after * 100).toFixed(2)}% (was ${(before * 100).toFixed(1)}%)`);
  const st = w.stats(); w.snap(); w.brush('remove', [0, 30, 0], { radius: 50, strength: 100 }); assert.equal(w.stats().points, 0, 'wegnemen tot 0');
  w.undo(); assert.equal(w.stats().points, st.points, 'ongedaan maken');
  assert.deepEqual(Array.from(w.soup.slice(0, 30)), Array.from(soup.slice(0, 30)), 'scan onveranderd');
});

// ---------- v65: tandenbibliotheek, opstelling, articulator, inslijpen ----------
await blok(async () => {
  const THREE = await import('three');
  const BVH = await import('../vendor/three-mesh-bvh.module.js');
  THREE.BufferGeometry.prototype.computeBoundsTree = BVH.computeBoundsTree; THREE.Mesh.prototype.raycast = BVH.acceleratedRaycast;
  const { parseOFF } = await import(J + 'off.js');
  const L = await import(J + 'library.js');
  const { edgeMap } = await import(J + 'mesh.js');
  // open 'kroon': halve bol, hals open in het vlak z = 0 (exocad-lokaal: z = occlusaal)
  function crownOFF(rx = 4, ry = 3.5, rz = 5, seg = 24, rings = 10, closed = false) {
    const V = [], F = [];
    for (let r = 0; r <= rings; r++) { const t = r / rings * Math.PI / 2; for (let k = 0; k < seg; k++) { const a = k / seg * 2 * Math.PI; V.push([rx * Math.cos(t) * Math.cos(a), ry * Math.cos(t) * Math.sin(a), rz * Math.sin(t) - 1]); } }
    const top = V.length; V.push([0, 0, rz - 1]);
    for (let r = 0; r < rings; r++) for (let k = 0; k < seg; k++) { const a = r * seg + k, b = r * seg + (k + 1) % seg, c = a + seg, d = b + seg; F.push([a, b, d], [a, d, c]); }
    for (let k = 0; k < seg; k++) F.push([rings * seg + k, rings * seg + (k + 1) % seg, top]);
    if (closed) { const bot = V.length; V.push([0, 0, -8]); for (let k = 0; k < seg; k++) F.push([(k + 1) % seg, k, bot]); } // 'wortel': gesloten tand
    const head = new TextEncoder().encode('OFF BINARY\n'), buf = new ArrayBuffer(head.length + 12 + V.length * 12 + F.length * 14), dv = new DataView(buf);
    new Uint8Array(buf).set(head); let p = head.length;
    dv.setInt32(p, V.length, true); dv.setInt32(p + 4, F.length, true); dv.setInt32(p + 8, 0, true); p += 12;
    for (const v of V) for (const c of v) { dv.setFloat32(p, c, true); p += 4; }
    for (const f of F) { dv.setUint16(p, 3, true); p += 2; for (const i of f) { dv.setInt32(p, i, true); p += 4; } }
    return new Uint8Array(buf);
  }
  const bowXML = jaw => { const q = jaw === 'upper' ? [1, 2] : [4, 3]; let x = '<ToothBow>';
    for (const qq of q) for (let t = 1; t <= 8; t++) { const side = (qq === 1 || qq === 4) ? -1 : 1, s = (t - 0.5) * 8, a = s / 40;
      x += `<ModelTooth><Number>${qq * 10 + t}</Number><Position><x>${side * 30 * Math.sin(a)}</x><y>${30 * Math.cos(a)}</y><z>0</z></Position><AxisOcclusal><x>0</x><y>${t <= 3 ? 0.17 : -0.1}</y><z>0.98</z></AxisOcclusal><AxisMesial><x>${-side * Math.cos(a)}</x><y>${Math.sin(a)}</y><z>0</z></AxisMesial></ModelTooth>`; }
    return x + '</ToothBow>'; };
  const fakeFiles = () => { const out = []; const add = (path, bytes) => out.push({ name: path.split('/').pop(), webkitRelativePath: path, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) });
    for (const j of ['upperjaw', 'lowerjaw']) { for (let t = 1; t <= 8; t++) add(`Lib/teeth/Test Set/${j}/${t}.eoff`, crownOFF(3 + t * 0.2)); add(`Lib/teeth/Test Set/${j}/1-reduced-thimble.eoff`, crownOFF()); add(`Lib/metadata/Test Set/${j}.xml`, new TextEncoder().encode(bowXML(j === 'upperjaw' ? 'upper' : 'lower'))); }
    return out; };

  await test('v65 OFF BINARY (exocad, 16-bits aantallen) inlezen', () => {
    const m = parseOFF(crownOFF());
    assert.equal(m.indices.length % 3, 0); assert.ok(m.positions.length / 3 > 200);
    assert.ok(Math.max(...m.indices) < m.positions.length / 3);
  });
  await test('v65 AES: FIPS-197-vectoren + WinZip-AES ontsleutelen met wachtwoord', async () => {
    const { expandKey, encryptBlock, ctrWinZip, decryptWinZip } = await import(J + 'aes.js');
    const o = new Uint32Array(4); encryptBlock(expandKey(Uint8Array.from({ length: 32 }, (_, i) => i)), 0x00112233, 0x44556677, 0x8899aabb, 0xccddeeff, o);
    assert.equal([...o].map(x => x.toString(16).padStart(8, '0')).join(''), '8ea2b7ca516745bfeafc49904b496089');
    const salt = crypto.getRandomValues(new Uint8Array(16)), pw = 'geheim';
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
    const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 1000, hash: 'SHA-1' }, base, 66 * 8));
    const plain = new TextEncoder().encode('elementen '.repeat(50)), enc = ctrWinZip(bits.subarray(0, 32), plain.slice());
    const blob = new Uint8Array(16 + 2 + enc.length + 10); blob.set(salt); blob.set(bits.subarray(64, 66), 16); blob.set(enc, 18);
    assert.equal(new TextDecoder().decode(await decryptWinZip(blob, pw, 3)), 'elementen '.repeat(50));
    await assert.rejects(() => decryptWinZip(blob, 'fout', 3), /wachtwoord/);
  });
  let set;
  await test('v65 bibliotheek: sets herkennen, thimble-varianten negeren, ToothBow lezen', async () => {
    const sets = await L.readLibraryFiles(fakeFiles());
    assert.equal(sets.length, 1); set = sets[0];
    assert.equal(set.name, 'Test Set'); assert.equal(Object.keys(set.teeth.upper).length, 8); assert.equal(set.bow.upper.length, 16);
    L.registerSet(set);
  });
  await test('v65 bibliotheek: kroon wordt gesloten, manifold element met wortelstomp (ook gespiegeld)', () => {
    for (const [fdi, mirror] of [[11, false], [21, true], [36, false], [46, true]]) {
      const t = L.libraryTooth(set, fdi, { rootLength: 4, mirror });
      const e = edgeMap(t.mesh); let open = 0, bad = 0; for (const v of e.values()) { if (v.count === 1) open++; else if (v.count > 2 || v.sameDir) bad++; }
      assert.equal(open, 0, `${fdi} open randen`); assert.equal(bad, 0, `${fdi} niet-manifold`);
      assert.ok(L.signedVolume(t.mesh.positions, t.mesh.indices) > 0, `${fdi} volume positief`);
      assert.ok(t.occlusalY > 3 && t.md > 5, `${fdi} maten`);
    }
  });
  await test('v65 bibliotheek: gesloten tand met wortel wordt op de halslijn afgesneden en krijgt een stomp', async () => {
    const files = [{ name: '1.eoff', webkitRelativePath: 'X/teeth/Wortel/upperjaw/1.eoff', arrayBuffer: async () => crownOFF(4, 3.5, 11, 24, 10, true).buffer }];
    const [ws] = await L.readLibraryFiles(files);
    const t = L.libraryTooth(ws, 11, { rootLength: 3 });
    const e = edgeMap(t.mesh); let open = 0; for (const v of e.values()) if (v.count !== 2 || v.sameDir) open++;
    assert.equal(open, 0, 'gesloten en manifold'); assert.ok(t.height > 8 && t.height < 12, `kroonhoogte ${t.height.toFixed(1)}`);
    let minY = Infinity; for (let i = 1; i < t.mesh.positions.length; i += 3) minY = Math.min(minY, t.mesh.positions[i]);
    assert.ok(minY > -4.5, `wortel ingekort tot de stomp (${minY.toFixed(1)})`);
  });
  await test('v65 bibliotheek: ideale standen (tip/torque/niveau) uit de ToothBow', () => {
    const id = L.bowIdeal(set, 'upper');
    assert.ok(id[11] && id[26]); assert.ok(id[11].torque > 5, `front torque ${id[11].torque}`); assert.ok(id[16].torque < -1, `molaar torque ${id[16].torque}`); assert.ok(Math.abs(id[11].level) < 5);
  });

  const { ArchRow, packRow, extents, moveAlong, rowState, morph } = await import(J + 'arrange.js');
  const frame = { O: [0, 0, 0], X: [1, 0, 0], Y: [0, 1, 0], N: [0, 0, 1] };
  const curve = t => [t * 25, 30 - 25 * t * t];
  const box = (w = 8) => { const g = new THREE.BoxGeometry(w, 8, 7); g.translate(0, 4, 0); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial()); m.userData.dims = { height: 8 }; return m; };
  const placeAt = (row, m, s) => { const f = row.at(s), p = row.to3D(f.p[0], f.p[1], 5); m.position.set(...p); const tx = new THREE.Vector3(f.t[0], f.t[1], 0), up = new THREE.Vector3(0, 0, 1); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(tx, up, new THREE.Vector3().crossVectors(tx, up))); m.updateMatrix(); m.updateMatrixWorld(); };
  await test('v65 rij: aansluiten op de middellijn (≤ 0,05 mm), slepen herschikt de buren', async () => {
    const row = new ArchRow(frame, curve), teeth = [-30, -18, -6, 7, 20, 33].map(s => { const m = box(); placeAt(row, m, s); return m; });
    packRow(row, teeth);
    const e = teeth.map(t => extents(row, t)).sort((a, b) => a.s - b.s);
    const { gapBetween } = await import(J + 'arrange.js');
    const ord = () => teeth.map(t => ({ t, s: rowState(row, t).s })).sort((x, y) => x.s - y.s).map(x => x.t);
    let o = ord(); for (let i = 1; i < o.length; i++) { const g = gapBetween(row, o[i - 1], o[i]); assert.ok(Math.abs(g) < 0.05, `contact ${i}: ${g.toFixed(3)} mm`); }
    assert.ok(Math.abs(e[2].s + e[3].s) < 0.1, `middellijn symmetrisch (${e[2].s.toFixed(2)} / ${e[3].s.toFixed(2)})`);
    // element 0 (meest rechts) over zijn buur heen slepen → volgorde wisselt, rij blijft gesloten
    const a = teeth[2], st = rowState(row, a); moveAlong(row, a, st.s - 12); packRow(row, teeth, { float: a }); packRow(row, teeth);
    const e2 = teeth.map(t => ({ t, ...extents(row, t) })).sort((x, y) => x.s - y.s);
    assert.equal(e2[1].t, a, 'versleept element staat nu op de tweede plek');
    o = ord(); for (let i = 1; i < o.length; i++) assert.ok(Math.abs(gapBetween(row, o[i - 1], o[i])) < 0.05, 'rij gesloten na slepen');
    // morphen maakt het element breder; aansluiten schuift de buren op
    const before = extents(row, teeth[5]).s; morph(teeth[3], 1.2, 1, 1); packRow(row, teeth);
    assert.ok(extents(row, teeth[5]).s > before + 1, 'buren schuiven op na morph');
  });

  const { articulatorPoints, mandiblePose } = await import(J + 'articulator.js');
  await test('v65 articulator: protrusie naar voren/omlaag, laterotrusie zijwaarts, starre beweging', () => {
    const fr = { O: [0, 0, 0], X: [-1, 0, 0], Y: [0, 1, 0], N: [0, 0, -1] }, pts = articulatorPoints(fr, [0, 45, -10], 'upper'); // bovenkaak: N omlaag, U = +z, voren = +y, dus patiënt-links = −x
    const I = pts.I.clone(), mv = (k, a) => { const M = mandiblePose(pts, k, a); return { i: I.clone().applyMatrix4(M), cl: pts.CL.clone().applyMatrix4(M), cr: pts.CR.clone().applyMatrix4(M) }; };
    const p = mv('protrusion', 4); assert.ok(p.i.y - I.y > 3 && p.i.z < I.z, 'protrusie');
    assert.ok(Math.abs(p.cl.distanceTo(p.cr) - pts.CL.distanceTo(pts.CR)) < 1e-6, 'condylusafstand blijft');
    const r = mv('right', 4); assert.ok(r.i.x - I.x > 3, 'naar rechts = +x'); assert.ok(r.cl.y > pts.CL.y + 2, 'balanscondylus naar voren');
    const l = mv('left', 4); assert.ok(I.x - l.i.x > 3, 'naar links = −x');
    const o = mv('open', 10); assert.ok(o.i.z < I.z - 10, 'openen: incisaal omlaag');
  });

  const { grindStep } = await import(J + 'grind.js');
  const { contactsFor } = await import(J + 'contacts.js');
  await test('v65 inslijpen: penetratie verdwijnt tot contact, alleen het doelelement verandert', () => {
    const mk = (y) => { let g = new THREE.SphereGeometry(4, 48, 32); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = (g.index ? g : g); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial()); m.userData.dims = { height: 1 }; m.position.set(0, y, 0); m.updateMatrixWorld(); g.computeBoundsTree(); return m; };
    const a = mk(0), b = mk(7.4); // 0,6 mm overlap
    const before = contactsFor(a, [b], { color: false, max: 2 }).min;
    assert.ok(before < -0.3, `start penetratie ${before}`);
    const bPos = b.geometry.getAttribute('position').array.slice();
    const r = grindStep([a], [b], { cervicalProtect: -10, maxTotal: 2 });
    const after = contactsFor(a, [b], { color: false, max: 2 }).min;
    assert.ok(r.verts > 10 && after > -0.03, `na slijpen ${after.toFixed(3)}`);
    assert.deepEqual(Array.from(b.geometry.getAttribute('position').array), Array.from(bPos), 'antagonist onveranderd');
  });
});

// ---------- v65.3: scanbewerking ----------
await blok(async () => {
  const E = await import(J + 'scan-edit.js');
  const { demoJaw } = await import(J + 'demo.js');
  const { weld, boundaryLoops, edgeMap } = await import(J + 'mesh.js');
  const jaw = demoJaw({ step: 1.0 }), n0 = jaw.length / 9;
  const bounds = s => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < s.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], s[i + k]); hi[k] = Math.max(hi[k], s[i + k]); } return { lo, hi }; };
  const B = bounds(jaw);
  await test('v65.3 scan: vlak afsnijden snijdt exact op het vlak en houdt de juiste kant', () => {
    const z = (B.lo[2] + B.hi[2]) / 2, cut = E.planeCut(jaw, [0, 0, z], [0, 0, 1]), b = bounds(cut);
    assert.ok(cut.length < jaw.length && cut.length > 0);
    assert.ok(Math.abs(b.lo[2] - z) < 1e-4, `onderkant op het vlak (${b.lo[2].toFixed(4)} vs ${z.toFixed(4)})`);
    assert.ok(Math.abs(b.hi[2] - B.hi[2]) < 1e-6, 'bovenkant onveranderd');
    // gesneden rand is één nette lijn: geen niet-manifold randen erbij
    const m = weld(cut, 1e-5); let bad = 0; for (const v of edgeMap(m).values()) if (v.count > 2) bad++; assert.equal(bad, 0);
  });
  await test('v65.3 scan: lasso (door en door / alleen zichtbaar) en gum selecteren de juiste driehoeken', () => {
    const cx = (B.lo[0] + B.hi[0]) / 2, cy = (B.lo[1] + B.hi[1]) / 2;
    const project = (x, y, z) => [x, y, z]; // bovenaanzicht, 1 mm = 1 px
    const poly = [[cx - 5, cy - 5], [cx + 5, cy - 5], [cx + 5, cy + 5], [cx - 5, cy + 5]];
    const all = E.lassoMask(jaw, poly, project), front = E.lassoMask(jaw, poly, project, { viewDir: [0, 0, -1], frontOnly: true });
    assert.ok(E.countMask(all) > 0 && E.countMask(front) <= E.countMask(all));
    for (let f = 0; f < n0; f++) if (all[f]) { const x = (jaw[f * 9] + jaw[f * 9 + 3] + jaw[f * 9 + 6]) / 3; assert.ok(Math.abs(x - cx) <= 5.01); }
    const del = E.deleteMask(jaw, all); assert.equal(del.length / 9, n0 - E.countMask(all));
    // strakke rand: zelfde aantal driehoeken, de oorspronkelijke buitenrand onveranderd
    const clean = E.deleteMaskClean(jaw, all); assert.ok(clean.length <= del.length && clean.length > del.length * 0.98);
    const rimKey = s2 => { const m = weld(s2, 1e-5); const L = boundaryLoops(m).loops; const big = L.reduce((a, b) => b.length > a.length ? b : a); return big.map(v => [0, 1, 2].map(c => m.positions[v * 3 + c].toFixed(3)).join()).sort().join('|'); };
    assert.equal(rimKey(clean), rimKey(jaw), 'buitenrand exact behouden');
    const sm = E.sphereMask(jaw, [jaw[0], jaw[1], jaw[2]], 2); assert.ok(sm[0] === 1 && E.countMask(sm) < n0 / 4);
  });
  await test('v66 scan: rand opschonen geeft één vloeiende rand zonder oortjes, binnenpunten blijven', () => {
    // gerafelde rand maken: losse driehoekjes aan de rand + gaatje + nul-lange snijranden
    const rough = E.planeCut(jaw, [0, 0, (B.lo[2] + B.hi[2]) / 2], [0, 0, 1]);
    const mid = Math.floor(rough.length / 18) * 9, holed = E.deleteMask(rough, E.sphereMask(rough, [rough[mid], rough[mid + 1], rough[mid + 2]], 1.2));
    const r = E.cleanRim(holed);
    const m = weld(r.soup, 1e-5), e = edgeMap(m); let ears = 0, nm = 0; const fb = new Uint8Array(m.indices.length / 3);
    for (const v of e.values()) { if (v.count > 2) nm++; if (v.count === 1) fb[v.faces[0]]++; } for (const c of fb) if (c >= 2) ears++;
    assert.equal(ears, 0, 'geen oortjes'); assert.equal(nm, 0, 'manifold'); assert.ok(r.loops <= boundaryLoops(weld(rough, 1e-5)).loops.length, 'gaatje dicht');
    const so = E.smoothOutline([[0, 0, 0], [10, 0, 0], [10, 10, 0], [5, 4, 0], [0, 10, 0]], 6); assert.equal(so.length, 5);
  });
  await test('v65.3 scan: losse delen weg, gladmaken laat de rand en de rest ongemoeid, gaten dicht', () => {
    // los eilandje toevoegen
    const island = new Float32Array([100, 100, 0, 101, 100, 0, 100, 101, 0]), withIsland = new Float32Array(jaw.length + 9); withIsland.set(jaw); withIsland.set(island, jaw.length);
    const k = E.keepLargest(withIsland); assert.equal(k.removed, 1); assert.equal(k.soup.length, jaw.length);
    const mask = new Uint8Array(n0); for (let f = 0; f < n0; f += 3) mask[f] = 1;
    const sm = E.smoothMask(jaw, mask, { iterations: 2 }), b2 = bounds(sm);
    assert.equal(sm.length, jaw.length); for (let k2 = 0; k2 < 3; k2++) assert.ok(Math.abs(b2.lo[k2] - B.lo[k2]) < 1.5);
    // gat maken en dichten
    // punt ver van de scanrand: het hoekpunt dat het verst van alle randpunten ligt
    const wm = weld(jaw, 1e-5), rim = boundaryLoops(wm).loops.flat(); let far = 0, fd = -1;
    for (let v = 0; v < wm.positions.length / 3; v++) { let d = Infinity; for (const r of rim) d = Math.min(d, Math.hypot(wm.positions[v * 3] - wm.positions[r * 3], wm.positions[v * 3 + 1] - wm.positions[r * 3 + 1], wm.positions[v * 3 + 2] - wm.positions[r * 3 + 2])); if (d > fd) { fd = d; far = v; } }
    const hole = E.sphereMask(jaw, [wm.positions[far * 3], wm.positions[far * 3 + 1], wm.positions[far * 3 + 2]], 2.5);
    const holed = E.deleteMask(jaw, hole), loops = s => boundaryLoops(weld(s, 1e-5)).loops.length;
    assert.ok(loops(holed) > loops(jaw)); const c = E.closeHoles(holed); assert.ok(c.filled >= 1); assert.equal(loops(c.soup), loops(jaw));
  });
});

// ---------- v67: grote scans (snel lassen, uitsnijden met cache, vereenvoudigen met foutgrens) ----------
await blok(async () => {
  const M = await import(J + 'mesh.js'), TR = await import(J + 'trim.js'), D = await import(J + 'decimate.js');
  const { anatomicJaw: AJ } = await import(J + 'demo.js');
  // referentie: de oude weld met tekstsleutels
  const weldRef = (soup, tol) => { const inv = 1 / tol, map = new Map(), pos = [], idx = new Uint32Array(soup.length / 3);
    for (let i = 0; i < soup.length; i += 3) { const k = Math.round(soup[i] * inv) + ',' + Math.round(soup[i + 1] * inv) + ',' + Math.round(soup[i + 2] * inv); let id = map.get(k); if (id === undefined) { id = pos.length / 3; map.set(k, id); pos.push(soup[i], soup[i + 1], soup[i + 2]); } idx[i / 3] = id; }
    return { positions: Float32Array.from(pos), indices: idx }; };
  // ruisige testkaak (onregelmatig, zoals een labscan)
  const noisy = (soup, amp = 0.004) => { const out = Float32Array.from(soup); const h = (x, y) => { const v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return v - Math.floor(v) - 0.5; }; for (let i = 0; i < out.length; i += 3) out[i + 2] += h(out[i], out[i + 1]) * 2 * amp; return out; };
  await test('v67 weld: snelle versie geeft exact dezelfde punten en indices', () => {
    const r = new Float32Array(9 * 5000); for (let i = 0; i < r.length; i++) r[i] = Math.round((Math.sin(i * 7.1) * 10) * 1e3) / 1e3 + (i % 7 === 0 ? 4e-6 : 0);
    for (const soup of [r, AJ({ jaw: 'lower' }).soup, Float32Array.from([-0.5e-5, 0, 0, 0.5e-5, 0, 0, 1, 1, 1])]) for (const tol of [1e-6, 1e-5, 1e-3]) {
      const a = weldRef(soup, tol), b = M.weld(soup, tol);
      assert.deepEqual(Array.from(b.indices), Array.from(a.indices)); assert.deepEqual(Array.from(b.positions), Array.from(a.positions));
    }
  });
  await test('v67 uitsnijden: tweede keer (cache) identiek, kant-test gelijk aan het teken van de afstand', () => {
    const { soup } = AJ({ jaw: 'upper', torus: true });
    const ring = [[-30, -2, 0], [-32, 14, 0], [-24, 30, 0], [-10, 38, 0], [0, 40, 0], [10, 38, 0], [24, 30, 0], [32, 14, 0], [30, -2, 0]];
    const a = TR.trimByOutline(soup, ring, [0, 0, 1]), b = TR.trimByOutline(soup, ring, [0, 0, 1]), c = TR.trimByOutline(soup, ring, [0.1, 0, 0.99]);
    assert.deepEqual(Array.from(a.soup), Array.from(b.soup)); assert.deepEqual(Array.from(a.faces), Array.from(b.faces));
    assert.ok(c.soup.length > 0 && c.soup.length !== a.soup.length, 'andere as = andere uitsnede (cache per as)');
    const field = new TR.PolygonField(a.polygon);
    for (let i = 0; i < 4000; i++) { const x = Math.sin(i) * 40, y = 20 + Math.cos(i * 1.3) * 25, s1 = field.side(x, y), s2 = field.signed(x, y); assert.equal(s1 < 0, s2 < 0 && s2 !== 0); }
  });
  await test('v67 vereenvoudigen: elk origineel punt binnen 0,01 mm, rand exact, manifold, alleen originele punten', () => {
    const soup = noisy(AJ({ jaw: 'lower', step: 0.2 }).soup), mesh = M.weld(soup, 1e-6);
    const r = D.simplifyMesh(mesh, { tolerance: 0.01 }), q = M.quality(r.mesh), q0 = M.quality(mesh);
    assert.ok(r.report.after < r.report.before * 0.6, `te weinig vereenvoudigd: ${r.report.before} → ${r.report.after}`);
    assert.equal(q.nonManifold, 0); assert.equal(q.flipped, 0); assert.equal(q.degenerate, 0); assert.equal(q.components, q0.components); assert.equal(q.open, q0.open); assert.equal(q.holes, q0.holes);
    const d = M.pointToSurfaceDistances(mesh.positions, M.toSoup(r.mesh), { maxDist: 0.2, cell: 0.5 });
    let mx = 0; for (const x of d) mx = Math.max(mx, x);
    assert.ok(mx <= 0.01 + 1e-6, `afwijking ${mx.toFixed(4)} mm`); assert.ok(Math.abs(mx - r.report.maxDeviation) < 1e-4, 'gemeten afwijking klopt met het rapport');
    const key = (p, v) => p[v * 3] + ',' + p[v * 3 + 1] + ',' + p[v * 3 + 2], orig = new Set(); for (let v = 0; v < mesh.positions.length / 3; v++) orig.add(key(mesh.positions, v));
    for (let v = 0; v < r.mesh.positions.length / 3; v++) assert.ok(orig.has(key(r.mesh.positions, v)), 'nieuw punt verzonnen');
    const rim = m => M.boundaryLoops(m).loops.map(l => l.map(v => key(m.positions, v)).sort().join(';')).sort().join('|');
    assert.equal(rim(r.mesh), rim(mesh), 'rand veranderd');
    // streefaantal: stopt op het doel en blijft dan ruim binnen de tolerantie
    const t = D.simplifyMesh(mesh, { tolerance: 0.01, targetFaces: Math.round(r.report.before * 0.8) });
    assert.ok(Math.abs(t.report.after - r.report.before * 0.8) <= 2 && t.report.maxDeviation <= r.report.maxDeviation + 1e-9);
  });
  await test('v67 vereenvoudigen: ontworpen (aangevuld) deel blijft ongewijzigd achteraan, naad dicht', () => {
    const soup = noisy(AJ({ jaw: 'upper', step: 0.3 }).soup), n = soup.length / 9, lockFrom = Math.floor(n * 0.9);
    const r = D.simplifySoup(soup, { tolerance: 0.01, lockFrom });
    assert.equal(r.soup.length / 9 - r.lockFrom, n - lockFrom, 'aantal ontworpen facetten gelijk');
    assert.deepEqual(Array.from(r.soup.subarray(r.lockFrom * 9)), Array.from(soup.subarray(lockFrom * 9)), 'ontworpen facetten exact gelijk');
    const q = M.quality(M.weld(r.soup, 1e-6)), q0 = M.quality(M.weld(soup, 1e-6)); assert.equal(q.open, q0.open); assert.equal(q.nonManifold, 0);
  });
  await test('v67 schaal: oppervlak boven 400.000 facetten wordt vereenvoudigd en de plaat is gesloten', () => {
    // fijn hoogteveld (koepel met ruis), ~460.000 facetten
    const N = 480, out = new Float32Array((N - 1) * (N - 1) * 18); let o = 0; const z = (x, y) => 6 * Math.exp(-(x * x + y * y) / 500) + 0.003 * Math.sin(x * 91.7 + y * 37.3);
    for (let i = 0; i < N - 1; i++) for (let j = 0; j < N - 1; j++) { const x0 = -24 + i * 0.1, y0 = -24 + j * 0.1, x1 = x0 + 0.1, y1 = y0 + 0.1;
      out.set([x0, y0, z(x0, y0), x1, y0, z(x1, y0), x1, y1, z(x1, y1), x0, y0, z(x0, y0), x1, y1, z(x1, y1), x0, y1, z(x0, y1)], o); o += 18; }
    assert.ok(out.length / 9 > 400000);
    const rep = {}, plate = shell(out, { gap: 0, wall: 2 }, rep);
    assert.ok(rep.reduced && rep.reduced.after <= 400000 && rep.reduced.maxDeviation <= 0.0101, JSON.stringify(rep.reduced));
    assert.equal(quality(weld(plate, 1e-6)).watertight, true);
  });
});

// ---------- v67: omtrek tekenen, overtekenen, wegtrekken ----------
await blok(async () => {
  const CE = await import(J + 'contour-edit.js'), { ContourSet } = await import(J + 'contour.js');
  const circle = (R = 20, n = 120, z = 0) => Array.from({ length: n }, (_, i) => { const a = i / n * 2 * Math.PI; return [R * Math.cos(a), R * Math.sin(a), z]; });
  const radius = p => Math.hypot(p[0], p[1]);
  await test('v67 omtrek: herbemonsteren houdt lengte en gelijke afstand', () => {
    const c = circle(), r = CE.resample(c, 2, { closed: true });
    assert.ok(Math.abs(CE.pathLength(r, true) - CE.pathLength(c, true)) < 0.2);
    const gaps = r.map((p, i) => Math.hypot(...p.map((v, k) => v - r[(i + 1) % r.length][k]))); assert.ok(Math.max(...gaps) - Math.min(...gaps) < 0.05);
    const open = CE.resample([[0, 0, 0], [10, 0, 0], [10, 7, 0]], 1, { closed: false }); assert.deepEqual(open[0], [0, 0, 0]); assert.deepEqual(open.at(-1), [10, 7, 0]);
  });
  await test('v67 omtrek: overtekenen vervangt alleen het stuk tussen begin en eind (beide richtingen)', () => {
    const c = circle(), st = [];
    for (let a = -20; a <= 20; a++) { const r = a * Math.PI / 180, R = Math.abs(a) > 17 ? 20.5 : 25; st.push([R * Math.cos(r), R * Math.sin(r), 0]); }
    for (const [s0, flip] of [[st, false], [st.slice().reverse(), true]]) {
      const u0 = CE.nearestOnPath(c, s0[0], { closed: true }).u, u1 = CE.nearestOnPath(c, s0.at(-1), { closed: true }).u, r = CE.spliceClosed(c, s0, u0, u1);
      assert.ok(Math.abs(r.replacedLength - 2 * Math.PI * 20 * 40 / 360) < 0.6, `vervangen ${r.replacedLength.toFixed(1)} mm (flip ${flip})`);
      const far = r.points.filter(p => radius(p) > 21), kept = r.points.filter(p => Math.abs(radius(p) - 20) < 1e-6);
      assert.ok(far.length >= 30 && far.every(p => Math.abs(Math.atan2(p[1], p[0])) < 0.36), 'nieuwe rand alleen in het overgetekende stuk');
      assert.ok(kept.length >= 120 - 15, 'rest van de omtrek onveranderd');
      assert.ok(validContour(r.points.map(p => [p[0] * 10, p[1] * 10])), 'geldige omtrek');
    }
  });
  await test('v67 omtrek: uitstulping (begin en eind op dezelfde plek) wordt ingevoegd, niet de hele lijn vervangen', () => {
    const c = circle(), st = [];
    for (let k = 0; k <= 30; k++) { const a = (k / 30) * Math.PI; st.push([20 + 6 * Math.sin(a), 3 * Math.cos(a) - 0.0, 0]); } // lus naar buiten bij hoek 0
    const u0 = CE.nearestOnPath(c, st[0], { closed: true }).u, u1 = CE.nearestOnPath(c, st.at(-1), { closed: true }).u, r = CE.spliceClosed(c, st, u0, u1);
    assert.ok(r.replacedLength < 8, `vervangen ${r.replacedLength.toFixed(1)} mm`); assert.ok(r.points.length > 120);
  });
  await test('v67 omtrek: wegtrekken verplaatst de greep exact, buren zacht, rest blijft', () => {
    const c = circle(), d = CE.dragPoints(c, 30, [0, 3, 0], 6, { closed: true });
    assert.deepEqual(d.points[30], [c[30][0], c[30][1] + 3, 0]);
    let moved = 0; d.points.forEach((p, i) => { if (p[1] !== c[i][1]) moved++; }); assert.ok(moved > 3 && moved < 15, `${moved} punten`);
    assert.ok(Math.abs(d.weights[29] - d.weights[31]) < 1e-6 && d.weights[29] < 1 && d.weights[29] > 0.5, 'symmetrisch en zacht');
    const z = CE.dragPoints(c, 30, [0, 3, 0], 0, { closed: true }); let m0 = 0; z.points.forEach((p, i) => { if (p[1] !== c[i][1]) m0++; }); assert.equal(m0, 1, 'zone 0 = alleen het punt');
    const w = CE.arcWeights(c, 30.5, 6, { closed: true }); assert.ok(w[30] > 0.9 && w[31] > 0.9 && w[24] < 0.2);
  });
  await test('v67 omtrek: verder tekenen, streek opschonen, rondgang herkennen', () => {
    const open = [[0, 0, 0], [5, 0, 0], [10, 0, 0]];
    assert.deepEqual(CE.extendOpen(open, [[10.1, 0, 0], [15, 0, 0]]).at(-1), [15, 0, 0]);
    assert.deepEqual(CE.extendOpen(open, [[-0.1, 0, 0], [-5, 0, 0]]).at(-1), [-5, 0, 0], 'vanaf het begin verder: lijn omgedraaid');
    const raw = []; for (let i = 0; i <= 400; i++) raw.push([i * 0.05, Math.sin(i * 0.05) * 3 + (i % 2 ? 0.05 : -0.05), 0]);
    const cl = CE.cleanStroke(raw, { spacing: 1.25 }), gaps = cl.slice(1).map((p, i) => Math.hypot(p[0] - cl[i][0], p[1] - cl[i][1]));
    assert.ok(gaps.every(g => g > 1 && g < 1.5), 'gelijkmatig'); assert.ok(Math.abs(Math.hypot(cl[0][0] - raw[0][0], cl[0][1] - raw[0][1])) < 0.1, 'begin blijft');
    assert.equal(CE.isLoop(circle(10, 40).concat([[10, 0.5, 0]])), true); assert.equal(CE.isLoop(raw.slice(0, 100)), false);
  });
  await test('v67 omtrek: punten die in de insteekrichting samenvallen geven geen onterechte kruisingsmelding', () => {
    const cs = new ContourSet(), pts = circle(20, 60);
    pts.splice(10, 0, [pts[10][0] + 0.02, pts[10][1], 3], [pts[10][0] + 0.03, pts[10][1], 6]); // steile wand: zelfde plek, andere hoogte
    const s = cs.setPoints('beetplaat', pts, [0, 0, 1]);
    assert.equal(s.closed, true); assert.ok(s.points.length <= 61);
  });
});

// ---------- v68: vastlopen (snelheid) en plaatrand = scanrand ----------
await blok(async () => {
  const M = await import(J + 'mesh.js'), B = await import(J + 'bvh.js'), T = await import(J + 'trim.js'), SH = await import(J + 'shell.js');
  const { WaxLayer } = await import(J + 'wax.js'), { ContourSet, editableOutline } = await import(J + 'contour.js'), C = await import(J + 'csg.js');
  const lower = anatomicJaw({ jaw: 'lower' }).soup;
  // referentie (v67-vorm): randstatistiek met een Map
  const refEdges = mesh => { const f = mesh.indices, map = new Map(); for (let i = 0; i < f.length; i += 3) for (let k = 0; k < 3; k++) { const a = f[i + k], b = f[i + (k + 1) % 3], key = a < b ? a * 4294967296 + b : b * 4294967296 + a, e = map.get(key); if (e) { e.count++; e.faces.push(i / 3); if (e.from === a) e.sameDir = true; } else map.set(key, { from: a, to: b, count: 1, faces: [i / 3], sameDir: false }); } return [...map.values()]; };
  const withDefects = () => { const a = Array.from(lower.subarray(0, 9 * 6000)), n = a.length / 9; for (let i = 0; i < 60; i++) { const f = (i * 97) % n; a.push(...a.slice(f * 9, f * 9 + 9)); } for (let i = 0; i < 40; i++) { const o = ((i * 71 + 3) % n) * 9; a.push(a[o], a[o + 1], a[o + 2], a[o + 3], a[o + 4], a[o + 5], a[o] + 0.3, a[o + 1] + 0.2, a[o + 2] + 1); } for (let i = 0; i < 40; i++) { const o = ((i * 131 + 7) % n) * 9; for (let k = 0; k < 3; k++) { const t = a[o + 3 + k]; a[o + 3 + k] = a[o + 6 + k]; a[o + 6 + k] = t; } } return Float32Array.from(a); };

  await test('v68 randentabel: zelfde randen, volgorde en facetten als de Map-versie (ook met fouten)', () => {
    for (const soup of [lower, withDefects()]) {
      const m = M.weld(soup, 1e-5), ref = refEdges(m), got = [...M.edgeMap(m).values()];
      assert.equal(got.length, ref.length);
      for (let i = 0; i < ref.length; i++) assert.deepEqual(got[i], ref[i]);
      const q = M.quality(m); assert.equal(q.open, ref.filter(e => e.count === 1).length); assert.equal(q.nonManifold, ref.filter(e => e.count > 2).length);
    }
  });
  await test('v68 dubbele/platte facetten weg en oriënteren: zelfde aantallen, consistente richting', () => {
    const m = M.weld(withDefects(), 1e-5), c = M.clean(m);
    assert.ok(c.duplicate >= 60, `${c.duplicate} dubbel`);
    const o = M.orient(c.mesh), q = M.quality(o.mesh); assert.ok(o.flips > 0); assert.equal(q.flipped, 0, 'na oriënteren geen omgekeerde buren');
    const t = M.tidySheet(o.mesh), q2 = M.quality(t.mesh); assert.equal(q2.nonManifold, 0); assert.equal(q2.components, 1);
  });
  await test('v68 BVH: dichtstbijzijnd punt exact gelijk aan alle driehoeken aflopen', () => {
    const soup = lower.subarray(0, 9 * 4000), bvh = new B.TriBVH(soup);
    let s = 3; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < 300; i++) {
      const f = Math.floor(rnd() * 4000) * 9, p = [soup[f] + (rnd() - 0.5) * 6, soup[f + 1] + (rnd() - 0.5) * 6, soup[f + 2] + (rnd() - 0.5) * 6];
      let best = Infinity; for (let g = 0; g < soup.length; g += 9) best = Math.min(best, B.pointTriangle2(p[0], p[1], p[2], soup, g));
      const d = bvh.closest(p[0], p[1], p[2]); assert.ok(Math.abs(d - Math.sqrt(best)) < 1e-9, `${d} vs ${Math.sqrt(best)}`);
      const lim = bvh.closest(p[0], p[1], p[2], 0.5); assert.equal(lim === Infinity, Math.sqrt(best) > 0.5);
    }
    const pts = Float32Array.from([0, 30, 5, 10, 25, 3]), d1 = M.pointToSurfaceDistances(pts, soup, { maxDist: 8 }), d2 = M.pointToSurfaceDistances(pts, soup, { maxDist: 8, bound: Float32Array.from([1, 1]) });
    assert.deepEqual(Array.from(d1), Array.from(d2), 'een te krappe bovengrens geeft toch de juiste afstand');
  });
  await test('v68 schaal met afdrukruimte: snel, en shellAsync geeft exact hetzelfde', async () => {
    const t0 = performance.now(), a = SH.shell(lower, { gap: 2, wall: 2 }), ms = performance.now() - t0;
    let pauses = 0; const b = await SH.shellAsync(lower, { gap: 2, wall: 2 }, {}, async () => { pauses++; });
    assert.equal(a.length, b.length); for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) throw Error('verschil op ' + i);
    assert.ok(ms < 4000, `${ms.toFixed(0)} ms`);
  });
  await test('v68 rand sluit aan: met 2 mm afstand ligt de plaatrand precies op de scanrand', () => {
    const rep = {}, plate = SH.shell(lower, { gap: 2, wall: 2, rimSeal: 2 }, rep);
    // rand zoals de plaat hem gebruikt (na opschonen: losse 'oortjes' aan de trapjesrand van de demokaak vallen weg)
    const m = M.tidySheet(M.orient(M.clean(M.weld(lower, 1e-5)).mesh).mesh).mesh;
    const rim = M.boundaryLoops(m).loops.sort((x, y) => y.length - x.length)[0], bvh = new B.TriBVH(plate);
    let worst = 0; for (const v of rim) worst = Math.max(worst, bvh.closest(m.positions[v * 3], m.positions[v * 3 + 1], m.positions[v * 3 + 2]));
    assert.ok(worst < 0.01, `scanrand tot plaat ${worst.toFixed(3)} mm`);
    const plain = new B.TriBVH(SH.shell(lower, { gap: 2, wall: 2 })); let far = 0; for (const v of rim) far = Math.max(far, plain.closest(m.positions[v * 3], m.positions[v * 3 + 1], m.positions[v * 3 + 2]));
    assert.ok(far > 1.5, 'zonder afsluitzone zweeft de rand ~2 mm boven de scan');
    const f = M.fitReport(lower, plate, 2, { rimSeal: 2 }); assert.ok(f.within > 0.6, `binnen 0,05: ${f.within}`);
  });
  await test('v68 rand langs de scanrand: hele scan (exact) of tot een vaste afstand binnen de rand', () => {
    const e0 = T.trimByEdge(lower); assert.equal(e0.soup, lower); assert.equal(e0.faces.length, lower.length / 9); assert.ok(e0.outline.length > 100);
    const m = M.weld(lower, 1e-5), rim = M.boundaryLoops(m).loops.sort((x, y) => y.length - x.length)[0];
    const P = v => [m.positions[v * 3], m.positions[v * 3 + 1], m.positions[v * 3 + 2]];
    const near = (p, list) => { let best = Infinity; for (let i = 0; i < list.length; i++) { const a = P(list[i]), b = P(list[(i + 1) % list.length]), d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1))); best = Math.min(best, Math.hypot(p[0] - a[0] - t * d[0], p[1] - a[1] - t * d[1], p[2] - a[2] - t * d[2])); } return best; };
    assert.ok(e0.outline.every(p => near(p, rim) < 1e-4), 'lijn exact op de scanrand');
    // zoals de plaat het gebruikt (shell schoont eerst op: losse snippers en zadelpunten op de snijlijn weg)
    const e2 = T.trimByEdge(lower, { inset: 2 }), m2 = M.tidySheet(M.weld(e2.soup, 1e-5)).mesh, loops = M.boundaryLoops(m2);
    assert.equal(loops.loops.length, 1); assert.equal(loops.branching, false);
    const sample = loops.loops[0].filter((_, i) => i % 7 === 0).map(v => [m2.positions[v * 3], m2.positions[v * 3 + 1], m2.positions[v * 3 + 2]]);
    // afstand langs het oppervlak ≈ 2 mm (rechte lijn is iets korter op een gebogen oppervlak); trapjesrand geeft uitschieters
    const ds = sample.map(p => near(p, rim)).sort((a, b) => a - b), q = f => ds[Math.floor(ds.length * f)];
    assert.ok(q(0.05) > 1.75 && q(0.5) > 1.9 && q(0.5) < 2.05 && q(0.95) < 2.3 && ds[0] > 1.3 && ds.at(-1) < 2.6, `rand p5 ${q(0.05).toFixed(2)}, mediaan ${q(0.5).toFixed(2)}, p95 ${q(0.95).toFixed(2)} mm binnen de scanrand`);
    assert.ok(e2.report.kept > e2.report.clipped * 10, 'binnenste facetten ongewijzigd');
    // aangevuld (ontworpen) deel telt niet mee: de rand is de echte scanrand
    const ext = Float32Array.from([...lower, ...lower.subarray(0, 9 * 50).map((v, i) => i % 3 === 2 ? v - 30 : v)]);
    const e3 = T.trimByEdge(ext, { splitAt: lower.length / 9 }); assert.equal(e3.soup.length, lower.length); assert.equal(e3.splitIndex, null);
  });
  await test('v68 omtrek langs de scanrand: uitsnede volgt de scan, slepen maakt er een gewone omtrek van, terugzetten herstelt', () => {
    const cs = new ContourSet(), out = editableOutline(T.trimByEdge(lower).outline, [0, 0, 1]);
    cs.setEdge('beetplaat', out, [0, 0, 1], 0);
    assert.equal(cs.surface('beetplaat', lower).length, lower.length);
    cs.snap('beetplaat'); cs.get('beetplaat').points = cs.get('beetplaat').points.map(p => [p[0] * 0.9, p[1] * 0.9 + 3, p[2]]); cs.setPoints('beetplaat', cs.get('beetplaat').points, [0, 0, 1], { record: false });
    assert.equal(cs.get('beetplaat').edge, null); assert.ok(cs.surface('beetplaat', lower).length < lower.length);
    cs.undo('beetplaat'); assert.deepEqual(cs.get('beetplaat').edge, { inset: 0 }); assert.equal(cs.surface('beetplaat', lower).length, lower.length);
    assert.deepEqual(cs.toJSON()[0].edge, { inset: 0 });
  });
  await test('v68 was blijft bij scan voorbereiden: lift per punt overgenomen, nieuwe punten zonder was', () => {
    const w = new WaxLayer(lower, [0, 0, 1]); w.brush('add', [0, 30, 0], { radius: 6, strength: 1 });
    const before = w.stats(); assert.ok(before.points > 50);
    const cut = lower.slice(0, lower.length - 9 * 2000), w2 = w.transferTo(cut), after = w2.stats();
    assert.ok(after.points > 0 && after.points <= before.points); assert.ok(Math.abs(after.max - before.max) < 1e-6);
    const extra = Float32Array.from([...lower, 0, 0, -20, 1, 0, -20, 0, 1, -20]); assert.equal(w.transferTo(extra).stats().points, before.points);
  });
  await test('v68 splinters na een booleaanse bewerking weg (zonder decompose)', async () => {
    const box = (c, h) => { const out = []; const P = [-1, 1].flatMap(x => [-1, 1].flatMap(y => [-1, 1].map(z => [c[0] + x * h, c[1] + y * h, c[2] + z * h]))); for (const [a, b, cc, d] of [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]) out.push(...P[a], ...P[b], ...P[cc], ...P[a], ...P[cc], ...P[d]); return Float32Array.from(out); };
    const r = await C.unionSoups([box([0, 0, 0], 5), box([20, 0, 0], 0.4)]), q = M.quality(M.weld(r.soup, 1e-5));
    assert.equal(q.components, 1, 'mini-blokje (0,5 mm³) weggelaten'); assert.ok(Math.abs(Math.abs(q.volume) - 1000) < 1e-3);
    const r2 = await C.unionSoups([box([0, 0, 0], 5), box([20, 0, 0], 3)]); assert.equal(M.quality(M.weld(r2.soup, 1e-5)).components, 2, 'groot los deel blijft');
  });
});

// ---- v69: buitenkant als iso-oppervlak (geen scherven meer op betande scans) ----
await blok(async () => {
  const M = await import(J + 'mesh.js'), SH = await import(J + 'shell.js'), X = await import(J + 'meshcheck.js'), B = await import(J + 'bvh.js');
  const { dentateJaw } = await import(J + 'demo-dentate.js');
  const dent = (await dentateJaw({ missing: [36, 37], noise: 0.02, columns: 40, rows: 24 })).soup;
  const own = X.selfIntersections(M.weld(dent, 1e-6)).pairs; // de (ruisende) scan zelf
  await test('v69 zelfdoorsnijding: kruisende driehoeken gevonden, gesloten blok schoon', () => {
    const tri = (a, b, c) => [...a, ...b, ...c];
    const two = Float32Array.from([...tri([0, 0, 0], [2, 0, 0], [0, 2, 0]), ...tri([0.5, 0.5, -1], [0.5, 0.5, 1], [3, 3, 0])]);
    assert.equal(X.selfIntersections(M.weld(two, 1e-6)).pairs, 1);
    const box = []; const P = [-1, 1].flatMap(x => [-1, 1].flatMap(y => [-1, 1].map(z => [x, y, z])));
    for (const [a, b, c, d] of [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]) box.push(...P[a], ...P[b], ...P[c], ...P[a], ...P[c], ...P[d]);
    assert.equal(X.selfIntersections(M.weld(Float32Array.from(box), 1e-6)).pairs, 0);
  });
  await test('v69 betande scan, beetplaat 0 mm: gesloten, geen scherven (zelfdoorsnijding), wand overal 2 mm, pasvlak = scan', () => {
    const rep = { debug: true }, plate = SH.shell(dent, { gap: 0, wall: 2, checkThin: true }, rep), m = M.weld(plate, 1e-6), q = M.quality(m);
    assert.ok(q.watertight && q.nonManifold === 0, JSON.stringify(q));
    const si = X.selfIntersections(m).pairs; assert.ok(si <= own + 5, `zelfdoorsnijding ${si} (scan zelf ${own})`);
    const d = M.pointToSurfaceDistances(rep.outerSoup, dent, { maxDist: 6 }); let min = Infinity, max = 0; for (const x of d) { min = Math.min(min, x); if (x !== Infinity) max = Math.max(max, x); }
    assert.ok(min > 1.98 && max < 3.3, `wand ${min.toFixed(3)} … ${max.toFixed(3)} mm`);
    assert.equal(rep.thin, 0);
    // pasvlak = scan; alleen de kartelige scanrand is in het raakvlak gladgestreken (hooguit 0,3 mm)
    const f = M.fitReport(dent, plate, 0); assert.ok(f.p99 < 0.02 && f.within > 0.99 && f.max < 0.45, `pasvlak ${JSON.stringify(f)}`);
    // de oude methode gaf hier duizenden zelfdoorsnijdingen (de 'scherven' uit de praktijk)
    const old = X.selfIntersections(M.weld(SH.shell(dent, { gap: 0, wall: 2, method: 'normal' }), 1e-6)).pairs; assert.ok(old > si * 3 + 100, `oud ${old} / nieuw ${si}`);
  });
  await test('v69 betande scan, 2 mm afdrukruimte (met en zonder afsluitzone): gesloten, schoon, nergens te dicht', () => {
    for (const seal of [0, 2]) {
      const plate = SH.shell(dent, { gap: 2, wall: 2, rimSeal: seal }, {}), m = M.weld(plate, 1e-6), q = M.quality(m);
      assert.ok(q.watertight && q.nonManifold === 0, `afsluitzone ${seal}: ${JSON.stringify(q)}`);
      assert.equal(X.selfIntersections(m).pairs, 0, `zelfdoorsnijding (afsluitzone ${seal})`);
      // (met afsluitzone loopt de plaat in de overgang bewust schuin naar de scanrand: daar mag hij iets dichter komen)
      const f = M.fitReport(dent, plate, 2, { rimSeal: seal }); assert.ok(f.closeP99 < 0.06 && f.closeMax < (seal ? 0.6 : 0.25), `afsluitzone ${seal}: ${JSON.stringify(f)}`);
    }
  });
  await test('v69 plaatrand: afgerond, onderste ring op de scanrand, rand loopt mee met de scan', () => {
    const plate = SH.shell(dent, { gap: 0, wall: 2 }, {}), bvh = new B.TriBVH(plate);
    const m = M.tidySheet(M.orient(M.clean(M.weld(dent, 1e-5)).mesh).mesh).mesh, rim = M.boundaryLoops(m).loops.sort((x, y) => y.length - x.length)[0];
    let worst = 0; for (const v of rim) worst = Math.max(worst, bvh.closest(m.positions[v * 3], m.positions[v * 3 + 1], m.positions[v * 3 + 2]));
    assert.ok(worst < 0.4, `scanrand tot plaat ${worst.toFixed(3)} mm (kartels gladgestreken)`);
  });
});

// ---- v70: lepel langs de scanrand, nauwkeuriger afdrukruimte, dun weefselblok, binnen een omtrek knippen ----
await blok(async () => {
  const M = await import(J + 'mesh.js'), SH = await import(J + 'shell.js'), X = await import(J + 'meshcheck.js');
  const TR = await import(J + 'trim.js'), CS = await import(J + 'csg.js');
  const { dentateJaw } = await import(J + 'demo-dentate.js');
  const dent = (await dentateJaw({ missing: [36, 37], noise: 0.02, columns: 40, rows: 24 })).soup;
  const own = X.selfIntersections(M.weld(dent, 1e-6)).pairs;
  await test('v70 lepel op een betande scan langs de scanrand: gesloten, schoon, afdrukruimte op 0,03 mm', () => {
    const surf = TR.trimByEdge(dent, { inset: 0 }).soup, t0 = performance.now();
    const rep = {}, plate = SH.shell(surf, { gap: 2, wall: 2.5, checkThin: true, trimSpikes: true }, rep), ms = performance.now() - t0;
    const m = M.weld(plate, 1e-6), q = M.quality(m);
    assert.ok(q.watertight && q.nonManifold === 0 && q.components === 1, JSON.stringify(q));
    const si = X.selfIntersections(m).pairs; assert.ok(si <= 150, `zelfdoorsnijding ${si} (scan zelf ${own})`);
    const f = M.fitReport(surf, plate, 2); assert.ok(f.closeP99 < 0.03, `te dicht (99%) ${f.closeP99.toFixed(3)} mm`);
    assert.ok(ms < 20000, `${ms.toFixed(0)} ms`);
  });
  await test('v70 afdrukruimte op een fijner raster: veel minder te dicht dan met het grove raster (tandeloze kaak)', () => {
    const jaw = anatomicJaw({ jaw: 'lower' }).soup;
    const plate = SH.shell(jaw, { gap: 2, wall: 2.5 }, {}), f = M.fitReport(jaw, plate, 2);
    const old = M.fitReport(jaw, SH.shell(jaw, { gap: 2, wall: 2.5, hInner: 0.9 }, {}), 2);
    assert.ok(f.closeP99 < 0.07 && f.closeP99 < 0.7 * old.closeP99, `te dicht (99%): oud ${old.closeP99.toFixed(3)} / nieuw ${f.closeP99.toFixed(3)} mm`);
  });
  await test('v70 dun weefselblok (iso, 2,5 mm) aan de weefselkant: gesloten, veel schoner dan het oude; 8 mm loopt niet meer weg', () => {
    for (const jaw of ['lower', 'upper']) {
      const surf = anatomicJaw({ jaw }).soup;
      const b = SH.shell(surf, { gap: 0.005, wall: 2.5, reverse: true, method: 'iso', quick: true }, {}), m = M.weld(b, 1e-6), q = M.quality(m);
      assert.ok(q.watertight && q.nonManifold === 0 && q.components === 1, `${jaw}: ${JSON.stringify(q)}`);
      const si = X.selfIntersections(m).pairs, old = X.selfIntersections(M.weld(SH.shell(surf, { gap: 0.005, wall: 8, reverse: true, method: 'normal' }), 1e-6)).pairs;
      assert.ok(si <= Math.max(10, old / 20), `${jaw}: zelfdoorsnijding oud blok ${old} / nieuw ${si}`);
    }
    const t0 = performance.now(); SH.shell(anatomicJaw({ jaw: 'upper' }).soup, { gap: 0.005, wall: 8, reverse: true, method: 'iso' }, {});
    assert.ok(performance.now() - t0 < 8000, `8 mm iso ${(performance.now() - t0).toFixed(0)} ms (liep rond de rand weg)`);
  });
  await test('v93 weefselblok: snijvlak 0,002 mm in de plaat, langs de rand 0,005 mm eronder, gesloten en zonder zelfdoorsnijding', async () => {
    const { TriBVH } = await import(J + 'bvh.js');
    for (const jaw of ['lower', 'upper']) {
      const surf = anatomicJaw({ jaw }).soup, base = M.weld(surf, 1e-5), loops = M.boundaryLoops(base).loops, rim = Array.from(loops.sort((p, r) => r.length - p.length)[0], v => [0, 1, 2].map(k => base.positions[v * 3 + k]));
      const b = SH.shell(surf, { gap: -0.002, allowNegativeGap: true, rimGap: { gap: 0.005, width: 2.5, lines: [rim] }, wall: 2.5, reverse: true, method: 'iso', quick: true }, {}), m = M.weld(b, 1e-6), q = M.quality(m);
      assert.ok(q.watertight && q.nonManifold === 0 && q.components === 1, `${jaw}: ${JSON.stringify(q)}`); assert.ok(X.selfIntersections(m).pairs <= 10, jaw);
      const B = new TriBVH(surf), n = [0, 0], bad = [0, 0];
      for (let i = 0; i < m.positions.length; i += 3) { const p = [0, 1, 2].map(k => m.positions[i + k]), d = B.closest(...p, 0.05); if (d === Infinity) continue; const a = B.face * 9, u = [0, 1, 2].map(k => surf[a + 3 + k] - surf[a + k]), w = [0, 1, 2].map(k => surf[a + 6 + k] - surf[a + k]), up = u[0] * w[1] - u[1] * w[0] > 0 ? 1 : -1, N = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], h = up * Math.sign([0, 1, 2].reduce((s, k) => s + (p[k] - B.point[k]) * N[k], 0)) * d;
        const r = Math.min(...rim.map(c => Math.hypot(c[0] - p[0], c[1] - p[1], c[2] - p[2]))); if (r > 4) { n[0]++; if (Math.abs(h - 0.002) > 0.0005) bad[0]++; } else if (r < 2) { n[1]++; if (Math.abs(h + 0.005) > 0.0012) bad[1]++; } }
      assert.ok(n[0] > 2000 && n[1] > 200 && bad[0] < 0.01 * n[0] && bad[1] < 0.03 * n[1], `${jaw}: binnen ${bad[0]}/${n[0]}, rand ${bad[1]}/${n[1]}`);
    }
  });
  await test('v70 clipToOutline: alleen binnen de omtrek (0,4 mm erbinnen), een inham blijft vrij', async () => {
    const box = []; const P = [-1, 1].flatMap(x => [-1, 1].flatMap(y => [-1, 1].map(z => [x * 20, y * 20, z * 5])));
    for (const [a, b, c, d] of [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]) box.push(...P[a], ...P[b], ...P[c], ...P[a], ...P[c], ...P[d]);
    // U-vormige omtrek (10 × 10 mm met een inham van 4 mm breed, 6 mm diep) in het vlak z = 0, dicht bemonsterd zoals een echte omtrek
    const C0 = [[-5, -5], [5, -5], [5, 5], [2, 5], [2, -1], [-2, -1], [-2, 5], [-5, 5]], U = [];
    for (let i = 0; i < C0.length; i++) { const a = C0[i], b = C0[(i + 1) % C0.length], k = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.25); for (let j = 0; j < k; j++) U.push([a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k, 0]); }
    const out = await CS.clipToOutline(Float32Array.from(box), U, [0, 0, 1], { inset: 0.4, step: 0.2 }), q = M.quality(M.weld(out, 1e-6));
    assert.ok(q.watertight && q.components === 1, JSON.stringify(q));
    const inPoly = (x, y) => { let c = false; for (let i = 0, j = C0.length - 1; i < C0.length; j = i++) { const [xi, yi] = C0[i], [xj, yj] = C0[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
    const edgeDist = (x, y) => { let d = Infinity; for (let i = 0; i < C0.length; i++) { const [ax, ay] = C0[i], [bx, by] = C0[(i + 1) % C0.length], ex = bx - ax, ey = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey))); d = Math.min(d, Math.hypot(x - ax - ex * t, y - ay - ey * t)); } return d; };
    let worst = Infinity; for (let i = 0; i < out.length; i += 3) worst = Math.min(worst, inPoly(out[i], out[i + 1]) ? edgeDist(out[i], out[i + 1]) : -edgeDist(out[i], out[i + 1]));
    assert.ok(worst > 0.3, `dichtst bij of buiten de omtrek: ${worst.toFixed(3)} mm (moet ± 0,4 mm erbinnen)`);
    const vol = Math.abs(q.volume), expect = (9.2 * 9.2 - 4.8 * 6.4) * 10; assert.ok(Math.abs(vol - expect) / expect < 0.05, `volume ${vol.toFixed(1)} (verwacht ± ${expect.toFixed(1)})`);
  });
});

// ---- v71: taalkeuze (Nederlands / English / Deutsch) ----
await blok(async () => {
  const { tr } = await import(J + 'i18n.js');
  const DATA = (await import(J + 'i18n-data.js')).default;
  const { readFileSync } = await import('node:fs');
  await test('v71 taal: woordenboek compleet (elke tekst Engels en Duits, geen onbekende {n})', () => {
    const ph = s => new Set([...s.matchAll(/\{(\d+)\}/g)].map(m => m[1]));
    let n = 0;
    for (const [nl, v] of Object.entries(DATA)) {
      n++;
      assert.ok(Array.isArray(v) && v.length === 2 && v.every(x => typeof x === 'string' && x.trim()), `leeg: ${nl}`);
      const src = ph(nl); for (const x of v) for (const p of ph(x)) assert.ok(src.has(p), `{${p}} niet in de bron: ${nl}`);
    }
    assert.ok(n > 1000, `${n} teksten`);
  });
  await test('v71 taal: vaste tekst, sjablonen met getallen (12,5 → 12.5 in het Engels), samengestelde meldingen, meervoud, onbekend blijft staan', () => {
    assert.equal(tr('Volgende', 'en'), 'Next'); assert.equal(tr('Volgende', 'de'), 'Weiter'); assert.equal(tr('Volgende', 'nl'), 'Volgende');
    assert.equal(tr('Element 36 geselecteerd · kroon 10,5 × 9,8 × 7,2 mm.', 'en'), 'Tooth 36 selected · crown 10.5 × 9.8 × 7.2 mm.');
    assert.equal(tr('Element 36 geselecteerd · kroon 10,5 × 9,8 × 7,2 mm.', 'de'), 'Zahn 36 ausgewählt · Krone 10,5 × 9,8 × 7,2 mm.');
    assert.equal(tr('Scan geladen (12.345 driehoeken)', 'en'), 'Scan loaded (12,345 triangles)');
    assert.equal(tr('3 gaten gedicht; de buitenrand blijft open.', 'en'), '3 hole(s) closed; the outer edge stays open.');
    assert.equal(tr('Lepel klaar: 23.456 facetten · gesloten ✓ · volume 3.456 mm³ · ', 'en'), 'Tray ready: 23,456 faces · closed ✓ · volume 3,456 mm³ · ');
    assert.equal(tr('Monoblock prothese: gesloten mesh', 'de'), 'Monoblock-Prothese: geschlossenes Mesh');
    assert.equal(tr('  📂 Openen ', 'en'), '  📂 Open ');
    assert.equal(tr('Contact (kleinste afstand): 36–26 0,12 mm\nRood/magenta = interferentie ergens in de beweging; oranje = contact.', 'en'), 'Contact (smallest distance): 36–26 0.12 mm\nRed/magenta = interference somewhere in the movement; orange = contact.');
    assert.equal(tr('Rand langs de scanrand: de beetplaat loopt precies tot de rand van de scan (plaatrand = scanrand).', 'de'), 'Rand entlang des Scanrands: die Basisplatte reicht genau bis an den Rand des Scans (Plattenrand = Scanrand).');
    assert.equal(tr('Xyzzy plugh', 'en'), 'Xyzzy plugh');
    assert.equal(tr('12,0 mm', 'en'), '12.0 mm'); assert.equal(tr('12,0 mm', 'de'), '12,0 mm');
  });
  await test('v71 taal: elke zichtbare tekst in index.html, orders.html en scanner.html heeft een vertaling', () => {
    const SAME = new Set(['CAD', 'ZIP', 'CSV', 'JSON', 'Digital Denture CAD', 'Digital', 'Denture CAD']); // merknamen: hoeven niet vertaald
    const bad = [];
    for (const f of ['index.html', 'orders.html', 'scanner.html']) {
      const html = readFileSync(new URL('../' + f, import.meta.url), 'utf8').replace(/<(script|style|noscript|code|kbd)\b[\s\S]*?<\/\1>/g, '<x>');
      const texts = html.split(/<[^>]*>/).map(t => t.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim());
      for (const m of html.matchAll(/\s(?:title|placeholder|aria-label)="([^"]*)"/g)) texts.push(m[1]);
      for (const t of texts) {
        if (!/[a-zà-ÿ]{3}/i.test(t) || /Digital Denture CAD( [\d.]+)?$/.test(t)) continue;
        const core = t.replace(/^[^A-Za-zÀ-ÿ0-9(]+/u, '');
        if (SAME.has(core) || DATA[core] || DATA[t]) continue; // ook bewust gelijk vertaald (Antagonist, Scan, …)
        for (const l of ['en', 'de']) if (tr(t, l) === t) bad.push(`${f} [${l}] ${t}`);
      }
    }
    assert.ok(!bad.length, 'zonder vertaling:\n' + bad.slice(0, 20).join('\n'));
  });
});

// ---------- v72 ----------
await blok(async () => {
  const { splitParts, barBlocks, partZone, keepOutlineClear } = await import(J + 'parts.js');
  const { tidyBorder } = await import(J + 'border.js');
  const { untangle } = await import(J + 'contour.js');
  const { axisBasis } = await import(J + 'trim.js');
  const { handleGeometry, HANDLE_DEFAULT } = await import(J + 'construct.js');
  const { tr } = await import(J + 'i18n.js');
  // vlak scanoppervlak (z = f(x, y)) binnen een vorm, als raster van driehoeken
  const sheet = (inside, { step = 0.4, x0 = -25, x1 = 25, y0 = -25, y1 = 25, z = () => 0 } = {}) => {
    const out = [];
    for (let x = x0; x < x1; x += step) for (let y = y0; y < y1; y += step) {
      const q = [[x, y], [x + step, y], [x + step, y + step], [x, y + step]];
      if (!q.every(([a, b]) => inside(a, b))) continue;
      const P = q.map(([a, b]) => [a, b, z(a, b)]);
      out.push(...P[0], ...P[1], ...P[2], ...P[0], ...P[2], ...P[3]);
    }
    return Float32Array.from(out);
  };
  // gesloten balk (steg), elke zijde in n × n vakjes (een echte steg heeft duizenden facetten)
  const box = (x0, x1, y0, y1, z0, z1, n = 8) => {
    const out = [], L = [x0, y0, z0], H = [x1, y1, z1];
    for (let ax = 0; ax < 3; ax++) for (const side of [0, 1]) {
      const u = (ax + 1) % 3, v = (ax + 2) % 3, P = (i, j) => { const p = [0, 0, 0]; p[ax] = side ? H[ax] : L[ax]; p[u] = L[u] + (H[u] - L[u]) * i / n; p[v] = L[v] + (H[v] - L[v]) * j / n; return p; };
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1);
        if (side) out.push(...a, ...b, ...c, ...a, ...c, ...d); else out.push(...a, ...c, ...b, ...a, ...d, ...c);
      }
    }
    return Float32Array.from(out);
  };
  const concat = (...a) => { const o = new Float32Array(a.reduce((n, x) => n + x.length, 0)); let k = 0; for (const x of a) { o.set(x, k); k += x.length; } return o; };
  const ridge = (x, y) => 4 * Math.exp(-(y * y) / 60); // kam langs x

  await test('v72 steg: gesloten deel naast de kaak wordt apart gezet (scan blijft open oppervlak)', () => {
    const jaw = sheet((x, y) => x * x + y * y < 400, { z: ridge }), bar = box(-12, 12, -1.5, 1.5, 5, 8);
    const { scan, parts } = splitParts(concat(jaw, bar));
    assert.equal(parts.length, 1); assert.equal(parts[0].kind, 'steg');
    assert.equal(scan.length, jaw.length);
    assert.ok(Math.abs(parts[0].volume - 24 * 3 * 3) < 1, `volume ${parts[0].volume}`);
    const q = quality(weld(parts[0].soup, 1e-5)); assert.ok(q.watertight && q.signedVolume > 0, 'onderdeel gesloten, normalen naar buiten');
    const solo = splitParts(jaw); assert.equal(solo.parts.length, 0); assert.equal(solo.scan, jaw);
  });

  await test('v72 kap en uitsparing: gesloten en manifold; uitsparing = steg met alles eronder, kap 2 mm erover', () => {
    const jaw = sheet((x, y) => Math.abs(x) < 20 && Math.abs(y) < 12, { z: ridge }), bar = box(-12, 12, -1.5, 1.5, 5, 8);
    const r = barBlocks([bar], [0, 0, 1], { gap: 0, wall: 2, scan: jaw });
    for (const k of ['cap', 'relief']) { const q = quality(weld(r[k], 1e-5)); assert.ok(q.watertight && q.nonManifold === 0 && q.components === 1, `${k}: ${JSON.stringify(q)}`); }
    const zr = Array.from({ length: r.relief.length / 3 }, (_, i) => r.relief[i * 3 + 2]), zc = Array.from({ length: r.cap.length / 3 }, (_, i) => r.cap[i * 3 + 2]);
    assert.ok(Math.max(...zr) <= 8.01 && Math.min(...zr) < 0, 'uitsparing van de bovenkant tot onder het tandvlees');
    assert.ok(Math.abs(Math.max(...zc) - 10) < 0.05, `kap 2 mm boven de steg (${Math.max(...zc)})`);
    assert.ok(Math.min(...zc) > 0.5, 'kap begint boven het pasvlak (geen samenvallende vlakken)');
    const zone = partZone([bar], [0, 0, 1], 1); assert.ok(zone([0, 2.2, 0]) && !zone([0, 3, 0]));
  });

  await test('v72 omtrek om de steg: punten op of vlak bij de steg schuiven naar buiten', () => {
    const bar = box(-12, 12, -1.5, 1.5, 5, 8), pts = [];
    for (let k = 0; k < 64; k++) { const a = k / 64 * Math.PI * 2; pts.push([16 * Math.cos(a), 3 * Math.sin(a), 0]); } // smalle ellips: loopt over de steg
    const out = keepOutlineClear(pts, [bar], [0, 0, 1], 3);
    for (const p of out) { const dx = Math.max(0, Math.abs(p[0]) - 12), dy = Math.max(0, Math.abs(p[1]) - 1.5); assert.ok(Math.hypot(dx, dy) > 2.6, `punt ${p.map(v => v.toFixed(1))} te dicht bij de steg`); }
  });

  await test('v72 rand strak: franjes weg, inham dicht, uitstekende tong blijft (geen vlies onder de kam)', () => {
    let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const spikes = Array.from({ length: 14 }, () => rnd() * Math.PI * 2);
    const inside = (x, y) => {
      const r = Math.hypot(x, y), a = Math.atan2(y, x);
      if (x > -3 && x < 3 && y > 11 && y < 20.5) return false;                  // inham 6 mm breed, 9 mm diep
      if (r < 20) return true;
      if (Math.abs(y) < 3.5 && x < -19 && x > -31) return true;                 // tong (7 mm breed): blijft
      return spikes.some(s => { let d = Math.abs(a - s); d = Math.min(d, 2 * Math.PI - d); return d * r < 0.45 && r < 23; }); // franjes
    };
    const raw = sheet(inside, { x0: -32, x1: 26, y0: -26, y1: 26, z: ridge });
    const r = tidyBorder(raw, { fringe: 1.5, notchWidth: 10 });
    const m = weld(r.soup, 1e-5), L = boundaryLoops(m).loops;
    assert.equal(L.length, 1, 'één gladde rand');
    assert.ok(r.report.fringeFaces > 0, 'franjes weg');
    assert.ok(r.report.notches.some(n => n.depth > 6 && n.width < 10.01), 'de inham in het front is dicht: ' + JSON.stringify(r.report.notches));
    const P = m.positions; let tongue = 0; for (let i = 0; i < P.length; i += 3) if (P[i] < -27) tongue++;
    assert.ok(tongue > 50, 'de tong is er nog');
    const q = quality(m); assert.equal(q.nonManifold, 0);
  });

  await test('v72 automatische omtrek: zelfkruisende lusjes eruit, de grote omtrek blijft', () => {
    const b = axisBasis([0, 0, 1]), pts = [];
    for (let k = 0; k < 80; k++) { const a = k / 80 * Math.PI * 2; pts.push([20 * Math.cos(a), 12 * Math.sin(a), 0]); }
    pts.splice(20, 0, [10, 16, 0], [6, 9, 0], [12, 9, 0], [9, 16, 0]); // lusje dat de omtrek kruist
    const u = untangle(pts, b), poly = u.map(p => b.project(p));
    assert.ok(!validContour(pts.map(p => b.project(p)).map(q => [q[0] * 10, q[1] * 10])), 'vooraf: kruist zichzelf');
    assert.ok(validContour(poly.map(q => [q[0] * 10, q[1] * 10])), 'daarna geldig');
    let area = 0; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; area += p[0] * q[1] - q[0] * p[1]; }
    assert.ok(Math.abs(area / 2) > 0.85 * Math.PI * 20 * 12, `de grote omtrek blijft (${(Math.abs(area) / 2).toFixed(0)} mm²)`);
  });

  await test('v72 handvat: gebogen handvat is gesloten en manifold', () => {
    const frame = { O: [0, 0, 0], X: [1, 0, 0], Y: [0, 1, 0], N: [0, 0, 1], depth: 20 };
    const soup = handleGeometry(frame, HANDLE_DEFAULT, { base: 2, labial: 2, sink: 2, conform: null });
    const q = quality(weld(soup, 1e-4)); assert.ok(q.watertight && q.nonManifold === 0 && q.components === 1, JSON.stringify(q));
  });

  await test('v72 middellijn: M ligt op de middelloodlijn van R-L, ook bij een scheve, ongelijke boog', () => {
    const base = anatomicJaw({ jaw: 'lower', step: 0.5 }), src = base.soup ?? base;
    const c = Math.cos(0.35), s = Math.sin(0.35), out = [];
    for (let i = 0; i < src.length; i += 9) { // 20° gedraaid en de linker kant 10 mm korter
      const t = [0, 1, 2].map(k => [src[i + k * 3], src[i + k * 3 + 1], src[i + k * 3 + 2]]);
      if (t.some(p => p[0] < -15 && p[1] < -2)) continue;
      for (const p of t) out.push(c * p[0] - s * p[1], s * p[0] + c * p[1], p[2]);
    }
    const soup = Float32Array.from(out), ax = occlusalAxis(soup), lm = autoLandmarks(soup, ax), b = axisBasis(ax.axis);
    const [R, M, L] = [lm.R, lm.M, lm.L].map(p => b.project(p)), O = [(R[0] + L[0]) / 2, (R[1] + L[1]) / 2];
    const d = [L[0] - R[0], L[1] - R[1]], n = Math.hypot(...d), across = Math.abs(((M[0] - O[0]) * d[0] + (M[1] - O[1]) * d[1]) / n);
    assert.ok(across < 3.2, `M ${across.toFixed(1)} mm naast de middellijn`);
  });

  await test('v72 taal: meldingen met dubbele punt en meerdere zinnen helemaal vertaald', () => {
    assert.equal(tr('Zonder steg: lepel, beetplaat en basis liggen alleen op de kaak. De steg blijft doorzichtig zichtbaar.', 'en'), 'Without bar: tray, bite plate and base rest on the jaw only. The bar stays visible, transparent.');
    const msg = 'De omtrek kruist zichzelf of is te klein. Versleep of verwijder het punt waar de lijn kruist. De wijziging is teruggedraaid.';
    assert.ok(!/omtrek|verwijder|teruggedraaid/.test(tr(msg, 'de')), tr(msg, 'de'));
    assert.equal(tr('Rand strak: franjes weg (47.325 facetten) · 1 inham dicht (7,0 mm breed) · 2 gaten gedicht. ↶ Terug zet het terug.', 'en'), 'Edge tidied: fringes removed (47,325 faces) · 1 notch closed (7.0 mm wide) · 2 holes closed. ↶ Back restores it.');
  });
});
// ---------- v73 ----------
await blok(async () => {
  const { keepOutlineClear, barBlocks, wallAroundRelief } = await import(J + 'parts.js');
  const { axisBasis, outlinePolygon } = await import(J + 'trim.js');
  const { capUnderRim } = await import(J + 'construct.js');
  const { unionSubtractClip, loadManifold, fromManifold } = await import(J + 'csg.js');
  const { extendBorder } = await import(J + 'prep.js');
  const { TriBVH } = await import(J + 'bvh.js');
  const { selfIntersections } = await import(J + 'meshcheck.js');
  const { defaultFrame } = await import(J + 'setup.js');
  const { formArch } = await import(J + 'teeth.js');
  const box = (x0, x1, y0, y1, z0, z1, n = 6) => {
    const out = [], L = [x0, y0, z0], H = [x1, y1, z1];
    for (let ax = 0; ax < 3; ax++) for (const side of [0, 1]) {
      const u = (ax + 1) % 3, v = (ax + 2) % 3, P = (i, j) => { const p = [0, 0, 0]; p[ax] = side ? H[ax] : L[ax]; p[u] = L[u] + (H[u] - L[u]) * i / n; p[v] = L[v] + (H[v] - L[v]) * j / n; return p; };
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1); if (side) out.push(...a, ...b, ...c, ...a, ...c, ...d); else out.push(...a, ...c, ...b, ...a, ...d, ...c); }
    }
    return Float32Array.from(out);
  };
  const barDist = (p, x0, x1, y0, y1) => Math.hypot(Math.max(0, x0 - p[0], p[0] - x1), Math.max(0, y0 - p[1], p[1] - y1));
  const valid = (pts, b) => validContour(outlinePolygon(pts, b, { step: 1 }).map(q => [q[0] * 10, q[1] * 10]));

  await test('v73 omtrek om de steg: inkeping (frenulum) vlak naast de steg → geldig, nergens te dicht, de rest onveranderd', () => {
    const bar = box(-12, 12, -1.5, 1.5, 5, 8), b = axisBasis([0, 0, 1]), pts = [];
    for (let k = 0; k < 120; k++) { const a = k / 120 * Math.PI * 2; pts.push([22 * Math.cos(a), 12 * Math.sin(a), -3]); }
    // smalle inkeping vanaf linguaal (onder) tot 1,5 mm van de steg, 3 mm breed, zoals een tongriem naast een abutment
    const i0 = pts.findIndex(p => p[0] > -2 && p[1] < 0); pts.splice(i0, 0, [-1.5, -12, -3], [-1.5, -3, -3], [0, -2.8, -3], [1.5, -3, -3], [1.5, -12, -3]);
    const rep = {}, out = keepOutlineClear(pts, [bar], [0, 0, 1], 6.5, { minClear: 5, report: rep });
    assert.ok(valid(out, b), 'kruist zichzelf niet');
    for (const p of out) assert.ok(barDist(p, -12, 12, -1.5, 1.5) > 4.7, `punt ${p.map(v => v.toFixed(1))} te dicht bij de steg (${barDist(p, -12, 12, -1.5, 1.5).toFixed(2)})`);
    const far = pts.filter(p => barDist(p, -12, 12, -1.5, 1.5) > 12);
    for (const p of far) assert.ok(out.some(q => q[0] === p[0] && q[1] === p[1] && q[2] === p[2]), 'punten ver van de steg blijven precies gelijk');
    assert.ok(rep.replaced > 0 && rep.clearance < 2, 'het stuk bij de inkeping is vervangen');
  });

  await test('v73 omtrek om de steg: niet verder naar buiten dan nodig (geen overextensie over de plooi)', () => {
    const bar = box(-12, 12, -1.5, 1.5, 5, 8), pts = [];
    for (let k = 0; k < 120; k++) { const a = k / 120 * Math.PI * 2; pts.push([22 * Math.cos(a), 6 * Math.sin(a), -3]); } // ≥ 3,5 mm naast de steg
    assert.equal(keepOutlineClear(pts, [bar], [0, 0, 1], 6.5, { minClear: 3 }), pts, 'een bolle omtrek op ≥ 3,5 mm blijft staan (minstens 3 mm is genoeg)');
    const out = keepOutlineClear(pts, [bar], [0, 0, 1], 6.5, { minClear: 5 });
    assert.ok(out !== pts && valid(out, axisBasis([0, 0, 1])), 'met minstens 5 mm wel naar buiten, geldig');
    for (const p of out) assert.ok(barDist(p, -12, 12, -1.5, 1.5) > 4.7, 'overal minstens 5 mm');
  });

  await test('v73 beetwal: hoogste kap onder de wal en naast de wal, per boogpositie', () => {
    const frame = defaultFrame('lower', 50, 40), arch = formArch({ width: 50, depth: 40, form: 'oval' }), [fx, fy] = arch(0);
    const under = box(fx - 3, fx + 3, fy - 1, fy + 1, 2, 7.5), beside = box(fx - 2, fx + 2, fy - 12, fy - 10, 2, 9);
    const r = capUnderRim(frame, Float32Array.from([...under, ...beside]), { width: 8, anteriorWidth: 5, form: 'oval' });
    const mid = r.ts.reduce((bi, t, i) => Math.abs(t) < Math.abs(r.ts[bi]) ? i : bi, 0);
    assert.ok(Math.abs(r.top[mid] - 7.5) < 1e-3, `kap onder de wal ${r.top[mid]}`);
    assert.ok(Math.max(...r.beside) > 8.99 && Math.max(...r.beside) < 9.01, 'kap naast de wal apart');
    assert.equal(r.top[0], -Infinity, 'achteraan geen kap');
  });

  await test('v73 samenvoegen + uitsparen + weefselblok in één keer: gesloten, volume klopt', async () => {
    await loadManifold();
    const a = box(0, 10, 0, 10, 0, 4), b = box(5, 15, 0, 10, 0, 4), cut = box(2, 4, -1, 11, -1, 2), block = box(-1, 16, -1, 11, -2, 0.5);
    const r = {}, out = await unionSubtractClip([a, b], [cut], [async () => { throw Error('eerste blok mislukt'); }, async () => block], r);
    const q = quality(weld(out, 1e-6));
    assert.ok(q.watertight && q.nonManifold === 0 && q.components === 1, JSON.stringify(q));
    assert.equal(r.clip, 1, 'tweede weefselblok gebruikt');
    assert.ok(Math.abs(q.volume - (15 * 10 * 3.5 - 2 * 10 * 1.5)) < 0.05, `volume ${q.volume}`);
  });

  await test('v93 pasvlak uit één snede: geen randje rond een tand die door de plaat stak, en ingestelde ruimte blijft ook onder de tand vrij', async () => {
    await loadManifold();
    const plate = box(0, 20, 0, 20, 0, 3), tooth = box(8, 12, 8, 12, -4, 8), levels = s => [...new Set([...s].filter((v, i) => i % 3 === 2 && v < 0.5).map(v => Math.round(v * 1e4) / 1e4))].sort((a, b) => a - b);
    const under = z => [async () => box(-2, 22, -2, 22, -6, z)], one = await unionSubtractClip([plate, tooth], [], under(0.002)), q = quality(weld(one, 1e-6)); // zoals tissueMakers in main.js: 0,002 mm ín de plaat
    assert.ok(q.watertight && q.nonManifold === 0 && q.components === 1, JSON.stringify(q)); assert.deepEqual(levels(one), [0.002], 'één vlak'); assert.deepEqual(levels(await unionSubtractClip([plate, tooth], [], under(-0.005))), [-0.005, 0], 'zo was het: een randje van 0,005 mm');
    // ruimte 0,2 mm: de plaat begint op 0,2; de laag ertussen (tot 0,05 mm in de plaat) wordt alleen uit de tand gesneden
    const high = box(0, 20, 0, 20, 0.2, 3.2), r = {}, free = await unionSubtractClip([high, tooth], [], under(0.002), r, { spacer: async () => box(-2, 22, -2, 22, 0, 0.25) }); const f = quality(weld(free, 1e-6));
    assert.ok(r.spacer && f.watertight && f.components === 1, JSON.stringify([r, f])); assert.deepEqual(levels(free), [0.2], 'ruimte onder de tand vrij'); assert.ok(Math.abs(f.volume - (400 * 3 + 16 * (8 - 3.2))) < 0.05, `volume ${f.volume}`);
    const r2 = {}, still = await unionSubtractClip([high, tooth], [], under(0.002), r2, { spacer: async () => { throw Error('laag mislukt'); } }); assert.ok(r2.spacerError && still.length, 'zonder die laag gaat het werk gewoon door');
  });

  await test('v73 rand aanvullen met gewicht: alleen waar het moet, zachte overgang, kruist niet', () => {
    const out = []; for (let x = -10; x < 10; x += 0.5) for (let y = -10; y < 10; y += 0.5) out.push(x, y, 0, x + 0.5, y, 0, x + 0.5, y + 0.5, 0, x, y, 0, x + 0.5, y + 0.5, 0, x, y + 0.5, 0);
    const sheet = Float32Array.from(out), w = p => p[1] > 9.9 ? Math.max(0, Math.min(1, (6 - Math.abs(p[0])) / 3)) : 0;
    const e = extendBorder(sheet, { length: 4, step: 0.5, weight: w });
    assert.ok(e.report.added > 0 && e.report.designedFrom === sheet.length / 9);
    let maxY = -Infinity, maxYfar = -Infinity; for (let i = sheet.length; i < e.soup.length; i += 3) { const x = e.soup[i], y = e.soup[i + 1]; maxY = Math.max(maxY, y); if (Math.abs(x) > 6.5) maxYfar = Math.max(maxYfar, y); }
    assert.ok(maxY > 13.5, `midden 4 mm verlengd (${maxY.toFixed(2)})`); assert.ok(maxYfar < 10.01, 'buiten het gewicht niets');
    const m = weld(e.soup, 1e-6), si = selfIntersections(m), q = quality(m);
    assert.equal(si.pairs, 0, 'geen zelfdoorsnijding'); assert.ok(q.nonManifold === 0 && q.components === 1, JSON.stringify(q));
  });

  await test('v73 BVH-straal: zelfde treffer als alle driehoeken aflopen', () => {
    const soup = anatomicJaw({ jaw: 'upper', step: 1.2 }).soup, bvh = new TriBVH(soup);
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 60; k++) {
      const o = [rnd() * 60 - 30, rnd() * 50 - 15, 20], d = [rnd() * 0.4 - 0.2, rnd() * 0.4 - 0.2, -1], l = Math.hypot(...d); d.forEach((v, i) => d[i] = v / l);
      let best = Infinity;
      for (let f = 0; f < soup.length / 9; f++) { const s = f * 9, e1 = [0, 1, 2].map(i => soup[s + 3 + i] - soup[s + i]), e2 = [0, 1, 2].map(i => soup[s + 6 + i] - soup[s + i]);
        const p = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]], det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2]; if (Math.abs(det) < 1e-14) continue;
        const t0 = [0, 1, 2].map(i => o[i] - soup[s + i]), u = (t0[0] * p[0] + t0[1] * p[1] + t0[2] * p[2]) / det; if (u < 0 || u > 1) continue;
        const qv = [t0[1] * e1[2] - t0[2] * e1[1], t0[2] * e1[0] - t0[0] * e1[2], t0[0] * e1[1] - t0[1] * e1[0]], v = (d[0] * qv[0] + d[1] * qv[1] + d[2] * qv[2]) / det; if (v < 0 || u + v > 1) continue;
        const t = (e2[0] * qv[0] + e2[1] * qv[1] + e2[2] * qv[2]) / det; if (t > 1e-6 && t < best) best = t; }
      const got = bvh.ray(...o, ...d);
      assert.ok(best === Infinity ? got === Infinity : Math.abs(got - best) < 1e-6, `straal ${k}: ${got} ≠ ${best}`);
    }
  });

  await test('v73 wanddikte rond de uitsparing: plafond en zijwand gemeten door het materiaal', async () => {
    await loadManifold();
    const plate = box(-10, 10, -5, 5, 0, 6), relief = box(-12, 12, -1, 1, -1, 3);
    const out = await unionSubtractClip([plate], [relief], []);
    const w = wallAroundRelief(out, relief, null, [0, 0, 1]);
    assert.ok(Math.abs(w.top.p5 - 3) < 0.02 && Math.abs(w.top.min - 3) < 0.02, `plafond ${JSON.stringify(w.top)}`);
    assert.ok(Math.abs(w.side.p5 - 4) < 0.02, `zijwand ${JSON.stringify(w.side)}`);
  });

  await test('v73 kap op een helling: onderkant midden in de wand, nooit in de afdrukruimte', () => {
    const k = 1.2, out = []; // helling van 50°: 2 mm loodrecht = 3,1 mm verticaal (v72 gebruikte vast 3 mm: in de afdrukruimte)
    for (let x = -20; x < 20; x += 0.4) for (let y = -10; y < 10; y += 0.4) { const z = (a, b) => k * b; out.push(x, y, z(x, y), x + 0.4, y, z(x + 0.4, y), x + 0.4, y + 0.4, z(x + 0.4, y + 0.4), x, y, z(x, y), x + 0.4, y + 0.4, z(x + 0.4, y + 0.4), x, y + 0.4, z(x, y + 0.4)); }
    const scan = Float32Array.from(out), bar = box(-8, 8, -1, 1, 3, 6);
    const { cap } = barBlocks([bar], [0, 0, 1], { gap: 2, wall: 2.5, scan });
    const inner = 2 * Math.hypot(1, k); let worst = Infinity;
    for (let i = 0; i < cap.length; i += 3) { const x = cap[i], y = cap[i + 1], z = cap[i + 2]; if (Math.abs(x) > 6 || Math.abs(y) < 1.5 || Math.abs(y) > 8) continue; worst = Math.min(worst, z - k * y); }
    assert.ok(worst > inner + 0.3, `onderkant ${worst.toFixed(2)} mm verticaal boven de helling, afdrukruimte ${inner.toFixed(2)}`);
  });
});
// ---------- v74: iso-oppervlak van een veld en anatomisch tandvlees ----------
await blok(async () => {
  const { isoFieldSync } = await import(J + 'isofield.js');
  const { gingivaSteps, signedDistanceToSheet, footprintFields } = await import(J + 'gingiva.js');
  const { anatomicTooth } = await import(J + 'crowns.js');
  const { selfIntersections } = await import(J + 'meshcheck.js');
  const { toSoup } = await import(J + 'mesh.js');
  const run = g => { let r = g.next(); while (!r.done) r = g.next(); return r.value; };

  await test('v74 iso-oppervlak: gesloten en manifold, ook bij bijna rakende bollen en een afgesneden lichaam', () => {
    const cases = [
      [(x, y, z) => Math.hypot(x, y, z) - 5, [-7, -7, -7], [7, 7, 7], 4 / 3 * Math.PI * 125],
      [(x, y, z) => Math.min(Math.hypot(x - 3.05, y, z) - 3, Math.hypot(x + 3.05, y, z) - 3), [-8, -5, -5], [8, 5, 5], 2 * 4 / 3 * Math.PI * 27],
      [(x, y, z) => Math.hypot(x, y, z) - 5, [-7, -7, -2], [7, 7, 7], null],
    ];
    for (const [f, lo, hi, vol] of cases) {
      const r = isoFieldSync({ field: f, h: 0.25, lo, hi, starts: [{ p: [3, 0, 0], d: [0, 0, 1] }, { p: [-3, 0, 0], d: [0, 0, 1] }] });
      const q = quality({ positions: r.positions, indices: r.indices });
      assert.ok(q.watertight && q.nonManifold === 0 && q.open === 0, JSON.stringify(q));
      if (vol) assert.ok(Math.abs(q.volume - vol) / vol < 0.01, `volume ${q.volume} ≠ ${vol}`);
      assert.equal(selfIntersections(weld(toSoup({ positions: r.positions, indices: r.indices }), 1e-7)).pairs, 0);
    }
  });

  await test('v74 tandvlees: gesloten lichaam, festoen bij het zenit, papil ertussen, flens tot in de basis', async () => {
    // vlakke 'scan' (z = 0, normalen omhoog), basis 2,2 mm dik, twee centrale snijtanden 3 mm boven de basis
    const scanArr = []; for (let x = -30; x < 30; x += 1) for (let y = -20; y < 20; y += 1) scanArr.push(x, y, 0, x + 1, y, 0, x + 1, y + 1, 0, x, y, 0, x + 1, y + 1, 0, x, y + 1, 0);
    const scan = Float32Array.from(scanArr), level = 2.2;
    const baseSoup = (() => { const b = [], q = (a, c, d, e) => b.push(...a, ...c, ...d, ...a, ...d, ...e), P = (x, y, z) => [x, y, z];
      const [x0, x1, y0, y1, z0, z1] = [-30, 30, -20, 20, 0, level];
      q(P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)); q(P(x0, y0, z0), P(x0, y1, z0), P(x1, y1, z0), P(x1, y0, z0));
      q(P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1)); q(P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1), P(x1, y0, z1));
      q(P(x1, y1, z0), P(x0, y1, z0), P(x0, y1, z1), P(x1, y1, z1)); q(P(x0, y1, z0), P(x0, y0, z0), P(x0, y0, z1), P(x0, y1, z1));
      return Float32Array.from(b); })();
    const frame = { O: [0, 0, 0], X: [1, 0, 0], Y: [0, 1, 0], N: [0, 0, 1] }, h0 = level + 3;
    const teeth = [[11, -4.3, false], [21, 4.3, true]].map(([fdi, cx]) => {
      const t = anatomicTooth(fdi, { rootLength: 4 }), s = t.soup, w = new Float32Array(s.length);
      for (let i = 0; i < s.length; i += 3) { w[i] = -s[i] + cx; w[i + 1] = s[i + 2]; w[i + 2] = s[i + 1] + h0; } // lokaal (x, y = kroon, z = buccaal) → wereld (een draaiing: x = N × buccaal)
      return { fdi, soup: w, o: [cx, 0, h0], ax: [0, 0, 1], bu: [0, 1, 0] };
    });
    const r = run(gingivaSteps({ frame, teeth, baseSd: signedDistanceToSheet(scan), level, footprint: footprintFields(baseSoup, frame), opts: { over: 1 } }));
    const m = { positions: r.positions, indices: r.indices }, q = quality(m);
    assert.ok(q.watertight && q.nonManifold === 0 && q.components === 1, JSON.stringify(q));
    // hoogste tandvlees labiaal (y > 2) bij het midden van 21 en tussen de tanden (x = 0)
    // alleen punten buiten de kroon tellen (binnen de kroon loopt het lichaam onzichtbaar 1 mm door)
    const { signedDistanceTo } = await import(J + 'gingiva.js'), sd21 = signedDistanceTo(teeth[1].soup), sd11 = signedDistanceTo(teeth[0].soup);
    const P = r.positions; let zen = -Infinity, pap = -Infinity, low = Infinity;
    for (let i = 0; i < P.length; i += 3) {
      const x = P[i], y = P[i + 1], z = P[i + 2]; if (z < low) low = z;
      if (Math.min(sd21(x, y, z, 2), sd11(x, y, z, 2)) < 0.05) continue;
      if (y > 1.5 && y < 5 && Math.abs(x - 4.3) < 0.4) zen = Math.max(zen, z);
      if (y > 0.5 && y < 5 && Math.abs(x) < 0.3) pap = Math.max(pap, z);
    }
    assert.ok(zen > h0 + 0.4 && zen < h0 + 1.6, `zenit ${(zen - h0).toFixed(2)} mm boven de hals (verwacht ± 1)`);
    assert.ok(pap > zen + 1.2, `papil ${(pap - h0).toFixed(2)} mm, zenit ${(zen - h0).toFixed(2)} mm`);
    assert.ok(low > 0.3 * level && low < level, `onderkant ${low.toFixed(2)} mm: in de basiswand`);
  });
});
// ---------- v75: gladde kap over de steg ----------
await blok(async () => {
  const { smoothCapSteps } = await import(J + 'capsmooth.js');
  const { signedDistanceToSheet } = await import(J + 'gingiva.js');
  const { barBlocks } = await import(J + 'parts.js');
  const { unionSubtractClip, loadManifold } = await import(J + 'csg.js');
  const { TriBVH } = await import(J + 'bvh.js');
  const { selfIntersections } = await import(J + 'meshcheck.js');
  const { toSoup } = await import(J + 'mesh.js');
  await test('v75 kap over de steg: gesloten, overal ± wanddikte boven de uitsparing, hol afgerond in de plaat', async () => {
    // kam (z = 3 − 0,08 y²), steg erop van 24 × 3 × 4 mm; beetplaat 0 / 2 mm
    const ridge = (x, y) => 3 - 0.08 * y * y, out = [];
    for (let x = -24; x < 24; x += 0.5) for (let y = -9; y < 9; y += 0.5) out.push(x, y, ridge(x, y), x + 0.5, y, ridge(x + 0.5, y), x + 0.5, y + 0.5, ridge(x + 0.5, y + 0.5), x, y, ridge(x, y), x + 0.5, y + 0.5, ridge(x + 0.5, y + 0.5), x, y + 0.5, ridge(x, y + 0.5));
    const scan = Float32Array.from(out), gap = 0, wall = 2;
    const bar = (() => { const b = [], P = (x, y, z) => [x, y, z], q = (a, c, d, e) => b.push(...a, ...c, ...d, ...a, ...d, ...e), [x0, x1, y0, y1, z0, z1] = [-12, 12, -1.5, 1.5, 4, 8];
      q(P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)); q(P(x0, y0, z0), P(x0, y1, z0), P(x1, y1, z0), P(x1, y0, z0)); q(P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1));
      q(P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1), P(x1, y0, z1)); q(P(x1, y1, z0), P(x0, y1, z0), P(x0, y1, z1), P(x1, y1, z1)); q(P(x0, y1, z0), P(x0, y0, z0), P(x0, y0, z1), P(x0, y1, z1)); return Float32Array.from(b); })();
    const plate = shell(scan, { gap, wall }).soup ?? shell(scan, { gap, wall });
    const pb = barBlocks([bar], [0, 0, 1], { gap, wall, scan });
    const g = smoothCapSteps({ relief: pb.relief, grid: pb.grid, plate, scanSd: signedDistanceToSheet(scan), gap, wall });
    let r = g.next(); while (!r.done) r = g.next();
    const m = { positions: r.value.positions, indices: r.value.indices }, q = quality(m);
    assert.ok(q.watertight && q.nonManifold === 0 && q.components === 1, JSON.stringify(q));
    // boven de steg: afstand van het kapoppervlak tot de uitsparing ± wall (niet dunner)
    const rb = new TriBVH(pb.relief), P = m.positions; let thin = Infinity, n = 0;
    for (let i = 0; i < P.length; i += 3) { if (P[i + 2] < 8.5 || Math.abs(P[i]) > 10) continue; thin = Math.min(thin, rb.closest(P[i], P[i + 1], P[i + 2], 10)); n++; }
    assert.ok(n > 50 && thin > wall - 0.2, `dunste kap boven de steg ${thin.toFixed(2)} mm (${n} punten)`);
    // samen met de plaat en zonder de uitsparing: één gesloten deel zonder overlap
    await loadManifold();
    const all = await unionSubtractClip([plate, toSoup(m)], [pb.relief], []), qa = quality(weld(all, 1e-6));
    assert.ok(qa.watertight && qa.nonManifold === 0 && qa.components === 1, JSON.stringify(qa));
    assert.equal(selfIntersections(weld(all, 1e-6)).pairs, 0);
  });
});
// ---------- v76: middellijn uit symmetrie, tandmaat in verhouding met de kaak ----------
for (const jawName of ['upper', 'lower']) {
  await test(`v76 middellijn ${jawName}: gedraaide kaak, één kant 6 mm korter gescand → M op de middellijn`, () => {
    const { soup, truth } = anatomicJaw({ jaw: jawName });
    const endY = truth.crestY(truth.archY.xEnd), keep = [];
    for (let f = 0; f < soup.length; f += 9) { let cut = false; for (let k = 0; k < 9; k += 3) if (soup[f + k] < -10 && soup[f + k + 1] < endY + 6) cut = true; if (!cut) for (let k = 0; k < 9; k++) keep.push(soup[f + k]); }
    const a = 12 * Math.PI / 180, c = Math.cos(a), sn = Math.sin(a), rot = new Float32Array(keep.length);
    for (let i = 0; i < keep.length; i += 3) { rot[i] = c * keep[i] - sn * keep[i + 1]; rot[i + 1] = sn * keep[i] + c * keep[i + 1]; rot[i + 2] = keep[i + 2]; }
    const lm = autoLandmarks(rot, { ...occlusalAxis(rot), axis: [0, 0, 1] }), f = archFrame(lm, jawName, [0, 0, 1]);
    const dM = Math.abs(lm.M[0] * c + lm.M[1] * sn), ang = Math.acos(Math.min(1, Math.abs(f.Y[0] * -sn + f.Y[1] * c))) * 180 / Math.PI;
    assert.ok(dM < 1, `M ${dM.toFixed(2)} mm naast de middellijn`);
    assert.ok(ang < 2.5, `middellijn ${ang.toFixed(1)}° scheef`);
    // O (midden tussen R en L) ook op de middellijn: de opstelling wordt symmetrisch
    const O = f.O; assert.ok(Math.abs(O[0] * c + O[1] * sn) < 1.5, 'O naast de middellijn');
  });
}
await test('v76 tandmaat: kleine kaak kleiner en zonder 7-en, grote kaak met 7-en; tuber/pad blijft vrij', () => {
  for (const jawName of ['upper', 'lower']) for (const grow of [1, 1.35]) {
    const { soup } = anatomicJaw({ jaw: jawName }), big = soup.slice();
    for (let i = 0; i < big.length; i += 3) { big[i] *= grow; big[i + 1] *= grow; }
    const lm = autoLandmarks(big, { ...occlusalAxis(big), axis: [0, 0, 1] }), frame = archFrame(lm, jawName, [0, 0, 1]);
    const { an } = A.analyseJaw(verticalCaster(big), frame), fit = A.fitDentition(an);
    const tag = `${jawName} ×${grow}: maat ${fit.scale.toFixed(2)} ${fit.omit7 ? 'zonder' : 'met'} 7`;
    if (grow === 1) assert.ok(fit.omit7 && fit.scale < 1.001, tag); else assert.ok(!fit.omit7 && fit.scale >= 0.97, tag);
    const ids = (jawName === 'upper' ? T.FDI_UPPER : T.FDI_LOWER).filter(i => i % 10 <= (fit.omit7 ? 6 : 7));
    const placed = placeTeeth(ids, frame, { arch: A.setupArch(an, { scale: fit.scale }), occlusalHeight: 10, scale: fit.scale });
    // distaal vlak van het laatste element vóór het tuber (BK: ≥ 3 mm vóór het einde van de kam) of de pad (OK: ≥ 1 mm)
    const crest = A.crestArch(an), P = crest.points, ends = [P[0], P.at(-1)];
    for (const side of [1, 2]) {
      const q = jawName === 'upper' ? side : 5 - side, last = placed.filter(t => Math.floor(t.fdi / 10) === q).sort((a, b) => b.fdi - a.fdi)[0];
      const c = last.arch2d, near = ends.reduce((b, e) => Math.hypot(c[0] - e[0], c[1] - e[1]) < Math.hypot(c[0] - b[0], c[1] - b[1]) ? e : b);
      const free = Math.hypot(c[0] - near[0], c[1] - near[1]) - last.dims.md / 2;
      assert.ok(free > (jawName === 'upper' ? 3 : 1), `${tag}: ${last.fdi} distaal ${free.toFixed(1)} mm vóór het einde van de kam`);
    }
  }
});
// ---------- v77: omtrek met ronde bolle punten, holle uitsparingen blijven ----------
await test('v77 omtrek: scherpe V (pad) wordt ≥ 3,5 mm rond, frenulum-uitsparing blijft', async () => {
  const { roundTips } = await import(J + 'contour.js'), { axisBasis, resampleLoop } = await import(J + 'trim.js');
  const b = axisBasis([0, 0, 1]);
  // U-vormige omtrek met een spitse punt onderaan (0, -20) en een smalle inkeping bovenaan (frenulum, 3 mm diep)
  const raw = [];
  for (let a = 0; a <= 180; a += 3) { const t = a * Math.PI / 180; raw.push([25 * Math.cos(t), 10 + 15 * Math.sin(t), 0]); }
  raw.push([-25, 10, 0], [-12, -20, 0], [0, -6, 0], [12, -20, 0], [25, 10, 0]); // twee spitse V's en daartussen een bocht naar binnen
  const pts = resampleLoop(raw, 0.6), out = resampleLoop(roundTips(pts, b, { radius: 3.5 }), 0.6), P = out.map(b.project), n = P.length;
  // kleinste bolle kromtestraal (over ± 1,5 mm)
  let area = 0; for (let i = 0; i < n; i++) area += P[i][0] * P[(i + 1) % n][1] - P[(i + 1) % n][0] * P[i][1];
  let minR = Infinity;
  for (let i = 0; i < n; i++) {
    const a = P[(i - 3 + n) % n], c = P[(i + 3) % n], B = P[i], u = [B[0] - a[0], B[1] - a[1]], v = [c[0] - B[0], c[1] - B[1]];
    const turn = Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]) * Math.sign(area);
    if (turn > 1e-3) minR = Math.min(minR, (Math.hypot(...u) + Math.hypot(...v)) / 2 / turn);
  }
  assert.ok(minR >= 3.0, `bolle straal ${minR.toFixed(2)} mm`);
  // de holle bocht naar binnen (0, -6) blijft waar hij was (± 0,6 mm)
  const dIn = Math.min(...out.map(p => Math.hypot(p[0], p[1] + 6)));
  assert.ok(dIn < 0.6, `holle bocht verschoven: ${dIn.toFixed(2)} mm`);
});
// ---------- v78: contactpunten op de echte kronen ----------
await test('v78 contacten: buren raken elkaar met 0,05 mm (geen spleet van 1 mm, geen indringing van 0,7 mm)', async () => {
  const THREE = await import('three'), { ArchRow, contactPack, crownDistance, rowState } = await import(J + 'arrange.js');
  const { soup } = anatomicJaw({ jaw: 'upper' });
  const lm = autoLandmarks(soup, { ...occlusalAxis(soup), axis: [0, 0, 1] }), frame = archFrame(lm, 'upper', [0, 0, 1]);
  const { an } = A.analyseJaw(verticalCaster(soup), frame), arch = A.setupArch(an, { concept: 'gysi' });
  const placed = placeTeeth(T.FDI_UPPER.filter(i => i % 10 <= 6), frame, { arch, occlusalHeight: 10, concept: 'gysi' });
  const objs = placed.map(t => { const o = new THREE.Object3D(); o.position.copy(t.position); o.quaternion.copy(t.quaternion); o.userData = { fdi: t.fdi, soup: t.soup }; o.updateMatrix(); return o; });
  const row = new ArchRow(frame, arch), byS = () => objs.slice().sort((a, b) => rowState(row, a).s - rowState(row, b).s);
  const dists = () => { const o = byS(); return o.slice(1).map((b, i) => crownDistance(o[i], b)); };
  const before = dists();
  assert.ok(Math.max(...before) > 0.3 || Math.min(...before) < -0.3, 'testopstelling had al exacte contacten: ' + before.map(d => d.toFixed(2)).join(' '));
  const rep = contactPack(row, objs, { overlap: 0.05 });
  const after = dists();
  for (const d of after) assert.ok(d > -0.08 && d < -0.02, 'contact ' + d.toFixed(3) + ' mm (na: ' + after.map(v => v.toFixed(2)).join(' ') + ')');
  assert.equal(rep.pairs.length, objs.length - 1);
  // volgorde langs de boog blijft gelijk (niemand springt over een buur)
  assert.deepEqual(byS().map(o => o.userData.fdi), [16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26]);
});
await test('v78 contacten: elk element houdt zijn afstand tot de kam (premolaar niet in de overgang naar de hoektand)', async () => {
  const THREE = await import('three'), { ArchRow, contactPackOnCrest, crestOffsets, crownDistance, rowState } = await import(J + 'arrange.js');
  const { soup } = anatomicJaw({ jaw: 'upper' });
  const lm = autoLandmarks(soup, { ...occlusalAxis(soup), axis: [0, 0, 1] }), frame = archFrame(lm, 'upper', [0, 0, 1]);
  const { an } = A.analyseJaw(verticalCaster(soup), frame), arch = A.setupArch(an, { concept: 'gysi' }), crest = A.crestArch(an).points;
  const placed = placeTeeth(T.FDI_UPPER.filter(i => i % 10 <= 6), frame, { arch, occlusalHeight: 10, concept: 'gysi' });
  const objs = placed.map(t => { const o = new THREE.Object3D(); o.position.copy(t.position); o.quaternion.copy(t.quaternion); o.userData = { fdi: t.fdi, soup: t.soup }; o.updateMatrix(); return o; });
  const row = new ArchRow(frame, arch), before = crestOffsets(row, objs, crest);
  contactPackOnCrest(row, objs, crest, { overlap: 0.05 });
  const after = crestOffsets(row, objs, crest);
  for (const o of objs) assert.ok(Math.abs(after.get(o) - before.get(o)) < 0.15, `${o.userData.fdi}: ${before.get(o).toFixed(2)} → ${after.get(o).toFixed(2)} mm van de kam`);
  const o = objs.slice().sort((a, b) => rowState(row, a).s - rowState(row, b).s);
  for (let i = 1; i < o.length; i++) { const d = crownDistance(o[i - 1], o[i]); assert.ok(d > -0.1 && d < 0, `contact ${o[i - 1].userData.fdi}/${o[i].userData.fdi} ${d.toFixed(3)}`); }
});
await test('v78 contacten over een steg: alleen het deel van de kroon dat na het inkorten overblijft telt', async () => {
  // twee kegelstompen (onder breder: het dichtste punt zit bij de hals), een 'steg' die de onderste helft wegneemt
  const THREE = await import('three'), { ArchRow, contactPack, contactMasks, crownDistance } = await import(J + 'arrange.js'), { signedDistanceTo } = await import(J + 'gingiva.js');
  const frame = { O: [0, 0, 0], X: [1, 0, 0], Y: [0, 1, 0], N: [0, 0, 1] }, row = new ArchRow(frame, t => [40 * t, 0]);
  const soupOf = g => Float32Array.from(g.toNonIndexed().attributes.position.array);
  const tooth = (x, fdi) => { const g = new THREE.CylinderGeometry(3, 3.5, 8, 64, 40); g.translate(0, 4, 0); const o = new THREE.Object3D(); o.position.set(x, 0, 0); o.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2); o.userData = { fdi, soup: soupOf(g) }; o.updateMatrix(); return o; };
  const relief = new THREE.BoxGeometry(30, 12, 6); relief.translate(0, 0, 1); // wereld z −2 … 4: onderste helft van de kronen
  const exclude = { sd: signedDistanceTo(soupOf(relief)) };
  const pair = () => [tooth(-3.6, 11), tooth(3.6, 21)];
  const [a, b] = pair(); contactPack(row, [a, b], { overlap: -0.02 });
  const m0 = contactMasks([a, b], exclude);
  assert.equal(m0.size, 2, 'beide kronen deels in de uitsparing');
  assert.ok(Math.abs(crownDistance(a, b) - 0.02) < 0.015, 'zonder uitsparing: contact bij de hals ' + crownDistance(a, b).toFixed(3));
  assert.ok(crownDistance(a, b, 6, m0) > 0.3, 'wat overblijft staat dan open: ' + crownDistance(a, b, 6, m0).toFixed(3));
  const [c, d] = pair(), rep = contactPack(row, [c, d], { overlap: -0.02, exclude });
  const m1 = contactMasks([c, d], exclude), kept = crownDistance(c, d, 6, m1);
  // v84: losse elementen mogen elkaar nergens raken, ook niet in de uitsparing (elk wordt apart ingekort: de snijvlakken
  // lagen anders op elkaar); hier zit het dichtste punt bij de hals, dus staat wat overblijft verder open
  assert.ok(kept >= 0.015, 'met uitsparing: wat overblijft staat vrij, ' + kept.toFixed(3) + ' ' + JSON.stringify(rep.pairs));
  const all = crownDistance(c, d, 6, null, true);
  assert.ok(all > 0 && all < 0.03, 'nergens in elkaar, ook niet in de uitsparing: ' + all.toFixed(3));
});
// ---------- v79 ----------
await test('v79 kamuiteinden: een hangend tuber (geleidelijk 2,6 mm hoger) blijft erbij, een sprong (wang) niet', async () => {
  const base = []; for (let i = 0; i <= 40; i++) base.push(+(-1 + i * 0.05).toFixed(2));
  const mk = f => ({ profiles: base.map(t => ({ t, h: f(t), missing: false })), stats: {} });
  // binnen [−0,8, 0,8] op kamhoogte 0; links (t > 0,6) loopt het tuber geleidelijk op tot 2,6 mm en daarna weer af
  const tuber = mk(t => t <= 0.6 ? 0 : Math.min(2.6, (t - 0.6) * 10) - (t > 0.9 ? (t - 0.9) * 20 : 0));
  A.trimCrestEnds(tuber, { tLo: -0.8, tHi: 0.8, up: 2, down: 2, jump: 1.2 });
  assert.equal(tuber.profiles.filter(p => p.trimmed).length, 0, 'tuber afgesneden: ' + tuber.profiles.filter(p => p.trimmed).map(p => p.t).join(' '));
  const cheek = mk(t => t > 0.83 ? 3.5 : 0); // de straal raakt ineens de wang
  A.trimCrestEnds(cheek, { tLo: -0.8, tHi: 0.8, up: 2, down: 2, jump: 1.2 });
  const cut = cheek.profiles.filter(p => p.trimmed).map(p => p.t);
  assert.deepEqual(cut, [0.85, 0.9, 0.95, 1], 'wang: ' + cut.join(' '));
});
await test('v79 gaten dichten: smalle gebogen spleet wordt dichtgeritst (korte driehoeken, kleinste oppervlak)', async () => {
  const { minAreaTriangulation } = await import(J + 'mesh.js');
  // spleet van 4,8 × 0,6 mm, 2 mm diep gebogen (zoals bij het frenulum): twee evenwijdige randen, heen en terug
  const pos = [], loop = [], n = 24;
  for (let i = 0; i <= n; i++) { const x = 4.8 * i / n, z = -2 * Math.sin(Math.PI * i / n); pos.push(x, 0, z); }
  for (let i = n; i >= 0; i--) { const x = 4.8 * i / n, z = -2 * Math.sin(Math.PI * i / n); pos.push(x, 0.6, z + 0.1); }
  for (let i = 0; i < pos.length / 3; i++) loop.push(i);
  const P = Float32Array.from(pos), tris = minAreaTriangulation(P, loop);
  assert.equal(tris.length, loop.length - 2);
  let longest = 0; for (const t of tris) for (let k = 0; k < 3; k++) { const a = t[k] * 3, b = t[(k + 1) % 3] * 3; longest = Math.max(longest, Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2])); }
  assert.ok(longest < 1.2, 'langste rib ' + longest.toFixed(2) + ' mm (waaier over de spleet?)');
  // elke rand van de lus precies één keer gebruikt (gesloten vulling)
  const used = new Map(); for (const t of tris) for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3], key = Math.min(a, b) + ':' + Math.max(a, b); used.set(key, (used.get(key) ?? 0) + 1); }
  for (let i = 0; i < loop.length; i++) { const a = loop[i], b = loop[(i + 1) % loop.length]; assert.equal(used.get(Math.min(a, b) + ':' + Math.max(a, b)), 1); }
});
await test('v79 basisschil: rand onderin een overhangende omslagplooi geeft geen plooi (v78: 474 snijdende paren)', async () => {
  const { shell } = await import(J + 'shell.js'), { selfIntersections } = await import(J + 'meshcheck.js'), { weld } = await import(J + 'mesh.js');
  // kam met een labiale wand die overhangt; de scan houdt op de bodem van het vestibulum op (rand)
  const prof = [[-12, 0], [-8, 2], [-4, 4], [-1, 5], [1, 4.6], [2.2, 3.4], [2.6, 1.8], [2.3, 0], [1.8, -1.6], [1.6, -2.8], [1.9, -3.6], [2.6, -4.0], [3.4, -4.1]];
  const P = []; for (let i = 1; i < prof.length; i++) { const [a, b] = [prof[i - 1], prof[i]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.3)); for (let k = 0; k < n; k++) P.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); } P.push(prof.at(-1));
  const xs = []; for (let x = -15; x <= 15.0001; x += 0.4) xs.push(x);
  const v = (i, j) => [xs[i], P[j][0], P[j][1]], tri = [];
  for (let i = 1; i < xs.length; i++) for (let j = 1; j < P.length; j++) { const a = v(i - 1, j - 1), b = v(i, j - 1), c = v(i, j), d = v(i - 1, j); tri.push(...a, ...b, ...c, ...a, ...c, ...d); }
  const rep = {}, out = shell(Float32Array.from(tri), { gap: 0, wall: 2.2 }, rep);
  assert.ok(rep.rimTilted > 0, 'randframe niet gekanteld');
  const si = selfIntersections(weld(out, 1e-5));
  assert.equal(si.pairs, 0, si.pairs + ' snijdende driehoekparen (plooi bij de rand)');
  const q = quality(weld(out, 1e-6)); assert.equal(q.open, 0); assert.equal(q.nonManifold, 0);
});
// ---------- v80 ----------
await test('v80 plooiregel: een opgekrulde scanrand is geen plooi (aangenomen 10 mm), een gescande plooi wel', async () => {
  // profielen van een bovenkaak: kam op h = 0; buccaal 0,4 mm-stappen
  const prof = (t, hs) => ({ t, missing: false, h: 0, buccal: (() => { const pts = hs.map((h, i) => ({ d: 0.4 * (i + 1), h, p: [0, 0, h] })); let iMin = 0; pts.forEach((q, i) => { if (q.h < pts[iMin].h) iMin = i; }); return { pts, sulcus: pts[iMin], edge: false }; })() });
  // opgekrulde rand van een oude prothese: 4 mm dalen tot −3, daarna 1,2 mm verder 2 mm omhoog en de scan houdt op
  const curl = [...Array(10)].map((_, i) => -0.3 * (i + 1)).concat([-2.2, -1.5, -1.0]);
  // echte omslagplooi: tot −8 op 6 mm, daarna loopt de lipwand nog 4 mm door en stijgt 6 mm
  const fold = [...Array(15)].map((_, i) => -8 * (i + 1) / 15).concat([...Array(10)].map((_, i) => -8 + 0.6 * (i + 1)));
  const mk = hs => ({ frame: { jaw: 'upper' }, ends: [], profiles: [-0.9, -0.8, -0.2, -0.1, 0, 0.1, 0.2, 0.8, 0.9].map(t => prof(t, hs)) });
  const a = A.occlusalPlaneRule(mk(curl));
  assert.ok(Math.abs(a.front - 12) < 1e-6, 'voor ' + a.front + ' (verwacht 0 − 10 + 22)');
  assert.ok(Math.abs(a.back - 8) < 1e-6, 'achter ' + a.back);
  assert.ok(a.notes.some(n => n.includes('niet gescand')), JSON.stringify(a.notes));
  const b = A.occlusalPlaneRule(mk(fold));
  assert.ok(Math.abs(b.front - 14) < 1e-6, 'voor ' + b.front + ' (verwacht −8 + 22)');
  assert.equal(b.notes.length, 0);
});
await test('v80 losse eilandjes aan de weefselkant vallen weg, een los element erboven niet', async () => {
  const { dropTissueIslands, weld, quality } = await import(J + 'mesh.js');
  const box = (lo, hi) => { const g = []; const c = (x, y, z) => [x ? hi[0] : lo[0], y ? hi[1] : lo[1], z ? hi[2] : lo[2]];
    const quads = [[[0,0,0],[0,1,0],[1,1,0],[1,0,0]], [[0,0,1],[1,0,1],[1,1,1],[0,1,1]], [[0,0,0],[1,0,0],[1,0,1],[0,0,1]], [[0,1,0],[0,1,1],[1,1,1],[1,1,0]], [[0,0,0],[0,0,1],[0,1,1],[0,1,0]], [[1,0,0],[1,1,0],[1,1,1],[1,0,1]]];
    for (const q of quads) { const [a, b, cc, d] = q.map(v => c(...v)); g.push(...a, ...b, ...cc, ...a, ...cc, ...d); } return g; };
  const soup = Float32Array.from([...box([-10, -10, 0], [10, 10, 3]), ...box([-2, -2, -5], [0, 0, -4]), ...box([3, 3, 6], [5, 5, 7])]);
  const r = dropTissueIslands(soup, (x, y, z) => z, 1);
  assert.equal(r.dropped, 1);
  assert.equal(quality(weld(r.soup, 1e-6)).components, 2, 'plaat + los element boven de plaat blijven');
});
// ---------- v81 ----------
await test('v81 opstelling overnemen: de elementen komen op de plek van de oude (hoogte, boog, per element ± 0,25 mm)', async () => {
  const THREE = await import('three'), { fitToReference } = await import(J + 'copysetup.js');
  const { soup } = anatomicJaw({ jaw: 'upper' });
  const lm = autoLandmarks(soup, { ...occlusalAxis(soup), axis: [0, 0, 1] }), frame = archFrame(lm, 'upper', [0, 0, 1]);
  const { an } = A.analyseJaw(verticalCaster(soup), frame), arch = A.setupArch(an, { concept: 'gysi' });
  const placed = placeTeeth(T.FDI_UPPER.filter(i => i % 10 <= 6), frame, { arch, occlusalHeight: 10, concept: 'gysi' });
  const items = placed.map(t => ({ fdi: t.fdi, soup: t.soup, M: new THREE.Matrix4().compose(t.position.clone(), t.quaternion.clone(), new THREE.Vector3(1, 1, 1)) }));
  // 'oude prothese': dezelfde kronen, de hele opstelling 1,5 mm verder van de kam en 1 mm naar voren, en elk element
  // nog 0,4 mm naar buiten (radiaal) — zoals een oude prothese met een iets bredere boog en een lager occlusievlak
  const N = new THREE.Vector3(...frame.N), Yv = new THREE.Vector3(...frame.Y), O = new THREE.Vector3(...frame.O);
  const target = items.map(it => {
    const p = new THREE.Vector3().setFromMatrixPosition(it.M), radial = p.clone().sub(O).projectOnPlane(N).normalize();
    const shift = N.clone().multiplyScalar(1.5).add(Yv.clone().multiplyScalar(1.0)).add(radial.multiplyScalar(0.4));
    return new THREE.Matrix4().makeTranslation(shift.x, shift.y, shift.z).multiply(it.M);
  });
  const parts = items.map((it, k) => { const e = target[k].elements, s = it.soup, o = new Float32Array(s.length); for (let i = 0; i < s.length; i += 3) { o[i] = e[0] * s[i] + e[4] * s[i + 1] + e[8] * s[i + 2] + e[12]; o[i + 1] = e[1] * s[i] + e[5] * s[i + 1] + e[9] * s[i + 2] + e[13]; o[i + 2] = e[2] * s[i] + e[6] * s[i + 1] + e[10] * s[i + 2] + e[14]; } return o; });
  const ref = new Float32Array(parts.reduce((a, p) => a + p.length, 0)); let k0 = 0; for (const p of parts) { ref.set(p, k0); k0 += p.length; }
  const rep = fitToReference(items, ref);
  const errs = items.map((it, k) => new THREE.Vector3().setFromMatrixPosition(it.M).distanceTo(new THREE.Vector3().setFromMatrixPosition(target[k])));
  assert.ok(Math.max(...errs) < 0.25, 'afwijking per element ' + errs.map(e => e.toFixed(2)).join(' '));
  // langs de boog per element vast (dat doen de contacten): bij de kiezen blijft daardoor ± 0,2 mm over
  assert.ok(rep.teeth.every(r => r.ok && r.rms < 0.3), JSON.stringify(rep.teeth.map(r => [r.fdi, +r.rms.toFixed(3), +r.cover.toFixed(2)])));
});
await test('v81 opstelling overnemen: een voorbeeld dat niet in dezelfde stand staat wordt niet gebruikt', async () => {
  const THREE = await import('three'), { fitToReference } = await import(J + 'copysetup.js');
  const { soup } = anatomicJaw({ jaw: 'upper' });
  const lm = autoLandmarks(soup, { ...occlusalAxis(soup), axis: [0, 0, 1] }), frame = archFrame(lm, 'upper', [0, 0, 1]);
  const { an } = A.analyseJaw(verticalCaster(soup), frame), arch = A.setupArch(an, { concept: 'gysi' });
  const placed = placeTeeth(T.FDI_UPPER.filter(i => i % 10 <= 6), frame, { arch, occlusalHeight: 10, concept: 'gysi' });
  const items = placed.map(t => ({ fdi: t.fdi, soup: t.soup, M: new THREE.Matrix4().compose(t.position.clone(), t.quaternion.clone(), new THREE.Vector3(1, 1, 1)) }));
  const before = items.map(it => it.M.clone());
  // 'oude prothese' in een ander assenstelsel: dezelfde kronen, 25 mm verschoven en 90° gedraaid
  const off = new THREE.Matrix4().makeRotationZ(Math.PI / 2).premultiply(new THREE.Matrix4().makeTranslation(25, -10, 6));
  const parts = items.map(it => { const M = off.clone().multiply(it.M), e = M.elements, s = it.soup, o = new Float32Array(s.length); for (let i = 0; i < s.length; i += 3) { o[i] = e[0] * s[i] + e[4] * s[i + 1] + e[8] * s[i + 2] + e[12]; o[i + 1] = e[1] * s[i] + e[5] * s[i + 1] + e[9] * s[i + 2] + e[13]; o[i + 2] = e[2] * s[i] + e[6] * s[i + 1] + e[10] * s[i + 2] + e[14]; } return o; });
  const ref = new Float32Array(parts.reduce((a, p) => a + p.length, 0)); let k0 = 0; for (const p of parts) { ref.set(p, k0); k0 += p.length; }
  const rep = fitToReference(items, ref);
  assert.ok(rep.aborted, 'niet afgebroken: ' + JSON.stringify(rep.global));
  items.forEach((it, k) => assert.ok(it.M.equals(before[k]), 'element verplaatst terwijl afgebroken'));
});
// ---------- v82: opstellen op een beetwal ----------
const B = await import(J + 'biterim.js');
// een wal zoals een tandarts die aanpast: boog = kamlijn + front labiaal, bovenkant = gekanteld vlak (ook zijdelings)
function testRim(jawName, { front, a, bx, by }, asym = 1) {
  const { frame, an } = crestSetup(jawName, asym);
  const crest = A.crestArch(an), arch = T.offsetArch(crest, A.toothOffsetRule(jawName, { front }));
  const rim = C.biteRim(frame, { width: 8, anteriorWidth: 5, embed: 3, arch, height: t => { const [x, y] = arch(t); return a + bx * x + by * y; } });
  return { frame, an, crest, arch, rim };
}
const distToArch = (arch, x, y) => { let b = Infinity, p = arch(-1); for (let i = 1; i <= 400; i++) { const q = arch(-1 + i / 200), dx = q[0] - p[0], dy = q[1] - p[1], L = dx * dx + dy * dy || 1, u = Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / L)); b = Math.min(b, Math.hypot(x - p[0] - u * dx, y - p[1] - u * dy)); p = q; } return b; };
for (const [jawName, P] of [['upper', { front: 6, a: 10.5, bx: -0.035, by: 0.09 }], ['lower', { front: 2.5, a: 8.5, bx: 0.03, by: 0.06 }]]) {
  await test(`v82 beetwal ${jawName}: occlusievlak (ook zijdelings gekanteld) en walmidden uit de scan van de wal`, () => {
    const { frame, crest, arch, rim } = testRim(jawName, P);
    const r = B.analyseRim(rim, frame, crest);
    assert.equal(r.kind, 'rim', r.reason);
    assert.ok(Math.abs(r.plane.a - P.a) < 0.15 && Math.abs(r.plane.bx - P.bx) < 0.003 && Math.abs(r.plane.by - P.by) < 0.004, `vlak ${r.plane.a.toFixed(2)} + ${r.plane.bx.toFixed(4)}x + ${r.plane.by.toFixed(4)}y`);
    assert.ok(Math.abs(r.roll - Math.atan(P.bx) * 180 / Math.PI) < 0.2, 'rol ' + r.roll.toFixed(2));
    const d = []; for (let i = r.run[0]; i <= r.run[1]; i++) { const x = r.stations[i]; d.push(distToArch(arch, x.p[0] + x.n[0] * x.centerS, x.p[1] + x.n[1] * x.centerS)); }
    const mean = d.reduce((s, v) => s + v, 0) / d.length;
    assert.ok(mean < 0.15 && Math.max(...d) < 0.6, `walmidden gem ${mean.toFixed(3)} max ${Math.max(...d).toFixed(3)} mm van de boog`);
    assert.ok(r.stats.spanR > 30 && r.stats.spanL > 30, JSON.stringify(r.stats));
  });
}
await test('v82 beetwal: front met het labiale vlak op de walrand en de snijrand op de bovenkant, zijdelings op het walmidden', async () => {
  const THREE = await import('three');
  const P = { front: 6, a: 10.5, bx: -0.035, by: 0.09 }, { frame, crest, rim } = testRim('upper', P);
  const r = B.analyseRim(rim, frame, crest), plan = B.rimPlan(r, { jaw: 'upper' });
  const placed = placeTeeth(T.FDI_UPPER.filter(i => i % 10 <= 6), frame, { arch: plan.arch, occlusalHeight: plan.rule.at, concept: 'gysi' });
  const items = placed.map(t => ({ fdi: t.fdi, soup: t.soup, M: new THREE.Matrix4().compose(t.position.clone(), t.quaternion.clone(), new THREE.Vector3(1, 1, 1)) }));
  for (let round = 0; round < 2; round++) for (const f of B.rimToothFit(r, plan, items, frame)) if (f.move) { const it = items.find(i => i.fdi === f.fdi); it.M.premultiply(new THREE.Matrix4().makeTranslation(...f.move)); }
  const fit = B.rimToothFit(r, plan, items, frame), sum = B.rimSummary(fit);
  for (const f of fit) {
    if (f.labial != null) { assert.ok(Math.abs(f.labial) < 0.08, `${f.fdi} labiaal ${f.labial.toFixed(2)} mm van de walrand`); assert.ok(Math.abs(f.level) < 0.08, `${f.fdi} snijrand ${f.level.toFixed(2)} mm van de bovenkant`); }
    else assert.ok(Math.abs(f.center) < 0.8, `${f.fdi} ${f.center.toFixed(2)} mm naast het walmidden`);
  }
  assert.ok(sum.front < 0.05 && sum.incisal < 0.05, JSON.stringify(sum));
  // de verschuiving van de front is klein (de boog uit rimPlan zet het tandcentrum al bijna goed)
  const fit0 = B.rimToothFit(r, plan, placed.map(t => ({ fdi: t.fdi, soup: t.soup, M: new THREE.Matrix4().compose(t.position.clone(), t.quaternion.clone(), new THREE.Vector3(1, 1, 1)) })), frame);
  for (const f of fit0) if (f.labial != null) assert.ok(Math.abs(f.labial) < 1.5, `${f.fdi} eerst ${f.labial.toFixed(2)} mm`);
});
await test('v82 soort voorbeeld: beetwal, oude prothese (tanden), kap over een steg of beetplaat zonder wal', async () => {
  const THREE = await import('three');
  const { frame, an, crest, rim } = testRim('upper', { front: 4, a: 10, bx: 0, by: 0.08 });
  assert.equal(B.analyseRim(rim, frame, crest).kind, 'rim');
  // tanden: de opstelling volgens de regels, als één soup in wereldcoördinaten
  const placed = placeTeeth(T.FDI_UPPER.filter(i => i % 10 <= 7), frame, { arch: A.setupArch(an, { concept: 'gysi' }), occlusalHeight: 10, concept: 'gysi' });
  const parts = placed.map(t => { const M = new THREE.Matrix4().compose(t.position, t.quaternion, new THREE.Vector3(1, 1, 1)), e = M.elements, s = t.soup, o = new Float32Array(s.length); for (let i = 0; i < s.length; i += 3) { o[i] = e[0] * s[i] + e[4] * s[i + 1] + e[8] * s[i + 2] + e[12]; o[i + 1] = e[1] * s[i] + e[5] * s[i + 1] + e[9] * s[i + 2] + e[13]; o[i + 2] = e[2] * s[i] + e[6] * s[i + 1] + e[10] * s[i + 2] + e[14]; } return o; });
  const teeth = new Float32Array(parts.reduce((a, p) => a + p.length, 0)); let k0 = 0; for (const p of parts) { teeth.set(p, k0); k0 += p.length; }
  const rt = B.analyseRim(teeth, frame, crest);
  assert.equal(rt.kind, 'teeth', JSON.stringify(rt.stats));
  // kap over een steg in het front (± 20 mm aan elke kant): geen wal en geen tanden
  const arch = A.setupArch(an, { concept: 'gysi' }), cap = C.biteRim(frame, { width: 9, anteriorWidth: 9, embed: 3, arch: t => arch(t * 0.42), height: 8 });
  assert.equal(B.analyseRim(cap, frame, crest).kind, 'none');
  // beetplaat zonder wal: niets boven de kam
  assert.equal(B.analyseRim(C.biteRim(frame, { width: 9, embed: 3, arch, height: 2 }), frame, crest).kind, 'none');
});
await test('v82 snijdende driehoeken: een plooitje in een gesloten mesh wordt hersteld (dicht, manifold, kleine lap)', async () => {
  const THREE = await import('three'), { selfIntersections, repairSelfIntersections } = await import(J + 'meshcheck.js');
  const g = new THREE.SphereGeometry(10, 48, 24), soup = Float32Array.from(g.toNonIndexed().attributes.position.array);
  // één punt van de bol door de bol heen naar de overkant duwen: zijn waaier steekt door de overkant
  const m0 = weld(soup, 1e-6), P = m0.positions; let v = 0, best = -1;
  for (let i = 0; i < P.length / 3; i++) { const z = Math.abs(P[i * 3 + 2]); if (z < 1 && P[i * 3] > best) { best = P[i * 3]; v = i; } }
  const old = [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]], moved = soup.slice();
  for (let i = 0; i < moved.length; i += 3) if (Math.abs(moved[i] - old[0]) < 1e-5 && Math.abs(moved[i + 1] - old[1]) < 1e-5 && Math.abs(moved[i + 2] - old[2]) < 1e-5) { moved[i] -= 21; }
  const before = selfIntersections(weld(moved, 1e-6)).pairs;
  assert.ok(before > 0, 'testmesh heeft geen snijdende driehoeken');
  const r = repairSelfIntersections(moved);
  assert.ok(r.changed && r.after === 0, `paren ${r.before} → ${r.after}`);
  const q = quality(weld(r.soup, 1e-6));
  assert.ok(q.open === 0 && q.nonManifold === 0 && q.components === 1, JSON.stringify({ open: q.open, nm: q.nonManifold, parts: q.components }));
  assert.ok(r.maxDev < 1.5 && r.removed < 60, `lap ${r.maxDev.toFixed(2)} mm, ${r.removed} vlakken`);
  // een schone mesh blijft ongewijzigd
  const clean = repairSelfIntersections(soup); assert.ok(!clean.changed && clean.soup === soup);
});
// ---------- v82: uitsnijden langs een omtrek op een overhangende wand ----------
// Profiel zoals in het vestibulum van een echte bovenkaak: plateau (kam), rand op een wand die eerst naar buiten en
// dan onder de overhang naar binnen buigt (bolling), dan de omslagplooi. Op twee plekken loopt de wand binnen de
// lijn (x > 0) door tot de bolling: daar kwam de strook onder de overhang via de wand mee.
function overhangScan({ corridors = true } = {}) {
  const prof = (y) => {
    const c = corridors && (Math.abs(y - 5) < 1 || Math.abs(y + 5) < 1);
    return [[25, 4.6], [12, 4.5], [6, 4.4], [2, 3.8], [0, 3.2], c ? [0.1, 2.5] : [-0.3, 2.5], c ? [0.15, 1.6] : [-0.2, 1.6], [0.2, 0.8], [0.6, -0.2], [0.4, -0.9], [0, -1.2], [-1, -1.3], [-3, -1.2], [-4, 0]];
  };
  const resample = (P, n) => { const cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const out = []; for (let k = 0; k < n; k++) { const s = cum.at(-1) * k / (n - 1); let i = 1; while (i < P.length - 1 && cum[i] < s) i++; const f = (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1); out.push([P[i - 1][0] + f * (P[i][0] - P[i - 1][0]), P[i - 1][1] + f * (P[i][1] - P[i - 1][1])]); } return out; };
  const ys = []; for (let y = -10; y <= 10.001; y += 0.25) ys.push(y);
  const rows = ys.map(y => resample(prof(y), 160).map(([x, z]) => [x, y, z])), tri = [];
  for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i + 1 < 160; i++) { const a = rows[j][i], b = rows[j][i + 1], c = rows[j + 1][i + 1], d = rows[j + 1][i]; tri.push(...a, ...d, ...c, ...a, ...c, ...b); }
  return Float32Array.from(tri);
}
// omtrek als rechthoek met punten om de mm (anders buigt de spline door de hoekpunten tot 2 mm naar buiten): linkerzijde
// op x = x0 (hoogte z0), de rest op het plateau
function overhangRing(x0, z0) {
  const top = x => x <= 0 ? z0 : x < 2 ? 3.2 + 0.3 * x : x < 6 ? 3.8 + 0.15 * (x - 2) : 4.4 + 0.1 * Math.min(1, (x - 6) / 6);
  const pts = [], Y = 9.13, X = 19.87; // niet precies op de rasterlijnen van de testscan
  for (let y = -Y; y < Y; y++) pts.push([x0, y, z0]);
  for (let x = x0; x < X; x++) pts.push([x, Y, top(x)]);
  for (let y = Y; y > -Y; y--) pts.push([X, y, top(X)]);
  for (let x = X; x > x0; x--) pts.push([x, -Y, top(x)]);
  return pts;
}
await test('v82 omtrek op een overhangende wand: de strook onder de overhang komt niet meer mee (geen gat, geen flap)', async () => {
  const TR = await import(J + 'trim.js'), scan = overhangScan(), ring = overhangRing(0.013, 3.2);
  const r = TR.trimByOutline(scan, ring, [0, 0, 1]), m = weld(r.soup, 1e-6), { loops } = boundaryLoops(m), P = m.positions;
  assert.equal(loops.length, 1, 'randen: ' + loops.map(l => l.length).join(' '));
  // de strook ligt op z < 0,8 (rand op 3,2); in de doorgangen mag de wand nog een stukje onder de rand meekomen
  let low = 0; for (let v = 0; v < P.length / 3; v++) if (P[v * 3 + 2] < 2) low++;
  assert.equal(low, 0, `${low} punten meer dan 1,2 mm onder de rand (strook onder de overhang)`);
  assert.ok(r.report.overhang > 0, JSON.stringify(r.report));
  // een beetplaat erop: dicht, één deel, en geen flap onder de overhang (geen plaatpunt op de strook, z < 1)
  const plate = shell(r.soup, { gap: 0, wall: 2, checkThin: true }), pm = weld(plate, 1e-6), q = quality(pm);
  assert.ok(q.open === 0 && q.nonManifold === 0 && q.components === 1, JSON.stringify({ open: q.open, nm: q.nonManifold, parts: q.components }));
  let flap = 0; const Q = pm.positions; for (let v = 0; v < Q.length / 3; v++) if (Q[v * 3 + 2] < 1 && Q[v * 3] > -1 && Math.abs(Q[v * 3 + 1]) < 8) flap++;
  assert.equal(flap, 0, `${flap} plaatpunten onder de overhang`);
});
await test('v82 omtrek in de omslagplooi (echte ondersnijding boven de rand) en een wand zonder doorgang: niets weggelaten', async () => {
  const TR = await import(J + 'trim.js');
  // rand in de plooi: de bolling ligt boven de rand en hoort bij het pasvlak
  const scan = overhangScan(), fold = overhangRing(-2.913, -1.2);
  const r = TR.trimByOutline(scan, fold, [0, 0, 1]);
  assert.ok(!r.report.overhang, JSON.stringify(r.report));
  let bulge = 0; const P = weld(r.soup, 1e-6).positions; for (let v = 0; v < P.length / 3; v++) if (P[v * 3 + 2] < 0 && P[v * 3] > 0.3) bulge++;
  assert.ok(bulge > 100, 'bolling (ondersnijding) niet in het pasvlak: ' + bulge);
  // rand boven op de wand, maar de wand ligt overal buiten de lijn: de uitsnede is al één schijf, niets veranderd
  const plain = overhangScan({ corridors: false }), ring = overhangRing(0.013, 3.2);
  const r2 = TR.trimByOutline(plain, ring, [0, 0, 1]);
  assert.ok(!r2.report.overhang, JSON.stringify(r2.report));
});
// ---------- v83: beide wallen samen (in occlusie gescand) ----------
// bovenwal (werkkaak) zoals in v82; onderwal in het gespiegelde frame (oorsprong H langs N, N omgekeerd) met een eigen,
// smallere boog; de bovenkant van de onderwal ligt op het occlusievlak van de bovenwal (+ gap: spleet ertussen)
function testRimPair({ gap = 0, shift = 0 } = {}) {
  const P = { front: 5, a: 10, bx: 0.015, by: 0.05 };
  const { frame, an, crest, arch, rim } = testRim('upper', P);
  const H = 20, F = { O: frame.O.map((v, i) => v + frame.N[i] * H), X: frame.X, Y: frame.Y, N: frame.N.map(v => -v) };
  const lowArch = t => { const [x, y] = arch(t); return [x * 0.94 + shift, y * 0.97 - 2.5]; };
  const low = C.biteRim(F, { width: 8, anteriorWidth: 5, embed: 3, arch: lowArch, height: t => { const [x, y] = lowArch(t); return H - (P.a + P.bx * x + P.by * y) - gap; } });
  return { P, frame, an, crest, arch, up: rim, lowArch, low };
}
const catSoups = (...S) => { const o = new Float32Array(S.reduce((a, s) => a + s.length, 0)); let k = 0; for (const s of S) { o.set(s, k); k += s.length; } return o; };
await test('v83 beide wallen samen: per kaak gesplitst, tegenwal in het gespiegelde frame (vlak, walmidden, schone uiteinden)', () => {
  const { P, frame, crest, up, low, lowArch } = testRimPair();
  const sp = B.splitJaws(catSoups(up, low), frame, crest);
  assert.ok(sp.work && sp.opp, JSON.stringify(sp.parts));
  assert.equal(sp.work.length, up.length, 'werkwal'); assert.equal(sp.opp.length, low.length, 'tegenwal');
  const rw = B.analyseRim(sp.work, frame, crest); assert.equal(rw.kind, 'rim', rw.reason);
  const pl = rw.plane, ro = B.analyseOppRim(sp.opp, frame, crest, { plane0: (x, y) => pl.a + pl.bx * x + pl.by * y });
  assert.equal(ro.kind, 'rim', ro.reason);
  assert.ok(Math.abs(ro.gap) < 0.1, 'spleet ' + ro.gap?.toFixed(2));
  assert.equal(ro.frame.jaw, 'lower');
  // het vlak van de tegenwal, terug in het werkframe, is het occlusievlak van de bovenwal
  for (const [x, y] of [[-20, 10], [0, 30], [20, 10]]) {
    const hF = ro.plane.a + ro.plane.bx * x + ro.plane.by * y, w = [0, 1, 2].map(k => ro.frame.O[k] + ro.frame.X[k] * x + ro.frame.Y[k] * y + ro.frame.N[k] * hF);
    const n = [0, 1, 2].reduce((s, k) => s + (w[k] - frame.O[k]) * frame.N[k], 0), want = P.a + P.bx * x + P.by * y;
    assert.ok(Math.abs(n - want) < 0.15, `vlak bij (${x}, ${y}): ${n.toFixed(2)} i.p.v. ${want.toFixed(2)}`);
  }
  // walmidden op de boog van de onderwal, ook bij de uiteinden: geen schuine stations over de kop van de wal (die gaven
  // een walmidden tot 4 mm ernaast), en de uiteinden even breed als de wal ervoor
  const d = [], wd = [];
  for (let i = ro.run[0]; i <= ro.run[1]; i++) { const x = ro.stations[i]; d.push(distToArch(lowArch, x.p[0] + x.n[0] * x.centerS, x.p[1] + x.n[1] * x.centerS)); wd.push(x.width); }
  const mean = d.reduce((s, v) => s + v, 0) / d.length;
  assert.ok(mean < 0.12 && Math.max(...d) < 0.4, `walmidden gem ${mean.toFixed(3)} max ${Math.max(...d).toFixed(3)} mm van de boog`);
  assert.ok(Math.min(wd[0], wd.at(-1)) > 6.8, `breedte uiteinden ${wd[0].toFixed(2)} / ${wd.at(-1).toFixed(2)} (wal 8 mm)`);
  assert.ok(ro.stats.spanR > 30 && ro.stats.spanL > 30, JSON.stringify(ro.stats));
});
await test('v83 tegenwal: niet gebruikt als die het occlusievlak niet raakt (spleet > 3 mm, of de tegenkaak zelf)', () => {
  const { frame, crest, up, low } = testRimPair({ gap: 1 });
  const rw = B.analyseRim(up, frame, crest), pl = rw.plane, plane0 = (x, y) => pl.a + pl.bx * x + pl.by * y;
  const r1 = B.analyseOppRim(low, frame, crest, { plane0 });
  assert.equal(r1.kind, 'rim', r1.reason); assert.ok(Math.abs(r1.gap - 1) < 0.15, 'spleet ' + r1.gap.toFixed(2));
  const r4 = B.analyseOppRim(testRimPair({ gap: 4 }).low, frame, crest, { plane0 });
  assert.equal(r4.kind, 'none'); assert.ok(/raakt/.test(r4.reason), r4.reason);
  // de onderkaak zelf (tandeloos) in occlusiestand: geen wal op het occlusievlak
  const { soup } = anatomicJaw({ jaw: 'lower' }), jaw = new Float32Array(soup.length);
  for (let i = 0; i < soup.length; i += 3) { jaw[i] = -soup[i]; jaw[i + 1] = soup[i + 1]; jaw[i + 2] = 20 - soup[i + 2]; }
  assert.notEqual(B.analyseOppRim(jaw, frame, crest, { plane0 }).kind, 'rim');
});
await test('v83 walanalyse los van de referentieboog: walmidden en uiteinden gelijk langs de kam of langs een andere boog', () => {
  const { frame, crest, rim } = testRim('upper', { front: 5, a: 10, bx: 0, by: 0.05 });
  const other = t => { const [x, y] = crest(t); return [x * 0.86, y * 0.9 + 3]; }; other.heightAt = crest.heightAt;
  const r1 = B.analyseRim(rim, frame, crest), r2 = B.analyseRim(rim, frame, other);
  assert.equal(r1.kind, 'rim'); assert.equal(r2.kind, 'rim', r2.reason);
  const line = r => { const o = []; for (let i = r.run[0]; i <= r.run[1]; i++) { const x = r.stations[i]; o.push([x.p[0] + x.n[0] * x.centerS, x.p[1] + x.n[1] * x.centerS]); } return o; };
  const L1 = line(r1), L2 = line(r2), toL1 = (x, y) => { let b = Infinity; for (let i = 1; i < L1.length; i++) { const A = L1[i - 1], Bq = L1[i], dx = Bq[0] - A[0], dy = Bq[1] - A[1], l2 = dx * dx + dy * dy || 1e-12, u = Math.max(0, Math.min(1, ((x - A[0]) * dx + (y - A[1]) * dy) / l2)); b = Math.min(b, Math.hypot(x - A[0] - u * dx, y - A[1] - u * dy)); } return b; };
  const dev = L2.slice(2, -2).map(([x, y]) => toL1(x, y)); // zijdelings; een station meer of minder aan het einde telt hieronder
  assert.ok(Math.max(...dev) < 0.1, `walmidden max ${Math.max(...dev).toFixed(3)} mm verschil`);
  for (const k of [0, -1]) { const a = L1.at(k), b = L2.at(k); assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 1.2, `uiteinde ${a.map(v => v.toFixed(1))} / ${b.map(v => v.toFixed(1))}`); }
  // de boog voor de elementen (rimPlan) is dan ook gelijk, tot achter de wal
  const P1 = B.rimPlan(r1, { jaw: 'upper' }).arch, P2 = B.rimPlan(r2, { jaw: 'upper' }).arch;
  let mIn = 0, mOut = 0; for (let t = -0.95; t <= 0.951; t += 0.05) { const [x, y] = P2(t), d = distToArch(P1, x, y); if (Math.abs(t) <= 0.6) mIn = Math.max(mIn, d); else mOut = Math.max(mOut, d); }
  assert.ok(mIn < 0.06 && mOut < 0.35, `tandboog max ${mIn.toFixed(3)} mm verschil (op de wal), ${mOut.toFixed(3)} mm (erachter)`);
});
await test('v83 symmetrie-as van de wal: los van de kam, volgt een opzij geschoven wal', () => {
  const P = { front: 5, a: 10, bx: 0, by: 0.05 }, { frame, crest, arch, rim } = testRim('upper', P, 0);
  const moved = C.biteRim(frame, { width: 8, anteriorWidth: 5, embed: 3, arch: t => { const [x, y] = arch(t); return [x + 1.5, y]; }, height: t => { const [x, y] = arch(t); return P.a + P.by * y; } });
  const a0 = B.rimSymmetryAxis(B.analyseRim(rim, frame, crest)), a1 = B.rimSymmetryAxis(B.analyseRim(moved, frame, crest));
  assert.ok(a0 && a1 && a0.rms < 0.2 && a1.rms < 0.2, JSON.stringify({ a0, a1 }));
  assert.ok(Math.abs(a1.point[0] - a0.point[0] - 1.5) < 0.12, `as verschoven ${(a1.point[0] - a0.point[0]).toFixed(2)} mm (wal 1,5 mm)`);
  assert.ok(Math.abs(a1.th - a0.th) < 0.5 * Math.PI / 180, 'as gedraaid');
});
await test('v83 tandmaat uit de wal: beschikbare lengte tot het einde van de wal, zonder 7-en bij een korte wal', () => {
  const P = { front: 5, a: 10, bx: 0, by: 0.05 }, { frame, crest, arch, rim } = testRim('upper', P, 0);
  const r = B.analyseRim(rim, frame, crest), f = B.rimDentitionFit(r, B.rimPlan(r, { jaw: 'upper' }), { jaw: 'upper' });
  assert.ok(f && f.avail.every(a => a > 30), JSON.stringify(f));
  assert.ok(Math.abs(f.avail[0] - f.avail[1]) < 1.5, 'symmetrisch ' + f.avail.map(a => a.toFixed(1)));
  assert.ok(f.scale >= 0.88 && f.scale <= 1.05 && f.omit7 === f.k7 < 0.92);
  const short = C.biteRim(frame, { width: 8, anteriorWidth: 5, embed: 3, arch: t => arch(t * 0.82), height: P.a + P.by * 20 });
  const rs = B.analyseRim(short, frame, crest), fs = B.rimDentitionFit(rs, B.rimPlan(rs, { jaw: 'upper' }), { jaw: 'upper' });
  assert.ok(fs && Math.min(...fs.avail) < Math.min(...f.avail) - 4, `korte wal ${fs?.avail.map(a => a.toFixed(1))} vs ${f.avail.map(a => a.toFixed(1))}`);
  assert.ok(fs.k7 < f.k7 && fs.k6 < f.k6);
});
await test('v83 langs de boog schuiven en rechtzetten: ook in het gespiegelde frame van de tegenkaak (N omgekeerd)', async () => {
  const THREE = await import('three'), { ArchRow, moveAlong, alignToRow, rowState } = await import(J + 'arrange.js');
  const curve = t => [t * 25, 30 - 25 * t * t];
  for (const N of [[0, 0, 1], [0, 0, -1]]) {
    const row = new ArchRow({ O: [0, 0, 0], X: [1, 0, 0], Y: [0, 1, 0], N }, curve);
    const tooth = () => { const g = new THREE.BoxGeometry(7, 8, 6); g.translate(0, 4, 0); return new THREE.Mesh(g, new THREE.MeshBasicMaterial()); };
    // element met de buccale as (lokaal z) naar buiten, de kroon (lokaal y) langs N
    const put = (m, s) => { const f = row.at(s), z = new THREE.Vector3(f.n[0], f.n[1], 0), y = new THREE.Vector3(...N), x = new THREE.Vector3().crossVectors(y, z); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); m.position.set(...row.to3D(f.p[0], f.p[1], 5)); m.updateMatrix(); m.updateMatrixWorld(); };
    const off = m => { m.updateMatrix(); const e = m.matrix.elements, f = row.at(rowState(row, m).s); let d = Math.atan2(f.n[1], f.n[0]) - Math.atan2(e[9], e[8]); d = Math.atan2(Math.sin(d), Math.cos(d)); return d * 180 / Math.PI; };
    const a = tooth(); put(a, -22); moveAlong(row, a, 18);
    assert.ok(Math.abs(off(a)) < 0.3, `N ${N[2]}: na verschuiven ${off(a).toFixed(2)}° scheef`);
    const ax = new THREE.Vector3(0, 0, 1), b = tooth(), c = tooth(); put(b, 10); put(c, -10);
    b.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(ax, 8 * Math.PI / 180)); c.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(ax, 25 * Math.PI / 180));
    assert.equal(alignToRow(row, [b, c], { chord: false }), 1, 'alleen het element met een kleine afwijking');
    assert.ok(Math.abs(off(b)) < 0.05 && Math.abs(Math.abs(off(c)) - 25) < 0.5, `rechtgezet ${off(b).toFixed(2)}°, groot ${off(c).toFixed(1)}°`);
    // langs de koorde tussen mesiaal en distaal (standaard): op een parabool een fractie anders dan de raaklijn in het midden
    b.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(ax, -6 * Math.PI / 180)); alignToRow(row, [b]);
    assert.ok(Math.abs(off(b)) < 1, `koorde ${off(b).toFixed(2)}°`);
  }
});
await test('v83 tandboog op de wal: zijdelings precies op het walmidden (geen krimp in de bochten), front dLab binnen de labiale rand', () => {
  for (const [jaw, front] of [['upper', 6], ['lower', 2.5]]) {
    const { frame, crest, rim } = testRim(jaw, { front, a: 10, bx: 0, by: 0.05 });
    const r = B.analyseRim(rim, frame, crest), plan = B.rimPlan(r, { jaw, scale: 0.95 }), A = plan.arch, dLab = (jaw === 'upper' ? 3.2 : 2.6) * 0.95;
    const side = [], lab = [];
    for (let i = r.run[0] + 3; i <= r.run[1] - 3; i++) {
      const e = r.stations[i], s = Math.abs(i * r.ds - r.sMid);
      if (s > plan.sPre + 3) side.push(distToArch(A, e.p[0] + e.n[0] * e.centerS, e.p[1] + e.n[1] * e.centerS));
      else if (s < plan.sCan - 4) lab.push(distToArch(A, e.p[0] + e.n[0] * e.labS, e.p[1] + e.n[1] * e.labS) - dLab);
    }
    assert.ok(Math.max(...side) < 0.06, `${jaw}: zijdelings max ${Math.max(...side).toFixed(3)} mm van het walmidden`);
    assert.ok(Math.max(...lab.map(Math.abs)) < 0.12, `${jaw}: front ${Math.min(...lab).toFixed(2)}..${Math.max(...lab).toFixed(2)} mm van dLab binnen de labiale rand`);
  }
});
// ---------- v84: front zonder contact in centrische occlusie ----------
await test('v84/v87 frontrelatie: overbeet en overjet volgens het concept; raakt het, dan de halve overbeet, dan overjet, en de overbeet terug als die niet hielp; speling ≥ 0,3 mm', async () => {
  const THREE = await import('three'), { computeBoundsTree, acceleratedRaycast } = await import('../vendor/three-mesh-bvh.module.js');
  THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree; THREE.Mesh.prototype.raycast = acceleratedRaycast;
  const { ArchRow, frontRelation } = await import(J + 'arrange.js');
  // onderkaak stelt zich in (N = +z, naar de bovenkaak); een bijna rechte front langs y = 20
  const row = new ArchRow({ O: [0, 0, 0], X: [1, 0, 0], Y: [0, 1, 0], N: [0, 0, 1] }, t => [t * 40, 20 - 0.5 * t * t]);
  // element als blok: lokaal y = kroonas (hals op 0), z = labiaal, x = mesiodistaal
  const tooth = (fdi, w, h, t, X, Y, Z, pos) => {
    const g = new THREE.BoxGeometry(w, h, t, 20, 20, 8); g.translate(0, h / 2, 0); // fijn verdeeld: de speling wordt per hoekpunt gemeten
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial()); m.userData = { fdi, dims: { height: h, md: w, bl: t } };
    m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...X), new THREE.Vector3(...Y), new THREE.Vector3(...Z)));
    m.position.set(...pos); m.updateMatrix(); m.updateMatrixWorld(); return m;
  };
  const scene = (lowerY = 19.5) => {
    // boven: snijrand op z = 9, labiaal y = 23, palatinaal y = 21; onder: snijrand z = 8, labiaal y = lowerY + 1
    const up = [11, 21].map((f, i) => tooth(f, 7, 9, 2, [1, 0, 0], [0, 0, -1], [0, 1, 0], [i ? 3.6 : -3.6, 22, 18]));
    const lo = [41, 31].map((f, i) => tooth(f, 5, 8, 2, [-1, 0, 0], [0, 0, 1], [0, 1, 0], [i ? 2.6 : -2.6, lowerY, 0]));
    return { up, lo };
  };
  const dir = new THREE.Vector3(0, 0, 1), close = (a, b, e, msg) => assert.ok(Math.abs(a - b) <= e, `${msg}: ${a.toFixed(3)} i.p.v. ${b}`);
  // zonder wal: overjet 2 → labiaal op y = 21 (tegen het palatinale vlak van boven); 1 mm overbeet raakt, de halve
  // ook (het palatinale vlak staat hier loodrecht: minder overbeet helpt niet) → 0,3 mm naar linguaal, en dan komt de
  // overbeet terug (v87; eerst bleef die op 0)
  { const { up, lo } = scene(), r = frontRelation(lo, up, dir, row, { ob: 1, oj: 2, clr: 0.3 });
    for (const x of r) { close(x.overlap, 1, 0.02, `${x.fdi} overbeet`); close(x.overjet, 2.3, 0.03, `${x.fdi} overjet`); close(x.clearance, 0.3, 0.03, `${x.fdi} speling`); assert.ok(x.vert < 0.02 && Math.abs(x.hor - 0.3) < 0.03, `${x.fdi} v ${x.vert} h ${x.hor}`); } }
  // bovensnijtanden 20° geprotrudeerd (schuin palatinaal vlak): minder overbeet geeft wel speling, maar de overbeet
  // gaat maar tot de helft weg; de rest komt uit de overjet. Speling van de snijrand van onder tot het palatinale vlak
  // = (overjet − 2·cos 20°)·cos 20° − overbeet·sin 20° → bij 0,5 mm overbeet overjet 2,38 (eerst: overbeet 0, overjet 2,2)
  { const a = 20 * Math.PI / 180, sa = Math.sin(a), ca = Math.cos(a);
    // palatinale snijhoek op y = 21, z = 9 (hals op 0 langs de kroonas Y, labiaal Z, dikte 2)
    const up = [11, 21].map((f, i) => tooth(f, 7, 9, 2, [1, 0, 0], [0, sa, -ca], [0, ca, sa], [i ? 3.6 : -3.6, 21 - 9 * sa + ca, 9 + 9 * ca + sa]));
    const { lo } = scene(), r = frontRelation(lo, up, dir, row, { ob: 1, oj: 2, clr: 0.3 });
    for (const x of r) { close(x.overlap, 0.5, 0.03, `${x.fdi} overbeet (schuin)`); close(x.overjet, 2.38, 0.04, `${x.fdi} overjet (schuin)`); close(x.clearance, 0.3, 0.03, `${x.fdi} speling (schuin)`); } }
  // met wal: horizontaal blijft (labiaal y = 20,5, 0,5 mm voor het palatinale vlak): 1 mm overbeet past, speling 0,5
  { const { up, lo } = scene(), r = frontRelation(lo, up, dir, row, { ob: 1, oj: 2, clr: 0.3, keepHorizontal: true });
    for (const x of r) { close(x.overlap, 1, 0.02, `${x.fdi} overbeet (wal)`); close(x.overjet, 2.5, 0.02, `${x.fdi} overjet (wal)`); close(x.clearance, 0.5, 0.03, `${x.fdi} speling (wal)`); } }
  // met wal, onderfront te ver naar voren (labiaal y = 21,6: zou in de bovenfront staan): eerst overbeet 0 (helpt hier
  // niet), dan naar linguaal tot 0,3 mm speling, en dan de overbeet terug
  { const { up, lo } = scene(20.6), r = frontRelation(lo, up, dir, row, { ob: 1, oj: 2, clr: 0.3, keepHorizontal: true });
    for (const x of r) { close(x.overlap, 1, 0.02, `${x.fdi} overbeet (te ver)`); close(x.clearance, 0.3, 0.03, `${x.fdi} speling (te ver)`); assert.ok(x.overjet > 2.25 && x.overjet < 2.35, `${x.fdi} overjet ${x.overjet.toFixed(2)}`); } }
  // alleen meten verandert niets
  { const { up, lo } = scene(), p = lo.map(m => m.position.clone()), r = frontRelation(lo, up, dir, row, { measureOnly: true });
    assert.ok(lo.every((m, i) => m.position.distanceTo(p[i]) < 1e-9)); close(r[0].overlap, -1, 0.02, 'gemeten overbeet'); close(r[0].overjet, 2.5, 0.02, 'gemeten overjet'); }
});
await test('v84 compensatiecurve volgens het boekje: premolaren en de mesiale knobbels van de 6 op het vlak, 7 1 mm van het vlak, molaren gekanteld', async () => {
  const THREE = await import('three');
  for (const jawName of ['upper', 'lower']) {
    const { frame, an } = crestSetup(jawName);
    const ids = (jawName === 'upper' ? T.FDI_UPPER : T.FDI_LOWER).filter(i => i % 10 <= 7);
    const placed = placeTeeth(ids, frame, { arch: A.setupArch(an, { concept: 'gysi' }), occlusalHeight: 10, concept: 'gysi' });
    const N = new THREE.Vector3(...frame.N), O = new THREE.Vector3(...frame.O), v = new THREE.Vector3(), out = {};
    for (const t of placed) {
      const type = t.fdi % 10; if (type < 4) continue;
      let top = -Infinity, mes = -Infinity, dis = -Infinity;
      for (let i = 0; i < t.soup.length; i += 3) {
        v.set(t.soup[i], t.soup[i + 1], t.soup[i + 2]).applyQuaternion(t.quaternion); const along = v.dot(t.mesial);
        const h = v.add(t.position).sub(O).dot(N) - 10; top = Math.max(top, h); if (along > 0) mes = Math.max(mes, h); else dis = Math.max(dis, h);
      }
      out[t.fdi] = { top, mes, dis };
      const tag = `${jawName} ${t.fdi}: top ${top.toFixed(2)} mesiaal ${mes.toFixed(2)} distaal ${dis.toFixed(2)}`;
      // hoogte langs N van de kaak (+ = richting de andere kaak); bovenkaak: de curve gaat van het vlak af (−), onderkaak (+)
      if (type <= 5) assert.ok(Math.abs(top) < 0.03, tag);
      // bovenkaak: de distale knobbels van de 6 ~0,5 mm van het vlak (eigen vorm + kanteling); onderkaak: de mesiale
      // knobbels van de anatomische 6 zijn hoger, de kanteling brengt de distale ongeveer op het vlak
      if (type === 6) { assert.ok(Math.abs(mes) < 0.03, tag); assert.ok(jawName === 'upper' ? dis < -0.2 && dis > -1.2 : dis > -0.3 && dis < 1.2, tag); }
      if (type === 7) assert.ok(Math.abs(mes - (jawName === 'upper' ? -1 : 1)) < 0.03, tag);
    }
    assert.ok(Object.keys(out).length >= 8, 'premolaren en molaren geplaatst');
  }
});
await test('v84 anatomische kronen in de goede richting: mesiale kant mesiaal (hoogste punt van 1, 3 en 6 mesiaal, palatinale knobbel van de 6 boven)', async () => {
  const THREE = await import('three');
  for (const jawName of ['upper', 'lower']) {
    const { frame } = crestSetup(jawName, 0);
    const placed = placeTeeth((jawName === 'upper' ? T.FDI_UPPER : T.FDI_LOWER).filter(i => i % 10 <= 6), frame, { occlusalHeight: 10, concept: 'gysi' });
    const N = new THREE.Vector3(...frame.N), v = new THREE.Vector3();
    for (const t of placed) {
      const type = t.fdi % 10; if (![1, 3, 6].includes(type)) continue;
      let top = -Infinity, at = 0, bu = 0, lo = Infinity, hi = -Infinity, blo = Infinity, bhi = -Infinity;
      for (let i = 0; i < t.soup.length; i += 3) { v.set(t.soup[i], t.soup[i + 1], t.soup[i + 2]).applyQuaternion(t.quaternion); const a = v.dot(t.mesial), b = v.dot(t.buccal), h = v.dot(N); lo = Math.min(lo, a); hi = Math.max(hi, a); blo = Math.min(blo, b); bhi = Math.max(bhi, b); if (h > top) { top = h; at = a; bu = b; } }
      const m = at - (lo + hi) / 2, b = bu - (blo + bhi) / 2;
      assert.ok(m > 0, `${t.fdi}: hoogste punt ${m.toFixed(2)} mm ${m > 0 ? 'mesiaal' : 'distaal'} van het kroonmidden`);
      if (type === 6 && jawName === 'upper') assert.ok(b < 0, `${t.fdi}: hoogste knobbel palatinaal (${b.toFixed(2)})`);
    }
  }
});
// ---------- v85: losse elementen in sockets basaal aangepast aan de kam ----------
await blok(async () => {
  // kam als open oppervlak (hoogteveld z = h(x, y)), element als gesloten cilinder (hals op z = c, as langs a)
  const ridgeSheet = (h, { x0 = -12, x1 = 12, y0 = -12, y1 = 12, step = 0.4 } = {}) => {
    const out = [], P = (x, y) => [x, y, h(x, y)];
    for (let x = x0; x < x1 - 1e-9; x += step) for (let y = y0; y < y1 - 1e-9; y += step) { const a = P(x, y), b = P(x + step, y), c = P(x + step, y + step), d = P(x, y + step); out.push(...a, ...b, ...c, ...a, ...c, ...d); }
    return Float32Array.from(out);
  };
  const cylinder = (cx, cy, z0, z1, r, n = 48, rings = 24) => {
    const out = [], ring = (z) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos(2 * Math.PI * i / n), cy + r * Math.sin(2 * Math.PI * i / n), z]);
    const zs = Array.from({ length: rings + 1 }, (_, k) => z0 + (z1 - z0) * k / rings), R = zs.map(ring);
    for (let k = 0; k < rings; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = R[k][i], b = R[k][j], c = R[k + 1][j], d = R[k + 1][i]; out.push(...a, ...b, ...c, ...a, ...c, ...d); }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; out.push(cx, cy, z1, ...R[rings][i], ...R[rings][j]); out.push(cx, cy, z0, ...R[0][j], ...R[0][i]); }
    return Float32Array.from(out);
  };
  const ridge = (x, y) => 2 - x * x / 10; // kam langs y, top op z = 2
  await test('v85 sockets: element basaal aangepast aan de kam — overal ≥ bodem boven de scan, gesloten, één deel; kroon korter gemeld', async () => {
    const { trimToFloor } = await import(J + 'sockets.js'), { loadManifold } = await import(J + 'csg.js'), { TriBVH } = await import(J + 'bvh.js');
    await loadManifold();
    const surface = ridgeSheet(ridge), bvh = new TriBVH(surface);
    for (const F of [{ O: [0, 0, 0], X: [1, 0, 0], Y: [0, 1, 0], N: [0, 0, 1] }, { O: [0, 0, 0], X: [-1, 0, 0], Y: [0, 1, 0], N: [0, 0, 1] }]) { // rechts- en linkshandig frame
      // wortelstift tot 3 mm in de kam (z −1), hals op z = 2,5 (0,5 mm boven de kam: met 1 mm bodem wordt ook de kroon korter)
      const teeth = [{ fdi: 46, soup: cylinder(0, 0, -1, 9, 3), cervix: { c: [0, 0, 2.5], a: [0, 0, 1] } }, { fdi: 44, soup: cylinder(0, 8, 4, 12, 3), cervix: { c: [0, 8, 5], a: [0, 0, 1] } }];
      const r = await trimToFloor(teeth, surface, F, { gap: 0, floor: 1 });
      assert.equal(r.cut, 1, 'alleen het element dat te diep staat');
      assert.equal(r.teeth[1].soup, teeth[1].soup, 'het element hoog boven de kam blijft zoals het was');
      const q0 = quality(weld(teeth[0].soup, 1e-6)), q = quality(weld(r.teeth[0].soup, 1e-6));
      assert.ok(q.open === 0 && q.nonManifold === 0 && q.components === 1, `ingekort element gesloten en één deel (${JSON.stringify(q)})`);
      assert.ok(q.volume < q0.volume - 20 && q.volume > q0.volume * 0.5, `volume ${q0.volume.toFixed(0)} → ${q.volume.toFixed(0)}`);
      let dmin = Infinity; const t = r.teeth[0].soup; for (let i = 0; i < t.length; i += 3) dmin = Math.min(dmin, bvh.closest(t[i], t[i + 1], t[i + 2], 5));
      assert.ok(dmin >= 0.98 && dmin < 1.2, `kleinste afstand tot de scan ${dmin.toFixed(3)} mm (bodem 1 mm)`);
      assert.ok(Math.abs(r.thinnest.d - dmin) < 0.02 && r.thinnest.fdi === 46, `gemelde bodem ${r.thinnest.d.toFixed(3)}`);
      // onderkant volgt de kam: midden (boven de top, z 2) ligt hoger dan aan de zijkant (x = ±2,8: kam 1,2)
      const tb = new TriBVH(t), under = (x, y) => -10 + tb.ray(x, y, -10, 0, 0, 1);
      const zMid = under(0, 0), zSide = Math.min(under(2.8, 0), under(-2.8, 0));
      assert.ok(zMid > 2.9 && zMid < 3.2 && zSide < zMid - 0.4, `onderkant volgt de kam: midden ${zMid.toFixed(2)}, zijkant ${zSide.toFixed(2)}`);
      assert.ok(r.crown.length === 1 && r.crown[0].fdi === 46 && r.crown[0].d > 0.4 && r.crown[0].d < 0.8, `kroon korter gemeld: ${JSON.stringify(r.crown)}`);
      assert.ok(r.deepest > 3.8 && r.deepest < 4.4, `tot ${r.deepest.toFixed(2)} mm ingekort (wortel tot z −1, bodem tot z 3,05)`);
    }
  });
  await test('v85 sockets: geen scan onder het element (buiten de omtrek) → niet ingekort; meten zonder inkorten (monoblock)', async () => {
    const { trimToFloor, crownClearance } = await import(J + 'sockets.js'), { loadManifold } = await import(J + 'csg.js');
    await loadManifold();
    const surface = ridgeSheet(ridge, { x0: -12, x1: 12, y0: -12, y1: 0 }); // alleen y < 0
    const F = { O: [0, 0, 0], X: [1, 0, 0], Y: [0, 1, 0], N: [0, 0, 1] };
    const far = { fdi: 11, soup: cylinder(0, 6, -1, 9, 3), cervix: { c: [0, 6, 2.5], a: [0, 0, 1] } };
    const r = await trimToFloor([far], surface, F, { floor: 1 });
    assert.equal(r.cut, 0); assert.equal(r.teeth[0].soup, far.soup);
    const near = { fdi: 46, soup: cylinder(0, -6, -1, 9, 3), cervix: { c: [0, -6, 2.5], a: [0, 0, 1] } };
    const c = await crownClearance([near, far], surface, F, { floor: 1 });
    assert.ok(c.length === 1 && c[0].fdi === 46 && c[0].d > 0.4 && c[0].d < 0.8, `alleen 46 te laag: ${JSON.stringify(c)}`);
  });
});
// ---------- v86: ruimte boven de kam bij het opstellen ----------
await test('v86 ruimte boven de kam: 7 op het tuber weg, anders het vlak recht omhoog (kleinste som, ≤ 2,5 mm)', async () => {
  const { roomPlan } = await import(J + 'sockets.js');
  const tOf = new Map([[11, 0.05], [13, 0.3], [14, 0.45], [15, 0.6], [16, 0.78], [17, 0.95], [21, 0.05], [23, 0.3], [26, 0.78], [27, 0.95]]);
  // alleen de 27 op het tuber: weglaten, niets optillen
  let r = roomPlan(new Map([[27, 3.4], [26, 0.02]]), tOf);
  assert.deepEqual(r.omit, [27]); assert.equal(r.raise, null);
  // gekozen elementen: niet weglaten, dan het vlak achter omhoog
  r = roomPlan(new Map([[27, 3.4]]), tOf, { explicit: true });
  assert.deepEqual(r.omit, []); assert.ok(r.raise && r.raise.da > 2.4, JSON.stringify(r));
  // 7 en 6 allebei te laag (het hele vlak achter te laag): niet weglaten, achter omhoog
  r = roomPlan(new Map([[17, 1.2], [16, 1.0]]), tOf);
  assert.deepEqual(r.omit, []);
  for (const [f, d] of [[17, 1.2], [16, 1.0]]) { const t = tOf.get(f), got = r.raise.dv * (1 - t) + r.raise.da * t; assert.ok(got >= d + 0.05 - 1e-6, `${f}: ${got.toFixed(2)} ≥ ${d + 0.05}`); }
  assert.ok(r.raise.dv < 0.2, `voor nauwelijks: ${JSON.stringify(r.raise)}`);
  // hoektanden 2 mm en molaren 1 mm te laag (demo-onderkaak): beide eisen gehaald, som minimaal (± 2,5 / 1,1)
  r = roomPlan(new Map([[13, 2.0], [23, 2.0], [16, 1.0], [26, 1.0], [14, 0.6]]), tOf);
  for (const [f, d] of [[13, 2.0], [16, 1.0], [14, 0.6]]) { const t = tOf.get(f), got = r.raise.dv * (1 - t) + r.raise.da * t; assert.ok(got >= d + 0.05 - 1e-6, `${f}: ${got.toFixed(2)}`); }
  assert.ok(r.raise.dv <= 2.5 + 1e-9 && r.raise.da <= 2.5 + 1e-9 && r.raise.dv + r.raise.da < 4, JSON.stringify(r.raise));
  // past niet binnen 2,5 mm: zo hoog als mag, gemeld
  r = roomPlan(new Map([[11, 4]]), tOf);
  assert.ok(r.capped && r.raise.dv === 2.5, JSON.stringify(r));
  // kleine tekorten (≤ 0,1 mm) tellen niet
  assert.deepEqual(roomPlan(new Map([[16, 0.08]]), tOf), { omit: [], raise: null, capped: false });
});
await test('v87 gravure: letters als gesloten stempel (buitenlussen en gaten), projectcode ingekort', async () => {
  const L = await import(J + 'label.js');
  const lay = L.layoutText(['AB-8'], 3), loops = L.strokeLoops(lay.polys, L.strokeWidth(3) / 2);
  const outer = loops.filter(l => L.loopArea(l) > 0).length, holes = loops.filter(l => L.loopArea(l) < 0).length;
  assert.equal(outer, 4, 'A, B, -, 8'); assert.equal(holes, 5, 'A 1, B 2, 8 2');
  assert.ok(Math.abs(lay.height - 3) < 1e-9 && lay.width > 10 && lay.width < 11, `${lay.width}`);
  // alle tekens: elke stempel gesloten en manifold, één deel per samenhangende letter
  const all = L.layoutText(['ABCDEFGHIJKLM', 'NOPQRSTUVWXYZ', '0123456789-./:+'], 2.5), sh = L.groupLoops(L.strokeLoops(all.polys, L.strokeWidth(2.5) / 2));
  const st = L.stampSoup(sh, (u, v) => ({ s: [u, v, 0.05 * u], w: [0, 0, 1] })), q = quality(weld(st, 1e-6));
  assert.equal(q.open, 0); assert.equal(q.nonManifold, 0); assert.equal(q.components, sh.length);
  assert.equal(L.labelFor('1234 jansen beetplaat bk'), '1234 JANSEN');
  assert.equal(L.labelFor('LAB-2026-001'), 'LAB-2026-001');
  assert.equal(L.labelFor('Müller_ok'), 'MULLER-OK');
  assert.deepEqual(L.splitTwo('LAB-2026-001'), ['LAB-2026-', '001']);
  assert.equal(L.labelFor(''), '');
});
await test('v93 rechts en links: elk elementnummer staat aan de goede kant van de mond, in beide kaken', async () => {
  // Los van het programma: een patiënt kijkt naar het noorden (+y), omhoog is +z; zijn rechterhand wijst naar het oosten (+x).
  const { archFrame, defaultFrame, placeTeeth } = await import(J + 'setup.js'), { otherSide } = await import(J + 'teeth.js'), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  for (const jaw of ['lower', 'upper']) {
    const occl = jaw === 'lower' ? [0, 0, 1] : [0, 0, -1], east = [25, 0, 0], west = [-25, 0, 0], front = [0, 35, 0], f = archFrame({ R: east, M: front, L: west }, jaw, occl); // in de mond
    assert.ok(dot(f.X, [-1, 0, 0]) > 0.999, `${jaw}: X wijst naar links (het westen)`); assert.equal(f.swapped, false);
    for (const t of placeTeeth(jaw === 'upper' ? [16, 13, 11, 21, 23, 26] : [46, 43, 41, 31, 33, 36], f, { occlusalHeight: 8 })) {
      const q = Math.floor(t.fdi / 10), right = q === 1 || q === 4; assert.equal(t.position.x > 0, right, `${t.fdi} staat ${right ? 'rechts' : 'links'}`);
    }
  }
  // een model op tafel, occlusaal omhoog, front van je af: bij een bovenkaak ligt patiënt-rechts links van je, bij een onderkaak rechts
  assert.ok(defaultFrame('upper').X[0] === 1 && defaultFrame('lower').X[0] === -1); assert.deepEqual([13, 23, 46, 36].map(otherSide), [23, 13, 36, 46]);
});
await test('v87 gravure: plek in het verhemelte (bovenkaak, rechts, 9 mm van de middellijn), diepte volgt het oppervlak; te dun → niet', async () => {
  const L = await import(J + 'label.js'), { unionSubtract, loadManifold } = await import(J + 'csg.js');
  await loadManifold();
  const frame = { O: [0, 0, 0], X: [1, 0, 0], Y: [0, 1, 0], N: [0, 0, 1], jaw: 'upper' };
  // 'verhemelte': plaat x −25…25, y −15…35, polijstzijde z = 0 (naar N), dikte 'th'
  const slab = th => { const b = [[-25, 25], [-15, 35], [-th, 0]], v = (i, j, k) => [b[0][i], b[1][j], b[2][k]], f = [];
    const quad = (a, c, d, e) => f.push(...a, ...c, ...d, ...a, ...d, ...e);
    quad(v(0,0,1), v(1,0,1), v(1,1,1), v(0,1,1)); quad(v(0,0,0), v(0,1,0), v(1,1,0), v(1,0,0)); quad(v(0,0,0), v(1,0,0), v(1,0,1), v(0,0,1));
    quad(v(0,1,0), v(0,1,1), v(1,1,1), v(1,1,0)); quad(v(0,0,0), v(0,0,1), v(0,1,1), v(0,1,0)); quad(v(1,0,0), v(1,1,0), v(1,1,1), v(1,0,1)); return Float32Array.from(f); };
  // zijdelingse elementen op 22 mm van de middellijn (patiënt-links = +X = +x)
  const teeth = []; for (const [k, y] of [[4, 25], [5, 18], [6, 10], [7, 2]]) { teeth.push({ fdi: 10 + k, p: [-22, y, 3] }, { fdi: 20 + k, p: [22, y, 3] }); }
  const plate = slab(2.2), site = await L.findLabelSite(plate, { frame, teeth, text: 'LAB-2026-001' });
  assert.ok(site.ok, site.reason); assert.equal(site.h, 3); assert.equal(site.lines.length, 1); assert.equal(site.side, -1);
  assert.ok(Math.abs(site.C[0] + 9) < 1e-6 && Math.abs(site.C[1] - 14) < 1e-6 && Math.abs(site.C[2]) < 1e-6, site.C.join());
  assert.ok(Math.abs(site.U[1] - 1) < 1e-9 && Math.abs(site.W[2] - 1) < 1e-9, 'tekst langs de boog, normaal naar de tong');
  const stamp = L.labelStamp(site, { depth: 0.35 }), out = await unionSubtract([plate], [stamp]);
  const q0 = quality(weld(plate, 1e-6)), q1 = quality(weld(out, 1e-6));
  assert.equal(q1.open, 0); assert.equal(q1.nonManifold, 0); assert.equal(q1.components, 1);
  const lay = L.layoutText(site.lines, site.h), area = L.strokeLoops(lay.polys, L.strokeWidth(site.h) / 2).reduce((a, l) => a + L.loopArea(l), 0);
  const lost = Math.abs(q0.volume) - Math.abs(q1.volume);
  assert.ok(Math.abs(lost - area * 0.35) < 0.03 * area * 0.35, `weg ${lost.toFixed(2)} mm³, letters ${area.toFixed(2)} mm² × 0,35`);
  // te dun (1,6 mm: na 0,35 mm graveren minder dan 1,5 mm over) → geen plek
  const thin = await L.findLabelSite(slab(1.6), { frame, teeth, text: 'LAB-2026-001' });
  assert.equal(thin.ok, false); assert.equal(thin.reason, 'basis te dun');
});
await test('v87 gravure: lepel in de onderkaak (zonder elementen) — linguale flens rechts, tekst rechtop, niet gespiegeld', async () => {
  const L = await import(J + 'label.js'), { unionSubtract, loadManifold } = await import(J + 'csg.js');
  await loadManifold();
  const frame = { O: [0, 0, 0], X: [-1, 0, 0], Y: [0, 1, 0], N: [0, 0, 1], jaw: 'lower', width: 40, depth: 30 };
  // linguale flens rechts: wand x 12…15, y −15…25, z −10…4 (de tongkant x = 12 kijkt naar de middellijn)
  const b = [[12, 15], [-15, 25], [-10, 4]], v = (i, j, k) => [b[0][i], b[1][j], b[2][k]], f = [];
  const quad = (a, c, d, e) => f.push(...a, ...c, ...d, ...a, ...d, ...e);
  quad(v(0,0,1), v(1,0,1), v(1,1,1), v(0,1,1)); quad(v(0,0,0), v(0,1,0), v(1,1,0), v(1,0,0)); quad(v(0,0,0), v(1,0,0), v(1,0,1), v(0,0,1));
  quad(v(0,1,0), v(0,1,1), v(1,1,1), v(1,1,0)); quad(v(0,0,0), v(0,0,1), v(0,1,1), v(0,1,0)); quad(v(1,0,0), v(1,1,0), v(1,1,1), v(1,0,1));
  const wall = Float32Array.from(f), site = await L.findLabelSite(wall, { frame, text: '1234 JANSEN' });
  assert.ok(site.ok, site.reason); assert.equal(site.side, -1); assert.equal(site.h, 3); assert.equal(site.fdi, null);
  const near = (a, e, m) => assert.ok(a.every((x, i) => Math.abs(x - e[i]) < 1e-6), `${m}: ${a.map(x => x.toFixed(3))}`);
  near(site.W, [-1, 0, 0], 'naar de tong'); near(site.V, [0, 0, 1], 'letters rechtop'); near(site.U, [0, -1, 0], 'van voor naar achter gelezen');
  near(site.C, [12, 6, -1.5], 'midden'); // ⅕ van de diepte, 1,5 mm onder de kamtop
  const q = quality(weld(await unionSubtract([wall], [L.labelStamp(site)]), 1e-6));
  assert.equal(q.open, 0); assert.equal(q.nonManifold, 0); assert.equal(q.components, 1);
});
await test('v88 kanaal voor een steg in een weefselzijde: plat voor de analyse (zelfde facetten), een smalle kam niet', async () => {
  const { flattenChannels } = await import(J + 'channel.js');
  // hoogteveld als gaas (0,25 mm): z = f(x, y)
  const sheet = f => { const out = [], g = 0.25; for (let y = -10; y < 35; y += g) for (let x = -30; x < 30; x += g) {
    const a = [x, y, f(x, y)], b = [x + g, y, f(x + g, y)], c = [x + g, y + g, f(x + g, y + g)], d = [x, y + g, f(x, y + g)];
    out.push(...a, ...b, ...c, ...a, ...c, ...d); } return Float32Array.from(out); };
  // boog (straal 20 rond (0, 10)) voor y > 10: kanaal 5 mm breed, 6 mm hoog met loodrechte wanden
  const r = (x, y) => Math.hypot(x, y - 10), inBand = (x, y) => y > 10 && Math.abs(r(x, y) - 20) < 2.5;
  const chan = sheet((x, y) => inBand(x, y) ? 6 : 0), res = flattenChannels(chan, { axis: [0, 0, 1] });
  const bandArea = Math.PI * 20 * 5; // halve ring: π·r·breedte
  assert.ok(res.area > 0.8 * bandArea && res.area < 1.4 * bandArea, `oppervlak ${res.area.toFixed(0)} (band ${bandArea.toFixed(0)})`);
  assert.ok(res.rise > 5.5, `hoogte ${res.rise}`); assert.equal(res.soup.length, chan.length);
  let hiBand = 0, moved = 0;
  for (let i = 0; i < chan.length; i += 3) { if (inBand(chan[i], chan[i + 1])) hiBand = Math.max(hiBand, res.soup[i + 2]); if (res.soup[i + 2] !== chan[i + 2]) moved++;
    else if (Math.abs(res.soup[i] - chan[i]) > 0) moved++; }
  assert.ok(hiBand < 2.2, `kanaal na afvlakken ${hiBand.toFixed(2)} mm (rug langs het midden ≤ 0,6 × 2,5 mm)`);
  assert.equal(res.near([0, 30, 0]), true, 'boven het kanaal'); assert.equal(res.near([0, 0, 0]), false, 'ver ervandaan');
  // een smalle, hoge maar glooiende kam (Gauss, σ 1,5 mm, 3 mm hoog) is geen kanaal
  const ridge = sheet((x, y) => y > 10 ? 3 * Math.exp(-((r(x, y) - 20) ** 2) / (2 * 1.5 ** 2)) : 0), r2 = flattenChannels(ridge, { axis: [0, 0, 1] });
  assert.equal(r2.area, 0); assert.equal(r2.soup, ridge);
});
// v89: dunne vinnen (flapjes van het product, beide kanten meegenomen) uit een weefselzijde
const V89 = async () => {
  const { removeFins, findFins } = await import(J + 'fins.js');
  const { insertBlade, gridSheet } = await import('./blade.mjs');
  const { toSoup } = await import(J + 'mesh.js'), { TriBVH } = await import(J + 'bvh.js'), { selfIntersections } = await import(J + 'meshcheck.js');
  const base = toSoup(gridSheet({ size: 12, step: 0.5, h: (x, y) => 0.02 * (x - 6) ** 2 }));
  const deviation = (soup, ref) => { // grootste afstand tot ref: hoekpunten, ribmiddens en zwaartepunten
    const T = new TriBVH(ref); let mx = 0;
    for (let i = 0; i < soup.length; i += 9) for (const [a, b, c] of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1 / 3, 1 / 3, 1 / 3], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5]]) {
      const d = T.closest(a * soup[i] + b * soup[i + 3] + c * soup[i + 6], a * soup[i + 1] + b * soup[i + 4] + c * soup[i + 7], a * soup[i + 2] + b * soup[i + 5] + c * soup[i + 8], 5);
      if (d > mx) mx = d; }
    return mx; };
  const withFin = (o, src = base) => toSoup(insertBlade(weld(src, 1e-5), o));
  return { removeFins, findFins, base, deviation, withFin, selfIntersections, anatomicJaw, gridSheet, toSoup };
};
await test('v89 vinnen: rechte vin (0,2–0,4 mm) en omgeslagen of aangedrukt flapje weg, gat dichtgeritst, terug op het oppervlak', async () => {
  const { removeFins, findFins, base, deviation, withFin, selfIntersections } = await V89();
  for (const [o, name] of [
    [{ axis: 'x', at: 6, from: 2, to: 10, depth: 1.5, t: 0.3 }, 'rechte vin 0,3 mm'],
    [{ axis: 'x', at: 6, from: 2, to: 10, depth: 1.5, t: 0.2 }, 'rechte vin 0,2 mm'],
    [{ axis: 'y', at: 6, from: 2, to: 10, depth: 1.0, t: 0.4 }, 'rechte vin 0,4 mm'],
    [{ axis: 'x', at: 5, from: 2, to: 10, shape: 'flap', width: 1.5, t: 0.3, c: 0.1 }, 'omgeslagen flapje'],
    [{ axis: 'x', at: 5, from: 2, to: 10, shape: 'flap', width: 1.5, t: 0.3, c: -0.05 }, 'aangedrukt flapje'],
  ]) {
    const s = withFin(o), r = removeFins(s), m = weld(r.soup, 1e-6), q = quality(m);
    assert.deepEqual([r.report.fins, r.report.filled, r.report.open], [1, 1, 0], name);
    assert.deepEqual([q.holes, q.nonManifold, q.flipped, q.components], [1, 0, 0, 1], name + ': één rand, manifold, één deel');
    assert.equal(selfIntersections(m).pairs, 0, name + ': snijdende paren');
    assert.equal(findFins(r.soup).reduce((a, b) => a + b, 0), 0, name + ': daarna niets meer gevonden');
    const d = deviation(r.soup, base); assert.ok(d < 0.02, `${name}: ${d.toFixed(3)} mm van het oppervlak zonder vin`);
    assert.ok(r.designedFrom > 0 && r.designedFrom < r.soup.length / 9, name + ': vulling achteraan, als aangevuld');
  }
  // het aangedrukte flapje snijdt het oppervlak: vooraf snijdende paren
  assert.ok(selfIntersections(weld(withFin({ axis: 'x', at: 5, from: 2, to: 10, shape: 'flap', width: 1.5, t: 0.3, c: -0.05 }), 1e-6)).pairs > 10);
});
await test('v89 vinnen: een kaak, een dikke vin (0,6 mm) en een kanaal voor een steg blijven precies gelijk', async () => {
  const { removeFins, findFins, base, withFin, gridSheet, toSoup } = await V89();
  for (const jaw of ['upper', 'lower']) {
    const s = anatomicJaw({ jaw }).soup, r = removeFins(s, { designedFrom: 123 });
    assert.equal(findFins(s).reduce((a, b) => a + b, 0), 0, jaw); assert.equal(r.soup, s, jaw + ': zelfde scan'); assert.equal(r.designedFrom, 123);
  }
  const thick = withFin({ axis: 'x', at: 6, from: 2, to: 10, depth: 1.5, t: 0.6 }), r = removeFins(thick);
  assert.equal(r.report.fins, 0, 'vin van 0,6 mm (geen flapje meer)'); assert.equal(r.soup, thick);
  // kanaal van 5 mm breed met loodrechte wanden van 6 mm (zoals voor een steg, v88): wanden ver uit elkaar
  const chan = toSoup(gridSheet({ size: 20, step: 0.25, h: (x, y) => Math.abs(y - 10) < 2.5 ? 6 : 0 }));
  assert.equal(findFins(chan).reduce((a, b) => a + b, 0), 0, 'kanaal');
});
await test('v89 vinnen: aangevuld deel blijft achteraan, vin dwars op de scanrand: inham dicht, één rand zonder vlinders', async () => {
  const { removeFins, base, withFin, deviation } = await V89();
  // aangevuld (paars): de laatste 200 facetten van de scan, ver van de vin
  const s = withFin({ axis: 'x', at: 6, from: 2, to: 10, depth: 1.5, t: 0.3 }), nf = s.length / 9;
  const order = new Uint32Array(nf).map((_, i) => i); // scan zó dat facetten met y > 11 achteraan staan (aangevuld)
  const yc = i => (s[i * 9 + 1] + s[i * 9 + 4] + s[i * 9 + 7]) / 3, sorted = Array.from(order).sort((a, b) => (yc(a) > 11) - (yc(b) > 11) || a - b);
  const s2 = new Float32Array(s.length); sorted.forEach((f, i) => s2.set(s.subarray(f * 9, f * 9 + 9), i * 9));
  const df = sorted.findIndex(f => yc(f) > 11), r = removeFins(s2, { designedFrom: df });
  const n2 = r.soup.length / 9, yc2 = i => (r.soup[i * 9 + 1] + r.soup[i * 9 + 4] + r.soup[i * 9 + 7]) / 3;
  for (let i = 0; i < r.designedFrom; i++) assert.ok(yc2(i) <= 11, 'gescand vóór designedFrom');
  for (let i = r.designedFrom; i < r.designedFrom + (nf - df); i++) assert.ok(yc2(i) > 11, 'aangevuld blijft aangevuld');
  // vin vanaf de rand van de scan naar binnen: na het weghalen een smalle inham, die dicht gaat (rand weer als eerst)
  const e = withFin({ axis: 'y', at: 6, from: 0, to: 6, depth: 1.2, t: 0.3 }), re = removeFins(e), m = weld(re.soup, 1e-6), bl = boundaryLoops(m);
  assert.deepEqual([re.report.fins, re.report.filled, re.report.open], [1, 1, 0]);
  assert.equal(bl.loops.length, 1); assert.equal(bl.branching, false, 'geen vlinder in de rand');
  const d = deviation(re.soup, base); assert.ok(d < 0.02, `${d.toFixed(3)} mm`);
});
await test('v89 vinnen: de vulling volgt de kromming van de kaak (plooi, buccaal, aan de rand) tot op 0,05 mm', async () => {
  const { removeFins, deviation, withFin } = await V89();
  const jaw = anatomicJaw({ jaw: 'upper', frena: false }).soup; // zonder frenula: daaronder is het echte oppervlak onbekend
  for (const [o, name] of [
    [{ axis: 'x', at: 38, from: -6, to: 6, depth: 1.5, t: 0.3 }, 'labiaal, front'],
    [{ axis: 'y', at: -16, from: 21, to: 27, depth: 1.2, t: 0.2 }, 'buccaal'],
    [{ axis: 'x', at: 36, from: 8, to: 14, shape: 'flap', width: 1.5, t: 0.4, c: 0.08 }, 'omgeslagen flapje in de plooi'],
    [{ axis: 'y', at: 17, from: 30, to: 40, depth: 1.2, t: 0.3 }, 'dwars over de plooi tot de scanrand'],
  ]) {
    const r = removeFins(withFin(o, jaw)), fill = r.soup.subarray(r.designedFrom * 9);
    const d = deviation(fill, jaw); assert.ok(d < 0.05, `${name}: vulling tot ${d.toFixed(3)} mm van de kaak`);
  }
});
await test('v90 demokaak: langere kam en hangend tuber (bult onder het distale deel van de 7); standaard precies gelijk', async () => {
  const a = anatomicJaw({ jaw: 'upper' }), b = anatomicJaw({ jaw: 'upper', tuber: 0, xEnd: 24 });
  assert.equal(a.soup.length, b.soup.length); assert.ok(a.soup.every((v, i) => v === b.soup[i]), 'zonder tuber en met de standaardlengte precies gelijk');
  const L = anatomicJaw({ jaw: 'upper', xEnd: 29 }), T = anatomicJaw({ jaw: 'upper', xEnd: 29, tuber: 3.5 });
  assert.equal(L.truth.archY.xEnd, 29); assert.equal(L.soup.length, T.soup.length);
  const { y0, k } = T.truth.archY, H = T.truth.heightAt, H0 = L.truth.heightAt, crest = x => [x, y0 - k * x * x];
  // op de kam: niets in het front en bij de 6 (≥ 15 mm langs de boog voor het einde), de bult op het einde
  for (const x of [0, 10, 20]) assert.ok(Math.abs(H(...crest(x)) - H0(...crest(x))) < 0.01, `kam bij x = ${x}`);
  const top = H(...crest(28.6)) - H0(...crest(28.6)); assert.ok(top > 3 && top < 3.5, `bult op het kameinde ${top.toFixed(2)} mm`);
  // dwars op de kam (σ 4,5 mm): 9 mm palatinaal nog geen 0,1 × de top
  const [cx, cy] = crest(28.6), dx = 2 * k * 28.6, l = Math.hypot(1, dx), p = [cx - dx / l * -9, cy - 1 / l * 9];
  assert.ok(H(...p) - H0(...p) < 0.1 * top + 0.01, 'smal: alleen onder de kam');
});
// ---------- v91: bijsnijlijn zonder frenulum-inkeping; randringen die achteruit lopen ----------
await test('v91 scan voorbereiden: bijsnijlijn zonder frenulum-inkeping — geen inham dicht over een frenulum, de analyse vindt ze daarna nog allemaal', async () => {
  const { trimByOutline, axisBasis } = await import(J + 'trim.js'); const { smoothOutline, cleanRim } = await import(J + 'scan-edit.js');
  const { untangle } = await import(J + 'contour.js'); const { tidyBorder } = await import(J + 'border.js'); const { keepComponentNear } = await import(J + 'prep.js');
  for (const opts of [{}, { xEnd: 29 }]) {
    const { soup } = anatomicJaw({ jaw: 'upper', ...opts });
    const lm = autoLandmarks(soup, { ...occlusalAxis(soup), axis: [0, 0, 1] }), frame = archFrame(lm, 'upper', [0, 0, 1]);
    const { an } = A.analyseJaw(verticalCaster(soup), frame);
    assert.equal(an.frena.length, 3, 'labiaal en twee buccale frenula');
    // zoals prepareScan: voorgestelde omtrek, gladgestreken (4 mm), + 5 mm, alleen de kaak, rand opschonen, inhammen dicht
    const prep = notchFrena => {
      const ol = A.proposeOutline(verticalCaster(soup), an, 'basis', { notchFrena });
      const t = trimByOutline(soup, untangle(smoothOutline(ol.points, 4), axisBasis(frame.N)), frame.N, { margin: 5 });
      return tidyBorder(cleanRim(keepComponentNear(t.soup, lm.M).soup).soup, { fringe: 1.5, notchWidth: 10 });
    };
    const oud = prep(true), nieuw = prep(false);
    // de inkeping bij elk frenulum werd na het bijsnijden een 'inham' in de scanrand en dichtgemaakt (frenulum weg)
    assert.ok(oud.report.notches.length >= 4, `met inkeping: ${oud.report.notches.length} inhammen dicht`);
    assert.ok(nieuw.report.notches.length <= 2, `zonder inkeping alleen achter (hamulus): ${nieuw.report.notches.length}`);
    const { an: an2 } = A.analyseJaw(verticalCaster(nieuw.soup), frame);
    assert.equal(an2.frena.length, 3, `na het voorbereiden nog alle frenula: ${an2.frena.map(f => f.t.toFixed(2))}`);
    assert.ok(an2.frena.some(f => Math.abs(f.t) < 0.05), 'labiaal frenulum (midden)');
  }
});
await test('v91 randringen: een ring die plaatselijk achteruit loopt wordt daar gladgemaakt, de rest blijft precies gelijk', async () => {
  const { unfoldRings } = await import(J + 'shell.js');
  // cirkelvormige rand (r = 10 mm, 200 punten), normaal omhoog, richting naar buiten; bij punt 100 kantelt de normaal 30°
  // tegen de looprichting in (zoals in een hoek van de lepelrand): de bovenste ring (2 mm hoog) springt daar 1 mm terug
  const ns = 200, qP = new Float64Array(ns * 3), qN = new Float64Array(ns * 3), qT = new Float64Array(ns * 3), qH = new Float64Array(ns).fill(2), qI = new Float64Array(ns), rq = 0.5;
  for (let q = 0; q < ns; q++) {
    const a = 2 * Math.PI * q / ns, tilt = q === 100 ? Math.PI / 6 : 0, tx = -Math.sin(a), ty = Math.cos(a);
    qP.set([10 * Math.cos(a), 10 * Math.sin(a), 0], q * 3); qT.set([Math.cos(a), Math.sin(a), 0], q * 3);
    qN.set([-tx * Math.sin(tilt), -ty * Math.sin(tilt), Math.cos(tilt)], q * 3);
  }
  const makeRings = () => [0, 1, 2, 3, 4].map(s => { const phi = Math.PI / 2 * (1 - s / 4), cs = Math.cos(phi), sn = Math.sin(phi), R = new Float32Array(ns * 3); for (let q = 0; q < ns; q++) for (let j = 0; j < 3; j++) { const o = q * 3 + j; R[o] = qP[o] + (qH[q] - rq) * qN[o] - rq * qT[o] + rq * (sn * qT[o] + cs * qN[o]); } return R; });
  const back = rings => { let n = 0; for (const R of rings) for (let q = 0; q < ns; q++) { const a = q * 3, b = ((q + 1) % ns) * 3, d = [0, 1, 2].map(j => R[b + j] - R[a + j]), e = [0, 1, 2].map(j => qP[b + j] - qP[a + j]); if (d[0] * e[0] + d[1] * e[1] + d[2] * e[2] < 0.25 * Math.hypot(...d) * Math.hypot(...e)) n++; } return n; };
  const before = makeRings(), N0 = Float64Array.from(qN); assert.ok(back(before) > 0, 'eerst achteruit');
  const r = unfoldRings(makeRings, before, false, qP, qH, qI, qN, qT, ns);
  assert.ok(r.rounds > 0 && r.left === 0, JSON.stringify(r));
  assert.equal(back(makeRings()), 0, 'daarna overal vooruit');
  for (const q of [0, 50, 150]) for (let j = 0; j < 3; j++) assert.equal(qN[q * 3 + j], N0[q * 3 + j], `punt ${q} onveranderd`);
  // niets te doen: niets veranderd
  const flat = Float64Array.from(qN), r2 = unfoldRings(makeRings, makeRings(), false, qP, qH, qI, qN, qT, ns);
  assert.equal(r2.points, 0); assert.ok(qN.every((v, i) => v === flat[i]));
});
// ---------- v92 ----------
await blok(async () => {
  const { guessJaw, jawFromName } = await import(J + 'jawguess.js');
  const { readMesh } = await import(J + 'meshread.js');
  const { writeSTL } = await import(J + 'stl.js');
  const turn = (s, a, b) => { const o = new Float32Array(s.length), [ca, sa, cb, sb] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)]; for (let i = 0; i < s.length; i += 3) { const x = s[i] * ca - s[i + 1] * sa, y = s[i] * sa + s[i + 1] * ca, z = s[i + 2]; o[i] = x + 20; o[i + 1] = y * cb - z * sb; o[i + 2] = y * sb + z * cb - 9; } return o; };
  await test('v92 kaak herkennen: boven en onder aan de vorm, ook gedraaid of op zijn kop; zonder verhemelte niet zeker', () => {
    for (const opts of [{ torus: true }, { asym: 1 }]) { const up = anatomicJaw({ jaw: 'upper', ...opts }).soup; for (const [a, b] of [[0.8, 0.5], [2.2, Math.PI - 0.2]]) { const g = guessJaw(turn(up, a, b)); assert.equal(g.jaw, 'upper'); assert.ok(g.sure > 0.9, `boven ${g.sure}`); } }
    // onderkaak: labmodel met een vlakke sokkel in de tongruimte → zeker; smalle hoefijzerscan → wel 'onder', maar dan vraagt het programma het
    const low = anatomicJaw({ jaw: 'lower' }).soup; let z = Infinity; for (let i = 2; i < low.length; i += 3) z = Math.min(z, low[i]);
    const base = new Float32Array(low.length + 18); base.set(low); base.set([-40, -35, z + 1, 40, -35, z + 1, 40, 35, z + 1, -40, -35, z + 1, 40, 35, z + 1, -40, 35, z + 1], low.length);
    for (const [a, b] of [[0.8, 0.5]]) { const g = guessJaw(turn(base, a, b)), h = guessJaw(turn(low, a, b)); assert.equal(g.jaw, 'lower'); assert.ok(g.sure > 0.7, `sokkel ${g.sure}`); assert.equal(h.jaw, 'lower'); assert.ok(h.sure < 0.5, `hoefijzer ${h.sure}`); }
  });
  await test('v92 kaak uit de bestandsnaam', () => {
    for (const n of ['jansen 1234 bk.stl', 'UpperJaw.stl', 'scan_bovenkaak_2.ply', 'Oberkiefer.obj', 'maxilla-final.stl']) assert.equal(jawFromName(n), 'upper', n);
    for (const n of ['1234_ok_0.stl', 'LowerJawScan.stl', 'onderkaak.stl', 'mandibula.ply', 'Unterkiefer 1.stl']) assert.equal(jawFromName(n), 'lower', n);
    for (const n of ['scan.stl', 'look.stl', 'boven en onder.stl', 'bokaal.stl']) assert.equal(jawFromName(n), null, n);
  });
  await test('v92 PLY en OBJ: zelfde driehoeken als de STL, veelhoeken gesplitst, meters en centimeters omgerekend', () => {
    const V = [[0, 0, 0], [60, 0, 0], [60, 50, 0], [0, 50, 0], [30, 25, 20]], F = [[0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4], [0, 3, 2, 1]], enc = t => new TextEncoder().encode(t), tris = [[0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4], [0, 3, 2], [0, 2, 1]];
    const want = Float32Array.from(tris.flatMap(t => t.flatMap(i => V[i]))), same = (s, what) => { assert.equal(s.length, want.length, what); for (let i = 0; i < s.length; i++) assert.ok(Math.abs(s[i] - want[i]) < 1e-4, `${what} ${i}: ${s[i]} ≠ ${want[i]}`); };
    const head = (fmt, T, I) => `ply\nformat ${fmt} 1.0\ncomment test\nelement vertex 5\nproperty ${T} x\nproperty ${T} y\nproperty ${T} z\nproperty uchar red\nelement face 5\nproperty list uchar ${I} vertex_indices\nproperty uchar vlag\nend_header\n`;
    const ascii = readMesh(enc(head('ascii', 'float', 'int') + V.map(v => v.map(x => x / 1000).join(' ') + ' 255').join('\n') + '\n' + F.map(f => `${f.length} ${f.join(' ')} 1`).join('\n') + '\n').buffer, 'a.ply'); assert.equal(ascii.factor, 1000); same(ascii.soup, 'PLY tekst (meters)');
    for (const [fmt, le] of [['binary_little_endian', true], ['binary_big_endian', false]]) {
      const h = enc(head(fmt, 'double', 'uint')), d = new DataView(new ArrayBuffer(5 * 25 + F.reduce((a, f) => a + 2 + 4 * f.length, 0))); let o = 0;
      for (const v of V) { for (const x of v) { d.setFloat64(o, x, le); o += 8; } d.setUint8(o++, 9); } for (const f of F) { d.setUint8(o++, f.length); for (const i of f) { d.setUint32(o, i, le); o += 4; } d.setUint8(o++, 1); }
      const b = new Uint8Array(h.length + o); b.set(h); b.set(new Uint8Array(d.buffer), h.length); const r = readMesh(b.buffer, 'b.ply'); assert.equal(r.factor, 1); same(r.soup, fmt);
    }
    const obj = readMesh(enc('# app\no kaak\n' + V.map(v => 'v ' + v.map(x => x / 10).join(' ') + ' 0.5 0.5 0.5').join('\n') + '\nvn 0 0 1\n' + F.map((f, k) => 'f ' + f.map(i => `${k % 2 ? i - 5 : i + 1}//1`).join(' ')).join('\n')).buffer, 'c.obj'); assert.equal(obj.factor, 10); same(obj.soup, 'OBJ (centimeters, ook negatieve nummers)');
    same(readMesh(writeSTL(want), 'd.stl').soup, 'STL'); assert.throws(() => readMesh(enc('ply\nformat ascii 1.0\nelement vertex 1\nproperty float x\nproperty float y\nproperty float z\nend_header\n0 0 0\n').buffer, 'e.ply'), /alleen losse punten/);
  });
});

// ---------- v92: scans van apps en van de telefoon ----------
const veld = (nx, ny, f, skip = () => false, flip = () => false) => { const o = []; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { if (skip(i, j)) continue; const p = (a, b) => [a, b, f(a, b)], A = p(i, j), B = p(i + 1, j), C = p(i + 1, j + 1), D = p(i, j + 1); for (const t of [[A, B, C], [A, C, D]]) o.push(...(flip(i, j) ? [t[0], t[2], t[1]] : t).flat()); } return Float32Array.from(o); };
await test('v92 omgekeerde vlekken: de meerderheid bepaalt de kant, daarna zijn alle gaten te vinden en dicht', async () => {
  const { orientPatches, edgeMap, boundaryLoops } = await import(J + 'mesh.js'), { repairScan } = await import(J + 'prep.js'), { tidyBorder } = await import(J + 'border.js'), f = (x, y) => 5 * Math.sin(x / 9) * Math.cos(y / 8);
  const hole = (i, j) => (i > 30 && i < 38 && j > 10 && j < 17) || (i === 5 && j === 20), turned = (i, j) => (i > 8 && i < 19 && j > 5 && j < 14) || (i === 29 && j === 12), soup = veld(50, 30, f, hole, turned), up = s => { let n = 0; for (let i = 0; i < s.length; i += 9) if ((s[i + 3] - s[i]) * (s[i + 7] - s[i + 1]) - (s[i + 4] - s[i + 1]) * (s[i + 6] - s[i]) > 0) n++; return n / (s.length / 9); };
  const o = orientPatches(weld(soup, 1e-5)); assert.equal(o.flips, 2 * (10 * 8 + 1)); const T = edgeMap(o.mesh); let same = 0; for (let e = 0; e < T.n; e++) same += T.same[e]; assert.equal(same, 0); assert.equal(boundaryLoops(o.mesh).loops.length, 3);
  const good = veld(50, 30, f, hole), g = orientPatches(weld(good, 1e-5)); assert.equal(g.flips, 0);
  const r = repairScan(soup, { maxHoleEdges: 10 }); assert.equal(r.report.turned, 162); assert.equal(r.report.holesFilled, 1); assert.equal(r.report.holesLeft, 1); assert.equal(up(r.soup), 1);
  const t = tidyBorder(r.soup, { designedFrom: r.report.designedFrom, fringe: 0, notchWidth: 0 }); assert.equal(t.report.holes, 1); const m = weld(t.soup, 1e-5); assert.equal(boundaryLoops(m).loops.length, 1); assert.equal(quality(m).nonManifold, 0);
});
await test('v92 weefselstops: altijd op de lepel, ook als een referentiepunt ernaast of op de rand ligt; losse stukken worden gemeld', async () => {
  const { stopPoints } = await import(J + 'construct.js'), { looseParts, flipAll } = await import(J + 'mesh.js'), s = veld(40, 40, () => 0, (i, j) => Math.hypot(i - 19.5, j - 19.5) > 18);
  const P = stopPoints(s, [[20, 20, 0], [37.6, 20, 0], [20, 44, 0], [20, 90, 0], [20.4, 20, 0]]); assert.equal(P.length, 3); assert.deepEqual(P[0], [20, 20, 0]); for (const p of P) assert.ok(Math.hypot(p[0] - 20, p[1] - 20) < 16.6, `stop op ${p}`); assert.ok(P[1][0] > 33 && P[2][1] > 33);
  const box = (c, h) => { const v = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]].map(q => q.map((x, k) => c[k] + h * (x - 0.5))), q = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]; return q.flatMap(([a, b, d, e]) => [a, b, d, a, d, e].flatMap(i => v[i])); }, cav = [...toSoupOf(flipAll(weld(Float32Array.from(box([0, 0, 0], 2)), 1e-6)))];
  assert.equal(looseParts(weld(Float32Array.from([...box([0, 0, 0], 10), ...cav]), 1e-6)), 0, 'holte is geen los stuk'); assert.equal(looseParts(weld(Float32Array.from([...box([0, 0, 0], 10), ...box([20, 0, 0], 3), ...box([-20, 0, 0], 3)]), 1e-6)), 2);
});

await test('v100 geen wangbandje waar de scan ophoudt: een aangevuld stuk telt niet als bandje, een gescand bandje wel', async () => {
  const { soup } = anatomicJaw({ jaw: 'lower' }), base = verticalCaster(soup), cast = (o, d) => base(o, d), lm = autoLandmarks(soup, { ...occlusalAxis(soup), axis: [0, 0, 1] }), frame = archFrame(lm, 'lower', [0, 0, 1]);
  const side = an => an.frena.filter(f => f.side === 'buccal' && Math.abs(f.t) > 0.2).map(f => Math.sign(f.at[0])).sort();
  const before = side(A.analyseJaw(cast, frame).an); assert.equal(before.length, 2, 'demokaak: links en rechts een wangbandje');
  cast.made = p => p[0] > 8; const after = side(A.analyseJaw(cast, frame).an); assert.deepEqual(after, [-1], 'aan de aangevulde kant geen bandje, aan de gescande kant wel');
});
await test('v97 element buiten de rand: boven een bandje een ander advies dan bij een te krappe omtrek', async () => {
  const { teethOverEdge } = await import(J + 'frena.js'), an = { frame: { N: [0, 0, 1] }, profiles: [{ crest: [20, 35, 0] }, { crest: [0, 45, 0] }, { crest: [-20, 35, 0] }], frena: [{ side: 'buccal', i: 0 }, { side: 'lingual', i: 1 }] };
  const T = (fdi, over, neck, me) => ({ fdi, over, neck, me, w: 3 }), r = teethOverEdge([T(23, 1.9, [22, 37, 2], [-0.6, 0.8, 0]), T(13, 1.6, [-22, 37, 2], [0.6, 0.8, 0]), T(11, 2.4, [-4, 47, 2], [1, 0, 0]), T(24, 0.6, [22, 33, 2], [-0.4, 0.9, 0])], an);
  assert.deepEqual([r.band.map(t => t.fdi), r.edge.map(t => t.fdi)], [[23], [11, 13]], 'alleen 23 staat boven een wangbandje; een tongriem telt niet mee; onder 1 mm geen melding');
  assert.deepEqual(teethOverEdge(null, null), { band: [], edge: [] });
});
await test('v92 lip- en wangbandjes: smalle uitsparing precies om het bandje, ernaast blijft de rand in de plooi', async () => {
  const { carveFrena } = await import(J + 'frena.js'), { resampleLoop, axisBasis } = await import(J + 'trim.js'), { smoothOutline } = await import(J + 'scan-edit.js'), { roundTips } = await import(J + 'contour.js'), { TriBVH } = await import(J + 'bvh.js');
  for (const jaw of ['upper', 'lower']) {
    const { soup } = anatomicJaw({ jaw }), B = new TriBVH(soup), cast = (o, d) => { const t = B.ray(...o, ...d); return Number.isFinite(t) ? { point: o.map((v, k) => v + d[k] * t) } : null; }, frame = archFrame(autoLandmarks(soup, { ...occlusalAxis(soup), axis: [0, 0, 1] }), jaw, [0, 0, 1]), { an } = A.analyseJaw(cast, frame), basis = axisBasis(frame.N);
    const fin = p => resampleLoop(roundTips(smoothOutline(resampleLoop(p, 0.6), 2.5), basis, { radius: 3.5 }), 0.6), old = fin(A.proposeOutline(cast, an, 'basis').points), r = carveFrena(fin(A.proposeOutline(cast, an, 'basis', { notchFrena: false }).points), cast, an, 'basis'), near = (L, q) => L.reduce((a, p) => { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); return d < a[0] ? [d, p] : a; }, [Infinity, null]);
    assert.equal(r.frena.length, an.frena.length, `${jaw}: elk bandje uitgespaard`); assert.ok(validContour(r.points.map(p => basis.project(p).map(v => v * 10))), `${jaw}: omtrek kruist zichzelf`);
    const at = an.frena.filter(f => f.side === 'buccal').map(f => an.profiles[f.i]), beside = an.profiles.filter(p => !p.missing && Math.abs(p.t) < 0.6 && at.every(q => Math.hypot(p.crest[0] - q.crest[0], p.crest[1] - q.crest[1]) > 4)), worst = L => Math.max(...beside.map(p => near(L, p.buccal.sulcus.p)[0]));
    assert.ok(beside.length > 8 && worst(r.points) < 0.9, `${jaw}: rand ${worst(r.points).toFixed(2)} mm van de plooi`); assert.ok(worst(old) > worst(r.points) + 0.5, `${jaw}: eerst ${worst(old).toFixed(2)} mm`);
    for (const p of at) { const top = near(r.points, p.buccal.sulcus.p)[1]; assert.ok(p.buccal.pts.every(q => Math.hypot(q.p[0] - top[0], q.p[1] - top[1]) > 1.5 || q.h > p.buccal.sulcus.h + 0.2), `${jaw}: rand loopt door het bandje`); }
  }
});
await test('v92 handvat: de onderkant volgt de plaat en steekt nergens in het weefsel', async () => {
  const { handleGeometry } = await import(J + 'construct.js'), { TriBVH } = await import(J + 'bvh.js');
  for (const [jaw, opts] of [['upper', { base: 2, labial: 6, sink: 1 }], ['lower', { base: 2, labial: 2, sink: 3.25 }]]) {
    const { soup } = anatomicJaw({ jaw }), B = new TriBVH(soup), top = (x, y) => { const t = B.ray(x, y, 60, 0, 0, -1); return Number.isFinite(t) ? 60 - t : null; }, frame = archFrame(autoLandmarks(soup, { ...occlusalAxis(soup), axis: [0, 0, 1] }), jaw, [0, 0, 1]), conform = q => { const z = top(q[0], q[1]); return z == null ? null : [q[0], q[1], z + opts.sink]; };
    for (const p of [{}, { reach: 14, bend: 0.85, height: 10 }, { yaw: 25, width: 20 }]) { const m = weld(handleGeometry(frame, p, { ...opts, conform }), 1e-6), q = quality(m); assert.equal(q.open + q.nonManifold + q.flipped, 0, 'handvat gesloten'); let deep = 0; for (let i = 0; i < m.positions.length; i += 3) { const z = top(m.positions[i], m.positions[i + 1]); if (z != null) deep = Math.max(deep, z - m.positions[i + 2]); } assert.ok(deep <= 0, `${jaw}: ${deep.toFixed(2)} mm in het weefsel`); }
  }
});

// ---------- v92: scannen met telefoon en lijnlaser ----------
await blok(async () => {
  const { MARKERS, CODES, DISC, WALL, sheetPDF, inkAt } = await import(J + 'scan/blad.js');
  const { Scan, gaps } = await import(J + 'scan/meting.js');
  const { Cloud, orient, surface } = await import(J + 'scan/vlak.js');
  const { LijnSim } = await import('./lijnsim.mjs'); const { TriBVH } = await import(J + 'bvh.js');
  const mids = s => { const o = []; for (let i = 0; i < s.length; i += 9) o.push([0, 1, 2].map(k => (s[i + k] + s[i + 3 + k] + s[i + 6 + k]) / 3)); return o; };
  const pct = (e, x) => { const a = [...e].sort((p, q) => p - q); return a[Math.floor(x * (a.length - 1))]; };
  await test('v92 scanblad: merktekens zijn ook gedraaid niet te verwarren; PDF heeft twee A4-bladzijden op ware grootte', () => {
    const turn = c => { let o = 0; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if (c >> (y * 4 + x) & 1) o |= 1 << (x * 4 + (3 - y)); return o; }, bits = n => { let c = 0; for (; n; n &= n - 1) c++; return c; }, all = CODES.map(c => { const r = [c]; for (let k = 0; k < 3; k++) r.push(turn(r[k])); return r; });
    for (let i = 0; i < all.length; i++) { for (let k = 1; k < 4; k++) assert.ok(bits(all[i][0] ^ all[i][k]) >= 3, `teken ${i} lijkt gedraaid op zichzelf`); for (let j = 0; j < i; j++) for (const c of all[j]) assert.ok(bits(all[i][0] ^ c) >= 3, `teken ${i} lijkt op ${j}`); }
    assert.equal(MARKERS.filter(m => m.on === 'disc').length, DISC.count); for (const m of MARKERS.filter(q => q.on === 'wall')) for (const c of m.c) assert.ok(Math.abs(c[0]) < WALL.width / 2 - 3 && c[1] > 3 && c[1] < WALL.height - 3);
    assert.ok(inkAt(0, 0.02, 0.5) && !inkAt(0, 1.2, 0.5));
    const pdf = new TextDecoder('latin1').decode(sheetPDF(t => t + ' ü')), at = [...pdf.matchAll(/(\d{10}) 00000 n/g)].map(m => +m[1]); assert.equal((pdf.match(/MediaBox \[0 0 595\.276 841\.89\]/g) ?? []).length, 2); at.forEach((o, i) => assert.ok(pdf.startsWith(`${i + 1} 0 obj`, o), `verwijzing ${i + 1}`)); assert.ok(pdf.includes('55 84 m 155 84 l S'), 'lijn van 100 mm'); assert.ok(pdf.includes('q 2.834646 0 0 2.834646'), 'schaal mm → punten');
  });
  await test('v92 lijnscan: brandpunt, draaihoek en gipsvorm uit nagebootste camerabeelden; stilstand, te snel en ontbrekend blad tellen niet mee', () => {
    const N = 120, sim = new LijnSim({ frames: N }), S = new Scan(), { w, h } = sim; let info, last;
    for (let i = 0; i < 5; i++) info = S.frame(sim.frame(i * 22), w, h); assert.equal(info.disc, 16); assert.ok(info.wall >= 5, `wandkaart ${info.wall}`); assert.ok(Math.abs(S.K.f / sim.K.f - 1) < 0.006, `brandpunt ${S.K.f} ≠ ${sim.K.f}`);
    let t = 0; for (let i = 0; i < 24; i++) { last = sim.frame(i); info = S.frame(last, w, h, { record: true, t: t += 250 }); assert.ok(!info.why, info.why); assert.ok(Math.abs(((info.deg - 3 * i + 540) % 360) - 180) < 0.15, `hoek ${info.deg} ≠ ${3 * i}`); } assert.equal(info.side, 'l'); assert.ok(info.off < 4 && info.high > 55 && info.high < 68 && Math.abs(info.dist - 290) < 25, JSON.stringify([info.off, info.high, info.dist]));
    const n = S.frames.length; assert.equal(n, 24); S.frame(last, w, h, { record: true, t: t += 250 }); assert.equal(S.frames.length, n, 'hetzelfde beeld telt niet dubbel'); info = S.frame(sim.frame(25), w, h, { record: true, t: t += 30 }); assert.equal(info.why, 'snel'); assert.equal(S.frames.length, n);
    const blank = last.slice(); blank.fill(128, 0, w * 380 * 4); assert.equal(S.frame(blank, w, h, { record: true, t: t += 250 }).why, 'wand'); blank.fill(128); assert.equal(S.frame(blank, w, h, { record: true, t: t += 250 }).why, 'schijf'); assert.equal(S.frames.length, n);
    const told = [], b = S.build({ tell: v => told.push(v) }), B = new TriBVH(sim.model.soup), e = mids(b.soup).map(p => B.closest(...p)); assert.ok(b.soup.length / 9 > 6000, `${b.soup.length / 9} driehoeken`); assert.ok(pct(e, 0.5) < 0.08 && pct(e, 0.95) < 0.4, `afwijking ${pct(e, 0.5)} / ${pct(e, 0.95)}`); assert.equal(told.at(-1), 1);
    const c = S.build({ scale: 0.97 }), size = s => { let a = Infinity, z = -Infinity; for (let i = 2; i < s.length; i += 3) { a = Math.min(a, s[i]); z = Math.max(z, s[i]); } return z - a; }; assert.ok(Math.abs(size(c.soup) / size(b.soup) - 0.97) < 0.02, 'gemeten testlijn bepaalt de maat'); S.reset(); assert.throws(() => S.build(), /Te weinig beelden/);
  });
  await test('v92 laserlijn: het midden klopt bij een smalle en een brede lijn, een kleurgrens is geen lijn, een schuin afgesneden eind telt licht', async () => {
    const { laserPeaks, keepChains } = await import(J + 'scan/laser.js'), w = 360, h = 280; let seed = 9; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
    for (const [sig, slope] of [[1.6, 0.25], [4, 0.6], [7, 0.25], [4, 1.4]]) { // lijnbreedte in pixels, richting (kolommen per rij)
      const c = Math.hypot(1, slope), x0 = w / 2 - slope * h / 2, off = (x, y) => (x - x0 - slope * y) / c, im = new Uint8ClampedArray(w * h * 4).fill(255), cut = y => y > 190; // onderin houdt de lijn schuin op
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = (y * w + x) * 4, wood = x < 40, g = cut(y + (x - x0 - slope * y) * 0.8) ? 0 : Math.exp(-(off(x, y) ** 2) / (2 * sig * sig)); im[o] = (wood ? 130 : 190) + 62 * g + 5 * rnd(); im[o + 1] = (wood ? 112 : 188) + 6 * g + 5 * rnd(); im[o + 2] = (wood ? 90 : 186) + 4 * g + 5 * rnd(); }
      const raw = laserPeaks(im, w, h, { d: 8 }), pk = keepChains(raw), e = [], wrong = [], strong = []; assert.ok(raw.d >= 2.2 * sig, `venster ${raw.d} bij σ ${sig}`);
      for (let i = 0; i < pk.length; i += 4) { const y = pk[i + 1], d = Math.abs(off(pk[i], y)); assert.ok(pk[i] > 55 || d < 6, 'de rand van de tafel is geen lijn'); if (y > 30 && y < 150) { e.push(d); strong.push(pk[i + 2]); } if (d > 1) wrong.push(pk[i + 2]); }
      assert.ok(e.length > 60, `${e.length} pieken bij σ ${sig}, helling ${slope}`); assert.ok(pct(e, 0.5) < 0.15 && pct(e, 0.95) < 0.4, `midden ${pct(e, 0.5).toFixed(2)} / ${pct(e, 0.95).toFixed(2)} px bij σ ${sig}, helling ${slope}`); assert.ok(!wrong.length || pct(wrong, 1) < 0.6 * pct(strong, 0.5), `scheve piek telt ${(pct(wrong, 1) / pct(strong, 0.5)).toFixed(2)} mee`);
    }
  });
  await test('v92 oppervlak uit laserlijnen: ruimte tussen de lijnen dicht, een echt gat blijft open, niets buiten de rand', () => {
    const f = (x, y) => 10 - (x * x + y * y) / 60, C = new Cloud(); let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5; for (let x = -16; x <= 16; x += 1.6) for (let y = -15; y <= 15; y += 0.2) if (Math.hypot(x - 7, y) > 4.5) C.add(x, y, f(x, y) + 0.05 * rnd(), 0, -200, 200, 1); for (let k = 0; k < 30; k++) C.add(40 * rnd(), 40 * rnd(), 25 + 10 * rnd(), 0, -200, 200, 1); // losse spiegelingen
    const o = orient(C), s = surface(C, o), m = mids(s), e = m.map(([x, y, z]) => Math.abs(z - f(x, y))); assert.ok(m.length > 8000, `${m.length}`); assert.ok(pct(e, 0.5) < 0.02 && pct(e, 1) < 0.15, `afwijking ${pct(e, 0.5)} / ${pct(e, 1)}`); assert.ok(m.every(([x, y]) => Math.abs(x) < 16.7 && Math.abs(y) < 15.7), 'buiten de rand'); assert.ok(m.every(([x, y]) => Math.hypot(x - 7, y) > 2.8), 'echt gat is dichtgemaakt');
    const g = gaps(s); assert.ok(g > 0.01 && g < 0.1, `gaten ${g}`); const q = quality(weld(s, 1e-5)); assert.equal(q.nonManifold, 0);
  });
});
// ---------- v93: hoektanden in de modelanalyse ----------
await blok(async () => {
  const C2 = await import(J + 'canines.js'), { archFrame, placeTeeth, framePoint } = await import(J + 'setup.js'), { layoutArch, toothDimensions } = await import(J + 'teeth.js'), { TriBVH } = await import(J + 'bvh.js');
  const castOf = soup => { const T = new TriBVH(soup); return (o, d) => { const t = T.ray(o[0], o[1], o[2], d[0], d[1], d[2], 1e-6, 1e5); return Number.isFinite(t) ? { point: [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t] } : null; }; };
  const jaw = (o, { noise = 0, shift = 0 } = {}) => {
    const { soup, truth } = anatomicJaw(o); if (noise) { let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5, M = new Map(); for (let i = 0; i < soup.length; i += 3) { const k = soup[i] + ',' + soup[i + 1]; let g = M.get(k); if (g == null) M.set(k, g = (rnd() + rnd() + rnd()) * 2 * noise); soup[i + 2] += g; } }
    const info = occlusalAxis(soup), lm = autoLandmarks(soup, info); if (shift) lm.M = [lm.M[0] + shift, lm.M[1], lm.M[2]]; const frame = archFrame(lm, o.jaw, info.axis), cast = castOf(soup); return { truth, lm, frame, cast, an: A.analyseJaw(cast, frame, {}).an };
  };
  await test('v93 middellijn: precies op de symmetrie-as (bovenkaak met en zonder torus, onderkaak)', () => {
    for (const o of [{ jaw: 'upper' }, { jaw: 'upper', torus: true }, { jaw: 'upper', xEnd: 29 }, { jaw: 'lower' }]) { const { soup } = anatomicJaw(o), lm = autoLandmarks(soup, occlusalAxis(soup)); assert.ok(Math.abs(lm.M[0]) < 0.3, `${JSON.stringify(o)}: ${lm.M[0].toFixed(2)} mm naast het midden`); }
  });
  await test('v93 papil: gevonden binnen 0,8 mm (ruis, torus, plooien, smalle kaak, scheve middellijn, papil op de kam); zonder papil niets verzonnen', () => {
    for (const [o, v] of [[{}, {}], [{ torus: true }, { noise: 0.05 }], [{ rugae: 1 }, {}], [{ papilla: 10 }, { noise: 0.05 }], [{ papilla: 3 }, {}], [{ asym: 0.5 }, {}], [{}, { shift: 2 }], [{ papillaHeight: 2 }, { shift: -2, noise: 0.05 }]]) { const j = jaw({ jaw: 'upper', ...o }, v), p = C2.findPapilla(j.cast, j.an); assert.ok(p, `${JSON.stringify([o, v])}: niet gevonden`); const e = Math.hypot(p.p[0] - j.truth.papilla[0], p.p[1] - j.truth.papilla[1]); assert.ok(e < 0.8, `${JSON.stringify([o, v])}: ${e.toFixed(2)} mm ernaast`); }
    for (const o of [{}, { torus: true }, { asym: 0.5 }]) { const j = jaw({ jaw: 'upper', papilla: null, ...o }); assert.equal(C2.findPapilla(j.cast, j.an), null, JSON.stringify(o)); } const low = jaw({ jaw: 'lower' }); assert.equal(C2.findPapilla(low.cast, low.an), null, 'onderkaak');
  });
  await test('v93 hoektandpunten: bovenkaak op één lijn met de papil, onderkaak vóór het wangbandje; zonder houvast een gemiddelde dat niets verandert; zelf gezette punten gaan voor', () => {
    const up = jaw({ jaw: 'upper' }), c = C2.canineAnalysis(up.cast, up.an); assert.equal(c.source, 'papil'); assert.ok(c.sure); assert.deepEqual([c.points.R.fdi, c.points.L.fdi], [13, 23]); assert.ok(c.points.R.xy[0] < 0 && c.points.L.xy[0] > 0, 'rechts en links');
    for (const k of ['R', 'L']) assert.ok(Math.abs(c.points[k].xy[1] - c.papilla.y) < 0.3, 'op de lijn door de papil, loodrecht op de middellijn'); assert.ok(c.width > 27 && c.width < 38, `${c.width}`); assert.ok(Math.abs(c.skew) < 0.5);
    const lo = jaw({ jaw: 'lower', frenaAt: 0.63 }), d = C2.canineAnalysis(lo.cast, lo.an); assert.equal(d.source, 'bandje'); assert.deepEqual([d.points.R.fdi, d.points.L.fdi], [43, 33]); for (const k of ['R', 'L']) { const b = lo.an.frena.filter(f => f.side === 'buccal' && (k === 'R' ? f.t < -0.2 : f.t > 0.2)).sort((p, q) => q.deficit - p.deficit)[0], q = [0, 1, 2].map(i => b.at[i] - lo.frame.O[i]), dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2], at = C2.archSides(d.arch).near(dot(q, lo.frame.X), dot(q, lo.frame.Y)).s; assert.ok(Math.abs(d.premolar[k].s - at) < 0.2, `eerste premolaar bij het bandje (${(d.premolar[k].s - at).toFixed(2)} mm langs de boog)`); }
    const no = jaw({ jaw: 'upper', papilla: null }), e = C2.canineAnalysis(no.cast, no.an); assert.equal(e.source, 'geschat'); assert.equal(e.sure, false); assert.equal(C2.fitToCanines(e, { avail: [50, 50] }), null); assert.ok(Math.abs(e.reach - e.mean) < 0.01);
    const P = [0.3, 24, -5], pap = C2.canineAnalysis(no.cast, no.an, { hand: { P } }); assert.equal(pap.source, 'papil'); assert.ok(pap.papilla.hand && Math.abs(pap.points.R.p[1] - 24) < 0.6, 'lijn door de aangewezen papil');
    const R = framePoint(up.frame, -18, 20), h = C2.canineAnalysis(up.cast, up.an, { hand: { R } }); assert.equal(h.source, 'hand'); assert.deepEqual(h.points.R.p, R); assert.ok(h.points.R.hand && !h.points.L.hand && Math.abs(h.points.L.s - c.points.L.s) < 1e-9);
  });
  await test('v93 maat uit de hoektandpunten: voortanden vullen tot het punt, zijtanden de rest; samen hooguit 20 % verschil en niet voorbij de kam', () => {
    const w = [1, 2, 3, 4, 5, 6, 7].map(t => toothDimensions(10 + t, 1).md), can = reach => ({ sure: true, reach, widths: w }), len = r => (w[0] + w[1] + w[2]) * r.front + (w[3] + w[4] + w[5] + (r.omit7 ? 0 : w[6])) * r.back + (r.omit7 ? 0.75 : 0.9);
    const a = C2.fitToCanines(can(C2.canineReach(w, 1.04)), { avail: [57, 58], omit7: false }); assert.ok(Math.abs(a.front - 1.04) < 1e-9 && !a.omit7 && !a.limited, JSON.stringify(a)); assert.ok(len(a) < 58.01);
    const b = C2.fitToCanines(can(C2.canineReach(w, 1.05)), { avail: [42.5, 43.5], omit7: true }); assert.equal(b.limited, 'kam'); assert.ok(b.front < 1.05 && b.front - b.back <= 0.2001 && len(b) < 43.6, JSON.stringify(b)); const s = C2.fitToCanines(can(40), { avail: [60, 60], omit7: false }); assert.ok(s.front === 1.14 && s.limited === 'maat');
    // na het aansluiten: de kronen nemen 8 % minder plaats in dan hun breedte
    const now = { front: 1, back: 1, reach: { R: 17.2, L: 17.3 }, ends: [40, 40.2] }, r = C2.refineToCanines(can(18.5), { avail: [46, 46], omit7: true }, now); assert.ok(Math.abs(17.25 * r.front - 18.5) < 0.02, `${r.front}`);
  });
  await test('v93 opstellen met een eigen maat voor de voortanden en kortere kronen waar de hoogte op is', () => {
    const front = 1.1, back = 0.9, sc = f => f % 10 <= 3 ? front : back, arch = t => [30 * t, 20 - 20 * t * t], ids = [13, 12, 11, 21, 22, 23, 14, 24], L = layoutArch(ids, { jaw: 'upper', arch, scale: sc }), at = f => L.find(t => t.fdi === f);
    assert.ok(Math.abs(at(13).distance - C2.canineReach(C2.toothWidths('upper'), front)) < 1e-6); assert.ok(Math.abs(at(14).distance - at(13).distance - (toothDimensions(13, front).md + toothDimensions(14, back).md) / 2 - 0.15) < 1e-6);
    const up = jaw({ jaw: 'upper' }), T = placeTeeth(ids, up.frame, { scale: sc, occlusalHeight: 12, heightOf: f => f % 10 === 3 ? 0.85 : 1 }), t = f => T.find(q => q.fdi === f), top = q => { let m = -Infinity; for (let i = 1; i < q.soup.length; i += 3) m = Math.max(m, q.soup[i]); return m; };
    assert.ok(Math.abs(t(13).dims.height - 10 * front * 0.85) < 1e-6 && Math.abs(t(13).dims.md - 7.5 * front) < 1e-6, 'korter, niet smaller'); assert.ok(top(t(13)) < top(t(11))); assert.ok(Math.abs(t(14).dims.md - 7 * back) < 1e-6);
  });
});

// ---------- v94: de maat van de tanden uit het voorbeeld, de kaak en de beethoogte ----------
await blok(async () => {
  const C2 = await import(J + 'canines.js'), T = await import(J + 'tandmaat.js'), B = await import(J + 'biterim.js'), K = await import(J + 'construct.js'), { unionSubtract } = await import(J + 'csg.js'), { archFrame, placeTeeth } = await import(J + 'setup.js'), { toothDimensions } = await import(J + 'teeth.js'), { TriBVH } = await import(J + 'bvh.js'), THREE = await import('three');
  const castOf = soup => { const Q = new TriBVH(soup); return (o, d) => { const t = Q.ray(o[0], o[1], o[2], d[0], d[1], d[2], 1e-6, 1e5); return Number.isFinite(t) ? { point: [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t] } : null; }; };
  const jaw = o => { const { soup } = anatomicJaw(o), info = occlusalAxis(soup), frame = archFrame(autoLandmarks(soup, info), o.jaw, info.axis), cast = castOf(soup), an = A.analyseJaw(cast, frame, {}).an; return { frame, cast, an, crest: A.crestArch(an) }; };
  const world = t => { const m = new THREE.Matrix4().compose(t.position, t.quaternion, new THREE.Vector3(1, 1, 1)), v = new THREE.Vector3(), o = new Float32Array(t.soup.length); for (let i = 0; i < o.length; i += 3) v.set(t.soup[i], t.soup[i + 1], t.soup[i + 2]).applyMatrix4(m).toArray(o, i); return { soup: o, m: m.elements }; };
  const ids = (up, n) => [...Array(n)].flatMap((_, i) => up ? [11 + i, 21 + i] : [41 + i, 31 + i]), flat = (f, p) => [f.X, f.Y, f.N].map(a => a.reduce((s, v, k) => s + v * (p[k] - f.O[k]), 0));
  // een oude prothese: tanden van een bekende maat op de boog van de kaak
  const old = (j, n, scale, h) => { const up = j.frame.jaw === 'upper', L = placeTeeth(ids(up, n), j.frame, { arch: A.setupArch(j.an, { concept: 'gysi', scale, extend: 6 }), scale, occlusalHeight: h }); return { list: L, soup: concat(L.map(t => world(t).soup)) }; };
  const concat = a => { const o = new Float32Array(a.reduce((n, x) => n + x.length, 0)); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };
  await test('v94 oude prothese lezen: aantal tanden, hoektanden binnen 0,7 mm, snijranden en knobbels binnen 0,1 mm (boven 92 en 108 %, onder 97 %)', () => {
    for (const [o, n, scale, h] of [[{ jaw: 'upper', xEnd: 29 }, 7, 0.92, 12], [{ jaw: 'upper', xEnd: 29 }, 6, 1.08, 14], [{ jaw: 'lower' }, 6, 0.97, 11]]) {
      const j = jaw(o), up = o.jaw === 'upper', d = old(j, n, scale, h), rim = B.analyseRim(d.soup, j.frame, j.crest), r = T.readTeeth(d.soup, j.frame, rim, C2.toothWidths(o.jaw)), tag = JSON.stringify([o.jaw, n, scale]); assert.equal(rim.kind, 'teeth', tag); assert.ok(r?.sure, `${tag}: niet te lezen`);
      for (const [k, q] of [['R', up ? 1 : 4], ['L', up ? 2 : 3]]) { assert.equal(r.sides[k].n, n, `${tag}: ${r.sides[k].n} tanden ${k}`); const c = d.list.find(t => t.fdi === q * 10 + 3), p = flat(j.frame, c.position.toArray()), o3 = T.oldPlace(r, k, 3), s = r.ref.project(p[0], p[1]).s - r.sMid; assert.ok(Math.abs(s - o3.s) < 0.7, `${tag}: hoektand ${k} ${(s - o3.s).toFixed(2)} mm ernaast`);
        for (let t = 1; t <= n; t++) { const w = world(d.list.find(x => x.fdi === q * 10 + t)).soup; let top = -Infinity; for (let i = 0; i < w.length; i += 3) top = Math.max(top, flat(j.frame, [w[i], w[i + 1], w[i + 2]])[2]); assert.ok(Math.abs(T.oldPlace(r, k, t).top - top) < 0.1, `${tag}: top ${q}${t} ${(T.oldPlace(r, k, t).top - top).toFixed(2)} mm ernaast`); } }
      assert.equal(T.oldPlace(r, 'R', n + 1), null); const c = T.oldPlace(r, 'L', 4); assert.ok(Math.abs(T.oldHeight(r)(...c.p) - c.top) < 0.05, 'hoogte langs de rij'); assert.ok(Math.abs(r.size - scale) < 0.07, `${tag}: maat ${r.size}`);
      // vlak gesleten (alles boven het occlusievlak − 1 mm eraf): lijkt op een wal, maar de tanden zijn nog te zien; een echte wal niet
      const f = j.frame, flatTop = Float32Array.from(d.soup); for (let i = 0; i < flatTop.length; i += 3) { const p = flat(f, [flatTop[i], flatTop[i + 1], flatTop[i + 2]]), e = p[2] - (rim.plane.a + rim.plane.bx * p[0] + rim.plane.by * p[1] - 1); if (e > 0) for (let k = 0; k < 3; k++) flatTop[i + k] -= f.N[k] * e; }
      const w = B.analyseRim(flatTop, f, j.crest), t = w.kind === 'rim' ? T.wornTeeth(flatTop, f, w, C2.toothWidths(o.jaw)) : T.readTeeth(flatTop, f, w, C2.toothWidths(o.jaw)); assert.ok(t?.sure, `${tag}: versleten tanden niet herkend (${w.kind})`); for (const k of ['R', 'L']) assert.ok(Math.abs(t.canine[k].s - r.canine[k].s) < 0.9, `${tag}: versleten, hoektand ${k} ${(t.canine[k].s - r.canine[k].s).toFixed(2)} mm`);
    }
    const j = jaw({ jaw: 'upper' }), wax = K.biteRim(j.frame, { width: 8, anteriorWidth: 5, height: 12, embed: 3, arch: A.setupArch(j.an, { concept: 'gysi', extend: 0 }) }); assert.equal(T.wornTeeth(wax, j.frame, B.analyseRim(wax, j.frame, j.crest), C2.toothWidths('upper')), null, 'een wal is geen prothese');
  });
  await test('v94 lijnen op de beetwal: groeven gesloten, na het scannen teruggelezen binnen 0,35 mm; een tweede lijn van de tandarts gaat voor; zonder lijnen niets verzonnen', async () => {
    for (const o of [{ jaw: 'upper' }, { jaw: 'lower' }]) {
      const j = jaw(o), can = C2.canineAnalysis(j.cast, j.an), arch = A.setupArch(j.an, { concept: 'gysi', extend: 0 }), sides = C2.archSides(can.arch), geo = { width: 8, anteriorWidth: 5, height: 13, embed: 3, arch }, plain = K.biteRim(j.frame, geo);
      const near = xy => { let t = 0, d = Infinity; for (let i = 0; i <= 2000; i++) { const u = -1 + i / 1000, p = arch(u), e = Math.hypot(p[0] - xy[0], p[1] - xy[1]); if (e < d) { d = e; t = u; } } return t; }, at = (k, d = 0) => sides.at(k === 'R' ? -1 : 1, can.points[k].s + d), cut = async (soup, list) => { const G = K.rimGrooves(j.frame, list.map(xy => ({ t: near(xy), from: 4 })), geo); assert.equal(G.length, list.length); for (const g of G) { const q = quality(weld(g, 1e-6)); assert.ok(q.watertight && q.volume > 0, 'groef is een gesloten prisma'); } const r = await unionSubtract([soup], G), q = quality(weld(r, 1e-6)); assert.ok(q.watertight && q.components === 1, 'wal met lijnen gesloten'); return r; };
      const read = soup => { const rim = B.analyseRim(soup, j.frame, j.crest); assert.equal(rim.kind, 'rim', rim.reason); const along = q => rim.ref.project(q[0], q[1]).s - rim.ref.sMid; return { along, r: T.rimLines(soup, j.frame, rim, { reach: C2.canineReach(can.widths), own: { mid: along([0, can.arch(0)[1]]), R: along(at('R')), L: along(at('L')) } }) }; };
      const none = read(plain).r; assert.ok(!none.mid && !none.R && !none.L && !none.smile, `${o.jaw}: lijn verzonnen`);
      const one = await cut(plain, [[0, can.arch(0)[1]], at('R'), at('L')]), a = read(one); for (const [k, q] of [['mid', [0, can.arch(0)[1]]], ['R', at('R')], ['L', at('L')]]) assert.ok(a.r[k] && Math.abs(a.r[k].s - a.along(q)) < 0.35, `${o.jaw} ${k}: ${a.r[k] ? (a.r[k].s - a.along(q)).toFixed(2) + ' mm' : 'niet gevonden'}`);
      const two = read(await cut(one, [at('R', 2.4), at('L', 2.4)])); for (const k of ['R', 'L']) assert.ok(Math.abs(two.r[k].s - two.along(at(k, 2.4))) < 0.7, `${o.jaw} ${k}: de lijn van de tandarts telt niet (${(two.r[k].s - two.along(at(k, 2.4))).toFixed(2)} mm)`);
    }
    assert.equal(K.rimGrooves(jaw({ jaw: 'upper' }).frame, [{ t: 0, from: 9 }], { height: 10 }).length, 0, 'te kort voor een lijn');
  });
  await test('v94 hoektanden van het voorbeeld gaan voor op papil en wangbandje, een zelf gezet punt gaat daar weer voor; één lijn wordt gespiegeld', () => {
    const j = jaw({ jaw: 'upper' }), c = C2.canineAnalysis(j.cast, j.an), S = C2.archSides(c.arch), at = (k, s) => S.at(k === 'R' ? -1 : 1, s), g = C2.canineAnalysis(j.cast, j.an, { given: { source: 'lijnen', R: at('R', 20), L: at('L', 21), arch: c.arch } });
    assert.equal(g.source, 'lijnen'); assert.ok(g.sure && Math.abs(g.points.R.s - 20) < 0.05 && Math.abs(g.points.L.s - 21) < 0.05 && Math.abs(g.reach - 20.5) < 0.05); const m = C2.canineAnalysis(j.cast, j.an, { given: { source: 'lijnen', R: at('R', 20), L: null } }); assert.ok(Math.abs(m.points.L.s - 20) < 0.05, 'gespiegeld');
    const e = C2.canineAnalysis(j.cast, j.an, { given: { source: 'lijnen', R: null, L: null, arch: c.arch } }); assert.equal(e.source, 'papil'); const far = C2.canineAnalysis(j.cast, j.an, { given: { source: 'prothese', R: at('R', 4), L: at('L', 4) } }); assert.equal(far.source, 'papil', 'een onmogelijke plek telt niet');
    const p = c.points.R.p.map((v, i) => v + (i === 0 ? -1 : 0)), h = C2.canineAnalysis(j.cast, j.an, { given: { source: 'lijnen', R: at('R', 20), L: at('L', 20) }, hand: { R: p } }); assert.equal(h.source, 'hand'); assert.deepEqual(h.points.R.p, p); assert.ok(C2.fixedCanines(g) && C2.fixedCanines(h) && !C2.fixedCanines(c));
    // vaste hoektanden: de maat mag verder van het gemiddelde, en eerst worden de zijtanden kleiner
    const w = C2.toothWidths('upper'), fit = { avail: [60, 60], omit7: false }, wide = source => C2.fitToCanines({ sure: true, source, reach: C2.canineReach(w, 1.17), widths: w }, fit); assert.ok(Math.abs(wide('lijnen').front - 1.17) < 1e-6 && Math.abs(wide('papil').front - 1.14) < 1e-6); const tight = C2.fitToCanines({ sure: true, source: 'lijnen', reach: C2.canineReach(w, 1.05), widths: w }, { avail: [43.5, 43.5], omit7: true }); assert.ok(tight.front > 1.03 && tight.back < 0.9 && tight.back >= 0.82, JSON.stringify(tight));
  });
  await test('v94 lengte uit de beethoogte: kort als er weinig plaats is, natuurlijk als het past, hooguit 10 % langer; lachlijn en eigen lengte tellen mee; voortanden onderling hooguit 6 %', () => {
    const j = jaw({ jaw: 'upper' }), F = j.frame, P = (x, y) => [0, 1, 2].map(k => F.O[k] + F.X[k] * x + F.Y[k] * y), q = [P(-60, -60), P(60, -60), P(60, 80), P(-60, 80)], ground = Float32Array.from([...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]]), arch = A.setupArch(j.an, { concept: 'gysi', extend: 6 }), height = t => toothDimensions(10 + t, 1).height, len = [];
    for (const h of [8.5, 12.6, 18]) { const L = placeTeeth(ids(true, 6), F, { arch, occlusalHeight: h }).map(t => ({ fdi: t.fdi, soup: t.soup, m: world(t).m })), room = T.crownRoom(L, ground, F, { floor: 1.15, over: 1 }), c = T.chooseHeights(room, { upper: true, height }); len.push(c.k.get(1) * height(1)); assert.equal(room.size, 12); for (const a of [1, 2, 3]) for (const b of [1, 2, 3]) assert.ok(Math.abs(c.k.get(a) - c.k.get(b)) < 0.0601, `${h}: voortanden schelen ${(c.k.get(a) - c.k.get(b)).toFixed(3)}`); for (const [t, k] of c.k) { assert.ok(k >= 0.75 - 1e-9 && k <= 1.1 + 1e-9, `${h}: ${t} × ${k}`); const own = Math.min(room.get(10 + t).k, room.get(20 + t).k); assert.ok(k <= Math.max(0.75, own) + 1e-6, `${h}: ${t} past niet (${k.toFixed(2)} > ${own.toFixed(2)})`); } }
    assert.ok(len[0] < 0.9 * height(1) && Math.abs(len[1] - height(1)) < 0.6 && len[2] > 1.05 * height(1) && len[2] <= 1.1 * height(1) + 1e-6, `lengtes ${len.map(v => v.toFixed(2)).join(' ')}`);
    const wide = new Map(ids(true, 6).map(f => [f, { k: 1.35, room: 3 }])), central = o => T.chooseHeights(wide, { upper: true, height, ...o }).k.get(1) * height(1); assert.ok(Math.abs(central({ smile: 9.5 }) - 10) < 0.05, `lachlijn: ${central({ smile: 9.5 })}`); assert.ok(Math.abs(central({ manual: 0.9 }) / central({}) - 0.9) < 0.01, 'eigen lengte'); assert.ok(central({ size: { front: 1.18, back: 1 } }) * 1.18 < 12.81, 'nooit langer dan de langste tanden die er zijn');
    assert.deepEqual([0.8, 1, 1.05, 2].map(v => +T.lengthFor(v).toFixed(3)), [0.8, 1, 1, 1.1]);
  });
  await test('v94 beethoogte op een wal: hoger of lager zonder dat boog of helling verandert; voortanden en zijtanden met een eigen maat', () => {
    const j = jaw({ jaw: 'upper' }), arch = A.setupArch(j.an, { concept: 'gysi', extend: 0 }), rim = B.analyseRim(K.biteRim(j.frame, { width: 8, anteriorWidth: 5, height: 12, embed: 3, arch }), j.frame, j.crest), a = B.rimPlan(rim, { jaw: 'upper' }), b = B.rimPlan(rim, { jaw: 'upper', raise: 1.5 }), c = B.rimPlan(rim, { jaw: 'upper', scale: f => f % 10 <= 3 ? 1.15 : 0.9 });
    for (const t of [-0.8, -0.3, 0, 0.5]) { const p = a.arch(t), q = b.arch(t); assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-9); assert.ok(Math.abs(b.heightAt(...p) - a.heightAt(...p) - 1.5) < 1e-9 && Math.abs(b.rule.at(0, 1, p) - a.rule.at(0, 1, p) - 1.5) < 1e-9); } assert.ok(Math.abs(b.rule.front - a.rule.front - 1.5) < 1e-9);
    const w = C2.toothWidths('upper'); assert.ok(Math.abs(c.sCan - (w[0] + w[1] + w[2] / 2) * 1.15) < 1e-6 && Math.abs(c.sPre - (w[0] + w[1] + w[2]) * 1.15 - w[3] / 2 * 0.9) < 1e-6);
  });
  await test('v94 voorbeeld in een andere stand: binnen 0,05 mm terug op de kaak (gedraaid, ondersteboven, ruis); ligt het al goed dan blijft het liggen; een wal zonder binnenkant of de andere kaak past niet', async () => {
    const { fitOnJaw } = await import(J + 'passen.js'), { trimByOutline } = await import(J + 'trim.js'), v = new THREE.Vector3(), move = (s, m) => { const o = new Float32Array(s.length); for (let i = 0; i < s.length; i += 3) v.set(s[i], s[i + 1], s[i + 2]).applyMatrix4(m).toArray(o, i); return o; }, rough = (s, a) => s.map((x, i) => x + a * Math.sin(Math.round(x * 997) + Math.round(s[i - i % 3] * 313) + i % 3)), made = {};
    for (const o of [{ jaw: 'upper' }, { jaw: 'lower' }]) { const { soup } = anatomicJaw(o), j = jaw(o), out = A.proposeOutline(j.cast, j.an, 'basis'), under = trimByOutline(soup, out.points, j.frame.N).soup, arch = A.setupArch(j.an, { concept: 'gysi', extend: 0 }), rim = K.biteRim(j.frame, { width: 8, anteriorWidth: 5, height: 13, embed: 0, arch }); made[o.jaw] = { under, rim, ex: concat([shell(under, { gap: 0, wall: 2 }), rim]) }; }
    for (const o of ['upper', 'lower']) { const { under, ex } = made[o], still = fitOnJaw(ex, under); assert.ok(still.same && still.moved === 0 && still.cover > 0.95, `${o}: lag al goed (${still?.cover})`);
      for (const [ax, ang, t, a] of o === 'upper' ? [[[0, 0, 1], 2.4, [30, -20, 15], 0], [[1, 0.2, 0], Math.PI, [0, 5, -40], 0.05]] : [[[0.3, 1, 0.4], 0.9, [-60, 10, 5], 0]]) { const T0 = new THREE.Matrix4().makeTranslation(...t).multiply(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(...ax).normalize(), ang)), r = fitOnJaw(move(a ? rough(ex, a) : ex, T0), under); assert.ok(r && !r.same, `${o} ${JSON.stringify([ax, ang])}: niet gepast`); const back = move(move(ex, T0), r.M); let m = 0; for (let i = 0; i < ex.length; i += 90) m = Math.max(m, Math.hypot(back[i] - ex[i], back[i + 1] - ex[i + 1], back[i + 2] - ex[i + 2])); assert.ok(m < 0.05, `${o} ${JSON.stringify([ax, ang, a])}: ${m.toFixed(3)} mm ernaast`); }
    }
    assert.equal(fitOnJaw(made.upper.rim, made.upper.under), null, 'een losse wal heeft geen binnenkant'); assert.equal(fitOnJaw(made.upper.ex, made.lower.under), null, 'bovenprothese op de onderkaak');
  });
  await test('v94 oude opstelling overnemen per tand: staat elke tand al op zijn plek, dan kantelt de rij niet meer', async () => {
    const { fitToReference } = await import(J + 'copysetup.js'), j = jaw({ jaw: 'upper', xEnd: 29 }), d = old(j, 6, 1, 12), N = new THREE.Vector3(...j.frame.N), items = d.list.map((t, i) => ({ fdi: t.fdi, soup: t.soup, M: new THREE.Matrix4().compose(t.position.clone().addScaledVector(N, i % 2 ? 0.3 : -0.3), t.quaternion, new THREE.Vector3(1, 1, 1)) })), r = fitToReference(items, d.soup, { whole: false });
    assert.equal(r.global.moved, 0); items.forEach((it, i) => { const e = new THREE.Vector3().setFromMatrixPosition(it.M).distanceTo(d.list[i].position); assert.ok(e < 0.15, `${it.fdi}: ${e.toFixed(2)} mm ernaast`); });
  });
});

// ---------- v95: scannen met alleen een film (zonder laser) ----------
await blok(async () => {
  const { pyramid, klt, Mal } = await import(J + 'scan/volgen.js'); const { bundle, rms, similar, centre } = await import(J + 'scan/standen.js'); const { Film, roiFrom } = await import(J + 'scan/film.js'), { keur } = await import(J + 'scan/keuring.js'); const { Diepte } = await import(J + 'scan/diepte.js');
  const { FilmSim } = await import('./filmsim.mjs'); const { TriBVH } = await import(J + 'bvh.js'); const { rodrigues, mul } = await import(J + 'scan/camera.js');
  const rnd = (s => () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; })(77);
  const mids = s => { const o = []; for (let i = 0; i < s.length; i += 9) o.push([0, 1, 2].map(k => (s[i + k] + s[i + 3 + k] + s[i + 6 + k]) / 3)); return o; };
  const pct = (e, x) => { const a = [...e].sort((p, q) => p - q); return a[Math.floor(x * (a.length - 1))]; };
  const run = S => { const F = new Film(); for (let i = 0; i < S.n; i++) F.add(S.frame(i), S.w, S.h, i / 10); const r = F.solve({}), { seeds, jobs } = F.plan(), maps = jobs.map(j => { const D = new Diepte({ K: F.K, cams: F.cams, frames: F.keys, size: F.size, roi: F.roi, step: F.raster, ...j }); D.grow(seeds); D.widen(); D.trim(); return { ...j, gw: D.gw, gh: D.gh, h: D.h, hs: D.hs, ht: D.ht, info: D.info }; }); return { F, r, m: F.build(maps) }; };
  await test('v95 volgen: een stukje beeld teruggevonden op 0,08 pixel, ook gedraaid (6°), gezoomd, lichter en met minder contrast', () => {
    const w = 400, h = 400, A = new Uint8Array(w * h), B = new Uint8Array(w * h), blob = []; for (let i = 0; i < 900; i++) blob.push([rnd() * w, rnd() * h, 1.5 + 4 * rnd(), rnd() < 0.5 ? -1 : 1]);
    const at = (x, y) => { let v = 128; for (const [a, b, r, s] of blob) { const d = ((x - a) ** 2 + (y - b) ** 2) / (r * r); if (d < 9) v += s * 60 * Math.exp(-d); } return v; };
    const ang = 0.1, sc = 1.03, c = Math.cos(ang) * sc, s = Math.sin(ang) * sc, t = [9.3, -6.7], cx = 200, cy = 200; // B(p) = A(M⁻¹(p − c − t) + c)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { A[y * w + x] = Math.max(0, Math.min(255, Math.round(at(x, y)))); const u = x - cx - t[0], v = y - cy - t[1], D = c * c + s * s, ax = (c * u + s * v) / D + cx, ay = (-s * u + c * v) / D + cy; B[y * w + x] = Math.max(0, Math.min(255, Math.round(30 + 0.8 * at(ax, ay)))); }
    const PA = pyramid(A, w, h, 4), PB = pyramid(B, w, h, 4); let worst = 0;
    for (const [x, y] of [[170, 180], [230, 210], [200, 160], [185, 235]]) { const ex = c * (x - cx) - s * (y - cy) + cx + t[0], ey = s * (x - cx) + c * (y - cy) + cy + t[1], q = klt(PA, PB, x, y, x + 5, y - 5, { M: [c, -s, s, c], top: 3 }); assert.ok(q && Math.hypot(q.x - ex, q.y - ey) < 0.6, `klt ${q?.x}, ${q?.y} ≠ ${ex}, ${ey}`); const M = new Mal(PA, x, y, { r: 10 }), p = [q.x, q.y, 1, 0, 0, 1], n = M.find(PB, p); assert.ok(n > 0.95, `gelijkenis ${n}`); worst = Math.max(worst, Math.hypot(p[0] - ex, p[1] - ey)); assert.ok(Math.abs(p[2] - c) < 0.04 && Math.abs(p[4] - s) < 0.04, `vervorming ${p.slice(2)}`); }
    assert.ok(worst < 0.08, `${worst.toFixed(3)} pixel ernaast`);
  });
  await test('v95 standen: camera’s, brandpunt en punten uit gevolgde punten; 2 % verkeerde punten tellen niet mee', () => {
    const N = 16, K = { f: 1700, cx: 539.5, cy: 959.5, k1: 0.01 }, pts = Array.from({ length: 500 }, () => { const r = 30 * Math.sqrt(rnd()), a = 2 * Math.PI * rnd(); return [r * Math.cos(a), r * Math.sin(a), 12 - r * r / 90 + 2 * rnd()]; }), cams = [];
    for (let i = 0; i < N; i++) { const az = -1.2 + 1.4 * i / (N - 1), el = 1.0 + 0.1 * Math.sin(i), C = [200 * Math.cos(el) * Math.cos(az), 200 * Math.cos(el) * Math.sin(az), 200 * Math.sin(el)], z = C.map(v => -v / 200), x0 = [z[1], -z[0], 0], l = Math.hypot(...x0), x = x0.map(v => v / l), y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]], R = [...x, ...y, ...z]; cams.push({ R, t: [0, 1, 2].map(k => -(R[k * 3] * C[0] + R[k * 3 + 1] * C[1] + R[k * 3 + 2] * C[2])) }); }
    const see = (c, X) => { const { R, t } = c, a = R[0] * X[0] + R[1] * X[1] + R[2] * X[2] + t[0], b = R[3] * X[0] + R[4] * X[1] + R[5] * X[2] + t[1], z = R[6] * X[0] + R[7] * X[1] + R[8] * X[2] + t[2], u = a / z, v = b / z, d = 1 + K.k1 * (u * u + v * v); return [K.cx + K.f * u * d, K.cy + K.f * v * d]; };
    const F = new Film(); F.size = [1080, 1920]; F.keys = cams.map(() => ({ sharp: 1 })); F.tracks = pts.map(X => { const T = { f: [], u: [], v: [] }; cams.forEach((c, i) => { let [u, v] = see(c, X); u += 0.15 * (rnd() + rnd() - 1); v += 0.15 * (rnd() + rnd() - 1); if (rnd() < 0.02) u += 25; T.f.push(i); T.u.push(u); T.v.push(v); }); return T; });
    const a = F.place({ f: 0.85 }); assert.equal(F.cams.filter(Boolean).length, N); assert.ok(a.med < 0.15, `fout ${a.med}`); assert.ok(Math.abs(F.K.f / K.f - 1) < 0.005, `brandpunt ${F.K.f.toFixed(1)} ≠ ${K.f}`);
    const S = similar(F.cams.map(centre), cams.map(centre)), e = Math.max(...S.err); assert.ok(e < 0.4, `camera tot ${e.toFixed(3)} mm naast de echte plek`);
  });
  await test('v95 film met scanblad (nagebootst): elk beeld geplaatst, maat uit het blad, kaakvorm binnen 0,2 mm (mediaan)', () => {
    const S = new FilmSim({ w: 540, h: 960, frames: 40, ss: 1, blur: 0.6 }), { r, m } = run(S), B = new TriBVH(m.soup);
    assert.ok(r.sheet && r.placed >= r.keys - 1, JSON.stringify(r)); assert.ok(m.metric && m.gaps < 0.05, `gaten ${m.gaps}`); const e = mids(S.model.tissue).map(p => B.closest(...p)); assert.ok(pct(e, 0.5) < 0.2 && pct(e, 0.9) < 0.8, `afwijking ${pct(e, 0.5).toFixed(3)} / ${pct(e, 0.9).toFixed(3)} mm`);
  });
  await test('v95 film zonder scanblad: de tafel valt weg, het model staat rechtop; de maat volgt uit één afstand', () => {
    const S = new FilmSim({ w: 540, h: 960, frames: 40, ss: 1, blur: 0.6, sheet: false }), { r, m, F } = run(S); assert.ok(!r.sheet && !m.metric && m.table, JSON.stringify({ ...r, table: m.table }));
    const s = m.soup; let lo = Infinity, hi = -Infinity, flat = 0, n = s.length / 9; for (let i = 2; i < s.length; i += 3) { lo = Math.min(lo, s[i]); hi = Math.max(hi, s[i]); } for (let i = 0; i < s.length; i += 9) { if (Math.max(s[i + 2], s[i + 5], s[i + 8]) < lo + 1) flat++; } assert.ok(hi - lo > 12 && hi - lo < 40, `hoogte ${(hi - lo).toFixed(1)}`); assert.ok(flat < 0.12 * n, `onderste mm: ${(100 * flat / n).toFixed(0)} % (tafel?)`);
    assert.ok(roiFrom({ blad: 56 })([0, 0, 5]) && !roiFrom({ blad: 56 })([0, 0, 0.2]) && roiFrom({ tafel: { n: [0, 0, 1], d: 0 } })([3, 3, 4]) && !roiFrom({ tafel: { n: [0, 0, 1], d: 0 } })([3, 3, 0.5]));
  });
  await test('v96 film keuren: goed gaat door; te glad, te kort, te licht, te donker, bewogen en een halve ronde krijgen elk hun eigen melding', () => {
    const O = { w: 540, h: 960, frames: 40, ss: 1 }, read = (S, change = g => g) => { const F = new Film(); for (let i = 0; i < S.n; i++) F.add(change(S.frame(i), i), S.w, S.h, i / 10); return keur(F); }, good = new FilmSim(O), all = Array.from({ length: O.frames }, (_, i) => good.frame(i)), from = change => read({ ...O, n: O.frames, frame: i => all[i] }, change);
    const a = from(); assert.ok(a.oordeel !== 'slecht' && !a.punten.some(p => p !== 'klein'), JSON.stringify(a)); assert.equal(a.maten.rond, 360); assert.ok(a.maten.mm > 3.4 && a.maten.mm < 4.6 && a.punten.includes('klein'), `op dit kleine formaat hoort ‘klein in beeld’ erbij: ${JSON.stringify(a)}`);
    const b = read(new FilmSim({ ...O, surf: 'glad', bump: 0, noise: 5 })); assert.ok(b.oordeel === 'slecht' && b.punten[0] === 'glad', 'glad: ' + JSON.stringify(b));
    assert.equal(from(g => g.map(v => Math.min(255, v * 1.45))).punten.includes('wit'), true, 'te licht'); assert.ok(from(g => g.map(v => v * 0.2)).punten.includes('donker'), 'te donker');
    const smear = (g, i) => { if (i % 2) return g; const o = new Uint8Array(g.length), n = 19; for (let y = 0; y < O.h; y++) { let s = 0; for (let x = 0; x < O.w; x++) { s += g[y * O.w + x] - (x >= n ? g[y * O.w + x - n] : 0); o[y * O.w + x] = s / Math.min(n, x + 1); } } return o; }; assert.ok(from(smear).punten.includes('wazig'), 'bewogen');
    const h = read(new FilmSim({ ...O, turns: 0.45, frames: 24 })); assert.ok(h.oordeel !== 'slecht' && h.punten.includes('rond') && Math.abs(h.maten.rond - 162) < 12, 'halve ronde: ' + JSON.stringify(h));
    const still = new Film(); for (let i = 0; i < 20; i++) still.add(all[0], O.w, O.h, i / 10); assert.deepEqual(keur(still).punten, ['kort'], 'stilstaand'); assert.deepEqual(keur(new Film()).punten, ['kort'], 'niets gelezen');
  });
  await test('v95 stilstaande film of een te glad model: een duidelijke melding en niets verzonnen', () => {
    const S = new FilmSim({ w: 540, h: 960, frames: 20, ss: 1 }), one = S.frame(3), F = new Film(); for (let i = 0; i < 20; i++) F.add(one, S.w, S.h, i / 10); assert.throws(() => F.solve({}), /^Error: Te weinig/);
    const G = new FilmSim({ w: 540, h: 960, frames: 30, ss: 1, surf: 'glad', bump: 0, sheet: false }); let msg = null, m = null; try { m = run(G).m; } catch (e) { msg = e.message; } assert.ok(msg ? /^(Te weinig|Er is te weinig)/.test(msg) : m.soup.length / 9 < 60000, msg ?? `${m.soup.length / 9} driehoeken op een glad model`);
  });
});
await test('v98 rafelige scan: een flard dwars door het oppervlak gaat eruit, het gat gaat dicht en de rand wordt aangevuld zonder kruisen', async () => {
  const { cutCrossings, extendBorderSafe } = await import('../js/kruisingen.js'), { tidyBorder } = await import('../js/border.js'), { selfIntersections, repairSelfIntersections } = await import('../js/meshcheck.js'), { weld, boundaryLoops, quality } = await import('../js/mesh.js');
  const pairs = s => selfIntersections(weld(s, 1e-6)).pairs, H = (x, y) => 2 * Math.cos(x / 12) + 0.6 * Math.sin(y / 5), strip = (nx, ny, f) => { const o = []; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const a = f(i, j), b = f(i + 1, j), c = f(i + 1, j + 1), d = f(i, j + 1); o.push(...a, ...b, ...c, ...a, ...c, ...d); } return o; };
  // veld van 40 × 24 mm met aan de rand y = 0 een tong van 5 mm breed die omkrult en door het veld heen terugkomt
  const field = strip(100, 60, (i, j) => { const x = -20 + 0.4 * i, y = 0.4 * j; return [x, y, H(x, y)]; });
  const flap = strip(12, 40, (i, j) => { const x = -2.4 + 0.4 * i, a = j / 40 * Math.PI * 1.35, r = 2.2; return [x, j ? -r * Math.sin(a) * 1.0 : 0, H(x, 0) + (j ? r * (1 - Math.cos(a)) - 0.0 : 0)]; }).map((v, k) => v);
  for (let k = 1; k < flap.length; k += 3) if (flap[k] > 0) flap[k + 1] -= 4.2 * Math.min(1, flap[k]); // het eind duikt door het veld
  const down = []; for (let i = 0; i < flap.length; i += 9) down.push(...flap.slice(i, i + 3), ...flap.slice(i + 6, i + 9), ...flap.slice(i + 3, i + 6));
  const raw = Float32Array.from([...field, ...down]), clean = Float32Array.from(field); assert.ok(pairs(raw) > 0, 'de flard kruist het veld');
  const same = cutCrossings(clean); assert.equal(same.soup, clean, 'een gave scan blijft precies dezelfde'); assert.equal(same.report.pairs, 0);
  const c = cutCrossings(raw); assert.equal(c.report.left, 0); assert.ok(c.report.spots.length > 0); assert.equal(pairs(c.soup), 0);
  const t = tidyBorder(c.soup, { fringe: 1.5, notchWidth: 10, ragged: c.report.spots }), m = weld(t.soup, 1e-5); assert.equal(boundaryLoops(m).loops.length, 1, 'één rand, geen gaten'); assert.equal(pairs(t.soup), 0);
  let area = 0; for (let i = 0; i < t.soup.length; i += 9) area += Math.abs((t.soup[i + 3] - t.soup[i]) * (t.soup[i + 7] - t.soup[i + 1]) - (t.soup[i + 6] - t.soup[i]) * (t.soup[i + 4] - t.soup[i + 1])) / 2; assert.ok(area > 0.94 * 960, `het gave veld blijft staan (${area.toFixed(0)} van 960 mm²)`);
  const e = extendBorderSafe(t.soup, { length: 6, down: [0, 0, 1] }); assert.equal(e.report.crossing, 0); assert.ok(e.report.added > 500);
  // plek voor plek herstellen: een doos met een deukje dat door de onderkant steekt
  const N = 24, L = 12, g = (i, j, z) => [i * L / N, j * L / N, z], box = []; for (const [z, up] of [[0, false], [0.6, true]]) for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const q = [g(i, j, z), g(i + 1, j, z), g(i + 1, j + 1, z), g(i, j + 1, z)]; if (up && i > 8 && i < 12 && j > 8 && j < 12) q.forEach(p => { const u = Math.round(p[0] * N / L), v = Math.round(p[1] * N / L); if (u === 10 && v === 10) { p[0] += 0.13; p[1] += 0.07; p[2] = -0.3; } }); up ? box.push(...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]) : box.push(...q[0], ...q[2], ...q[1], ...q[0], ...q[3], ...q[2]); }
  for (let i = 0; i < N; i++) for (const [a, b] of [[g(i, 0, 0), g(i + 1, 0, 0)], [g(N, i, 0), g(N, i + 1, 0)], [g(N - i, N, 0), g(N - i - 1, N, 0)], [g(0, N - i, 0), g(0, N - i - 1, 0)]]) { const A = [a[0], a[1], 0.6], B = [b[0], b[1], 0.6]; box.push(...a, ...b, ...B, ...a, ...B, ...A); }
  const B = Float32Array.from(box); assert.ok(pairs(B) > 0); const r = repairSelfIntersections(B); assert.equal(pairs(r.soup), 0); const q = quality(weld(r.soup, 1e-6)); assert.ok(!q.open && !q.nonManifold && q.components === 1, 'gesloten en één deel');
});
await test('v101 één plat driehoekje laat geen heel onderdeel wegvallen, en een dubbelgeslagen vulling wordt herkend', async () => {
  const { toManifold } = await import(J + 'csg.js'), { foldLength } = await import(J + 'border.js'), { extendBorder } = await import(J + 'prep.js');
  // doos van 10 mm; op één ribbe een extra punt aan één kant, aan de andere kant gesloten met een plat driehoekje (oppervlak 0)
  const v = (x, y, z) => [x * 10, y * 10, z * 10], quad = (a, b, c, d) => [...a, ...b, ...c, ...a, ...c, ...d], m = [5, 0, 10];
  const box = Float32Array.from([...quad(v(0, 0, 0), v(0, 1, 0), v(1, 1, 0), v(1, 0, 0)), ...quad(v(0, 1, 0), v(0, 1, 1), v(1, 1, 1), v(1, 1, 0)), ...quad(v(0, 0, 0), v(0, 0, 1), v(0, 1, 1), v(0, 1, 0)), ...quad(v(1, 0, 0), v(1, 1, 0), v(1, 1, 1), v(1, 0, 1)),
    ...quad(v(0, 0, 0), v(1, 0, 0), v(1, 0, 1), v(0, 0, 1)), ...v(0, 0, 1), ...m, ...v(0, 1, 1), ...m, ...v(1, 0, 1), ...v(0, 1, 1), ...v(1, 0, 1), ...v(1, 1, 1), ...v(0, 1, 1), ...v(0, 0, 1), ...v(1, 0, 1), ...m]);
  const q = quality(weld(box, 1e-6)); assert.ok(!q.open && !q.nonManifold, 'de proefdoos is gesloten'); const man = await toManifold(box); assert.ok(Math.abs(man.volume() - 1000) < 0.01); man.delete();
  // vlak van twee driehoeken + een lap die eraan vastzit: ernaast (goed) of teruggeslagen (fout)
  const pos = [0, 0, 0, 2, 0, 0, 2, 2, 0, 0, 2, 0], idx = [0, 1, 2, 0, 2, 3]; assert.equal(foldLength([...pos, 4, 1, 0.3], [...idx, 1, 4, 2], 6), 0); assert.ok(Math.abs(foldLength([...pos, 0.5, 1, 0.3], [...idx, 1, 4, 2], 6) - 2) < 1e-6);
  const flat = Float32Array.from([0, 0, 0, 20, 0, 0, 20, 20, 0, 0, 0, 0, 20, 20, 0, 0, 20, 0]); assert.equal(extendBorder(flat, { scale: [0.05, 0.05, 0.05, 0.05] }).report.added, 0, 'bijna niets aanvullen: dan niets'); assert.ok(extendBorder(flat, {}).report.added > 0);
});
await test('v102 brede inham dicht als ontworpen stuk, ook met een rafelige wand; tongzijde en gewone rand blijven', async () => {
  const { tidyBorder } = await import(J + 'border.js'), { boundaryLoops, edgeMap } = await import(J + 'mesh.js');
  // golvend vlak van 60 × 40 mm (0,5 mm raster) met aan de voorkant een inham van 11 mm breed en 9 mm diep, wand in trapjes
  const z = (x, y) => 0.6 * Math.sin(x / 9) + 0.02 * y * y / 10, sheet = hole => { const o = []; for (let x = -30; x < 30; x += 0.5) for (let y = 0; y < 40; y += 0.5) { if (hole(x + 0.25, y + 0.25)) continue; const p = (a, b) => [a, b, z(a, b)]; o.push(...p(x, y), ...p(x + 0.5, y), ...p(x + 0.5, y + 0.5), ...p(x, y), ...p(x + 0.5, y + 0.5), ...p(x, y + 0.5)); } return Float32Array.from(o); };
  const soup = sheet((x, y) => y > 31 && Math.abs(x) < 5.5 - 0.7 * Math.sin(y * 3)), opt = { fringe: 0, notchWidth: 3, inletWidth: 14, axis: [0, 0, 1], holeSize: 0 };
  const old = tidyBorder(soup, { ...opt, inletWidth: 0 }), r = tidyBorder(soup, opt); assert.equal(old.designedFrom, null); assert.ok(r.report.inlets.length >= 1); assert.ok(r.designedFrom < r.soup.length / 9, 'aangevuld = ontworpen');
  let area = 0, off = 0; for (let t = r.designedFrom * 9; t < r.soup.length; t += 9) { const s = r.soup; area += Math.abs((s[t + 3] - s[t]) * (s[t + 7] - s[t + 1]) - (s[t + 4] - s[t + 1]) * (s[t + 6] - s[t])) / 2; for (let k = 0; k < 9; k += 3) off = Math.max(off, Math.abs(s[t + k + 2] - z(s[t + k], s[t + k + 1]))); }
  assert.ok(area > 85 && area < 130, 'oppervlak ' + area); assert.ok(off < 0.4, 'volgt het vlak: ' + off); const m = weld(r.soup, 1e-5); assert.equal(boundaryLoops(m, edgeMap(m)).loops.length, 1); assert.equal(quality(m).nonManifold, 0);
  assert.equal(tidyBorder(soup, { ...opt, inletSkip: () => true }).report.inlets.length, 0); assert.equal(tidyBorder(sheet(() => false), opt).report.inlets.length, 0);
});
await finish(); process.exit(0);
