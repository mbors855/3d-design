// v92: een pagina van het programma openen in Chrome, rechtstreeks van schijf (geen webserver), als telefoon of als pc.
import { createRequire } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
export const here = path.dirname(new URL(import.meta.url).pathname), REPO = process.env.REPO || path.resolve(here, '../..');
let chromium; try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { ({ chromium } = createRequire('/opt/npm-tools/node_modules/')('playwright')); }
const TYPES = { js: 'text/javascript', mjs: 'text/javascript', html: 'text/html', css: 'text/css', wasm: 'application/wasm', json: 'application/json', txt: 'text/plain', svg: 'image/svg+xml', png: 'image/png' };
export async function openPage({ page: name = 'index.html', mobile = true, lang = 'nl', query = '', store = {}, args = [], context = {}, origin = 'http://ddcad.test' } = {}) { // de camera werkt alleen op https: geef dan origin 'https://ddcad.test'
  const exe = process.env.CHROME || (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
  const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--use-angle=swiftshader', ...args] });
  const ctx = await browser.newContext({ ...(mobile ? { viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true } : { viewport: { width: 1366, height: 820 } }), acceptDownloads: true, locale: 'nl-NL', ...context });
  await ctx.route(`${origin}/**`, route => {
    const rel = decodeURIComponent(new URL(route.request().url()).pathname).replace(/^\/+/, '') || 'index.html';
    try { return route.fulfill({ status: 200, contentType: TYPES[rel.split('.').pop()] || 'application/octet-stream', body: readFileSync(`${REPO}/${rel}`) }); } catch { return route.fulfill({ status: 404, body: 'niet gevonden' }); }
  });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message)); page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await ctx.addInitScript(([l, o]) => { try { if (!localStorage.getItem('ddcad.lang')) localStorage.setItem('ddcad.lang', l); for (const [k, v] of Object.entries(o)) if (localStorage.getItem(k) == null) localStorage.setItem(k, v); } catch { /* */ } }, [lang, store]);
  const go = async (q = query) => { await page.goto(`${origin}/${name}${q}`, { waitUntil: 'load' }); if (name === 'index.html') await page.waitForFunction(() => window.ddcad && document.querySelector('#autoAll')); };
  await go();
  const tap = async sel => { await page.locator(sel).first().click({ timeout: 10000 }); await page.waitForTimeout(120); };
  const view = (names, ms = 180000) => page.waitForFunction(n => n.includes(document.body.dataset.simple), [names].flat(), { timeout: ms });
  const idle = (ms = 180000) => page.waitForFunction(() => document.getElementById('busy').classList.contains('hide') && !window.ddcad.S.autoRunning, null, { timeout: ms });
  return { browser, ctx, page, errors, tap, view, idle, go };
}
// kleine testrunner: elk onderdeel los, met de fout erbij
export async function runParts(title, parts) {
  const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null; let bad = 0, n = 0; const t0 = Date.now(), jobs = parts.filter(([k]) => !only || only.test(k));
  const queue = jobs.slice(), worker = async () => { for (let p; (p = queue.shift());) { const t = Date.now(); n++; try { await p[1](); console.log(`✓ ${p[0]} (${((Date.now() - t) / 1000).toFixed(0)} s)`); } catch (e) { bad++; console.log(`✗ ${p[0]}\n    ${String(e.message).split('\n').slice(0, 4).join('\n    ')}`); } } };
  await Promise.all([worker(), worker()]);
  console.log(`\n${title}: ${n - bad}/${n} geslaagd in ${((Date.now() - t0) / 1000).toFixed(0)} s`); process.exit(bad ? 1 : 0);
}
