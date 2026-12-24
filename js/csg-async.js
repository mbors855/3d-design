// v76: dezelfde booleaanse bewerkingen als csg.js, maar in een worker-thread (js/csg-worker.js), zodat de pagina
// blijft reageren. Lukt de worker niet (oude browser, laden mislukt, worker loopt vast), dan gewoon in de pagina.
// Een fout in de geometrie zelf ("niet gesloten") komt als gewone fout terug, net als bij csg.js.
import * as C from './csg.js';
import { VERSION } from './version.js';

let worker = null, dead = false, seq = 0;
const jobs = new Map();

function getWorker() {
  if (dead || typeof Worker === 'undefined') return null;
  if (worker) return worker;
  try {
    worker = new Worker(new URL(`./csg-worker.js?v=${VERSION}`, import.meta.url), { type: 'module' });
    worker.onmessage = onMessage;
    worker.onerror = e => { e.preventDefault?.(); kill(e?.message || 'worker-fout'); };
    worker.onmessageerror = () => kill('bericht niet te lezen');
  } catch { dead = true; worker = null; }
  return worker;
}

function kill(reason) {
  dead = true; try { worker?.terminate(); } catch { /* al weg */ }
  worker = null;
  for (const j of jobs.values()) j.reject(Object.assign(Error('worker: ' + reason), { workerCrash: true }));
  jobs.clear();
  console.warn('CSG-worker uitgeschakeld (' + reason + '); de bewerkingen lopen weer in de pagina.');
}

async function onMessage(e) {
  const m = e.data;
  if (m.type === 'ready') return;
  if (m.type === 'fatal') return kill('laden mislukt: ' + m.error);
  const job = jobs.get(m.id); if (!job) return;
  if (m.type === 'maker') {
    try { const soup = await job.makers[m.i](); const copy = soup.slice(); worker?.postMessage({ id: m.id, type: 'makerResult', i: m.i, soup: copy }, [copy.buffer]); }
    catch (err) { worker?.postMessage({ id: m.id, type: 'makerError', i: m.i, error: err?.message ?? String(err) }); }
    return;
  }
  jobs.delete(m.id);
  Object.assign(job.report, m.report || {});
  if (m.type === 'done') job.resolve(m.result);
  else job.reject(Error(m.error));
}

function run(op, { soups = [], cutters = [], makers = [], extra = {} }, report) {
  const w = getWorker(); if (!w) return null;
  const id = ++seq;
  return new Promise((resolve, reject) => {
    jobs.set(id, { resolve, reject, makers, report });
    // kopieën: de pagina gebruikt de soups zelf nog (weergave, ongedaan maken)
    w.postMessage({ id, op, soups: soups.filter(s => s?.length), cutters: cutters.filter(s => s?.length), nMakers: makers.length, ...extra });
  });
}

async function viaWorker(op, args, report, fallback) {
  args = { ...args, extra: args.extra ?? {} };
  const p = run(op, args, report);
  if (!p) return fallback();
  try { return await p; }
  catch (err) { if (err?.workerCrash) return fallback(); throw err; }
}

// v93: spacer (zie csg.js) gaat als laatste maker mee
const withSpacer = (makers, spacer) => spacer ? [...makers, spacer] : makers;
export function unionSubtractClip(soups, cutters, makers = [], report = {}, { spacer = null } = {}) {
  return viaWorker('unionSubtractClip', { soups, cutters, makers: withSpacer(makers, spacer), extra: { spacer: !!spacer } }, report, () => C.unionSubtractClip(soups, cutters, makers, report, { spacer }));
}
/** unionSubtractClip + kwaliteit + plaatselijk herstel (csg.healedResult), alles in de worker. */
export function unionSubtractClipHealed(soups, cutters, makers = [], report = {}, { healMax = 60, spacer = null } = {}) {
  return viaWorker('unionSubtractClipHealed', { soups, cutters, makers: withSpacer(makers, spacer), extra: { healMax, spacer: !!spacer } }, report, async () => C.healedResult(await C.unionSubtractClip(soups, cutters, makers, report, { spacer }), report, healMax));
}
export function unionSubtract(soups, cutters, report = {}) {
  return viaWorker('unionSubtract', { soups, cutters }, report, () => C.unionSubtract(soups, cutters, report));
}
/** Zelfdoorsnijding (meshcheck.js) in de worker: mesh = { positions, indices }. Geeft { pairs, truncated, faces }. */
export async function selfIntersectionsAsync(mesh, opts = {}) {
  const report = {}, fallback = async () => (await import('./meshcheck.js')).selfIntersections(mesh, opts);
  const p = run('selfIntersections', { extra: { positions: mesh.positions, indices: mesh.indices, opts } }, report);
  if (!p) return fallback();
  try { const faces = await p; return { pairs: report.pairs, truncated: report.truncated, faces }; }
  catch (err) { if (err?.workerCrash) return fallback(); throw err; }
}
/** Scan vereenvoudigen (decimate.simplifySoup) in de worker: een labscan van 1,5 miljoen facetten blokkeerde seconden. */
export async function simplifySoupAsync(soup, opts = {}) {
  const report = {}, fallback = async () => (await import('./decimate.js')).simplifySoup(soup, opts);
  const p = run('simplify', { soups: [soup], extra: { opts } }, report);
  if (!p) return fallback();
  try { const out = await p; return { soup: out, report: report.simplify, lockFrom: report.lockFrom }; }
  catch (err) { if (err?.workerCrash) return fallback(); throw err; }
}
/** v81: weefselzijde uit een gesloten product in de worker (zelfde uitkomst als intaglio.js: { soup, report }). */
export async function extractIntaglioAsync(soup, opts = {}) {
  const report = {}, fallback = async () => (await import('./intaglio.js')).extractIntaglio(soup, opts);
  const p = run('intaglio', { soups: [soup], extra: { opts } }, report);
  if (!p) return fallback();
  try { const out = await p; return { soup: out, report: report.intaglio }; }
  catch (err) { if (err?.workerCrash) return fallback(); throw err; }
}
/** v82: snijdende driehoeken herstellen (meshcheck.repairSelfIntersections) in de worker: { soup, before, after, removed, changed, maxDev }. */
export async function repairSelfIntersectionsAsync(soup, opts = {}) {
  const report = {}, fallback = async () => (await import('./meshcheck.js')).repairSelfIntersections(soup, opts);
  const p = run('repairSI', { soups: [soup], extra: { opts } }, report);
  if (!p) return fallback();
  try { const out = await p; const r = report.repairSI; return { soup: r.changed ? out : soup, ...r }; }
  catch (err) { if (err?.workerCrash) return fallback(); throw err; }
}
/** v89: dunne vinnen uit een weefselzijde (fins.js) in de worker: { soup, designedFrom, report } zoals removeFins. */
export async function removeFinsAsync(soup, opts = {}) {
  const report = {}, fallback = async () => (await import('./fins.js')).removeFins(soup, opts);
  const p = run('fins', { soups: [soup], extra: { opts } }, report);
  if (!p) return fallback();
  try {
    const out = await p, { designedFrom, ...rep } = report.fins;
    return rep.fins ? { soup: out, designedFrom, report: rep } : { soup, designedFrom: opts.designedFrom ?? null, report: rep };
  } catch (err) { if (err?.workerCrash) return fallback(); throw err; }
}
/** v98: kruisende flarden uit een scan (kruisingen.cutCrossings) in de worker: { soup, designedFrom, report }. */
export const cutCrossingsAsync = (soup, opts = {}) => crossJob('crossings', 'cutCrossings', soup, opts);
/** v98: rand aanvullen zonder kruisen (kruisingen.extendBorderSafe) in de worker: { soup, report }. */
export const extendBorderAsync = (soup, opts = {}) => crossJob('extend', 'extendBorderSafe', soup, opts);
async function crossJob(op, fn, soup, opts) {
  const report = {}, fallback = async () => (await import('./kruisingen.js'))[fn](soup, opts);
  const p = run(op, { soups: [soup], extra: { opts } }, report);
  if (!p) return fallback();
  try { const out = await p, rep = report.crossings; return { soup: op === 'crossings' && !rep.pairs ? soup : out, designedFrom: rep.designedFrom, report: rep }; }
  catch (err) { if (err?.workerCrash) return fallback(); throw err; }
}
/** Voor tests: de worker uitzetten (alles in de pagina). */
export function disableCsgWorker() { dead = true; }
