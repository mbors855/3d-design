// v92: alles nalopen vóór oplevering, in één opdracht:   node scripts/controle.mjs          (kort, ± 2 minuten)
//                                                        node scripts/controle.mjs --alles  (met alle Chrome-gevallen)
//                                                        node scripts/controle.mjs --code   (alleen de code, seconden)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), full = process.argv.includes('--alles'), codeOnly = process.argv.includes('--code');
const t0 = Date.now(), bad = [], read = f => fs.readFileSync(path.join(root, f), 'utf8');
const note = (ok, text, detail = '') => { console.log(`${ok ? '✓' : '✗'} ${text}${detail ? ': ' + detail : ''}`); if (!ok) bad.push(text); };
const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8' });
const tracked = git('ls-files', '--cached', '--others', '--exclude-standard').trim().split('\n').filter(f => fs.existsSync(path.join(root, f)));
const own = tracked.filter(f => /\.(m?js)$/.test(f) && !/^(vendor|legacy)\//.test(f));
// 1. elk bestand leest zonder fouten
const broken = own.filter(f => spawnSync(process.execPath, ['--check', path.join(root, f)]).status !== 0); note(!broken.length, 'Alle code leest zonder fouten', broken.join(', '));
// 2. geen achtergebleven proefregels
const left = own.filter(f => f !== 'scripts/controle.mjs' && /TIJDELIJK|debugger;/.test(read(f))); note(!left.length, 'Geen tijdelijke proefregels', left.join(', '));
// 3. geen scans of ordergegevens in de repo (privacy)
const scans = tracked.filter(f => /\.(stl|ply|obj|3ox|3oxz|inf|pts|dcm|3mf)$/i.test(f)); note(!scans.length, 'Geen scans of ordergegevens in de repo', scans.join(', '));
// 4. versie, woordenboek en kaart zijn bijgewerkt
const gen = ['index.html', 'orders.html', 'scanner.html', 'js/i18n-data.js', 'docs/KAART.md'].filter(f => fs.existsSync(path.join(root, f))), before = gen.map(read);
const r = spawnSync(process.execPath, [path.join(root, 'scripts/versie.mjs')], { encoding: 'utf8' }), changed = gen.filter((f, i) => read(f) !== before[i]);
note(r.status === 0, 'Woordenboek Nederlands / Engels / Duits klopt', r.status ? (r.stdout + r.stderr).trim().split('\n').slice(-6).join(' | ') : ''); note(!changed.length, 'Versie, woordenboek en kaart waren bijgewerkt', changed.length ? `zojuist opnieuw gemaakt: ${changed.join(', ')}` : '');
const v = /VERSION = '([^']+)'/.exec(read('js/version.js'))[1]; if (fs.existsSync(path.join(root, 'CHANGELOG.md'))) note(new RegExp(`## Nieuw in ${v.replace(/\.0$/, '').replace('.', '\\.')}: \\S`).test(read('CHANGELOG.md')), `CHANGELOG heeft een stuk over ${v}`);
// 5. tests
const run = (label, args, env = {}) => { console.log(`\n— ${label}`); const x = spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', env: { ...process.env, ...env }, maxBuffer: 1 << 28 }); const L = (x.stdout + x.stderr).trim().split('\n'); console.log(L.slice(-1)[0]); if (x.status) console.log(L.filter(l => /✗|FOUTEN|Error/.test(l)).slice(0, 12).join('\n')); note(x.status === 0, label); };
if (!codeOnly) {
  run('Unit tests', ['tests/run.mjs']);
  run(full ? 'Chrome: alle gevallen' : 'Chrome: korte ronde', ['tests/browser/e2e.mjs'], full ? {} : { SNEL: '1' });
  if (fs.existsSync(path.join(root, 'tests/browser/bediening.mjs'))) run('Chrome: bediening op telefoon en pc', ['tests/browser/bediening.mjs']);
  if (fs.existsSync(path.join(root, 'tests/browser/scanner.mjs'))) run('Chrome: scanprogramma', ['tests/browser/scanner.mjs']);
}
console.log(`\n${bad.length ? `✗ ${bad.length} punt(en) niet in orde: ${bad.join(' · ')}` : `✓ Alles in orde (v${v})`} — ${((Date.now() - t0) / 1000).toFixed(0)} s`);
process.exit(bad.length ? 1 : 0);
