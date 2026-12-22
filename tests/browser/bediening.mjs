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
if (!existsSync(path.join(here, 'out/cases/bk_steg_4impl.stl'))) execFileSync(process.execPath, [path.join(here, 'make-cases.mjs')], { stdio: 'ignore' });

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
]);
