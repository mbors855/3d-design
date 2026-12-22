// v92: het scanprogramma van begin tot eind in Chrome, met een nagebootste camera (draaischijf, wandkaart, gipsmodel, lijnlaser).
// Gebruik: node tests/browser/scanner.mjs        (± 1,5 minuut; de eerste keer ± 20 s langer om de film te maken)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { openPage, runParts } from './venster.mjs';
import { scanFilm } from './scanfilm.mjs';
const ok = (v, t) => { if (!v) throw Error(t); }, film = await scanFilm(), camera = ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${film.file}`];
const open = o => openPage({ page: 'scanner.html', origin: 'https://ddcad.test', args: camera, ...o }), shot = async (P, name) => { if (process.env.SHOTS) await P.page.screenshot({ path: path.join(process.env.SHOTS, name + '.png') }); };
const clean = P => { ok(!P.errors.length, 'fouten in de pagina: ' + P.errors.join(' | ')); };
const layout = P => P.page.evaluate(() => { const bad = [], w = innerWidth; if (document.documentElement.scrollWidth > w + 1) bad.push('pagina breder dan het scherm'); for (const b of document.querySelectorAll('#simple button, #simple a, #simple label[data-file]')) { const r = b.getBoundingClientRect(); if (!r.width) continue; if (r.height < 40) bad.push(`${b.textContent.trim()}: ${Math.round(r.height)} px hoog`); if (r.right > w + 1) bad.push(`${b.textContent.trim()}: valt buiten beeld`); } const m = document.querySelector('#simple .primary'); if (m) { const r = m.getBoundingClientRect(); if (r.bottom > innerHeight + 1) bad.push('hoofdknop niet in beeld'); } return bad; });
const missing = P => P.page.evaluate(() => [...(window.ddcadI18nMissing?.keys?.() ?? window.ddcadI18nMissing ?? [])]);
const result = P => P.page.evaluate(() => { const R = window.ddscan.result; return { tris: R.soup.length / 9, size: R.size, noise: R.noise, frames: R.frames, rms: R.rms, jaw: window.ddscan.jaw }; });
const good = R => { ok(R.tris > 8000, 'te weinig oppervlak: ' + R.tris); ok(R.size[0] > 45 && R.size[0] < 85 && R.size[1] > 40 && R.size[1] < 75, 'maat klopt niet: ' + R.size); ok(R.noise < 0.25, 'meetruis ' + R.noise); ok(R.jaw === 'upper', 'kaak niet herkend: ' + R.jaw); };

await runParts('Scanprogramma', [
  ['telefoon: scanblad, opstellen, één ronde scannen, lepel ontwerpen', async () => {
    const P = await open({}); try {
      ok(!(await layout(P)).length, 'begin: ' + (await layout(P)).join(', ')); await shot(P, 'scan1_begin');
      const [dl] = await Promise.all([P.page.waitForEvent('download'), P.tap('[data-do="blad"]')]), pdf = fs.readFileSync(await dl.path()); ok(dl.suggestedFilename() === 'scanblad.pdf' && pdf.subarray(0, 5).toString() === '%PDF-', 'scanblad is geen PDF');
      // een toestel dat te licht begint (+0,8 stop) en waarvan de belichting te regelen is: het programma moet hem zelf lager zetten
      await P.page.evaluate(() => {
        let ev = 0; window.__belichting = []; MediaStreamTrack.prototype.getCapabilities = () => ({ exposureCompensation: { min: -4, max: 4, step: 0.1 } }); MediaStreamTrack.prototype.applyConstraints = async c => { ev = c.advanced[0].exposureCompensation; window.__belichting.push(ev); };
        const read = CanvasRenderingContext2D.prototype.getImageData; CanvasRenderingContext2D.prototype.getImageData = function (...q) { const d = read.apply(this, q); if (q[2] < 400) return d; const lut = Uint8ClampedArray.from({ length: 256 }, (_, v) => 255 * ((v / 255) ** 2.2 * 2 ** (0.8 + ev)) ** (1 / 2.2)); for (let i = 0; i < d.data.length; i += 4) for (let k = 0; k < 3; k++) d.data[i + k] = lut[d.data[i + k]]; return d; };
      });
      await P.tap('[data-do="camera"]'); await P.view('klaarzetten'); await P.page.waitForFunction(() => window.__belichting.length > 1 && !document.querySelector('[data-do="scan"]').disabled, null, { timeout: 60000 }); await P.page.waitForTimeout(2500); const ev = await P.page.evaluate(() => window.__belichting); ok(ev.length === 2 && Math.abs(ev[1] + 0.8) < 0.01, 'belichting: ' + ev); ok(!(await layout(P)).length, 'opstellen: ' + (await layout(P)).join(', ')); await shot(P, 'scan2_opstellen');
      await P.tap('[data-do="scan"]'); await P.page.waitForFunction(() => window.ddscan.cover && window.ddscan.cover.l > 0.4, null, { timeout: 90000 }); ok(!(await layout(P)).length, 'scannen: ' + (await layout(P)).join(', ')); await shot(P, 'scan3_scannen');
      await P.page.waitForFunction(() => window.ddscan.cover.l > 0.97, null, { timeout: 90000 }); await P.tap('[data-do="klaar"]'); await P.view('klaar', 120000); await P.page.waitForTimeout(800); await shot(P, 'scan4_klaar'); good(await result(P)); ok(!(await layout(P)).length, 'klaar: ' + (await layout(P)).join(', '));
      await P.tap('[data-do="ontwerp"]'); await P.page.waitForURL(/index\.html/); await P.page.waitForFunction(() => window.ddcad?.S.scan?.length > 9000 && document.body.dataset.simple === 'klaarzetten', null, { timeout: 60000 }); await P.page.waitForTimeout(800); await shot(P, 'scan5_ontwerp');
      const s = await P.page.evaluate(() => ({ jaw: document.getElementById('jaw').value, work: document.getElementById('work').value, ready: !document.querySelector('[data-do="maak"]').disabled })); ok(s.jaw === 'boven' && s.work === 'lepel' && s.ready, 'kaak of werkstuk niet doorgegeven: ' + JSON.stringify(s));
      await P.tap('[data-do="maak"]'); await P.view(['klaar', 'fout'], 240000); await shot(P, 'scan6_lepel'); const r = await P.page.evaluate(() => ({ view: document.body.dataset.simple, text: document.getElementById('simple').innerText.slice(0, 200), tris: (window.ddcad.S.plates.lepel?.soup ?? window.ddcad.S.plates.lepel)?.length / 9 })); ok(r.view === 'klaar', 'lepel mislukt: ' + r.text); clean(P);
    } finally { await P.browser.close(); }
  }],
  ['pc, Duits: film openen', async () => {
    const mp4 = film.file.replace('.y4m', '.webm'); if (!fs.existsSync(mp4)) { const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', film.file, '-c:v', 'libvpx', '-b:v', '12M', '-deadline', 'realtime', '-cpu-used', '4', mp4]); if (r.status !== 0) { console.log('  (ffmpeg ontbreekt: film openen overgeslagen)'); return; } }
    const P = await open({ mobile: false, lang: 'de' }); try {
      await P.page.setInputFiles('input[data-film]', mp4); await P.view('scannen', 30000); await P.page.waitForTimeout(5000); await shot(P, 'scan7_film'); await P.view('klaar', 180000); await P.page.waitForTimeout(800); await shot(P, 'scan8_film_klaar'); good(await result(P)); ok(!(await missing(P)).length, 'niet vertaald: ' + (await missing(P)).join(' | ')); clean(P);
    } finally { await P.browser.close(); }
  }],
  ['telefoon, Engels: geen camera, geen laser', async () => {
    const P = await openPage({ page: 'scanner.html', origin: 'https://ddcad.test', lang: 'en' }); try {
      await P.tap('[data-do="camera"]'); await P.view('fout'); await shot(P, 'scan9_geen_camera'); ok(/camera/i.test(await P.page.textContent('#simple .say')), 'geen uitleg'); await P.tap('#simple .primary'); await P.view('start'); await P.tap('[data-do="anders"]'); await P.view('anders'); ok(!(await layout(P)).length, 'anders: ' + (await layout(P)).join(', ')); ok(!(await missing(P)).length, 'niet vertaald: ' + (await missing(P)).join(' | ')); clean(P);
    } finally { await P.browser.close(); }
  }],
]);
