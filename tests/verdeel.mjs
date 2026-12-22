// v92: tests verdelen over de rekenkernen. Het hoofdproces start N kopieën van het testbestand; elke kopie loopt alle tests
// af en vraagt per test 'mag ik deze?'. Wie het eerst vraagt, draait hem. Zo is er niets in te delen en wacht niemand.
//   node tests/run.mjs                alles, over alle kernen
//   node tests/run.mjs --snel         alleen de tests die vorige keer korter dan 1,5 s duurden
//   node tests/run.mjs --alleen=v89   alleen tests met deze tekst in de naam (reguliere expressie)
//   node tests/run.mjs --taken=1      achter elkaar
import { fork } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const here = path.dirname(new URL(import.meta.url).pathname), TIMES = path.join(here, '.tijden.json');
const arg = k => { const a = process.argv.find(x => x === `--${k}` || x.startsWith(`--${k}=`)); return a ? (a.split('=').slice(1).join('=') || true) : null; };
const readTimes = () => { try { return JSON.parse(fs.readFileSync(TIMES, 'utf8')); } catch { return {}; } };

// In een kopie: claim(sleutel, naam of namen van een blok) → true als deze kopie hem draait; report(uitslag) stuurt de uitslag terug.
export const isChild = !!process.env.DDCAD_TEST_KIND;
const waiting = new Map();
if (isChild) process.on('message', m => { waiting.get(m.i)?.(m.run); waiting.delete(m.i); });
export const claim = (i, name) => new Promise(r => { waiting.set(i, r); process.send({ ask: i, name }); });
export const report = o => process.send({ done: o });
export const finish = () => new Promise(r => process.send({ end: true }, () => r()));

// In het hoofdproces: draait alles en eindigt met de juiste uitgangscode. Geeft null in een kopie.
export async function runParallel(file) {
  if (isChild) return null;
  const t0 = Date.now(), only = arg('alleen') ? new RegExp(arg('alleen'), 'i') : null, quick = !!arg('snel'), old = readTimes();
  const jobs = Math.max(1, +(arg('taken') || process.env.TAKEN || Math.min(8, os.cpus().length)));
  const taken = new Set(), results = [], skipped = new Set(); let crashed = 0;
  await Promise.all(Array.from({ length: jobs }, () => new Promise(res => {
    const child = fork(file, [], { env: { ...process.env, DDCAD_TEST_KIND: '1' }, execArgv: ['--max-old-space-size=4096'], stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
    let ended = false, busy = null;
    child.on('message', m => {
      if (m.ask != null) {
        const no = n => (only && !only.test(n)) || (quick && (old[n] ?? 0) > 1500), skip = Array.isArray(m.name) ? m.name.every(no) : no(m.name);
        if (skip && !Array.isArray(m.name)) skipped.add(m.ask);
        const run = !skip && !taken.has(m.ask); if (run) { taken.add(m.ask); busy = m.name; }
        child.send({ i: m.ask, run });
      } else if (m.done) { results.push(m.done); busy = null; console.log(m.done.ok ? '✓' : '✗', m.done.name, m.done.ok ? (m.done.ms > 3000 ? `(${(m.done.ms / 1000).toFixed(1)} s)` : '') : '\n    ' + m.done.error); }
      else if (m.end) ended = true;
    });
    child.on('exit', code => { if (!ended) { crashed++; console.log(`✗ testproces gestopt (code ${code})${busy ? ` tijdens: ${busy}` : ' vóór de eerste test'}`); } res(); });
  })));
  const bad = results.filter(r => !r.ok), times = { ...old }; for (const r of results) if (r.ok) times[r.name] = Math.round(r.ms);
  try { fs.writeFileSync(TIMES, JSON.stringify(times)); } catch { /* alleen voor --snel */ }
  const slow = results.slice().sort((a, b) => b.ms - a.ms).slice(0, 5);
  if (!only && results.length > 20) console.log('\nLangst: ' + slow.map(r => `${(r.ms / 1000).toFixed(1)} s ${r.name.slice(0, 50)}`).join(' · '));
  if (bad.length) { console.log('\nMislukt:'); for (const r of bad) console.log('  ✗', r.name, '—', r.error); }
  console.log(`\n${results.length - bad.length}/${results.length} geslaagd in ${((Date.now() - t0) / 1000).toFixed(0)} s (${jobs} tegelijk${skipped.size ? `, ${skipped.size} overgeslagen` : ''})`);
  process.exit(bad.length || crashed || !results.length ? 1 : 0);
}
