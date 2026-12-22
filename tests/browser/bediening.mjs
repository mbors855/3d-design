// v92: de eenvoudige bediening doorlopen zoals iemand met een telefoon of pc dat doet.   node tests/browser/bediening.mjs
// Controleert ook: knoppen groot genoeg voor een vinger, hoofdknop altijd in beeld, niets valt buiten het scherm, en elke
// tekst is vertaald in het Engels en Duits.
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import '../setup.mjs';
import { openPage, runParts, here, REPO } from './venster.mjs';
const { parseSTL } = await import(path.join(REPO, 'js/stl.js')), { weld, quality } = await import(path.join(REPO, 'js/mesh.js')), { anatomicJaw } = await import(path.join(REPO, 'js/demo.js'));
const out = path.join(here, 'out/bediening'); mkdirSync(out, { recursive: true });
if (!['bk_steg_4impl', 't_plaat_los'].every(n => existsSync(path.join(here, `out/cases/${n}.stl`)))) execFileSync(process.execPath, [path.join(here, 'make-cases.mjs')], { stdio: 'ignore' });

// scan als PLY in meters, zoals een scan-app hem bewaart
function plyMeters(soup) {
  const n = soup.length / 9, h = new TextEncoder().encode(`ply\nformat binary_little_endian 1.0\nelement vertex ${n * 3}\nproperty float x\nproperty float y\nproperty float z\nelement face ${n}\nproperty list uchar int vertex_indices\nend_header\n`);
  const b = Buffer.alloc(h.length + n * 36 + n * 13); b.set(h); let o = h.length; for (const v of soup) { b.writeFloatLE(v / 1000, o); o += 4; } for (let t = 0; t < n; t++) { b.writeUInt8(3, o++); for (let k = 0; k < 3; k++) { b.writeInt32LE(t * 3 + k, o); o += 4; } } return b;
}
async function layout(page, name) { // maten van het scherm dat nu open staat
  const r = await page.evaluate(() => {
    const host = document.getElementById('simple'), vis = e => e.checkVisibility({ visibilityProperty: true }), H = innerHeight, W = innerWidth;
    const small = [...host.querySelectorAll('button, a, label.big, .links label, summary')].filter(vis).filter(e => { const b = e.getBoundingClientRect(); return b.height < 40 || b.width < 40; }).map(e => `${e.textContent.trim().slice(0, 30)} ${Math.round(e.getBoundingClientRect().height)} px`);
    const main = [...host.querySelectorAll('.big.primary')].filter(vis).map(e => e.getBoundingClientRect()), wide = [...host.querySelectorAll('*')].filter(vis).filter(e => e.getBoundingClientRect().right > W + 1).map(e => e.className || e.tagName);
    return { small, inView: !main.length || main.some(b => b.top >= 0 && b.bottom <= H + 1), wide, scrollX: document.documentElement.scrollWidth > W + 1 };
  });
  assert.deepEqual(r.small, [], `${name}: te kleine knoppen`); assert.ok(r.inView, `${name}: hoofdknop niet in beeld`); assert.ok(!r.wide.length && !r.scrollX, `${name}: valt buiten beeld: ${r.wide.slice(0, 3)}`);
}
const missing = async page => (await page.evaluate(() => [...(window.ddcadI18nMissing ?? [])])).filter(t => !/^⟨|\.(stl|ply|obj)/i.test(t));
const real = errors => errors.filter(e => !/ERR_|Failed to load resource/.test(e));

await runParts('Bediening', [
  ['telefoon: beetplaat uit een PLY in meters, kaak herkend, aanpassen, bewaren, later verder', async () => {
    const { browser, ctx, page, errors, tap, view } = await openPage();
    try {
      assert.equal(await page.evaluate(() => document.body.classList.contains('simple')), true, 'eenvoudig staat standaard aan'); await layout(page, 'start');
      await tap('[data-work="beetplaat"]');
      await page.setInputFiles('#simple [data-scan]', { name: 'scan-app.ply', mimeType: 'application/octet-stream', buffer: plyMeters(anatomicJaw({ jaw: 'upper', torus: true }).soup) });
      await view('klaarzetten'); await layout(page, 'klaarzetten'); await page.screenshot({ path: `${out}/1_klaarzetten.png` });
      assert.match(await page.locator('#simple').innerText(), /Bovenkaak herkend/); assert.equal(await page.evaluate(() => window.ddcad.S.unitFactor), 1000, 'meters omgerekend');
      await page.fill('[data-code]', 'LAB-7'); await tap('[data-do="maak"]'); await page.waitForTimeout(300); await layout(page, 'bezig');
      await view(['klaar', 'fout']); await page.waitForFunction(() => !window.ddcad.S.checkPending); await layout(page, 'klaar');
      const txt = await page.locator('#simple').innerText(); assert.match(txt, /De beetplaat is klaar/); assert.match(txt, /Dikte 2,0 mm/); assert.match(txt, /LAB-7/); await page.screenshot({ path: `${out}/2_klaar.png` });
      await tap('[data-do="aanpassen"]'); await layout(page, 'aanpassen'); await tap('[data-step-id="beetWall"][data-by="0.5"]'); await tap('[data-step-id="beetWall"][data-by="0.5"]');
      await page.waitForTimeout(900); await page.waitForFunction(() => document.querySelector('[data-do="klaar"]')?.disabled === false, null, { timeout: 60000 }); await tap('[data-do="klaar"]');
      assert.match(await page.locator('#simple').innerText(), /Dikte 3,0 mm/, 'twee tikken = 1 mm dikker');
      const [dl] = await Promise.all([page.waitForEvent('download'), tap('[data-do="delen"]')]); const b = readFileSync(await dl.path()); assert.equal(dl.suggestedFilename(), 'Beetplaat.stl');
      const q = quality(weld(parseSTL(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), 1e-6)); assert.ok(q.open === 0 && q.nonManifold === 0, 'STL gesloten');
      // tabblad weggegooid → opnieuw openen: verder met hetzelfde werkstuk
      await page.waitForTimeout(4600); await page.reload({ waitUntil: 'load' }); await page.waitForSelector('[data-do="verder"]', { timeout: 15000 }); await layout(page, 'start met laatste werkstuk');
      assert.match(await page.locator('.resume').innerText(), /Beetplaat · Bovenkaak · LAB-7/); await tap('[data-do="verder"]'); await view(['klaar', 'fout']);
      assert.match(await page.locator('#simple').innerText(), /De beetplaat is klaar/); assert.match(await page.locator('#simple').innerText(), /Dikte 3,0 mm/); assert.deepEqual(real(errors), []);
    } finally { await browser.close(); }
  }],
  ['telefoon (Duits): lepel over een steg, handvat en rand, alles vertaald', async () => {
    const { browser, page, errors, tap, view } = await openPage({ lang: 'de' });
    try {
      await tap('[data-work="lepel"]'); await page.setInputFiles('#simple [data-scan]', path.join(here, 'out/cases/bk_steg_4impl.stl')); await view('klaarzetten'); await layout(page, 'klaarzetten met steg');
      assert.match(await page.locator('#simple').innerText(), /Steg gefunden/); await tap('[data-do="maak"]'); await view(['klaar', 'fout']); await page.waitForFunction(() => !window.ddcad.S.checkPending);
      assert.match(await page.locator('#simple').innerText(), /Der Löffel ist fertig|Fertig, mit Hinweisen/); await page.screenshot({ path: `${out}/3_lepel_de.png` });
      await tap('[data-do="aanpassen"]'); await tap('[data-do="handvat"]'); await layout(page, 'handvat'); await tap('[data-hp="schuin"]'); await page.waitForTimeout(400); await page.waitForFunction(() => document.getElementById('busy').classList.contains('hide'), null, { timeout: 60000 }); await tap('[data-do="h-klaar"]');
      await tap('[data-do="aanpassen"]'); await tap('[data-do="rand"]'); await page.waitForTimeout(300); await layout(page, 'rand'); await tap('[data-do="r-glad"]'); await page.waitForTimeout(300); await tap('[data-do="r-klaar"]'); await view(['klaar', 'aanpassen']);
      await page.waitForFunction(() => window.ddcad.S.plates.lepel && document.getElementById('busy').classList.contains('hide'), null, { timeout: 60000 }); assert.deepEqual(await missing(page), [], 'zonder Duitse vertaling'); assert.deepEqual(real(errors), []);
    } finally { await browser.close(); }
  }],
  ['telefoon: kaak niet zeker → eerst kiezen; verkeerd bestand → gewone uitleg', async () => {
    const { browser, page, tap, view } = await openPage();
    try {
      const low = anatomicJaw({ jaw: 'lower' }).soup; await page.setInputFiles('#simple [data-scan]', { name: 'scan.ply', mimeType: 'application/octet-stream', buffer: plyMeters(low) }); await view('klaarzetten');
      assert.ok(await page.locator('[data-do="maak"]').isDisabled(), 'maken kan pas na het kiezen van de kaak'); assert.match(await page.locator('#simple').innerText(), /niet zeker te herkennen/);
      await tap('[data-jaw="onder"]'); assert.ok(await page.locator('[data-do="maak"]').isEnabled()); assert.equal(await page.evaluate(() => document.getElementById('jaw').value), 'onder');
      await page.setInputFiles('#simple [data-scan]', { name: 'foto.stl', mimeType: 'application/octet-stream', buffer: Buffer.from('dit is geen scan') }); await page.waitForTimeout(400); assert.match(await page.locator('#toast').innerText(), /geen herkenbare STL/); assert.equal(await page.evaluate(() => document.body.dataset.simple), 'klaarzetten');
    } finally { await browser.close(); }
  }],
  ['pc (Engels): prothese, naar alle instellingen en terug, tanden verslepen, alles vertaald', async () => {
    const { browser, page, errors, tap, view, idle } = await openPage({ mobile: false, lang: 'en' });
    try {
      await tap('[data-work="prothese"]'); await tap('[data-do="demo"]'); await idle(); await tap('[data-do="maak"]'); await view(['klaar', 'fout']); await page.waitForFunction(() => !window.ddcad.S.checkPending); await layout(page, 'prothese klaar');
      assert.match(await page.locator('#simple').innerText(), /The denture is ready|Ready, with points to check/); await page.screenshot({ path: `${out}/4_prothese_en.png` });
      const before = await page.evaluate(() => window.ddcad.S.plates.monoblock.soup.length); await tap('#modeSwitch'); await page.waitForTimeout(300);
      assert.equal(await page.evaluate(() => document.querySelector('.panel.active').dataset.panel), 'basis'); assert.ok(await page.locator('#basisBuild').isVisible()); await page.screenshot({ path: `${out}/5_alles_en.png` });
      await tap('#modeSwitch'); await page.waitForTimeout(300); assert.equal(await page.evaluate(() => document.body.dataset.simple), 'klaar'); assert.equal(await page.evaluate(() => window.ddcad.S.plates.monoblock.soup.length), before, 'zelfde werkstuk');
      await tap('[data-do="aanpassen"]'); await tap('[data-do="tanden"]'); await layout(page, 'tanden'); await tap('[data-sel="group"]'); await tap('[data-do="t-klaar"]'); await view('klaar');
      assert.deepEqual(await missing(page), [], 'zonder Engelse vertaling'); assert.deepEqual(real(errors), []);
    } finally { await browser.close(); }
  }],
  ['telefoon: hoektanden bekijken en met de vinger verslepen, STL in 3D aan het einde, plaatje, nameten; project en oud project weer open', async () => {
    const { browser, page, errors, tap, view, idle } = await openPage();
    try {
      await tap('[data-work="prothese"]'); await tap('[data-do="demo"]'); await view('klaarzetten'); await layout(page, 'klaarzetten prothese'); await tap('[data-do="kaak"]'); await view('kaak'); await layout(page, 'hoektanden'); await page.waitForTimeout(400);
      assert.match(await page.locator('#simple').innerText(), /Papil gevonden[\s\S]*Hoektand tot hoektand 3\d,\d mm/); const can = () => page.evaluate(() => { const c = window.ddcad.S.anatomy.can; return { source: c.source, R: c.points.R.s, L: c.points.L.s }; }), was = await can();
      // de 13 acht mm naar achteren slepen; ernaast slepen draait alleen het beeld
      const at = await page.evaluate(() => { const D = window.ddcad, r = D.viewer.canvas.getBoundingClientRect(), p = D.viewer.projector(), [x, y] = p(...D.S.anatomy.can.points.R.p), [a, b] = p(...D.S.landmarks.R); return [x + r.left, y + r.top, (a - x) * 0.4, (b - y) * 0.4]; }), cdp = await page.context().newCDPSession(page);
      const drag = async (x, y, dx, dy) => { const send = (type, q) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: q ? [{ x: q[0], y: q[1] }] : [] }); await send('touchStart', [x, y]); for (let i = 1; i <= 6; i++) { await send('touchMove', [x + dx * i / 6, y + dy * i / 6]); await page.waitForTimeout(25); } await send('touchEnd'); await page.waitForTimeout(300); };
      await drag(at[0] + 9, at[1] - 7, at[2], at[3]); const moved = await can(); assert.equal(moved.source, 'hand'); assert.ok(moved.R > was.R + 3 && Math.abs(moved.L - was.L) < 0.01, `${was.R} → ${moved.R}`); assert.match(await page.locator('#simple').innerText(), /waar jij ze gezet hebt/); await page.screenshot({ path: `${out}/6_hoektand_versleept.png` });
      await tap('[data-do="k-auto"]'); await idle(); assert.equal((await can()).source, 'papil'); await drag(at[0] + 90, at[1] + 60, 20, 10); assert.equal((await can()).source, 'papil', 'naast de punten slepen verandert niets');
      await tap('[data-do="k-klaar"]'); await view('klaarzetten'); await tap('[data-do="maak"]'); await view(['klaar', 'fout']); await page.waitForFunction(() => !window.ddcad.S.checkPending); await page.waitForTimeout(500); await layout(page, 'klaar met STL in 3D');
      // het bestand zelf in beeld, draaiend; daarna vaste aanzichten en terug naar de kaak
      const info = await page.evaluate(() => ({ solo: window.ddcad.viewer.solo === window.ddcad.viewer.groups.file, ...window.ddcad.endView.info })); assert.ok(info.solo && info.same && info.turning, JSON.stringify(info)); assert.deepEqual(info.names, ['Monoblock.stl']); assert.ok((await page.locator('#simple').innerText()).includes(info.line));
      const fit = await page.evaluate(() => { const S = window.ddcad.S, a = window.ddcad.tools.toothReach(3), c = S.anatomy.can; return { off: [a.R - c.points.R.s, a.L - c.points.L.s], front: S.frontScale, back: S.libScale, checks: S.checkItems.map(i => i.slice(0, 2).join(' ')) }; });
      assert.ok(Math.max(...fit.off.map(Math.abs)) < 2, `hoektanden ${fit.off}`); assert.ok(fit.front > fit.back, 'voortanden eigen maat'); assert.ok(fit.checks.some(t => /^ok Hoektanden op de punten/.test(t)), fit.checks.join(' | ')); await page.screenshot({ path: `${out}/7_stl_in_3d.png` });
      await tap('[data-dir="under"]'); assert.equal(await page.evaluate(() => window.ddcad.endView.info.turning), false, 'stopt bij een aanraking'); await tap('[data-fv="kaak"]'); assert.equal(await page.evaluate(() => window.ddcad.viewer.solo), null); await tap('[data-fv="bestand"]'); assert.ok(await page.evaluate(() => !!window.ddcad.viewer.solo));
      const [pic] = await Promise.all([page.waitForEvent('download'), tap('[data-do="plaatje"]')]), png = readFileSync(await pic.path()); assert.match(pic.suggestedFilename(), /_aanzichten\.png$/); assert.equal(png.readUInt32BE(16), 1800); assert.ok(png.length > 60000, `${png.length}`);
      // nameten in het grote venster: twee tikken geven de afstand
      await tap('[data-do="bekijk"]'); await page.waitForTimeout(900); await tap('.pv-measure'); const b = await page.locator('.pv-view canvas').boundingBox(); for (const u of [0.36, 0.64]) { await page.touchscreen.tap(b.x + b.width * u, b.y + b.height * 0.52); await page.waitForTimeout(200); } assert.match(await page.locator('.pv-tip').innerText(), /opnieuw te meten/); await page.screenshot({ path: `${out}/8_nameten.png` }); await tap('.pv-close');
      // project bewaren en openen: zelfde tanden op dezelfde plek; een project van vóór v93 (nummers aan de verkeerde kant) ook
      const [pr] = await Promise.all([page.waitForEvent('download'), tap('[data-do="project"]')]), J = JSON.parse(readFileSync(await pr.path(), 'utf8')), teeth = () => page.evaluate(() => Object.fromEntries(window.ddcad.S.teeth.map(t => [t.userData.fdi, [...t.position.toArray(), t.userData.dims.md]]))), now = await teeth();
      const swap = f => [0, 2, 1, 4, 3][Math.floor(f / 10)] * 10 + f % 10, old = { ...J, version: '92.0', teeth: J.teeth.map(t => ({ ...t, fdi: swap(t.fdi) })) }; assert.deepEqual(J.canines, { hand: {} }); assert.ok(J.toothSize.front > 0.9);
      for (const [name, d] of [['project', J], ['oud project', old]]) { await page.evaluate(() => document.getElementById('openProject').value = ''); await page.setInputFiles('#openProject', { name: 'p.ddcad.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(d)) }); await page.waitForTimeout(600); await idle(); const t = await teeth(); assert.deepEqual(Object.keys(t), Object.keys(now), name); for (const f of Object.keys(now)) assert.ok(t[f].every((v, i) => Math.abs(v - now[f][i]) < 0.02), `${name}: ${f} ${t[f].map(v => v.toFixed(2))} ≠ ${now[f].map(v => v.toFixed(2))}`); }
      assert.deepEqual(real(errors), []);
    } finally { await browser.close(); }
  }],
  ['telefoon (Duits): proefwal en proefprothese bij de demo-kaak, boven en onder; hoektanden en maat komen eruit', async () => {
    const { browser, page, errors, tap, view, idle } = await openPage({ lang: 'de' });
    try {
      for (const kaak of ['boven', 'onder']) {
        if (kaak === 'onder') { await tap('[data-jaw="onder"]'); await page.evaluate(() => document.getElementById('demoBtn').click()); await page.waitForTimeout(400); await idle(); await page.waitForTimeout(200); } else { await tap('[data-work="prothese"]'); await tap('[data-do="demo"]'); } await view('klaarzetten'); await layout(page, `proefvoorbeelden ${kaak}`);
        const width = {}; for (const [knop, bron, zin] of [['proefwal', 'lijnen', /Linien des Wachswalls/], ['proefoud', 'prothese', /alten Prothese/]]) { await tap(`[data-do="${knop}"]`); await page.waitForTimeout(300); await idle(); await tap('[data-do="kaak"]'); await view('kaak'); await page.waitForTimeout(300); assert.match(await page.locator('#simple').innerText(), zin, `${kaak} ${knop}`); const c = await page.evaluate(() => { const D = window.ddcad, c = D.S.anatomy.can; return { bron: c.source, width: c.width, put: D.S.copySource.placed, n: D.S.copySource.ref.teeth?.sides.R.n }; }); assert.equal(c.bron, bron); assert.ok(c.put && c.put.median < 0.2, `${kaak} ${knop}: niet op de kaak gepast`); if (bron === 'prothese') assert.equal(c.n, 6); width[knop] = c.width; await tap('[data-do="k-klaar"]'); await view('klaarzetten'); await tap('[data-do="geenvoorbeeld"]'); assert.equal(await page.evaluate(() => window.ddcad.S.copySource), null); }
        assert.ok(width.proefwal > width.proefoud + 3, `hoektandafstand ${width.proefwal.toFixed(1)} en ${width.proefoud.toFixed(1)} mm`);
      }
      assert.deepEqual(await missing(page), [], 'zonder Duitse vertaling'); assert.deepEqual(real(errors), []);
    } finally { await browser.close(); }
  }],
  ['telefoon (Engels): waswal die in een andere stand gescand is als voorbeeld, beethoogte +1 mm, project met voorbeeld weer open; bij een nieuwe scan staat alles per patiënt terug', async () => {
    const { browser, page, errors, tap, view, idle } = await openPage({ lang: 'en' }), C = n => path.join(here, `out/cases/${n}.stl`);
    try {
      await tap('[data-work="prothese"]'); await page.setInputFiles('#simple [data-scan]', C('t_bk_lang')); await view('klaarzetten'); await layout(page, 'klaarzetten'); await tap('[data-jaw="boven"]');
      await page.setInputFiles('#simple [data-copy]', C('t_plaat_los')); await page.waitForTimeout(500); await idle(); assert.match(await page.locator('#simple').innerText(), /Example loaded[\s\S]*Without an example/); await layout(page, 'klaarzetten met voorbeeld');
      // op de kaak gepast, en de hoektanden van de lijnen op de wal (22,5 mm langs de wal)
      await tap('[data-do="kaak"]'); await view('kaak'); await page.waitForTimeout(400); assert.match(await page.locator('#simple').innerText(), /on the lines of the wax rim/); await layout(page, 'hoektanden van de wal'); const put = await page.evaluate(() => window.ddcad.S.copySource.placed); assert.ok(put && put.median < 0.05 && put.moved > 30, JSON.stringify(put)); await page.screenshot({ path: `${out}/9_hoektanden_waswal.png` });
      await tap('[data-do="k-klaar"]'); await view('klaarzetten'); await tap('[data-do="maak"]'); await view(['klaar', 'fout']); await page.waitForFunction(() => !window.ddcad.S.checkPending); await page.waitForTimeout(300); assert.match(await page.locator('#simple').innerText(), /Canines as on the wax rim[\s\S]*Front tooth \d/); await layout(page, 'klaar met waswal');
      const now = () => page.evaluate(() => { const D = window.ddcad, S = D.S, c = D.canines(); return { off: Math.max(Math.abs(c.R), Math.abs(c.L)), bron: c.bron, front: S.frontScale, top: S.teethPlan.rule.front, len: S.toothLen.central, teeth: Object.fromEntries(S.teeth.map(t => [t.userData.fdi, [...t.position.toArray(), t.userData.dims.md, t.userData.dims.height]])) }; }), a = await now(); assert.ok(a.bron === 'lijnen' && a.off < 0.6, `hoektanden ${a.off.toFixed(2)} mm naast de lijn`);
      await tap('[data-do="aanpassen"]'); await view('aanpassen'); await layout(page, 'aanpassen prothese'); for (let i = 0; i < 2; i++) await tap('[data-step-id="biteRaise"][data-by="0.5"]'); assert.match(await page.locator('#simple').innerText(), /\+1\.0 mm/); await page.waitForTimeout(900); await page.waitForFunction(() => !document.querySelector('#simple [data-do="klaar"]')?.disabled && !window.ddcad.S.autoRunning, null, { timeout: 120000 }); const b = await now(); assert.ok(Math.abs(b.top - a.top - 1) < 0.05, `1 mm hoger: ${a.top.toFixed(2)} → ${b.top.toFixed(2)}`); assert.ok(b.len >= a.len - 0.01 && b.off < 0.6);
      await tap('[data-do="klaar"]'); await view('klaar'); const [pr] = await Promise.all([page.waitForEvent('download'), tap('[data-do="project"]')]), text = readFileSync(await pr.path(), 'utf8'), J = JSON.parse(text); assert.ok(J.copySource?.stl.length > 1e5 && J.settings.biteRaise === '1' && J.toothSize.length['1'] > 0.7, 'voorbeeld, beethoogte en tandlengte in het project'); assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => /settings/.test(localStorage.getItem(k)) && !/autosave/.test(k)) ?? 'x') ?? '{"settings":{}}').settings.biteRaise), undefined, 'beethoogte is geen voorkeur van het toestel');
      // een nieuwe scan (volgende patiënt): geen voorbeeld, beethoogte weer 0; daarna het project open: alles weer zoals het was
      const state = () => page.evaluate(() => [document.getElementById('biteRaise').value, document.getElementById('toothScale').value, !!window.ddcad.S.copySource]); await page.evaluate(() => { document.getElementById('toothScale').value = '104'; }); await page.setInputFiles('#fileScan', C('t_bk_lang')); await page.waitForTimeout(500); await idle(); assert.deepEqual(await state(), ['0', '100', false]);
      await page.setInputFiles('#openProject', { name: 'p.ddcad.json', mimeType: 'application/json', buffer: Buffer.from(text) }); await page.waitForTimeout(600); await idle(); assert.deepEqual(await state(), ['1', '100', true]); const c = await now(); assert.deepEqual(Object.keys(c.teeth), Object.keys(b.teeth)); for (const f of Object.keys(b.teeth)) assert.ok(c.teeth[f].every((v, i) => Math.abs(v - b.teeth[f][i]) < 0.02), `na openen: ${f} ${c.teeth[f].map(v => v.toFixed(2))} ≠ ${b.teeth[f].map(v => v.toFixed(2))}`);
      assert.deepEqual(await missing(page), [], 'zonder Engelse vertaling'); assert.deepEqual(real(errors), []);
    } finally { await browser.close(); }
  }],
]);
