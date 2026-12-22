// v92: scannen met de telefoon (bediening). De camera kijkt naar een geprint scanblad met het model erop; een lijnlaser tekent
// een lijn over het model terwijl je de schijf ronddraait. Het rekenwerk staat in meting.js en draait in een worker.
// v95: of zonder laser: een gewone film rond het model (film.js, filmwerker.js). Met het scanblad in beeld komt de maat vanzelf,
// anders vult de gebruiker één afstand in.
// Uitkomst: een scan in millimeters die meteen in het ontwerpprogramma opengaat. Er gaat niets naar een server.
import { tr, getLang } from '../i18n.js';
import { sheetPDF, DISC } from './blad.js';
import { Viewer, makeFatLine, makeRoundDots } from '../viewer.js';
import { writeSTL, soupBounds } from '../stl.js';
import { putHandoff } from '../handoff.js';
import { guessJaw } from '../jawguess.js';
import { VERSION } from '../version.js';
import { saveFile, PREVIEW } from '../bewaren.js';

const $ = id => document.getElementById(id), host = $('simple'), cam = $('cam'), over = $('over'), hint = $('camHint');
const fmt = (v, d = 1) => Number(v).toLocaleString('nl-NL', { minimumFractionDigits: d, maximumFractionDigits: d });
const A = { view: 'start', stream: null, film: null, info: null, cover: null, recording: false, done: 0, result: null, jaw: null, error: '', ready: 0, scale: 1, frames: 0, mode: 'laser', fs: null, maat: { pts: [], d: 0, mm: null } };
try { const s = +localStorage.getItem('ddcad.scanblad'); if (s > 80 && s < 120) A.scale = s / 100; } catch { /* geen opslag */ }
let worker = null, waiting = false, job = 0, viewer = null, loop = 0, toastT = 0;
const toast = (t, bad = false) => { const e = $('toast'); e.textContent = t; e.classList.toggle('error', bad); e.classList.remove('hide'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.add('hide'), bad ? 7000 : 3500); };

// ---------- aanwijzingen bij het camerabeeld ----------
const WHY = {
  schijf: 'Zet de hele schijf met merktekens in beeld', wand: 'Zet de wandkaart achter de schijf, in beeld', meten: 'Houd de telefoon stil…',
  'laser-wand': 'Laat de laserlijn ook over de wandkaart lopen', 'laser-schijf': 'Laat de laserlijn over de schijf lopen', vlak: 'Houd de laser stil en recht', snel: 'Draai iets langzamer',
};
const angleOk = i => i?.ready && (i.angle === 0 || i.angle >= 14);
// v96: de film wordt gekeurd vóór het rekenen (keuring.js): [wat er mis is, wat je eraan doet]
const KEUR = {
  kort: ['Er staan te weinig verschillende beelden in de film.', 'Film 15 tot 30 seconden en loop rustig helemaal om het model heen.'],
  glad: ['Er is te weinig tekening op het model.', 'Spuit van ± 40 cm afstand een wolkje occlusiespray op het model, of zet met een potlood veel kleine stippen.'],
  wit: ['Het model is te licht: delen zijn helemaal wit.', 'Zet de lamp verder weg. Of houd in de camera-app je vinger op het model en schuif de helderheid omlaag.'],
  donker: ['Het model is te donker.', 'Zet het model bij het raam of onder een lamp die stilstaat.'],
  wazig: ['Veel beelden zijn bewogen.', 'Loop langzamer en houd de telefoon met twee handen vast.'],
  klein: ['Het model is klein in beeld.', 'Ga dichterbij, tot ± 20 cm.'],
  rond: ['Je bent niet helemaal om het model heen gegaan.', 'Loop een hele ronde, dan komt elke kant in beeld.'],
};
const keurTips = k => k.punten.map(p => KEUR[p]).filter(Boolean).map(([a, b]) => `<li><b>${a}</b><br>${b}</li>`).join('');
const WIDE = 2; // mm: is de laserlijn breder, dan worden de kam en de plooi minder scherp
function adviseText(i) { if (!i) return ['', '']; if (i.white > 236 || (i.white > 200 && /^laser|vlak/.test(i.why ?? ''))) return ['Te veel licht: doe een lamp uit of ga uit de zon', 'let']; if (i.why) return [WHY[i.why] ?? '', 'let']; if (!angleOk(i)) return ['Zet de laser verder opzij van de telefoon', 'let']; if (!i.points) return ['Laat de laserlijn over het model lopen', 'let']; if (A.view === 'klaarzetten' && i.off > 3) return ['Laat de lijn door het midden van de schijf lopen', 'let']; if (A.view === 'klaarzetten' && i.high < 45) return ['Zet de telefoon hoger: dan is de plooi te zien', 'let']; if (A.view === 'klaarzetten' && i.dist > 430) return ['Zet de telefoon dichterbij', 'let']; if (A.view === 'klaarzetten' && i.wide > WIDE) return ['Brede laserlijn: plak het venster van de laser af tot een staande spleet van 1 mm', 'let']; return [A.film ? '' : A.view === 'scannen' ? (A.recording ? 'Goed zo, draai rustig door' : 'Gepauzeerd') : 'Alles staat goed', 'ok']; }

// ---------- schermen ----------
const VIEWS = {
  start: () => `<h2>Model scannen</h2><p class="lead">Kies hoe je scant.</p>
    <div class="kies"><button type="button" class="big primary" data-do="film"><span>Alleen met je telefoon<small>Film rustig rond het model. Met het scanblad eronder klopt meteen de maat.</small></span></button>
    <button type="button" class="big" data-do="laser"><span>Met een lijnlaser<small>Ook voor een glad, wit model. De telefoon staat op een standaard.</small></span></button></div>
    <div class="links"><button type="button" data-do="anders">Andere manieren</button></div>`,
  laser: () => `<h2>Scannen met een lijnlaser</h2><p class="lead">Met een geprint scanblad, een lijnlaser en je telefoon.</p>
    <ul class="need"><li><span>Scanblad<small>Twee bladzijden. Print op 100%, knip uit en plak op karton.</small></span><button type="button" class="big" data-do="blad">Scanblad (PDF)</button></li>
    <li><span>Lijnlaser<small>Een waterpas- of kruislijnlaser is goed, rood of groen. Zet alleen de staande lijn aan.</small></span></li>
    <li><span>Telefoon op een standaard<small>Rechtop, ± 30 cm van het model, vrij steil van boven.</small></span></li>
    <li><span>Droog, mat model<small>Gips of geprint. Glimt het, poeder het dan dun. Geen fel licht erop.</small></span></li>
    <li><span>Testlijn op je print<small>Meet de lijn van 100 mm na. Zo klopt de maat van de scan.</small></span><label><input type="number" data-scale min="90" max="110" step="0.1" value="${(A.scale * 100).toFixed(1)}" aria-label="Testlijn op je print"> mm</label></li></ul>
    <p class="say let">Kijk nooit in de laser en richt hem niet op iemand.</p>
    <div class="links"><label data-file>Film gebruiken<input type="file" data-film accept="video/*" hidden></label><button type="button" data-do="start">Terug</button></div>
    <div class="foot"><button type="button" class="big primary" data-do="camera">Camera openen</button></div>`,
  film: () => `<h2>Scannen met een film</h2><p class="lead">Zo wordt de scan het beste.</p>
    <ul class="need"><li><span>Scanblad<small>Alleen bladzijde 1, de schijf. Zet het model in het midden: dan klopt de maat vanzelf. Zonder blad kan ook; je vult dan één afstand in.</small></span><button type="button" class="big" data-do="blad">Scanblad (PDF)</button></li>
    <li><span>Tekening op het model<small>Wit gips is vaak te glad. Spuit van ± 40 cm afstand een wolkje occlusiespray, of zet met een potlood veel kleine stippen.</small></span></li>
    <li><span>Stil licht<small>Lamp van de telefoon uit. Zet het model bij het raam of onder een lamp.</small></span></li>
    <li><span>Filmen<small>15 tot 30 seconden. Loop langzaam een of twee rondes om het model, telefoon schuin van boven, ± 20 cm ervan af. Het hele model blijft in beeld.</small></span></li>
    <li><span>Testlijn op je print<small>Meet de lijn van 100 mm na. Zo klopt de maat van de scan.</small></span><label><input type="number" data-scale min="90" max="110" step="0.1" value="${(A.scale * 100).toFixed(1)}" aria-label="Testlijn op je print"> mm</label></li></ul>
    <div class="links"><button type="button" data-do="start">Terug</button></div>
    <div class="foot two"><label class="big btn" data-file>Film kiezen<input type="file" data-film2 accept="video/*" hidden></label><label class="big btn primary" data-file>Film maken<input type="file" data-film2 accept="video/*" capture="environment" hidden></label></div>`,
  lezen: () => { const f = A.fs ?? {}; return `<h2>De film wordt gelezen</h2><div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(100 * (f.part ?? 0))}"><i style="width:${Math.round(4 + 96 * (f.part ?? 0))}%"></i></div>
    <ul class="facts"><li>${f.keys ?? 0} scherpe beelden bewaard</li>${f.sheet ? '<li>Scanblad in beeld</li>' : ''}</ul><p class="hint">Het programma kiest zelf de scherpe beelden. Daarna rekent het ± een minuut.</p><div class="links"><button type="button" data-do="film">Stoppen</button></div>`; },
  keuring: () => { const k = A.fs.keur; return `<div class="verdict let"><h2>Deze film wordt geen goede scan</h2><p>Film liever nog een keer. Dat scheelt je het rekenen.</p></div>
    <ul class="tips">${keurTips(k)}</ul>
    ${k.punten.includes('kort') ? '' : '<div class="links"><button type="button" data-do="toch">Toch uitrekenen</button></div>'}<div class="foot two"><label class="big btn" data-file>Film kiezen<input type="file" data-film2 accept="video/*" hidden></label><label class="big btn primary" data-file>Film maken<input type="file" data-film2 accept="video/*" capture="environment" hidden></label></div>`; },
  anders: () => `<h2>Andere manieren</h2>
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
  rekenen: () => { if (A.mode !== 'film') return `<h2>De scan wordt uitgerekend</h2><div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(A.done * 100)}"><i style="width:${Math.round(4 + A.done * 96)}%"></i></div><p class="hint">Dit duurt meestal minder dan een minuut.</p>`;
    const f = A.fs, at = ['standen', 'diepte', 'net'].indexOf(f.stage), done = at < 0 ? 0 : [0.05, 0.35, 0.9][at] + [0.3, 0.55, 0.1][at] * (f.v ?? 0), row = (k, t, out) => `<li class="${at > k ? 'ok' : ''}">${t}<output>${out}</output></li>`;
    return `<h2>De scan wordt uitgerekend</h2><ul class="live">${row(-1, 'Scherpe beelden gekozen', f.keys)}${f.keur ? row(-1, 'Film gekeurd', f.keur.oordeel === 'goed' ? 'goed' : 'kan beter') : ''}${row(0, 'Camerastanden', at > 0 ? (f.r?.sheet ? 'met scanblad' : 'zonder scanblad') : '')}${row(1, 'Diepte per beeld', at === 1 ? `${f.maps ?? 0} / ${f.jobs ?? 0}` : '')}${row(2, 'Oppervlak', '')}</ul>
    <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(done * 100)}"><i style="width:${Math.round(4 + done * 96)}%"></i></div><p class="hint">Dit duurt ± een minuut. Laat het scherm aan.</p>${f.keur?.punten.length && f.stage !== 'net' ? `<p class="hint">Voor een volgende film:</p><ul class="tips">${keurTips(f.keur)}</ul>` : ''}`; },
  fout: () => A.mode === 'film' ? `<h2>Dat lukte niet</h2><p class="say let">${A.error}</p><ul class="tips"><li>Meer tekening op het model: occlusiespray van ± 40 cm, of veel potloodstippen.</li><li>Stil licht, de lamp van de telefoon uit.</li><li>Langzaam bewegen, 15 tot 30 seconden, het hele model in beeld.</li></ul><button type="button" class="big primary" data-do="film">Nog een film</button>` : `<h2>Dat lukte niet</h2><p class="say let">${A.error}</p><button type="button" class="big primary" data-do="${A.stream ? 'verder' : 'start'}">${A.stream ? 'Verder scannen' : 'Terug naar het begin'}</button>`,
  filmklaar: () => { const R = A.result, M = A.maat;
    if (!R.metric) return `<div class="verdict let"><h2>Klaar, nog zonder maat</h2><p>Er stond geen scanblad in beeld. Tik in de scan twee punten aan waarvan je de afstand weet, en vul die afstand in.</p></div>
    <ul class="facts"><li>${R.table ? 'Tafel weggelaten' : 'Alles wat in beeld was'}</li><li>${fmt(R.tris / 1000, 0)} duizend driehoeken</li></ul>
    <p class="say ${M.pts.length === 2 ? 'ok' : 'let'}">${M.pts.length === 0 ? 'Tik het eerste punt aan' : M.pts.length === 1 ? 'Tik het tweede punt aan' : `Afstand in de scan: ${fmt(M.d, 1)}`}</p><label class="mm">Echte afstand<input type="number" data-mm min="1" max="400" step="0.1" value="${M.mm ?? ''}" aria-label="Echte afstand"> mm</label>
    <div class="two"><button type="button" class="big" data-do="stl">STL bewaren</button><button type="button" class="big" data-do="film">Nog een film</button></div><div class="foot"><button type="button" class="big primary" data-do="maat" ${M.pts.length === 2 && M.mm > 0 ? '' : 'disabled'}>Maat zetten</button></div>`;
    const thin = R.gaps > 0.05; return `<div class="verdict ${thin ? 'let' : 'ok'}"><h2>${thin ? 'De scan heeft gaten' : 'De scan is klaar'}</h2><p>${thin ? 'Film nog een keer: ook wat lager langs de zijkanten, en met meer tekening op het model.' : 'Bekijk hem rondom en kies de kaak.'}</p></div>
    <ul class="facts"><li>${fmt(R.size[0], 0)} × ${fmt(R.size[1], 0)} mm</li>${R.gaps != null ? `<li>${fmt(100 * (1 - R.gaps), 0)}% gemeten</li>` : ''}${R.filled > 0.01 ? `<li>${fmt(100 * R.filled, 0)}% aangevuld</li>` : ''}<li>Meetruis ${fmt(R.noise, 2)} mm</li><li>${R.scaled ? 'Maat zelf ingevuld' : `Maat van het scanblad (± ${fmt(Math.max(0.01, R.onSheet?.med ?? 0), 2)} mm)`}</li></ul>
    <div class="pick" role="radiogroup">${[['upper', 'Bovenkaak'], ['lower', 'Onderkaak']].map(([k, t]) => `<button type="button" role="radio" data-jaw="${k}" aria-checked="${A.jaw === k}">${t}</button>`).join('')}</div>
    <p class="hint">Bedoeld voor een individuele lepel. Gebruik voor een beetplaat of prothese een labscanner, tot je zelf hebt gemeten hoe nauwkeurig jouw opstelling is.</p>
    <div class="two"><button type="button" class="big" data-do="film">Nog een film</button><button type="button" class="big" data-do="stl">STL bewaren</button></div><div class="foot"><button type="button" class="big primary" data-do="ontwerp" ${A.jaw ? '' : 'disabled'}>Lepel ontwerpen</button></div>`; },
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
  const film = A.mode === 'film' || v === 'start', live = ['klaarzetten', 'scannen', 'lezen', 'keuring'].includes(v) || (v === 'rekenen' && (A.stream || (film && cam.src))), done = v === 'klaar' || v === 'filmklaar'; $('camBox').classList.toggle('hide', !live); $('viewport').classList.toggle('hide', !done); $('setup').classList.toggle('hide', live || done || film); $('setupFilm').classList.toggle('hide', live || done || !film); // v95: de film blijft staan terwijl er gerekend wordt if (v === 'scannen') drawMap();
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
// ---------- v95: film zonder laser ----------
// Eén rekenthread leest de film en rekent de camerastanden; voor de dieptebeelden komen er hulpthreads bij (zoveel als het
// toestel kernen heeft, hooguit drie), daarna maakt de eerste thread het net.
const FW = { run: 0, main: null, help: [], jobs: [], maps: [], total: 0, cur: new Map(), free: () => {}, ms: 80, lock: null, last: null };
const filmWorker = () => new Worker(new URL(`./filmwerker.js?v=${VERSION}`, import.meta.url), { type: 'module' });
function stopFilm() { FW.run++; for (const w of [FW.main, ...FW.help]) w?.terminate(); Object.assign(FW, { main: null, help: [], jobs: [], maps: [], total: 0 }); FW.cur.clear(); loop++; if (FW.url) { cam.pause(); cam.removeAttribute('src'); cam.load(); URL.revokeObjectURL(FW.url); FW.url = null; } FW.lock?.release?.().catch(() => {}); FW.lock = null; }
const sleep = t => new Promise(r => setTimeout(r, t)), seekTo = t => new Promise(r => { const f = () => { cam.removeEventListener('seeked', f); r(); }; cam.addEventListener('seeked', f); cam.currentTime = t; setTimeout(f, 4000); });
function frameOf() { const vw = cam.videoWidth, vh = cam.videoHeight; if (!vw) return null; const k = Math.min(1, 1920 / Math.max(vw, vh)), w = Math.round(vw * k), h = Math.round(vh * k); if (grabber.width !== w || grabber.height !== h) { grabber.width = w; grabber.height = h; } gctx.drawImage(cam, 0, 0, w, h); return { d: gctx.getImageData(0, 0, w, h).data, w, h }; }
function filmFail(text) { const known = /^(Te weinig|Te veel|De film|Deze film|Er is te weinig)/.test(text); if (!known) console.error(text); A.error = known ? text : 'Er ging iets mis bij het rekenen. Probeer het nog eens, eventueel met een kortere film.'; stopFilm(); show('fout'); }
async function readFilm(file) {
  stopCamera(); stopFilm(); job++; const run = FW.run; A.mode = 'film'; A.result = null; A.jaw = null; A.maat = { pts: [], d: 0, mm: null }; A.fs = { stage: 'lezen', keys: 0, part: 0, sheet: false };
  const W = FW.main = filmWorker(); let busy = false; FW.ms = 80; W.onmessage = e => filmMsg(e.data, W, run); W.onerror = e => { console.error(e.message); filmFail('De rekenmodule kon niet starten. Ververs de pagina.'); };
  FW.free = () => { busy = false; }; FW.pace = 1; const url = FW.url = URL.createObjectURL(file); A.film = file.name; cam.srcObject = null; cam.muted = true; cam.src = url; cam.load(); show('lezen'); navigator.wakeLock?.request('screen').then(l => { FW.lock = l; }).catch(() => {});
  try {
    await new Promise((ok, no) => { cam.onloadeddata = ok; cam.onerror = () => no(Error('Deze film is niet te lezen. Kies een MP4 of MOV.')); setTimeout(() => no(Error('De film laden duurt te lang.')), 20000); });
    const D = cam.duration; if (!(D > 3)) throw Error('De film is te kort. Film 15 tot 30 seconden rond het model.');
    const send = t => { if (busy || run !== FW.run) return false; const f = frameOf(); if (!f) return false; busy = true; W.postMessage({ type: 'frame', buf: f.d.buffer, w: f.w, h: f.h, t }, [f.d.buffer]); A.fs.part = Math.min(1, t / D); return true; };
    // afspelen en elk beeld meenemen dat de rekenthread aankan; rekent die traag, dan loopt de film langzamer
    const played = await new Promise(ok => { if (!cam.requestVideoFrameCallback) return ok(false); const id = ++loop, stop = v => { cam.onended = null; cam.pause(); ok(v); }, next = (_, meta) => { if (id !== loop || run !== FW.run) return stop(true); send(meta.mediaTime); cam.playbackRate = Math.max(0.2, Math.min(2, 100 / FW.ms * FW.pace)); cam.requestVideoFrameCallback(next); }; cam.currentTime = 0; cam.onended = () => stop(true); cam.requestVideoFrameCallback(next); cam.play().catch(() => stop(false)); });
    if (!played) { const st = Math.max(1 / 12, D / 400); for (let t = 0; t < D && run === FW.run; t += st) { await seekTo(t); while (busy && run === FW.run) await sleep(10); send(t); } } // afspelen mag niet (energiebesparing): beeld voor beeld
    while (busy && run === FW.run) await sleep(20); if (run !== FW.run) return;
    A.fs.part = 1; if (A.view === 'lezen') patch(); W.postMessage({ type: 'keur' }); // daarna filmMsg → 'gekeurd'
  } catch (e) { if (run === FW.run) filmFail(e.message); } // de film blijft in beeld tot er een nieuwe komt (stopFilm ruimt hem op)
}
const give = w => { const j = FW.jobs.shift(); if (j) { FW.cur.set(w, j); w.postMessage({ type: 'job', ...j }); } else FW.cur.delete(w); };
function spread(jobs, share, run) {
  FW.jobs = jobs.slice(); FW.total = jobs.length; FW.maps = []; const n = Math.max(0, Math.min(3, (navigator.hardwareConcurrency || 2) - 1));
  for (let i = 0; i < n; i++) { let w; try { w = filmWorker(); } catch { break; } w.onmessage = e => filmMsg(e.data, w, run); w.onerror = () => { const j = FW.cur.get(w); if (j) FW.jobs.unshift(j); FW.cur.delete(w); FW.help = FW.help.filter(x => x !== w); w.terminate(); if (!FW.cur.has(FW.main)) give(FW.main); }; w.postMessage({ type: 'help', ...share }); FW.help.push(w); }
  for (const w of [FW.main, ...FW.help]) give(w);
}
const solveFilm = () => { A.fs.stage = 'standen'; A.fs.v = 0; show('rekenen'); FW.main.postMessage({ type: 'solve', scale: A.scale }); };
// (grote stappen tussen twee gelezen beelden: de film loopt langzamer, FW.pace)
function filmMsg(m, W, run) {
  if (run !== FW.run) return; const f = A.fs;
  if (m.type === 'info') { FW.free(); FW.ms = 0.8 * FW.ms + 0.2 * m.ms; if (m.far != null) FW.pace = Math.max(0.15, Math.min(1.5, FW.pace * Math.max(0.6, Math.min(1.25, 0.45 / Math.max(0.05, m.far))))); f.keys = m.keys; f.sheet ||= m.sheet >= 3; if (A.view === 'lezen') patch(); }
  else if (m.type === 'gekeurd') { f.keur = m.keur; if (m.keur?.oordeel === 'slecht') show('keuring'); else solveFilm(); }
  else if (m.type === 'progress') { f.stage = m.step === 'net' ? 'net' : 'standen'; f.v = m.v; if (A.view === 'rekenen') patch(); }
  else if (m.type === 'solved') { f.r = m.r; f.keys = m.r.keys; f.stage = 'diepte'; f.v = 0; f.jobs = m.jobs.length; f.maps = 0; show(); spread(m.jobs, m.share, run); }
  else if (m.type === 'map' || (m.type === 'error' && m.during === 'job')) {
    if (m.type === 'map') FW.maps.push(m.map); else { console.error(m.message); FW.total--; } f.maps = FW.maps.length; f.v = f.maps / Math.max(1, FW.total); give(W); if (A.view === 'rekenen') patch();
    if (FW.maps.length >= FW.total && !FW.jobs.length && !FW.cur.size) { for (const h of FW.help) h.terminate(); FW.help = []; f.stage = 'net'; f.v = 0; show(); const maps = FW.maps; FW.maps = []; FW.main.postMessage({ type: 'build', maps }, maps.flatMap(q => [q.h.buffer, q.hs.buffer, q.ht.buffer, q.info.buffer])); }
  }
  else if (m.type === 'built') filmDone(m);
  else if (m.type === 'error') filmFail(m.message);
}
function filmDone(m) {
  const b = soupBounds(m.soup), size = b.size ?? b.max.map((v, i) => v - b.min[i]); A.result = { ...m, tris: m.soup.length / 9, size: [Math.max(size[0], size[1]), Math.min(size[0], size[1])] }; FW.lock?.release?.().catch(() => {}); FW.lock = null;
  if (m.metric) { let g = null; try { g = guessJaw(m.soup); } catch { /* dan kiest de gebruiker */ } A.jaw = g && g.sure >= 0.5 ? g.jaw : A.jaw; } A.fs.stage = 'klaar'; A.film = null; A.maat = { pts: [], d: 0, mm: A.maat.mm }; show('filmklaar');
  viewer ??= new Viewer($('viewport')); viewer.resize(); viewer.setScan(m.soup); viewer.clearGroup('overlay'); viewer.fit();
}
// zonder scanblad: twee punten aantikken en de echte afstand invullen
let tapAt = null;
function measureTap(e) {
  if (A.view !== 'filmklaar' || !A.result || A.result.metric || !tapAt || Math.hypot(e.clientX - tapAt[0], e.clientY - tapAt[1]) > 8 || performance.now() - tapAt[2] > 500) return; const hit = viewer.pick(e.clientX, e.clientY); if (!hit) return;
  const M = A.maat; if (M.pts.length >= 2) M.pts = []; M.pts.push(hit.point.toArray()); M.d = M.pts.length === 2 ? Math.hypot(M.pts[0][0] - M.pts[1][0], M.pts[0][1] - M.pts[1][1], M.pts[0][2] - M.pts[1][2]) : 0;
  viewer.clearGroup('overlay'); const g = viewer.groups.overlay, dots = makeRoundDots(M.pts, 0xffd166, 14); if (dots) g.add(dots); if (M.pts.length === 2) { const l = makeFatLine(M.pts, 0xffd166, { width: 3, depthTest: false }); if (l) { l.material.resolution.set(viewer.canvas.clientWidth, viewer.canvas.clientHeight); g.add(l); } } viewer.render(); show();
}
$('viewport').addEventListener('pointerdown', e => { tapAt = [e.clientX, e.clientY, performance.now()]; });
$('viewport').addEventListener('pointerup', measureTap);
const fileName = () => `scan_${A.jaw === 'lower' ? 'onderkaak' : A.jaw === 'upper' ? 'bovenkaak' : 'film'}.stl`;
const save = (data, name, type) => saveFile(data, name, type).catch(e => { toast(`Downloaden lukt hier niet (${e?.code ?? e}).`, true); return null; });

const DO = {
  blad: () => save(sheetPDF(t => tr(t, getLang())), 'scanblad.pdf', 'application/pdf').then(ok => { if (ok) toast('Print beide bladzijden op 100%.'); }),
  anders: () => show('anders'), start: () => { stopCamera(); stopFilm(); A.mode = 'laser'; show('start'); }, camera: openCamera, laser: () => { A.mode = 'laser'; show('laser'); }, film: () => { stopCamera(); stopFilm(); A.mode = 'film'; A.result = null; show('film'); },
  maat: () => { const M = A.maat; if (!(M.pts.length === 2 && M.mm > 0 && M.d > 0)) return; A.fs.stage = 'net'; A.fs.v = 0; show('rekenen'); FW.main.postMessage({ type: 'maat', k: M.mm / M.d }); },
  toch: () => { if (FW.main && A.view === 'keuring') solveFilm(); },
  scan: () => { A.recording = true; show('scannen'); }, pauze: () => { A.recording = !A.recording; show(); }, klaar: build,
  verder: () => { A.recording = true; show('scannen'); },
  opnieuw: () => { job++; A.film = null; A.result = null; A.jaw = null; if (A.stream) { worker.postMessage({ type: 'reset' }); Object.assign(A, { cover: null, frames: 0, ready: 0, recording: false, info: null }); show('klaarzetten'); } else show('start'); },
  stl: async () => { const buf = writeSTL(A.result.soup, A.mode === 'film' ? 'Filmscan' : 'Lijnscan'), f = new File([buf], fileName(), { type: 'model/stl' }); if (!PREVIEW && navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f], title: fileName() }); return; } catch (e) { if (e.name === 'AbortError') return; } } save(buf, fileName(), 'model/stl'); },
  ontwerp: async () => { stopFilm(); await putHandoff({ name: fileName(), buffer: writeSTL(A.result.soup, A.mode === 'film' ? 'Filmscan' : 'Lijnscan'), jaw: A.jaw === 'lower' ? 'ok' : 'bk', product: 'lepel' }); stopCamera(); location.href = 'index.html?handoff&eenvoudig'; },
};
host.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled) return; if (b.dataset.do) DO[b.dataset.do]?.(); else if (b.dataset.jaw) { A.jaw = b.dataset.jaw; show(); } });
host.addEventListener('change', e => { const t = e.target; if ('scale' in t.dataset) { const v = +t.value; if (v > 80 && v < 120) { A.scale = v / 100; try { localStorage.setItem('ddcad.scanblad', String(v)); } catch { /* geen opslag */ } } else toast('Vul de lengte in die je meet, tussen 80 en 120 mm.', true); } else if ('film' in t.dataset && t.files?.[0]) { const f = t.files[0]; t.value = ''; A.mode = 'laser'; openFilm(f); } else if ('film2' in t.dataset && t.files?.[0]) { const f = t.files[0]; t.value = ''; readFilm(f); } });
host.addEventListener('input', e => { const t = e.target; if ('mm' in t.dataset) { A.maat.mm = +t.value; const b = host.querySelector('[data-do="maat"]'); if (b) b.disabled = !(A.maat.pts.length === 2 && A.maat.mm > 0); } });
addEventListener('pagehide', () => { stopCamera(); stopFilm(); });
window.ddscan = A; window.ddscanView = show; show('start'); // ddscanView: voor de tests (elk scherm een keer tonen)
