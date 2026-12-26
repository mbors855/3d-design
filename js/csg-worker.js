// v76: zware bewerkingen (Manifold, vereenvoudigen, zelfdoorsnijding) in een eigen thread, zodat de pagina niet bevriest. Op een echte kaak
// blokkeerde het samenvoegen van basis, tandvlees en elementen de pagina 4–8 s ("de scan bevroor").
// Berichten: { id, op, soups, cutters, nMakers } → { id, type: 'done', result, report } | { id, type: 'error', error }.
// Weefselblokken (makers) worden pas gemaakt als ze nodig zijn: de worker vraagt { id, type: 'maker', i } en krijgt
// { id, type: 'makerResult', i, soup } of { id, type: 'makerError', i, error } terug.
// Geen top-level await: dan konden berichten binnenkomen vóór onmessage stond (en verloren gaan).
const v = new URL(self.location.href).searchParams.get('v');
const load = import(`./csg.js${v ? '?v=' + v : ''}`);
const waiting = new Map();

function askMaker(id, i) {
  return new Promise((resolve, reject) => { waiting.set(`${id}:${i}`, { resolve, reject }); self.postMessage({ id, type: 'maker', i }); });
}

self.onmessage = async e => {
  const m = e.data;
  if (m.type === 'makerResult' || m.type === 'makerError') {
    const w = waiting.get(`${m.id}:${m.i}`); waiting.delete(`${m.id}:${m.i}`);
    if (w) m.type === 'makerResult' ? w.resolve(m.soup) : w.reject(Error(m.error));
    return;
  }
  const { id, op } = m, report = {};
  try {
    const C = await load;
    const makers = Array.from({ length: m.nMakers || 0 }, (_, i) => () => askMaker(id, i)), spacer = m.spacer ? makers.pop() : null;
    let result;
    if (op === 'simplify') {
      const D = await import(`./decimate.js${v ? '?v=' + v : ''}`), r = D.simplifySoup(m.soups[0], m.opts || {});
      report.simplify = r.report; report.lockFrom = r.lockFrom ?? null; result = r.soup;
    } else if (op === 'selfIntersections') {
      const M = await import(`./meshcheck.js${v ? '?v=' + v : ''}`), r = M.selfIntersections({ positions: m.positions, indices: m.indices }, m.opts || {});
      report.pairs = r.pairs; report.truncated = !!r.truncated; result = r.faces;
    } else if (op === 'intaglio') { // v81: weefselzijde uit een gesloten product (een oude prothese: 350.000 facetten, 3 s)
      const I = await import(`./intaglio.js${v ? '?v=' + v : ''}`), r = I.extractIntaglio(m.soups[0], m.opts || {});
      report.intaglio = r.report; result = r.soup;
    } else if (op === 'repairSI') { // v82: een handvol snijdende driehoeken herstellen (meshcheck.repairSelfIntersections)
      const M = await import(`./meshcheck.js${v ? '?v=' + v : ''}`), r = M.repairSelfIntersections(m.soups[0], m.opts || {});
      report.repairSI = { before: r.before, after: r.after, removed: r.removed, changed: r.changed, maxDev: r.maxDev ?? 0 }; result = r.soup;
    } else if (op === 'fins') { // v89: dunne vinnen uit een weefselzijde (fins.js; 300.000 facetten ± 1–2 s)
      const F = await import(`./fins.js${v ? '?v=' + v : ''}`), r = F.removeFins(m.soups[0], m.opts || {});
      report.fins = { ...r.report, designedFrom: r.designedFrom }; result = r.soup;
    } else if (op === 'crossings' || op === 'extend') { // v98: kruisende flarden scan weg / rand aanvullen zonder kruisen (kruisingen.js)
      const K = await import(`./kruisingen.js${v ? '?v=' + v : ''}`), r = op === 'extend' ? K.extendBorderSafe(m.soups[0], m.opts || {}) : K.cutCrossings(m.soups[0], m.opts || {});
      report.crossings = { ...r.report, designedFrom: r.designedFrom ?? r.report.designedFrom ?? null }; result = r.soup;
    } else if (op === 'unionSubtractClip') result = await C.unionSubtractClip(m.soups, m.cutters, makers, report, { spacer });
    else if (op === 'unionSubtractClipHealed') result = await C.healedResult(await C.unionSubtractClip(m.soups, m.cutters, makers, report, { spacer }), report, m.healMax);
    else if (op === 'unionSubtract') result = await C.unionSubtract(m.soups, m.cutters, report);
    else throw Error('onbekende bewerking ' + op);
    self.postMessage({ id, type: 'done', result, report }, [result.buffer]);
  } catch (err) {
    self.postMessage({ id, type: 'error', error: err?.message ?? String(err), report });
  }
};
load.then(() => self.postMessage({ type: 'ready' }), err => self.postMessage({ type: 'fatal', error: err?.message ?? String(err) }));
