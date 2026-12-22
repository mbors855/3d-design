// v92: scannen met de telefoon (bediening). De camera kijkt naar een geprint scanblad met het model erop; een lijnlaser tekent
// een lijn over het model terwijl je de schijf ronddraait. Het rekenwerk staat in meting.js en draait in een worker.
// Uitkomst: een scan in millimeters die meteen in het ontwerpprogramma opengaat. Er gaat niets naar een server.
import { tr, getLang } from '../i18n.js';
import { sheetPDF, DISC } from './blad.js';
import { Viewer } from '../viewer.js';
import { writeSTL, soupBounds } from '../stl.js';
import { putHandoff } from '../handoff.js';
import { guessJaw } from '../jawguess.js';
import { VERSION } from '../version.js';
import { saveFile, PREVIEW } from '../bewaren.js';

const $ = id => document.getElementById(id), host = $('simple'), cam = $('cam'), over = $('over'), hint = $('camHint');
const fmt = (v, d = 1) => Number(v).toLocaleString('nl-NL', { minimumFractionDigits: d, maximumFractionDigits: d });
const A = { view: 'start', stream: null, film: null, info: null, cover: null, recording: false, done: 0, result: null, jaw: null, error: '', ready: 0, scale: 1, frames: 0 };
try { const s = +localStorage.getItem('ddcad.scanblad'); if (s > 80 && s < 120) A.scale = s / 100; } catch { /* geen opslag */ }
let worker = null, waiting = false, job = 0, viewer = null, loop = 0, toastT = 0;
const toast = (t, bad = false) => { const e = $('toast'); e.textContent = t; e.classList.toggle('error', bad); e.classList.remove('hide'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.add('hide'), bad ? 7000 : 3500); };

// ---------- aanwijzingen bij het camerabeeld ----------
const WHY = {
  schijf: 'Zet de hele schijf met merktekens in beeld', wand: 'Zet de wandkaart achter de schijf, in beeld', meten: 'Houd de telefoon stil…',
  'laser-wand': 'Laat de laserlijn ook over de wandkaart lopen', 'laser-schijf': 'Laat de laserlijn over de schijf lopen', vlak: 'Houd de laser stil en recht', snel: 'Draai iets langzamer',
};
const angleOk = i => i?.ready && (i.angle === 0 || i.angle >= 14);
const WIDE = 2; // mm: is de laserlijn breder, dan worden de kam en de plooi minder scherp
function adviseText(i) { if (!i) return ['', '']; if (i.white > 236 || (i.white > 200 && /^laser|vlak/.test(i.why ?? ''))) return ['Te veel licht: doe een lamp uit of ga uit de zon', 'let']; if (i.why) return [WHY[i.why] ?? '', 'let']; if (!angleOk(i)) return ['Zet de laser verder opzij van de telefoon', 'let']; if (!i.points) return ['Laat de laserlijn over het model lopen', 'let']; if (A.view === 'klaarzetten' && i.off > 3) return ['Laat de lijn door het midden van de schijf lopen', 'let']; if (A.view === 'klaarzetten' && i.high < 45) return ['Zet de telefoon hoger: dan is de plooi te zien', 'let']; if (A.view === 'klaarzetten' && i.dist > 430) return ['Zet de telefoon dichterbij', 'let']; if (A.view === 'klaarzetten' && i.wide > WIDE) return ['Brede laserlijn: plak het venster van de laser af tot een staande spleet van 1 mm', 'let']; return [A.film ? '' : A.view === 'scannen' ? (A.recording ? 'Goed zo, draai rustig door' : 'Gepauzeerd') : 'Alles staat goed', 'ok']; }

// ---------- schermen ----------
const VIEWS = {
  start: () => `<h2>Model scannen</h2><p class="lead">Met een geprint scanblad, een lijnlaser en je telefoon.</p>
    <ul class="need"><li><span>Scanblad<small>Twee bladzijden. Print op 100%, knip uit en plak op karton.</small></span><button type="button" class="big" data-do="blad">Scanblad (PDF)</button></li>
    <li><span>Lijnlaser<small>Een waterpas- of kruislijnlaser is goed, rood of groen. Zet alleen de staande lijn aan.</small></span></li>
    <li><span>Telefoon op een standaard<small>Rechtop, ± 30 cm van het model, vrij steil van boven.</small></span></li>
    <li><span>Droog, mat model<small>Gips of geprint. Glimt het, poeder het dan dun. Geen fel licht erop.</small></span></li>
    <li><span>Testlijn op je print<small>Meet de lijn van 100 mm na. Zo klopt de maat van de scan.</small></span><label><input type="number" data-scale min="90" max="110" step="0.1" value="${(A.scale * 100).toFixed(1)}" aria-label="Testlijn op je print"> mm</label></li></ul>
    <p class="say let">Kijk nooit in de laser en richt hem niet op iemand.</p>
    <div class="links"><label data-file>Film gebruiken<input type="file" data-film accept="video/*" hidden></label><button type="button" data-do="anders">Geen laser?</button></div>
    <div class="foot"><button type="button" class="big primary" data-do="camera">Camera openen</button></div>`,
  anders: () => `<h2>Zonder laser</h2>
    <ul class="need"><li><span>Een scan-app op je telefoon<small>Scan het model met de app en bewaar het als PLY, OBJ of STL. Open dat bestand daarna in het ontwerpprogramma; de maat wordt vanzelf omgerekend naar millimeters.</small></span></li>
    <li><span>Silhouet uit een film<small>Geeft alleen de buitenvorm. Het verhemelte en de plooi ontbreken: niet bruikbaar voor een lepel, plaat of prothese.</small></span><a class="big btn" href="legacy/scanner-silhouet.html">Openen</a></li></ul>
    <a class="big primary btn" href="index.html">Naar het ontwerpprogramma</a><div class="links"><button type="button" data-do="start">Terug</button></div>`,
  klaarzetten: () => { const i = A.info; return `<h2>Zet alles klaar</h2>
    <ul class="live"><li class="${i?.disc >= 8 ? 'ok' : ''}">Schijf in beeld<output>${i?.disc ?? 0} / ${DISC.count}</output></li><li class="${i?.wall >= 4 ? 'ok' : ''}">Wandkaart in beeld<output>${i?.wall ?? 0}</output></li><li class="${i?.ready ? 'ok' : ''}">Laserlijn over schijf, model en wandkaart<output>${i?.ready && i.wide ? `${fmt(i.wide, 1)} mm` : ''}</output></li><li class="${angleOk(i) && i.points ? 'ok' : ''}">Laser schuin van opzij<output>${i?.angle ? Math.round(i.angle) + '°' : ''}</output></li><li class="${i?.ready && i.off <= 3 ? 'ok' : ''}">Lijn door het midden<output>${i?.ready ? `${fmt(i.off, 0)} mm` : ''}</output></li><li class="${i?.high >= 45 && i.dist <= 430 ? 'ok' : ''}">Telefoon hoog en dichtbij<output>${i?.high ? `${Math.round(i.high)}°, ${Math.round(i.dist / 10)} cm` : ''}</output></li></ul>
    <div class="links"><button type="button" data-do="start">Terug</button></div><div class="foot"><button type="button" class="big primary" data-do="scan" ${A.ready > 3 ? '' : 'disabled'}>Start de scan</button></div>`; },
  scannen: () => { const c = A.cover, l = Math.round((c?.l ?? 0) * 100), r = Math.round((c?.r ?? 0) * 100), lo = Math.min(l, r), hi = Math.max(l, r); return `<h2>${A.film ? 'De film wordt gelezen' : lo > 94 ? 'Mooi, je kunt stoppen' : hi > 94 ? (l > r ? 'Zet de laser nu rechts en draai nog een ronde' : 'Zet de laser nu links en draai nog een ronde') : 'Draai de schijf langzaam rond'}</h2>
    <div class="cover"><canvas id="kaart" width="234" height="234" role="img" aria-label="Bovenaanzicht van wat er al gemeten is"></canvas><p><b>${l}%</b><br>laser links<br><br><b>${r}%</b><br>laser rechts</p></div>
    <p class="hint">Ongeveer een halve minuut per ronde. Wat grijs blijft, is nog niet gemeten.</p>
    ${A.film ? '' : `<div class="two"><button type="button" class="big" data-do="pauze">${A.recording ? 'Pauze' : 'Verder'}</button><button type="button" class="big" data-do="opnieuw">Opnieuw</button></div>`}<div class="foot"><button type="button" class="big primary" data-do="klaar" ${A.frames >= 20 ? '' : 'disabled'}>Klaar</button></div>`; },
  rekenen: () => `<h2>De scan wordt uitgerekend</h2><div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(A.done * 100)}"><i style="width:${Math.round(4 + A.done * 96)}%"></i></div><p class="hint">Dit duurt meestal minder dan een minuut.</p>`,
  fout: () => `<h2>Dat lukte niet</h2><p class="say let">${A.error}</p><button type="button" class="big primary" data-do="${A.stream ? 'verder' : 'start'}">${A.stream ? 'Verder scannen' : 'Terug naar het begin'}</button>`,
  klaar: () => { const R = A.result, thin = R.gaps > 0.05; return `<div class="verdict ${thin ? 'let' : 'ok'}"><h2>${thin ? 'De scan heeft gaten' : 'De scan is klaar'}</h2><p>${thin ? 'Draai nog een ronde, met de laser aan de andere kant en de telefoon wat hoger.' : 'Bekijk hem rondom en kies de kaak.'}</p></div>
    <ul class="facts"><li>${fmt(R.size[0], 0)} × ${fmt(R.size[1], 0)} mm</li><li>${fmt(100 * (1 - R.gaps), 0)}% gemeten</li>${R.filled > 0.01 ? `<li>${fmt(100 * R.filled, 0)}% aangevuld</li>` : ''}<li>Meetruis ${fmt(R.noise, 2)} mm</li></ul>
    ${R.wide > WIDE ? `<p class="say let">De laserlijn was breed (${fmt(R.wide, 1)} mm). De kam en de plooi zijn daardoor minder scherp.</p>` : ''}
    <div class="pick" role="radiogroup">${[['upper', 'Bovenkaak'], ['lower', 'Onderkaak']].map(([k, t]) => `<button type="button" role="radio" data-jaw="${k}" aria-checked="${A.jaw === k}">${t}</button>`).join('')}</div>
    <p class="hint">Bedoeld voor een individuele lepel. Gebruik voor een beetplaat of prothese een labscanner, tot je zelf hebt gemeten hoe nauwkeurig jouw opstelling is.</p>
    ${thin && A.stream ? `<div class="two"><button type="button" class="big" data-do="stl">STL bewaren</button><button type="button" class="big" data-do="ontwerp" ${A.jaw ? '' : 'disabled'}>Toch ontwerpen</button></div>` : `<div class="two">${A.stream ? '<button type="button" class="big" data-do="verder">Nog een ronde</button>' : ''}<button type="button" class="big" data-do="stl">STL bewaren</button></div>`}<div class="links"><button type="button" data-do="opnieuw">Opnieuw beginnen</button></div>
    <div class="foot">${thin && A.stream ? '<button type="button" class="big primary" data-do="verder">Nog een ronde</button>' : `<button type="button" class="big primary" data-do="ontwerp" ${A.jaw ? '' : 'disabled'}>Lepel ontwerpen</button>`}</div>`; },
};
function show(v = A.view) {
  const same = v === A.view; A.view = v; const top = same ? host.scrollTop : 0; host.innerHTML = VIEWS[v](); host.dataset.view = v; document.body.dataset.simple = v; host.scrollTop = top;
  const live = ['klaarzetten', 'scannen'].includes(v) || (v === 'rekenen' && A.stream); $('camBox').classList.toggle('hide', !live); $('viewport').classList.toggle('hide', v !== 'klaar'); $('setup').classList.toggle('hide', live || v === 'klaar'); if (v === 'scannen') drawMap();
}

// ---------- worker ----------
function boot() {
  if (worker) return; worker = new Worker(new URL(`./werker.js?v=${VERSION}`, import.meta.url), { type: 'module' });
  worker.onmessage = e => {
    const m = e.data;
    if (m.type === 'info') { waiting = false; A.info = m; A.frames = m.frames; A.ms = A.ms ? A.ms * 0.9 + m.ms * 0.1 : m.ms; if (m.coverage) A.cover = m.coverage; A.ready = angleOk(m) && m.points && !m.why ? A.ready + 1 : 0; draw(m); if (A.view === 'klaarzetten') dim(m.white); if (A.view === 'klaarzetten') patch(); else if (A.view === 'scannen' && m.coverage) show(); A.next?.(); }
    else if (m.type === 'progress') { A.done = m.v; if (A.view === 'rekenen') show(); }
    else if (m.type === 'built') finish(m);
    else if (m.type === 'error') { waiting = false; if (m.during === 'build') { const known = /^(Te|Er zijn te) weinig /.test(m.message); if (!known) console.error(m.message); A.error = known ? m.message : 'Er ging iets mis bij het rekenen. Probeer het nog eens.'; show('fout'); } else { console.error(m.message); A.next?.(); } }
  };
  worker.onerror = e => { waiting = false; A.error = 'De rekenmodule kon niet starten. Ververs de pagina.'; console.error(e.message); show('fout'); };
}
// alleen bijwerken wat verandert: de knop onder je vinger blijft dezelfde
let patchT = 0; function patch() { const now = performance.now(); if (now - patchT < 250) return; patchT = now; show(); }
const grabber = document.createElement('canvas'), gctx = grabber.getContext('2d', { willReadFrequently: true });
function grab(record, t) {
  const vw = cam.videoWidth, vh = cam.videoHeight; if (!vw || waiting) return false; const k = Math.min(1, 1920 / Math.max(vw, vh)), w = Math.round(vw * k), h = Math.round(vh * k);
  if (grabber.width !== w || grabber.height !== h) { grabber.width = w; grabber.height = h; } gctx.drawImage(cam, 0, 0, w, h); const d = gctx.getImageData(0, 0, w, h).data; waiting = true; worker.postMessage({ type: 'frame', buf: d.buffer, w, h, record, t }, [d.buffer]); return true;
}
function draw(m) {
  if (over.width !== grabber.width || over.height !== grabber.height) { over.width = grabber.width; over.height = grabber.height; } const g = over.getContext('2d'); g.clearRect(0, 0, over.width, over.height); const u = over.width / 700;
  g.lineWidth = 2.2 * u; g.strokeStyle = '#46c8d5'; g.beginPath(); for (const q of m.quads ?? []) { q.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); } g.stroke();
  if (m.line) { g.fillStyle = m.ready ? '#7fe0a0' : '#ffd166'; for (let i = 0; i < m.line.length; i += 2) g.fillRect(m.line[i] - u, m.line[i + 1] - u, 2 * u, 2 * u); }
  const [t, c] = adviseText(m); if (hint.dataset.t !== t) { hint.dataset.t = t; hint.textContent = t; } hint.className = c;
}
function drawMap() { // bovenaanzicht: hoogte als helderheid, ring = welke hoeken al gedaan zijn (buiten links, binnen rechts)
  const c = $('kaart'); if (!c) return; const g = c.getContext('2d'), R = 117; g.clearRect(0, 0, 234, 234); g.fillStyle = '#22384a'; g.beginPath(); g.arc(R, R, 92, 0, 7); g.fill(); const C = A.cover; if (!C) return;
  let hi = 5; for (const v of C.map) if (v > hi) hi = v; const s = 92 / (C.size / 2); for (let j = 0; j < C.size; j++) for (let i = 0; i < C.size; i++) { const v = C.map[j * C.size + i]; if (v < 0) continue; const q = Math.max(0.25, v / hi); g.fillStyle = `rgb(${Math.round(60 + 170 * q)},${Math.round(150 + 90 * q)},${Math.round(150 + 60 * q)})`; g.fillRect(R + (i - C.size / 2) * s, R - (j - C.size / 2 + 1) * s, s + 0.6, s + 0.6); }
  g.lineWidth = 8; for (const [list, r, col] of [[C.left, 111, '#46c8d5'], [C.right, 101, '#7fe0a0']]) for (let k = 0; k < 36; k++) { g.strokeStyle = list[k] ? col : '#2a4355'; g.beginPath(); g.arc(R, R, r, (k + 0.06) * Math.PI / 18, (k + 0.94) * Math.PI / 18); g.stroke(); }
}

// ---------- camera en film ----------
// Op wit papier verdwijnt de laserlijn als het beeld te licht is. Kan het toestel de belichting regelen (Android), dan zet het
// programma die bij het klaarzetten zelf lager, tot het papier lichtgrijs is. Anders zegt de aanwijzing het.
function exposure(track) { try { const c = track.getCapabilities?.().exposureCompensation, now = track.getSettings?.().exposureCompensation ?? 0; return c && c.max > c.min ? { track, min: Math.max(c.min, -3), step: Math.max(c.step || 0, 0.4), now, at: 0 } : null; } catch { return null; } }
function dim(white) {
  const X = A.dim, t = performance.now(); if (!X || !white || t - X.at < 1200) return; const go = white > 195 ? X.now - X.step : white < 115 && X.now < 0 ? Math.min(0, X.now + X.step) : X.now; if (go === X.now || go < X.min) return;
  X.at = t; X.now = go; X.track.applyConstraints({ advanced: [{ exposureCompensation: go }] }).catch(() => { A.dim = null; });
}
async function openCamera() {
  boot(); worker.postMessage({ type: 'reset' }); Object.assign(A, { info: null, cover: null, ready: 0, frames: 0, film: null, recording: false, jaw: null }); job++;
  if (PREVIEW) { A.error = 'In deze voorbeeldweergave kan de camera niet aan. Neem een film op met de camera-app en kies daarna Film gebruiken.'; return show('fout'); }
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) { A.error = 'De camera werkt hier niet. Open deze pagina in Safari of Chrome via https, of kies Film gebruiken.'; return show('fout'); }
  try {
    const want = { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } };
    A.stream = await navigator.mediaDevices.getUserMedia({ video: want, audio: false }).catch(e => { if (e.name === 'OverconstrainedError') return navigator.mediaDevices.getUserMedia({ video: true, audio: false }); throw e; });
    cam.srcObject = A.stream; A.dim = exposure(A.stream.getVideoTracks()[0]); await cam.play(); navigator.wakeLock?.request('screen').catch(() => {}); show('klaarzetten'); const id = ++loop, next = () => { if (id !== loop) return; if (!document.hidden && A.view !== 'rekenen' && A.view !== 'klaar') grab(A.view === 'scannen' && A.recording, performance.now()); if (cam.requestVideoFrameCallback) cam.requestVideoFrameCallback(next); else requestAnimationFrame(next); }; next();
  } catch (e) { stopCamera(); A.error = e.name === 'NotAllowedError' ? 'De camera is niet toegestaan. Sta hem toe bij de instellingen van deze website en probeer het opnieuw.' : 'De camera ging niet open. Sluit andere apps die de camera gebruiken en probeer het opnieuw.'; show('fout'); }
}
function stopCamera() { loop++; A.stream?.getTracks().forEach(t => t.stop()); A.stream = null; cam.srcObject = null; }
async function openFilm(file) {
  boot(); stopCamera(); worker.postMessage({ type: 'reset' }); Object.assign(A, { info: null, cover: null, frames: 0, film: file.name, recording: true, jaw: null }); const mine = ++job, url = URL.createObjectURL(file); cam.src = url; cam.load();
  try {
    await new Promise((ok, no) => { cam.onloadeddata = ok; cam.onerror = () => no(Error('Deze film is niet te lezen. Kies een MP4 of MOV.')); setTimeout(() => no(Error('De film laden duurt te lang.')), 20000); }); show('scannen'); $('camBox').classList.remove('hide');
    const D = cam.duration, seek = t => new Promise(r => { const f = () => { cam.removeEventListener('seeked', f); r(); }; cam.addEventListener('seeked', f); cam.currentTime = Math.min(D - 0.01, t); setTimeout(f, 4000); }), one = async (t, rec) => { await seek(t); await new Promise(r => { A.next = r; if (!grab(rec, t * 1000)) r(); }); A.next = null; };
    for (let i = 0; i < 12; i++) await one(D * (i + 0.5) / 12, false); // eerst de camera leren kennen, verspreid over de film
    if (!await playFilm(seek)) { const st = Math.max(1 / 15, D / 1500); for (let t = 0; t < D && A.film; t += st) await one(t, true); } // afspelen mag niet (energiebesparing): beeld voor beeld
    if (A.film && mine === job) build();
  } catch (e) { A.error = e.message; show('fout'); } finally { URL.revokeObjectURL(url); }
}
// De film afspelen en elk beeld meenemen dat de rekenmodule aankan; hoe sneller het toestel rekent, hoe sneller de film loopt.
async function playFilm(seek) {
  if (!cam.requestVideoFrameCallback) return false; await seek(0); const id = ++loop;
  return new Promise(ok => {
    const stop = v => { cam.onended = null; cam.pause(); ok(v); }, next = (_, meta) => { if (id !== loop || !A.film) return stop(true); grab(true, meta.mediaTime * 1000); cam.playbackRate = Math.max(0.25, Math.min(2, 90 / (A.ms || 90))); cam.requestVideoFrameCallback(next); };
    cam.onended = () => stop(true); cam.requestVideoFrameCallback(next); cam.play().catch(() => stop(false));
  });
}
function build() { job++; if (A.film) { loop++; cam.pause(); } A.recording = false; A.done = 0; show('rekenen'); worker.postMessage({ type: 'build', scale: A.scale }); }
function finish(m) {
  const b = soupBounds(m.soup), size = b.size ?? b.max.map((v, i) => v - b.min[i]); let g = null; try { g = guessJaw(m.soup); } catch { /* dan kiest de gebruiker */ } A.jaw = g && g.sure >= 0.5 ? g.jaw : A.jaw; A.result = { ...m, size: [Math.max(size[0], size[1]), Math.min(size[0], size[1])] }; A.film = null; show('klaar');
  viewer ??= new Viewer($('viewport')); viewer.resize(); viewer.setScan(m.soup); viewer.fit();
}
const fileName = () => `scan_${A.jaw === 'lower' ? 'onderkaak' : 'bovenkaak'}.stl`;
const save = (data, name, type) => saveFile(data, name, type).catch(e => { toast(`Downloaden lukt hier niet (${e?.code ?? e}).`, true); return null; });

const DO = {
  blad: () => save(sheetPDF(t => tr(t, getLang())), 'scanblad.pdf', 'application/pdf').then(ok => { if (ok) toast('Print beide bladzijden op 100%.'); }),
  anders: () => show('anders'), start: () => { stopCamera(); show('start'); }, camera: openCamera,
  scan: () => { A.recording = true; show('scannen'); }, pauze: () => { A.recording = !A.recording; show(); }, klaar: build,
  verder: () => { A.recording = true; show('scannen'); },
  opnieuw: () => { job++; A.film = null; A.result = null; A.jaw = null; if (A.stream) { worker.postMessage({ type: 'reset' }); Object.assign(A, { cover: null, frames: 0, ready: 0, recording: false, info: null }); show('klaarzetten'); } else show('start'); },
  stl: async () => { const buf = writeSTL(A.result.soup, 'Lijnscan'), f = new File([buf], fileName(), { type: 'model/stl' }); if (!PREVIEW && navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f], title: fileName() }); return; } catch (e) { if (e.name === 'AbortError') return; } } save(buf, fileName(), 'model/stl'); },
  ontwerp: async () => { await putHandoff({ name: fileName(), buffer: writeSTL(A.result.soup, 'Lijnscan'), jaw: A.jaw === 'lower' ? 'ok' : 'bk', product: 'lepel' }); stopCamera(); location.href = 'index.html?handoff&eenvoudig'; },
};
host.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled) return; if (b.dataset.do) DO[b.dataset.do]?.(); else if (b.dataset.jaw) { A.jaw = b.dataset.jaw; show(); } });
host.addEventListener('change', e => { const t = e.target; if ('scale' in t.dataset) { const v = +t.value; if (v > 80 && v < 120) { A.scale = v / 100; try { localStorage.setItem('ddcad.scanblad', String(v)); } catch { /* geen opslag */ } } else toast('Vul de lengte in die je meet, tussen 80 en 120 mm.', true); } else if ('film' in t.dataset && t.files?.[0]) { const f = t.files[0]; t.value = ''; openFilm(f); } });
addEventListener('pagehide', stopCamera);
window.ddscan = A; show('start');
