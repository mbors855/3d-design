// v73: end-to-end in Chrome (Playwright): STL openen, instellingen zetten, ⚡ Alles automatisch, resultaat meten.
//   node tests/browser/make-cases.mjs            (maakt de testscans met steg in tests/browser/out/cases)
//   node tests/browser/e2e.mjs [cases.json] [uitvoermap]     ONLY=<regex> om een deel te draaien, WARN=1 voor waarschuwingen
//   per geval: file (scan), copyFile (v82: oude prothese of beetwal als voorbeeld), antFile (v83: antagonist), pre/settings,
//   evalBefore/evalAfter, snel (hoort bij de korte ronde)
//   v92: TAKEN=<n> gevallen tegelijk (standaard: aantal kernen), SNEL=1 = korte ronde. Elke uitkomst wordt vergeleken met
//   tests/browser/ijkpunt.json (facetten, volume, gesloten, snijdend, hoe ver in de kaak; v93: randjes op het pasvlak en hoe ver te dicht op de scan); IJKEN=1 schrijft het ijkpunt opnieuw. Zo hoeft de vorige
//   versie niet meer mee te draaien om te zien of er iets veranderd is.
// Geen webserver nodig: de testbrowser krijgt de bestanden van de repo rechtstreeks van schijf (http://ddcad.test/).
// Per geval: gesloten / niet-manifold / losse delen / zelfdoorsnijdingen van elk werkstuk, de meldingen, een schermafdruk
// en de ontwerpen als float32-soup (voor eigen metingen).
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { intoTissue, ledges } from './weefsel.mjs';
const here = path.dirname(new URL(import.meta.url).pathname);
const REPO = process.env.REPO || path.resolve(here, '../..');
let chromium; try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { ({ chromium } = createRequire('/opt/npm-tools/node_modules/')('playwright')); }
const casesFile = process.argv[2] || path.join(here, 'cases.json'), outdir = process.argv[3] || path.join(here, 'out', 'run');
const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null, quick = !!process.env.SNEL;
const cases = JSON.parse(readFileSync(casesFile, 'utf8')).filter(c => (!only || only.test(c.name)) && (!quick || c.snel));
if (!cases.length) { console.log('Geen testgeval gevonden.'); process.exit(1); }
// testscans ontbreken (verse kopie)? Dan eerst maken.
if (cases.some(c => [c.file, c.copyFile, c.antFile].some(f => /^out\/cases\//.test(f ?? '') && !existsSync(path.resolve(here, f))))) { console.log('Testscans maken…'); execFileSync(process.execPath, [path.join(here, 'make-cases.mjs')], { stdio: 'ignore' }); }
const JOBS = Math.max(1, Math.min(cases.length, +(process.env.TAKEN || (process.env.PROFILE ? 1 : os.cpus().length))));
mkdirSync(outdir, { recursive: true });
const args = (process.env.CHROME_ARGS || '--use-angle=swiftshader').split(' ').filter(Boolean);
const exe = process.env.CHROME || (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
const summary = [], tStart = Date.now();
const b64of = 'const b64 = a => { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return btoa(s); };';
async function runCase(browser, c) {
  const lines = [], log = (...a) => lines.push(a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' ')); // uitvoer per geval bij elkaar
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, acceptDownloads: true, locale: 'nl-NL' });
  // geen webserver nodig: de testbrowser krijgt de bestanden van de repo rechtstreeks van schijf
  await ctx.route('http://ddcad.test/**', route => {
    const url = new URL(route.request().url()), rel = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
    const file = `${REPO}/${rel}`, ext = rel.split('.').pop();
    const type = { js: 'text/javascript', mjs: 'text/javascript', html: 'text/html', css: 'text/css', wasm: 'application/wasm', json: 'application/json', txt: 'text/plain', svg: 'image/svg+xml', png: 'image/png' }[ext] || 'application/octet-stream';
    try { return route.fulfill({ status: 200, contentType: type, body: readFileSync(file) }); } catch { return route.fulfill({ status: 404, body: 'niet gevonden' }); }
  });
  const page = await ctx.newPage();
  // v76: lange blokkades van de pagina meten (bevriezen op een telefoon); THROTTLE=4 ≈ middenklasse telefoon
  if (process.env.UILANG) await page.addInitScript(l => { try { localStorage.setItem('ddcad.lang', l); } catch {} }, process.env.UILANG); // taal van de pagina (controle op vertalingen)
  await page.addInitScript(() => { window.__long = []; try { new PerformanceObserver(l => { for (const e of l.getEntries()) window.__long.push(Math.round(e.duration)); }).observe({ type: 'longtask', buffered: true }); } catch {} });
  if (process.env.THROTTLE) { const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: +process.env.THROTTLE }); }
  await page.addInitScript(() => { try { localStorage.setItem('ddcad.bediening', 'alles'); localStorage.setItem('ddcad.open', 'alles'); } catch {} }); // v92: tests bedienen de losse knoppen
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  const warns = [];
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); else if (m.type() === 'warning' || (m.type() === 'info' && process.env.INFO)) warns.push(m.text()); });
  const t0 = Date.now();
  await page.goto('http://ddcad.test/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.ddcad && document.querySelector('#autoAll'));
  const set = async (id, v) => page.evaluate(([id, v]) => { const e = document.getElementById(id); if (!e) throw Error('geen #' + id); if (e.type === 'checkbox') e.checked = !!v; else e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, [id, v]);
  await set('work', c.work); await set('jaw', c.jaw);
  for (const [id, v] of Object.entries(c.pre || {})) await set(id, v);
  // PROFILE=1: CPU-profiel van laden + ⚡ Alles automatisch (voor het zoeken naar lange blokkades)
  let prof = null;
  if (process.env.PROFILE) { prof = await ctx.newCDPSession(page); await prof.send('Profiler.enable'); await prof.send('Profiler.setSamplingInterval', { interval: 1000 }); await prof.send('Profiler.start'); }
  if (c.file) await page.setInputFiles('#fileScan', path.resolve(here, c.file));
  else await page.click('#demoBtn');
  await page.waitForFunction(() => window.ddcad.S.scan && document.getElementById('busy').classList.contains('hide'), null, { timeout: 120000 });
  for (const [id, v] of Object.entries(c.settings || {})) await set(id, v);
  // v82: voorbeeld (oude prothese of beetwal) in dezelfde stand als de scan
  if (c.copyFile) { await page.setInputFiles('#fileCopySource', path.resolve(here, c.copyFile)); await page.waitForTimeout(300); await page.waitForFunction(() => window.ddcad.S.copySource && document.getElementById('busy').classList.contains('hide'), null, { timeout: 120000 }); }
  // v83: antagonist (bijv. het model van de tegenkaak, in occlusie)
  if (c.antFile) { await page.setInputFiles('#fileAntagonist', path.resolve(here, c.antFile)); await page.waitForTimeout(300); await page.waitForFunction(() => window.ddcad.S.antagonist && document.getElementById('busy').classList.contains('hide'), null, { timeout: 120000 }); }
  if (c.evalBefore) await page.evaluate(new Function(`return (async () => { ${c.evalBefore} })();`));
  if (c.partMode) await page.evaluate(m => window.ddcad.setPartMode(0, m), c.partMode);
  await page.evaluate(async () => { document.getElementById('autoAll').click(); await new Promise(r => setTimeout(r, 300)); while (window.ddcad.S.autoRunning) await new Promise(r => setTimeout(r, 250)); });
  // extra stappen (bv. instelling wijzigen en opnieuw bouwen)
  for (const step of c.after || []) {
    if (step.set) for (const [id, v] of Object.entries(step.set)) await set(id, v);
    if (step.click) { await page.click('#' + step.click); await page.waitForTimeout(300); await page.waitForFunction(() => document.getElementById('busy').classList.contains('hide'), null, { timeout: 600000 }); }
  }
  // blokkades van het programma zelf: meten vóór de eigen controles hieronder (zelfdoorsnijding op 300.000 facetten
  // kost in de pagina zelf seconden en telde eerst mee)
  const appLongs = await page.evaluate(() => (window.__long || []).slice().sort((a, b) => b - a));
  if (prof) { const { profile } = await prof.send('Profiler.stop'); writeFileSync(`${outdir}/${c.name}.cpuprofile`, JSON.stringify(profile)); }
  if (c.evalAfter) {
    const r = await page.evaluate(new Function(`return (async () => { ${c.evalAfter} })();`));
    // r.__files = { naam: base64 van een Float32Array } → naar de uitvoermap (tussenresultaten buiten de app bekijken)
    if (r && typeof r === 'object' && r.__files) { for (const [k, b] of Object.entries(r.__files)) writeFileSync(`${outdir}/${c.name}__${k}.f32`, Buffer.from(b, 'base64')); delete r.__files; }
    log('  evalAfter:', typeof r === 'string' ? r : JSON.stringify(r));
  }
  const res = await page.evaluate(async () => {
    const { weld, quality } = await import('./js/mesh.js'); const { selfIntersections } = await import('./js/meshcheck.js');
    const S = window.ddcad.S, out = { plates: {} };
    for (const [k, p] of Object.entries(S.plates)) {
      if (!p?.soup) continue;
      const m = weld(p.soup, 1e-6), q = quality(m), si = selfIntersections(m, { maxPairs: 2e7 });
      out.plates[k] = { file: p.file, faces: q.faces, open: q.open, nonManifold: q.nonManifold, components: q.components, volume: +Math.abs(q.volume).toFixed(1), watertight: q.watertight, selfPairs: si.pairs };
    }
    const txt = id => (document.getElementById(id)?.innerText || '').trim();
    out.result = { lepel: txt('lepelResult'), beet: txt('beetResult'), basis: txt('basisResult') };
    out.autoLog = txt('autoLog'); out.status = txt('status');
    out.parts = (S.parts || []).map(p => ({ kind: p.kind, mode: p.mode, faces: p.faces, size: p.size.map(v => +v.toFixed(1)) }));
    for (const [k, f] of Object.entries(S.fit ?? {})) { const p = out.plates[k] ?? (k === 'basis' ? out.plates.monoblock : null); if (p && f) p.pas = +(f.gap ? f.closeP99 : f.p99).toFixed(3); } // pasvlak: 99 % binnen … mm (bij een ingestelde ruimte: hoe ver te dicht)
    // v94: maat van de tanden: voor en achter (t.o.v. het gemiddelde), lengte van de middelste snijtand, hoe ver de hoektanden naast hun punt staan
    if (S.teeth.length) { const h = window.ddcad.canines?.() ?? null, r = v => v == null ? null : +v.toFixed(2); out.tanden = { n: S.teeth.length, bron: h?.bron ?? null, voor: r(S.frontScale), achter: r(S.libScale), lengte: r(S.toothLen?.central), naast: h && (h.R ?? h.L) != null ? r(Math.max(Math.abs(h.R ?? 0), Math.abs(h.L ?? 0))) : null }; }
    out.opstelling = txt('teethInfo'); out.frame = S.frame ? { O: S.frame.O, N: S.frame.N, X: S.frame.X, Y: S.frame.Y } : null;
    return out;
  });
  // ontwerpen als ruwe float32-soup bewaren (voor afbeeldingen en metingen)
  const stls = await page.evaluate(new Function(`${b64of} const S = window.ddcad.S, o = {}; for (const [k, p] of Object.entries(S.plates)) if (p?.soup) o[k] = b64(p.soup); if (S.scan) o.__scan = b64(S.scan); (S.parts || []).forEach((p, i) => { o['__part' + i] = b64(p.soup); }); for (const [k, v] of Object.entries(window.__save || {})) o['x_' + k] = b64(v); return o;`));
  for (const [k, b] of Object.entries(stls)) writeFileSync(`${outdir}/${c.name}__${k}.f32`, Buffer.from(b, 'base64'));
  const outl = await page.evaluate(() => { const S = window.ddcad.S, o = {}; for (const k of ['lepel', 'beetplaat', 'basis']) { const s = S.contours.get(k); if (s?.points?.length) o[k] = { points: s.points, edge: s.edge ?? null, closed: s.closed }; } o.designedFrom = S.designedFrom ?? null; o.frame = S.frame ?? null; return o; });
  { const f32 = b => { const q = Buffer.from(b, 'base64'); return new Float32Array(q.buffer.slice(q.byteOffset, q.byteOffset + q.byteLength)); }, parts = Object.keys(stls).filter(k => k.startsWith('__part')).map(k => f32(stls[k])); if (stls.__scan) for (const k of ['lepel', 'beetplaat', 'basis', 'monoblock']) if (stls[k] && res.plates[k]) { const t = intoTissue(f32(stls.__scan), f32(stls[k]), parts); res.plates[k].weefsel = t.depth; if (t.depth > 0.2) log(`  ${k} steekt tot ${t.depth} mm in de kaak bij (${t.at}), ${t.points} punten`); if (k !== 'lepel') res.plates[k].randjes = ledges(f32(stls.__scan), f32(stls[k]), outl[k === 'monoblock' ? 'basis' : k]?.points, parts); } }
  writeFileSync(`${outdir}/${c.name}__outline.json`, JSON.stringify(outl));
  await page.screenshot({ path: `${outdir}/${c.name}.png` });
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  summary.push({ name: c.name, secs, errors, ...res });
  log(`\n=== ${c.name} (${secs} s) ===`);
  for (const [k, p] of Object.entries(res.plates)) log(`  ${k}: ${p.faces} f · open ${p.open} · niet-manifold ${p.nonManifold} · delen ${p.components} · overlap ${p.selfPairs} · vol ${p.volume}${p.weefsel != null ? ` · in de kaak ${p.weefsel}` : ''}${p.randjes != null ? ` · randjes ${p.randjes}` : ''}${p.pas != null ? ` · pasvlak ${p.pas}` : ''} · ${p.file}`);
  log('  log:', res.autoLog.replace(/\n/g, ' | ').slice(0, 400));
  const longs = appLongs;
  if (longs.length) log(`  blokkades: langste ${longs.slice(0, 5).join(', ')} ms · ${longs.filter(v => v > 1000).length} langer dan 1 s`);
  if (process.env.TICKS) { const tk = await page.evaluate(() => (window.__ticks || []).slice().sort((a, b) => b[1] - a[1]).slice(0, 10)); log('  stappen: ' + tk.map(([l, t]) => `${t} ms na "${l}"`).join(' | ')); }
  const r = res.result[c.work === 'beetplaat' ? 'beet' : c.work === 'lepel' ? 'lepel' : 'basis'];
  log('  resultaat:', r.replace(/\n/g, ' ').slice(0, 1200));
  if (res.parts.length) log('  onderdelen:', JSON.stringify(res.parts));
  if (res.tanden) log('  opstelling:', res.opstelling.replace(/\s+/g, ' ').slice(0, 1100)); // v94
  if (process.env.DUMP) { const d = await page.evaluate(() => window.__teethDump?.() ?? null); if (d?.length) writeFileSync(`${outdir}/${c.name}__teeth.json`, JSON.stringify(d)); }
  if (process.env.DUMP) { const d = await page.evaluate(() => window.__oppDump?.() ?? null); if (d?.length) writeFileSync(`${outdir}/${c.name}__opp.json`, JSON.stringify(d)); }
  { const c = await page.evaluate(() => window.__contacts?.pairs ?? null); if (c?.length) log('  contacten: ' + c.map(p => `${p.a}/${p.b} ${Number.isFinite(p.after) ? p.after.toFixed(3) : p.after}`).join(' · ')); }
  if (c.work === 'prothese') { const h = await page.evaluate(() => window.ddcad.canines?.() ?? null), n = v => v == null ? '–' : v.toFixed(2); if (h) log(`  hoektanden: ${h.bron} · ${n(h.breedte)} mm uit elkaar · rechts ${n(h.R)} / links ${n(h.L)} mm van het punt · voortanden ${n(h.voor)} zijtanden ${n(h.achter)}`); } // v93
  if (errors.length) log('  FOUTEN:', errors.slice(0, 5).join(' || '));
  if (warns.length && process.env.WARN) log('  WAARSCHUWINGEN:', warns.filter(w => !process.env.WARN_GREP || w.includes(process.env.WARN_GREP)).slice(0, +(process.env.WARN_N ?? 8)).join(' || ').slice(0, +(process.env.WARN_LEN ?? 1500)));
  await ctx.close();
  console.log(lines.join('\n'));
}
// werkers pakken om de beurt het volgende geval, elk met een eigen browser
const queue = cases.slice();
await Promise.all(Array.from({ length: JOBS }, async () => {
  const browser = await chromium.launch({ executablePath: exe, headless: true, args });
  for (let c; (c = queue.shift());) {
    try { await runCase(browser, c); }
    catch (e) { console.log(`\n=== ${c.name} MISLUKT: ${e.message.split('\n')[0]}`); summary.push({ name: c.name, secs: '0', errors: ['test: ' + e.message.split('\n')[0]], plates: {}, result: {} }); }
  }
  await browser.close();
}));
const order = new Map(cases.map((c, i) => [c.name, i])); summary.sort((a, b) => order.get(a.name) - order.get(b.name));
writeFileSync(`${outdir}/summary.json`, JSON.stringify(summary, null, 1));

// v92: vergelijken met het ijkpunt (de uitkomst van de vorige goedgekeurde versie)
const IJK = path.join(here, 'ijkpunt.json'), short = p => ({ faces: p.faces, volume: p.volume, open: p.open, nonManifold: p.nonManifold, components: p.components, selfPairs: p.selfPairs, weefsel: p.weefsel, randjes: p.randjes, pas: p.pas });
let ref = {}; try { ref = JSON.parse(readFileSync(IJK, 'utf8')); } catch { /* nog geen ijkpunt */ }
let bad = 0, changed = 0;
console.log('\nVergelijking met het ijkpunt' + (ref.versie ? ` (v${ref.versie})` : '') + ':');
for (const c of summary) {
  const R = ref.gevallen?.[c.name], notes = []; let wrong = c.errors.length > 0;
  if (c.errors.length) notes.push(`${c.errors.length} fout(en): ${c.errors[0].slice(0, 120)}`);
  if (!Object.keys(c.plates).length) { wrong = true; notes.push('geen werkstuk'); }
  for (const [k, p] of Object.entries(c.plates)) {
    const r = R?.platen?.[k];
    // slechter dan het ijkpunt (of, bij een nieuw geval, niet gesloten) = fout; een andere vorm is alleen een melding
    for (const q of ['open', 'nonManifold', 'selfPairs']) if (p[q] > (r?.[q] ?? 0)) { wrong = true; notes.push(`${k}: ${q} ${r?.[q] ?? 0} → ${p[q]}`); }
    if (p.weefsel > (r?.weefsel ?? 0.2) + 0.1) { wrong = true; notes.push(`${k}: steekt ${p.weefsel} mm in de kaak (was ${r?.weefsel ?? '≤ 0,2'})`); }
    if (p.randjes > (r?.randjes ?? 0) + 100) { wrong = true; notes.push(`${k}: ${p.randjes} randjes op het pasvlak (was ${r?.randjes ?? '≤ 100'})`); }
    if (p.pas > (r?.pas ?? 0.03) + 0.02) { wrong = true; notes.push(`${k}: pasvlak ${p.pas} mm (was ${r?.pas ?? '≤ 0,03'})`); }
    if (r && (p.faces !== r.faces || Math.abs(p.volume - r.volume) > 0.15)) notes.push(`${k}: ${r.faces} → ${p.faces} f, ${r.volume} → ${p.volume} mm³`);
  }
  // v94: andere tandmaat = melding; hoektanden verder van hun punt dan eerst (of, bij een nieuw geval met een voorbeeld, meer dan 0,8 mm) = fout
  if (c.tanden) { const t = c.tanden, r = R?.tanden; if (t.naast != null && (r ? t.naast > (r.naast ?? 0.8) + 0.4 : ['lijnen', 'prothese'].includes(t.bron) && t.naast > 0.8)) { wrong = true; notes.push(`hoektanden ${t.naast} mm naast hun punt (was ${r?.naast ?? '≤ 0,8'})`); } if (r && ['n', 'voor', 'achter', 'lengte'].some(q => Math.abs((t[q] ?? 0) - (r[q] ?? 0)) > 0.011)) notes.push(`tanden: ${r.n} × ${r.voor ?? '–'}/${r.achter}, ${r.lengte ?? '–'} mm → ${t.n} × ${t.voor ?? '–'}/${t.achter}, ${t.lengte ?? '–'} mm`); }
  for (const k of Object.keys(R?.platen ?? {})) if (!c.plates[k]) { wrong = true; notes.push(`${k} ontbreekt`); }
  if (wrong) bad++; else if (notes.length) changed++;
  console.log(`  ${wrong ? '✗' : notes.length ? '≠' : R ? '=' : '+'} ${c.name.padEnd(28)} ${String(c.secs).padStart(5)} s  ${notes.join(' · ')}`);
}
console.log(`\n${summary.length} gevallen in ${((Date.now() - tStart) / 1000).toFixed(0)} s (${JOBS} tegelijk): ${summary.length - bad - changed} gelijk, ${changed} anders, ${bad} fout`);
if (process.env.IJKEN) {
  const versie = /'([^']+)'/.exec(readFileSync(path.join(REPO, 'js/version.js'), 'utf8').split('VERSION =')[1])?.[1];
  const gevallen = { ...ref.gevallen }; for (const c of summary) if (!c.errors.length) gevallen[c.name] = { platen: Object.fromEntries(Object.entries(c.plates).map(([k, p]) => [k, short(p)])), ...(c.tanden ? { tanden: c.tanden } : {}) };
  writeFileSync(IJK, '{\n "versie": ' + JSON.stringify(versie) + ',\n "gevallen": {\n' + Object.entries(gevallen).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n') + '\n }\n}\n');
  console.log(`IJkpunt geschreven: v${versie}, ${summary.length} gevallen.`.replace('IJ', 'IJ'));
}
process.exit(bad ? 1 : 0);
