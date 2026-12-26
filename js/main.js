// Digital Denture CAD 65 — hoofdmodule: koppelt interface, 3D-werkruimte en rekenmodules.
import { tr } from './i18n.js'; // v71: taalkeuze (moet als eerste: vertaalt de pagina vóór de rest opbouwt)
import { openStlPreview } from './preview.js';
import { initHandleTools } from './steps/handle-tools.js';
import * as THREE from 'three';
import { Viewer, makePolyline, makeDots, makeRoundDots, makeMesh, COLORS } from './viewer.js';
import { parseSTL, writeSTL, soupBounds, toBase64, fromBase64, concatSoups } from './stl.js';
import { fitReport, weld, quality, repair, toSoup, flipSoup, applyMatrixToSoup, boundaryLoops, loopLength, dropTissueIslands, looseParts } from './mesh.js';
import { shell, shellAsync } from './shell.js';
import { selfIntersections } from './meshcheck.js';
import { ContourSet, editableOutline, untangle, roundTips } from './contour.js';
import { simplifySoup, simplifyText, SCAN_LIMIT } from './decimate.js';
import { occlusalAxis, autoLandmarks, undercutMarks, vec } from './analysis.js';
import { archFrame, defaultFrame, placeTeeth, autoOcclude, contactMap, clearContactMap, framePoint, archPoint, CONCEPTS } from './setup.js';
import { FDI_UPPER, FDI_LOWER, formArch, toothDimensions, otherSide, isRightSide, scaleOf } from './teeth.js';
import { biteRim, rimGrooves, capUnderRim, gingivaBand, trayHandle, handleGeometry, HANDLE_DEFAULT, perforations, tissueStops, stopPoints } from './construct.js';
import { unionSoups, subtractSoups, loadManifold, clipToOutline, heal } from './csg.js';
import { trimToFloor, crownClearance, roomPlan } from './sockets.js';
import { labelFor, findLabelSite, labelStamp } from './label.js';
import { flattenChannels } from './channel.js';
// v76: samenvoegen/aftrekken van lepel, beetplaat en basis in een worker-thread (de pagina bevriest niet meer)
import { unionSubtract, unionSubtractClip, unionSubtractClipHealed, selfIntersectionsAsync, simplifySoupAsync, extractIntaglioAsync, repairSelfIntersectionsAsync, removeFinsAsync, cutCrossingsAsync, extendBorderAsync } from './csg-async.js';
import { demoJaw, demoAntagonist, anatomicJaw } from './demo.js';
import { makeZip } from './zip.js';
import { saveFile, PREVIEW } from './bewaren.js'; // v92: bewaren op één plek, ook in een voorbeeldpagina
import { takeHandoff } from './handoff.js';
import { Sculpt, TOOLS } from './sculpt.js';
import { analyzeScan, repairScan, extendBorder, keepComponentNear } from './prep.js';
import { extendBorderSafe } from './kruisingen.js';
import { trimByOutline, trimByEdge, axisBasis, resampleLoop } from './trim.js';
import { WaxLayer } from './wax.js';
import { splitParts, partZone, keepOutlineClear, barBlocks, footprintField, wallAroundRelief } from './parts.js';
import { tidyBorder } from './border.js';
import { carveFrena, teethOverEdge } from './frena.js';
import { gingivaSteps, signedDistanceToSheet, signedDistanceTo, footprintFields } from './gingiva.js';
import { smoothCapSteps } from './capsmooth.js';
import { TriBVH } from './bvh.js';
import { orient, flipAll, vertexNormals } from './mesh.js';
import { initSetupTools, geometrySoup } from './setup-tools.js';
import { VERSION } from './version.js';
import { readMesh, MESH_TYPES, MESH_ACCEPT } from './meshread.js'; // v92: STL, PLY, OBJ
import { guessJaw, jawFromName } from './jawguess.js'; // v92: boven- of onderkaak herkennen
import { putAutosave, autosaveInfo, getAutosave, clearAutosave } from './autosave.js'; // v92: laatste werkstuk vanzelf bewaren
import { initSimple } from './ui/eenvoudig.js'; // v92: eenvoudige bediening (standaard)
import { initPanels } from './ui/panelen.js'; // v92: instellingen per stap ingeklapt, menu op de telefoon
import { initScanTools } from './steps/scan-tools.js';
import { initContourTools } from './steps/contour-tools.js';
import { canineAnalysis, fitToCanines, refineToCanines, toothWidths, canineReach, archSides, fixedCanines } from './canines.js'; // v93: hoektanden in de modelanalyse
import { readTeeth, rimLines, crownRoom, chooseHeights, oldPlace, oldHeight, wornTeeth } from './tandmaat.js'; // v94: tandmaat uit voorbeeld, kaak en beethoogte
import { initCanineTools } from './steps/hoektanden.js';
import { initEndView } from './eindbeeld.js'; // v93: het STL-bestand in 3D aan het einde
import { smoothOutline, cleanRim } from './scan-edit.js';
import { bowIdeal, libraryTooth } from './library.js';
import { analyseRim, rimPlan, rimToothFit, rimSummary, splitJaws, analyseOppRim, rimDentitionFit, rimSymmetryAxis } from './biterim.js';
import { analyseJaw, fitDentition, proposeOutline, tissueZones, idealizeScan, ZONE_LABEL, RULES, setupArch, crestArch, occlusalPlaneRule, staticsReport } from './anatomy.js';

const $ = id => document.getElementById(id);
const num = id => { const v = $(id).valueAsNumber; return Number.isFinite(v) ? v : Number($(id).value); };
const fmt = (v, d = 1) => Number(v).toLocaleString('nl-NL', { minimumFractionDigits: d, maximumFractionDigits: d });
const int = v => Number(v).toLocaleString('nl-NL');

const STEPS = [['opdracht', 'Opdrachtbon'], ['scan', 'Scan & mesh'], ['analyse', 'Analyse'], ['lepel', 'Lepel'], ['beetplaat', 'Beetplaat'], ['opstelling', 'Opstelling'], ['basis', 'Basis'], ['bewerken', 'Bewerken'], ['controle', 'Controle'], ['productie', 'Productie']];
const CONTOUR_KINDS = ['lepel', 'beetplaat', 'basis'];
// Per werkstuk alleen de stappen die erbij horen: lepel = plaat (met of zonder handvat), beetplaat = alleen de plaat,
// prothese = basis met elementen.
const WORK_STEPS = {
  lepel: ['opdracht', 'scan', 'analyse', 'lepel', 'bewerken', 'controle', 'productie'],
  beetplaat: ['opdracht', 'scan', 'analyse', 'beetplaat', 'bewerken', 'controle', 'productie'],
  prothese: ['opdracht', 'scan', 'analyse', 'opstelling', 'basis', 'bewerken', 'controle', 'productie'],
};
const workSteps = () => WORK_STEPS[$('work').value === 'partieel' ? 'prothese' : $('work').value] ?? STEPS.map(x => x[0]);
const isDenture = () => ['prothese', 'partieel'].includes($('work').value);
const LM_COLORS = { R: 0xff6b6b, M: 0xffd166, L: 0x4dabf7 };
const MARK_COLORS = { boundary: 0x55d8f5, bar: 0xff6877, reference: 0xffce72 };
const MODE_SHORT = { papil: 'Tik op de papil', handle: '✋ Handvat · sleep de oranje bol', contour: '✏️ Tekenen · twee vingers = draaien/zoomen', scanedit: 'Scan bewerken · Esc = stoppen', sculpt: 'Bewerken · buiten het werkstuk draaien', wax: 'Was · buiten de scan draaien', grind: 'Inslijpen · buiten de elementen draaien' };
const MODE_TEXT = { papil: 'Tik op de papil: het bultje achter de kam, op de middellijn', handle: 'Handvat vormen: sleep de oranje bol · twee vingers op het handvat = breedte/zijwaarts · buiten het handvat draaien', scanedit: 'Scan bewerken: zie de aanwijzing onderaan · Esc = stoppen', grind: 'Inslijpen: sleep over een element (kleur = contact met de tegenkaak) · buiten de elementen draaien', wax: 'Was bewerken: sleep over scan of was · buiten de scan draaien · Shift keert toevoegen/wegnemen om', contourHint: ' · slepen = draaien, knijpen/scrollen = zoomen', sculpt: 'Bewerken: sleep over het werkstuk · buiten het werkstuk draaien · Shift keert toevoegen/wegnemen om', contour: 'Tekenen: trek de lijn met vinger of muis · begin óp de lijn = dat stuk overtekenen · tik = punt · twee vingers of rechtermuisknop = draaien · knijpen/scrollen = zoomen', landmark: 'Tik op de kam voor punt ', mark: 'Markeren: sleep over de scan', reference: 'Tik om een referentiepunt te zetten' };

const S = {
  scan: null, scanName: 'scan.stl', history: [], future: [], parts: [], // v72: parts = losse onderdelen (steg)
  antagonist: null, antagonistName: null,
  axis: null, landmarks: {}, marks: [], marksRedo: [],
  contours: new ContourSet(), plates: {},
  teeth: [], teethHistory: [], teethFuture: [], teethInitial: null, frame: null,
  undercut: null, mode: 'orbit', modeArg: null, step: 'opdracht', selected: null, gizmoMode: null,
  selectedTeeth: new Set(), exported: false, checksOk: false,
  canines: { hand: {} }, // v93: zelf gezette punten van de modelanalyse (R, L = hoektanden, P = papil, M = middellijn)
};

const viewer = new Viewer($('viewport'));
let tools = null; // opstelgereedschap (v65), wordt onderaan gestart
let scanTools = null; // scanbewerking (v65.3)
let contourTools = null, handleTools = null; // omtrek tekenen/slepen (v67)
let canineTools = null; // v93: hoektanden en middellijn (steps/hoektanden.js)
let endView = null; // v93: STL-bestand in beeld aan het einde (eindbeeld.js)
let simple = null; // v92: eenvoudige bediening (ui/eenvoudig.js)
window.ddcad = { S, viewer, get buildBasis() { return buildBasis; }, get dropSevens() { return dropUnsupportedSevens; }, get tools() { return tools; }, get endView() { return endView; }, canines: () => { const c = canineNow(), o = canineOffsets(); return c && { bron: c.source, breedte: c.width, R: o?.R ?? null, L: o?.L ?? null, voor: S.frontScale, achter: S.libScale }; }, get handleTools() { return handleTools; }, setPartMode: (i, m) => setPartMode(i, m), get scanForPlates() { return scanForPlates; }, get surfaceFor() { return surfaceFor; }, get sharedMidline() { return sharedMidline; }, get oppRim() { return oppRim; } }; // voor ontwikkeling en tests

// ---------- algemene hulpmiddelen ----------
let toastTimer;
function toast(message, error = false) {
  const t = $('toast'); t.textContent = message; t.classList.toggle('error', error); t.classList.remove('hide');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add('hide'), error ? 6000 : 3200);
}
function status(message, error = false) { $('status').textContent = message; $('status').classList.toggle('error', error); }
async function busy(text, fn) {
  $('busyText').textContent = text; $('busy').classList.remove('hide');
  await new Promise(r => requestAnimationFrame(() => setTimeout(r, 20)));
  try { return await fn(); }
  catch (e) { console.error(e); status(e.message, true); toast(e.message, true); return undefined; }
  finally { $('busy').classList.add('hide'); }
}
// Even ademhalen tussen zware rekenstappen (v68): de browser verwerkt aanrakingen/klikken en tekent de voortgang,
// zodat Edge/Chrome niet meer 'Deze pagina reageert niet' tonen. Ook in een tabblad op de achtergrond gaat hij door.
// v76: hoe lang rekent een stap aan één stuk door (zonder de browser lucht te geven)? window.__ticks, voor de tests
let tickT = 0, tickL = '';
window.__ticks = [];
// v78: voor de tests (DUMP=1): elementen lokaal + matrix, om contacten buiten de app na te meten
window.__teethDump = (list = S.teeth) => list.map(t => { t.updateWorldMatrix(true, false); return { fdi: t.userData.fdi, soup: Array.from(t.userData.soup ?? []), m: t.matrixWorld.elements.slice() }; });
window.__oppDump = () => window.__teethDump(S.opp); // v83: elementen van de tegenkaak
function tick(text) {
  const now = performance.now(); if (tickT && now - tickT > 250) window.__ticks.push([tickL, Math.round(now - tickT)]);
  if (text) { $('busyText').textContent = text; tickL = text; }
  return new Promise(r => { let done = false; const go = () => { if (!done) { done = true; setTimeout(() => { tickT = performance.now(); r(); }, 0); } }; requestAnimationFrame(go); setTimeout(go, 60); });
}
const WHERE = /iPhone|iPad|iPod/.test(navigator.userAgent) ? 'Bestanden → Downloads' : /Android/.test(navigator.userAgent) ? 'Mijn bestanden → Downloads' : 'je map Downloads';
function download(data, name, type) {
  const blob = data instanceof Blob ? data : new Blob([data], { type: type ?? 'application/octet-stream' });
  saveFile(blob, name).then(ok => { if (ok) toast(PREVIEW ? `Opgeslagen: ${ok}` : `Opgeslagen: ${name} (${fmt(blob.size / 1048576, 1)} MB) → ${WHERE}`); }, e => toast(`Downloaden lukt hier niet (${e?.code ?? e}).`, true));
}
const safe = s => String(s || 'project').replace(/[^a-z0-9_-]+/gi, '_').slice(0, 48);
const jaw = () => $('jaw').value === 'onder' ? 'lower' : 'upper';
const landmarksComplete = () => ['R', 'M', 'L'].every(k => S.landmarks[k]);
function result(id, html, ok = true) { $(id).innerHTML = `<span class="${ok ? 'ok' : 'err'}">${html}</span>`; }

// ---------- stappen ----------
function buildSteps() {
  for (const [i, [id, title]] of STEPS.entries()) {
    for (const host of [$('steps'), $('mobileSteps')]) {
      const b = document.createElement('button');
      b.className = 'step'; b.dataset.step = id;
      b.innerHTML = `<span class="dot">${i + 1}</span><span>${title}</span>`;
      b.onclick = () => { chooseWorkFor(id); showStep(id); if (host.id === 'mobileSteps') $('right').scrollIntoView({ behavior: 'smooth', block: 'start' }); };
      host.appendChild(host.id === 'steps' ? wrapLi(b) : b);
    }
  }
}
// Een werkstukstap aantikken kiest dat werkstuk (Lepel, Beetplaat of Prothese via Opstelling/Basis).
function chooseWorkFor(id) {
  const w = $('work').value, want = id === 'lepel' || id === 'beetplaat' ? id : (id === 'opstelling' || id === 'basis') && !isDenture() ? 'prothese' : null;
  if (!want || want === w) return;
  $('work').value = want; persist(); syncWorkSteps();
  status(`Werkstuk gewisseld naar ${$('work').selectedOptions[0].text}.`);
}
function wrapLi(b) { const li = document.createElement('li'); li.appendChild(b); return li; }
function showStep(id) {
  if (S.sculpt && id !== 'bewerken') finishSculpt(true);
  S.step = id;
  if (id === 'bewerken') fillSculptTargets();
  for (const p of document.querySelectorAll('.panel')) p.classList.toggle('active', p.dataset.panel === id);
  for (const b of document.querySelectorAll('[data-step]')) b.classList.toggle('active', b.dataset.step === id);
  $('contourBar').classList.toggle('hide', !CONTOUR_KINDS.includes(id));
  if (S.mode !== 'orbit' && !(S.mode === 'contour' && CONTOUR_KINDS.includes(id)) && !(S.mode === 'sculpt' && id === 'bewerken') && !(S.mode === 'wax' && id === 'analyse')) setMode('orbit');
  if (id !== 'opstelling') selectTooth(null);
  tools?.onStep(id);
  if (id !== 'scan') scanTools?.off();
  applyLayers();
  if (id === 'productie') renderOutputs();
  if (id === 'controle') runChecks();
  updateContourUI(); refreshScanColors(); refreshOverlay(); syncPlateVisibility(); updateDone();
  syncHeaderNav(); endView?.sync();
  { const bar = $('mobileSteps'), b = bar.querySelector('.active'); if (b) bar.scrollLeft = b.offsetLeft - (bar.clientWidth - b.offsetWidth) / 2; } // v92: actieve stap in beeld op de telefoon
  autoStep(id);
}
// Bij het openen van Lepel/Beetplaat/Basis zonder werkstuk: zelf de rand volgens de anatomie zetten en het werkstuk maken.
let autoStepBusy = false;
function autoStep(id) {
  if (autoStepBusy || S.autoRunning || simple?.active || !S.scan || !['lepel', 'beetplaat', 'basis'].includes(id) || !$('autoOnStep')?.checked) return;
  if (S.plates[id] || (id === 'basis' && S.plates.monoblock)) return;
  if (id === 'basis' && !S.teeth.length) return;
  const hasContour = !!S.contours.get(id)?.closed;
  autoStepBusy = true;
  setTimeout(() => busy(`Rand ${id === 'basis' ? 'basis' : id} automatisch…`, async () => {
    try {
      const t0 = performance.now();
      // scan voorbereiden alleen als er nog niets aan gedaan is (was en bewerkingen blijven altijd behouden)
      if (S.prepared !== S.scan && !S.frame) { await prepareScan({ forKind: id }); S.prepared = S.scan; }
      await tick('Referentiepunten op de kam…'); ensureFrame();
      if (!hasContour) { await tick(`Rand ${id === 'basis' ? 'basis' : id} bepalen…`); autoContour(id); }
      await tick(`${id === 'lepel' ? 'Lepel' : id === 'beetplaat' ? 'Beetplaat' : 'Prothesebasis'} opbouwen…`);
      await ({ lepel: buildLepel, beetplaat: buildBeet, basis: buildBasis })[id]();
      console.info(`automatisch ${id}: ${Math.round(performance.now() - t0)} ms`);
      const edge = S.contours.get(id)?.edge;
      status(`${id === 'lepel' ? 'Lepel' : id === 'beetplaat' ? 'Beetplaat' : 'Prothesebasis'} automatisch gemaakt: ${edge ? `rand langs de scanrand${edge.inset ? ` (${fmt(edge.inset)} mm erbinnen)` : ' (plaatrand = scanrand)'}` : 'rand volgens de anatomie'}. Sleep de lijn om de rand aan te passen (of ✏️ Teken om een stuk over te tekenen) en tik daarna op Genereer.`);
    } finally { autoStepBusy = false; }
  }), 50);
}
function updateDone() {
  const done = {
    opdracht: !!$('caseName').value || S.selectedTeeth.size > 0, scan: !!S.scan, analyse: landmarksComplete(),
    lepel: !!S.plates.lepel, beetplaat: !!S.plates.beetplaat, opstelling: S.teeth.length > 0,
    basis: !!(S.plates.monoblock || S.plates.basis), controle: S.checksOk, productie: S.exported,
  };
  for (const b of document.querySelectorAll('[data-step]')) b.classList.toggle('done', !!done[b.dataset.step]);
  const p = $('caseName').value || 'zonder code';
  $('summary').textContent = `${p} · ${$('work').selectedOptions[0].text} · ${$('jaw').selectedOptions[0].text} · ${S.selectedTeeth.size} elementen`;
}

// ---------- opdrachtbon / FDI ----------
const ROWS = [[18, 17, 16, 15, 14, 13, 12, 11], [21, 22, 23, 24, 25, 26, 27, 28], [48, 47, 46, 45, 44, 43, 42, 41], [31, 32, 33, 34, 35, 36, 37, 38]];
function buildToothMap() {
  const host = $('toothmap');
  for (const pair of [[0, 1], [2, 3]]) {
    const row = document.createElement('div'); row.className = 'toothrow' + (pair[0] === 2 ? ' split' : '');
    for (const r of pair) for (const id of ROWS[r]) {
      const b = document.createElement('button'); b.className = 'tooth'; b.textContent = id; b.dataset.tooth = id;
      b.onclick = () => { S.selectedTeeth.has(id) ? S.selectedTeeth.delete(id) : S.selectedTeeth.add(id); updateTeethMap(); persist(); };
      row.appendChild(b);
    }
    host.appendChild(row);
  }
}
function updateTeethMap() {
  const upper = jaw() === 'upper';
  for (const id of [...S.selectedTeeth]) if ((id < 30) !== upper) S.selectedTeeth.delete(id);
  for (const b of document.querySelectorAll('[data-tooth]')) { const id = +b.dataset.tooth; b.disabled = (id < 30) !== upper; b.classList.toggle('selected', S.selectedTeeth.has(id)); }
  const ids = [...S.selectedTeeth].sort((a, b) => a - b);
  $('selection').textContent = 'Geselecteerd: ' + (ids.join(', ') || 'geen (opstelling gebruikt de hele kaak)');
  updateDone();
}
$('jaw').addEventListener('change', updateTeethMap);
// v93: andere kaak: het boogframe (links en rechts), de analyse en zelf gezette hoektandpunten gelden niet meer
$('jaw').addEventListener('change', () => { if (!S.scan || !S.frame) return; S.canines = { hand: {} }; S.anatomy = null; S.frame = null; computeFrame(); updateCanineInfo(); refreshOverlay(); });
$('selectJaw').onclick = () => { for (const id of jaw() === 'upper' ? FDI_UPPER : FDI_LOWER) S.selectedTeeth.add(id); updateTeethMap(); persist(); };
$('clearTeeth').onclick = () => { S.selectedTeeth.clear(); updateTeethMap(); persist(); };

// ---------- instellingen bewaren ----------
const STORE = 'ddcad60-settings';
// data-persist: een voorkeur, onthouden op dit apparaat. v94: data-case: hoort bij één patiënt (tandmaat, tandlengte, beethoogte): wel in
// het project, maar bij een nieuwe scan weer op de beginwaarde. Anders kreeg de volgende patiënt ongemerkt dezelfde 2 mm extra beethoogte.
function settings(which = '[data-persist], [data-case]') { const o = {}; for (const e of document.querySelectorAll(which)) o[e.id] = e.type === 'checkbox' ? e.checked : e.value; return o; }
function resetCase() { for (const e of document.querySelectorAll('[data-case]')) e.value = e.defaultValue; }
function applySettings(o) { for (const [id, v] of Object.entries(o || {})) { const e = $(id); if (!e?.matches('[data-persist], [data-case]')) continue; if (e.type === 'checkbox') e.checked = !!v; else e.value = v; } syncConceptUI(); }
function persist() { try { localStorage.setItem(STORE, JSON.stringify({ v61: true, v63: true, settings: settings('[data-persist]'), teeth: [...S.selectedTeeth] })); } catch { /* geen opslag */ } }
for (const e of document.querySelectorAll('[data-persist]')) e.addEventListener('change', () => { persist(); updateDone(); });

// ---------- scan ----------
const SIMPLIFIED = new WeakMap(); // scan → rapport van het vereenvoudigen (nauwkeurigheidsmelding bij het werkstuk)
const ORIGINALS = new WeakSet();  // onbewerkte scans zoals geopend (terugzetten daarnaartoe = niet vereenvoudigd)
function setScan(soup, name, { reset = true, designedFrom = null, keepWax = false, parts = null } = {}) {
  // een bewerking op een vereenvoudigde scan blijft 'vereenvoudigd' (zelfde foutgrens t.o.v. het origineel)
  if (soup && !reset && S.scan && !SIMPLIFIED.has(soup) && !ORIGINALS.has(soup) && SIMPLIFIED.has(S.scan)) SIMPLIFIED.set(soup, SIMPLIFIED.get(S.scan));
  if (soup && reset) ORIGINALS.add(soup);
  // keepWax: de scanpunten zelf zijn niet verschoven (repareren/bijsnijden): was per punt overnemen in plaats van wissen
  if (S.wax && S.wax.soup !== soup && keepWax && soup && !reset && S.wax.stats().points) { S.wax = S.wax.transferTo(soup); S.waxSoup = S.wax.stats().points ? S.wax.waxedSoup() : null; S.waxMoved = true; }
  else if (S.wax && S.wax.soup !== soup) { S.wax = null; S.waxSoup = null; viewer.clearGroup('wax'); }
  S.scan = soup; S.scanName = name || S.scanName; S.designedFrom = designedFrom;
  viewer.setScan(soup, { keepView: !reset });
  $('emptyHint').classList.toggle('hide', !!soup);
  if (reset) {
    S.history = []; S.future = []; S.landmarks = {}; S.marks = []; S.marksRedo = []; S.axis = null; S.frame = null; S.libScale = 1; S.frontScale = null; S.sizeFit = null; S.canines = { hand: {} }; S.canineFit = null; S.preparedFrom = null; setCopySource(null); resetCase(); S.toothLen = null;
    S.contours.reset(); clearPlates(); clearTeeth();
    S.parts = parts ?? [];
  } else reopenContours();
  viewer.setParts(S.parts); updatePartsUI();
  S.undercut = null;
  if (S.waxMoved) { S.waxMoved = false; showWax(); }
  applyLayers();
  updateScanInfo(); refreshScanColors(); refreshOverlay(); updateDone();
  syncHeaderNav(); // v72: ↶ ↷ op het beeld tonen zodra er een scan is
}
function reopenContours() { for (const k of S.contours.shapes.keys()) S.contours.invalidate(k); updateContourUI(); }
function updateScanInfo() {
  if (!S.scan) { $('scanInfo').textContent = 'Nog geen scan geladen.'; return; }
  const b = soupBounds(S.scan), d = b.size.map(v => fmt(v)).join(' × ');
  const max = Math.max(...b.size);
  const unit = max > 250 ? ' ⚠ Zeer groot: staat de scan in millimeters?' : max < 10 ? ' ⚠ Zeer klein: controleer de eenheden.' : '';
  $('scanInfo').textContent = `${S.scanName} · ${int(S.scan.length / 9)} driehoeken · ${d} mm.${unit}`;
}
// ---------- vereenvoudigen (grote scans) ----------
// Scans van labscanners hebben vaak 1–3 miljoen facetten; een plaat daarop is te zwaar. Vereenvoudigen met een harde
// foutgrens (decimate.js): rand exact, alleen originele punten, elk weggehaald punt binnen de tolerantie.
function simplifyOptions(forPlates = false) {
  const tol = Math.min(0.05, Math.max(0.002, num('simpTol') || 0.01)), target = Math.max(20000, Math.round(num('simpTarget') || 300000));
  // alleen als het anders niet onder de grens komt mag de tolerantie (voor een plaat) oplopen tot 0,025 mm
  return { tolerance: tol, targetFaces: Math.min(target, forPlates ? SCAN_LIMIT : Infinity), maxFaces: SCAN_LIMIT, maxTolerance: forPlates ? Math.max(tol, 0.025) : tol };
}
function simplifyReport(rep, prefix = '') {
  const txt = prefix + simplifyText(rep) + (rep.tolerance > num('simpTol') + 1e-9 ? ` · tolerantie verhoogd tot ${fmt(rep.tolerance, 3)} mm om onder ${int(SCAN_LIMIT)} te komen` : '') + '. ↶ Terug zet de originele scan terug.';
  $('simpReport').textContent = txt;
  return txt;
}
// Vervangt de scan door een vereenvoudigde versie; de originele scan blijft in de geschiedenis (↶).
function reduceScan({ forPlates = false } = {}) {
  if (!S.scan) throw Error('Laad eerst een scan.');
  const opts = simplifyOptions(forPlates);
  if (S.scan.length / 9 <= opts.targetFaces) { $('simpReport').textContent = `De scan heeft ${int(S.scan.length / 9)} facetten: dat is al niet meer dan het streefaantal.`; return null; }
  const r = simplifySoup(S.scan, { ...opts, lockFrom: S.designedFrom });
  if (r.report.after >= r.report.before) { $('simpReport').textContent = 'Binnen deze afwijking valt er niets weg te halen.'; return null; }
  const prev = SIMPLIFIED.get(S.scan); // twee keer vereenvoudigd: de afwijkingen tellen hooguit op
  SIMPLIFIED.set(r.soup, prev ? { ...r.report, maxDeviation: r.report.maxDeviation + prev.maxDeviation, before: prev.before } : r.report);
  const wax = S.wax?.stats().points;
  S.history.push({ soup: S.scan, aux: snapshotAux() }); noteAction('scan'); if (S.history.length > 8) S.history.shift(); S.future = [];
  setScan(r.soup, S.scanName, { reset: false, designedFrom: r.lockFrom });
  if (wax) toast('Let op: de was hoorde bij de oude scan en is verwijderd. Breng hem opnieuw aan (Analyse).', true);
  simplifyReport(r.report);
  return r;
}
// Vóór elke plaat: past de scan niet, dan eerst vereenvoudigen (anders lukt de plaat niet).
function ensureWorkableScan() {
  const src = scanForPlates();
  if (!src || src.length / 9 <= SCAN_LIMIT) return;
  const r = reduceScan({ forPlates: true });
  if (r) toast(`De scan was te groot voor een plaat en is vereenvoudigd: ${simplifyText(r.report)}.`);
}
$('simpRun').onclick = () => busy('Scan vereenvoudigen…', async () => {
  const keep = keepDesign(), r = reduceScan();
  if (!r) return;
  status(`Scan vereenvoudigd: ${simplifyText(r.report)}.`);
  restoreDesign(keep);
});
// Bij het openen: een zware scan meteen vereenvoudigen (instelbaar). Geeft { soup, original, text }.
async function autoSimplify(soup) {
  if (!$('simpAuto').checked || soup.length / 9 <= SCAN_LIMIT) return { soup, original: null, text: '' };
  const r = await simplifySoupAsync(soup, simplifyOptions(true)); // v76: in de worker (de pagina bleef seconden hangen)
  SIMPLIFIED.set(r.soup, r.report);
  return { soup: r.soup, original: soup, text: simplifyReport(r.report, 'Automatisch vereenvoudigd: '), report: r.report };
}
async function loadScanFile(file) {
  return busy('Scan inlezen…', async () => {
    const read = readMesh(await file.arrayBuffer(), file.name); // v92: STL, PLY of OBJ; meters of centimeters worden mm
    let soup = read.soup;
    const raw = soup.length / 9;
    // v72: gesloten onderdelen (steg) naast de kaak apart zetten, vóór vereenvoudigen en voorbereiden
    const sp = splitParts(soup); soup = sp.scan;
    const parts = sp.parts.map(p => ({ ...p, id: ++PART_SEQ, mode: 'scan' }));
    ORIGINALS.add(soup);
    if ($('simpAuto').checked && raw > SCAN_LIMIT) { $('busyText').textContent = `Grote scan (${int(raw)} facetten) vereenvoudigen…`; await new Promise(r => setTimeout(r, 30)); }
    const auto = await autoSimplify(soup); soup = auto.soup;
    setScan(soup, file.name, { parts });
    if (auto.original) S.history = [{ soup: auto.original, aux: snapshotAux() }];
    else $('simpReport').textContent = '';
    let closed = false;
    try { closed = soup.length / 9 < 1_500_000 && quality(weld(soup, 1e-5)).open === 0; } catch { /* alleen hint */ }
    $('intaglioInfo').textContent = closed ? 'Dit is een gesloten model. Is het een bestaande lepel/beetplaat? Haal dan hierboven de weefselzijde eruit.' : '';
    status(`Scan geladen: ${file.name} · ${int(raw)} driehoeken${auto.original ? ` → ${int(soup.length / 9)} (vereenvoudigd, max. afwijking ${fmt(auto.report.maxDeviation, 3)} mm; ↶ Terug bij Scan & mesh = origineel)` : ''}.${closed ? ' Gesloten model: kies bij Scan & mesh "Weefselzijde uit product halen" om er een nieuwe plaat op te maken.' : ''}${parts.length ? ' ' + partsLoadedText(parts) : ''}${read.factor !== 1 ? ` De maten stonden in ${read.factor === 1000 ? 'meters' : 'centimeters'} en zijn omgerekend naar millimeters.` : ''}`);
    S.unitFactor = read.factor; recognizeJaw(file.name);
    if (S.step === 'opdracht') showStep('scan');
    return true;
  });
}
// v92: boven- of onderkaak herkennen (vorm, en 'bk'/'ok' in de bestandsnaam). Zeker genoeg → meteen goed zetten; anders
// blijft de keuze van de opdrachtbon staan en vraagt de eenvoudige bediening het.
function recognizeJaw(name = '') {
  const g = guessJaw(S.scan), n = jawFromName(name);
  const shape = g && g.sure >= 0.5 ? g.jaw : null, clash = shape && n && shape !== n, found = clash ? null : shape ?? n;
  S.jawGuess = { jaw: found, shape: g?.jaw ?? null, name: n, sure: g?.sure ?? 0, clash: !!clash };
  if (found && found !== jaw()) {
    $('jaw').value = found === 'upper' ? 'boven' : 'onder'; $('jaw').dispatchEvent(new Event('change', { bubbles: true }));
    status(`${$('status').textContent} ${found === 'upper' ? 'Bovenkaak' : 'Onderkaak'} herkend: de kaak op de opdrachtbon is aangepast.`);
  }
  return S.jawGuess;
}
$('intaglioBtn').onclick = () => busy('Weefselzijde zoeken…', async () => {
  if (!S.scan) throw Error('Laad eerst een gesloten product (STL).');
  const q = quality(weld(S.scan, 1e-5));
  if (q.open > 0) throw Error('Deze STL is al open (een scan of oppervlak). Weefselzijde halen werkt op een gesloten product.');
  const before = S.scan, name = S.scanName;
  const { soup, report } = await extractIntaglioAsync(S.scan, { side: +$('intaglioSide').value }); // v81: in de worker (3 s)
  if (soup.length / 9 < 500) throw Error('Geen bruikbare weefselzijde gevonden. Kies de andere zijde.');
  setScan(soup, name.replace(/\.stl$/i, '') + '_weefselzijde.stl');
  S.history = [{ soup: before, aux: snapshotAux() }]; S.future = []; noteAction('scan');
  setCopySource(before, name); // v81: een oude prothese blijft het voorbeeld voor de opstelling (kopieprothese)
  const holes = boundaryLoops(weld(soup, 1e-5)).loops.length - 1;
  // De occlusale richting is bekend (van het weefsel af); zet meteen de referentiepunten zodat beetwal en handvat werken.
  let lmNote = '';
  try {
    S.axis = [0, 0, -(+$('intaglioSide').value)];
    const lm = autoLandmarks(analysisScan(), { ...occlusalAxisCached(), axis: S.axis });
    S.landmarks = { R: lm.R, M: lm.M, L: lm.L, ...(lm.dir ? { dir: lm.dir } : {}) }; S.frame = null; computeFrame(false);
    updateLandmarkInfo(); updateAxisInfo(); refreshOverlay(); updateDone();
    lmNote = ' Referentiepunten automatisch gezet (controleer bij Analyse).';
  } catch (e) { lmNote = ' Referentiepunten niet automatisch te bepalen: zet ze bij Analyse.'; }
  const ch = analysisChannel(), chTxt = ch?.area ? ` · kanaal voor een steg herkend (${int(Math.round(ch.area))} mm², tot ${fmt(ch.rise, 1)} mm boven het tandvlees): de analyse kijkt eronder, het werkstuk gaat er weer overheen` : '';
  $('intaglioInfo').textContent = `Weefselzijde: ${int(report.kept)} van ${int(report.input)} facetten${report.patched ? `, ${int(report.patched)} ondersnijdingsvlakken meegenomen` : ''}${holes > 0 ? ` · ${holes} doorgaande openingen (perforaties) worden bij de plaat gedicht` : ' · één doorlopende rand'}${chTxt}. ↶ Terug zet het product terug.${lmNote}`;
  status('Weefselzijde klaar. Ga naar Lepel of Beetplaat: de rand volgt het originele product, er hoeft geen omtrek getekend te worden.');
});
$('fileScan').addEventListener('change', e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) loadScanFile(f); });
$('demoBtn').onclick = () => busy('Demo-kaak maken…', async () => {
  const j = jaw(), { soup } = anatomicJaw({ jaw: j, torus: j === 'upper', frenaAt: j === 'upper' ? 0.7 : 0.63 }); // v93: wangbandjes bij de eerste premolaar
  setScan(soup, j === 'upper' ? 'demo_bovenkaak.stl' : 'demo_onderkaak.stl');
  status(`Anatomische demo-${j === 'upper' ? 'bovenkaak (met torus)' : 'onderkaak'} geladen, met vestibulum en frenula. Kies Analyse → 🧭 Analyseer kaak, of bij Lepel/Beetplaat → 🧭 Automatisch.`);
});
// Slepen-en-neerzetten van STL-bestanden.
$('viewport').addEventListener('dragover', e => { e.preventDefault(); document.body.classList.add('dropping'); });
$('viewport').addEventListener('dragleave', () => document.body.classList.remove('dropping'));
$('viewport').addEventListener('drop', e => { e.preventDefault(); document.body.classList.remove('dropping'); const f = e.dataTransfer.files?.[0]; if (!f) return; if (!MESH_TYPES.test(f.name)) return toast('Dit bestand kan ik niet openen. Kies een STL, PLY of OBJ.', true); if (simple?.active) simple.openScan(f); else loadScanFile(f); });

function snapshotAux() { const a = JSON.parse(JSON.stringify({ landmarks: S.landmarks, canines: S.canines, marks: S.marks, axis: S.axis, contours: S.contours.toJSON(), designedFrom: S.designedFrom ?? null })); a.parts = S.parts; return a; }
function restoreAux(a) { S.designedFrom = a.designedFrom ?? null; S.landmarks = a.landmarks; S.canines = a.canines ?? { hand: {} }; S.marks = a.marks; S.axis = a.axis; S.contours.reset(); for (const c of a.contours) { const s = S.contours.ensure(c.kind); s.points = c.points; s.closed = !!c.closed; s.axis = c.axis ?? null; s.edge = c.edge ?? null; }  if (a.parts) S.parts = a.parts; }
// Scan bewerken zonder het ontwerp kwijt te raken: de opstelling blijft (bij verplaatsen/draaien/schalen gaat hij mee)
// en lepel, beetplaat en basis worden daarna automatisch opnieuw gegenereerd op de bijgewerkte scan.
function keepDesign(matrix = null) {
  const kinds = ['lepel', 'beetplaat', 'basis'].filter(k => k === 'basis' ? S.plates.basis || S.plates.monoblock : S.plates[k]);
  const teeth = [...S.teeth, ...(S.opp || [])];
  if (matrix && teeth.length) {
    if (matrix.determinant() < 0) clearTeeth(); // spiegelen: elementen zouden binnenstebuiten raken
    else { tools?.centric(); for (const t of teeth) { t.applyMatrix4(matrix); t.updateMatrixWorld(); } }
  }
  return { kinds };
}
function restoreDesign(keep) {
  if (S.frame && landmarksComplete()) { const f = computeFrame(); if (f) S.frame = f; }
  tools?.resetRows();
  if (!keep?.kinds.length) { viewer.render(); return; }
  // terug naar de zware originele scan: niet meteen opnieuw bouwen (dat zou hem direct weer vereenvoudigen)
  if (S.scan && S.scan.length / 9 > SCAN_LIMIT) { viewer.render(); status(`Originele scan terug (${int(S.scan.length / 9)} facetten). De werkstukken blijven zoals ze waren; bij Genereer wordt de scan eerst vereenvoudigd.`); return; }
  const build = { lepel: buildLepel, beetplaat: buildBeet, basis: buildBasis };
  setTimeout(() => busy('Werkstukken opnieuw maken op de bijgewerkte scan…', async () => {
    for (const k of keep.kinds) { if (k === 'basis' && !S.teeth.length) continue; if (!S.contours.get(k)?.closed) autoContour(k); await build[k](); }
    status(`Scan bijgewerkt; ${keep.kinds.map(k => k === 'basis' ? 'prothesebasis' : k).join(', ')} opnieuw gemaakt. De opstelling is behouden.`);
  }), 30);
}
function transformScan(matrix, label, { winding = false } = {}) {
  if (!S.scan) return status('Laad eerst een scan.', true);
  S.history.push({ soup: S.scan, aux: snapshotAux() }); noteAction('scan'); if (S.history.length > 8) S.history.shift(); S.future = [];
  const soup = winding ? flipSoup(S.scan) : applyMatrixToSoup(S.scan, matrix.elements);
  if (!winding) {
    const tp = p => p && new THREE.Vector3(...p).applyMatrix4(matrix).toArray();
    for (const k of Object.keys(S.landmarks)) S.landmarks[k] = k === 'dir' ? new THREE.Vector3(...S.landmarks.dir).transformDirection(matrix).toArray() : tp(S.landmarks[k]);
    for (const k of Object.keys(S.canines.hand)) S.canines.hand[k] = tp(S.canines.hand[k]); // v93
    for (const m of S.marks) m.points = m.points.map(tp);
    for (const s of S.contours.shapes.values()) s.points = s.points.map(tp);
    if (S.axis) S.axis = new THREE.Vector3(...S.axis).transformDirection(matrix).toArray();
    // v72: onderdelen (steg) bewegen mee; spiegelen keert de facetten om, dan weer naar buiten richten
    if (S.parts.length) S.parts = S.parts.map(p => { const t = applyMatrixToSoup(p.soup, matrix.elements); return { ...p, soup: matrix.determinant() < 0 ? flipSoup(t) : t }; });
    // v81: de oude prothese (voorbeeld voor de opstelling) beweegt mee
    if (S.copySource) { const t = applyMatrixToSoup(S.copySource.soup, matrix.elements); S.copySource = { soup: matrix.determinant() < 0 ? flipSoup(t) : t, name: S.copySource.name, uid: ++COPY_UID }; }
  }
  const keep = keepDesign(matrix);
  setScan(soup, S.scanName, { reset: false });
  status(label);
  restoreDesign(keep);
}
const center = () => { const b = soupBounds(S.scan); return new THREE.Vector3(...b.center); };
const about = (m) => { const c = center(); return new THREE.Matrix4().makeTranslation(c.x, c.y, c.z).multiply(m).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z)); };
$('meshMove').onclick = () => { const v = ['moveX', 'moveY', 'moveZ'].map(num); if (!v.every(Number.isFinite)) return status('Ongeldige verplaatsing.', true); transformScan(new THREE.Matrix4().makeTranslation(...v), `Scan verplaatst ${v.join(' / ')} mm.`); };
$('meshRotate').onclick = () => { const deg = num('rotateDegrees'), axis = [[1, 0, 0], [0, 1, 0], [0, 0, 1]][+$('rotateAxis').value]; if (!Number.isFinite(deg)) return; transformScan(about(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(...axis), deg * Math.PI / 180)), `Scan ${deg}° geroteerd.`); };
$('meshScaleBtn').onclick = () => { const k = num('meshScale'); if (!(k > 0 && k <= 100)) return status('Ongeldige schaalfactor.', true); transformScan(about(new THREE.Matrix4().makeScale(k, k, k)), `Scan geschaald met factor ${k}.`); };
$('meshMirror').onclick = () => { const s = [1, 1, 1]; s[+$('meshAxis').value] = -1; transformScan(about(new THREE.Matrix4().makeScale(...s)), 'Scan gespiegeld.'); };
$('meshFlip').onclick = () => transformScan(null, 'Normaalrichting omgekeerd.', { winding: true });
$('meshCenter').onclick = () => { const c = center(); transformScan(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z), 'Scan gecentreerd rond de oorsprong.'); };
$('meshUndo').onclick = () => { const h = S.history.pop(); if (!h) return status('Niets om terug te zetten in de scan.'); S.future.push({ soup: S.scan, aux: snapshotAux() }); const keep = keepDesign(); restoreAux(h.aux); setScan(h.soup, S.scanName, { reset: false }); status('Scanbewerking teruggedraaid.'); restoreDesign(keep); };
$('meshRedo').onclick = () => { const h = S.future.pop(); if (!h) return status('Niets om opnieuw te doen in de scan.'); S.history.push({ soup: S.scan, aux: snapshotAux() }); const keep = keepDesign(); restoreAux(h.aux); setScan(h.soup, S.scanName, { reset: false }); status('Scanbewerking hersteld.'); restoreDesign(keep); };
$('meshExport').onclick = () => { if (!S.scan) return status('Laad eerst een scan.', true); download(writeSTL(S.scan, 'Scan ' + S.scanName), 'SCAN_' + safe(S.scanName.replace(/\.stl$/i, '')) + '.stl'); };
function qaText(q) {
  return [`Driehoeken: ${int(q.faces)} · punten: ${int(q.vertices)} · delen: ${q.components}`,
    `Afmetingen: ${q.dimensions.map(v => fmt(v)).join(' × ')} mm`,
    `Oppervlak: ${fmt(q.area)} mm²${q.open === 0 ? ` · volume: ${fmt(Math.abs(q.volume))} mm³` : ''}`,
    `Open randen: ${int(q.open)} (${q.holes} lus${q.holes === 1 ? '' : 'sen'}) · niet-manifold: ${q.nonManifold}`,
    `Omgekeerde buren: ${q.flipped} · platte facetten: ${q.degenerate}`,
    q.watertight ? '✓ Gesloten en manifold' : q.holes === 1 && !q.nonManifold && !q.flipped && !q.degenerate ? '✓ Schoon open oppervlak met één buitenrand (normaal voor een kaakscan)' : '⚠ Meshfouten gevonden: gebruik Repareer'].join('\n');
}
$('meshQA').onclick = () => busy('Mesh analyseren…', async () => { if (!S.scan) throw Error('Laad eerst een scan.'); $('meshReport').textContent = qaText(quality(weld(S.scan, 1e-4))); });
$('meshRepair').onclick = () => busy('Mesh repareren…', async () => {
  if (!S.scan) throw Error('Laad eerst een scan.');
  const { mesh, report } = repair(S.scan, { fill: $('repairFill').checked, keepLargest: true });
  S.history.push({ soup: S.scan, aux: snapshotAux() }); noteAction('scan'); S.future = [];
  setScan(toSoup(mesh), S.scanName, { reset: false });
  $('meshReport').textContent = `Reparatie: ${report.invalid} ongeldig, ${report.flat} plat, ${report.duplicate} dubbel verwijderd · ${report.flips} facetten omgedraaid · ${report.filled} gaten gedicht${report.outward ? ' · naar buiten gericht' : ''}.\n\n` + qaText(quality(mesh));
  status('Mesh gerepareerd. Controleer het resultaat.');
});
// v81: oude prothese als voorbeeld voor de opstelling (kopieprothese). Zelfde assenstelsel als de scan: de scan is
// de weefselzijde van dezelfde STL, of een prothese die in dezelfde stand is gescand/geëxporteerd.
// v82: ook een beetwal (de door de tandarts aangepaste wal, gescand op het model): dan wordt er op de wal opgesteld.
let COPY_UID = 0;
function setCopySource(soup, name = null) {
  S.copySource = soup ? { soup, name, uid: ++COPY_UID } : null;
  showCopyInfo();
  viewer.setCopySource(soup, $('layerCopySource').checked); try { applyLayers(); } catch { /* vroeg bij het opstarten */ }
}
function showCopyInfo() {
  const el = $('copyInfo'), src = S.copySource; if (!el) return;
  viewer.tintCopySource?.(src?.rim?.kind === 'rim' ? 0xe8a09a : 0xd9cbb8);
  if (!src) { el.textContent = 'Geen voorbeeld. Laad de oude prothese of de gescande waswal (STL, PLY of OBJ). Ligt die in een andere stand dan de scan, dan past het programma hem op de kaak, als de binnenkant is meegescand. Of open het product zelf en haal in stap Scan & mesh de weefselzijde eruit; het blijft dan hier als voorbeeld.'; return; }
  const nm = src.name ?? 'voorbeeld', r = src.rim;
  // v83: de wal van de tegenkaak, als die in het voorbeeld zit
  const o = src.oppSoup && r ? oppRim() : null, jawWord = o?.frame?.jaw === 'upper' ? 'bovenkaak' : 'onderkaak';
  const oppTxt = !src.oppSoup || !r ? '' : o?.kind === 'rim'
    ? ` Tegenwal (${jawWord}): ${o.gap == null ? 'gevonden' : Math.abs(o.gap) <= 0.3 ? 'sluit aan op de wal' : `${fmt(Math.abs(o.gap), 1)} mm ${o.gap > 0 ? 'spleet' : 'overlap'} met de wal`}, tot ${fmt(o.stats.spanR, 0)} mm rechts en ${fmt(o.stats.spanL, 0)} mm links van de middellijn. Met 'Ook de tegenkaak opstellen' komen de elementen van de tegenkaak daarop.`
    : ` Tegenkaak in het voorbeeld: geen wal (${o?.reason ?? 'niet te lezen'}).`;
  // v83: de zin over de tegenwal in een eigen tekstknoop: de vertaling werkt per knoop, en het sjabloon 'wal tot … mm links
  // van de middellijn' liep anders door tot het einde van de tegenwal-zin
  const put = t => { el.textContent = t; if (oppTxt) { const sp = document.createElement('span'); sp.textContent = oppTxt; el.appendChild(sp); } };
  if (!r) { el.textContent = `Voorbeeld: ${nm} (${(src.soup.length / 9).toLocaleString('nl-NL')} facetten). Met ⚡ of 'Opstelling overnemen': bij een oude prothese komen de nieuwe elementen op de plek van de oude, bij een beetwal worden ze op de wal opgesteld.`; return; }
  // v94: wat is er op het voorbeeld gelezen? (pas na exampleRef)
  const q = src.ref, read = !q ? (q === null && r.kind === 'teeth' ? ' De tanden zijn niet goed te lezen: de maat komt van de kaak.' : '') : q.source === 'prothese' ? ` ${q.teeth.sides.R.n + q.teeth.sides.L.n} tanden gelezen, hoektand tot hoektand ${fmt(Math.hypot(q.R[0] - q.L[0], q.R[1] - q.L[1]))} mm: de nieuwe tanden krijgen die maat.`
    : q.R && q.L ? ` Hoektandlijnen gevonden${q.mid ? ', en de middellijn' : ''}: de voortanden krijgen die maat.` : q.R || q.L ? ' Eén hoektandlijn gevonden: de andere kant gespiegeld.' : ` Geen hoektandlijnen op de wal${q.mid ? ', wel een middellijn' : ''}: de hoektanden komen van de kaak eronder.`;
  if (r.kind === 'rim') {
    // rol > 0: links verder occlusaal; bij de bovenkaak is dat in de mond lager, bij de onderkaak hoger
    const side = r.roll > 0 ? 'links' : 'rechts', roll = Math.abs(r.roll) >= 0.5 ? ` · zijdelings ${fmt(Math.abs(r.roll))}° gekanteld (${side} ${S.frame?.jaw === 'upper' ? 'lager' : 'hoger'})` : '';
    put(`Beetwal: ${nm} · bovenkant voor ${fmt(r.front)} / achter ${fmt(r.back)} mm boven de kam${roll} · wal tot ${fmt(r.stats.spanR, 0)} mm rechts en ${fmt(r.stats.spanL, 0)} mm links van de middellijn. Met ⚡ of 'Opstelling overnemen' worden de tanden op de wal opgesteld: snijranden en knobbels op de bovenkant, het front met het labiale vlak op de labiale walrand, zijdelings op het midden van de wal.${read}`);
  } else if (r.kind === 'teeth') put(`Oude prothese: ${nm} (${(src.soup.length / 9).toLocaleString('nl-NL')} facetten). Met ⚡ of 'Opstelling overnemen' komen de nieuwe elementen op de plek van de oude.${read}`);
  else if (!src.workSoup && src.oppSoup) put(`${nm}: alleen de tegenkaak, geen wal of prothese van deze kaak.`);
  else put(`${nm}: geen tanden en geen beetwal gevonden (${r.reason}). Niet gebruikt voor de opstelling. Staat het voorbeeld in dezelfde stand als de scan?`);
}
// soort voorbeeld: 'rim' (beetwal), 'teeth' (oude prothese) of 'none'; pas te bepalen met frame en anatomie.
// Het frame wordt bij elke berekening opnieuw gemaakt (computeFrame): vergelijken op de waarden, niet op het object.
const frameKey = f => f ? [...f.O, ...f.X, ...f.Y, ...f.N].map(v => v.toFixed(4)).join(',') : '';
function sourceKind() {
  const src = S.copySource; if (!src || !S.scan) return null;
  if (!S.frame) { try { ensureFrame(); } catch { return null; } }
  const a = ensureAnatomy(); if (!a?.an) return null;
  if (src.rim && src.rimFor === a.an && src.rimFrame === frameKey(S.frame)) return src.kind;
  const crest = crestArch(a.an); if (!crest) return null;
  // v83: wallen (of oude prothesen) van beide kaken in één voorbeeld: per deel bij een kaak indelen. Zonder splitsen nam
  // de analyse de verre kant van de onderwal als bovenkant (22 mm boven de kam) en noemde dat een wal.
  const t0 = performance.now(), split = splitJaws(src.soup, S.frame, crest);
  const work = split.work ?? (split.opp ? null : src.soup);
  const rim = work ? analyseRim(work, S.frame, crest) : { kind: 'none', reason: 'alleen de tegenkaak in het voorbeeld', stations: [], stats: {} };
  if (rim.kind === 'rim' && rim.front > 17 && rim.back > 17) Object.assign(rim, { kind: 'none', reason: `bovenkant ${fmt(rim.front, 0)} mm boven de kam: zit de wal van de tegenkaak eraan vast? Laad de wallen als aparte delen` });
  const worn = work ? wornTeeth(work, S.frame, rim, toothWidths(S.frame.jaw)) : null; if (worn) Object.assign(rim, { kind: 'teeth', reason: 'versleten tanden', read: worn }); // v94: vlak gesleten, maar het zijn tanden
  Object.assign(src, { rim, rimFor: a.an, rimFrame: frameKey(S.frame), kind: rim.kind, workSoup: work, oppSoup: split.opp, opp: null, ref: undefined });
  if (window.__keepParts) console.info(`walanalyse ${(performance.now() - t0).toFixed(0)} ms: ${rim.kind} ${rim.reason ?? ''} ${JSON.stringify(rim.stats)} · delen ${JSON.stringify(split.parts)}`);
  showCopyInfo();
  return rim.kind;
}
// v94: ligt het voorbeeld in een andere stand dan de scan (apart gescand), dan op de kaak passen: de binnenkant van de oude prothese
// of de beetplaat op het deel van de kaak dat eronder ligt. Eén keer per voorbeeld; past het nergens, dan blijft het liggen.
async function placeExample() {
  const src = S.copySource; if (!src || src.tried || !S.scan || $('work').value === 'partieel') return false; ensureFrame(); ensureAnatomy(); const jawSoup = bearingSurface(); if (!jawSoup) return false;
  src.tried = true; const { fitOnJawSteps } = await import('./passen.js'); const r = await runSteps(due => fitOnJawSteps(src.soup, jawSoup, { due }), 'Voorbeeld op de kaak passen…');
  if (!r || r.same || S.copySource !== src) return false;
  setCopySource(applyMatrixToSoup(src.soup, r.M.elements), src.name); S.copySource.tried = true;
  if (sourceKind() === 'none') { setCopySource(src.soup, src.name); S.copySource.tried = true; return false; } // ook zo geen tanden en geen wal
  S.copySource.placed = { median: r.median, moved: r.moved }; showCopyInfo(); toast(placedText()); return true;
}
const placedText = () => `Het voorbeeld lag in een andere stand en is op de kaak gepast (gemiddeld ${fmt(S.copySource.placed.median, 2)} mm ernaast). Kijk na of het goed zit.`;
// v94: waar staan de hoektanden op het voorbeeld? Op een waswal: de lijnen die de tandarts erin kerfde (middellijn, hoektanden,
// lachlijn); bij een oude prothese: de hoektanden zelf. Dat is de referentie voor de maat en de plek van de nieuwe tanden.
// Geeft { source, R, L, mid ([x, y] in het boogframe, of null), arch (boog van het voorbeeld), smile, teeth } of null.
function exampleRef() {
  const src = S.copySource, f = S.frame; if (!src || !f || !sourceKind() || !src.rim || src.rimFor !== S.anatomy?.an) return null; if (src.ref !== undefined) return src.ref;
  const rim = src.rim, soup = src.workSoup ?? src.soup, w = toothWidths(f.jaw); src.ref = null; if (rim.kind !== 'rim' && rim.kind !== 'teeth') return null;
  // plek op booglengte s: op de labiale rand van de wal (de lijn), of op het midden van de tand
  const at = (s, edge) => { const g = rim.ref.sMid + s, q = rim.ref.at(g), st = rim.stations[Math.max(rim.run[0], Math.min(rim.run[1], Math.round(g / rim.ds)))], b = edge ? st?.labS ?? 0 : 0; return [q.p[0] + q.n[0] * b, q.p[1] + q.n[1] * b]; }, arch = rimPlan(rim, { jaw: f.jaw, extend: 6 }).arch;
  if (rim.kind === 'rim') {
    // de lijnen die dit programma zelf op een geprinte wal zet staan op de punten van de modelanalyse; staat er nog een lijn naast, dan
    // heeft de tandarts hem verzet en geldt die
    const a = S.anatomy, o = canineAnalysis(a.cast, a.an, { concept: $('concept').value, front: $('frontOffset').value === '' ? null : num('frontOffset') }), along = q => rim.ref.project(q[0], q[1]).s - rim.ref.sMid;
    const l = rimLines(soup, f, rim, { reach: canineReach(w), own: o && { mid: along([0, o.arch(0)[1]]), R: along(o.points.R.xy), L: along(o.points.L.xy) } }), p = q => q ? at(q.s, true) : null; src.ref = { source: 'lijnen', R: p(l.R), L: p(l.L), mid: p(l.mid), arch, smile: l.smile?.h ?? null };
  } else { const t = rim.read ?? readTeeth(soup, f, rim, w); if (t?.sure) src.ref = { source: 'prothese', R: t.canine.R.xy, L: t.canine.L.xy, mid: at(t.mid, false), arch, smile: null, teeth: t, ends: Object.fromEntries(['R', 'L'].map((k, i) => [k, at(t.mid + (i ? 1 : -1) * t.sides[k].bounds.at(-1), false)])) }; }
  showCopyInfo(); return src.ref;
}
// de beetwal, als die het voorbeeld is en bij deze scan/dit frame hoort
const rimSource = () => { const src = S.copySource; return src?.kind === 'rim' && src.rim && src.rimFor === S.anatomy?.an && src.rimFrame === frameKey(S.frame) && S.anatomy?.soup === S.scan ? src.rim : null; };
// v83: de wal van de tegenkaak (deel van het voorbeeld aan de overkant van het occlusievlak), gelezen in het tegenframe.
// Moet aansluiten op het occlusievlak van de werkwal; zonder werkwal wordt dat niet getoetst.
function oppRim() {
  const src = S.copySource; if (!src?.oppSoup || !S.frame || !S.anatomy?.an || src.rimFor !== S.anatomy.an || src.rimFrame !== frameKey(S.frame)) return null;
  if (!src.opp) {
    const crest = crestArch(S.anatomy.an); if (!crest) return null;
    const pl = src.rim?.kind === 'rim' ? src.rim.plane : null;
    src.opp = analyseOppRim(src.oppSoup, S.frame, crest, { plane0: pl ? (x, y) => pl.a + pl.bx * x + pl.by * y : null });
  }
  return src.opp;
}
// v83: met beide wallen één middellijn voor beide kaken: die van de bovenwal (symmetrie van de labiale walrand). De
// middellijn van een kaak volgt uit de scan van die kaak (frame); BK en OK verschillen daarin een paar tiende mm tot mm,
// en dan pasten de elementen van een apart ontworpen boven- en onderprothese niet meer precies op elkaar.
// Geeft een punt (wereld) op de middellijn, of null.
function sharedMidline() {
  const src = S.copySource; if (!src?.oppSoup || src.rim?.kind !== 'rim') return null;
  const o = oppRim(); if (!o || o.kind !== 'rim') return null;
  const up = S.frame.jaw === 'upper' ? { rim: src.rim, F: S.frame } : { rim: o, F: o.frame };
  up.rim.axis ??= rimSymmetryAxis(up.rim) ?? false;
  // v94: de middellijn die op de bovenwal gekerfd is gaat voor op de symmetrie van de wal
  up.rim.lines ??= rimLines(S.frame.jaw === 'upper' ? src.workSoup ?? src.soup : src.oppSoup, up.F, up.rim, { reach: canineReach(toothWidths('upper')) });
  const m = up.rim.lines.mid, q = m && up.rim.ref.at(up.rim.ref.sMid + m.s), b = q ? up.rim.stations[Math.round((up.rim.ref.sMid + m.s) / up.rim.ds)]?.labS ?? 0 : 0;
  const ax = q ? { rms: 0, point: [q.p[0] + q.n[0] * b, q.p[1] + q.n[1] * b] } : up.rim.axis; if (!ax || !(ax.rms < 1)) return null;
  const [px, py] = ax.point, F = up.F, h = up.rim.plane.a + up.rim.plane.bx * px + up.rim.plane.by * py;
  return [0, 1, 2].map(k => F.O[k] + F.X[k] * px + F.Y[k] * py + F.N[k] * h);
}
// boog en hoogte voor de elementen van de tegenkaak op de tegenwal (per tandmaat bewaard: de rij gebruikt dezelfde boog)
function oppRimSetup() {
  const o = oppRim(); if (!o || o.kind !== 'rim') return null;
  const sc = toothScale(), key = typeof sc === 'function' ? `${sc(11)}/${sc(14)}` : sc; // v94: front en zijtanden kunnen een eigen maat hebben
  o.plans ??= new Map(); let plan = o.plans.get(key);
  if (!plan) { plan = rimPlan(o, { jaw: o.frame.jaw, scale: sc, extend: 6 }); o.plans.set(key, plan); }
  return { rim: o, plan, frame: o.frame };
}
// v83: ook meerdere STL's tegelijk (bijv. de bovenwal en de onderwal, in dezelfde stand als de scans): samen één voorbeeld
$('fileCopySource').addEventListener('change', e => { const fs = [...(e.target.files ?? [])]; e.target.value = ''; if (fs.length) busy('Voorbeeld inlezen…', async () => { const soups = []; for (const f of fs) soups.push(readMesh(await f.arrayBuffer(), f.name).soup); let all = soups.length > 1 ? concatSoups(soups) : soups[0]; /* v94: ook PLY en OBJ, en een zware scan eerst lichter */ if (all.length / 9 > SCAN_LIMIT) all = (await simplifySoupAsync(all, simplifyOptions(true))).soup; setCopySource(all, fs.map(f => f.name).join(' + ')); const put = S.frame && S.scan ? await placeExample() : false; if (S.frame && S.scan) { const q = exampleRef(); /* de lijnen van de tandarts zijn nieuwer dan punten die je eerder zelf versleepte */ for (const k of q?.R || q?.L ? ['R', 'L', ...(q.mid ? ['M', 'P'] : [])] : []) delete S.canines.hand[k]; updateCanineInfo(); refreshOverlay(); } if (!put) toast(fs.length > 1 ? `Voorbeeld geladen uit ${fs.length} bestanden.` : 'Voorbeeld geladen.'); }); });
$('copyRemove').onclick = () => setCopySource(null);
// v94: bij de demo-kaak een nagemaakte waswal of oude prothese om te proberen
const tryExample = kind => busy('Proefvoorbeeld maken…', async () => {
  if (!await canineReady.run()) return false; const under = bearingSurface(), a = S.anatomy; if (!under || !a) throw Error('De kaak is niet goed te herkennen.');
  await loadManifold(); const { demoExample } = await import('./proefvoorbeeld.js'), r = await demoExample(kind, { frame: S.frame, an: a.an, cast: a.cast, under, conform: conformTo(1) });
  setCopySource(r.soup, kind === 'wal' ? 'proefwal_met_lijnen.stl' : 'proefprothese.stl'); if (await placeExample()) runAnatomy(); exampleRef(); updateCanineInfo(); refreshOverlay(); return true;
});
$('copySetup').onclick = () => busy('Opstelling overnemen…', async () => {
  if (!S.copySource) throw Error('Geen voorbeeld: laad een oude prothese of beetwal.');
  await placeExample(); const kind = sourceKind();
  if (kind === 'rim') return buildTeeth();
  if (kind === 'none') throw Error(`Het voorbeeld heeft geen tanden en geen beetwal (${S.copySource.rim.reason}).`);
  await buildTeeth({ forCopy: true }); await copySetupFromSource(); // v94: maat en boog komen uit de oude prothese, dus altijd opnieuw
});

// v94: schuif (wereld) die een nieuw element met het midden van zijn kroon op het midden van zijn oude tand zet, en met de top even hoog
function ontoOld(it, o, level = false) {
  const F = S.frame, e = it.M.elements, s = it.soup, P = []; let top = -Infinity;
  for (let i = 0; i < s.length; i += 3) { if (s[i + 1] < 1) continue; const d = [0, 1, 2].map(k => e[k] * s[i] + e[4 + k] * s[i + 1] + e[8 + k] * s[i + 2] + e[12 + k] - F.O[k]), h = vec.dot(d, F.N), x = vec.dot(d, F.X) - o.p[0], y = vec.dot(d, F.Y) - o.p[1]; P.push(x * o.n[1] - y * o.n[0], x * o.n[0] + y * o.n[1], h); if (h > top) top = h; }
  if (level) return new THREE.Matrix4().makeTranslation(...F.N.map(v => v * (o.top - top))); // alleen de hoogte
  const B = [[Infinity, -Infinity], [Infinity, -Infinity]]; for (let i = 0; i < P.length; i += 3) if (P[i + 2] > top - 4.5 && P[i + 2] < top - 1.2) for (const k of [0, 1]) { if (P[i + k] < B[k][0]) B[k][0] = P[i + k]; if (P[i + k] > B[k][1]) B[k][1] = P[i + k]; }
  const [a, b] = B.map(([lo, hi]) => hi > lo ? -(lo + hi) / 2 : 0), dx = a * o.n[1] + b * o.n[0], dy = -a * o.n[0] + b * o.n[1], dn = o.top - top;
  return new THREE.Matrix4().makeTranslation(...[0, 1, 2].map(k => F.X[k] * dx + F.Y[k] * dy + F.N[k] * dn));
}
// v94: hoeveel groter of kleiner moeten de voortanden en de zijtanden, zodat de hoektanden en de laatste molaren na het aansluiten op
// de plek van de oude prothese staan? Gemeten langs dezelfde boog; 'Tandmaat %' komt erbovenop. Geeft { front, back } of null.
function sizeToOld(old) {
  const row = tools.rows().main, at = tools.toothReach(3), ends = tools.dentitionEnds(), base = num('toothScale') / 100, s = xy => Math.abs(row.project(xy[0], xy[1]).s), lim = v => Math.max(0.88, Math.min(1.12, v)); if (at.R == null || at.L == null) return null;
  const c = { R: oldPlace(old, 'R', 3), L: oldPlace(old, 'L', 3) }, reach = (s(c.R.p) + s(c.L.p)) / 2, now = (at.R + at.L) / 2, front = lim(reach * base / now);
  const back = ['R', 'L'].map((k, i) => { const n = Math.max(0, ...S.teeth.filter(t => isRightSide(t.userData.fdi) === (k === 'R')).map(t => t.userData.fdi % 10)), o = n > 3 && oldPlace(old, k, n); if (!o) return null; const w = S.teeth.find(t => t.userData.fdi % 10 === 3).userData.dims.md / 2; return [(s(o.far) - s(c[k].far)) * base, ends[i] - at[k] - w]; }).filter(Boolean);
  return { front, back: back.length ? lim(back.reduce((a, v) => a + v[0], 0) / back.reduce((a, v) => a + v[1], 0)) : 1 };
}
// v81: de nieuwe elementen op de plek van de oude zetten (eerst de hele opstelling, dan elk element apart; zie
// copysetup.js). Een element zonder tegenhanger in de oude prothese (bv. een 7 die er niet in zat) valt weg.
async function copySetupFromSource({ exclude = [] } = {}) {
  if (!S.copySource) throw Error('Geen oude prothese als voorbeeld.');
  if (!S.teeth.length) throw Error('Stel eerst de tanden op.');
  const { fitSteps } = await import('./copysetup.js');
  tools.centric();
  const g = S.teeth[0].parent; g.updateWorldMatrix(true, false);
  const W = g.matrixWorld.clone(), Wi = W.clone().invert();
  const items = S.teeth.map(t => { t.updateMatrix(); return { fdi: t.userData.fdi, soup: t.userData.soup, M: W.clone().multiply(t.matrix) }; });
  const dbg = window.__keepParts ? { start: window.__teethDump() } : null;
  // v83: zitten beide oude prothesen in het voorbeeld, dan alleen die van deze kaak (anders trokken de kronen van de
  // tegenkaak aan de nieuwe elementen)
  // v94: zijn de oude tanden te lezen, dan begint elk element op zijn eigen oude tand (midden op midden, top op top)
  const old = exampleRef()?.source === 'prothese' ? exampleRef().teeth : null; if (old) for (const it of items) { const o = oldPlace(old, isRightSide(it.fdi) ? 'R' : 'L', it.fdi % 10); if (o) it.M.premultiply(ontoOld(it, o)); }
  const rep = await runSteps(due => fitSteps(items, S.copySource.workSoup ?? S.copySource.soup, { due, whole: !old }), 'Opstelling overnemen van de oude prothese…');
  if (rep.aborted) { const m = 'De oude prothese lijkt geen tanden te hebben (een lepel of beetplaat?): opstelling niet overgenomen.'; $('copyInfo').textContent = m; toast(m, true); return rep; }
  // v94: daarna de top precies zo hoog als die van de oude tand (nieuwe knobbels op versleten of vlakke oude kiezen kwamen anders tot
  // 1,3 mm hoger, en dan verandert de beet)
  if (old) for (const it of items) { const o = oldPlace(old, isRightSide(it.fdi) ? 'R' : 'L', it.fdi % 10); if (o) it.M.premultiply(ontoOld(it, o, true)); }
  const sc = new THREE.Vector3();
  items.forEach((it, i) => { const t = S.teeth[i], L = Wi.clone().multiply(it.M); L.decompose(t.position, t.quaternion, sc); t.updateMatrix(); });
  // weinig houvast in de oude prothese (versleten kronen, of alleen basis waar wij een 7 zetten): die elementen blijven
  // op de stand van de opstelling als geheel; niet automatisch weglaten (de opstelling is zelf al op de kaak getoetst)
  const weak = rep.teeth.filter(r => !r.ok).map(r => r.fdi);
  // v90: staat een 7 nu op het tuber of de pad (kroon in het slijmvlies: de kaak is sinds de oude prothese veranderd),
  // dan valt die weg en wordt de rest opnieuw overgenomen. Niet als de elementen gekozen zijn of bij handmatig opstellen.
  if (!exclude.length && !S.selectedTeeth.size && $('setupMode').value !== 'manual') {
    const omit = await buriedSevens();
    if (omit.length) { await buildTeeth({ exclude: omit, keepScale: S.libScale, keepFront: S.frontScale, forCopy: true }); return copySetupFromSource({ exclude: omit }); }
  }
  if (dbg) window.__copyDbg = Object.assign(dbg, { fit: window.__teethDump(), rep });
  // v94: beethoogte bijgesteld: de hele rij zoveel mm van de kam af (een versleten oude prothese is vaak te laag)
  const raise = num('biteRaise') || 0; if (raise) { const n = new THREE.Vector3(...S.frame.N); for (const t of S.teeth) { t.position.addScaledVector(n, raise); t.updateMatrix(); } }
  const close = async () => { if (S.teeth.length > 1) window.__contacts = await tools.contactMain($('coupling').value === 'socket' ? -0.02 : 0.05, S.anatomy?.an ? crestArch(S.anatomy.an)?.points ?? null : null); }, pct = () => `voortanden ${Math.round((S.frontScale ?? S.libScale) * 100)} %, zijtanden ${Math.round(S.libScale * 100)} %`, was = pct();
  await tick('Contactpunten aansluiten…'); await close();
  // v94: nameten op de plek waar de tanden nu echt staan: staan de hoektanden of de laatste molaren door het aansluiten naast die van
  // de oude prothese, dan de maat van voortanden en zijtanden apart bijstellen (hooguit 12 %)
  if (old && S.canineFit && !S.selectedTeeth.size) for (let k = 0; k < 2; k++) {
    const f = sizeToOld(old); if (!f || (Math.abs(f.front - 1) < 0.006 && Math.abs(f.back - 1) < 0.008)) break;
    S.frontScale = (S.frontScale ?? S.libScale) * f.front; S.libScale *= f.back; tools.stretch(new Map([1, 2, 3, 4, 5, 6, 7].map(t => [t, t <= 3 ? f.front : f.back])), true); await tick('Maat van de tanden bijstellen…'); await close();
  }
  if (S.canineFit) Object.assign(S.canineFit, { front: S.frontScale, back: S.libScale });
  if (dbg) window.__copyDbg.contacts = window.__teethDump();
  await fitHeights({ shorten: false }); // v94: lengte uit de beethoogte van de oude prothese
  if ($('bothJaws').checked && S.teeth.length) await tools.buildOpp({ silent: true });
  tools.renderLists(); S.teethInitial = teethSnapshot(); invalidateTeethDependents(); renderToothList(); refreshOverlay();
  const ok = rep.teeth.filter(r => r.ok), mean = ok.reduce((a, r) => a + r.rms, 0) / Math.max(1, ok.length), worst = ok.reduce((a, r) => r.rms > a.rms ? r : a, { rms: 0 });
  const txt = `Opstelling overgenomen van de oude prothese: ${ok.length} elementen gepast, gemiddeld ${fmt(mean, 2)} mm van de oude kronen (grootst ${fmt(worst.rms, 2)} mm bij ${worst.fdi})${weak.length ? ` · ${weak.join(', ')}: weinig houvast in de oude prothese, staat zoals de opstelling als geheel` : ''}${exclude.length ? ` · ${exclude.join(', ')} weggelaten: geen ruimte boven ${S.frame?.jaw === 'lower' ? 'de pad' : 'het tuber'}` : ''}. Hoogte, boog en stand komen van de oude prothese, de contacten van de nieuwe kronen.`;
  $('copyInfo').textContent = txt; $('teethInfo').textContent = $('teethInfo').textContent.replace(was, pct()) + ' ' + txt + (lengthText() && `${lengthText().replace(' · l', ' L')}.`);
  S.copyReport = rep;
  if (exclude.length) S.roomAdj = { raise: null, omit: exclude }; // v90: Controle meldt het (Ruimte boven de kam)
  return rep;
}

// Antagonist
function setAntagonist(soup, name) { S.antagonist = soup; S.antagonistName = name; viewer.setAntagonist(soup, $('layerAntagonist').checked); $('antInfo').textContent = soup ? `${name} · ${int(soup.length / 9)} driehoeken` : 'Geen antagonist geladen.'; if (soup) $('ant').value = 'aanwezig'; }
$('fileAntagonist').addEventListener('change', e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) busy('Antagonist inlezen…', async () => { setAntagonist(readMesh(await f.arrayBuffer(), f.name).soup, f.name); status('Antagonist geladen.'); }); });
$('antDemo').onclick = () => { if (S.scanName !== 'demo_bovenkaak.stl') toast('De demo-antagonist past alleen bij de demo-kaak.'); setAntagonist(demoAntagonist(), 'demo_antagonist.stl'); };
$('antRemove').onclick = () => setAntagonist(null, null);

// ---------- weergave ----------
function viewDir(name) {
  const N = new THREE.Vector3(...(S.axis || (S.frame?.N) || [0, 0, 1]));
  const Y = S.frame ? new THREE.Vector3(...S.frame.Y) : new THREE.Vector3(0, 1, 0);
  const X = new THREE.Vector3().crossVectors(Y, N);
  // X = Y × N: patiënt-rechts in de onderkaak, patiënt-links in de bovenkaak (zie archFrame)
  const map = { occlusal: [N, Y], front: [Y, N], right: [X, N], left: [X.clone().negate(), N] };
  if (jaw() === 'upper') map.right = [X.clone().negate(), N], map.left = [X, N];
  const [d, up] = map[name];
  viewer.view(d.toArray(), up.toArray());
}
for (const b of document.querySelectorAll('[data-view]')) b.onclick = () => viewDir(b.dataset.view);
$('fitBtn').onclick = () => viewer.fit();
$('zoomIn').onclick = () => viewer.zoom(0.8);
$('zoomOut').onclick = () => viewer.zoom(1.25);
// Lagen: elke laag apart aan/uit en met een fader voor de doorzichtigheid.
const LAYERS = { Scan: 'scan', Parts: 'parts', Wax: 'wax', Plates: 'plates', Teeth: 'teeth', Antagonist: 'antagonist', CopySource: 'copySource' };
function setGroupOpacity(group, op) {
  group.traverse(o => { if (!o.isMesh || !o.material) return; const m = o.material; m.userData.baseOpacity ??= m.opacity ?? 1; const v = Math.min(1, m.userData.baseOpacity * op); m.opacity = v; m.transparent = v < 0.999; m.depthWrite = v >= 0.6; m.needsUpdate = true; });
}
function applyLayers() {
  for (const [id, g] of Object.entries(LAYERS)) {
    const group = viewer.groups[g]; if (!group) continue;
    let on = $('layer' + id).checked;
    if (g === 'teeth') on = on && isDenture() && !(['basis', 'controle', 'productie'].includes(S.step) && (S.plates.monoblock || S.plates.basis));
    group.visible = on; setGroupOpacity(group, num('op' + id) / 100);
    if (g === 'teeth' && viewer.groups.oppTeeth) { viewer.groups.oppTeeth.visible = $('layerTeeth').checked && isDenture() && (S.step === 'opstelling' || on); setGroupOpacity(viewer.groups.oppTeeth, num('opTeeth') / 100); }
  }
  viewer.render();
}
for (const id of Object.keys(LAYERS)) { $('layer' + id).addEventListener('change', applyLayers); $('op' + id).addEventListener('input', applyLayers); }
$('focusBtn').onclick = () => { document.body.classList.toggle('focus'); setTimeout(() => viewer.resize(), 50); };
$('helpBtn').onclick = () => $('helpDialog').showModal();

// ---------- modi en aanwijzen ----------
function setMode(mode, arg = null) {
  S.mode = mode; S.modeArg = arg;
  // Draaien blijft mogelijk tijdens tekenen/punten zetten: slepen = draaien, tikken = punt. Alleen markeren met slepen blokkeert draaien.
  viewer.controls.enableRotate = !(mode === 'mark' && arg !== 'reference');
  $('viewport').classList.toggle('drawing', mode !== 'orbit');
  $('modeChip').classList.toggle('hide', mode === 'orbit');
  const narrow = matchMedia('(max-width: 850px)').matches;
  if (narrow && MODE_SHORT[mode]) $('modeText').textContent = MODE_SHORT[mode];
  else $('modeText').textContent = (mode === 'landmark' ? MODE_TEXT.landmark + ({ R: 'rechts distaal', M: 'midden (incisief)', L: 'links distaal' })[arg] : mode === 'mark' ? (arg === 'reference' ? MODE_TEXT.reference : MODE_TEXT.mark) : MODE_TEXT[mode] || '') + (mode === 'landmark' || (mode === 'mark' && arg === 'reference') ? MODE_TEXT.contourHint : '');
  $('contourToggle').setAttribute('aria-pressed', String(mode === 'contour'));
  if (viewer.scanMesh) refreshScanOutside(); // tijdens tekenen de hele scan zien
  $('waxEdit').setAttribute('aria-pressed', String(mode === 'wax'));
  $('contourToggle').textContent = mode === 'contour' ? '✓ Klaar' : '✏️ Teken';
  contourTools?.onMode(mode);
  if (mode !== 'handle') handleTools?.stop?.();
  for (const id of ['handleEdit', 'beetHandleEdit']) { const b = $(id); if (b) { b.setAttribute('aria-pressed', String(mode === 'handle')); b.textContent = mode === 'handle' ? '✓ Klaar met handvat' : '✋ Handvat vormen'; } }
  for (const b of document.querySelectorAll('[data-landmark]')) b.setAttribute('aria-pressed', String(mode === 'landmark' && b.dataset.landmark === arg));
  for (const b of document.querySelectorAll('[data-mark]')) b.setAttribute('aria-pressed', String(mode === 'mark' && b.dataset.mark === arg));
}
$('modeExit').onclick = () => setMode('orbit');

const pointers = new Map();
let press = null, stroke = null, overlayQueued = false;
const canvas = viewer.canvas;
// ---------- omtrek bewerken met vinger of muis: zie steps/contour-tools.js ----------
S.coarsePointer = matchMedia('(pointer: coarse)').matches;
const _snapV = new THREE.Vector3(), _snapT = {};
function snapToScan(p) { const tree = viewer.scanMesh?.geometry.boundsTree; if (!tree) return p; _snapV.set(p[0], p[1], p[2]); const hit = tree.closestPointToPoint(_snapV, _snapT, 0, 5); return hit ? _snapT.point.toArray() : p; }
function dropPlate(kind) {
  const had = kind === 'basis' ? S.plates.basis || S.plates.monoblock : S.plates[kind];
  delete S.plates[kind]; showPlate(kind, null);
  const el = $({ lepel: 'lepelResult', beetplaat: 'beetResult', basis: 'basisResult' }[kind]);
  if (had && el) el.innerHTML = `<span class="warn">Omtrek gewijzigd: tik op <b>Genereer ${kind === 'lepel' ? 'lepel' : kind === 'beetplaat' ? 'beetplaat' : 'prothese'}</b> voor het nieuwe werkstuk (en de STL).</span>`;
}
function finishContourEdit(kind, msg) {
  const s = S.contours.get(kind);
  if (s) s.edge = null; // met de hand aangepast: vanaf nu een gewone omtrek (uitsnede langs de lijn)
  try { S.contours.close(kind, s.axis ?? contourAxis(), { record: false }); }
  catch (err) { S.contours.undo(kind); S.contours.redo.set(kind, []); contourError(err.message + ' De wijziging is teruggedraaid.'); refreshOverlay(); return false; }
  dropPlate(kind);
  updateContourUI(); refreshScanColors(); refreshOverlay();
  if (msg) status(msg);
  return true;
}

canvas.addEventListener('pointerdown', e => {
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  if (S.mode === 'sculpt') { if (pointers.size === 1 && e.button === 0) sculptDown(e); else sculptUp(); return; }
  if (S.mode === 'wax') { if (pointers.size === 1 && e.button === 0) waxDown(e); else waxUp(); return; }
  if (viewer.gizmo.dragging || viewer.gizmo.axis) { press = null; return; }
  press = pointers.size === 1 ? { x: e.clientX, y: e.clientY, id: e.pointerId, type: e.pointerType } : null;
  if (S.mode === 'mark' && S.modeArg !== 'reference' && pointers.size === 1 && e.button === 0) {
    const hit = viewer.pick(e.clientX, e.clientY);
    if (hit) { stroke = { kind: S.modeArg, points: [hit.point.toArray()] }; S.marks.push(stroke); S.marksRedo = []; noteAction('mark'); refreshOverlay(); }
  }
});
canvas.addEventListener('pointermove', e => {
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, [e.clientX, e.clientY]);
  if (S.mode === 'sculpt') { sculptMove(e); return; }
  if (S.mode === 'wax') { waxMove(e); return; }
  if (!stroke || pointers.size !== 1) return;
  const hit = viewer.pick(e.clientX, e.clientY);
  if (!hit) return;
  const last = stroke.points[stroke.points.length - 1];
  if (hit.point.distanceTo(new THREE.Vector3(...last)) > 0.3) { stroke.points.push(hit.point.toArray()); if (!overlayQueued) { overlayQueued = true; requestAnimationFrame(() => { overlayQueued = false; refreshOverlay(); }); } }
});
function endPointer(e) {
  pointers.delete(e.pointerId);
  if (S.mode === 'sculpt') { sculptUp(); press = null; return; }
  if (S.mode === 'wax') { waxUp(); press = null; return; }
  if (stroke) { if (stroke.points.length < 2) S.marks.pop(); stroke = null; updateMarkInfo(); refreshOverlay(); press = null; return; }
  if (press && press.id === e.pointerId && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 8 && e.type === 'pointerup') handleTap(e, press.type);
  press = null;
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);

function handleTap(e, type) {
  if (viewer.solo) return; // v93: het STL-bestand staat in beeld: alleen draaien en zoomen
  if (S.mode === 'contour') return; // tekenen en tikken op de omtrek: steps/contour-tools.js
  if (S.mode === 'landmark') {
    const hit = viewer.pick(e.clientX, e.clientY);
    if (!hit) return status('Tik op het scanoppervlak.', true);
    S.landmarks[S.modeArg] = hit.point.toArray(); delete S.landmarks.dir; S.frame = null; // zelf gezet: de punten bepalen de middellijn
    const next = ['R', 'M', 'L'].find(k => !S.landmarks[k]);
    if (next) setMode('landmark', next); else { setMode('orbit'); delete S.canines.hand.M; computeFrame(true); if (S.frame && S.anatomy?.soup === S.scan) runAnatomy(); }
    updateLandmarkInfo(); refreshOverlay(); updateDone(); return;
  }
  if (S.mode === 'mark' && S.modeArg === 'reference') {
    const hit = viewer.pick(e.clientX, e.clientY);
    if (hit) { S.marks.push({ kind: 'reference', points: [hit.point.toArray()] }); S.marksRedo = []; noteAction('mark'); updateMarkInfo(); refreshOverlay(); }
    return;
  }
  if (S.mode === 'papil') { const hit = viewer.pick(e.clientX, e.clientY); if (!hit) return status('Tik op het scanoppervlak.', true); S.canines.hand.P = hit.point.toArray(); delete S.canines.hand.R; delete S.canines.hand.L; setMode('orbit'); canineChanged('P'); return; } // v93
  if (tools?.handleTap(e)) return;
  if (S.teeth.length && viewer.groups.teeth.visible) {
    const hit = viewer.pick(e.clientX, e.clientY, S.teeth);
    if (hit) { if (S.step !== 'opstelling') showStep('opstelling'); selectTooth(hit.object); return; }
    if (S.step === 'opstelling') selectTooth(null);
  }
}

// ---------- overlay en kleuren ----------
function refreshOverlay() {
  viewer.clearGroup('overlay');
  const g = viewer.groups.overlay;
  const lmPts = ['R', 'M', 'L'].filter(k => S.landmarks[k]);
  if (!simple?.active) for (const k of lmPts) { const d = makeRoundDots([S.landmarks[k]], LM_COLORS[k], S.coarsePointer ? 16 : 13); if (d) g.add(d); }
  if (S.step === 'analyse' && S.scan && !simple?.active) {
    const ax = S.axis || occlusalAxisCached().axis, b = viewer.bounds, c = b.getCenter(new THREE.Vector3()), len = b.getSize(new THREE.Vector3()).length() * 0.35;
    const arrow = new THREE.ArrowHelper(new THREE.Vector3(...ax), c, len, 0x46c8d5, len * 0.15, len * 0.07);
    arrow.traverse(o => { if (o.material) { o.material.depthTest = false; o.material.transparent = true; } o.renderOrder = 12; });
    g.add(arrow);
  }
  for (const m of S.marks) {
    const pts = m.points.map(p => new THREE.Vector3(...p));
    if (m.kind === 'reference') g.add(makeDots(pts, MARK_COLORS.reference, 11));
    else if (pts.length > 1) g.add(makePolyline(pts, MARK_COLORS[m.kind]));
  }
  if (CONTOUR_KINDS.includes(S.step)) contourTools?.draw(g);
  canineTools?.draw(g);
  if (S.frame && ['opstelling', 'beetplaat', 'analyse'].includes(S.step)) {
    const f = S.frame, pts = [], arch = currentArchFn();
    for (let i = 0; i <= 60; i++) { const [x, y] = arch(-1 + 2 * i / 60); pts.push(new THREE.Vector3(...framePoint(f, x, y))); }
    const line = makePolyline(pts, 0x9fe3ea); line.material.opacity = 0.6; g.add(line);
  }
  viewer.render();
}
let axisCache = null;
function occlusalAxisCached() { if (!axisCache || axisCache.soup !== S.scan) axisCache = { soup: S.scan, info: occlusalAxis(S.scan) }; return axisCache.info; }
// v88: de weefselzijde van een product dat over een steg gemaakt is, heeft het kanaal voor de steg erin (channel.js).
// Voor de analyse (referentiepunten, kamlijn, zones) een kopie waarin het kanaal plat ligt; het werkstuk zelf gaat
// over de echte weefselzijde, kanaal en al. Alleen bij een weefselzijde (een gewone kaakscan heeft geen kanaal, wel
// smalle steile tanden bij een partiële).
const ANA_SCAN = new WeakMap();
function analysisChannel() {
  if (!S.scan || !isTissueSide()) return null;
  let r = ANA_SCAN.get(S.scan);
  if (!r) { r = flattenChannels(S.scan, { axis: S.axis ?? occlusalAxisCached().axis }); ANA_SCAN.set(S.scan, r); }
  return r;
}
const analysisScan = () => analysisChannel()?.soup ?? S.scan;
function refreshScanColors() {
  if (!viewer.scanMesh) return;
  const n = S.scan.length / 9;
  let marks = null;
  const showContours = CONTOUR_KINDS.includes(S.step);
  if (showContours) for (const [i, kind] of CONTOUR_KINDS.entries()) {
    const s = S.contours.get(kind);
    if (!s?.closed || kind !== S.step) continue;
    try { S.contours.surface(kind, S.scan); } catch { continue; }
    marks ??= new Uint8Array(n); for (const f of s.facets) marks[f] = i + 1;
  }
  if (S.anatomy?.zones && S.step === 'analyse' && !simple?.active && $('anaShow').checked && S.anatomy.soup === S.scan) { marks ??= new Uint8Array(n); for (let f = 0; f < n; f++) if (S.anatomy.zones[f]) marks[f] = 4 + S.anatomy.zones[f]; }
  if (S.undercut && S.step === 'analyse') { marks ??= new Uint8Array(n); for (let f = 0; f < n; f++) if (S.undercut[f]) marks[f] = 4; }
  // aangevuld (niet gescand, ontworpen) deel altijd zichtbaar in paars
  if (S.designedFrom != null && S.designedFrom < n) { marks ??= new Uint8Array(n); for (let f = S.designedFrom; f < n; f++) marks[f] = marks[f] && marks[f] <= 3 ? 11 : 10; }
  viewer.colorFaces(marks, [COLORS.lepel, COLORS.beetplaat, COLORS.basis, COLORS.undercut, ...ZONE_COLORS, [0.72, 0.58, 0.96], [0.52, 0.36, 0.88]]);
  refreshScanOutside();
}
// v68: met een werkstuk de scan buiten de plaatrand doorschijnend (laag 'Scan buiten de rand'): plaatrand en scanrand
// vallen samen; met de fader is de originele scan terug te zien (100) of helemaal weg (0).
function refreshScanOutside() {
  if (!viewer.scanMesh) return;
  const work = $('work').value, kind = CONTOUR_KINDS.includes(S.step) ? S.step : ['controle', 'productie'].includes(S.step) ? (work === 'lepel' ? 'lepel' : work === 'beetplaat' ? 'beetplaat' : 'basis') : null;
  const s = kind && S.contours.get(kind), plate = kind && (kind === 'basis' ? S.plates.basis || S.plates.monoblock : S.plates[kind]);
  if (!s?.closed || !plate || !$('layerOutside').checked || S.mode === 'contour') return viewer.setScanOutside(null);
  try { S.contours.surface(kind, S.scan); } catch { return viewer.setScanOutside(null); }
  const n = S.scan.length / 9, out = new Uint8Array(n).fill(1);
  for (const f of s.facets) if (f < n) out[f] = 0;
  viewer.setScanOutside(out, num('opOutside') / 100);
}
$('layerOutside').addEventListener('change', refreshScanOutside);
$('opOutside').addEventListener('input', refreshScanOutside);

// ---------- analyse ----------
function updateAxisInfo() { const a = S.axis; $('axisInfo').textContent = a ? `Occlusale richting: (${a.map(v => fmt(v, 2)).join(', ')})` : 'Automatisch bepaald uit de scan.'; }
$('axisAuto').onclick = () => { if (!S.scan) return status('Laad eerst een scan.', true); S.axis = occlusalAxisCached().axis; S.frame = null; computeFrame(); updateAxisInfo(); refreshOverlay(); };
$('axisView').onclick = () => { S.axis = viewer.camera.position.clone().sub(viewer.controls.target).normalize().toArray(); S.frame = null; computeFrame(); updateAxisInfo(); refreshOverlay(); };
$('axisFlip').onclick = () => { if (!S.scan) return; S.axis = (S.axis || occlusalAxisCached().axis).map(v => -v); S.frame = null; computeFrame(); updateAxisInfo(); refreshOverlay(); };
$('lmAuto').onclick = () => busy('Kamlijn zoeken…', async () => {
  if (!S.scan) throw Error('Laad eerst een scan.');
  const info = { ...occlusalAxisCached() }; if (S.axis) info.axis = S.axis;
  const lm = autoLandmarks(analysisScan(), info);
  S.landmarks = { R: lm.R, M: lm.M, L: lm.L, ...(lm.dir ? { dir: lm.dir } : {}) }; S.axis ??= info.axis; S.frame = null;
  computeFrame(true); updateLandmarkInfo(); updateAxisInfo(); refreshOverlay(); updateDone();
  if (S.frame && S.anatomy?.soup === S.scan) runAnatomy(); // v93
  status('Referentiepunten automatisch bepaald. Controleer ze en verplaats ze zo nodig met de knoppen Rechts/Midden/Links.');
});
for (const b of document.querySelectorAll('[data-landmark]')) b.onclick = () => { if (!S.scan) return status('Laad eerst een scan.', true); setMode(S.mode === 'landmark' && S.modeArg === b.dataset.landmark ? 'orbit' : 'landmark', b.dataset.landmark); };
$('lmClear').onclick = () => { S.landmarks = {}; S.frame = null; updateLandmarkInfo(); refreshOverlay(); updateDone(); };
function computeFrame(report = false) {
  if (!landmarksComplete()) { S.frame = null; return null; }
  try {
    S.frame = archFrame(S.landmarks, jaw(), S.axis || occlusalAxisCached().axis);
    // v93: automatisch gezette punten weten niet welke kaak het is: de namen R en L daarop aanpassen (het frame blijft gelijk)
    if (S.frame.swapped && S.landmarks.dir) { S.landmarks = { ...S.landmarks, R: S.landmarks.L, L: S.landmarks.R }; S.frame.swapped = false; }
    if (report && S.frame.swapped) toast('Let op: rechts en links lijken verwisseld ten opzichte van de kaakoriëntatie. De opstelling volgt de anatomie.');
  } catch (e) { S.frame = null; status(e.message, true); }
  updateLandmarkInfo();
  return S.frame;
}
function updateLandmarkInfo() {
  const have = ['R', 'M', 'L'].filter(k => S.landmarks[k]);
  $('lmInfo').textContent = !have.length ? 'Nog geen punten.' : S.frame ? `Boog: breedte ${fmt(S.frame.width)} mm, diepte ${fmt(S.frame.depth)} mm.` : `${have.length}/3 punten gezet.`;
}
$('undercutRun').onclick = () => busy('Ondersnijdingen berekenen…', async () => {
  if (!viewer.scanMesh) throw Error('Laad eerst een scan.');
  const r = undercutMarks(viewer.scanMesh, S.axis || occlusalAxisCached().axis);
  S.undercut = r.marks; refreshScanColors();
  $('undercutInfo').textContent = `${int(r.count)} facetten in ondersnijding (${fmt(r.area)} mm²). Rood = niet bereikbaar langs de invoerrichting.`;
});
$('undercutClear').onclick = () => { S.undercut = null; refreshScanColors(); };
for (const b of document.querySelectorAll('[data-mark]')) b.onclick = () => { if (!S.scan) return status('Laad eerst een scan.', true); setMode(S.mode === 'mark' && S.modeArg === b.dataset.mark ? 'orbit' : 'mark', b.dataset.mark); };
$('markUndo').onclick = () => { if (S.marks.length) { S.marksRedo.push(S.marks.pop()); status('Markering teruggedraaid.'); } else status('Niets om terug te zetten.'); updateMarkInfo(); refreshOverlay(); };
$('markRedo').onclick = () => { if (S.marksRedo.length) { S.marks.push(S.marksRedo.pop()); status('Markering hersteld.'); } updateMarkInfo(); refreshOverlay(); };
$('markClear').onclick = () => { S.marks = []; S.marksRedo = []; updateMarkInfo(); refreshOverlay(); };
function updateMarkInfo() { const c = k => S.marks.filter(m => m.kind === k).length; $('markInfo').textContent = `Randlijnen: ${c('boundary')} · stegen: ${c('bar')} · referentiepunten: ${c('reference')}. Ze liggen op het scanoppervlak en draaien mee.`; }

// ---------- omtrek ----------
function updateContourUI() {
  const kind = S.step; if (!CONTOUR_KINDS.includes(kind)) return;
  const s = S.contours.get(kind);
  $('contourUndo').disabled = !S.contours.canUndo(kind);
  $('contourRedo').disabled = !S.contours.canRedo(kind);
  $('contourClear').disabled = !s?.points.length;
  $('contourCrop').disabled = !s?.closed;
  $('contourSmooth').disabled = !s?.closed;
  const el = $('contourStatus');
  el.dataset.error = 'false';
  const pen = S.mode === 'contour';
  el.textContent = !S.scan ? 'Laad eerst een scan.'
    : s?.closed ? (pen ? 'Overtekenen: begin óp de lijn, teken de nieuwe rand en eindig weer óp de lijn. Een hele rondgang = nieuwe omtrek. ✓ Klaar om te stoppen.'
      : `Omtrek gesloten. Pak de lijn op elke plek en sleep (vinger of muis); de gele zone gaat mee (meeneemzone). ✏️ Teken = stuk overtekenen · 〰 Glad = gladstrijken.`)
    : s?.points.length ? `${s.points.length} punten. Teken verder en eindig bij het witte beginpunt (of tik erop) om te sluiten.`
    : pen ? 'Trek de omtrek in één beweging rond het plaatgebied en eindig bij je beginpunt. Tikken zet losse punten.' : 'Nog geen omtrek: kies 🧭 Automatisch, of ✏️ Teken en trek de lijn rond het plaatgebied.';
}
function contourError(msg) { const el = $('contourStatus'); el.textContent = msg; el.dataset.error = 'true'; }
// Insteekas voor de uitsnede: occlusale as van het boogframe, anders de automatisch bepaalde as.
function contourAxis() { return (S.frame?.N ?? S.axis ?? occlusalAxisCached().axis).slice(); }
function closeContourFromAbove(kind) { S.contours.close(kind, contourAxis()); }
$('contourToggle').onclick = () => { if (!S.scan) return contourError('Laad eerst een scan.'); setMode(S.mode === 'contour' ? 'orbit' : 'contour'); updateContourUI(); refreshOverlay(); };
$('contourSmooth').onclick = () => contourTools?.smoothAll();
$('contourUndo').onclick = () => { S.contours.undo(S.step); updateContourUI(); refreshScanColors(); refreshOverlay(); };
$('contourRedo').onclick = () => { S.contours.redoStep(S.step); updateContourUI(); refreshScanColors(); refreshOverlay(); };
$('contourClear').onclick = () => { S.contours.clear(S.step); updateContourUI(); refreshScanColors(); refreshOverlay(); };
$('contourCrop').onclick = () => busy('Uitsnijden…', async () => { const surf = S.contours.surface(S.step, S.scan); download(writeSTL(surf), `UITSNEDE_${S.step}_${safe(S.scanName.replace(/\.stl$/i, ''))}.stl`); status(`Uitgesneden oppervlak: ${int(surf.length / 9)} facetten.`); });

function surfaceFor(kind) {
  if (!S.scan) throw Error('Laad eerst een scan.');
  const s = S.contours.get(kind);
  if (s?.points.length && !s.closed) throw Error('Sluit eerst de omtrek door op het eerste punt te tikken.');
  if (!s?.closed) throw Error('Er is nog geen omtrek. Tik op 🧭 Automatisch of teken de omtrek: zonder omtrek wordt geen plaat gemaakt.');
  return S.contours.surface(kind, scanBase(), S.designedFrom ?? null);
}
// Scan + was (als er was ligt); zelfde facetvolgorde als de scan.
function scanBase() { return S.wax && S.wax.soup === S.scan && S.waxSoup ? S.waxSoup : S.scan; }
const scanForPlates = scanBase;

// ---------- v72: losse onderdelen (steg) ----------
// Bij het openen worden gesloten delen naast de kaak (een steg op implantaten) apart gezet (parts.js). Per onderdeel:
// 'scan' = het werkstuk gaat eroverheen (onder het onderdeel opgevuld langs de insteekas, zoals uitblokken),
// 'apart' = het werkstuk ligt alleen op de kaak. De keuze is terug te draaien (↶) en gaat mee in het project.
let PART_SEQ = 0;
const includedParts = () => S.parts.filter(p => p.mode !== 'apart');
const partWord = p => p.kind === 'steg' ? 'steg' : 'onderdeel';
const partDe = p => p.kind === 'steg' ? 'de steg' : 'het onderdeel';
// Over de steg (zoals in het lab): plaat op het tandvlees ∪ kap over de steg − uitsparing (de steg met alles eronder,
// schroefkanalen dicht). Zo zit er nooit plaatmateriaal onder de steg en klemt het werkstuk niet vast (parts.js).
// De kap wordt bijgesneden tot 0,4 mm binnen de omtrek: voorbij de plaatrand is geen scan, en daar schampte de kap
// anders net langs de dunne plaatrand (niet-manifold randen).
const PART_BLOCKS = new WeakMap();
async function partBlocks(kind, surface, gap, wall) {
  const inc = includedParts(); if (!inc.length || !surface) return null;
  const axis = contourAxis(), s = S.contours.get(kind), key = [kind, gap, wall, ...axis.map(x => x.toFixed(4)), s?.points?.length ?? 0].join('|');
  let c = PART_BLOCKS.get(surface);
  if (!c || c.parts !== S.parts || c.key !== key) {
    const r = barBlocks(inc.map(p => p.soup), axis, { gap, wall, scan: surface });
    if (r && s?.closed && s.points?.length > 2) { await loadManifold(); try { r.cap = await clipToOutline(r.cap, s.points, s.axis, { inset: gap > 0.05 ? 1.2 : 0.4 }); } catch (e) { console.warn('kap bijsnijden', e); } }
    c = { parts: S.parts, key, r }; PART_BLOCKS.set(surface, c);
  }
  return c.r;
}
function partsLoadedText(parts) {
  const n = parts.length, stegs = parts.filter(p => p.kind === 'steg').length;
  return `${n === 1 ? (stegs ? 'Steg' : 'Los onderdeel') : `${n} losse onderdelen`} apart gezet (${int(parts.reduce((a, p) => a + p.faces, 0))} facetten): het werkstuk gaat er nu overheen. Kies bij Scan & mesh of bij het werkstuk 'Zonder steg' voor een werkstuk alleen op de kaak.`;
}
function partSuffix() { if (!S.parts.length) return ''; const w = partWord(S.parts[0]); return includedParts().length ? `_over_${w}` : `_zonder_${w}`; }
function partNote(wall = null) {
  if (!S.parts.length) return '';
  const inc = includedParts(), w = partWord(S.parts[0]), de = partDe(S.parts[0]);
  const fail = inc.length && S.surroundFail && S.surroundFail === S.scan ? ` · <span class="warn">de scan houdt vlak naast ${de} op en kon daar niet worden aangevuld: controleer de plaat rond ${de}</span>` : ''; // v73
  return inc.length ? ` · over ${de}${wall ? `: kap van ${fmt(wall, 1)} mm, de ruimte onder ${de} uitgespaard (geen ondersnijding)` : ''}${fail}` : ` · zonder ${w} (alleen op de kaak)`;
}
// v73: wanddikte rond de holte voor de steg (prothese): zitten de tanden te dicht op de steg, dan worden ze uitgehold
// tot een dun schaaltje. Melden met de dunste plek en het element daar.
function wallNote(soup, relief, surface) {
  const w = wallAroundRelief(soup, relief, surface, contourAxis()); if (!w || (!w.top && !w.side)) return '';
  const de = partDe(S.parts[0]), topMin = w.top?.p5 ?? Infinity, sideMin = w.side?.p5 ?? Infinity; // 5%-waarde: een snijrand loopt altijd naar 0
  const at = topMin < 1.5 ? w.top.at : sideMin < 1 ? w.side.at : null;
  let tooth = ''; if (at && S.teeth.length) { let best = Infinity; for (const t of S.teeth) { const d = t.position.distanceTo(new THREE.Vector3(...at)); if (d < best) { best = d; tooth = t.userData.fdi; } } }
  const nums = `${w.top ? `${fmt(topMin, 1)} mm boven ${de}` : ''}${w.top && w.side ? ', ' : ''}${w.side ? `${fmt(sideMin, 1)} mm opzij` : ''}`;
  if (!at) return ` · materiaal rond ${de}: ${nums} (95% van de wand)`;
  return ` · <span class="warn">te weinig materiaal rond ${de}: ${nums}${tooth ? ` (bij element ${tooth})` : ''}. Daar wordt de prothese uitgehold. Zet het occlusievlak hoger, stel de elementen meer naar buiten op of kies ${S.parts[0].kind === 'steg' ? 'een lagere steg' : 'een lager onderdeel'}.</span>`;
}
// v73: losse elementen (sockets of export 'Elementen') mogen niet in de ruimte van de steg steken: daar inkorten
async function teethClearOfParts(teeth, relief, { measure = false } = {}) {
  let cut = 0, thin = null; const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < relief.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], relief[i + k]); hi[k] = Math.max(hi[k], relief[i + k]); }
  const out = [];
  for (const t of teeth) {
    let hit = false; for (let i = 0; i < t.soup.length && !hit; i += 3) hit = t.soup[i] >= lo[0] && t.soup[i] <= hi[0] && t.soup[i + 1] >= lo[1] && t.soup[i + 1] <= hi[1] && t.soup[i + 2] >= lo[2] && t.soup[i + 2] <= hi[2];
    if (!hit) { out.push(t); continue; }
    try {
      const r = await subtractSoups(t.soup, [relief]);
      if (r?.length && Math.abs(quality(weld(r, 1e-6)).volume - quality(weld(t.soup, 1e-6)).volume) > 0.05) {
        out.push({ ...t, soup: r }); cut++;
        if (measure) { const w = wallAroundRelief(r, relief, null, contourAxis()), m = Math.min(w?.top?.p5 ?? Infinity, w?.side?.p5 ?? Infinity); if (m < (thin?.d ?? Infinity)) thin = { d: m, fdi: t.fdi }; }
        continue;
      }
    } catch (e) { console.warn('element inkorten', e); }
    out.push(t);
  }
  return { teeth: out, cut, thin };
}
// v73: de beetwal blijft minstens 'Wal boven de kap' mm boven de kap over de steg. Ligt de kap hoger dan de gekozen of
// berekende walhoogte min die marge, dan gaat de hele wal evenveel omhoog (het occlusievlak blijft evenwijdig, geen bult
// in de wal). Geeft { height, lift, text }.
function rimOverCap(height, capSoup, opts) {
  const over = Math.max(0, num('rimOverCap') || 0), hAt = typeof height === 'function' ? height : () => height;
  const cu = capUnderRim(S.frame, capSoup, opts), de = partDe(S.parts[0]);
  let lift = 0, top = -Infinity, tight = Infinity;
  cu.ts.forEach((t, i) => { const c = cu.top[i]; if (c === -Infinity) return; top = Math.max(top, c); tight = Math.min(tight, hAt(t) - c); lift = Math.max(lift, c + over - hAt(t)); });
  lift = lift > 0.05 ? Math.ceil(lift * 10) / 10 : 0;
  const h = !lift ? height : typeof height === 'function' ? t => height(t) + lift : height + lift;
  const parts = [];
  if (top > -Infinity) parts.push(lift ? `${lift > 3 ? '<span class="warn">' : ''}wal ${fmt(lift, 1)} mm hoger gezet: de kap over ${de} komt tot ${fmt(top, 1)} mm boven de kam, de wal blijft ${fmt(over, 1)} mm erboven${lift > 3 ? '. Weinig ruimte boven de steg: controleer de beethoogte bij het passen</span>' : ''}` : `wal minstens ${fmt(tight, 1)} mm boven de kap over ${de}`);
  // een kap naast de wal (steg linguaal of buccaal van de wal) die tot in de marge boven de wal komt: alleen melden
  let side = -Infinity; cu.ts.forEach((t, i) => { if (cu.beside[i] > hAt(t) + lift - over) side = Math.max(side, cu.beside[i]); });
  if (side > -Infinity) parts.push(`<span class="warn">let op: de kap over ${de} ligt deels naast de wal en komt daar tot ${fmt(side, 1)} mm boven de kam</span>`);
  return parts.length ? { height: h, lift, text: parts.join(' · ') } : null;
}
// v73: zo ver blijft de omtrek van een steg af. De kap (ruimte + 0,3 mm speling + wand) moet na het bijsnijden (0,4 mm
// binnen de omtrek, bij afdrukruimte 1,2 mm) nog helemaal binnen de plaat liggen, met 0,5 mm over. Lepel 2 + 0,3 + 2,5 +
// 1,2 + 0,5 = 6,5 mm; beetplaat 0 + 0,3 + 2 + 0,4 + 0,5 = 3,2 mm. Was 3 mm voor alles: bij een lepel lag de kap dan
// net te smal en sneed de uitsparing door de zijkant (niet-manifold randen).
function partClear(kind, min = false) {
  const [gap, wall] = kind === 'lepel' ? [num('lepelGap'), num('lepelWall')] : kind === 'beetplaat' ? [num('beetGap'), num('beetWall')] : [num('basisGap'), num('basisWall')];
  // min: wat er minstens moet zijn (kap met 1,5 mm wand), ook als de omtrek daarvoor voorbij de plooi moet
  return min ? (gap || 0) + 0.3 + Math.min(1.5, wall || 2) + (gap > 0.05 ? 1.2 : 0.4) : Math.max(3, (gap || 0) + 0.3 + (wall || 2) + (gap > 0.05 ? 1.2 : 0.4) + 0.5);
}
// Diepte langs de as van het hoogste scanpunt boven (u, w) (voor nieuwe omtrekpunten rond een steg), of null.
function scanDepthAt(axis) {
  const tree = viewer.scanMesh?.geometry.boundsTree; if (!tree) return null;
  const b = axisBasis(axis), N = new THREE.Vector3(...b.N), ray = new THREE.Ray();
  return (u, w) => { ray.origin.set(...[0, 1, 2].map(k => b.U[k] * u + b.V[k] * w + b.N[k] * 500)); ray.direction.copy(N).negate(); const hit = tree.raycastFirst(ray, THREE.DoubleSide); return hit ? hit.point.dot(N) : null; };
}
// v73: houdt de scan vlak naast de steg op (minder dan de benodigde afstand), dan is er rond de steg geen tandvlees
// om de plaat op te bouwen: de omtrek kwam dan buiten de scan en de lepel kreeg niet-manifold randen of zelfs een
// vlies over de tongruimte. De scanrand wordt daar vloeiend verlengd (zoals 'aanvullen'; paars = ontworpen), met een
// zachte overgang naar de rest van de rand. Geeft { gapBefore, length, faces } of null (niet nodig).
const SURROUND_DONE = new WeakMap();
function surroundParts(kinds = CONTOUR_KINDS) {
  const inc = includedParts(); if (!inc.length || !S.scan) return null;
  const clear = Math.max(...kinds.map(partClear)), key = clear.toFixed(2) + '|' + inc.map(p => p.id).join(',');
  if (SURROUND_DONE.get(S.scan) === key) return null;
  const axis = contourAxis(), F = footprintField(inc.map(p => p.soup), axis, clear + 8), b = F.basis;
  const m = weld(S.scan, 1e-6), { loops } = boundaryLoops(m);
  if (!loops.length) return null;
  const P = m.positions, lens = loops.map(l => loopLength(m, l)), loop = loops[lens.indexOf(Math.max(...lens))]; // zoals extendBorder: de langste rand
  let minD = Infinity; for (const v of loop) { const d = F.at(...b.project([P[v * 3], P[v * 3 + 1], P[v * 3 + 2]])).d; if (d < minD) minD = d; }
  SURROUND_DONE.set(S.scan, key);
  if (!(minD < clear + 0.5)) return null;
  const full = clear + 2 - Math.max(0, minD), lo = clear + 0.5, hi = clear + 4;
  const weight = p => { const d = F.at(...b.project(p)).d; if (d <= lo) return 1; if (d >= hi) return 0; const t = (hi - d) / (hi - lo); return t * t * (3 - 2 * t); };
  // De aanvulling mag zichzelf en de scan niet snijden. Loopt de scanrand onder de steg door (daar is niets gescand),
  // dan kan een lange aanvulling omklappen: dan korter proberen. Lukt het niet, dan eerst losse flarden scan vlak naast
  // de steg (smaller dan 3 mm) weghalen en gaten onder de steg dichten (vanaf zo'n flard klapte de aanvulling terug
  // over de scan) en opnieuw. Lukt het dan nog niet: niet aanvullen, maar het melden.
  const tryExtend = src => { for (const f of [1, 0.65, 0.4]) {
    const e = extendBorder(src, { length: full * f, step: 0.5, weight });
    if (!e.report.added) return null;
    const si = selfIntersections(weld(e.soup, 1e-6), { maxPairs: 5e6 });
    let bad = 0; for (let t = e.report.designedFrom; t < si.faces.length; t++) bad += si.faces[t];
    if (!bad) return { e, length: full * f };
  } return null; };
  let src = S.scan, srcDesigned = S.designedFrom ?? null, tidy = null, got = tryExtend(src);
  if (!got) {
    const near = partZone(inc.map(p => p.soup), axis, 2);
    tidy = tidyBorder(S.scan, { designedFrom: srcDesigned, fringe: 1.5, notchWidth: 0, protect: p => !near(p), holeSize: 0, holeNear: near });
    if (tidy.report.fringeFaces || tidy.report.holes) { src = tidy.soup; srcDesigned = tidy.designedFrom; got = tryExtend(src); }
  }
  if (!got) { // v98: niet overal even lang: alleen korter waar de aanvulling anders omklapt
    const e = extendBorderSafe(src, { length: full, step: 0.5, weight });
    if (e.report.added && !e.report.crossing) got = { e, length: full, partly: Math.round(e.report.shorter) };
  }
  if (!got) { S.surroundFail = S.scan; return { failed: true, gapBefore: Math.max(0, minD), clear }; }
  const ext = got.e, length = got.length;
  S.history.push({ soup: S.scan, aux: snapshotAux() }); noteAction('scan'); if (S.history.length > 8) S.history.shift(); S.future = [];
  setScan(ext.soup, S.scanName, { reset: false, designedFrom: Math.min(srcDesigned ?? Infinity, ext.report.designedFrom), keepWax: true });
  SURROUND_DONE.set(S.scan, key);
  return { gapBefore: Math.max(0, minD), length, clear, faces: ext.report.added, partly: got.partly ?? 0, shorter: length < full - 0.05, flaps: tidy?.report.fringeFaces ?? 0, holes: tidy?.report.holes ?? 0 };
}
const surroundText = r => { const de = partDe(S.parts[0]); return r.failed
  ? `<span class="warn">de scan houdt ${fmt(r.gapBefore, 1)} mm naast ${de} op (nodig is ${fmt(r.clear, 1)} mm) en de rand kon daar niet zonder kruisen worden aangevuld: scan het tandvlees rond ${de} mee, of teken de omtrek zelf</span>`
  : `scanrand rond ${de} aangevuld (paars = ontworpen, niet gescand): de scan hield ${fmt(r.gapBefore, 1)} mm naast ${de} op, nodig is ${fmt(r.clear, 1)} mm${r.shorter ? ` · ${fmt(r.length, 1)} mm verlengd, verder klapte de aanvulling om` : ''}${r.partly ? ` · over ${r.partly} mm van de rand korter, anders klapte de aanvulling om` : ''}${r.flaps ? ` · eerst ${int(r.flaps)} facetten losse flarden naast ${de} weggehaald` : ''}${r.holes ? ` · ${r.holes === 1 ? '1 gat' : `${r.holes} gaten`} onder ${de} gedicht` : ''}`; };
function updatePartsUI() {
  const has = S.parts.length > 0;
  $('partsBox').classList.toggle('hide', !has);
  for (const e of document.querySelectorAll('.part-field, .parts-layer')) e.classList.toggle('hide', !has);
  if (!has) { $('partsList').innerHTML = ''; return; }
  $('partsList').innerHTML = S.parts.map((p, i) => {
    const w = partWord(p), de = partDe(p), name = p.kind === 'steg' ? 'Steg' : `Onderdeel ${i + 1}`;
    return `<div class="part-row"><div class="part-title"><b>${name}</b><span class="sub">${int(p.faces)} facetten · ${p.size.map(v => fmt(v)).join(' × ')} mm</span></div>`
      + `<div class="seg" role="group" aria-label="${name}"><button type="button" data-part="${i}" data-pmode="scan" aria-pressed="${p.mode !== 'apart'}">Over ${de}</button><button type="button" data-part="${i}" data-pmode="apart" aria-pressed="${p.mode === 'apart'}">Zonder ${w}</button></div>`
      + `<a class="download" href="#" data-part-dl="${i}">↓ ${name} als STL</a></div>`;
  }).join('');
  const mode = includedParts().length === S.parts.length ? 'scan' : includedParts().length ? '' : 'apart';
  for (const id of ['lepelPart', 'beetPart', 'basisPart']) { const sel = $(id); sel.value = mode || 'scan'; for (const o of sel.options) o.textContent = o.value === 'scan' ? `Over ${partDe(S.parts[0])} (hoort bij de scan)` : `Zonder ${partWord(S.parts[0])} (alleen op de kaak)`; }
}
function setPartMode(i, mode) {
  const list = i == null ? S.parts.map((_, k) => k) : [i];
  if (!list.some(k => S.parts[k] && S.parts[k].mode !== mode)) return;
  S.history.push({ soup: S.scan, aux: snapshotAux() }); noteAction('scan'); if (S.history.length > 8) S.history.shift(); S.future = [];
  S.parts = S.parts.map((p, k) => list.includes(k) ? { ...p, mode } : p);
  const keep = keepDesign();
  viewer.setParts(S.parts); updatePartsUI(); showWax(); refreshOverlay();
  const w = partWord(S.parts[list[0]]), de = partDe(S.parts[list[0]]);
  status(mode === 'apart' ? `Zonder ${w}: lepel, beetplaat en basis liggen alleen op de kaak. ${de[0].toUpperCase() + de.slice(1)} blijft doorzichtig zichtbaar.` : `Over ${de}: lepel, beetplaat en basis krijgen een kap over ${de}; de ruimte eronder wordt uitgespaard.`);
  restoreDesign(keep);
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-pmode]'); if (b) { setPartMode(+b.dataset.part, b.dataset.pmode); return; }
  const a = e.target.closest('[data-part-dl]'); if (!a) return; e.preventDefault();
  const i = +a.dataset.partDl, p = S.parts[i]; if (!p) return;
  download(writeSTL(p.soup, p.kind === 'steg' ? 'Steg' : 'Onderdeel'), `${p.kind === 'steg' ? 'STEG' : 'ONDERDEEL' + (i + 1)}_${safe(S.scanName.replace(/(_voorbereid)?\.stl$/i, ''))}.stl`);
});
for (const id of ['lepelPart', 'beetPart', 'basisPart']) $(id).addEventListener('change', e => setPartMode(null, e.target.value));
// Alles wat door het pasvlak heen steekt (wortels van tanden, onderkant van wal/gingivaband/handvat) wegsnijden met
// een 'weefselblok' waarvan één zijde exact het scanoppervlak is (iets ruimer dan de omtrek). Zo blijft het pasvlak gelijk aan de scan.
// Weefselblok: wat door het pasvlak steekt (onderkant van beetwal, handvat, gingivaband) wordt weggesneden.
// v68: een blok wordt pas gemaakt als de vorige poging mislukte. v70: dun blok (2,5 mm) via het iso-oppervlak; het oude
// blok (normaal-offset, 8 mm) sneed zichzelf aan de weefselkant van een smalle kam of tussen tanden duizenden keren.
// deep: het oude, diepe blok, voor de prothese (de gingivaband steekt daar nog tot 9 mm onder de scan).
// v73: alleen de makers; samenvoegen + aftrekken + wegsnijden gebeurt in één keer (unionSubtractClip) en elk blok wordt
// hooguit één keer gemaakt (de prothese bouwt bij een terugval van de gingiva opnieuw).
// v93: het snijvlak ligt 0,002 mm ín de plaat (was 0,005 mm eronder): het hele pasvlak komt zo uit één snede. Eerst bleef rond
// elke wortel of tandvleesband die door de plaat stak een randje van 0,005 mm staan (400–2.700 wandjes per prothese), in het
// 3D-beeld van de STL een ring van fijne lijntjes, net een barst. Het blok snijdt ook de plaat zelf: de rand drukt bij de
// lip- en wangbandjes anders 0,1–0,2 mm in het slijmvlies. Tot 1 mm van de plaatrand ligt het snijvlak er nog wel onder: daar is
// het pasvlak gladgestreken en liepen de twee vlakken om en om door elkaar (1–4 snijdende driehoekparen per plaat).
const CLIP_IN = 0.002, CLIP_RIM = 0.005;
function tissueMakers(kind, reverse, surface, { deep = false, reach = 0 } = {}) { // v100: reach = zo ver steekt een tand buiten de rand: het blok moet daar ook liggen
  const s = S.contours.get(kind); if (!s?.closed) return [];
  const src = scanForPlates(), memo = []; let rim = null; // rim: de rand van de plaat zelf
  const rimLines = () => { if (!rim) { const m = weld(surface, 1e-5), p = m.positions; rim = boundaryLoops(m).loops.map(l => Array.from(l, v => [p[v * 3], p[v * 3 + 1], p[v * 3 + 2]])); } return rim; };
  // v80: ook het diepe blok als iso-oppervlak: het normaal-offset-blok van 8 mm sneed zichzelf op de echte bovenkaak
  // 94.628 keer (iso: 208, en sneller); de terugval van de prothese en de basis met sockets werden daar onbruikbaar.
  const makers = (deep ? [[1.5, 8, 'iso'], [1, 4, 'iso'], [0.6, 2.5, 'normal']] : [[1.5, 2.5, 'iso'], [1, 1.5, 'iso'], [0.6, 2.5, 'normal']]).map(([margin, wall, method], i) => [i < 2 ? Math.max(margin, reach) : margin, wall, method]).map(([margin, wall, method], i) => async () => {
    if (memo[i]) return memo[i];
    if (i) await tick('Weefselblok opnieuw proberen…');
    const wide = s.edge ? trimByEdge(src, { inset: 0, splitAt: S.designedFrom ?? null }).soup : trimByOutline(src, s.points, s.axis, { margin }).soup;
    return (memo[i] = await shellAsync(wide, { gap: -CLIP_IN, allowNegativeGap: true, rimGap: { gap: CLIP_RIM, width: 1, lines: rimLines() }, wall, reverse: !reverse, method, quick: method === 'iso' }, {}, () => tick()));
  });
  return makers;
}
// v100: hoe ver staat elk element met zijn hals buiten de getekende basisrand (mm, van opzij gezien langs de as van de omtrek)?
// Alleen boven een bandje is dat met opzet (band); elders hangt de tand buiten de basis (edge).
function teethOutside(min = 1) {
  const s = S.contours.get('basis'); if (!s?.closed || !S.teeth.length || !S.frame) return { band: [], edge: [] };
  const flat = axisBasis(s.axis ?? S.frame.N).project, poly = s.points.map(flat), soups = teethWorldSoups();
  const outside = ([x, y]) => { let ins = false, d = Infinity; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [ax, ay] = poly[j], [bx, by] = poly[i]; if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) ins = !ins; const l = (bx - ax) ** 2 + (by - ay) ** 2, t = l ? Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l)) : 0; d = Math.min(d, Math.hypot(ax + (bx - ax) * t - x, ay + (by - ay) * t - y)); } return ins ? 0 : d; };
  return teethOverEdge(S.teeth.map((t, i) => {
    t.updateMatrixWorld(); const e = t.matrixWorld.elements, o = [e[12], e[13], e[14]], ax = vec.norm([e[4], e[5], e[6]]), P = soups[i].soup; let over = 0, neck = o;
    for (let k = 0; k < P.length; k += 9) { const p = [P[k], P[k + 1], P[k + 2]]; if (Math.abs(vec.dot(vec.sub(p, o), ax)) > 0.8) continue; const d = outside(flat(p)); if (d > over) { over = d; neck = p; } }
    return { fdi: t.userData.fdi, over, neck, me: vec.norm([e[0], e[1], e[2]]), w: t.userData.dims.md / 2 };
  }), S.anatomy?.an, { min });
}
// Zo ver moet het weefselblok reiken: het blok hield 1,5 mm voorbij de rand op, en een tand die verder naar buiten staat, bleef
// daar met zijn wortel in de kaak steken (op een echte onderkaak met steg 5,3 mm bij element 37).
function overReach() { const e = teethOutside(1.2).edge; return e.length ? Math.max(...e.map(t => t.over)) + 1.5 : 0; }
function overSurface(surface, reach) { const s = S.contours.get('basis'); return reach > 0 && s?.closed && !s.edge ? trimByOutline(scanForPlates(), s.points, s.axis, { margin: reach }).soup : surface; }
// Een 7 zonder basis eronder (hals meer dan 2 mm buiten de rand, niet boven een bandje) valt weg: hij is de laatste van de rij, er
// ontstaat geen gat, en hij zou de prothese laten kantelen. Een 6 of een voortand blijft staan en wordt gemeld.
function dropUnsupportedSevens() {
  S.noBase = []; if (S.selectedTeeth.size || $('setupMode').value === 'manual' || (S.copySource && sourceKind() === 'teeth')) return;
  const out = teethOutside(2).edge.map(t => t.fdi).filter(f => f % 10 === 7 && !S.teeth.some(t => t.userData.fdi === f + 1)); if (!out.length) return;
  for (const t of S.teeth.filter(t => out.includes(t.userData.fdi))) { t.parent?.remove(t); S.sel?.delete?.(t); }
  S.teeth = S.teeth.filter(t => !out.includes(t.userData.fdi)); S.noBase = out.sort((a, b) => a - b);
  tools.renderLists(); S.teethInitial = teethSnapshot(); invalidateTeethDependents(); renderToothList(); refreshOverlay();
}
// v93: ruimte tot de scan ingesteld? Dan de laag tussen scan en pasvlak (tot 0,05 mm in de plaat) uit tanden, tandvlees en wal
// snijden, vóór ze met de plaat één geheel worden: zo blijft de ruimte ook onder de tanden vrij (csg.unionSubtractClip).
function spacerMaker(kind, reverse, gap) {
  const s = S.contours.get(kind); if (!(gap > 0) || !s?.closed) return null; let memo = null;
  return async () => memo ??= await shellAsync(s.edge ? trimByEdge(scanForPlates(), { inset: 0, splitAt: S.designedFrom ?? null }).soup : trimByOutline(scanForPlates(), s.points, s.axis, { margin: 1.5 }).soup, { gap: 0, wall: gap + 0.05, reverse, method: 'iso', round: 0 }, {}, () => tick());
}
const clipWarn = () => toast('Let op: delen die door het pasvlak steken konden niet automatisch worden weggesneden. Controleer het pasvlak.', true);
// v69: zelfdoorsnijding van de scan zelf (één keer per scan)
const SCAN_SI = new WeakMap();
// v76: zelfdoorsnijding van platen en scan in de worker (300.000 facetten: ruim 1 s blokkade bij elke Controle);
// runChecks toont eerst 'wordt gecontroleerd…' en vult de uitkomst in zodra die er is.
const PLATE_SI = new WeakMap();
function siLater(map, soup) {
  const v = map.get(soup); if (v !== undefined) return v instanceof Promise ? null : v;
  map.set(soup, selfIntersectionsAsync(weld(soup, 1e-6), { maxPairs: 5e6 }).then(r => { map.set(soup, { pairs: r.pairs, truncated: r.truncated }); if (S.step === 'controle') runChecks(); }, err => { console.warn('zelfdoorsnijding', err); map.set(soup, { pairs: 0, failed: true }); if (S.step === 'controle') runChecks(); }));
  return null;
}
// v82: wat het samenvoegen soms aan snijdende driehoeken achterlaat (1–32 paren: een plooitje in het pasvlak, een
// inham waar de kap over de steg de lepelrand raakt) herstellen, in de worker; de telling meteen bewaren voor Controle
async function cleanIntersections(soup) {
  await tick('Snijdende driehoeken zoeken en herstellen…');
  let r; try { r = await repairSelfIntersectionsAsync(soup); } catch (e) { console.warn('herstel zelfdoorsnijding', e); return { soup, note: '' }; }
  PLATE_SI.set(r.soup, { pairs: r.after, truncated: false });
  return { soup: r.soup, note: r.changed ? ` · ${r.before - r.after} snijdende driehoekparen hersteld (lap tot ${fmt(r.maxDev, 2)} mm van het ontwerp)${r.after ? `, ${r.after} over` : ''}` : '' };
}
// v69: de kartelige scanrand wordt in het raakvlak gladgestreken (hooguit 0,3 mm); die laatste strook niet meetellen
const rimBandOf = rep => rep?.rimSmoothed > 0.02 ? 0.5 : 0;
function waxNote() { const st = S.wax && S.wax.soup === S.scan ? S.wax.stats() : null; return (st?.points ? ` · was op ${int(st.points)} punten (max ${fmt(st.max, 2)} mm): daar ligt de plaat bewust vrij van de scan` : ''); }
// Pasvlak-controle: afstand scan → plaat t.o.v. de ingestelde ruimte; het aangevulde (ontworpen) deel telt niet mee.
S.fit = {};
// v101: ligt nog niet de helft van het pasvlak op de scan (zonder ingestelde ruimte), dan ontbreekt er een stuk van het werkstuk. Eerst
// stond daar alleen een rood percentage, met 'gesloten ✓' ervoor.
const NO_SEAT = 'Niet gebruiken: dit werkstuk ligt niet op de kaak, er ontbreekt een stuk. Teken de omtrek iets krapper (binnen de scan) en maak het opnieuw.';
const noSeat = () => Object.entries(S.fit).some(([k, f]) => f && !f.gap && f.within < 0.5 && (S.plates[k] || (k === 'basis' && S.plates.monoblock)));
function fitCheck(kind, surface, soup, gap, rimSeal = 0, rimBand = 0) {
  const s = S.contours.get(kind); let skip = s?.splitIndex != null && s.splitIndex < surface.length / 9 ? s.splitIndex : null;
  // v72: onder een steg die bij de scan hoort is bewust ruimte uitgespaard: daar niet meten
  const inc = includedParts(); let barTail = '';
  if (inc.length) {
    const zone = partZone(inc.map(p => p.soup), contourAxis(), 0.5), keep = [], n = surface.length / 9; let kept = 0;
    for (let t = 0; t < n; t++) {
      if (skip != null && t === skip) skip = kept;
      const c = [0, 1, 2].map(k => (surface[t * 9 + k] + surface[t * 9 + 3 + k] + surface[t * 9 + 6 + k]) / 3);
      if (zone(c)) continue; keep.push(t); kept++;
    }
    if (keep.length < n) { const sub = new Float32Array(keep.length * 9); keep.forEach((t, i) => sub.set(surface.subarray(t * 9, t * 9 + 9), i * 9)); surface = sub; barTail = ` · ruimte onder ${partDe(inc[0])} niet meegeteld`; }
  }
  const f = fitReport(surface, soup, gap, { skipFrom: skip, rimSeal, rimBand });
  S.fit[kind] = f ? { ...f, gap, designed: skip != null } : null;
  if (!f) return '';
  const tail = (skip != null ? ' · aangevuld deel niet meegeteld' : '') + (rimBand > 0 ? ` · kartelige scanrand gladgestreken (laatste ${fmt(rimBand, 1)} mm niet meegeteld)` : '') + barTail;
  if (!gap && f.within < 0.5) toast(NO_SEAT, true);
  if (!gap) { const ok = f.p99 <= 0.05; return ` · <span class="${ok ? 'ok' : 'err'}">pasvlak ${Math.round(f.within * 1000) / 10}% binnen 0,05 mm van de scan, 99% ≤ ${fmt(f.p99, 3)} mm</span>${tail}`; }
  const ok = f.closeP99 <= 0.05;
  return ` · <span class="${ok ? 'ok' : 'err'}">afdrukruimte ${fmt(gap, 2)} mm: ${Math.round(f.within * 1000) / 10}% binnen 0,05 mm, nergens meer dan ${fmt(f.closeP99, 3)} mm te dicht (99%)</span>${f.bridged > 0.005 ? ` · ${Math.round(f.bridged * 1000) / 10}% overbrugd (smalle plooien)` : ''}${tail}`;
}

// ---------- werkstukken ----------
// Laat onderranden van wallen/handvatten op de scan aansluiten: halverwege de plaatdikte, nooit door het pasvlak.
function conformTo(sink) {
  const mesh = viewer.scanMesh; if (!mesh) return null;
  const ray = new THREE.Raycaster(); ray.firstHitOnly = true;
  return (q, n) => {
    const N = new THREE.Vector3(...n).normalize();
    ray.set(new THREE.Vector3(...q).addScaledVector(N, 40), N.clone().negate());
    const hit = ray.intersectObject(mesh, false)[0];
    return hit ? hit.point.addScaledVector(N, sink).toArray() : null;
  };
}
function showPlate(kind, soup, color) {
  const old = viewer.groups.plates.getObjectByName(kind);
  if (old) { viewer.groups.plates.remove(old); old.geometry.dispose(); old.material.dispose(); }
  if (soup) { const m = makeMesh(soup, color, { opacity: kind === 'basis' || kind === 'basisTeeth' ? 1 : 0.9, roughness: kind === 'basisTeeth' ? 0.32 : 0.45 }); m.name = kind; viewer.groups.plates.add(m); }
  syncPlateVisibility(); applyLayers(); refreshScanOutside();
}
// Toon per stap alleen het bijbehorende werkstuk; in de latere stappen de prothese.
function syncPlateVisibility() {
  const show = { bewerken: S.sculpt ? ['sculpt'] : null, lepel: ['lepel'], beetplaat: ['beetplaat'], basis: ['basis', 'basisTeeth'], opstelling: [], controle: ['basis', 'lepel', 'beetplaat'], productie: ['basis', 'lepel', 'beetplaat'] }[S.step];
  for (const child of viewer.groups.plates.children) child.visible = show ? show.includes(child.name) : true;
  if (S.step === 'scan' || S.step === 'analyse') { for (const child of viewer.groups.plates.children) child.visible = false; } // scan zelf goed zien bij bewerken
  else if (['controle', 'productie', 'opdracht'].includes(S.step)) { // alleen het werkstuk dat nu gekozen is
    const work = $('work').value, pick = work === 'lepel' ? 'lepel' : work === 'beetplaat' ? 'beetplaat' : 'basis';
    for (const child of viewer.groups.plates.children) child.visible = child.name === pick || (pick === 'basis' && child.name === 'basisTeeth');
  }
  viewer.render();
}
function clearPlates() { S.plates = {}; viewer.clearGroup('plates'); for (const id of ['lepelResult', 'beetResult', 'basisResult']) $(id).innerHTML = ''; }
function plateSummary(soup) {
  const q = quality(weld(soup, 1e-6));
  // v69: alleen platte (nul-oppervlak) driehoekjes van het samenvoegen = gewoon gesloten; dat gaf eerst de verwarrende
  // melding '0 niet-manifold randen'
  const state = q.watertight || (q.open === 0 && q.flipped === 0 && q.nonManifold === 0) ? `gesloten ✓${q.degenerate ? ` (${int(q.degenerate)} plat driehoekje${q.degenerate === 1 ? '' : 's'} van het samenvoegen, onschadelijk)` : ''}`
    : q.open === 0 && q.flipped === 0 ? `gesloten, ${int(q.nonManifold)} niet-manifold rand${q.nonManifold === 1 ? '' : 'en'} (delen raken elkaar; controleer in de slicer)`
    : `⚠ niet volledig gesloten (${int(q.open)} open randen)`;
  const loose = q.components > 1 ? ` · ⚠ ${q.components} losse delen (raakt handvat of wal de plaat niet? verklein de afstand of schakel het onderdeel uit)` : '';
  return { q, text: `${int(q.faces)} facetten · ${state}${loose} · volume ${fmt(Math.abs(q.volume))} mm³` };
}
function plateLink(kind, label) { return `<a class="download" href="#" data-download="${kind}">↓ ${label}</a>`; }
document.addEventListener('click', e => { const a = e.target.closest('[data-download]'); if (!a) return; e.preventDefault(); const p = S.plates[a.dataset.download]; if (p) download(writeSTL(p.soup, p.name), p.file); });
function needFrame(feature) { if (computeFrame() || S.frame) return true; toast(`${feature} overgeslagen: zet eerst de referentiepunten (stap Analyse).`); return false; }

// v68: waarschuwing als de buitenkant in smalle ruimtes (tussen tanden, diepe plooien) te dicht bij de scan komt
const thinNote = rep => rep?.thin > 0.003 ? ` · <span class="err">⚠ op ${fmt(rep.thin * 100, 1)}% van de buitenkant minder dan ⅓ van de dikte tot de scan: in smalle ruimtes (tussen tanden) schiet de buitenkant over de scan heen. Vul die ruimtes eerst met was (Analyse) of kies een kleinere afstand/dikte</span>` : '';
const reducedNote = rep => {
  const sc = S.scan && SIMPLIFIED.get(S.scan);
  return (sc ? ` · scan vereenvoudigd (${int(sc.before)} → ${int(sc.after)} facetten): elk origineel scanpunt binnen ${fmt(sc.maxDeviation, 3)} mm` : '')
    + (rep?.reduced ? ` · oppervlak vereenvoudigd (${int(rep.reduced.before)} → ${int(rep.reduced.after)} facetten, max. ${fmt(rep.reduced.maxDeviation, 3)} mm)` : '');
};
async function buildLepel() {
  ensureWorkableScan();
  const surface = surfaceFor('lepel'), gap = num('lepelGap'), wall = num('lepelWall'), reverse = $('lepelReverse').checked;
  const rep = {};
  await tick(gap > 0 ? `Lepel opbouwen (${fmt(gap, 2)} mm afdrukruimte)…` : 'Lepel opbouwen…');
  const edge = S.contours.get('lepel')?.edge;
  let soup = await shellAsync(surface, { gap, wall, reverse, checkThin: true, trimSpikes: !!edge }, rep, () => tick());
  const shellSoup = soup; // pasvlak meten zonder weefselstops (die raken de scan bewust)
  const extras = [], notes = [];
  if ($('lepelHandle').checked && needFrame('Handvat')) { extras.push(handleGeometry(S.frame, handleParams(), handleOpts('lepel'))); notes.push('handvat'); }
  if ($('lepelStops').checked && gap > 0 && needFrame('Weefselstops')) {
    // v72: geen stop onder of naast een steg die bij de scan hoort (daar is de lepel uitgespaard)
    const inc = includedParts(), zone = inc.length ? partZone(inc.map(p => p.soup), S.frame.N, gap + wall + 1) : null;
    const pts = stopPoints(surface, ['R', 'M', 'L'].map(k => S.landmarks[k]).filter(Boolean)).filter(p => !(zone && zone(p)));
    if (pts.length) { extras.push(...tissueStops(pts, S.frame.N, { gap, wall })); notes.push(`${pts.length} weefselstop${pts.length === 1 ? '' : 's'}`); }
  }
  const cutters = $('lepelPerforated').checked && needFrame('Perforaties') ? perforations(S.frame, { form: $('archForm').value }) : [];
  if (cutters.length) notes.push(cutters.length + ' perforaties');
  const pb = await partBlocks('lepel', surface, gap, wall); // v72: over de steg
  if (pb) { extras.push((await smoothCap(pb, soup, surface, gap, wall, reverse)) ?? pb.cap); cutters.push(pb.relief); } // v75: gladde kap
  if (extras.length || cutters.length) {
    await tick('Samenvoegen met de lepel…');
    await loadManifold();
    soup = await unionSubtract([soup, ...extras], cutters);
  }
  const siFix = await cleanIntersections(soup); soup = siFix.soup;
  const lab = await engraveCode(soup); if (lab?.soup) soup = lab.soup; // v87
  await tick('Pasvlak controleren…');
  const { text } = plateSummary(soup), fitTxt = fitCheck('lepel', surface, shellSoup, gap, 0, rimBandOf(rep)) + waxNote() + partNote(pb ? wall : null) + siFix.note;
  S.plates.lepel = { soup, name: 'Individuele lepel', file: `LEPEL_${safe($('caseName').value)}${partSuffix()}.stl`, label: lab?.info ?? null };
  showPlate('lepel', soup, COLORS.plate.lepel);
  const edgeTxt = edge ? ` · rand langs de scanrand${edge.inset ? ` (${fmt(edge.inset)} mm erbinnen)` : ''}${rep.openedFaces ? ` · ${int(rep.openedFaces)} facetten van dunne punten aan de scanrand weggelaten` : ''}` : '';
  result('lepelResult', `Lepel klaar: ${text}${edgeTxt}${fitTxt}${thinNote(rep)}${reducedNote(rep)}${rep.holesFilled ? ` · ${rep.holesFilled} gaten in de scan gedicht` : ''}${notes.length ? ' · ' + notes.join(', ') : ''}${labelNote(lab?.info)}.<br>${plateLink('lepel', 'Lepel-STL')}`);
  status('Lepel gegenereerd.'); updateDone();
}
$('lepelBuild').onclick = () => busy('Lepel berekenen…', buildLepel);
$('biteFit').addEventListener('change', () => { $('biteDraft').disabled = $('biteFit').value !== 'block'; });
// v94: waar komen de lijnen op de beetwal? t = plek op de boog van de wal; from = net boven de plaat
function rimMarks(arch, crestAt, plate) {
  ensureAnatomy(); const can = canineNow(); if (!can) return null;
  const near = xy => { let t = 0, d = Infinity; for (let i = 0; i <= 1200; i++) { const u = -1 + i / 600, p = arch(u), e = (p[0] - xy[0]) ** 2 + (p[1] - xy[1]) ** 2; if (e < d) { d = e; t = u; } } return t; };
  return { sure: can.sure, at: [0, near(can.points.R.xy), near(can.points.L.xy)].map(t => ({ t, from: (crestAt ? crestAt(t) : 0) + plate + 0.5 })) };
}
async function buildBeet() {
  ensureWorkableScan();
  surfaceFor('beetplaat'); // controle: is er een (gesloten) omtrek?
  const gap = num('beetGap'), wall = num('beetWall'), reverse = $('beetReverse').checked;
  if ($('biteFit').value === 'block' && !(S.wax?.stats().points)) { await tick('Ondersnijdingen opvullen met was…'); waxBlockout(); }
  const draft = null, rep = {};
  await tick('Plaatoppervlak uitsnijden…');
  const surf2 = surfaceFor('beetplaat'); // na eventueel uitblokken: scan + was
  // met afdrukruimte: de ruimte loopt aan de rand naar 0, zodat de plaatrand precies op de scan(rand) ligt
  const seal = gap > 0 && $('beetSeal').checked ? Math.max(0.5, num('beetSealWidth') || 2) : 0;
  await tick(gap > 0 ? `Plaat opbouwen (${fmt(gap, 2)} mm afstand tot de scan)…` : 'Plaat opbouwen…');
  // langs de scanrand: dunne punten die het bijsnijden liet staan niet meenemen (breekbaar, en ze geven overlapjes)
  let soup = await shellAsync(surf2, { gap, wall, reverse, rimSeal: seal, checkThin: true, trimSpikes: !!S.contours.get('beetplaat')?.edge }, rep, () => tick());
  const extras = [], notes = []; let capTxt = ''; S.rimLined = false;
  const pb = await partBlocks('beetplaat', surf2, gap, wall); // v72: over de steg (v73: vóór de wal, die moet erboven blijven)
  if ($('rimOn').checked && needFrame('Beetwal')) {
    const rs = $('rimRule').checked ? ruleSetup({ forceCrest: true, extend: 0, rim: false }) : null; // een nieuwe wal: volgens de regels
    const height = rs?.rule ? t => rs.rule.at(Math.abs(t), 1) : num('rimHeight');
    // v68: volgens de regels ligt het occlusievlak soms ónder de kam (betande scan: de 'kam' zijn de tanden). Zo'n wal
    // zou helemaal in de plaat verdwijnen en de plaat kapotmaken: dan geen wal, met uitleg.
    const crest = rs?.arch?.crest, buried = rs?.rule && crest?.heightAt ? (() => { let low = 0; for (let i = 0; i <= 40; i++) { const t = -1 + i / 20; if (height(t) - crest.heightAt(t) < gap + wall + 1) low++; } return low > 20; })() : false;
    const noFold = rs?.rule?.edge && S.contours.get('beetplaat')?.edge; // plooi niet gescand: de plooiregel heeft geen basis
    if (buried || noFold) notes.push(`<span class="warn">beetwal overgeslagen: ${noFold ? 'de plooi is niet gescand, dus de plooiregel (occlusievlak) is niet te bepalen' : `volgens de plooiregel ligt het occlusievlak hier niet boven de kam (${fmt(rs.rule.front)} / ${fmt(rs.rule.back)} mm; betande scan?)`}. Zet "Volgens de regels" uit en kies een walhoogte als je toch een wal wilt</span>`);
    else {
      if (rs && S.anatomy) S.anatomy.arch = rs.arch;
      const form = $('archForm').value === 'crest' ? 'oval' : $('archForm').value, arch = rs?.arch ?? null, rimW = { width: num('rimWidth'), anteriorWidth: num('rimFrontWidth') };
      const cap = pb ? rimOverCap(height, pb.cap, { ...rimW, form, arch }) : null; // v73: wal blijft boven de kap over de steg
      const rimGeo = { ...rimW, height: cap ? cap.height : height, embed: 3, form, arch }; let rimSoup = biteRim(S.frame, { ...rimGeo, conform: conformTo(gap + wall * 0.5) });
      // v94: de middellijn en de hoektandpunten van de modelanalyse als groefjes op de wal: in de mond te controleren, en na het
      // scannen van de wal leest het programma ze weer terug (exampleRef)
      const marks = $('rimLines').checked ? rimMarks(arch ?? formArch({ width: S.frame.width, depth: S.frame.depth, form }), crest?.heightAt ?? null, gap + wall) : null;
      S.rimLined = !!marks; if (marks) { await loadManifold(); rimSoup = await unionSubtract([rimSoup], rimGrooves(S.frame, marks.at, rimGeo)); notes.push(`middellijn en hoektandlijnen op de wal${marks.sure ? '' : ' (gemiddelde plek: kijk ze na in de mond)'}`); }
      extras.push(rimSoup);
      notes.push(rs?.rule ? `beetwal volgens regels (kamlijn; hoogte voor ${fmt(rs.rule.front + (cap?.lift ?? 0))} / achter ${fmt(rs.rule.back + (cap?.lift ?? 0))} mm boven de kam${rs.rule.notes.length ? '; ' + rs.rule.notes.join('; ') : ''})` : `beetwal ${fmt(num('rimHeight') + (cap?.lift ?? 0))} mm`);
      if (cap) capTxt = ' · ' + cap.text;
    }
  }
  if ($('beetHandle').checked && needFrame('Handvat')) { extras.push(handleGeometry(S.frame, handleParams(), handleOpts('beetplaat'))); notes.push('handvat'); }
  // beetwal of handvat: wat door het pasvlak steekt wegsnijden (de kap raakt het pasvlak niet). v93: ook zonder wal of handvat,
  // als de plaat op de scan ligt: de rand drukte bij de lip- en wangbandjes 0,1 mm in het slijmvlies
  const clip = extras.length > 0 || !(gap > 0 || draft);
  if (pb) extras.push((await smoothCap(pb, soup, surf2, gap, wall, reverse)) ?? pb.cap); // v75: gladde kap
  if (extras.length || clip) {
    if (extras.length) await tick(`${notes.some(n => n.startsWith('beetwal')) ? 'Beetwal' : notes.includes('handvat') ? 'Handvat' : 'Kap'} samenvoegen met de plaat…`);
    await loadManifold();
    // v73: samenvoegen, steg uitsparen en wat door het pasvlak steekt wegsnijden in één keer
    const rr = {}, makers = clip && !draft ? tissueMakers('beetplaat', reverse, surf2) : [];
    if (makers.length) await tick('Samenvoegen en wat door het pasvlak steekt wegsnijden…');
    soup = await unionSubtractClip([soup, ...extras], pb ? [pb.relief] : [], makers, rr, { spacer: makers.length ? spacerMaker('beetplaat', reverse, gap) : null });
    if (makers.length && rr.clip < 0) { console.warn('weefselblok', rr.clipError); clipWarn(); }
  }
  const siFix = await cleanIntersections(soup); soup = siFix.soup;
  const lab = await engraveCode(soup); if (lab?.soup) soup = lab.soup; // v87
  await tick('Pasvlak controleren…');
  const edge = S.contours.get('beetplaat')?.edge;
  const { text } = plateSummary(soup), fitTxt = fitCheck('beetplaat', surf2, soup, gap, seal, rimBandOf(rep)) + waxNote() + partNote(pb ? wall : null) + siFix.note;
  S.plates.beetplaat = { soup, name: 'Beetplaat', file: `BEETPLAAT_${safe($('caseName').value)}${partSuffix()}.stl`, label: lab?.info ?? null };
  showPlate('beetplaat', soup, COLORS.plate.beetplaat);
  const edgeTxt = edge ? ` · rand langs de scanrand${edge.inset ? ` (${fmt(edge.inset)} mm erbinnen)` : ' (plaatrand = scanrand)'}${rep.openedFaces ? ` · ${int(rep.openedFaces)} facetten van dunne punten aan de scanrand weggelaten` : ''}` : '';
  const sealTxt = seal ? ` · rand ligt op de scan (afstand loopt in de laatste ${fmt(seal)} mm naar 0)` : '';
  const tip = gap > 0 && S.fit.beetplaat && S.fit.beetplaat.within < 0.5 ? ' · tip: een beetplaat heeft normaal 0 mm afstand tot de scan' : '';
  result('beetResult', `Beetplaat klaar: ${text}${edgeTxt}${sealTxt}${fitTxt}${thinNote(rep)}${tip}${reducedNote(rep)}${draft ? ` · uitblokken ${draft}° (${rep.changed} punten, max ${fmt(rep.maxLift, 2)} mm)` : ''}${capTxt}${notes.length ? ' · ' + notes.join(', ') : ''}${labelNote(lab?.info)}.<br>${plateLink('beetplaat', 'Beetplaat-STL')}`);
  status('Beetplaat gegenereerd.'); updateDone();
}
$('beetBuild').onclick = () => busy('Beetplaat berekenen…', buildBeet);
// Rand-keuze gewijzigd: rand opnieuw bepalen en een bestaande beetplaat direct opnieuw maken
for (const [kind, ids] of Object.entries({ beetplaat: ['beetEdge', 'beetEdgeInset'], lepel: ['lepelEdge', 'lepelEdgeInset'] })) for (const id of ids) $(id).addEventListener('change', () => {
  if (!S.scan || !S.contours.get(kind)?.closed) return;
  const had = !!S.plates[kind], label = kind === 'lepel' ? 'Lepel' : 'Beetplaat';
  busy(`Rand ${kind} bepalen…`, async () => { ensureFrame(); autoContour(kind); if (had) { await tick(`${label} opnieuw opbouwen…`); await (kind === 'lepel' ? buildLepel : buildBeet)(); } });
});

// ---------- tandopstelling ----------
const toothMaterial = () => new THREE.MeshStandardMaterial({ color: COLORS.tooth, roughness: 0.32, metalness: 0 });
function clearTeeth() { selectTooth(null); tools?.centric(); tools?.clearOpp(); viewer.clearGroup('teeth'); S.copyReport = null; S.rimFit = null; S.rimOccluded = false; S.occlSkipped = null; S.teeth = []; S.teethHistory = []; S.teethFuture = []; S.teethInitial = null; S.grindHistory = []; tools?.resetRows(); renderToothList(); }
function teethSnapshot() { return tools ? tools.snapshot() : S.teeth.map(t => ({ fdi: t.userData.fdi, p: t.position.toArray(), q: t.quaternion.toArray() })); }
function applyTeethSnapshot(snap) { if (tools) return tools.applySnapshot(snap); for (const s of snap) { const t = S.teeth.find(o => o.userData.fdi === s.fdi); if (t) { t.position.fromArray(s.p); t.quaternion.fromArray(s.q); t.updateMatrixWorld(); } } viewer.render(); }
function pushTeethHistory() { S.teethHistory.push(teethSnapshot()); if (S.teethHistory.length > 60) S.teethHistory.shift(); S.teethFuture = []; noteAction('teeth'); invalidateTeethDependents(); }
function invalidateTeethDependents() { if (S.plates.monoblock || S.plates.basis) { delete S.plates.monoblock; delete S.plates.basis; delete S.plates.elementen; showPlate('basis', null); showPlate('basisTeeth', null); $('basisResult').innerHTML = '<span class="err">Opstelling gewijzigd: genereer de prothese opnieuw.</span>'; } }
function syncConceptUI() { $('customConcept').classList.toggle('hide', $('concept').value !== 'custom'); }
$('concept').addEventListener('change', syncConceptUI);
// v84: overbeet en overjet van de front volgen het gekozen opstelconcept (daarna zelf aan te passen)
$('concept').addEventListener('change', () => { const c = CONCEPTS[$('concept').value]; if (c && $('concept').value !== 'custom') { $('frontOverbite').value = c.overbite; $('frontOverjet').value = c.overjet; $('frontOverbite').dispatchEvent(new Event('change')); $('frontOverjet').dispatchEvent(new Event('change')); } });
// v93: de tandmaat van nu: één getal, of per element als de front een eigen maat heeft (hoektandpunten, zie buildTeeth)
function toothScale() { const b = num('toothScale') / 100, back = b * (S.libScale || 1), front = S.frontScale ? b * S.frontScale : back; return Math.abs(front - back) < 1e-6 ? back : id => id % 10 <= 3 ? front : back; }
// Boog en occlusievlak volgens de regels (gemeten kamlijn + plooiregel). null zonder scan of bij een standaardboog.
function ensureAnatomy() { if (!S.scan) return null; if (!S.anatomy || S.anatomy.soup !== S.scan) runAnatomy(); return S.anatomy; }
// v82: met een beetwal als voorbeeld komen boog en occlusievlak uit de wal (rimPlan), ook bij een andere boogvorm.
function ruleSetup({ forceCrest = false, extend = 6, scale = null, rim = true } = {}) {
  // v94: bij een oude prothese waarvan de tanden te lezen zijn, komen boog en occlusievlak daaruit (daarna nog per tand gepast)
  const r = rim ? rimSource() : null, old = rim && !r && exampleRef()?.source === 'prothese' ? S.copySource.rim : null, raise = rim ? num('biteRaise') || 0 : 0;
  if (!S.scan || !(forceCrest || r || old || $('archForm').value === 'crest')) return null;
  const a = ensureAnatomy(); if (!a) return null;
  const fo = $('frontOffset').value === '' ? null : num('frontOffset'), sc = scale ?? toothScale();
  if (r || old) {
    const plan = rimPlan(r ?? old, { jaw: S.frame.jaw, scale: sc, extend, raise: old ? 0 : raise }); // bij een oude prothese komt de beethoogte er na het overnemen bij
    plan.arch.crest = crestArch(a.an);
    if (r) return { arch: plan.arch, rule: plan.rule, rim: plan, rimData: r };
    const t = exampleRef().teeth, h = oldHeight(t), avg = f => (f(t.sides.R.top) + f(t.sides.L.top)) / 2; // hoogte: van snijrand naar knobbel van de oude tanden
    return { arch: plan.arch, rule: { ...plan.rule, front: avg(v => v[0]), back: avg(v => v.at(-1)), at: (s, sMax, pos) => pos ? h(...pos) : avg(v => v[0]) }, old: plan };
  }
  const arch = setupArch(a.an, { concept: $('concept').value, front: fo, scale: sc, extend });
  return arch ? { arch, rule: occlusalPlaneRule(a.an) } : null;
}
// v94: beethoogte bijgesteld: hetzelfde occlusievlak, d mm hoger (of lager)
const liftRule = (q, d) => ({ ...q, front: q.front + d, back: q.back + d, at: (s, sMax, pos) => q.at(s, sMax, pos) + d });
// v82: de front met het labiale vlak op de labiale walrand en de snijrand op de bovenkant (twee rondes, met tussendoor
// de contacten opnieuw), daarna per element meten hoe het t.o.v. de wal staat
async function rimFitTeeth(rs, overlap, crestPts) {
  tools.centric();
  const g = S.teeth[0].parent; g.updateWorldMatrix(true, false);
  const W = g.matrixWorld.clone(), Wi = W.clone().invert();
  const items = () => S.teeth.map(t => { t.updateMatrix(); return { fdi: t.userData.fdi, soup: t.userData.soup, M: W.clone().multiply(t.matrix) }; });
  for (let round = 0; round < 2; round++) {
    const fit = rimToothFit(rs.rimData, rs.rim, items(), S.frame);
    let moved = 0;
    fit.forEach((r, i) => {
      if (!r.move || Math.hypot(...r.move) < 0.02) return;
      const t = S.teeth[i], p = new THREE.Vector3().setFromMatrixPosition(W.clone().multiply(t.matrix)).add(new THREE.Vector3(...r.move)).applyMatrix4(Wi);
      t.position.copy(p); t.updateMatrix(); moved++;
    });
    if (!moved) break;
    if (S.teeth.length > 1) { await tick('Contactpunten aansluiten…'); window.__contacts = await tools.contactMain(overlap, crestPts); }
  }
  const fit = rimToothFit(rs.rimData, rs.rim, items(), S.frame);
  return { fit, sum: rimSummary(fit) };
}
// de opstelling t.o.v. de wal meten (controle); null zonder wal of elementen
function rimFitNow(rs = null) {
  const r = rimSource(); if (!r || !S.teeth.length) return null;
  rs ??= ruleSetup(); if (!rs?.rim) return null;
  tools.centric();
  const g = S.teeth[0].parent; g.updateWorldMatrix(true, false); const W = g.matrixWorld;
  const fit = rimToothFit(r, rs.rim, S.teeth.map(t => { t.updateMatrix(); return { fdi: t.userData.fdi, soup: t.userData.soup, M: W.clone().multiply(t.matrix) }; }), S.frame);
  return { fit, sum: rimSummary(fit) };
}
function rimMeasure() { return rimFitNow()?.sum ?? null; }
function currentArchFn() {
  const f = S.frame; if (!f) return null;
  if ($('archForm').value === 'crest' && S.anatomy?.soup === S.scan && S.anatomy.arch) return S.anatomy.arch;
  return formArch({ width: f.width, depth: f.depth, form: $('archForm').value === 'crest' ? 'oval' : $('archForm').value });
}
// v86: draagvlak voor de ruimte boven de kam bij het opstellen: de omtrek van de basis als die er al is, anders de
// omtrek die de anatomie voorstelt (bij ⚡ komt de omtrek pas na het opstellen). Niet de hele scan: buiten de omtrek
// staan lip en wang, en die liggen bij de hoektand tot 2 mm boven de kam.
function bearingSurface() {
  if (!S.scan) return null;
  try { if (S.contours.get('basis')?.closed) return surfaceFor('basis'); } catch { /* geen bruikbare omtrek */ }
  if (!S.anatomy?.an || !S.anatomy.cast || S.anatomy.soup !== S.scan) return null;
  const src = scanBase();
  if (S.bearing?.src === src && S.bearing.an === S.anatomy.an) return S.bearing.soup;
  try {
    const ol = proposeOutline(S.anatomy.cast, S.anatomy.an, 'basis', { notchFrena: false });
    const soup = trimByOutline(src, carveFrena(smoothOutline(resampleLoop(ol.points, 0.6), 2.5), S.anatomy.cast, S.anatomy.an, 'basis').points, contourAxis()).soup;
    S.bearing = { src, an: S.anatomy.an, soup }; return soup;
  } catch (e) { console.warn('draagvlak', e); return null; }
}
// v86/v90: per element hoeveel mm de kroon te laag staat: boven de tandvleesrand minder dan de bodem boven het draagvlak
// (Map fdi → mm). + 0,15 mm: bij sockets komt de socketspeling (0,08) en 0,05 marge bij het inkorten erbij; zo hebben
// beide koppelingen dezelfde opstelling en meldt Controle daarna niets meer.
async function crownNeed(frame = S.frame) {
  const surf = bearingSurface(); if (!surf || !frame) return null;
  const floor = Math.max(0.3, num('socketFloor') || 1), over = num('gingivaOver') || 0;
  const cut = await crownClearance(withCervix(teethWorldSoups()), surf, frame, { floor: floor + 0.15, pause: () => tick() });
  return new Map(cut.map(c => [c.fdi, c.d - over]));
}
// v90: welke 7-en staan na het overnemen van een oude prothese op het tuber of de pad (zelfde regel als roomPlan: ≥ 1 mm
// te laag en ≥ 1 mm meer dan de 6 ernaast)? De kaak is sinds de oude prothese veranderd; de opstelling verhogen kan niet
// (die komt uit de oude prothese), dus de 7 valt weg, zoals bij de plooiregel en op een beetwal.
async function buriedSevens() {
  await tick('Ruimte boven de kam…');
  const need = await crownNeed(); if (!need) return [];
  return roomPlan(need, new Map(), { explicit: false }).omit;
}
// v86: ruimte boven de kam bij het opstellen (bij de plooiregel; een beetwal, een kopieprothese of een vast occlusievlak
// bepalen de hoogte zelf; v90: op een beetwal en na een kopieprothese valt een 7 op het tuber/de pad wel weg, zie
// omitOnly en buriedSevens; bij een vast occlusievlak meldt Controle het alleen). Elke kroon hoort tot de tandvleesrand boven
// de bodem te blijven (Bodem onder de elementen, ook bij een monoblock: zo hebben beide koppelingen dezelfde
// opstelling). Een 7 die alleen zelf geen ruimte heeft (tuber, pad) valt weg; voor de rest komt het occlusievlak
// zoveel hoger als nodig (voor en achter apart, het vlak blijft recht; hooguit 2,5 mm). Eerst stond op de demo-onderkaak
// de hals van de molaren 0,5 mm en die van de hoektanden 1,9 mm ín de kam (achter 4 mm lager dan voor, omdat de pad
// niet te vinden was), en op de echte bovenkaak de 27 op het tuber (kroon tot 3,3 mm boven de hals in het slijmvlies).
// v90: omitOnly (beetwal): de wal bepaalt de hoogte, dus alleen een 7 op het tuber/de pad weglaten, niets verhogen.
async function roomForTeeth(placed, rule, { explicit = false, frame = S.frame, omitOnly = false } = {}) {
  if (!rule || !frame) return null;
  await tick('Ruimte boven de kam…');
  const need = await crownNeed(frame); if (!need) return null;
  const floor = Math.max(0.3, num('socketFloor') || 1);
  const maxD = Math.max(1, ...placed.map(t => t.distance ?? 0)), tOf = new Map(placed.map(t => [t.fdi, Math.max(0, Math.min(1, (t.distance ?? 0) / maxD))]));
  const plan = roomPlan(need, tOf, { explicit }), omit = plan.omit; let raise = omitOnly ? null : plan.raise;
  // v94: de beethoogte blijft zoveel mogelijk zoals de regel zegt: kronen mogen eerst 8 % korter (zie fitHeights), alleen wat dan
  // nog tekortkomt, gaat van het occlusievlak af. Niet boven een steg: daar is door de kap eromheen juist meer hoogte nodig
  if (raise && $('heightAuto').checked && !S.parts.some(p => p.mode === 'scan')) raise = roomPlan(new Map([...need].filter(([f]) => !omit.includes(f)).map(([f, d]) => [f, d - 0.08 * (placed.find(t => t.fdi === f)?.dims.height ?? 8)])), tOf, { explicit: true }).raise;
  if (!raise && !omit.length) return null;
  let r2 = null;
  if (raise) {
    const F = rule.front + raise.dv, B = rule.back + raise.da;
    r2 = { ...rule, front: F, back: B, raised: raise, notes: [...rule.notes], at: (s, sMax) => F + (B - F) * Math.max(0, Math.min(1, s / (sMax || 1))) };
  }
  const parts = [];
  if (raise) parts.push(`occlusievlak ${fmt(raise.dv, 1)} mm (voor) / ${fmt(raise.da, 1)} mm (achter) hoger: anders kwamen kronen minder dan ${fmt(floor, 1)} mm boven het pasvlak`);
  if (omit.length) parts.push(`${omit.sort((a, b) => a - b).join(', ')} weggelaten: geen ruimte boven ${frame.jaw === 'upper' ? 'het tuber' : 'de pad'}`);
  return { rule: r2, omit, text: parts.join(' · ') };
}
/**
 * v94: de lengte van de tanden uit de beethoogte. Het occlusievlak ligt vast (plooiregel, waswal, oude prothese of eigen hoogte);
 * tussen dat vlak en de kam is er meer of minder plaats, en de kronen worden zo lang als daarbij past (chooseHeights in
 * tandmaat.js). De snijranden en knobbels blijven op hun plek, de breedte volgt uit de hoektanden. Staat 'Lengte volgt de
 * beethoogte' uit, dan worden ze alleen korter waar het anders niet past (shorten). keep: lengtes uit een bewaard project.
 */
async function fitHeights({ keep = null, smile = null, shorten = true, ideal = false } = {}) {
  S.toothLen = null; if (!S.teeth.length || !S.frame) return null;
  const upper = S.frame.jaw === 'upper', q = upper ? 1 : 4, auto = $('heightAuto').checked && !ideal, manual = (num('toothLength') || 100) / 100, sc = toothScale(), nat = t => { const o = S.teeth.find(x => x.userData.fdi % 10 === t); return o ? o.userData.dims.height / scaleOf(sc, o.userData.fdi) : toothDimensions(q * 10 + t, 1).height; };
  let k = keep, pick = null;
  // gedeeltelijke prothese: de buurtanden in de mond bepalen de lengte, niet de ruimte boven de kam (en 'ruimte' zou de buurtand meten)
  if (!k && $('work').value === 'partieel') { if (Math.abs(manual - 1) < 1e-3) return null; k = new Map([1, 2, 3, 4, 5, 6, 7, 8].map(t => [t, manual])); }
  if (!k) {
    const surf = bearingSurface(); if (!surf) return null; await tick('Lengte van de tanden bepalen…'); tools.centric();
    const list = S.teeth.map(t => { freshSoup(t); t.updateMatrixWorld(); return { fdi: t.userData.fdi, soup: t.userData.soup, m: t.matrixWorld.elements }; });
    const room = crownRoom(list, surf, S.frame, { floor: Math.max(0.3, num('socketFloor') || 1) + 0.15, over: num('gingivaOver') || 0 });
    pick = chooseHeights(room, { size: { front: scaleOf(sc, q * 10 + 1), back: scaleOf(sc, q * 10 + 4) }, upper, height: nat, smile, manual, ...(auto ? {} : { most: 1 }) }); k = pick.k;
    if (!auto) k = new Map([...k].map(([t, v]) => [t, (shorten ? Math.min(1, v / Math.min(1, manual)) : 1) * manual])); // alleen korter waar het anders niet past
  }
  if (tools.stretch(k) && S.teeth.length > 1) { await tick('Contactpunten aansluiten…'); window.__contacts = await tools.contactMain($('coupling').value === 'socket' ? -0.02 : 0.05, S.copySource && S.copySource.kind !== 'none' ? null : S.anatomy?.an ? crestArch(S.anatomy.an)?.points ?? null : null); }
  const len = t => { const o = S.teeth.find(x => x.userData.fdi % 10 === t); return o ? o.userData.dims.height : null; };
  S.toothLen = { k: Object.fromEntries(k), central: len(1), canine: len(3), molar: len(6), tight: pick?.tight ?? [], short: !!pick?.short, smile: auto ? smile : null, auto };
  return S.toothLen;
}
// in gewone woorden: hoe lang zijn de tanden geworden
function lengthText() {
  const L = S.toothLen; if (!L?.central) return ''; const v = Object.values(L.k), lo = Math.min(...v), hi = Math.max(...v);
  return ` · lengte${L.smile ? ' volgens de lachlijn op de wal' : L.auto ? ' volgens de beethoogte' : ''}: middelste snijtand ${fmt(L.central)} mm${L.canine && L.molar ? `, hoektand ${fmt(L.canine)} mm, eerste molaar ${fmt(L.molar)} mm` : ''}${!L.auto ? '' : lo < 0.985 && L.short ? `; tot ${Math.round((1 - lo) * 100)} % korter, want er is weinig hoogte` : hi > 1.015 && !L.smile ? `; tot ${Math.round((hi - 1) * 100)} % langer, want er is veel hoogte` : ''}${L.tight.length ? `; te weinig hoogte boven de kam bij tand ${L.tight.join(', ')}` : ''}`;
}
async function buildTeeth({ exclude = [], keepScale = null, keepFront = null, keepHeights = null, canines = true, forCopy = false } = {}) {
  // zonder keuze in de opdrachtbon: 7–7 (14 elementen, geen verstandskiezen), daarna wat niet op de kam past weglaten
  const explicit = S.selectedTeeth.size > 0;
  let ids = explicit ? [...S.selectedTeeth] : (jaw() === 'upper' ? FDI_UPPER : FDI_LOWER).filter(id => id % 10 !== 8);
  // v90: exclude = elementen die al weggelaten zijn (een 7 op het tuber na het overnemen van een oude prothese); keepScale =
  // tandmaat vasthouden (de kronen moeten op die van de oude prothese passen; zonder de 7 ging de maat van 103 naar 105 %)
  if (exclude.length) ids = ids.filter(id => !exclude.includes(id));
  let frame = computeFrame();
  // geen referentiepunten: zelf zetten en de kaak analyseren (zoals ⚡ Alles automatisch), niet om punten vragen
  if (!frame && S.scan) { frame = ensureFrame(); if (!S.anatomy || S.anatomy.soup !== S.scan) runAnatomy(); }
  if (!frame) frame = S.frame = defaultFrame(jaw());
  // v82: is het voorbeeld een beetwal, dan komen boog en occlusievlak uit de wal (v94: ook uit een oude prothese met leesbare tanden)
  if (S.copySource && await placeExample()) { runAnatomy(); frame = S.frame; }
  const kind = S.copySource ? sourceKind() : null, ref = S.copySource ? exampleRef() : null;
  if (ref?.mid) { const x = midlineOffset(null); if (x) { runAnatomy(); frame = S.frame; } } // middellijn van het voorbeeld
  const rs = ruleSetup(), useRule = rs?.rim || rs?.old ? true : $('planeMode').value === 'rule' && rs?.rule;
  if (rs && S.anatomy) S.anatomy.arch = rs.arch;
  const lib = await tools.librarySetting(), mode = $('setupMode').value;
  const ideal = lib.librarySet && mode === 'ideal' ? bowIdeal(lib.librarySet, frame.jaw) : null;
  if (mode === 'manual') ids = [];
  // v76: tandmaat en aantal in verhouding met de kaak, voor alle tandvormen: de opstelling past op de gemeten kam
  // met het tuber (BK) of de retromolaire pad (OK) vrij, zo nodig zonder 7-en (fitDentition). Tandmaat (%) blijft
  // een handmatige factor daarbovenop. Externe bibliotheek: breedtes uit de echte kronen.
  const baseScale = num('toothScale') / 100, auto = $('libAutoSize').checked && mode !== 'manual';
  let fit = null, factor = 1, can = null, front = keepFront; // v93: can = plan uit de hoektandpunten, front = eigen maat van 1–3
  if (auto && rs && S.anatomy) {
    const widthOf = lib.librarySet ? (id => libraryTooth(lib.librarySet, id, { scale: 1, rootLength: 1 })?.md ?? toothDimensions(id, 1).md) : (id => toothDimensions(id, 1).md);
    fit = fitDentition(S.anatomy.an, { widthOf, gap: lib.librarySet ? 0 : 0.15, concept: $('concept').value, front: $('frontOffset').value === '' ? null : num('frontOffset'), archAt: rs?.rim || rs?.old ? (sc => ruleSetup({ scale: sc, extend: 14 })?.arch ?? null) : null });
    // v83: beide wallen in het voorbeeld: tandmaat en 7-en ook passend op beide wallen (van de middellijn tot het einde van
    // elke wal). Zo rekenen het ontwerp van de bovenkaak en dat van de onderkaak met dezelfde maat en dezelfde elementen.
    const orim = rs?.rim ? oppRimSetup() : null;
    if (fit && orim) {
      const fw = rimDentitionFit(rs.rimData, rs.rim, { jaw: frame.jaw, widthOf, gap: lib.librarySet ? 0 : 0.15 });
      const fo = rimDentitionFit(orim.rim, orim.plan, { jaw: orim.frame.jaw, widthOf, gap: lib.librarySet ? 0 : 0.15 });
      const all = [fit, fw, fo].filter(Boolean), k7 = Math.min(...all.map(g => g.k7)), k6 = Math.min(...all.map(g => g.k6)), omit7 = k7 < 0.92;
      fit = { ...fit, k7, k6, omit7, scale: Math.max(0.88, omit7 ? Math.min(1, k6) : Math.min(1.05, k7)), avail: fit.avail.map((v, i) => Math.min(v, ...all.slice(1).map(g => g.avail[i]))), rims: true };
    }
    // v93: de hoektanden op de punten van de modelanalyse: de front (1–3) krijgt de maat die van de middellijn tot het
    // hoektandpunt past, de zijtanden de maat voor de rest van de kam. Niet met ideale standen uit een bibliotheek, of als de
    // punten alleen geschat zijn. v94: ook met een voorbeeld. Dan komen de punten van de hoektandlijnen op de waswal, of van de
    // hoektanden van de oude prothese; een wal zonder lijnen krijgt de punten van de kaak eronder. Met twee wallen rekenen beide
    // ontwerpen met dezelfde maat: alleen als er lijnen op de wal van deze kaak staan volgt de front die.
    const want = fit && canines && !ideal && $('canineRule').checked ? canineNow() : null;
    const at = kind === 'teeth' || orim ? (fixedCanines(want) ? want : null) : want;
    // een oude prothese bepaalt ook waar de rij ophoudt en hoeveel tanden er staan
    if (at && ref?.ends) { const sd = archSides(rs.arch), n = ['R', 'L'].map(k => ref.teeth.sides[k].n), far = [['R', -1], ['L', 1]].map(([k]) => sd.near(...ref.ends[k]).s), best = n[0] === n[1] ? (far[0] + far[1]) / 2 : far[n[0] > n[1] ? 0 : 1]; fit = { ...fit, avail: [best, best], omit7: Math.max(...n) < 7, old: n }; }
    if (at?.sure) { const c = { ...at, widths: toothWidths(frame.jaw, widthOf) }, plan = fitToCanines(c, fit, fit.old ? { over: 0.2, keep7: true } : {}); can = plan && { ...plan, at: c }; }
    if (fit) { factor = can ? can.back : fit.scale; if (can) { front = can.front; fit = { ...fit, omit7: can.omit7 }; } if (fit.omit7 && !explicit) ids = ids.filter(id => id % 10 !== 7);
      if (fit.old && !explicit) ids = ids.filter(id => id % 10 <= fit.old[isRightSide(id) ? 0 : 1]); }
  }
  if (keepScale) factor = keepScale;
  // v78: twee rondes. De kronen sluiten op een gebogen boog dichter aan dan hun mesiodistale breedte: na het aansluiten
  // bleef 1,5–2,7 mm per kant over tot het tuber/de pad. Tweede ronde met de maat die precies tot daar reikt.
  let scale, placed, dropped, contactRep = null, roomTxt = '';
  const crest2D = () => (S.anatomy?.an ? crestArch(S.anatomy.an)?.points : null) ?? null; // kam in het boogvlak: elementen houden hun afstand ertoe
  // v86: ruimte boven de kam bij de plooiregel (zie roomForTeeth): zo nodig een tweede opstelling met een hoger
  // occlusievlak en/of zonder een 7 op het tuber of de pad
  const roomWanted = useRule && !rs?.rim && kind !== 'teeth' && mode !== 'manual' && !ideal;
  // v90: op een beetwal bepaalt de wal de hoogte; een 7 op het tuber of de pad valt wel weg (kroon in het slijmvlies)
  const omitWanted = !roomWanted && !!rs?.rim && !!rs?.rule && mode !== 'manual' && !ideal && !explicit;
  // v94: 'Beethoogte bijstellen' komt bovenop de automatische hoogte (op een wal en een oude prothese: bovenop die van het voorbeeld)
  const bite = num('biteRaise') || 0, flat = num('occlHeight') + bite, lift = useRule && !rs?.rim && !rs?.old ? bite : 0;
  S.roomAdj = null; S.noBase = [];
  for (let room = 0; room < 2; room++) {
  for (let pass = 0; pass < 2; pass++) {
    // de boog hangt via de frontverschuiving af van de tandbreedtes: opnieuw voor de gekozen maat
    const size = () => front ? id => id % 10 <= 3 ? baseScale * front : scale : scale; // v93
    scale = baseScale * factor;
    if (rs) { const r2 = ruleSetup({ scale: size() }); if (r2) { rs.arch = r2.arch; if (S.anatomy) S.anatomy.arch = r2.arch; } }
    for (let attempt = 0; attempt < 5; attempt++) {
      placed = placeTeeth(ids, frame, {
        form: $('archForm').value === 'crest' ? 'oval' : $('archForm').value, arch: rs?.arch ?? null, scale: size(), shape: $('anteriorShape').value, concept: $('concept').value, library: lib.library, librarySet: lib.librarySet, ideal,
        occlusalHeight: useRule ? rs.rule.at : flat, gap: num('basisGap'), wall: num('basisWall'),
        custom: { spee: num('cSpee'), wilson: num('cWilson'), labial: num('cLabial'), cusp: num('cCusp') },
      }, viewer.scanMesh);
      dropped = [];
      if (!explicit && rs && S.anatomy) {
        const rep = staticsReport(placed.map(t => ({ fdi: t.fdi, x: t.arch2d[0], y: t.arch2d[1] })), S.anatomy.an) || [];
        dropped = rep.filter(r => r.beyond > 2 && r.fdi % 10 >= 6).map(r => r.fdi);
        // nooit een eerste molaar weglaten als er daardoor een gat ontstaat: alleen van achteren af
        dropped = dropped.filter(f => f % 10 === 7 || !placed.some(t => t.fdi === f + 1 && !dropped.includes(t.fdi)));
      }
      // vangnet: past een eerste molaar dan nog niet, nog wat kleiner (tot 85 % van de handmatige maat)
      if (!auto || explicit || !dropped.some(f => f % 10 === 6) || scale <= baseScale * 0.85) break;
      scale *= 0.97;
    }
    placed = placed.filter(t => !dropped.includes(t.fdi));
    S.libScale = scale / baseScale; S.frontScale = front; S.sizeFit = fit ? { ...fit, scale: S.libScale } : null;
    clearTeeth();
    const curve = rs?.arch ?? formArch({ width: frame.width, depth: frame.depth, form: $('archForm').value === 'crest' ? 'oval' : $('archForm').value });
    S.teethPlan = { ...(S.teethPlan || {}), curve, plane: useRule ? null : flat };
    for (const t of placed) { const mesh = tools.makeToothMesh(t, toothMaterial()); viewer.groups.teeth.add(mesh); S.teeth.push(mesh); }
    // externe bibliotheek: eerst grof aansluiten op de kroonbreedte
    if (lib.librarySet && S.teeth.length) tools.packMain();
    // v78: alle tandvormen: contacten op de echte kronen (buren drongen tot 1 mm in elkaar of hadden 1 mm spleet)
    // monoblock: 0,05 mm in elkaar (na het samenvoegen een kleine contactvlakte); losse tanden in sockets: 0,02 mm speling
    // v82: op de beetwal schuiven de elementen langs de boog uit de wal (die geeft per plek de juiste afstand tot de kam;
    // de afstand tot de kam vasthouden zette de premolaren in de overgang 0,5–1 mm naast het walmidden)
    // v83: beide wallen: de middellijn van de bovenwal (voor beide ontwerpen dezelfde)
    const mid = rs?.rim ? sharedMidline() : null;
    if (mid) { const row = tools.rows().main; if (row) S.midShift.main = row.project(...row.to2D(mid).slice(0, 2)).s; }
    if (S.teeth.length > 1) { await tick('Contactpunten aansluiten…'); contactRep = await tools.contactMain($('coupling').value === 'socket' ? -0.02 : 0.05, rs?.rim ? null : crest2D()); window.__contacts = contactRep; }
    // v82: op de beetwal: front met het labiale vlak op de walrand, snijranden op de bovenkant
    if (mid) tools.centerMain(S.midShift.main); // v83: middellijn van de bovenwal
    if (rs?.rim && S.teeth.length) { await tick('Front op de beetwal zetten…'); S.rimFit = await rimFitTeeth(rs, $('coupling').value === 'socket' ? -0.02 : 0.05, null); }
    if (mid && rs?.rim && S.teeth.length) { tools.centerMain(S.midShift.main); S.rimFit = await rimFitTeeth(rs, $('coupling').value === 'socket' ? -0.02 : 0.05, null); }
    // v83: elk element weer loodrecht op de boog; daarna de contacten opnieuw (het draaien opende ze tot 0,14 mm, en de
    // tandboog viel dan in twee delen)
    if (rs?.rim && S.teeth.length && !ideal) {
      if (tools.alignMain() && S.teeth.length > 1) { contactRep = await tools.contactMain($('coupling').value === 'socket' ? -0.02 : 0.05, null); window.__contacts = contactRep; if (mid) tools.centerMain(S.midShift.main); }
      S.rimFit = rimFitNow(rs) ?? S.rimFit;
    }
    // v86: in de tweede opstelling (ruimte boven de kam) de maat houden: zonder de 7 op het tuber kwam er aan die kant
    // ruimte vrij, en de maat ging van 99 naar 105 % (langere kronen, minder ruimte)
    if (pass || room || !fit || explicit || keepScale || !S.teeth.length) break;
    const ends = tools.dentitionEnds();
    if (can) { // v93: voortanden en zijtanden apart bijstellen: de hoektanden op hun punt, de laatste molaar tot het tuber of de pad
      const back = scale / baseScale, g = canineGoal(can.at), r = refineToCanines({ ...can.at, reach: (g.R + g.L) / 2 }, fit, { front, back, base: baseScale, reach: tools.toothReach(3), ends }, fit.old ? { over: 0.2 } : {}); if (!r) break; Object.assign(can, r);
      if (Math.abs(r.front / front - 1) < 0.004 && Math.abs(r.back / back - 1) < 0.006) break;
      front = r.front; factor = r.back; continue;
    }
    const k = Math.min(fit.avail[0] / ends[0], fit.avail[1] / ends[1]);
    const next = Math.min(fit.omit7 ? 1 : 1.05, (scale / baseScale) * k);
    if (!(k > 1.01) || !(next > scale / baseScale * 1.005)) break;
    factor = next;
  }
  if (room || !(roomWanted || omitWanted || lift) || !S.teeth.length) break;
  const adj = roomWanted || omitWanted ? await roomForTeeth(placed, rs.rule, { explicit, frame, omitOnly: omitWanted }) : null;
  S.roomAdj = adj ? { raise: adj.rule?.raised ?? null, omit: adj.omit } : null;
  if (!adj && !lift) break;
  if (adj?.omit.length) ids = ids.filter(id => !adj.omit.includes(id));
  if (adj?.rule) rs.rule = adj.rule;
  if (lift) rs.rule = liftRule(rs.rule, lift);
  roomTxt = adj?.text ?? '';
  }
  // v94: de lengte van de kronen uit de beethoogte (bij een oude prothese pas als de tanden daarop gepast zijn)
  S.toothLen = null; if (S.teeth.length && mode !== 'manual' && !forCopy) await fitHeights({ keep: keepHeights, smile: ref?.smile ? ref.smile + bite : null, shorten: roomWanted, ideal: !!ideal }); // de lachlijn blijft staan als de beet hoger gaat
  if ($('bothJaws').checked && S.teeth.length) await tools.buildOpp({ silent: true });
  // v83: onderkaak met beide wallen: na de occlusie met de bovenkaak opnieuw meten (de front staat dan hoger dan de onderwal)
  S.rimOccluded = !!(rs?.rim && S.oppRimFit && frame.jaw === 'lower');
  if (S.rimOccluded) S.rimFit = rimFitNow(rs);
  tools.renderLists();
  S.teethInitial = teethSnapshot();
  invalidateTeethDependents();
  renderToothList(); refreshOverlay();
  const planeTxt = rs?.rim ? `occlusievlak uit de beetwal: voor ${fmt(rs.rule.front)} / achter ${fmt(rs.rule.back)} mm boven de kam${S.rimFit?.sum?.front != null ? `; front gemiddeld ${fmt(S.rimFit.sum.front, 2)} mm van de labiale walrand` : ''}${S.rimOccluded ? `; in occlusie met de bovenkaak op de bovenwal (snijranden ${fmt(S.rimFit?.sum?.incisal ?? 0, 1)} mm boven de onderwal)` : ''}`
    : rs?.old ? `occlusievlak van de oude prothese: voor ${fmt(rs.rule.front)} / achter ${fmt(rs.rule.back)} mm boven de kam`
    : useRule ? `occlusievlak volgens plooiregel: voor ${fmt(rs.rule.front)} / achter ${fmt(rs.rule.back)} mm boven de kam${rs.rule.notes.length ? ' (' + rs.rule.notes.join('; ') + ')' : ''}` : `occlusievlak ${fmt(flat)} mm boven de kam${$('planeMode').value === 'rule' ? ' (plooiregel vraagt een scan)' : ''}`;
  S.canineFit = can ? { front: S.frontScale, back: S.libScale, limited: can.limited } : null;
  const sizeTxt = can ? ` (${{ lijnen: 'hoektanden op de lijnen van de waswal', prothese: 'hoektanden zoals op de oude prothese', hand: 'hoektanden op de punten die je zelf zette' }[can.at.source] ?? 'hoektanden volgens de modelanalyse'}: voortanden ${Math.round(S.frontScale * 100)} %, zijtanden ${Math.round(S.libScale * 100)} %${can.limited === 'kam' ? '; de voortanden zijn iets kleiner dan de punten vragen, achter is te weinig kam' : can.limited === 'maat' && fixedCanines(can.at) ? (S.frontScale > 1 ? '; breder kunnen de voortanden niet, de hoektanden staan nog vóór het punt' : '; smaller kunnen de voortanden niet, de hoektanden staan nog achter het punt') : ''}${fit.omit7 && !explicit ? '; zonder 7-en: te weinig kamlengte' : ''})` : fit?.rims ? ` (tandmaat ${Math.round(S.libScale * 100)} %, passend op beide wallen${fit.omit7 && !explicit ? '; zonder 7-en: de wallen zijn te kort' : ''})`
    : fit ? ` (tandmaat ${Math.round(S.libScale * 100)} % in verhouding met de kaak, ${frame.jaw === 'upper' ? 'tuber' : 'retromolaire pad'} vrij${fit.omit7 && !explicit ? '; zonder 7-en: te weinig kamlengte' : ''})`
    : S.libScale < 0.995 ? ` (tandmaat automatisch ${Math.round(S.libScale * 100)} % zodat de molaren op de kam passen)` : '';
  const oppTxt = S.oppRimFit?.sum ? ` · tegenkaak op de tegenwal (front gemiddeld ${fmt(S.oppRimFit.sum.front ?? 0, 2)} mm van de labiale walrand)` : ''; // v83
  $('teethInfo').textContent = `${placed.length} elementen opgesteld${sizeTxt}${dropped.length ? ` (${dropped.sort((a, b) => a - b).join(', ')} weggelaten: geen ruimte op de kam, kantelgevaar)` : ''} · ${$('concept').selectedOptions[0].text} · ${rs?.rim ? 'opgesteld op de beetwal' : rs?.old ? 'boog van de oude prothese' : rs ? 'boog op de gemeten kamlijn' : `boog ${fmt(frame.width)} × ${fmt(frame.depth)} mm`} · ${planeTxt}${roomTxt ? ' · ' + roomTxt : ''}${bite ? ` · beethoogte ${fmt(Math.abs(bite))} mm ${bite > 0 ? 'hoger' : 'lager'} gezet` : ''}${lengthText()}${oppTxt}.`;
  S.teethPlan = { ...S.teethPlan, rule: useRule ? rs.rule : null, crest: rs?.arch?.crest ?? null };
  if (mode === 'manual') { $('teethInfo').textContent = 'Handmatig opstellen: kies hieronder een element en tik op de kam waar het moet staan. Het volgende element wordt automatisch voorgesteld.'; tools.renderLists(); }
  if (S.liveContacts) tools.refreshContacts();
  status(mode === 'manual' ? 'Handmatig: kies een element en tik op de kam.' : `Tanden opgesteld${lib.librarySet ? ' met ' + lib.librarySet.name + (ideal ? ' (ideale standen uit de bibliotheek)' : '') : ''}${S.opp.length ? ', tegenkaak ook' : ''}. Tik een element om te selecteren, houd vast en sleep om te verplaatsen.`); updateDone();
}
$('teethBuild').onclick = () => busy('Tanden opstellen…', async () => buildTeeth());
function renderToothList() {
  const host = $('toothList'); host.innerHTML = '';
  for (const t of [...S.teeth, ...(S.opp || [])].sort((a, b) => a.userData.fdi - b.userData.fdi)) {
    const b = document.createElement('button'); b.textContent = t.userData.fdi; b.classList.toggle('selected', S.sel ? S.sel.has(t) : S.selected === t);
    b.onclick = () => selectTooth(S.selected === t ? null : t); host.appendChild(b);
  }
  if (!S.teeth.length) host.innerHTML = '<span class="sub">Nog geen opstelling.</span>';
}
function selectTooth(obj) { if (tools) tools.select(obj ? tools.expand(obj) : []); else setPrimary(obj); }
function setPrimary(obj) {
  S.selected = obj;
  if (obj) { viewer.attachGizmo(S.gizmoMode ? obj : null, S.gizmoMode || 'translate'); status(`Element ${obj.userData.fdi} geselecteerd${S.sel?.size > 1 ? ` (+${S.sel.size - 1})` : ''} · kroon ${fmt(obj.userData.dims.md * obj.scale.x)} × ${fmt(obj.userData.dims.bl * obj.scale.z)} × ${fmt(obj.userData.dims.height * obj.scale.y)} mm.`); }
  else viewer.attachGizmo(null);
  renderToothList(); viewer.render();
}
function setGizmo(mode) {
  S.gizmoMode = S.gizmoMode === mode ? null : mode;
  $('gizmoMove').setAttribute('aria-pressed', String(S.gizmoMode === 'translate'));
  $('gizmoRotate').setAttribute('aria-pressed', String(S.gizmoMode === 'rotate'));
  if (S.selected) viewer.attachGizmo(S.gizmoMode ? S.selected : null, S.gizmoMode || 'translate');
  if (S.gizmoMode) viewer.gizmo.setSpace('local');
}
$('gizmoMove').onclick = () => setGizmo('translate');
$('gizmoRotate').onclick = () => setGizmo('rotate');
$('toothDeselect').onclick = () => selectTooth(null);
viewer.addEventListener('gizmo', e => { if (e.detail.dragging) pushTeethHistory(); else if (S.liveContacts && S.selected) tools.refreshContacts([S.selected]); });
for (const b of document.querySelectorAll('[data-nudge]')) b.onclick = () => {
  const list = S.sel?.size ? [...S.sel] : S.selected ? [S.selected] : []; if (!list.length) return status('Selecteer eerst een element.', true);
  pushTeethHistory();
  for (const t of list) {
    const N = new THREE.Vector3(...S.frame.N).multiplyScalar(t.userData.opp ? -1 : 1), d = { mesial: t.userData.mesial, distal: t.userData.mesial.clone().negate(), buccal: t.userData.buccal, lingual: t.userData.buccal.clone().negate(), up: N, down: N.clone().negate() }[b.dataset.nudge];
    t.position.addScaledVector(d, num('nudgeStep') || 0.25); t.updateMatrixWorld();
  }
  if (S.liveContacts) tools.refreshContacts(); viewer.render();
};
$('teethUndo').onclick = () => { const h = S.teethHistory.pop(); if (!h) return; S.teethFuture.push(teethSnapshot()); applyTeethSnapshot(h); };
$('teethRedo').onclick = () => { const h = S.teethFuture.pop(); if (!h) return; S.teethHistory.push(teethSnapshot()); applyTeethSnapshot(h); };
$('teethReset').onclick = () => { if (!S.teethInitial) return; pushTeethHistory(); applyTeethSnapshot(S.teethInitial); };
$('autoOcclude').onclick = () => autoOccludeClick();
const autoOccludeClick = () => busy('Occlusie zoeken…', async () => {
  if (!S.teeth.length) throw Error('Stel eerst de tanden op.');
  if (!viewer.antagonistMesh) throw Error('Laad eerst een antagonist (stap Scan & mesh).');
  const snap = teethSnapshot();
  const rep = autoOcclude(S.teeth, viewer.antagonistMesh, S.frame.N, num('occlClearance'));
  const moved = rep.filter(r => r.moved !== null), missed = rep.filter(r => r.moved === null).map(r => r.fdi);
  // v83: een tandeloze antagonist (het model van de tegenkaak) ligt ver van de opgestelde tanden: daarop sluiten zette de
  // tanden 10–20 mm verder, tegen de kam van de tegenkaak. Dan niets verschuiven en zeggen waarom.
  const dist = moved.map(r => Math.abs(r.moved)).sort((a, b) => a - b), med = dist.length ? dist[dist.length >> 1] : 0;
  if (med > 4) {
    applyTeethSnapshot(snap);
    $('occlInfo').textContent = `De antagonist ligt gemiddeld ${fmt(med, 1)} mm van de tanden: geen gebit om op te sluiten (een tandeloze kaak?). De tanden zijn niet verschoven.`;
    S.occlSkipped = med; viewer.render(); return;
  }
  S.occlSkipped = null;
  S.teethHistory.push(snap); if (S.teethHistory.length > 60) S.teethHistory.shift(); S.teethFuture = []; noteAction('teeth'); invalidateTeethDependents();
  const cm = contactMap(S.teeth, viewer.antagonistMesh, S.frame.N);
  $('occlInfo').textContent = `${moved.length} elementen in contact gebracht (gem. verplaatsing ${fmt(moved.reduce((s, r) => s + r.moved, 0) / Math.max(1, moved.length), 2)} mm).` + (missed.length ? `\nGeen antagonist boven: ${missed.join(', ')}.` : '') + '\n' + contactText(cm);
  viewer.render();
});
function contactText(cm) { return cm.sort((a, b) => a.fdi - b.fdi).map(c => `${c.fdi}: ${Number.isFinite(c.min) ? (c.min < 0 ? 'penetratie ' + fmt(-c.min, 2) : fmt(c.min, 2)) + ' mm' : 'geen antagonist binnen 3 mm'}`).join(' · ') + '\nKleur: rood = penetratie · oranje < 0,1 · geel < 0,3 · groen < 0,8 mm.'; }
$('contactMap').onclick = () => busy('Contactkaart berekenen…', async () => {
  if (!S.teeth.length || !viewer.antagonistMesh) throw Error('Nodig: opstelling en antagonist.');
  $('occlInfo').textContent = contactText(contactMap(S.teeth, viewer.antagonistMesh, S.frame.N)); viewer.render();
});
$('contactClear').onclick = () => { clearContactMap(S.teeth); viewer.render(); };
$('exportSetup').onclick = () => {
  if (!S.teeth.length) return status('Stel eerst de tanden op.', true);
  download(JSON.stringify({ software: 'Digital Denture CAD ' + VERSION, type: '3D_SETUP', concept: $('concept').value, archForm: $('archForm').value, jaw: jaw(), frame: S.frame, teeth: S.teeth.map(t => ({ fdi: t.userData.fdi, matrix: t.matrixWorld.toArray(), dims: t.userData.dims })) }, null, 2), `opstelling_${safe($('caseName').value)}.json`, 'application/json');
};
function freshSoup(t) { if (t.userData.soupDirty || !t.userData.soup) { t.userData.soup = geometrySoup(t.geometry); t.userData.soupDirty = false; } return t.userData.soup; }
// v85: halsmidden en lange as per element (wereld), voor het inkorten en de ruimte boven de kam
// v88: kronen boven het kanaal voor een steg apart houden (crownClear.bar): daar komt de basis om de steg tegen de kroon,
// zoals bij een steg als onderdeel (die telde nooit mee); de rest blijft 'kroon in het slijmvlies'.
function splitOverBar(C) {
  const ch = analysisChannel(); C.bar = [];
  if (!ch?.area) return C;
  const near = c => { const t = S.teeth.find(x => x.userData.fdi === c.fdi); return !!t && ch.near(t.getWorldPosition(new THREE.Vector3()).toArray()); };
  C.bar = C.crown.filter(near); C.crown = C.crown.filter(c => !near(c));
  return C;
}
function withCervix(teeth) { return teeth.map((t, i) => { const e = S.teeth[i].matrixWorld.elements, l = Math.hypot(e[4], e[5], e[6]) || 1; return { ...t, cervix: { c: [e[12], e[13], e[14]], a: [e[4] / l, e[5] / l, e[6] / l] } }; }); }
function teethWorldSoups(list = S.teeth) { tools?.centric(); return list.map(t => { freshSoup(t); t.updateMatrixWorld(); return { fdi: t.userData.fdi, soup: applyMatrixToSoup(t.userData.soup, t.matrixWorld.elements) }; }); }

// ---------- prothesebasis ----------
// v74: anatomisch tandvlees voor de prothese (gingiva.js). base = de basisplaat (voor de rand), surface = het
// plaatoppervlak (de afstand daartoe bepaalt de buitenkant van de basis), teeth = elementen in wereldcoördinaten.
// getekende afstand tot het plaatoppervlak, positief aan de kant waar de plaat (of basis) ligt. v76: in stappen, met
// lucht voor de browser ertussen (op een telefoon duurde dit aan één stuk seconden: de app leek te bevriezen).
async function plateSideDistance(surface, plate, reverse, label) {
  const m = weld(surface, 1e-5); await tick(label);
  let o = orient(m).mesh; if (reverse) o = flipAll(o); await tick(label);
  const normals = vertexNormals(o); await tick(label);
  const bvh = new TriBVH(surface); await tick(label);
  const raw = signedDistanceToSheet(surface, null, { indices: m.indices, normals, bvh });
  let pos = 0, neg = 0; for (let i = 0; i < plate.length; i += 9 * 61) { const v = raw(plate[i], plate[i + 1], plate[i + 2], 10); if (v > 0.2) pos++; else if (v < -0.2) neg++; }
  return neg > pos ? (x, y, z, b) => -raw(x, y, z, b) : raw;
}
// stapsgewijze generator uitvoeren: hij geeft zelf aan wanneer de browser even lucht moet krijgen (elke ± 40 ms)
async function runSteps(make, label) {
  let last = performance.now();
  const due = () => { const t = performance.now(); if (t - last < 40) return false; last = t; return true; };
  const g = make(due); let r = g.next();
  while (!r.done) { await tick(label); last = performance.now(); r = g.next(); }
  return r.value;
}
// v75: gladde, afgeronde kap over de steg (capsmooth.js). Lukt dat niet: de prismakap van v73 (null).
async function smoothCap(pb, plate, surface, gap, wall, reverse) {
  if (!pb?.grid || !plate?.length) return null;
  try {
    const L = 'Kap over de steg modelleren…'; await tick(L);
    const scanSd = await plateSideDistance(surface, plate, reverse, L), rep = {};
    const res = await runSteps(due => smoothCapSteps({ relief: pb.relief, grid: pb.grid, plate, scanSd, gap, wall }, rep, { due }), L);
    const P = res.positions, I = res.indices; if (I.length < 300) return null;
    const soup = new Float32Array(I.length * 3);
    for (let i = 0; i < I.length; i++) { const v = I[i] * 3; soup[i * 3] = P[v]; soup[i * 3 + 1] = P[v + 1]; soup[i * 3 + 2] = P[v + 2]; }
    return soup;
  } catch (e) { console.warn('gladde kap', e); return null; }
}
async function anatomicGingiva(base, surface, gap, wall, reverse, teeth) {
  const L = 'Tandvlees modelleren…'; await tick(L);
  const level = gap + wall;
  const baseSd = await plateSideDistance(surface, base, reverse, L);
  const footprint = footprintFields(base, S.frame); await tick(L);
  const T = S.teeth.map((t, i) => { t.updateMatrixWorld(); const e = t.matrixWorld.elements; return { fdi: t.userData.fdi, soup: teeth[i].soup, o: [e[12], e[13], e[14]], ax: [e[4], e[5], e[6]], bu: [e[8], e[9], e[10]] }; });
  const rep = {}, res = await runSteps(due => gingivaSteps({ frame: S.frame, teeth: T, baseSd, level, footprint, opts: { over: num('gingivaOver'), juga: num('gingivaJuga') / 100, papilla: num('gingivaPapilla') / 100, due } }, rep), L);
  const P = res.positions, I = res.indices, soup = new Float32Array(I.length * 3);
  for (let i = 0; i < I.length; i++) { const v = I[i] * 3; soup[i * 3] = P[v]; soup[i * 3 + 1] = P[v + 1]; soup[i * 3 + 2] = P[v + 2]; }
  return { soup, over: teethOverEdge(rep.teeth, S.anatomy?.an), report: rep };
}
// v97: elementen buiten de basisrand, met het advies dat bij de oorzaak hoort
function overEdgeText({ band, edge }) {
  const list = a => `<span translate="no">${a.map(t => t.fdi).join(' + ')}</span>`, most = a => fmt(Math.max(...a.map(t => t.over)), 1);
  return (band.length ? ` · elementen boven een lip- of wangbandje: ${list(band)} (tot ${most(band)} mm buiten de basisrand). De rand is daar met opzet uitgespaard: teken hem niet ruimer, anders drukt de prothese op het bandje` : '')
    + (edge.length ? ` · <span class="warn">elementen buiten de basisrand: ${list(edge)} (tot ${most(edge)} mm). De flens loopt daar terug naar de rand; zet de elementen meer naar de kam of teken de omtrek ruimer</span>` : '');
}
// wortelstompen inkorten tot 'keep' mm onder het halsvlak (alleen voor het samenvoegen met het anatomische tandvlees)
async function trimRoots(teeth, keep) {
  const { toManifold, fromManifold } = await import('./csg.js');
  const out = [];
  for (let i = 0; i < teeth.length; i++) {
    const t = S.teeth[i]; t.updateMatrixWorld(); const e = t.matrixWorld.elements, l = Math.hypot(e[4], e[5], e[6]) || 1, ax = [e[4] / l, e[5] / l, e[6] / l];
    try { const m = await toManifold(teeth[i].soup), c = m.trimByPlane(ax, ax[0] * e[12] + ax[1] * e[13] + ax[2] * e[14] - keep); out.push({ ...teeth[i], soup: fromManifold(c) }); m.delete(); c.delete(); }
    catch { out.push(teeth[i]); }
    if (i % 3 === 2) await tick();
  }
  return out;
}
// v87: projectcode in de polijstzijde graveren (label.js): bovenkaak in het verhemelte, onderkaak linguaal (bij de
// molaren). Alleen waar de plaat dik en gelijkmatig genoeg is; lukt het niet, dan blijft het werkstuk zoals het was.
// Geeft null (uit, of geen projectcode) of { soup, stamp, info }; info hoort bij de plaat (S.plates[k].label).
const LABEL_DEPTH = 0.35;
async function engraveCode(soup, teeth = null) {
  if (!$('labelOn')?.checked || !S.frame || !soup?.length) return null;
  const text = labelFor($('caseName').value); if (!text) return null;
  await tick('Projectcode graveren…');
  const fail = reason => ({ soup: null, stamp: null, info: { ok: false, text, reason } });
  const site = await findLabelSite(soup, { frame: S.frame, text, depth: LABEL_DEPTH, pause: () => tick(),
    teeth: teeth?.length ? S.teeth.map(t => ({ fdi: t.userData.fdi, p: t.getWorldPosition(new THREE.Vector3()).toArray() })) : [], teethSoup: teeth?.length ? concatSoups(teeth.map(t => t.soup)) : null });
  if (!site.ok) return fail(site.reason);
  const stamp = labelStamp(site, { depth: LABEL_DEPTH }); if (!stamp) return fail('geen gesloten vlak (rand van de basis)');
  const r = {}; let out = null;
  try { out = await unionSubtract([soup], [stamp], r); } catch (e) { console.warn('gravure', e); }
  const q0 = quality(weld(soup, 1e-6)), q1 = out && !r.loose && !r.skipped ? quality(weld(out, 1e-6)) : null;
  if (!q1 || q1.open || q1.nonManifold > q0.nonManifold || q1.components !== q0.components) return fail('de plaat bleef na het graveren niet gesloten');
  const place = site.fdi ? `bij ${site.fdi}` : site.side > 0 ? 'links' : 'rechts';
  return { soup: out, stamp, info: { ok: true, text, lines: site.lines, h: site.h, depth: LABEL_DEPTH, fdi: site.fdi, at: site.C, normal: site.W, up: site.V, where: S.frame.jaw === 'upper' ? `in het verhemelte ${place}` : `linguaal ${place}` } };
}
const labelNote = L => !L ? '' : L.ok ? ` · projectcode «${L.lines.join(' ')}» gegraveerd (${fmt(L.h, 1)} mm hoog, ${fmt(L.depth, 2)} mm diep), ${L.where}` : ` · <span class="warn">projectcode «${L.text}» niet gegraveerd: ${L.reason}</span>`;
async function buildBasis() {
  ensureWorkableScan();
  const surface = surfaceFor('basis'), gap = num('basisGap'), wall = num('basisWall'), reverse = $('basisReverse').checked, rep = {};
  await tick('Basis opbouwen…');
  if (window.__keepParts) window.__basisIn = { surface, gap, wall, reverse }; // tests: invoer van de basisschil
  const base = await shellAsync(surface, { gap, wall, reverse, checkThin: true }, rep, () => tick());
  await loadManifold();
  const parts = [base], notes = [];
  const pb = await partBlocks('basis', surface, gap, wall); // v72: over de steg (overkappingsprothese)
  // v77: ook in de prothese de gladde kap (v75); de prisma-kap gaf linguaal achter het front een verticale wand met streepjes
  if (pb) parts.push((await smoothCap(pb, base, surface, gap, wall, reverse)) ?? pb.cap);
  const cut = pb ? [pb.relief] : [];
  let gingivaFallback = null, gingivaAnat = null;
  // v78: losse tanden in sockets mogen elkaar niet raken (0,02 mm speling); is de opstelling voor een monoblock
  // aangesloten (0,05 mm in elkaar), dan hier even opnieuw aansluiten (verschuiving ± 0,07 mm). Over een steg worden
  // de elementen ingekort waar de steg zit (soms tot halverwege de kroon): het contact dan op wat overblijft.
  let exclude = null;
  if (pb && S.teeth.length > 1) { tools.centric(); await tick('Contactpunten aansluiten…'); const g = S.teeth[0].parent; g?.updateWorldMatrix(true, false); exclude = { sd: signedDistanceTo(pb.relief), world: g?.matrixWorld ?? null }; }
  if (window.__keepParts) window.__basisExclude = exclude; // tests: uitsparing over de steg
  if (S.teeth.length > 1 && ($('coupling').value === 'socket' || exclude)) window.__contacts = await tools.contactMain($('coupling').value === 'socket' ? -0.02 : 0.05, S.anatomy?.an ? crestArch(S.anatomy.an)?.points ?? null : null, exclude);
  const teeth = teethWorldSoups();
  const reach = overReach(); // v100
  if ($('gingivaOn').checked && teeth.length && S.frame) {
    const N = S.frame.N, O = S.frame.O;
    const cervical = S.teeth.map(t => vec.dot(vec.sub(t.localToWorld(new THREE.Vector3(0, 0, 0)).toArray(), O), N));
    const top = cervical.reduce((s, v) => s + v, 0) / cervical.length + num('gingivaOver');
    // Festoenen: de gingivarand volgt per element de halslijn en loopt tussen de elementen op tot een papil.
    const gArch = $('archForm').value === 'crest' ? ruleSetup({ extend: 0 })?.arch ?? null : null;
    const archFn = gArch ?? formArch({ width: S.frame.width, depth: S.frame.depth, form: $('archForm').value === 'crest' ? 'oval' : $('archForm').value });
    const T2 = S.teeth.map((t, i) => { const d = vec.sub(t.position.toArray(), O); return { x: vec.dot(d, S.frame.X), y: vec.dot(d, S.frame.Y), c: cervical[i], r: t.userData.dims.md / 2 }; });
    const over = num('gingivaOver');
    const topAt = t => { const [x, y] = archFn(t); let best = Infinity; for (const q of T2) { const d = Math.hypot(x - q.x, y - q.y); best = Math.min(best, q.c + over + 1.8 * (1 - Math.exp(-((d / (q.r * 1.05)) ** 2)))); } return Number.isFinite(best) ? best : top; };
    // wortelreliëf (juga): hoektand het sterkst, dan snijtanden en premolaren; molaren nauwelijks
    const JUGA = { 1: 0.7, 2: 0.55, 3: 1.1, 4: 0.5, 5: 0.45, 6: 0.25, 7: 0.15 }, jf = num('gingivaJuga') / 100;
    const T3 = T2.map((q, i) => ({ ...q, a: (JUGA[S.teeth[i].userData.fdi % 10] ?? 0) * jf }));
    const bulge = jf > 0 ? (t => { const [x, y] = archFn(t); let b = 0; for (const q of T3) { const d = Math.hypot(x - q.x, y - q.y); b = Math.max(b, q.a * Math.exp(-((d / (q.r * 0.62)) ** 2))); } return b; }) : null;
    // booglengte-positie van de distale rand van het laatste element per kant (daarachter loopt de gingiva uit)
    const NS = 400, AP = Array.from({ length: NS + 1 }, (_, i) => archFn(-1 + 2 * i / NS)); let AL = 0; for (let i = 1; i <= NS; i++) AL += Math.hypot(AP[i][0] - AP[i - 1][0], AP[i][1] - AP[i - 1][1]);
    const fadeFrom = [0, 0];
    for (const q of T2) { let bi = 0, bd = Infinity; AP.forEach((p, i) => { const d = Math.hypot(p[0] - q.x, p[1] - q.y); if (d < bd) { bd = d; bi = i; } }); const t = -1 + 2 * bi / NS, dt = 2 * q.r / AL; if (t < 0) fadeFrom[0] = Math.max(fadeFrom[0], -t + dt); else fadeFrom[1] = Math.max(fadeFrom[1], t + dt); }
    const band = opts => gingivaBand(S.frame, { fadeFrom, width: num('gingivaWidth'), top: topAt, form: $('archForm').value === 'crest' ? 'oval' : $('archForm').value, arch: gArch, conform: conformTo(gap + wall * 0.5), samples: 320, ...opts });
    // v74: anatomisch tandvlees (iso-oppervlak van een veld, zie gingiva.js); lukt dat niet, dan de band van v70
    let anat = null;
    if ($('gingivaStyle').value === 'anatomic') {
      try { anat = await anatomicGingiva(base, surface, gap, wall, reverse, teeth); }
      catch (e) { console.warn('tandvlees', e); }
    }
    if (anat) {
      parts.push(anat.soup); gingivaAnat = anat;
      gingivaFallback = { index: parts.length - 1, steps: [() => band({ embed: 9, flare: 3.5, bulge }), () => band({ embed: 3, simple: true })] };
      notes.push((jf > 0 ? `anatomisch tandvlees: festoenen, papillen, wortelreliëf en een vloeiende flens (rand ${fmt(over)} mm boven de halslijn)` : `anatomisch tandvlees: festoenen, papillen en een vloeiende flens (rand ${fmt(over)} mm boven de halslijn)`)
        + overEdgeText(anat.over));
    } else {
      parts.push(band({ embed: 9, flare: 3.5, bulge }));
      // terugval als de anatomische vorm bij een grillige opstelling niet sluit: eenvoudiger profiel, altijd gesloten
      gingivaFallback = { index: parts.length - 1, steps: [() => band({ embed: 3, simple: true })] };
      notes.push(`gingiva met festoenen, papillen${jf > 0 ? ' en wortelreliëf' : ''} (rand ${fmt(over)} mm boven de halslijn)`);
    }
  } else if (!teeth.length) notes.push('zonder tanden (alleen basis)');
  let teethTrimmed = teeth, archSoup = null;
  if ($('coupling').value === 'monoblock' || !teeth.length) {
    // Samenvoegen en controleren; sluit het resultaat niet (delen raken elkaar), dan stapsgewijs een eenvoudiger
    // gingivaprofiel (minder flens, zonder wortelreliëf) tot het wel sluit.
    // v70: ook losse delen tellen als 'niet goed' (eerst alleen niet-manifold randen). De gingivaband steekt hier nog diep
    // onder de scan (embed); daarom bij de prothese het diepe weefselblok van v69.
    const makers = tissueMakers('basis', reverse, surface, { deep: true, reach }), spacer = spacerMaker('basis', reverse, gap); // v73: één Manifold-sessie (zie unionSubtractClip)
    // v74: het anatomische tandvlees en de ingekorte wortelstompen steken niet diep in het weefsel: dan het dunne
    // weefselblok (iso-oppervlak). Het diepe blok (normaal-offset) snijdt zichzelf op een echte scan duizenden keren.
    const makersThin = gingivaAnat ? tissueMakers('basis', reverse, surface, { reach }) : makers;
    const teethIn = gingivaAnat ? await trimRoots(teeth, 2.5) : teeth;
    await tick('Basis, tandvlees en elementen samenvoegen…');
    const build = async () => {
      const anatNow = gingivaAnat && parts[gingivaFallback.index] === gingivaAnat.soup, r = {};
      // v74: een paar niet-manifold randen (samenvallende punten na het samenvoegen) worden plaatselijk hersteld;
      // v76: samenvoegen, meten en herstellen in de worker (csg.healedResult)
      if (window.__keepParts) (window.__builds ??= []).push({ parts: [...parts], teeth: (anatNow ? teethIn : teeth).map(t => t.soup), cut, makers: anatNow ? makersThin : makers }); // tests: invoer van elke poging
      let m = await unionSubtractClipHealed([...parts, ...(anatNow ? teethIn : teeth).map(t => t.soup)], cut, anatNow ? makersThin : makers, r, { healMax: 60, spacer }); if (makers.length && r.clip < 0) console.warn('weefselblok', r.clipError);
      // v80: losse stukjes die helemaal aan de weefselkant van de scan liggen (een wortelstompje dat dieper dan het
      // weefselblok in de kaak stak) horen er niet bij: weg. Een los element boven de basis blijft een fout.
      if (r.quality.components > 1) { const d = dropTissueIslands(m, signedDistanceTo(surface), reverse ? -1 : 1); if (d.dropped) { m = d.soup; r.quality = { ...r.quality, components: r.quality.components - d.dropped }; r.islands = d; } }
      const q = r.quality;
      const clipped = r.clip >= 0 || !makers.length;
      console.info('prothese', JSON.stringify({ anat: !!anatNow, nm: q.nonManifold, comp: q.components, loose: r.loose, clipped }));
      return { m, ok: !r.loose && q.nonManifold === 0 && q.components === 1 && clipped, clipped, loose: !!r.loose, score: (r.loose ? 1e6 : 0) + (q.components - 1) * 1e5 + q.nonManifold + (clipped ? 0 : 5e4), step: simpler };
    };
    let simpler = 0, res = await build(), best = res;
    if (window.__forceFallback) res.ok = false, res.score = 1e9, res.forced = true; // tests: terugvalpad nalopen
    // terugval: band, dan eenvoudig profiel; het beste resultaat telt (niet per se het laatste)
    // het anatomische tandvlees met hooguit een paar losse randjes is beter dan elke terugval: dan houden
    const goodEnough = r => r.ok || (gingivaAnat && r.step === 0 && r.score <= 5);
    const cands = [res];
    while (!goodEnough(res) && gingivaFallback && simpler < gingivaFallback.steps.length) { parts[gingivaFallback.index] = gingivaFallback.steps[simpler++](); res = await build(); cands.push(res); if (res.score < best.score) best = res; }
    // v86: in de terugval telt het resultaat ná het herstel van snijdende driehoeken: het eenvoudige profiel had 0 losse
    // randen maar 229 snijdende paren die niet te herstellen waren, de band 7 randen die het herstel wel wegwerkte
    if (cands.length > 1) {
      for (const c of cands) {
        if (c.forced) continue;
        c.fin = await cleanIntersections(c.m);
        const q = quality(weld(c.fin.soup, 1e-6)), si = PLATE_SI.get(c.fin.soup)?.pairs ?? 0;
        c.final = (c.loose ? 1e6 : 0) + (q.components - 1) * 1e5 + 50 * q.nonManifold + si + (c.clipped ? 0 : 5e4);
      }
      const pick = cands.filter(c => c.final != null).sort((a, b) => a.final - b.final || a.step - b.step)[0];
      if (pick) best = pick;
    }
    if (best !== res) { res = best; simpler = best.step; parts[gingivaFallback.index] = simpler === 0 && gingivaAnat ? gingivaAnat.soup : gingivaFallback.steps[simpler - 1](); }
    if (simpler) { const gi = notes.findIndex(n => n.startsWith('gingiva') || n.startsWith('anatomisch tandvlees')); if (gi >= 0) notes[gi] = gingivaAnat && simpler === 1 ? `gingiva met festoenen, papillen en wortelreliëf (band: het anatomische tandvlees sloot niet bij deze opstelling)` : `gingiva met festoenen en papillen (eenvoudig profiel: de anatomische vorm sloot niet bij deze opstelling)`; if (res.final != null ? res.final > 0 : !res.ok) notes.push('let op: delen raken elkaar; controleer in de slicer'); }
    if (!res.clipped) clipWarn();
    const siFix = res.fin ?? await cleanIntersections(res.m); let mono = siFix.soup;
    const lab = await engraveCode(mono, teeth); if (lab?.soup) mono = lab.soup; // v87
    S.plates.monoblock = { soup: mono, name: 'Monoblock prothese', file: `MONOBLOCK_${safe($('caseName').value)}${partSuffix()}.stl`, label: lab?.info ?? null };
    delete S.plates.basis; S.socketFloor = null;
    // v85: steekt een kroon boven de tandvleesrand in het slijmvlies, dan snijdt het weefselblok hem daar af: de kroon
    // wordt zichtbaar korter (bv. een 7 op het tuber). Daaronder (onder de rand van het tandvlees) is dat gewoon basaal
    // aanpassen, zoals in het lab.
    const over = num('gingivaOver') || 0;
    if (teeth.length && S.frame) await tick('Ruimte boven de kam meten…');
    S.crownClear = teeth.length && S.frame ? { over, mono: true, crown: (await crownClearance(withCervix(teeth), surface, S.frame, { gap, floor: 0, pause: () => tick() })).filter(c => c.d > over + 0.05) } : null;
    // v88: boven het kanaal voor een steg (weefselzijde van een product) is het de basis om de steg, niet het slijmvlies
    if (S.crownClear) splitOverBar(S.crownClear);
    if (S.crownClear?.crown.length) notes.push(`<span class="warn">kroon in het slijmvlies bij ${S.crownClear.crown.map(c => `${c.fdi} (${fmt(c.d, 1)} mm)`).join(', ')}: tot zo ver boven de hals (tandvleesrand ${fmt(over, 1)} mm) wordt de kroon afgesneden; zet het occlusievlak daar hoger of kies een kleiner element</span>`);
    if (S.crownClear?.bar.length) notes.push(`boven het kanaal voor de steg: de basis om de steg komt tot ${fmt(Math.max(...S.crownClear.bar.map(c => c.d)), 1)} mm boven de hals bij ${S.crownClear.bar.map(c => c.fdi).join(', ')} (één geheel met de kroon)`);
    // Weergave: basis in gingivakleur, tanden in tandkleur (export blijft één monoblock).
    // weergave: basis (zonder tanden) in gingivakleur, tanden apart in tandkleur — geen samenvallende vlakken
    await tick('Weergave voorbereiden…');
    let display = mono; if (teeth.length) try { display = await unionSubtractClip(parts, cut, gingivaAnat && simpler === 0 ? makersThin : makers, {}, { spacer }); if (lab?.stamp) display = await unionSubtract([display], [lab.stamp]); } catch { /* alleen weergave */ }
    showPlate('basis', display, COLORS.plate.basis);
    showPlate('basisTeeth', teeth.length ? concatSoups(teeth.map(t => t.soup)) : null, COLORS.tooth);
    const { text } = plateSummary(mono), fitTxt = fitCheck('basis', surface, mono, gap, 0, rimBandOf(rep)) + partNote(pb ? wall : null) + (pb && teeth.length ? wallNote(mono, pb.relief, surface) : '') + siFix.note;
    if (pb && teeth.length) { const tc = await teethClearOfParts(teeth, pb.relief); if (tc.cut) teethTrimmed = tc.teeth; } // losse export 'Elementen' past dan ook over de steg
    // v78: in de monoblock overlappen buren 0,05 mm (contactvlakjes). 'Elementen.stl' wordt dan één gesloten tandboog,
    // precies het tanddeel van de monoblock, in plaats van twaalf elkaar snijdende schillen; per FDI blijven ze los.
    // (eerst samenvoegen, dan één keer de steg eruit: geen samenvallende snijvlakken van twee buren op de uitsparing)
    if (teeth.length > 1) try { await tick('Tandboog samenvoegen…'); archSoup = await unionSubtract(teeth.map(t => t.soup), pb ? [pb.relief] : []); archSoup = (await cleanIntersections(archSoup)).soup; } catch (e) { console.warn('tandboog', e); } // v86: ook de tandboog herstellen (één snijdend paar in een contact)
    result('basisResult', `Monoblock klaar: ${text}${fitTxt}${thinNote(rep)}${reducedNote(rep)}${notes.length ? ' · ' + notes.join(', ') : ''}${labelNote(lab?.info)}.<br>${plateLink('monoblock', 'Monoblock-STL')}`);
  } else {
    const g = num('socketGap'), floor = Math.max(0.3, num('socketFloor') || 1);
    // v85: de elementen basaal aanpassen aan de kam: wat dichter dan (ruimte + bodem) bij de scan komt, gaat eraf. Met de
    // hele wortelstift ging elke socket dwars door de basis (onder elk element een gat in het pasvlak) en staken de losse
    // elementen door het pasvlak heen.
    await tick('Elementen basaal aanpassen aan de kam…');
    // (de socket is rondom tot de socketspeling groter, ook onder het element: daarom bodem + speling). Alleen tegen het
    // pasvlak: buiten de omtrek staan in de scan ook lip en wang, en die kwamen bij de hoektand tot 2 mm boven de kam.
    const fl = await trimToFloor(withCervix(teeth), overSurface(surface, reach), S.frame, { gap, floor: floor + g, pause: () => tick() });
    const teethIn = fl.teeth; teethTrimmed = teethIn;
    // socket = het ingekorte element, om zijn eigen as iets groter (socketspeling)
    const expanded = S.teeth.map((t, i) => {
      const d = t.userData.dims, s = 1 + 2 * g / Math.min(d.md, d.bl);
      const M = t.matrixWorld, K = M.clone().multiply(new THREE.Matrix4().makeScale(s, 1 + g / d.height, s)).multiply(M.clone().invert());
      return applyMatrixToSoup(teethIn[i].soup, K.elements);
    });
    const rs = {}, makers = tissueMakers('basis', reverse, surface, { deep: true, reach });
    // v81: met kwaliteitsmeting in de worker (zoals de monoblock); alleen bij meer delen de eilandjes zoeken (weld in de pagina)
    let basis = await unionSubtractClipHealed(parts, pb ? [...expanded, pb.relief] : expanded, makers, rs, { healMax: 60, spacer: spacerMaker('basis', reverse, gap) });
    if (rs.quality?.components > 1) { const d = dropTissueIslands(basis, signedDistanceTo(surface), reverse ? -1 : 1); if (d.dropped) basis = d.soup; } // v80: losse stukjes in het weefsel weg
    if (makers.length && rs.clip < 0) { console.warn('weefselblok', rs.clipError); clipWarn(); }
    const siFix = await cleanIntersections(basis); basis = siFix.soup;
    const lab = await engraveCode(basis, teeth); if (lab?.soup) basis = lab.soup; // v87
    S.plates.basis = { soup: basis, name: 'Prothesebasis met sockets', file: `BASIS_${safe($('caseName').value)}${partSuffix()}.stl`, label: lab?.info ?? null };
    delete S.plates.monoblock;
    showPlate('basis', basis, COLORS.plate.basis);
    showPlate('basisTeeth', concatSoups(teethIn.map(t => t.soup)), COLORS.tooth);
    const { text } = plateSummary(basis), fitTxt = fitCheck('basis', surface, basis, gap, 0, rimBandOf(rep)) + partNote(pb ? wall : null) + siFix.note;
    const bottom = fl.thinnest ? Math.max(0, fl.thinnest.d - g) : floor;
    S.socketFloor = fl.cut ? { floor, bottom, fdi: fl.thinnest?.fdi ?? null, deepest: fl.deepest, cut: fl.cut } : null;
    // een kroon die tot boven de tandvleesrand korter wordt, is zichtbaar korter: melden; daaronder is basaal inkorten gewoon
    const over = num('gingivaOver') || 0, vis = fl.crown.filter(c => c.d > over + 0.05);
    S.crownClear = splitOverBar({ over, floor, crown: vis }); // v88: boven het kanaal voor een steg apart
    const cv = S.crownClear.crown, cb = S.crownClear.bar;
    const crownTxt = (cv.length ? ` · <span class="warn">te weinig ruimte boven de kam: kroon zichtbaar korter bij ${cv.map(c => `${c.fdi} (tot ${fmt(c.d, 1)} mm boven de hals)`).join(', ')}; zet het occlusievlak daar hoger of kies een kleiner element</span>` : '')
      + (cb.length ? ` · <span class="warn">boven het kanaal voor de steg kroon korter bij ${cb.map(c => `${c.fdi} (tot ${fmt(c.d, 1)} mm boven de hals)`).join(', ')}: de sockets moeten over de steg</span>` : '');
    const floorTxt = fl.cut ? ` · ${fl.cut === 1 ? '1 element' : `${fl.cut} elementen`} basaal aangepast aan de kam (tot ${fmt(fl.deepest, 1)} mm ingekort), bodem onder de sockets minstens ${fmt(bottom, 2)} mm${crownTxt}` : '';
    // sockets: de basis is boven de steg open (de elementen vullen dat); de losse elementen worden ingekort en per
    // element wordt de dunste plek boven of naast de steg gemeten
    let cutTxt = '';
    if (pb) {
      const tc = await teethClearOfParts(teethIn, pb.relief, { measure: true });
      if (tc.cut) {
        teethTrimmed = tc.teeth; const th = tc.thin && Number.isFinite(tc.thin.d) ? tc.thin : null;
        cutTxt = ` · ${tc.cut === 1 ? '1 element' : `${tc.cut} elementen`} ingekort waar ${partDe(S.parts[0])} zit${th ? (th.d < 1 ? ` · <span class="warn">dunste plek ${fmt(th.d, 1)} mm (element ${th.fdi}): te dun, zet het occlusievlak hoger of kies ${S.parts[0].kind === 'steg' ? 'een lagere steg' : 'een lager onderdeel'}</span>` : ` · dunste plek ${fmt(th.d, 1)} mm (element ${th.fdi})`) : ''}`;
      }
    }
    // v93: ook de losse tanden nalopen: na het uitsnijden voor een steg kan er een enkel snijdend driehoekpaar overblijven
    { const out = []; for (const t of teethTrimmed) out.push({ ...t, soup: (await cleanIntersections(t.soup)).soup }); teethTrimmed = out; }
    result('basisResult', `Basis met ${teeth.length} sockets klaar: ${text}${fitTxt}${thinNote(rep)}${reducedNote(rep)} · socketspeling ${fmt(g, 2)} mm${floorTxt}${cutTxt}${notes.length ? ' · ' + notes.join(', ') : ''}${labelNote(lab?.info)}.<br>${plateLink('basis', 'Basis-STL')}`);
  }
  if (teethTrimmed.length) S.plates.elementen = { soup: archSoup ?? concatSoups(teethTrimmed.map(t => t.soup)), arch: !!archSoup, name: archSoup ? 'Elementen (tandboog)' : 'Elementen', file: `ELEMENTEN_${safe($('caseName').value)}.stl`, parts: teethTrimmed };
  viewer.groups.teeth.visible = false;
  status('Prothese gegenereerd.'); updateDone();
}
$('basisBuild').onclick = () => busy('Prothese berekenen (booleaanse bewerkingen)…', buildBasis);

// ---------- controle ----------
// v92: hoeveel mm loopt het werkstuk achter rechts minder ver door dan links (negatief: andersom)? Een stuk kaak dat op de scan
// ontbreekt geeft anders stilletjes een te korte lepel.
function rearReach(soup) {
  const { O, X, Y } = S.frame; let r = Infinity, l = Infinity; for (let i = 0; i < soup.length; i += 3) { const a = soup[i] - O[0], b = soup[i + 1] - O[1], c = soup[i + 2] - O[2], x = a * X[0] + b * X[1] + c * X[2]; if (Math.abs(x) < 8) continue; const y = a * Y[0] + b * Y[1] + c * Y[2]; if (x < 0) r = Math.min(r, y); else l = Math.min(l, y); }
  return Number.isFinite(r) && Number.isFinite(l) ? r - l : null;
}
function runChecks() {
  const items = []; let pending = false;
  const add = (cls, text, kind = 'meting') => items.push([cls, text, kind]); // v92: kind 'bevestig' = door de technicus af te vinken
  add(S.scan ? 'ok' : 'warn', S.scan ? `Scan geladen (${int(S.scan.length / 9)} driehoeken)` : 'Geen scan geladen');
  add($('caseName').value ? 'ok' : 'warn', $('caseName').value ? 'Projectcode ingevuld' : 'Projectcode ontbreekt', 'bevestig');
  add(landmarksComplete() ? 'ok' : 'warn', landmarksComplete() ? 'Kamlijn-referentiepunten gezet' : 'Referentiepunten ontbreken');
  add($('landmarksReviewed').checked ? 'ok' : 'warn', $('landmarksReviewed').checked ? 'Anatomische referenties beoordeeld' : 'Anatomische beoordeling niet bevestigd', 'bevestig');
  add($('undercutsReviewed').checked ? 'ok' : 'warn', $('undercutsReviewed').checked ? 'Ondersnijdingen beoordeeld' : 'Ondersnijdingen niet beoordeeld', 'bevestig');
  const work = $('work').value;
  if (work === 'lepel') add(S.plates.lepel ? 'ok' : 'warn', S.plates.lepel ? 'Lepel gegenereerd' : 'Lepel nog niet gegenereerd');
  if (work === 'beetplaat') add(S.plates.beetplaat ? 'ok' : 'warn', S.plates.beetplaat ? 'Beetplaat gegenereerd' : 'Beetplaat nog niet gegenereerd');
  if (work === 'prothese' || work === 'partieel') {
    add(S.teeth.length ? 'ok' : 'warn', S.teeth.length ? `${S.teeth.length} elementen opgesteld` : 'Geen tandopstelling');
    if (S.copySource?.placed) add('info', placedText()); // v94
    // v94: een voorbeeld dat niet op deze kaak staat werd stil overgeslagen
    if (S.copySource?.kind === 'none') add('warn', 'Het voorbeeld is niet gebruikt: het past niet op deze kaak. Scan de binnenkant mee, of laad het in dezelfde stand als de kaak.');
    // v81: kopieprothese: hoe goed de nieuwe elementen op de oude kronen staan
    const rm = S.copySource?.kind === 'rim' ? rimMeasure() : null;
    // v83: onderkaak met beide wallen: de snijranden staan na de occlusie met de bovenkaak bewust boven de onderwal
    if (rm && S.rimOccluded) add((rm.front ?? 0) <= 0.5 && (rm.side ?? 0) <= 0.5 ? 'ok' : 'warn', `Opgesteld op de onderwal en in occlusie met de bovenkaak: front gemiddeld ${fmt(rm.front ?? 0, 2)} mm van de labiale walrand, zijdelings ${fmt(rm.side ?? 0, 2)} mm van het midden van de wal, snijranden ${fmt(rm.incisal ?? 0, 1)} mm boven de onderwal`);
    else if (rm) add(rm.front <= 0.5 && (rm.incisal ?? 0) <= 0.5 ? 'ok' : 'warn', `Opgesteld op de beetwal: front gemiddeld ${fmt(rm.front ?? 0, 2)} mm van de labiale walrand, snijranden ${fmt(rm.incisal ?? 0, 2)} mm van de bovenkant, zijdelings ${fmt(rm.side ?? 0, 2)} mm van het midden van de wal`);
    else if (S.copySource && S.copyReport) { const ok = S.copyReport.teeth.filter(r => r.ok), m = ok.reduce((a, r) => a + r.rms, 0) / Math.max(1, ok.length); add(m <= 0.5 ? 'ok' : 'warn', `Opstelling van de oude prothese overgenomen: gemiddeld ${fmt(m, 2)} mm van de oude kronen`); }
    else if (S.copySource?.kind === 'rim' && S.teeth.length) add('info', 'Beetwal aanwezig, maar de opstelling staat er niet op (opnieuw opstellen?)');
    // v83: elementen van de tegenkaak op de wal van de tegenkaak
    if (S.oppRimFit?.sum) { const q = S.oppRimFit.sum; add((q.front ?? 0) <= 0.5 && (q.side ?? 0) <= 0.5 ? 'ok' : 'warn', `Tegenkaak op de tegenwal: front gemiddeld ${fmt(q.front ?? 0, 2)} mm van de labiale walrand, zijdelings ${fmt(q.side ?? 0, 2)} mm van het midden van de wal`); }
    else if (S.copySource?.opp && S.copySource.opp.kind !== 'rim') add('info', `Tegenkaak in het voorbeeld, maar geen wal: ${S.copySource.opp.reason}`);
    if (S.occlSkipped) add('info', `Niet op de antagonist gesloten: die ligt ${fmt(S.occlSkipped, 1)} mm van de tanden (tandeloze kaak?)`);
    // v84: front zonder contact in centrische occlusie, met overbeet en overjet
    if (S.frontRel?.teeth?.length && S.opp.length) {
      const F = S.frontRel, inc = F.teeth.filter(t => t.fdi % 10 === 1), mean = k => inc.reduce((a, t) => a + t[k], 0) / Math.max(1, inc.length);
      const worst = F.teeth.reduce((a, t) => (t.clearance < a.clearance ? t : a)), cmin = worst.clearance, ok = !(cmin < F.clr - 0.05);
      const dist = Number.isFinite(cmin) ? `${fmt(cmin, 2)} mm` : 'meer dan 2,5 mm';
      add(ok ? 'ok' : 'warn', ok ? `Front zonder contact in centrische occlusie: overbeet ${fmt(mean('overlap'), 1)} mm, overjet ${fmt(mean('overjet'), 1)} mm, kleinste afstand ${dist}` : `Front raakt in centrische occlusie: kleinste afstand ${dist} bij ${worst.fdi} (overbeet ${fmt(mean('overlap'), 1)} mm, overjet ${fmt(mean('overjet'), 1)} mm)`);
      if (F.rim && mean('overjet') > 4) add('info', `De wallen geven een overjet van ${fmt(mean('overjet'), 1)} mm: klopt de labiale vorm van de onderwal?`);
    }
    else if (S.copySource && S.copySource.kind !== 'none' && S.teeth.length) add('info', 'Oude prothese aanwezig, opstelling niet overgenomen');
    add(S.plates.monoblock || S.plates.basis ? 'ok' : 'warn', S.plates.monoblock || S.plates.basis ? 'Prothesebasis gegenereerd' : 'Prothesebasis nog niet gegenereerd');
    if (S.teeth.length && S.scan && S.frame) {
      const a = S.anatomy?.soup === S.scan ? S.anatomy : null;
      const rep = a && staticsReport(S.teeth.map(t => { const d = vec.sub(t.position.toArray(), S.frame.O); return { fdi: t.userData.fdi, x: vec.dot(d, S.frame.X), y: vec.dot(d, S.frame.Y) }; }), a.an);
      if (!rep) add('info', 'Statiek niet gecontroleerd: analyseer eerst de kaak (Analyse → 🧭)');
      else {
        const bad = rep.filter(r => r.level === 'warn');
        add(bad.length ? 'warn' : 'ok', bad.length ? `Statiek: ${bad.map(r => `${r.fdi} ${r.msg}`).join(' · ')}` : `Statiek: zijdelingse elementen boven de kam${S.frame.jaw === 'lower' ? ' (binnen de Pound-lijn)' : ''}, geen elementen voorbij het einde van de kam`);
      }
    }
    // v93: hoektanden ten opzichte van de modelanalyse (langs de boog; + = te ver naar achteren)
    const co = canineOffsets(); if (co?.can.sure && $('canineRule').checked) {
      const P = co.can.points, src = co.can.source, off = ['R', 'L'].filter(k => Math.abs(co[k] ?? 0) > (fixedCanines(co.can) ? 1.5 : 2)), as = { lijnen: 'dan de lijn op de waswal', prothese: 'dan op de oude prothese', hand: 'dan het punt dat je zette' }[src] ?? 'dan de modelanalyse aangeeft';
      if (!off.length) add('ok', `Hoektanden op ${{ lijnen: 'de lijnen van de waswal', prothese: 'de plek van de oude prothese', hand: 'de punten die je zelf zette' }[src] ?? 'de punten van de modelanalyse'} (${P.R.fdi}: ${fmt(Math.abs(co.R ?? 0))} mm, ${P.L.fdi}: ${fmt(Math.abs(co.L ?? 0))} mm ernaast)`);
      for (const k of off) add('warn', co[k] > 0 ? `De ${P[k].fdi} staat ${fmt(co[k])} mm verder naar achteren ${as}` : `De ${P[k].fdi} staat ${fmt(-co[k])} mm verder naar voren ${as}`);
    } else if (co && !co.can.sure) add('info', S.frame?.jaw === 'upper' ? 'Hoektanden niet getoetst: de papil is niet herkend. Wijs hem aan bij Analyse.' : 'Hoektanden niet getoetst: de wangbandjes geven geen houvast. Sleep de punten bij Analyse.');
    add(S.antagonist ? 'ok' : 'info', S.antagonist ? 'Antagonist aanwezig: occlusie controleerbaar' : 'Geen antagonist: occlusie niet te controleren');
    add($('splitReviewed').checked ? 'ok' : 'warn', $('splitReviewed').checked ? 'Scheidingslijn beoordeeld' : 'Scheidingslijn niet beoordeeld', 'bevestig');
  }
  for (const [k, p] of Object.entries(S.plates)) if (p.soup) {
    const m = weld(p.soup, 1e-6), q = quality(m), closed = q.open === 0 && q.nonManifold === 0 && q.flipped === 0;
    add(closed ? 'ok' : 'warn', `${p.name}: ${closed ? 'gesloten mesh' : `${q.open} open randen, ${q.nonManifold} niet-manifold`}`);
    const rear = k !== 'elementen' && S.frame ? rearReach(p.soup) : null; if (rear && Math.abs(rear) >= 4) add('warn', rear > 0 ? `${p.name}: loopt achter rechts ${fmt(rear, 0)} mm minder ver door dan links. Klopt dat niet? Versleep de rand, of scan dat stuk opnieuw.` : `${p.name}: loopt achter links ${fmt(-rear, 0)} mm minder ver door dan rechts. Klopt dat niet? Versleep de rand, of scan dat stuk opnieuw.`); // v92
    const loose = closed && k !== 'elementen' ? looseParts(m) : 0; if (loose) add('warn', loose === 1 ? `${p.name}: 1 stuk zit los van de rest` : `${p.name}: ${loose} stukken zitten los van de rest`); // v92
    // v69: zelfdoorsnijding (de 'scherven' van een slechte offset) — alleen bij platen; de scan zelf telt mee als hij ruist
    if (closed && k !== 'elementen' && m.indices.length / 3 < 1_500_000) {
      const si = siLater(PLATE_SI, p.soup), scanSi = S.scan ? siLater(SCAN_SI, S.scan) : { pairs: 0 };
      if (!si || (si.pairs && !scanSi)) { add('info', `${p.name}: zelfdoorsnijding wordt gecontroleerd…`); pending = true; }
      else if (!si.pairs) add('ok', `${p.name}: geen zelfdoorsnijding`);
      else {
        // het pasvlak is de scan zelf: snijdt de scan zichzelf al (ruis, dubbel gescande stukken), dan erft de plaat dat
        const own = scanSi.pairs ?? 0, extra = Math.max(0, si.pairs - own), tiny = extra <= Math.max(50, m.indices.length / 3 * 0.0005);
        add(tiny ? 'ok' : 'warn', `${p.name}: ${int(si.pairs)} elkaar snijdende driehoekparen${si.truncated ? ' (of meer)' : ''}${own ? `, waarvan ${int(Math.min(own, si.pairs))} al in de scan zelf (ruis of dubbel gescand)` : ''}${!extra ? ' — de plaat zelf is schoon' : tiny ? ` — de plaat zelf: ${int(extra)} heel kleine overlapjes (rand of tussen tanden), onschadelijk voor het printen` : ' — controleer in de slicer'}`);
      }
    }
  }
  if (noSeat()) add('warn', NO_SEAT); // v101
  for (const [k, f] of Object.entries(S.fit)) if (f && (S.plates[k] || (k === 'basis' && (S.plates.monoblock || S.plates.basis)))) add((f.gap ? f.closeP99 : f.p99) <= 0.05 ? 'ok' : 'warn', f.gap ? `Afdrukruimte ${k}: ${fmt(f.gap, 2)} mm, 99% nergens meer dan ${fmt(f.closeP99, 3)} mm te dicht bij de scan (doel ≤ 0,05 mm)${f.bridged > 0.005 ? `, ${Math.round(f.bridged * 1000) / 10}% overbrugd` : ''}` : `Pasvlak ${k}: 99% ≤ ${fmt(f.p99, 3)} mm van de scan (doel ≤ 0,05 mm), mediaan ${fmt(f.median, 3)} mm${f.designed ? ' · aangevuld deel apart' : ''}`);
  // v85: losse elementen in sockets: basaal aangepast aan de kam, bodem onder de sockets
  if (S.plates.basis && S.socketFloor) { const F = S.socketFloor; add(F.bottom >= F.floor - 0.1 ? 'ok' : 'warn', `Sockets: ${F.cut === 1 ? '1 element' : `${F.cut} elementen`} basaal aangepast aan de kam, bodem onder de sockets minstens ${fmt(F.bottom, 2)} mm (ingesteld ${fmt(F.floor, 1)} mm)`); }
  if (S.teeth.length && S.roomAdj?.raise) add('info', `Ruimte boven de kam: occlusievlak ${fmt(S.roomAdj.raise.dv, 1)} mm (voor) / ${fmt(S.roomAdj.raise.da, 1)} mm (achter) hoger dan de plooiregel`);
  // v94: maat van de voortanden en de hoogte waarop ze staan
  if (S.teeth.length && S.toothLen?.central) { const c = S.teeth.find(t => t.userData.fdi % 10 === 1)?.userData.dims; if (c) add('info', `Middelste snijtand ${fmt(c.md)} × ${fmt(c.height)} mm (breedte × lengte)`); if (S.toothLen.tight.length) add('warn', `Te weinig hoogte boven de kam bij tand ${S.toothLen.tight.join(', ')}: zet de beethoogte hoger`); }
  if (S.teeth.length && S.noBase?.length) add('info', `Geen basis eronder: element <span translate="no">${S.noBase.join(' + ')}</span> weggelaten. De scan houdt daar te vroeg op, of de kam loopt er niet door.`);
  if (S.teeth.length && S.roomAdj?.omit.length) add('info', `Ruimte boven de kam: ${S.roomAdj.omit.join(', ')} weggelaten (geen ruimte boven ${S.frame?.jaw === 'upper' ? 'het tuber' : 'de pad'})`);
  if ((S.plates.basis || S.plates.monoblock) && S.crownClear) {
    const C = S.crownClear, list = C.crown.map(c => `${c.fdi} (${fmt(c.d, 1)} mm)`).join(', ');
    if (C.mono) add(C.crown.length ? 'warn' : 'ok', C.crown.length ? `Kroon in het slijmvlies bij ${list}: tot zo ver boven de hals wordt de kroon afgesneden (tandvleesrand ${fmt(C.over, 1)} mm). Zet het occlusievlak daar hoger of kies een kleiner element.` : 'Ruimte boven de kam: geen kroon in het slijmvlies boven de tandvleesrand');
    if (C.mono && C.bar?.length) add('info', `Boven het kanaal voor de steg komt de basis om de steg tegen de kroon bij ${C.bar.map(c => `${c.fdi} (${fmt(c.d, 1)} mm)`).join(', ')}: één geheel met de kroon, zoals over een steg`);
    else if (C.crown.length) add('warn', `Kroon zichtbaar korter bij ${list}: tot zo ver boven de hals is minder dan ${fmt(C.floor, 1)} mm ruimte voor de bodem (tandvleesrand ${fmt(C.over, 1)} mm). Zet het occlusievlak daar hoger of kies een kleiner element.`);
    if (!C.mono && C.bar?.length) add('warn', `Boven het kanaal voor de steg kroon korter bij ${C.bar.map(c => `${c.fdi} (${fmt(c.d, 1)} mm)`).join(', ')}: de sockets moeten over de steg (bodem ${fmt(C.floor, 1)} mm)`);
  }
  // v87: gravure van de projectcode per werkstuk (en of die nog bij de projectcode hoort)
  for (const p of Object.values(S.plates)) {
    const L = p?.soup && p.label; if (!L) continue;
    const now = labelFor($('caseName').value);
    if (L.ok && now !== L.text) add('warn', `${p.name}: gravure «${L.lines.join(' ')}» hoort niet bij de projectcode (${now || 'leeg'}): maak het werkstuk opnieuw`);
    else add(L.ok ? 'ok' : 'warn', L.ok ? `${p.name}: projectcode «${L.lines.join(' ')}» gegraveerd (${fmt(L.h, 1)} mm hoog, ${fmt(L.depth, 2)} mm diep), ${L.where}` : `${p.name}: projectcode «${L.text}» niet gegraveerd: ${L.reason}`);
  }
  if (S.designedFrom != null) add('warn', `Aangevuld (niet gescand) gebied in de scan (paars): ${int(S.scan.length / 9 - S.designedFrom)} facetten. Controleer de rand daar klinisch.`);
  add('info', 'Geen klinische validatie: controleer alle bestanden in slicer/CAM en klinisch');
  $('checks').innerHTML = items.map(([c, t]) => `<li class="${c}">${t}</li>`).join('');
  S.checksOk = !pending && !items.some(([c]) => c === 'warn'); updateDone();
  S.checkItems = items; S.checkPending = pending; simple?.onChecks();
}
$('runChecks').onclick = runChecks;

// ---------- productie ----------
function outputList() {
  const P = S.plates, list = [], w = isDenture() ? 'prothese' : $('work').value;
  const forWork = { lepel: ['lepel', 'scan', 'steg'], beetplaat: ['beetplaat', 'scan', 'steg'], prothese: ['monoblock', 'basis', 'elementen', 'losse', 'tegenkaak', 'scan', 'steg', 'antagonist'] }[w];
  const add = (key, label, available, files) => { if (forWork.includes(key) && (available || !['monoblock', 'basis'].includes(key) || !(P.monoblock || P.basis))) list.push({ key, label, available, files }); };
  add('lepel', 'Lepel.stl', !!P.lepel, () => [[`Lepel.stl`, P.lepel.soup]]);
  add('beetplaat', 'Beetplaat.stl', !!P.beetplaat, () => [[`Beetplaat.stl`, P.beetplaat.soup]]);
  add('monoblock', 'Monoblock.stl (basis + tanden)', !!P.monoblock, () => [[`Monoblock.stl`, P.monoblock.soup]]);
  add('basis', 'Basis.stl (met sockets)', !!P.basis, () => [[`Basis.stl`, P.basis.soup]]);
  add('elementen', P.elementen?.arch ? 'Elementen.stl (alle tanden als één tandboog)' : 'Elementen.stl (alle tanden)', !!P.elementen, () => [[`Elementen.stl`, P.elementen.soup]]);
  add('losse', 'Losse elementen per FDI', !!P.elementen, () => P.elementen.parts.map(p => [`elementen/element_${p.fdi}.stl`, p.soup]));
  add('tegenkaak', 'Elementen tegenkaak.stl (opstelling ' + (S.frame?.jaw === 'lower' ? 'BK' : 'OK') + ')', !!S.opp?.length, () => [[`Elementen_tegenkaak.stl`, concatSoups(teethWorldSoups(S.opp).map(t => t.soup))]]);
  add('scan', 'Scan (referentie).stl', !!S.scan, () => [[`Scan_referentie.stl`, S.scan]]);
  if (S.parts.length) add('steg', `${S.parts[0].kind === 'steg' ? 'Steg' : 'Onderdelen'} (referentie).stl`, true, () => S.parts.map((p, i) => [p.kind === 'steg' && S.parts.length === 1 ? 'Steg_referentie.stl' : `Onderdeel_${i + 1}_referentie.stl`, p.soup])); // v72
  add('antagonist', 'Antagonist (referentie).stl', !!S.antagonist, () => [[`Antagonist_referentie.stl`, S.antagonist]]);
  return list;
}
function renderOutputs() {
  const host = $('outputs'), prev = new Set([...host.querySelectorAll('input:checked')].map(i => i.value));
  host.innerHTML = '';
  for (const o of outputList()) {
    const l = document.createElement('label'); l.className = 'check' + (o.available ? '' : ' unavailable');
    l.innerHTML = `<input type="checkbox" value="${o.key}" ${o.available ? '' : 'disabled'} ${o.available && (prev.has(o.key) || !prev.size) && !['scan', 'steg', 'antagonist'].includes(o.key) ? 'checked' : ''}> <span class="grow">${o.label}${o.available ? '' : ' — nog niet gegenereerd'}</span>`
      + (o.available ? `<button type="button" class="mini" data-preview="${o.key}" title="Bekijk dit bestand los in 3D">👁</button><button type="button" class="mini" data-single="${o.key}" title="Alleen dit bestand downloaden">↓</button>` : '');
    host.appendChild(l);
  }
}
// Eén uitvoerbestand groot bekijken (👁) of los downloaden (↓).
$('outputs').addEventListener('click', e => {
  const pv = e.target.closest('[data-preview]'), sg = e.target.closest('[data-single]');
  if (!pv && !sg) return;
  e.preventDefault();
  const o = outputList().find(x => x.key === (pv || sg).dataset.preview || x.key === (pv || sg).dataset.single); if (!o) return;
  if (sg) { downloadOutput(o); return; }
  openPreview(o.key); // v72: eigen 3D-venster (het bestand zelf)
});
function downloadOutput(o) {
  const files = o.files();
  if (files.length === 1) download(writeSTL(files[0][1], files[0][0]), files[0][0].replace(/^.*\//, ''));
  else download(makeZip(files.map(([n, soup]) => ({ name: n, data: writeSTL(soup, n) }))), `${o.key}.zip`);
}
// v72: 3D-voorbeeld van het STL-bestand (aan het eind van het werk, of per bestand met 👁)
function openPreview(key = null) {
  const outs = outputList().filter(o => o.available);
  if (!outs.length) return status('Genereer eerst een lepel, beetplaat of prothesebasis.', true);
  const chosen = [...$('outputs').querySelectorAll('input:checked')].map(i => i.value);
  const start = key ?? outs.find(o => chosen.includes(o.key) && !['scan', 'steg', 'antagonist'].includes(o.key))?.key ?? outs[0].key;
  const inc = includedParts(); // v72: een steg die bij de scan hoort ook tonen
  openStlPreview(outs, start, {
    scan: S.scan && inc.length ? concatSoups([S.scan, ...inc.map(p => p.soup)]) : S.scan, axis: S.frame?.N ?? S.axis ?? null, fmt, int,
    onDownload: k => { const o = outs.find(x => x.key === k); if (o) downloadOutput(o); },
    onShare: k => shareOutputs(outs.filter(x => x.key === k)),
  });
}
$('pvOpen').onclick = () => openPreview();
// v93: plaatje met vier aanzichten van het STL-bestand
const savePicture = () => busy('Plaatje maken…', async () => { const b = await endView.picture({ title: $('caseName').value.trim() }); if (!b) throw Error('Genereer eerst een lepel, beetplaat of prothesebasis.'); download(b, `${safe($('caseName').value || 'werkstuk')}_aanzichten.png`); return true; });
$('pictureBtn').onclick = savePicture;
$('exportZip').onclick = () => busy('Productiepakket samenstellen…', async () => {
  const chosen = new Set([...$('outputs').querySelectorAll('input:checked')].map(i => i.value));
  const outs = outputList().filter(o => o.available && chosen.has(o.key));
  if (!outs.length) throw Error('Kies minstens één beschikbaar bestand.');
  const dir = `${safe($('caseName').value)}_${jaw() === 'upper' ? 'bovenkaak' : 'onderkaak'}/`;
  const files = [], report = [`Digital Denture CAD ${VERSION} — productierapport`, `Project: ${$('caseName').value || '-'} · ${new Date().toLocaleString('nl-NL')}`, `Bestemming: ${$('destination').selectedOptions[0].text}`, ''];
  for (const o of outs) for (const [name, soup] of o.files()) {
    files.push({ name: dir + name, data: writeSTL(soup, name) });
    const q = quality(weld(soup, 1e-6));
    report.push(`${name}: ${int(q.faces)} driehoeken · ${q.dimensions.map(v => fmt(v)).join(' × ')} mm · ${q.watertight ? `gesloten, volume ${fmt(Math.abs(q.volume))} mm³` : `NIET gesloten (${q.open} open randen)`}`);
  }
  for (const p of Object.values(S.plates)) if (p?.soup && p.label?.ok) report.push('', `${p.name}: projectcode «${p.label.lines.join(' ')}» gegraveerd (${fmt(p.label.h, 1)} mm hoog, ${fmt(p.label.depth, 2)} mm diep), ${p.label.where}`); // v87
  report.push('', 'Geen klinische validatie. Controleer alle bestanden vóór productie.');
  if ($('includeProject').checked) { files.push({ name: dir + 'rapport.txt', data: report.map(l => tr(l)).join('\n') }); files.push({ name: dir + 'project.ddcad.json', data: JSON.stringify(projectData(false)) }); }
  download(makeZip(files), `${safe($('caseName').value)}_productie.zip`);
  S.exported = true; updateDone();
  result('exportResult', `${files.length} bestanden in ZIP gezet.`);
});

// 📤 Mailen of in Bestanden bewaren: losse STL's via het deelmenu van het toestel (iPhone: Mail, "Bewaar in
// Bestanden", AirDrop). Bestanden worden direct in de klik gemaakt, want het deelmenu mag alleen vanuit een tik openen.
$('shareFiles').onclick = () => {
  const chosen = new Set([...$('outputs').querySelectorAll('input:checked')].map(i => i.value));
  return shareOutputs(outputList().filter(o => o.available && chosen.has(o.key)));
};
async function shareOutputs(outs) {
  let files;
  try {
    if (!outs.length) throw Error('Kies minstens één beschikbaar bestand.');
    files = [];
    for (const o of outs) for (const [name, soup] of o.files()) files.push(new File([writeSTL(soup, name)], name.replace(/^.*\//, ''), { type: 'model/stl' }));
  } catch (err) { return status(err.message, true); }
  const project = $('caseName').value || 'project', title = `${project} · ${files.length} STL-bestand${files.length > 1 ? 'en' : ''}`;
  const text = `Digital Denture CAD ${VERSION} · ${project} · ${jaw() === 'upper' ? 'bovenkaak' : 'onderkaak'}\n${files.map(f => `• ${f.name} (${fmt(f.size / 1048576, 1)} MB)`).join('\n')}`;
  const tryShare = async list => { if (PREVIEW || !navigator.share || !navigator.canShare?.({ files: list })) return false; await navigator.share({ files: list, title, text }); return true; };
  try {
    let ok = await tryShare(files);
    if (!ok) ok = await tryShare(files.map(f => new File([f], f.name, { type: 'application/octet-stream' })));
    if (ok) { S.exported = true; updateDone(); result('exportResult', `${files.length} bestanden gedeeld. Kies in het menu <b>Mail</b> om ze te mailen of <b>Bewaar in Bestanden</b> om een map te kiezen.`); return; }
  } catch (err) { if (err?.name === 'AbortError') return; status(`Delen lukte niet (${err?.message ?? err}); de bestanden worden gedownload.`, true); }
  // geen deelmenu (bijv. computer of in een ingesloten weergave): losse downloads
  if (PREVIEW && files.length > 1) download(makeZip(await Promise.all(files.map(async f => ({ name: f.name, data: new Uint8Array(await f.arrayBuffer()) })))), `${safe(project)}.zip`); // daar één bewaarvraag tegelijk
  else for (const f of files) download(f, f.name);
  S.exported = true; updateDone();
  result('exportResult', `${files.length} STL-bestanden gedownload naar ${WHERE}.`);
};

// ---------- project opslaan / openen ----------
function projectData(includeScan = true) {
  return {
    format: 'ddcad-project', version: VERSION, saved: new Date().toISOString(), settings: settings(), selectedTeeth: [...S.selectedTeeth],
    prepared: !!S.scan && S.prepared === S.scan,
    landmarks: S.landmarks, canines: S.canines, toothSize: S.teeth.length ? { back: S.libScale ?? 1, front: S.frontScale ?? null, length: S.toothLen?.k ?? null } : null, axis: S.axis, marks: S.marks, contours: S.contours.toJSON(), teeth: S.teeth.length ? teethSnapshot() : null, oppTeeth: S.opp?.length > 0, step: S.step,
    ground: [...S.teeth, ...(S.opp || [])].filter(t => t.userData.ground).map(t => ({ fdi: t.userData.fdi, opp: !!t.userData.opp, pos: toBase64(new Uint8Array(t.geometry.getAttribute('position').array.buffer.slice(0))) })),
    scanName: S.scanName, scan: includeScan && S.scan ? toBase64(writeSTL(S.scan)) : null,
    // v94: het voorbeeld hoort erbij (maat, hoogte en hoektanden komen eruit); de tekst ervan één keer maken
    copySource: includeScan && S.copySource ? { name: S.copySource.name, stl: S.copySource.b64 ??= toBase64(writeSTL(S.copySource.soup)) } : null,
    antagonistName: S.antagonistName, antagonist: includeScan && S.antagonist ? toBase64(writeSTL(S.antagonist)) : null,
    parts: includeScan ? S.parts.map(p => ({ kind: p.kind, mode: p.mode, faces: p.faces, volume: p.volume, size: p.size, stl: toBase64(writeSTL(p.soup)) })) : [], // v72
  };
}
$('saveProject').onclick = () => busy('Project opslaan…', async () => { download(JSON.stringify(projectData(true)), `${safe($('caseName').value)}.ddcad.json`, 'application/json'); status('Project opgeslagen, inclusief scan.'); });
$('openProject').addEventListener('change', e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) busy('Project openen…', async () => { await openProjectData(JSON.parse(await f.text())); simple?.onProject(); }); });
async function openProjectData(d) {
  if (d.format !== 'ddcad-project' && d.format !== 'denture-cad-project-v1') throw Error('Onbekend projectbestand.');
  // v93: in projecten van vóór v93 lagen de elementnummers aan de verkeerde kant (zie setup.js). Elke tand blijft op zijn plek
  // staan en krijgt het juiste nummer.
  if (!(parseFloat(d.version) >= 93)) d = { ...d, selectedTeeth: (d.selectedTeeth || d.settings?.elementen || []).map(f => otherSide(+f)), teeth: d.teeth?.map(t => ({ ...t, fdi: otherSide(t.fdi) })) ?? null, ground: d.ground?.map(g => ({ ...g, fdi: otherSide(g.fdi) })) };
  applySettings(d.settings); S.selectedTeeth = new Set((d.selectedTeeth || d.settings?.elementen || []).map(Number)); updateTeethMap();
  if (d.scan) setScan(parseSTL(fromBase64(d.scan)), d.scanName, { parts: (d.parts || []).map(p => ({ ...p, stl: undefined, soup: parseSTL(fromBase64(p.stl)), id: ++PART_SEQ })) });
  if (d.antagonist) setAntagonist(parseSTL(fromBase64(d.antagonist)), d.antagonistName);
  if (d.copySource?.stl) setCopySource(parseSTL(fromBase64(d.copySource.stl)), d.copySource.name); // v94
  applySettings(d.settings); // v94: het openen van de scan zette maat en beethoogte op de beginwaarde
  S.landmarks = d.landmarks || {}; S.canines = { hand: d.canines?.hand ?? {} }; S.axis = d.axis || null; S.marks = d.marks || [];
  S.contours.reset(); for (const c of d.contours || []) { const s = S.contours.ensure(c.kind); s.points = c.points; s.closed = !!c.closed && !!c.axis; s.axis = c.axis ?? null; s.edge = c.edge ?? null; }
  computeFrame(); updateLandmarkInfo(); updateAxisInfo(); updateMarkInfo();
  if (d.teeth && (S.frame || !S.scan)) {
    const both = $('bothJaws').checked; $('bothJaws').checked = !!d.oppTeeth || d.teeth.some(t => t.opp);
    const mode = $('setupMode').value; if (mode === 'manual') $('setupMode').value = 'ideal';
    // v93: dezelfde kronen als bij het bewaren (in een project van vóór v93 had de front geen eigen maat)
    try { await buildTeeth({ keepScale: d.toothSize?.back ?? null, keepFront: d.toothSize?.front ?? null, keepHeights: new Map(Object.entries(d.toothSize?.length ?? {}).map(([t, v]) => [+t, v])), canines: false }); } finally { $('bothJaws').checked = both; $('setupMode').value = mode; }
    // elementen die bij het opslaan niet bestonden weg, ontbrekende blijven (opnieuw plaatsen)
    applyTeethSnapshot(d.teeth);
    for (const g of d.ground || []) { const t = (g.opp ? S.opp : S.teeth).find(o => o.userData.fdi === g.fdi); if (t) { const a = new Float32Array(fromBase64(g.pos)); const pa = t.geometry.getAttribute('position'); if (a.length === pa.array.length) { pa.array.set(a); const { finishGeometry } = await import('./grind.js'); finishGeometry(t); t.userData.ground = true; } } }
  }
  showStep(STEPS.some(s => s[0] === d.step) ? d.step : 'opdracht');
  if (d.prepared) S.prepared = S.scan; // v92: al voorbereid opgeslagen, dus niet nog eens bijsnijden
  status(d.scan ? 'Project geopend. Omtrekken zijn heropend: sluit ze opnieuw voordat je werkstukken genereert.' : 'Instellingen geladen. Open de STL-scan opnieuw.');
}
// v92: het laatste werkstuk vanzelf bewaren (na ⚡ en na elke wijziging, even gewacht), zie autosave.js
let autosaveT = 0;
function autosaveSoon(ms = 4000) {
  clearTimeout(autosaveT);
  autosaveT = setTimeout(() => {
    if (!S.scan || S.autoRunning || /^demo_/.test(S.scanName ?? '')) return;
    try { putAutosave(JSON.stringify(projectData(true)), { work: $('work').value, jaw: $('jaw').value, code: $('caseName').value, scanName: S.scanName }); } catch (e) { console.info('vanzelf bewaren lukte niet', e); }
  }, ms);
}

// ---------- navigatie en sneltoetsen ----------
function stepBy(d) { const v = workSteps(), i = Math.max(0, v.indexOf(S.step)); showStep(v[Math.max(0, Math.min(v.length - 1, i + d))]); }
$('prevStep').onclick = () => stepBy(-1);
$('nextStep').onclick = () => stepBy(1);
// Ongedaan maken / opnieuw voor de stap waarin je bent (bovenbalk, Ctrl+Z / Ctrl+Y)
// v72: ↶ werkt altijd: het draait de laatste handeling terug, in welke stap die ook gebeurde (scan bewerken, scan
// aanpassen, was, markeringen, omtrek, handvat, tanden, inslijpen, vrij bewerken). ↷ doet het weer. Elke handeling komt
// in één logboek; de eigen ↶/↷-knoppen van de panelen houden dat logboek ook bij.
const UNDO_NAME = { scan: 'scanbewerking', mark: 'markering', wax: 'was', contour: 'omtrek', handle: 'handvat', teeth: 'tandopstelling', grind: 'inslijpen', sculpt: 'vrij bewerken' };
const UNDO_STEP = { scan: 'scan', mark: 'analyse', wax: 'analyse', handle: null, teeth: 'opstelling', grind: 'opstelling', sculpt: 'bewerken' };
const STEP_SRC = { scan: ['scan'], analyse: ['scan', 'wax', 'mark'], opstelling: ['teeth', 'grind'], bewerken: ['sculpt'], lepel: ['contour', 'handle'], beetplaat: ['contour', 'handle'], basis: ['contour'] };
const UNDO_MAP = STEP_SRC; // (oude naam)
const UNDO_BOOK = { done: [], undone: [] };
{ const snap = ContourSet.prototype.snap; ContourSet.prototype.snap = function (k) { snap.call(this, k); noteAction('contour', k); }; }
function noteAction(src, kind = null) {
  UNDO_BOOK.done.push({ src, kind }); if (UNDO_BOOK.done.length > 400) UNDO_BOOK.done.shift();
  UNDO_BOOK.undone = UNDO_BOOK.undone.filter(x => !(x.src === src && x.kind === kind));
  syncUndoButtons(); autosaveSoon(12000);
}
// per bron: kan het (terug/opnieuw) en hoe
const UNDO_OPS = {
  scan: { can: r => (r ? S.future : S.history).length > 0, run: r => $(r ? 'meshRedo' : 'meshUndo').click() },
  mark: { can: r => (r ? S.marksRedo : S.marks).length > 0, run: r => $(r ? 'markRedo' : 'markUndo').click() },
  wax: { can: r => !!S.wax && (r ? S.wax.future : S.wax.history).length > 0, run: r => $(r ? 'waxRedo' : 'waxUndo').click() },
  contour: { can: (r, k) => !!k && (r ? S.contours.canRedo(k) : S.contours.canUndo(k)), run: (r, k) => { if (r) S.contours.redoStep(k); else S.contours.undo(k); updateContourUI(); refreshScanColors(); refreshOverlay(); status(`Omtrek ${k === 'basis' ? 'prothesebasis' : k} ${r ? 'hersteld' : 'teruggezet'}.`); } },
  handle: { can: r => !!handleTools && (r ? handleTools.canRedo() : handleTools.canUndo()), run: r => (r ? handleTools.redo() : handleTools.undo()) },
  teeth: { can: r => (r ? S.teethFuture : S.teethHistory)?.length > 0, run: r => { $(r ? 'teethRedo' : 'teethUndo').click(); status(r ? 'Tandopstelling hersteld.' : 'Tandopstelling teruggezet.'); } },
  grind: { can: r => !r && S.grindHistory?.length > 0, run: () => $('grindUndo').click() },
  sculpt: { can: r => !!S.sculpt && (r ? S.sculpt.sc.canRedo : S.sculpt.sc.canUndo), run: r => $(r ? 'sculptRedo' : 'sculptUndo').click() },
};
const canDo = (e, redo) => !!UNDO_OPS[e.src]?.can(redo, e.kind);
function undoAny(redo = false) {
  const from = redo ? UNDO_BOOK.undone : UNDO_BOOK.done, to = redo ? UNDO_BOOK.done : UNDO_BOOK.undone;
  let i = from.length - 1; while (i >= 0 && !canDo(from[i], redo)) i--;
  let e = i >= 0 ? from.splice(i, 1)[0] : null;
  if (!e) { // niets in het logboek (bijv. na het openen van een project): de bronnen van deze stap
    const src = (STEP_SRC[S.step] ?? Object.keys(UNDO_OPS)).find(x => canDo({ src: x, kind: x === 'contour' ? S.step : null }, redo));
    if (!src) { status(redo ? 'Er is niets om opnieuw te doen.' : 'Er is niets om terug te zetten.'); syncUndoButtons(); return; }
    e = { src, kind: src === 'contour' ? S.step : null };
  }
  undoing = true;
  try { UNDO_OPS[e.src].run(redo, e.kind); } finally { undoing = false; }
  to.push(e);
  const where = e.src === 'contour' || e.src === 'handle' ? (e.kind ?? S.step) : UNDO_STEP[e.src];
  if (where && where !== S.step) toast(`${redo ? '↷' : '↶'} ${UNDO_NAME[e.src]} (stap ${STEPS.find(x => x[0] === where)?.[1] ?? where}) ${redo ? 'opnieuw gedaan' : 'teruggedraaid'}.`);
  syncUndoButtons();
}
let undoing = false;
function stepUndo(redo = false) { undoAny(redo); }
function syncUndoButtons() {
  if (!$('vUndo')) return;
  try { UNDO_BOOK; } catch { return; } // nog niet klaar met opstarten
  const any = list => list.some(e => canDo(e, list === UNDO_BOOK.undone));
  const u = any(UNDO_BOOK.done) || (STEP_SRC[S.step] ?? []).some(x => canDo({ src: x, kind: x === 'contour' ? S.step : null }, false));
  const r = any(UNDO_BOOK.undone);
  for (const id of ['vUndo', 'hdrUndo']) $(id).disabled = !u;
  for (const id of ['vRedo', 'hdrRedo']) $(id).disabled = !r;
  $('vUndoBar').classList.toggle('hide', !S.scan);
}
// de eigen ↶/↷-knoppen van een paneel houden het logboek ook bij (niet als ↶ in de kop ze zelf aanroept)
for (const [src, u, r] of [['scan', 'meshUndo', 'meshRedo'], ['mark', 'markUndo', 'markRedo'], ['wax', 'waxUndo', 'waxRedo'], ['teeth', 'teethUndo', 'teethRedo'], ['grind', 'grindUndo', null], ['sculpt', 'sculptUndo', 'sculptRedo']]) {
  const move = (from, to) => { if (undoing) return; for (let i = from.length - 1; i >= 0; i--) if (from[i].src === src) { to.push(from.splice(i, 1)[0]); break; } setTimeout(syncUndoButtons, 0); };
  $(u)?.addEventListener('click', () => move(UNDO_BOOK.done, UNDO_BOOK.undone), true);
  if (r) $(r)?.addEventListener('click', () => move(UNDO_BOOK.undone, UNDO_BOOK.done), true);
}
for (const [u, r] of [['contourUndo', 'contourRedo']]) {
  $(u).addEventListener('click', () => { if (undoing) return; const k = S.step; for (let i = UNDO_BOOK.done.length - 1; i >= 0; i--) if (UNDO_BOOK.done[i].src === 'contour' && UNDO_BOOK.done[i].kind === k) { UNDO_BOOK.undone.push(UNDO_BOOK.done.splice(i, 1)[0]); break; } setTimeout(syncUndoButtons, 0); }, true);
  $(r).addEventListener('click', () => { if (undoing) return; const k = S.step; for (let i = UNDO_BOOK.undone.length - 1; i >= 0; i--) if (UNDO_BOOK.undone[i].src === 'contour' && UNDO_BOOK.undone[i].kind === k) { UNDO_BOOK.done.push(UNDO_BOOK.undone.splice(i, 1)[0]); break; } setTimeout(syncUndoButtons, 0); }, true);
}
$('vUndo').onclick = () => undoAny(false);
$('vRedo').onclick = () => undoAny(true);
$('scanEditUndo').onclick = () => $('meshUndo').click();
$('scanEditRedo').onclick = () => $('meshRedo').click();
$('hdrPrev').onclick = () => stepBy(-1);
$('hdrNext').onclick = () => stepBy(1);
$('hdrUndo').onclick = () => undoAny(false);
$('hdrRedo').onclick = () => undoAny(true);
function syncHeaderNav() {
  const v = workSteps(), i = v.indexOf(S.step);
  $('hdrPrev').disabled = i <= 0; $('hdrNext').disabled = i < 0 || i >= v.length - 1;
  const name = id => STEPS.find(s => s[0] === id)?.[1] ?? '';
  $('hdrPrev').title = i > 0 ? `Vorige stap: ${name(v[i - 1])}` : 'Eerste stap'; $('hdrNext').title = i >= 0 && i < v.length - 1 ? `Volgende stap: ${name(v[i + 1])}` : 'Laatste stap';
  $('hdrStep').replaceChildren(...(i >= 0 ? [document.createTextNode(`${i + 1}/${v.length} `)] : []), document.createTextNode(name(S.step))); // v71: naam als eigen tekst (vertaalbaar)
  syncUndoButtons();
}
function syncWorkSteps() {
  const v = workSteps();
  // alle stappen blijven zichtbaar (Lepel, Beetplaat én Opstelling/Basis), zodat je direct een ander werkstuk kunt kiezen;
  // stappen van een ander werkstuk zijn gedimd en kiezen bij aantikken dat werkstuk
  for (const b of document.querySelectorAll('[data-step]')) { const li = b.closest('li') ?? b; li.classList.remove('hide'); b.classList.toggle('otherwork', !v.includes(b.dataset.step)); }
  STEPS.forEach(([id], i) => { for (const b of document.querySelectorAll(`[data-step="${id}"] .dot`)) b.textContent = i + 1; });
  if (typeof syncHeaderNav === 'function' && $('hdrPrev')) syncHeaderNav();
  if (!isDenture()) { viewer.groups.teeth.visible = false; }
  if (S.step && !v.includes(S.step)) showStep(v.find(x => ['lepel', 'beetplaat', 'opstelling'].includes(x)) ?? 'opdracht');
}
$('work').addEventListener('change', () => { syncWorkSteps(); viewer.render(); });
document.addEventListener('keydown', e => {
  const t = e.target;
  if (t && ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) return;
  const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
  if (mod && k === 's') { e.preventDefault(); $('saveProject').click(); return; }
  if (mod && (k === 'z' || k === 'y')) {
    e.preventDefault();
    const redo = k === 'y' || e.shiftKey;
    stepUndo(redo);
    return;
  }
  if (mod) return;
  if (S.sculpt && S.step === 'bewerken') {
    if (k === '[' || k === ']') { const r = $('sculptRadius'); r.value = Math.max(0.5, Math.min(15, +r.value + (k === ']' ? 0.5 : -0.5))); r.dispatchEvent(new Event('input')); return; }
    const tk = { a: 'add', r: 'remove', s: 'smooth', v: 'flatten', d: 'drag' }[k]; if (tk) return setSculptTool(tk);
  }
  if (k === 'escape') { if (S.mode !== 'orbit') setMode('orbit'); else selectTooth(null); return; }
  if (k === 'f') return $('focusBtn').click();
  if (k === '?') return $('helpBtn').click();
  if (k === '0') return viewer.fit();
  const views = { 1: 'occlusal', 2: 'front', 3: 'right', 4: 'left' };
  if (views[k]) return viewDir(views[k]);
  if (S.step === 'opstelling' && k === 'g') return setGizmo('translate');
  if (S.step === 'opstelling' && k === 'r') return setGizmo('rotate');
});



// ---------- anatomie & weefsel ----------
const ZONE_COLORS = [[0.27, 0.75, 0.45], [0.62, 0.85, 0.55], [0.93, 0.33, 0.38], [0.33, 0.5, 0.95], [0.97, 0.75, 0.3]];
const LAB_REF = { upper: { width: 42, depth: 27 }, lower: { width: 50, depth: 34 } }; // mediaan uit 39 labproducten (3Shape-export)
function scanCaster() {
  const flat = analysisScan();
  if (flat && flat !== S.scan) { // v88: kanaal plat (zelfde facetten, eigen BVH)
    const T = new TriBVH(flat);
    return (o, d) => { const t = T.ray(o[0], o[1], o[2], d[0], d[1], d[2], 1e-6, 1e5); return Number.isFinite(t) ? { point: [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t] } : null; };
  }
  const mesh = viewer.scanMesh; if (!mesh) throw Error('Laad eerst een scan.');
  const ray = new THREE.Raycaster(); ray.firstHitOnly = true;
  const o = new THREE.Vector3(), d = new THREE.Vector3();
  return (origin, dir) => { ray.set(o.set(...origin), d.set(...dir)); const h = ray.intersectObject(mesh, false)[0]; return h ? { point: h.point.toArray() } : null; };
}
function ensureFrame() {
  if (S.frame || computeFrame()) return S.frame;
  const info = { ...occlusalAxisCached() }; if (S.axis) info.axis = S.axis;
  const lm = autoLandmarks(analysisScan(), info);
  S.landmarks = { R: lm.R, M: lm.M, L: lm.L, ...(lm.dir ? { dir: lm.dir } : {}) }; S.axis ??= info.axis; S.frame = null;
  computeFrame(false); updateLandmarkInfo(); updateAxisInfo(); refreshOverlay(); updateDone();
  if (!S.frame) throw Error('Referentiepunten konden niet automatisch gezet worden. Zet ze bij Analyse.');
  return S.frame;
}
function runAnatomy() {
  if (!S.scan) throw Error('Laad eerst een scan.');
  ensureFrame();
  // twee rondes: eerst langs de standaardboog, daarna langs de gemeten kamlijn (nauwkeuriger bij scheve kaken)
  // v76: tweede ronde langs de gemeten kamlijn, voorbij de uiteinden doorgetrokken (zie analyseJaw)
  const cast = scanCaster();
  if (S.designedFrom != null && S.designedFrom < S.scan.length / 9) { const T = new TriBVH(analysisScan().slice(S.designedFrom * 9)); cast.made = p => T.closest(p[0], p[1], p[2]) < 0.02; } // v100: aangevuld stuk
  let { an, crest } = analyseJaw(cast, S.frame, { form: $('archForm').value });
  S.anatomy = { soup: S.scan, an, cast, arch: crest };
  // v93: de middellijn loopt door de papil (BK), of door het punt dat de gebruiker zette; dan nog eens langs de kam kijken
  const aside = midlineOffset(canineNow());
  if (aside) { S.landmarks.M = S.landmarks.M.map((v, i) => v + S.frame.X[i] * aside); S.frame = null; if (!computeFrame()) throw Error('Referentiepunten geven geen bruikbare boog. Controleer rechts, midden en links.'); ({ an, crest } = analyseJaw(cast, S.frame, { form: $('archForm').value })); S.anatomy = { soup: S.scan, an, cast, arch: crest }; }
  const pap = canineNow()?.papilla, zi = tissueZones(analysisScan(), an, { papillaAt: pap ? [pap.x, pap.y] : null }); Object.assign(S.anatomy, { zones: zi.zones, info: zi });
  const counts = new Map(); for (const z of zi.zones) counts.set(z, (counts.get(z) || 0) + 1);
  const total = zi.zones.length, pct = z => Math.round((counts.get(z) || 0) / total * 100);
  const ref = LAB_REF[S.frame.jaw], st = an.stats;
  const fr = an.frena.map(f => f.side === 'lingual' ? 'linguaal' : Math.abs(f.t) < 0.2 ? 'labiaal' : 'buccaal ' + (f.t < 0 ? 'rechts' : 'links'));
  $('anaInfo').innerHTML = `<b>${S.frame.jaw === 'upper' ? 'Bovenkaak' : 'Onderkaak'}</b> · boog ${fmt(S.frame.width)} × ${fmt(S.frame.depth)} mm (lab-mediaan ${ref.width} × ${ref.depth})<br>`
    + (st.sulcusDepthMedian != null ? `Plooidiepte mediaan ${fmt(st.sulcusDepthMedian)} mm${st.edge > st.profiles * 0.5 ? ' · <span class="err">vestibulum grotendeels niet gescand (scan eindigt bij de plaatrand)</span>' : ''}<br>` : '')
    + `Frenula: ${fr.length ? fr.join(', ') : 'geen duidelijk gevonden'}${zi.torus ? ` · <b>torus palatinus</b> (${fmt(zi.torus.height)} mm)` : ''}<br>`
    + `Drukdragend ${pct(1) + pct(2)}% · ontlasten ${pct(3)}% · afsluiting ${pct(4)}% · plooi/rand ${pct(5)}%`
    + (analysisChannel()?.area ? `<br>Kanaal voor een steg in de weefselzijde (${int(Math.round(analysisChannel().area))} mm²): kamlijn en referentiepunten eronder bepaald` : '');
  $('anaLegend').classList.remove('hide'); $('anaIdealBox').classList.remove('hide');
  $('anaPostDam').disabled = S.frame.jaw !== 'upper';
  refreshScanColors(); updateCanineInfo(); refreshOverlay();
  return S.anatomy;
}
// ---------- v93: hoektanden en middellijn in de modelanalyse (rekenkern: canines.js, beeld en slepen: steps/hoektanden.js) ----------
// Uitkomst voor de huidige kaak (bewaard tot de analyse, het opstelconcept, de labiale afstand of een punt verandert).
function canineNow() {
  const a = S.anatomy; if (!a?.an || a.soup !== S.scan || !S.frame || $('work').value === 'partieel' || ['O', 'X', 'Y', 'N'].some(k => a.an.frame[k].some((v, i) => Math.abs(v - S.frame[k][i]) > 1e-5))) return null;
  const given = S.copySource ? exampleRef() : null; // v94: de hoektanden op de waswal of van de oude prothese gaan voor
  if (S.anatomy !== a) return S.anatomy?.can ?? null; // het voorbeeld lezen maakte de analyse opnieuw
  const front = $('frontOffset').value === '' ? null : num('frontOffset'), key = JSON.stringify([$('concept').value, front, S.canines.hand, given ? S.copySource.uid : 0]);
  if (a.canKey !== key) { a.canKey = key; try { a.can = canineAnalysis(a.cast, a.an, { concept: $('concept').value, front, hand: S.canines.hand, given }); } catch (e) { console.warn('hoektanden', e); a.can = null; } }
  return a.can;
}
// hoeveel mm opzij moet de middellijn? (0 = blijft) Met de hand gezette referentiepunten gaan voor op de gevonden papil.
function midlineOffset(can) {
  const h = S.canines.hand, f = S.frame, side = p => vec.dot(vec.sub(p, f.O), f.X); let x = 0;
  const mid = S.copySource ? exampleRef()?.mid : null; // v94: de middellijn op de waswal, of die van de oude prothese
  if (h.M) x = side(h.M); else if (S.landmarks.dir && h.P) x = side(h.P); else if (S.landmarks.dir && mid && Math.abs(mid[0]) < 6) x = Math.abs(mid[0]) >= 0.25 ? mid[0] : 0; else if (S.landmarks.dir && can?.papilla && Math.abs(can.papilla.x) >= 0.5) x = can.papilla.x;
  return Math.abs(x) >= 0.1 && Math.abs(x) < 12 ? x : 0;
}
// in gewone woorden: waar komen de punten vandaan, en de maten die je nodig hebt om de voortanden te kiezen
function canineText(can = canineNow()) {
  if (!can) return null;
  const upper = can.jaw === 'upper', w = can.widths, k = (can.reach - 0.3) / (w[0] + w[1] + w[2] / 2), off = can.papilla && !S.landmarks.dir ? can.papilla.x : 0;
  const how = { papil: can.papilla?.hand ? 'De hoektanden staan op één lijn met de papil die je aanwees.' : 'Papil gevonden: de hoektanden staan op één lijn met de papil.', bandje: 'De eerste premolaar staat bij het wangbandje, de hoektand er vlak voor.', hand: 'De hoektanden staan waar jij ze gezet hebt.', lijnen: 'De hoektanden staan op de lijnen van de waswal.', prothese: 'De hoektanden staan waar ze op de oude prothese staan.', geschat: upper ? (can.doubt.includes('papil') ? 'De papil ligt op een onverwachte plek. De punten zijn nu een gemiddelde.' : 'De papil is niet te herkennen. De punten zijn nu een gemiddelde.') : 'De wangbandjes geven geen houvast. De punten zijn nu een gemiddelde.' }[can.source];
  return { how, sure: can.sure, width: can.width, from: { lijnen: 'Hoektanden volgens de waswal', prothese: 'Hoektanden zoals de oude prothese' }[can.source] ?? null, facts: [`Hoektand tot hoektand ${fmt(can.width)} mm`, `${can.points.R.fdi} t/m ${can.points.L.fdi} langs de boog ${fmt(2 * can.reach + w[2] * k)} mm`], off };
}
function updateCanineInfo() {
  const t = canineText(), host = $('canineInfo'); if (!host) return;
  host.innerHTML = t ? `<span class="${t.sure ? 'ok' : 'warn'}">${t.how}</span><br>${t.facts.join(' · ')}${Math.abs(t.off) >= 1 ? `<br><span class="warn">De papil ligt ${fmt(Math.abs(t.off))} mm ${t.off > 0 ? 'links' : 'rechts'} van de middellijn.</span>` : ''}` : 'Nog niet bepaald: tik op Analyseer kaak.';
}
// een punt is verzet (key), of alles weer automatisch (null): middellijn en hoektanden bijwerken
function canineChanged(key = null) {
  if (key === 'P' || key === 'M') runAnatomy();
  updateCanineInfo(); refreshOverlay(); autosaveSoon(); simple?.onPoints();
}
// v94: de hoektandpunten langs de tandenrij van nu (mm vanaf de middellijn, { R, L }). Een lijn op de waswal staat op de labiale rand, een
// oude hoektand op het midden van zijn kroon; de boog van de analyse (gemiddelde maat) loopt daar net iets anders dan die van de rij.
function canineGoal(can) {
  const row = fixedCanines(can) ? tools.rows().main : null, ref = S.copySource ? exampleRef() : null, at = k => { const p = can.points[k], q = row && (p.hand ? p.xy : ref?.[k] ?? p.xy); return q ? Math.abs(row.project(q[0], q[1]).s) : p.s; };
  return { R: at('R'), L: at('L') };
}
// hoe ver staan de hoektanden nu (langs de boog) van hun punt? + = te ver naar achteren; null zonder punten of tanden
function canineOffsets() {
  const can = canineNow(); if (!can || !S.teeth.length || (S.copySource && !S.canineFit)) return null; const at = tools.toothReach(3), g = canineGoal(can), r = {};
  for (const k of ['R', 'L']) r[k] = at[k] == null ? null : at[k] - g[k];
  return r.R == null && r.L == null ? null : { ...r, can, max: Math.max(Math.abs(r.R ?? 0), Math.abs(r.L ?? 0)) };
}
const canineAuto = () => { if (!S.scan) return status('Laad eerst een scan.', true); setMode('orbit'); S.canines = { hand: {} }; S.landmarks = {}; S.frame = null; return busy('Kaak analyseren…', async () => { runAnatomy(); status('Hoektanden en middellijn weer automatisch bepaald.'); return true; }); };
$('canineAuto').onclick = canineAuto;
$('caninePapil').onclick = () => { if (!S.scan) return status('Laad eerst een scan.', true); setMode(S.mode === 'papil' ? 'orbit' : 'papil'); };
// de kaak klaarmaken om de punten te bekijken (nog vóór het werkstuk gemaakt is: eerst de scan schoonmaken, zoals ⚡ dat doet)
const canineReady = () => busy('Kaak herkennen…', canineReady.run);
canineReady.run = async () => {
  if (S.prepared !== S.scan) { const from = { soup: S.scan, name: S.scanName, aux: snapshotAux() }; await prepareScan({ forKind: $('work').value }); S.prepared = S.scan; S.preparedFrom = from; }
  ensureFrame(); if (!canineNow()) runAnatomy(); if (await placeExample()) runAnatomy(); return true;
};
// daarna toch een ander werkstuk of de andere kaak: terug naar de scan zoals geopend (bijsnijden en aanvullen hangt daarvan af)
function unprepare() { const f = S.preparedFrom; if (!f || S.prepared !== S.scan) return; S.preparedFrom = null; S.prepared = null; S.anatomy = null; S.frame = null; S.history.pop(); restoreAux(f.aux); S.canines = { hand: {} }; setScan(f.soup, f.name, { reset: false }); }
$('anaRun').onclick = () => busy('Kaak analyseren…', async () => { runAnatomy(); status('Anatomie geanalyseerd. Gebruik bij Lepel/Beetplaat "🧭 Automatisch" voor de omtrek.'); });
$('anaShow').addEventListener('change', refreshScanColors);
$('anaIdeal').onclick = () => busy('Scan aanpassen…', async () => {
  if (!S.anatomy || S.anatomy.soup !== S.scan) runAnatomy();
  const { soup, report } = idealizeScan(S.scan, S.anatomy.info, {
    frame: S.frame, doSmooth: $('anaSmooth').checked, doRelief: $('anaRelief').checked, doPostDam: $('anaPostDam').checked && S.frame.jaw === 'upper',
    reliefPapilla: num('anaReliefPap'), relief: num('anaReliefOther'), postDam: num('anaPostDamMm'),
  });
  S.history.push({ soup: S.scan, aux: snapshotAux() }); noteAction('scan'); if (S.history.length > 8) S.history.shift(); S.future = [];
  const keep = keepDesign();
  setScan(soup, S.scanName.replace(/(_ideaal)?\.stl$/i, '') + '_ideaal.stl', { reset: false });
  runAnatomy();
  restoreDesign(keep);
  status(`Scan aangepast: ${report.smoothed ? 'gladgemaakt, ' : ''}${int(report.relieved)} punten ontlast${report.postDam ? `, post-dam op ${int(report.postDam)} punten` : ''}. Genereer de werkstukken opnieuw.`);
});
// Houdt de scan op bij of net voorbij de kam, met de plooi grotendeels niet gescand (intraorale scan, 3Shape-
// weefselzijde, strak bijgesneden model)? Dan is de scanrand zelf de plaatrand.
function scanEndsAtEdge(an) {
  const ok = an.profiles.filter(p => !p.missing); if (ok.length < 5) return false;
  const share = side => ok.filter(p => p[side]?.edge).length / ok.length;
  return share('buccal') > 0.5 && (an.frame.jaw === 'upper' || share('lingual') > 0.5);
}
// v70: ook de lepel kan langs de scanrand (betande intraorale scan: de anatomische omtrek is daar onbruikbaar)
const EDGE_IDS = { beetplaat: ['beetEdge', 'beetEdgeInset'], lepel: ['lepelEdge', 'lepelEdgeInset'] };
const KIND_NAME = { lepel: 'lepel', beetplaat: 'beetplaat', basis: 'basis' };
function edgeMode(kind) { const ids = EDGE_IDS[kind]; return ids ? $(ids[0]).value : 'anatomy'; }
function edgeWanted(kind) {
  if (!EDGE_IDS[kind]) return false;
  const m = edgeMode(kind); if (m === 'edge') return true; if (m !== 'auto') return false;
  if (!S.anatomy || S.anatomy.soup !== S.scan) runAnatomy();
  return scanEndsAtEdge(S.anatomy.an);
}
// Rand langs de scanrand (v68): de plaat loopt precies tot de rand van de scan (of 'Afstand tot scanrand' erbinnen).
function edgeContour(kind) {
  const inset = Math.max(0, num(EDGE_IDS[kind][1]) || 0), axis = contourAxis();
  const r = trimByEdge(scanForPlates(), { inset, splitAt: S.designedFrom ?? null });
  // de getoonde lijn ligt 0,25 mm buiten de scanrand: sleep je later een stuk, dan blijft de rest exact de scanrand
  S.contours.setEdge(kind, editableOutline(r.outline, axis, { push: inset > 0 ? 0 : 0.25 }), axis, inset);
  if (S.mode === 'contour') setMode('orbit');
  delete S.plates[kind];
  updateContourUI(); refreshScanColors(); refreshOverlay();
  const why = edgeMode(kind) === 'auto' ? 'De plooi is niet gescand. ' : ''; // v71: losse zin (vertaalbaar)
  status(`${why}Rand langs de scanrand: ${{ lepel: 'de lepel', beetplaat: 'de beetplaat', basis: 'de basis' }[kind]} loopt ${inset > 0 ? `tot ${fmt(inset)} mm binnen` : 'precies tot'} de rand van de scan (${kind === 'lepel' ? 'lepelrand' : 'plaatrand'} = scanrand). Sleep de lijn om een stuk aan te passen.`);
}
function autoContour(kind) {
  if (!CONTOUR_KINDS.includes(kind)) return;
  const sr = surroundParts([kind]); // v73: scan houdt vlak naast de steg op → eerst daar aanvullen
  if (sr) toast(surroundText(sr).replace(/<[^>]+>/g, '').replace(/^./, c => c.toUpperCase()) + (sr.failed ? '.' : '. ↶ Terug zet het terug.'), !!sr.failed);
  if (edgeWanted(kind)) return edgeContour(kind);
  if (!S.anatomy || S.anatomy.soup !== S.scan) runAnatomy();
  const ol = proposeOutline(S.anatomy.cast, S.anatomy.an, kind, { notchFrena: false }), axis = contourAxis();
  // licht gladstrijken (2,5 mm): geen zaagtand in de rand. v92: de bandjes worden pas daarna uitgespaard (carveFrena), zodat het
  // gladstrijken van de smalle V geen brede boog meer maakt.
  // v77: eerst gelijkmatig herbemonsteren (0,6 mm): rond de pad/het tuber lagen de punten 3 à 10 mm uit elkaar, het
  // gladstrijken deed daar niets en de rand kreeg een scherpe V; de lepelrand sneed zichzelf daar (± 50 driehoeken)
  let pts = smoothOutline(resampleLoop(ol.points, 0.6), 2.5);
  // v77: bolle punten (pad, tuber, hamulus) minstens 3,5 mm rond: daar sneed de afgeronde plaatrand anders zichzelf
  pts = resampleLoop(roundTips(pts, axisBasis(axis), { radius: 3.5 }), 0.6);
  const notch = carveFrena(pts, S.anatomy.cast, S.anatomy.an, kind); pts = notch.points;
  if (notch.frena.length) pts = resampleLoop(roundTips(pts, axisBasis(axis), { radius: 1.5 }), 0.6); // v102: geen spits tussen een uitsparing en de rand ernaast
  // v72/v73: over een steg heen: de plaat omsluit de steg ruim (afstand per werkstuk, zie partClear); vereniging van
  // plaatgebied en verbrede voetafdruk, dus nooit een zelfkruisende omtrek
  const inc = includedParts(); if (inc.length) pts = keepOutlineClear(pts, inc.map(p => p.soup), axis, partClear(kind), { depthAt: scanDepthAt(axis), minClear: partClear(kind, true) });
  S.contours.setPoints(kind, untangle(pts, axisBasis(axis)), axis); // v72: nooit een zelfkruisende automatische omtrek
  if (S.mode === 'contour') setMode('orbit');
  delete S.plates[kind];
  updateContourUI(); refreshScanColors(); refreshOverlay();
  status(`Automatische omtrek: ${ol.rule}${notch.frena.length ? ` · ${notch.frena.length} frenulum-uitsparing(en)` : ''}. Pas aan met Terug/Wis of teken zelf.`);
}
$('contourAuto').onclick = () => busy('Omtrek bepalen volgens de anatomie…', async () => autoContour(S.step));

// ---------- vrij bewerken (penselen) ----------
const SCULPT_KINDS = { lepel: 'Lepel', beetplaat: 'Beetplaat', monoblock: 'Monoblock prothese', basis: 'Prothesebasis' };
const sculptGap = kind => kind === 'lepel' ? num('lepelGap') : kind === 'beetplaat' ? num('beetGap') : num('basisGap');
let sculptTool = 'add', sculptStroke = null, sculptQueued = null, sculptCursor = null;
function fillSculptTargets() {
  const sel = $('sculptTarget'), prev = sel.value;
  const kinds = Object.keys(SCULPT_KINDS).filter(k => S.plates[k]?.soup);
  sel.innerHTML = kinds.map(k => `<option value="${k}">${SCULPT_KINDS[k]}</option>`).join('') || '<option value="">Nog geen werkstuk gegenereerd</option>';
  if (kinds.includes(prev)) sel.value = prev; else if (kinds.includes($('work').value)) sel.value = $('work').value;
  $('sculptStart').disabled = !kinds.length || !!S.sculpt;
  if (!kinds.length) $('sculptInfo').textContent = 'Genereer eerst een lepel, beetplaat of prothesebasis.';
}
function setSculptTool(t) {
  sculptTool = t;
  for (const b of document.querySelectorAll('[data-tool]')) b.setAttribute('aria-pressed', String(b.dataset.tool === t));
  updateSculptLabels();
}
for (const b of document.querySelectorAll('[data-tool]')) b.onclick = () => setSculptTool(b.dataset.tool);
function sculptParams() {
  const r = +$('sculptRadius').value, k = +$('sculptStrength').value / 100;
  // toevoegen/wegnemen: max 0,3 mm per streek; gladmaken/vlakmaken: fractie
  return { radius: r, strength: ['add', 'remove'].includes(sculptTool) ? 0.3 * k : k };
}
function updateSculptLabels() {
  $('sculptRadiusVal').textContent = fmt(+$('sculptRadius').value);
  const k = +$('sculptStrength').value;
  $('sculptStrengthVal').textContent = ['add', 'remove'].includes(sculptTool) ? `${fmt(0.3 * k / 100, 2)} mm per streek` : sculptTool === 'drag' ? '(niet van toepassing)' : `${k}%`;
  if (sculptCursor) sculptCursor.scale.setScalar(+$('sculptRadius').value);
}
$('sculptRadius').addEventListener('input', updateSculptLabels);
$('sculptStrength').addEventListener('input', updateSculptLabels);
updateSculptLabels();
const sculptMirror = () => $('sculptMirror').checked && (S.frame || computeFrame()) ? { O: S.frame.O, X: S.frame.X } : null;
$('sculptMirror').addEventListener('change', () => { if ($('sculptMirror').checked && !(S.frame || computeFrame())) toast('Symmetrie werkt pas als de referentiepunten gezet zijn (stap Analyse).'); });

$('sculptStart').onclick = () => busy('Werkstuk klaarmaken voor bewerken…', async () => {
  const kind = $('sculptTarget').value, plate = S.plates[kind];
  if (!plate?.soup) throw Error('Kies een gegenereerd werkstuk.');
  let protect = null, gap = sculptGap(kind) || 0;
  const bvh = viewer.scanMesh?.geometry?.boundsTree;
  if ($('sculptProtect').checked && bvh) {
    const q = new THREE.Vector3(), target = {}, lim = gap + 0.25;
    protect = (i, x, y, z) => !!bvh.closestPointToPoint(q.set(x, y, z), target, 0, lim);
  }
  const sc = new Sculpt(plate.soup, { protect });
  const g = new THREE.BufferGeometry();
  g.setIndex(new THREE.BufferAttribute(sc.indices, 1));
  g.setAttribute('position', new THREE.BufferAttribute(sc.positions, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(sc.normals, 3));
  g.computeBoundsTree();
  const color = COLORS.plate[kind === 'monoblock' ? 'basis' : kind] ?? COLORS.plate.basis;
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0 }));
  mesh.name = 'sculpt'; viewer.groups.plates.add(mesh);
  S.sculpt = { kind, sc, mesh, original: plate.soup, color, thick: false };
  sculptCursor = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthTest: false, side: THREE.DoubleSide }));
  sculptCursor.renderOrder = 10; sculptCursor.visible = false; viewer.scene.add(sculptCursor); updateSculptLabels();
  $('sculptTools').classList.remove('hide'); $('sculptStart').disabled = true; $('sculptTarget').disabled = true;
  setMode('sculpt'); syncPlateVisibility(); viewer.render(); updateSculptInfo();
});
function updateSculptInfo(extra = '') {
  const s = S.sculpt; if (!s) return;
  $('sculptUndo').disabled = !s.sc.canUndo; $('sculptRedo').disabled = !s.sc.canRedo;
  $('sculptInfo').textContent = `${SCULPT_KINDS[s.kind]} · ${int(s.sc.count)} punten${s.sc.lockedCount ? ` · ${int(s.sc.lockedCount)} beschermd (pasvlak)` : ''} · ${s.sc.undoStack.length} bewerking(en).${extra}`;
}
function sculptSync(full = false) {
  const s = S.sculpt, g = s.mesh.geometry;
  if (g.attributes.position.array !== s.sc.positions) g.setAttribute('position', new THREE.BufferAttribute(s.sc.positions, 3));
  g.attributes.normal.array.set(s.sc.normals); g.attributes.normal.needsUpdate = true;
  g.attributes.position.needsUpdate = true;
  if (full) { g.boundsTree.refit(); g.computeBoundingSphere(); g.computeBoundingBox(); }
  viewer.render();
}
function sculptCommit() {
  const s = S.sculpt; if (!s) return;
  S.plates[s.kind].soup = s.sc.toSoup(); S.checksOk = false; S.exported = false;
  if (s.thick) { s.thick = false; showThickness(false); }
  updateSculptInfo(); updateDone();
}
function hitSculpt(e) { return S.sculpt ? viewer.pick(e.clientX, e.clientY, [S.sculpt.mesh]) : null; }
function sculptDown(e) {
  const hit = hitSculpt(e); if (!hit) return; // buiten het werkstuk: gewoon draaien
  viewer.controls.enabled = false;
  const s = S.sculpt, P = sculptParams(), invert = e.shiftKey && ['add', 'remove'].includes(sculptTool);
  const tool = invert ? (sculptTool === 'add' ? 'remove' : 'add') : sculptTool;
  s.sc.begin(); noteAction('sculpt');
  const p = hit.point.toArray(), n = hit.normal ? hit.normal.toArray() : [0, 0, 1];
  sculptStroke = { tool, last: p, P };
  if (tool === 'drag') {
    s.sc.grab(p, P.radius, sculptMirror());
    const camDir = new THREE.Vector3(); viewer.camera.getWorldDirection(camDir);
    sculptStroke.plane = new THREE.Plane().setFromNormalAndCoplanarPoint(camDir, hit.point); sculptStroke.origin = hit.point.clone();
  } else { s.sc.dab(tool, p, n, { ...P, mirror: sculptMirror() }); sculptSync(); }
}
function sculptMove(e) {
  if (!S.sculpt) return;
  const ev = { clientX: e.clientX, clientY: e.clientY };
  if (sculptQueued) { sculptQueued = ev; return; }
  sculptQueued = ev;
  requestAnimationFrame(() => {
    const q = sculptQueued; sculptQueued = null; if (!S.sculpt || !q) return;
    const s = S.sculpt, st = sculptStroke;
    if (st?.tool === 'drag') {
      viewer.raycaster.setFromCamera(viewer.ndc(q.clientX, q.clientY), viewer.camera);
      const pt = new THREE.Vector3(); if (!viewer.raycaster.ray.intersectPlane(st.plane, pt)) return;
      s.sc.dragTo(pt.sub(st.origin).toArray()); s.sc.normals = s.sc.normals; sculptSync(); return;
    }
    const hit = hitSculpt(q);
    if (sculptCursor) {
      sculptCursor.visible = !!hit;
      if (hit) { sculptCursor.position.copy(hit.point); if (hit.normal) sculptCursor.lookAt(hit.point.clone().add(hit.normal)); sculptCursor.position.addScaledVector(hit.normal ?? new THREE.Vector3(), 0.05); }
    }
    if (st && hit && pointers.size === 1) {
      const p = hit.point.toArray();
      if (Math.hypot(p[0] - st.last[0], p[1] - st.last[1], p[2] - st.last[2]) >= st.P.radius * 0.25) {
        s.sc.dab(st.tool, p, hit.normal ? hit.normal.toArray() : [0, 0, 1], { ...st.P, mirror: sculptMirror() }); st.last = p; sculptSync();
      }
    } else viewer.render();
  });
}
function sculptUp() {
  viewer.controls.enabled = true;
  if (!sculptStroke || !S.sculpt) { sculptStroke = null; return; }
  if (sculptStroke.tool === 'drag') S.sculpt.sc.release(); else S.sculpt.sc.end();
  sculptStroke = null; sculptSync(true); sculptCommit();
}
$('sculptUndo').onclick = () => { if (S.sculpt?.sc.undo()) { sculptSync(true); sculptCommit(); } };
$('sculptRedo').onclick = () => { if (S.sculpt?.sc.redo()) { sculptSync(true); sculptCommit(); } };

// Diktekaart: per punt loodrecht het materiaal in meten tot de andere kant.
function showThickness(on) {
  const s = S.sculpt; if (!s) return;
  const g = s.mesh.geometry, mat = s.mesh.material;
  $('thickLegend').classList.toggle('hide', !on);
  if (!on) { mat.vertexColors = false; mat.color.set(s.color); mat.needsUpdate = true; g.deleteAttribute('color'); viewer.render(); return; }
  const min = num('thickMin') || 1.5, warn = min + 0.4, sc = s.sc, p = sc.positions, n = sc.normals;
  $('thickMinVal').textContent = fmt(min); $('thickWarnVal').textContent = fmt(warn);
  const col = new Float32Array(p.length), ray = new THREE.Raycaster(); ray.firstHitOnly = false;
  const o = new THREE.Vector3(), d = new THREE.Vector3();
  // randband: punten die direct aan het (beschermde) pasvlak grenzen = zijkant van de plaatrand
  // randband: twee ringen punten naast het (beschermde) pasvlak = zijkant en afronding van de plaatrand
  // (afstandsgebaseerd: alles binnen 2,2 mm van de pasvlakrand, onafhankelijk van de mesh-dichtheid)
  const border = new Uint8Array(sc.count), src = new Int32Array(sc.count).fill(-1), queue = [];
  for (let i = 0; i < sc.count; i++) if (!sc.locked[i]) for (let q = sc.nbStart[i]; q < sc.nbStart[i + 1]; q++) if (sc.locked[sc.nb[q]]) { border[i] = 1; src[i] = i; queue.push(i); break; }
  const dist2 = (a, b) => (p[a * 3] - p[b * 3]) ** 2 + (p[a * 3 + 1] - p[b * 3 + 1]) ** 2 + (p[a * 3 + 2] - p[b * 3 + 2]) ** 2;
  for (let h = 0; h < queue.length; h++) {
    const i = queue[h];
    for (let q = sc.nbStart[i]; q < sc.nbStart[i + 1]; q++) { const v = sc.nb[q]; if (sc.locked[v] || border[v]) continue; if (dist2(v, src[i]) < 2.2 * 2.2) { border[v] = 1; src[v] = src[i]; queue.push(v); } }
  }
  // 1) ruwe dikte per punt (treffers op eigen buurvlakken < 0,15 mm negeren)
  const T = new Float32Array(sc.count).fill(Infinity);
  for (let i = 0; i < sc.count; i++) {
    if (sc.locked[i] || border[i]) continue;
    d.set(-n[i * 3], -n[i * 3 + 1], -n[i * 3 + 2]); o.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
    ray.set(o, d); ray.near = 0.15; ray.far = warn + 0.5;
    const hit = ray.intersectObject(s.mesh, false)[0]; if (hit) T[i] = hit.distance;
  }
  // 2) middelen met de buren: één scheve normaal in een plooitje geeft geen vals alarm
  let thin = 0, minSeen = Infinity;
  for (let i = 0; i < sc.count; i++) {
    let c = [0.27, 0.78, 0.55];
    if (sc.locked[i] || border[i]) c = [0.55, 0.62, 0.68];
    else {
      let sum = Math.min(T[i], warn + 0.5), cnt = 1;
      for (let q = sc.nbStart[i]; q < sc.nbStart[i + 1]; q++) { const v = sc.nb[q]; if (!sc.locked[v] && !border[v]) { sum += Math.min(T[v], warn + 0.5); cnt++; } }
      const t = Math.max(T[i] === Infinity ? warn + 0.5 : T[i], sum / cnt);
      if (t < warn + 0.5) { minSeen = Math.min(minSeen, t); if (t < min) { c = [0.95, 0.33, 0.38]; thin++; } else if (t < warn) c = [0.97, 0.72, 0.3]; }
    }
    col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); mat.vertexColors = true; mat.color.set(0xffffff); mat.needsUpdate = true; s.thick = true; viewer.render();
  updateSculptInfo(thin ? ` ⚠ ${int(thin)} punten dunner dan ${fmt(min)} mm (dunste ${fmt(minSeen, 2)} mm).` : ` Dikte overal ≥ ${fmt(min)} mm.`);
}
$('sculptThick').onclick = () => busy('Dikte meten…', async () => showThickness(!S.sculpt?.thick));

function finishSculpt(keep) {
  const s = S.sculpt; if (!s) return;
  if (sculptStroke) sculptUp();
  if (!keep) S.plates[s.kind].soup = s.original;
  viewer.groups.plates.remove(s.mesh); s.mesh.geometry.disposeBoundsTree(); s.mesh.geometry.dispose(); s.mesh.material.dispose();
  if (sculptCursor) { viewer.scene.remove(sculptCursor); sculptCursor.geometry.dispose(); sculptCursor.material.dispose(); sculptCursor = null; }
  S.sculpt = null;
  const kind = s.kind, soup = S.plates[kind].soup;
  if (kind === 'monoblock') { showPlate('basis', soup, COLORS.plate.basis); showPlate('basisTeeth', null); }
  else showPlate(kind, soup, COLORS.plate[kind] ?? COLORS.plate.basis);
  $('sculptTools').classList.add('hide'); $('sculptTarget').disabled = false; $('thickLegend').classList.add('hide');
  if (S.mode === 'sculpt') setMode('orbit');
  fillSculptTargets();
  const { text } = plateSummary(soup);
  $('sculptInfo').textContent = keep ? `Bewerking bewaard. ${SCULPT_KINDS[kind]}: ${text}.` : 'Bewerking geannuleerd; het werkstuk is teruggezet.';
  syncPlateVisibility(); updateDone();
}
$('sculptDone').onclick = () => finishSculpt(true);
$('sculptCancel').onclick = () => finishSculpt(false);

// beetwal-velden alleen tonen als de wal aan staat
const syncRimFields = () => $('rimFields').classList.toggle('hide', !$('rimOn').checked);
$('rimOn').addEventListener('change', syncRimFields);

// ---------- start ----------
// Eén ingang voor elke scanbewerking: geschiedenis, scan vervangen, ontwerp behouden/opnieuw maken.
function applyScanEdit(soup, label) {
  S.history.push({ soup: S.scan, aux: snapshotAux() }); noteAction('scan'); if (S.history.length > 8) S.history.shift(); S.future = [];
  const keep = keepDesign();
  setScan(soup, S.scanName, { reset: false });
  status(label + ' ↶ Terug zet het terug.');
  restoreDesign(keep);
}
function cutFrame() {
  if (S.frame) return { O: S.frame.O, N: S.frame.N };
  const axis = S.axis || occlusalAxisCached().axis; let best = -Infinity, O = [0, 0, 0];
  for (let i = 0; i < S.scan.length; i += 3) { const d = S.scan[i] * axis[0] + S.scan[i + 1] * axis[1] + S.scan[i + 2] * axis[2]; if (d > best) { best = d; O = [S.scan[i], S.scan[i + 1], S.scan[i + 2]]; } }
  return { O, N: axis };
}
endView = initEndView({
  S, $, viewer, fmt, outputs: outputList,
  wanted: () => !!S.scan && !S.autoRunning && (simple?.active ? simple.view === 'klaar' : S.step === 'productie'),
  axes: () => { const N = S.frame?.N ?? S.axis ?? [0, 0, 1], Y = S.frame?.Y ?? (Math.abs(N[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]); return { N, Y }; },
});
canineTools = initCanineTools({
  S, viewer, refreshOverlay, can: canineNow,
  // slepen kan bij Analyse en in het eenvoudige scherm 'Hoektanden en middellijn'; bij het opstellen alleen kijken
  shown: () => !S.scan || !canineNow() ? null : simple?.active ? (simple.view === 'kaak' ? 'sleep' : simple.view === 'tanden' && S.canineFit ? 'kijk' : null) : S.step === 'analyse' ? 'sleep' : S.step === 'opstelling' && S.canineFit ? 'kijk' : null,
  moved: (k, p) => { S.canines.hand[k] = p; },
  done: k => canineChanged(k),
});
contourTools = initContourTools({ S, viewer, $, num, status, CONTOUR_KINDS, snapToScan, contourAxis, finishContourEdit, dropPlate, setMode, updateContourUI, contourError, refreshOverlay, refreshScanColors, closeContourFromAbove });
scanTools = initScanTools({ S, viewer, $, num, status, busy, setMode, apply: applyScanEdit, cutFrame, refreshColors: () => refreshScanColors() });
// v72: vormbaar handvat (lepel en beetplaat): parameters in de invulvelden (onthouden), vormen met de vinger
function handleParams() {
  const v = (id, d) => { const x = num(id); return Number.isFinite(x) ? x : d; };
  return { height: v('handleHeight', HANDLE_DEFAULT.height), width: v('handleWidth', HANDLE_DEFAULT.width), reach: v('handleReach', HANDLE_DEFAULT.reach), thickness: v('handleThick', HANDLE_DEFAULT.thickness), yaw: v('handleYaw', 0), bend: v('handleBend', 60) / 100 };
}
function writeHandleParams(p, final) {
  const set = (id, x, step) => { const e = $(id); if (!e || !Number.isFinite(x)) return; e.value = String(Math.round(x / step) * step).replace(/\.0+$/, ''); };
  set('handleHeight', p.height, 0.5); set('handleWidth', p.width, 0.5); set('handleReach', p.reach, 0.5); set('handleThick', p.thickness, 0.25); set('handleYaw', p.yaw, 1); set('handleBend', p.bend * 100, 5);
  if (final) persist();
}
function handleOpts(kind) {
  const gap = num(kind === 'lepel' ? 'lepelGap' : 'beetGap'), wall = num(kind === 'lepel' ? 'lepelWall' : 'beetWall');
  return kind === 'lepel' ? { base: gap, labial: 2, sink: gap + wall * 0.5, conform: conformTo(gap + wall * 0.5) } : { base: gap + wall, labial: 6, sink: gap + wall * 0.5, conform: conformTo(gap + wall * 0.5) };
}
handleTools = initHandleTools({
  S, viewer, $, status, setMode, readParams: handleParams, writeParams: writeHandleParams, pathOpts: handleOpts,
  kindNow: () => (S.step === 'beetplaat' ? 'beetplaat' : 'lepel'),
  note: () => noteAction('handle'),
  rebuild: kind => busy(kind === 'lepel' ? 'Lepel berekenen…' : 'Beetplaat berekenen…', async () => { if (kind === 'lepel') await buildLepel(); else await buildBeet(); }),
});
const HANDLE_PRESETS = { recht: { reach: 0, yaw: 0, bend: 0.6 }, schuin: { reach: 8, yaw: 0, bend: 0.45 }, l: { reach: 14, yaw: 0, bend: 0.85, height: 10 } };
for (const b of document.querySelectorAll('[data-hpreset]')) b.onclick = () => {
  const kind = S.step === 'beetplaat' ? 'beetplaat' : 'lepel';
  if (!$(kind === 'lepel' ? 'lepelHandle' : 'beetHandle').checked) { $(kind === 'lepel' ? 'lepelHandle' : 'beetHandle').checked = true; persist(); }
  handleTools.changed({ ...handleParams(), ...HANDLE_PRESETS[b.dataset.hpreset] });
};
for (const id of ['handleEdit', 'beetHandleEdit']) $(id).onclick = () => {
  const kind = id === 'handleEdit' ? 'lepel' : 'beetplaat';
  if (handleTools.active()) { setMode('orbit'); return; }
  const box = $(kind === 'lepel' ? 'lepelHandle' : 'beetHandle');
  if (!box.checked) { box.checked = true; persist(); }
  if (handleTools.start(kind) && !S.plates[kind]) handleTools.changed(handleParams());
};
for (const id of ['handleHeight', 'handleWidth', 'handleReach', 'handleThick', 'handleYaw']) $(id).addEventListener('change', () => { if (handleTools.active()) handleTools.changed(handleParams()); });
tools = initSetupTools({ toothScale,
  note: src => noteAction(src), S, viewer, $, num, fmt, status, toast, busy, jaw, currentArchFn, setPrimary, toothMaterial, setMode,
  pushHistory: pushTeethHistory, dropHistory: () => { S.teethHistory.pop(); }, invalidate: invalidateTeethDependents,
  layers: () => applyLayers(), afterTeethChange: () => { renderToothList(); updateDone(); },
  oppRim: () => oppRimSetup(), // v83: wal van de tegenkaak (boog, vlak, frame) of null
  sharedMidline: () => sharedMidline(), // v83: middellijn van de bovenwal voor beide kaken (wereldpunt) of null
});
buildSteps(); buildToothMap();
try { const saved = JSON.parse(localStorage.getItem(STORE) || 'null'); if (saved) { if (!saved.v61 && saved.settings) saved.settings.rimOn = false; if (!saved.v63 && saved.settings) { delete saved.settings.archForm; delete saved.settings.planeMode; } for (const e of document.querySelectorAll('[data-case]')) delete saved.settings?.[e.id]; applySettings(saved.settings); S.selectedTeeth = new Set(saved.teeth || []); } } catch { /* geen opslag */ }
updateTeethMap(); syncConceptUI(); updateAxisInfo(); updateLandmarkInfo(); updateMarkInfo(); renderToothList();
$('biteDraft').disabled = $('biteFit').value !== 'block';
syncRimFields();
syncWorkSteps(); showStep('opdracht');
// v92: instellingen inklapbaar en menu op de telefoon; daarna de eenvoudige bediening (staat standaard aan)
initPanels({ $ });
simple = initSimple({
  S, $, viewer, num, fmt, toast, busy, jaw, showStep, setMode, viewDir, setPartMode, runChecks, autoAll, buildLepel, buildBeet, buildBasis, loadScanFile, autosaveInfo, autosaveSoon,
  ACCEPT: MESH_ACCEPT, handle: handleTools, refresh: () => refreshOverlay(), endView: () => endView?.sync(), fileText: () => endView?.text() ?? '', picture: savePicture,
  tryExample, canines: { text: () => canineText(), auto: canineAuto, pick: () => $('caninePapil').click(), ready: canineReady }, unprepare, // v93
  size: () => { if (!S.scan) return null; const b = soupBounds(S.scan); return b.size ?? b.max.map((v, i) => v - b.min[i]); },
  idle: () => new Promise(r => { const t = setInterval(() => { if ($('busy').classList.contains('hide')) { clearInterval(t); r(); } }, 60); }),
  openDemo: () => $('demoBtn').onclick(),
  openProject: f => busy('Project openen…', async () => { await openProjectData(JSON.parse(await f.text())); return true; }),
  resume: () => busy('Laatste werkstuk openen…', async () => { const j = await getAutosave(); if (!j) throw Error('Het laatste werkstuk is niet meer op dit toestel bewaard.'); await openProjectData(JSON.parse(j)); return true; }),
  saveProject: () => $('saveProject').click(), preview: () => openPreview(),
  share: () => shareOutputs(outputList().filter(o => o.available && !['scan', 'steg', 'antagonist', 'losse', 'tegenkaak'].includes(o.key))),
  reset: () => { location.href = location.pathname; },
});
loadManifold().catch(() => toast('Booleaanse module kon niet laden; handvat, beetwal en monoblock zijn dan niet beschikbaar.', true));
if (new URLSearchParams(location.search).has('demo')) $('demoBtn').click();
// Overdracht vanuit het orderoverzicht of het scanprogramma: bestand openen, zo nodig weefselzijde halen en opdrachtbon invullen.
if (new URLSearchParams(location.search).has('handoff')) takeHandoff().then(item => {
  history.replaceState(null, '', location.pathname);
  if (!item) return status('Geen bestand ontvangen (verlopen?). Open het opnieuw.', true);
  return busy('Bestand openen…', async () => {
    const soup = parseSTL(item.buffer);
    if (item.caseName) $('caseName').value = item.caseName;
    if (item.jaw === 'ok' || item.jaw === 'bk') { $('jaw').value = item.jaw === 'ok' ? 'onder' : 'boven'; updateTeethMap(); }
    if (item.product === 'lepel' || item.product === 'beetplaat') $('work').value = item.product;
    else if (item.product === 'beetwal') $('work').value = 'beetplaat';
    persist();
    ORIGINALS.add(soup);
    const auto = await autoSimplify(soup);
    setScan(auto.soup, item.name);
    if (auto.original) S.history = [{ soup: auto.original, aux: snapshotAux() }];
    showStep('scan'); if (item.jaw) S.jawGuess = { jaw: item.jaw === 'ok' ? 'lower' : 'upper', sure: 1 }; else recognizeJaw(item.name); simple?.onScan();
  }).then(() => { if (item.extract && S.scan) $('intaglioBtn').click(); });
}).catch(e => status('Overdracht mislukt: ' + e.message, true));

// ---------- ⚡ alles automatisch ----------
// Eén knop: referentiepunten → anatomie → omtrek → werkstuk (lepel / beetplaat / opstelling + basis) → controle.
// Elke stap gebruikt dezelfde functies als de losse knoppen; bij een fout stopt de reeks en blijft alles bewerkbaar.
async function autoAll() {
  S.autoRunning = true; let ok = false;
  try { ok = await autoAllInner(); return ok; } finally { S.autoRunning = false; simple?.onAutoDone(ok); if (ok) autosaveSoon(); }
}
async function autoAllInner() {
  if (!S.scan) { status('Open eerst een STL-scan of kies Demo-kaak, en tik dan op ⚡ Alles automatisch.', true); toast('Open eerst een scan (of Demo-kaak).', true); return false; }
  const work = $('work').value, done = [], t0 = performance.now();
  const step = async (label, fn) => {
    simple?.onStep(label, 'bezig');
    const ok = await busy(`⚡ ${label}…`, async () => { await fn(); return true; });
    simple?.onStep(label, ok ? 'klaar' : 'fout');
    if (!ok) { $('autoLog').innerHTML = done.map(d => `<li class="ok">${d}</li>`).join('') + `<li class="warn">${label}: mislukt — zie de melding onderaan. Los het op en tik opnieuw.</li>`; return false; }
    done.push(label); return true;
  };
  $('autoLog').innerHTML = '';
  if (S.prepared !== S.scan && !await step('Scan voorbereiden (repareren, bijsnijden, aanvullen)', async () => { await prepareScan({ forKind: work }); S.prepared = S.scan; })) return false;
  if (!await step('Referentiepunten op de kam', async () => ensureFrame())) return false;
  if (!await step('Anatomie analyseren', async () => runAnatomy())) return false;
  if (work === 'lepel' || work === 'beetplaat') {
    showStep(work);
    if (!await step(`Omtrek ${work} (anatomie of scanrand)`, async () => autoContour(work))) return false;
    if (!await step(work === 'lepel' ? 'Lepel genereren' : 'Beetplaat genereren', work === 'lepel' ? buildLepel : buildBeet)) return false;
    if (!S.plates[work]) return false;
  } else {
    showStep('opstelling');
    // v82: voorbeeld = beetwal → op de wal opstellen; oude prothese → opstelling overnemen; anders (lepel, beetplaat) niets
    if (S.copySource && !S.copySource.tried && !await step('Voorbeeld op de kaak passen', async () => { if (await placeExample()) runAnatomy(); })) return false; // v94
    const kind = S.copySource ? sourceKind() : null;
    if (!await step(kind === 'rim' ? 'Tanden opstellen op de beetwal' : 'Tanden opstellen op de kamlijn', async () => buildTeeth({ forCopy: kind === 'teeth' }))) return false;
    if (S.copySource && kind !== 'rim' && kind !== 'none' && !await step('Opstelling overnemen van de oude prothese', copySetupFromSource)) return false;
    if (S.antagonist && viewer.antagonistMesh) await step('In occlusie brengen met de antagonist', async () => { await autoOccludeClick(); });
    showStep('basis');
    if (!await step('Omtrek basis volgens de anatomie', async () => { autoContour('basis'); dropUnsupportedSevens(); })) return false;
    if (!await step('Prothesebasis genereren', buildBasis)) return false;
  }
  showStep('controle'); // showStep('controle') voert runChecks al uit (eerder twee keer: elke controle dubbel)
  const secs = ((performance.now() - t0) / 1000).toFixed(1).replace('.', ',');
  $('autoLog').innerHTML = done.map(d => `<li class="ok">${d}</li>`).join('') + `<li class="info">Klaar in ${secs} s. Controleer het resultaat hieronder en ga naar Productie.</li>`;
  status(`⚡ Klaar in ${secs} s: ${done.length} stappen. Controleer en pas zo nodig aan; elke stap is daarna los te wijzigen.`);
  return true;
}
$('autoAll').onclick = () => autoAll();

// ---------- 🧹 scan voorbereiden ----------
// forKind: voor welk werkstuk (autoStep / ⚡). Bij een beetplaat met 'rand langs de scanrand' (automatisch of gekozen)
// wordt de scan niet aangevuld: de plaat hoort dan precies tot de echte scanrand te lopen, niet op een ontworpen rand.
async function prepareScan({ forKind = null } = {}) {
  if (!S.scan) throw Error('Laad eerst een scan.');
  const t0 = performance.now(), name = S.scanName.replace(/(_voorbereid)?\.stl$/i, '') + '_voorbereid.stl', lines = [];
  await tick('Scan analyseren…');
  const before = analyzeScan(S.scan);
  S.history.push({ soup: S.scan, aux: snapshotAux() }); noteAction('scan'); if (S.history.length > 8) S.history.shift(); S.future = [];
  const keep = keepDesign(); S.pendingKeep = keep;
  lines.push(`<b>Analyse</b>: ${int(before.faces)} facetten · ${before.components} deel/delen${before.smallComponents ? ` (${before.smallComponents} losse vlekjes)` : ''} · ${before.spikes} spikes · ${before.nonManifold} niet-manifold randen · ${before.holes} randen/gaten · ${before.closed ? 'gesloten (model met sokkel?)' : 'open scan'}`);
  await tick('Scan repareren…');
  const { soup: rep, report: r } = repairScan(S.scan);
  setScan(rep, name, { reset: false, designedFrom: r.designedFrom < rep.length / 9 ? r.designedFrom : null, keepWax: true });
  lines.push(`<b>Reparatie</b>: ${r.duplicate + r.flat + r.invalid} kapotte/dubbele facetten · ${r.islands} losse delen (${int(r.islandFaces)} facetten) · ${r.spikes} spikes · ${r.nonManifold} niet-manifold · ${r.holesFilled} gaten gedicht`);
  // v92: grotere gaten (tot 25 mm) dicht vóór het bijsnijden. Sneed de snijlijn eerst door zo'n gat, dan werd het een inham in
  // de rand en liep de omtrek erin vast (scans van een telefoon-app of van de lijnscan hebben vaker gaten)
  // v98: flarden scan die over elkaar heen liggen (wang, tong, mondbodem) eerst weg: anders snijdt het werkstuk daar zichzelf
  await tick('Kruisende flarden zoeken…');
  const cx = await cutCrossingsAsync(S.scan, { designedFrom: S.designedFrom ?? null });
  if (cx.report.pairs) { setScan(cx.soup, name, { reset: false, designedFrom: cx.designedFrom, keepWax: true }); lines.push(`<b>Kruisende flarden</b>: ${int(cx.report.faces)} facetten weggehaald waar de scan door zichzelf heen liep`); }
  if (r.holesLeft > 0 || cx.report.pairs) {
    await tick('Gaten dichten…');
    const t = tidyBorder(S.scan, { designedFrom: S.designedFrom ?? null, fringe: 0, notchWidth: 0, protect: partProtect() });
    if (t.report.holes) { setScan(t.soup, name, { reset: false, designedFrom: t.designedFrom, keepWax: true }); lines.push(`<b>Gaten</b>: ${t.report.holes} ga${t.report.holes === 1 ? 't' : 'ten'} gedicht met een glad vlak`); }
  }
  await tick('Referentiepunten en anatomie…');
  S.frame = null; S.landmarks = {}; ensureFrame(); let a = runAnatomy();
  if ($('prepTrim').checked) {
    await tick('Scan bijsnijden…');
    const ol = proposeOutline(a.cast, a.an, 'basis', { notchFrena: false });
    // vloeiende bijsnijlijn (geen inkepingen bij de lipbandjes): de scan wordt ruim bijgesneden, het werkstuk krijgt later zijn eigen rand
    // v72: rond een steg ruim blijven (de plaat moet er later overheen tot op het tandvlees kunnen)
    const trimLine = S.parts.length ? keepOutlineClear(ol.points, S.parts.map(p => p.soup), S.frame.N, Math.max(4, ...CONTOUR_KINDS.map(partClear)) + 1) : ol.points;
    const t = trimByOutline(S.scan, untangle(smoothOutline(trimLine, 4), axisBasis(S.frame.N)), S.frame.N, { margin: num('prepMargin') + 1, splitAt: S.designedFrom }); // +1 mm: gladstrijken trekt bolle delen iets naar binnen
    const df = S.designedFrom != null && t.splitIndex < t.soup.length / 9 ? t.splitIndex : null;
    // binnen de marge kan nog een los stuk sokkel of tafel liggen: alleen de kaak (grootste deel) houden
    const only = keepComponentNear(t.soup, S.landmarks.M ?? S.frame.O);
    await tick(); // v76: tussendoor de pagina laten reageren (zware scan: 1,7 s aan één stuk)
    // strakke rand: oortjes, vlinders, nul-lange randen en spleetjes weg, buitenrand vloeiend op het oppervlak
    const rim = cleanRim(only.soup);
    await tick();
    setScan(rim.soup, name, { reset: false, designedFrom: null, keepWax: true });
    lines.push(`<b>Bijsnijden</b>: prothesegebied + ${fmt(num('prepMargin'))} mm · ${int(t.report.removed)} facetten verwijderd (sokkel, wang/tong, artefacten) · ${int(t.report.clipped)} randfacetten exact gesneden`);
    await tick('Anatomie bijwerken…');
    a = runAnatomy();
  }
  // v72: rand strak: franjes (scanruis, wang/tong) weg en smalle inhammen (gat in het front) dicht
  const to = tidyOptions();
  if (to.fringe > 0 || to.notchWidth > 0) {
    await tick('Rand strak maken…');
    const r = tidyBorder(S.scan, { designedFrom: S.designedFrom ?? null, ...to, protect: partProtect(), ragged: cx.report.spots });
    await tick();
    setScan(r.soup, name, { reset: false, designedFrom: r.designedFrom, keepWax: true });
    lines.push(tidyLine(r.report));
    await tick();
    a = runAnatomy();
  }
  // v73: scan houdt vlak naast de steg op: daar aanvullen (ook als het werkstuk tot de echte scanrand loopt; zonder
  // tandvlees rond de steg kan er geen plaat overheen)
  if (includedParts().length && $('prepComplete').checked) {
    await tick(`Rand rond ${partDe(S.parts[0])} controleren…`);
    const sr = surroundParts(forKind ? [forKind] : CONTOUR_KINDS);
    if (sr) { lines.push(`<b>${S.parts[0].kind === 'steg' ? 'Rond de steg' : 'Rond het onderdeel'}</b>: ${surroundText(sr)}`); if (!sr.failed) a = runAnatomy(); }
  }
  const edgeRule = !!EDGE_IDS[forKind] && edgeMode(forKind) !== 'anatomy';
  if ($('prepComplete').checked && num('prepExtend') > 0 && edgeRule) lines.push(`<b>Aanvullen</b>: niet gedaan, de ${KIND_NAME[forKind]} loopt tot de echte scanrand (${forKind === 'lepel' ? 'Lepel' : 'Beetplaat'} → Rand)`);
  else if ($('prepComplete').checked && num('prepExtend') > 0) {
    const st = a.an.stats;
    if (st.edge > st.profiles * 0.3) {
      await tick('Rand aanvullen…');
      const ext = await extendBorderAsync(S.scan, { length: num('prepExtend'), down: contourAxis() }); // v98: korter waar hij anders omklapt
      if (ext.report.crossing) { // een enkel plekje blijft kruisen: daar eruit en opnieuw dicht
        const c = await cutCrossingsAsync(ext.soup, { designedFrom: ext.report.designedFrom }), t = tidyBorder(c.soup, { designedFrom: c.designedFrom, fringe: 0, notchWidth: 0 });
        ext.soup = t.soup; ext.report.designedFrom = t.designedFrom ?? Infinity;
      }
      setScan(ext.soup, name, { reset: false, designedFrom: Math.min(S.designedFrom ?? Infinity, ext.report.designedFrom), keepWax: true });
      a = runAnatomy(); const short = Math.round(ext.report.shorter ?? 0);
      lines.push(`<b>Aanvullen</b>: plooi op ${Math.round(st.edge / st.profiles * 100)}% van de boog niet gescand → rand ${fmt(num('prepExtend'))} mm vloeiend verlengd (paars = ontworpen, niet gescand) · verwachte plooidiepte ${fmt(proposeOutline(a.cast, a.an, 'basis').sulcus.buccal.depth)} mm${short ? ` · over ${short} mm van de rand korter, anders klapte de aanvulling om` : ''}`);
    } else lines.push('<b>Aanvullen</b>: niet nodig, de plooi is gescand');
  }
  // v89: weefselzijde van een product: dunne vinnen (beide kanten van een flapje van het product, rug aan rug) eruit en
  // het gat dichtgeritst (fins.js). Pas hier: bijsnijden, aanvullen en de referentiepunten blijven zoals zonder (eerder
  // weghalen verschoof bij de kopieprothese de referentiepunten 5 mm naar achter). Een gewone kaakscan niet: daar zijn
  // twee lagen dicht tegenover elkaar echt (tanden met een contactpunt).
  if (isTissueSide()) {
    await tick('Dunne vinnen zoeken…');
    const f = await removeFinsAsync(S.scan, { designedFrom: S.designedFrom ?? null }); // in de worker
    if (f.report.fins) setScan(f.soup, name, { reset: false, designedFrom: f.designedFrom, keepWax: true });
    lines.push(finLine(f.report));
  }
  await tick('Controle…');
  const after = analyzeScan(S.scan, { spikes: false });
  lines.push(`<b>Resultaat</b>: ${int(after.faces)} facetten · ${after.components} deel · ${after.holes} rand · ${after.nonManifold} niet-manifold · ${((performance.now() - t0) / 1000).toFixed(1).replace('.', ',')} s · scanpunten niet verschoven${S.wax?.soup === S.scan && S.wax.stats().points ? ' · was behouden' : ''}`);
  $('prepReport').innerHTML = lines.join('<br>');
  refreshScanColors(); refreshOverlay(); updateDone();
  restoreDesign(S.pendingKeep); S.pendingKeep = null;
  return after;
}
// v89: is de scan de weefselzijde van een product (zelf gehaald in Scan & mesh, of een bestand met die naam)?
function isTissueSide() { return /weefselzijde/i.test(S.scanName ?? ''); }
function finLine(rep) {
  if (!rep.fins) return '<b>Dunne vinnen</b>: geen gevonden';
  const holes = rep.filled ? ` · ${rep.filled} ${rep.filled === 1 ? 'gat' : 'gaten'} dichtgeritst (paars = ontworpen, niet gescand)` : '';
  const open = rep.open ? ` · ${rep.open} aan de scanrand open gelaten` : '';
  return `<b>Dunne vinnen</b>: ${rep.fins} ${rep.fins === 1 ? 'vin' : 'vinnen'} van het product weggehaald (${int(rep.faces)} facetten)${holes}${open}`;
}
// Direct onder een steg geen franjes weghalen (smalle strook van 1 mm rond de voetafdruk). Een bredere zone hield
// ook de losse flarden scan naast de steg (tong) over, en daarop mislukte de plaat.
function partProtect() { return S.parts.length ? partZone(S.parts.map(p => p.soup), contourAxis(), 1) : null; }
// v102: ligt een punt binnen de driehoek van de referentiepunten (tong, mondbodem, gehemelte)? Een opening daar is geen inham in de rand
function insideArch() {
  const { M, L, R } = S.landmarks ?? {}; if (!M || !L || !R || !S.frame) return null;
  const { project } = axisBasis(S.frame.N), [m, l, r] = [M, L, R].map(p => project(p)), side = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]), s = Math.sign(side(m, l, r));
  return q => { const p = project(q); return side(m, l, p) * s > 0 && side(r, m, p) * s > 0; };
}
function tidyOptions() { return { fringe: Math.max(0, num('prepFringe') || 0) / 2, notchWidth: Math.max(0, num('prepNotch') || 0), inletWidth: 2 * Math.max(0, num('prepNotch') || 0), axis: contourAxis(), inletSkip: insideArch() }; }
function tidyLine(rep) {
  const n = rep.notches.length;
  return `<b>Rand strak</b>: ${rep.fringeFaces ? `franjes weg (${int(rep.fringeFaces)} facetten)` : 'geen franjes'} · ${n ? `${n} inham${n === 1 ? '' : 'men'} dicht (${rep.notches.map(x => fmt(x.width, 1)).join(', ')} mm breed)` : 'geen inhammen'}${rep.inlets?.length ? ` · ${rep.inlets.length} brede inham${rep.inlets.length === 1 ? '' : 'men'} aangevuld (${rep.inlets.map(x => fmt(x.width, 1)).join(', ')} mm, paars = niet gescand)` : ''}${rep.holes ? ` · ${rep.holes} ga${rep.holes === 1 ? 't' : 'ten'} gedicht` : ''}`;
}
$('scanTidy').onclick = () => busy('Rand strak maken…', async () => {
  if (!S.scan) throw Error('Laad eerst een scan.');
  const to = tidyOptions();
  if (!(to.fringe > 0 || to.notchWidth > 0)) throw Error('Zet bij Scan voorbereiden de franjes of de inhammen op meer dan 0 mm.');
  const r = tidyBorder(S.scan, { designedFrom: S.designedFrom ?? null, ...to, protect: partProtect() });
  if (!r.report.fringeFaces && !r.report.notches.length && !r.report.inlets.length && !r.report.holes) return status('De rand is al strak: geen franjes of inhammen gevonden.');
  S.history.push({ soup: S.scan, aux: snapshotAux() }); noteAction('scan'); if (S.history.length > 8) S.history.shift(); S.future = [];
  const keep = keepDesign();
  setScan(r.soup, S.scanName, { reset: false, designedFrom: r.designedFrom, keepWax: true });
  status(tidyLine(r.report).replace(/<[^>]+>/g, '') + '. ↶ Terug zet het terug.');
  restoreDesign(keep);
});
$('prepRun').onclick = () => busy('Scan voorbereiden…', async () => { await prepareScan(); status('Scan voorbereid. Controleer het paarse (aangevulde) deel en ga verder met de omtrek.'); });

// ---------- 🕯 was (ondersnijdingen opvullen, bewerkbaar) ----------
let waxTool = 'add', waxStroke = null, waxQueued = null;
function ensureWax() { if (!S.scan) throw Error('Laad eerst een scan.'); if (!S.wax || S.wax.soup !== S.scan) S.wax = new WaxLayer(S.scan, contourAxis()); return S.wax; }
function showWax() {
  viewer.clearGroup('wax');
  const d = S.wax ? S.wax.displaySoup() : [];
  if (d.length) { const m = makeMesh(d, 0xf0b25a, { roughness: 0.65, opacity: 1 }); m.material.polygonOffset = true; m.material.polygonOffsetFactor = -2; m.material.polygonOffsetUnits = -2; m.name = 'was'; viewer.groups.wax.add(m); }
  applyLayers();
}
function waxChanged(final = false) {
  S.waxSoup = S.wax.stats().points ? S.wax.waxedSoup() : null;
  showWax();
  if (final) {
    const st = S.wax.stats();
    $('waxInfo').textContent = st.points ? `Was op ${int(st.points)} punten · max ${fmt(st.max, 2)} mm · gem. ${fmt(st.mean, 2)} mm. De plaat wordt op scan + was gebouwd.` : 'Geen was. De plaat ligt exact op de scan.';
    const had = CONTOUR_KINDS.filter(k => S.plates[k] || (k === 'basis' && S.plates.monoblock));
    for (const k of CONTOUR_KINDS) S.contours.invalidate(k);
    if (had.length) restoreDesign({ kinds: had }); // werkstukken op scan + was opnieuw maken in plaats van wissen
    refreshScanColors(); updateDone();
  }
}
function waxBlockout() { const w = ensureWax(); const r = w.blockout(num('waxAngle')); noteAction('wax'); waxChanged(true); return r; }
$('waxRun').onclick = () => busy('Ondersnijdingen opvullen…', async () => { const r = waxBlockout(); status(r.changed ? `Was aangebracht op ${int(r.changed)} punten (max ${fmt(r.max, 2)} mm, uitblokhoek ${fmt(num('waxAngle'))}°). Bewerk met ✋ Was bewerken.` : 'Geen ondersnijdingen gevonden langs de insteekas.'); });
$('waxClear').onclick = () => { if (!S.wax) return; S.wax.clear(); noteAction('wax'); waxChanged(true); };
$('waxUndo').onclick = () => { if (S.wax?.undo()) { waxChanged(true); status('Was teruggedraaid.'); } else status('Niets om terug te zetten in de was.'); };
$('waxRedo').onclick = () => { if (S.wax?.redo()) { waxChanged(true); status('Was hersteld.'); } else status('Niets om opnieuw te doen in de was.'); };
$('waxEdit').onclick = () => { try { ensureWax(); } catch (e) { return status(e.message, true); } setMode(S.mode === 'wax' ? 'orbit' : 'wax'); };
for (const b of document.querySelectorAll('[data-wax]')) b.onclick = () => { waxTool = b.dataset.wax; for (const x of document.querySelectorAll('[data-wax]')) x.setAttribute('aria-pressed', String(x === b)); if (S.mode !== 'wax') $('waxEdit').click(); };
function waxHit(e) { const objs = [viewer.scanMesh, ...viewer.groups.wax.children].filter(Boolean); return viewer.pick(e.clientX, e.clientY, objs); }
function waxDab(p) { S.wax.brush(waxStroke.tool, p, { radius: num('waxRadius'), strength: num('waxStrength') }); waxStroke.last = p; waxChanged(false); }
function waxDown(e) {
  const hit = waxHit(e); if (!hit || !S.wax) return;
  viewer.controls.enabled = false; S.wax.snap(); noteAction('wax');
  const tool = e.shiftKey && waxTool !== 'smooth' ? (waxTool === 'add' ? 'remove' : 'add') : waxTool;
  waxStroke = { tool, last: null }; waxDab(hit.point.toArray());
}
function waxMove(e) {
  if (!waxStroke) return;
  waxQueued = { clientX: e.clientX, clientY: e.clientY };
  requestAnimationFrame(() => { const q = waxQueued; waxQueued = null; if (!q || !waxStroke) return; const hit = waxHit(q); if (!hit) return; const p = hit.point.toArray(), l = waxStroke.last;
    if (!l || Math.hypot(p[0] - l[0], p[1] - l[1], p[2] - l[2]) >= num('waxRadius') * 0.3) waxDab(p); });
}
function waxUp() { viewer.controls.enabled = true; if (waxStroke) { waxStroke = null; waxChanged(true); } }
