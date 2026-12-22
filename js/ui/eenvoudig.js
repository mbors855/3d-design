// v92: eenvoudige bediening. Eén vraag per scherm: wat maak je, welke scan, klopt de kaak — en dan maakt het programma het
// werkstuk zelf (dezelfde stappen als ⚡ Alles automatisch). Daarna in gewone woorden: is het goed, bewaren of mailen, of iets
// aanpassen met een paar grote knoppen. Alles blijft één project: met 'Alle instellingen' ga je met hetzelfde werkstuk
// verder in de volledige bediening, en terug. De keuze wordt onthouden (localStorage 'ddcad.bediening').
const KEY = 'ddcad.bediening';
const line = d => `<svg viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICON = {
  lepel: line('<path d="M9 40V23a15 15 0 0 1 30 0v17"/><path d="M17 40V24a7 7 0 0 1 14 0v16"/><path d="M9 40h8M31 40h8"/><path d="M21 8.6V3h6v5.6"/>'),
  beetplaat: line('<path d="M7 41V24a17 17 0 0 1 34 0v17z"/><path d="M13.5 35V25a10.5 10.5 0 0 1 21 0v10" stroke-dasharray="0.1 5.2" stroke-width="4"/>'),
  prothese: line('<path d="M6 41V25a18 18 0 0 1 36 0v16"/><circle cx="11.5" cy="35" r="3.4"/><circle cx="12.4" cy="26" r="3.2"/><circle cx="17" cy="18.4" r="2.9"/><circle cx="24" cy="15.4" r="2.7"/><circle cx="31" cy="18.4" r="2.9"/><circle cx="35.6" cy="26" r="3.2"/><circle cx="36.5" cy="35" r="3.4"/>'),
};
const WORK = {
  lepel: { title: 'Lepel', text: 'Individuele afdruklepel', make: 'Maak de lepel', busy: 'De lepel wordt gemaakt', made: 'De lepel is klaar', seen: 'Ik heb de rand en het pasvlak bekeken' },
  beetplaat: { title: 'Beetplaat', text: 'Plaat op de kaak, met of zonder wal', make: 'Maak de beetplaat', busy: 'De beetplaat wordt gemaakt', made: 'De beetplaat is klaar', seen: 'Ik heb de rand en het pasvlak bekeken' },
  prothese: { title: 'Prothese', text: 'Basis met tanden', make: 'Maak de prothese', busy: 'De prothese wordt gemaakt', made: 'De prothese is klaar', seen: 'Ik heb de rand, het pasvlak en de tanden bekeken' },
};
// stappen van ⚡ in gewone woorden (op het begin van het label)
const PLAIN = [[/^Scan voorbereiden/, 'Scan schoonmaken'], [/^Referentiepunten/, 'Kaak herkennen'], [/^Anatomie/, 'Plooi en lipbandjes zoeken'], [/^Omtrek/, 'Rand bepalen'], [/^Tanden opstellen/, 'Tanden opstellen'], [/^Opstelling overnemen/, 'Oude opstelling overnemen'], [/^In occlusie/, 'Op de tegenkaak zetten'], [/genereren$/, 'Werkstuk maken']];
const plain = (label, work) => work === 'prothese' && /^Anatomie/.test(label) ? 'Papil en hoektanden zoeken' : PLAIN.find(([re]) => re.test(label))?.[1] ?? label;
const PLAN = { plaat: ['Scan schoonmaken', 'Kaak herkennen', 'Plooi en lipbandjes zoeken', 'Rand bepalen', 'Werkstuk maken'], prothese: ['Scan schoonmaken', 'Kaak herkennen', 'Papil en hoektanden zoeken', 'Tanden opstellen', 'Rand bepalen', 'Werkstuk maken'] };

// Wat je in 'Aanpassen' per werkstuk kunt wijzigen. step: + en −, aan: schakelaar, keuze: knoppen naast elkaar.
// teeth = ook de tanden opnieuw opstellen. when = alleen tonen als dat zo is.
const ADJUST = {
  lepel: [
    { step: 'lepelWall', label: 'Dikte', unit: 'mm', by: 0.5, min: 1.5, max: 5 },
    { step: 'lepelGap', label: 'Ruimte voor afdrukmateriaal', unit: 'mm', by: 0.5, min: 0.5, max: 5 },
    { aan: 'lepelHandle', label: 'Handvat' },
    { aan: 'lepelPerforated', label: 'Gaatjes voor afdrukmateriaal' },
  ],
  beetplaat: [
    { step: 'beetWall', label: 'Dikte', unit: 'mm', by: 0.5, min: 1.5, max: 5 },
    { aan: 'rimOn', label: 'Beetwal' },
    { aan: 'rimLines', label: 'Lijnen voor midden en hoektanden', when: $ => $('rimOn').checked }, // v94
    { aan: 'rimRule', label: 'Walhoogte automatisch', when: $ => $('rimOn').checked },
    { step: 'rimHeight', label: 'Walhoogte boven de kam', unit: 'mm', by: 1, min: 4, max: 22, when: $ => $('rimOn').checked && !$('rimRule').checked },
    { aan: 'biteFit', on: 'block', off: 'exact', label: 'Ondersnijdingen opvullen' },
    { aan: 'beetHandle', label: 'Handvat' },
  ],
  prothese: [
    { step: 'biteRaise', label: 'Beethoogte', unit: 'mm', by: 0.5, min: -4, max: 6, sign: true, teeth: true }, // v94: hoger of lager dan de regel of het voorbeeld
    { step: 'toothScale', label: 'Grootte van de tanden', unit: '%', by: 2, min: 80, max: 120, teeth: true },
    { step: 'toothLength', label: 'Lengte van de tanden', unit: '%', by: 2, min: 80, max: 124, teeth: true }, // v94
    { keuze: 'anteriorShape', label: 'Vorm van de voortanden', opts: [['oval', 'Ovaal'], ['square', 'Vierkant'], ['tapered', 'Driehoekig']], teeth: true },
    { keuze: 'coupling', label: 'Tanden en basis', opts: [['monoblock', 'Eén geheel'], ['socket', 'Losse tanden']] },
    { step: 'basisWall', label: 'Dikte van de basis', unit: 'mm', by: 0.2, min: 1.6, max: 4 },
    { aan: 'bothJaws', label: 'Ook de tegenkaak opstellen', teeth: true },
  ],
};
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function initSimple(ctx) {
  const { S, $, viewer, fmt, toast } = ctx, host = $('simple'), body = document.body;
  let view = 'start', active = false, steps = [], resume = null, error = '', dirty = null, timer = 0, running = false, armed = 0, jawOk = false, back = null; // back = vanwaar het hoektandscherm geopend is, en hoe de punten toen stonden
  const work = () => { const w = $('work').value; return w === 'partieel' ? 'prothese' : w; };
  const W = () => WORK[work()], lined = () => work() === 'beetplaat' && $('rimOn').checked && $('rimLines').checked, // v94: lijnen op de beetwal
    unfit = () => S.copySource?.tried && S.copySource.kind === 'none' ? '<p class="say let">Het voorbeeld past niet op deze kaak en telt niet mee.</p>' : '';
  const set = (id, v) => { const e = $(id); if (e.type === 'checkbox') e.checked = !!v; else e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
  const product = () => { const P = S.plates, w = work(); return w === 'prothese' ? P.monoblock || P.basis : P[w]; };

  // ---------- schermen ----------
  const tile = k => `<button type="button" class="tile" role="radio" data-work="${k}" aria-checked="${work() === k}">${ICON[k]}<b>${WORK[k].title}</b><small>${WORK[k].text}</small></button>`;
  const seg = (name, opts, now) => `<div class="pick" role="radiogroup">${opts.map(([v, t]) => `<button type="button" role="radio" data-${name}="${v}" aria-checked="${v === now}">${t}</button>`).join('')}</div>`;
  const row = (id, on, label) => `<label class="row"><span>${label}</span><input type="checkbox" class="toggle" data-aan="${id}" ${on ? 'checked' : ''}></label>`;
  const VIEWS = {
    start: () => `<h2>Wat ga je maken?</h2>
      <div class="tiles" role="radiogroup" aria-label="Werkstuk">${Object.keys(WORK).map(tile).join('')}</div>
      <label class="big primary" data-file><span>Kies de scan</span><input type="file" data-scan accept="${ctx.ACCEPT}" hidden></label>
      <p class="hint">STL, PLY of OBJ van de scanner. Alles blijft op dit toestel.</p>
      <a class="big btn" href="scanner.html">Scannen met de telefoon</a>
      ${resume ? `<button type="button" class="resume" data-do="verder"><span>Verder met je laatste werkstuk</span><small>${WORK[resume.work === 'partieel' ? 'prothese' : resume.work]?.title ?? ''} · ${resume.jaw === 'onder' ? 'Onderkaak' : 'Bovenkaak'}${resume.code ? ` · ${esc(resume.code)}` : ''} · <span translate="no">${when(resume.at)}</span></small></button>` : ''}
      <div class="links"><button type="button" data-do="demo">Proberen met een voorbeeldkaak</button><label data-file>Bewaard project openen<input type="file" data-project accept=".json,.ddcad" hidden></label></div>`,
    klaarzetten: () => {
      const g = S.jawGuess, w = work(), b = ctx.size(), part = S.parts?.[0];
      const said = g?.clash ? '<p class="say let">De bestandsnaam zegt iets anders dan de vorm van de scan. Kies zelf de juiste kaak.</p>' : !jawOk ? '<p class="say let">De kaak is niet zeker te herkennen. Kies boven of onder.</p>' : g?.jaw && g.jaw === ctx.jaw() ? `<p class="say ok">${g.jaw === 'upper' ? 'Bovenkaak' : 'Onderkaak'} herkend</p>` : '';
      return `<h2>Klopt dit?</h2>
      ${seg('jaw', [['boven', 'Bovenkaak'], ['onder', 'Onderkaak']], jawOk ? $('jaw').value : null)}${said}
      ${b ? `<p class="hint"><span translate="no">${esc(S.scanName)}</span> · ${fmt(b[0], 0)} × ${fmt(b[1], 0)} mm</p>` : ''}
      ${b && (Math.max(...b) < 30 || Math.max(...b) > 160) ? '<p class="say let">Deze maat past niet bij een kaak. Klopt de schaal van het bestand?</p>' : ''}
      <h3>Werkstuk</h3>${seg('work', Object.keys(WORK).map(k => [k, WORK[k].title]), w)}
      ${w === 'prothese' ? `<label class="rowlink" data-file><span>${S.copySource ? 'Voorbeeld geladen' : 'Waswal of oude prothese als voorbeeld'}<small>${S.copySource ? `<span translate="no">${esc(S.copySource.name ?? '')}</span>` : 'Hoektanden, maat en beethoogte komen daaruit'}</small></span><input type="file" data-copy accept="${ctx.ACCEPT}" multiple hidden></label>${unfit()}${S.copySource ? '<div class="links left"><button type="button" data-do="geenvoorbeeld">Zonder voorbeeld</button></div>' : jawOk && /^demo_/.test(S.scanName ?? '') ? '<div class="links left"><button type="button" data-do="proefwal">Probeer een waswal</button><button type="button" data-do="proefoud">Probeer een oude prothese</button></div>' : ''}` : ''}
      ${jawOk && (w === 'prothese' || lined()) ? `<button type="button" class="rowlink" data-do="kaak"><span>Hoektanden en middellijn<small>${w === 'prothese' ? 'Bekijken of verslepen, vóór het opstellen' : 'Bekijken of verslepen: ze komen als lijnen op de wal'}</small></span></button>` : ''}
      ${part ? `<h3>${part.kind === 'steg' ? 'Steg gevonden' : 'Los onderdeel gevonden'}</h3>${seg('part', [['scan', 'Eroverheen'], ['apart', 'Zonder']], part.mode)}` : ''}
      <div class="rows">${w === 'lepel' ? row('lepelHandle', $('lepelHandle').checked, 'Handvat') : w === 'beetplaat' ? row('rimOn', $('rimOn').checked, 'Beetwal') + row('beetHandle', $('beetHandle').checked, 'Handvat') : ''}
      <label class="row"><span>Projectcode<small>Mag leeg blijven. Wordt in het werkstuk gegraveerd.</small></span><input type="text" data-code value="${esc($('caseName').value)}" placeholder="Bijv. LAB-2026-001" autocomplete="off"></label></div>
      ${w === 'prothese' ? `<div class="links left"><label data-file>${S.antagonist ? 'Tegenkaak geladen, andere kiezen' : 'Scan van de tegenkaak toevoegen'}<input type="file" data-ant accept="${ctx.ACCEPT}" hidden></label></div>` : ''}
      <div class="links"><label data-file>Andere scan kiezen<input type="file" data-scan accept="${ctx.ACCEPT}" hidden></label></div>
      <div class="foot"><button type="button" class="big primary" data-do="maak" ${jawOk ? '' : 'disabled'}>${W().make}</button></div>`;
    },
    bezig: () => {
      const n = steps.filter(s => s.state === 'klaar').length, all = Math.max(1, steps.length);
      return `<h2>${W().busy}</h2><div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="${all}" aria-valuenow="${n}"><i style="width:${Math.round(100 * (n + 0.35) / all)}%"></i></div>
      <ol class="todo">${steps.map(s => `<li class="${s.state}">${s.label}</li>`).join('')}</ol><p class="hint">Dit duurt meestal minder dan een minuut.</p>`;
    },
    fout: () => `<h2>Dat lukte niet</h2><p class="say let">${esc(error || 'Het werkstuk kon niet gemaakt worden.')}</p>
      <p class="hint">Klopt de gekozen kaak? Staat de hele kaak op de scan? Bij twijfel: bekijk het bij Alle instellingen, daar staat elke stap los.</p>
      <button type="button" class="big primary" data-do="opnieuw">Opnieuw proberen</button>
      <div class="two"><button type="button" class="big" data-do="terug">Kaak of werkstuk wijzigen</button><button type="button" class="big" data-do="alles">Alle instellingen</button></div>`,
    klaar: () => {
      const v = verdict(), seen = ['landmarksReviewed', 'undercutsReviewed', ...(work() === 'prothese' ? ['splitReviewed'] : [])].every(id => $(id).checked);
      return `<div class="verdict ${v.level}"><h2>${v.level === 'let' ? 'Klaar, met aandachtspunten' : W().made}</h2><p>${v.text}</p>${v.file ? `<p class="fileline" translate="no">${esc(v.file)}</p>` : ''}</div>
      ${v.facts.length ? `<ul class="facts">${v.facts.map(f => `<li>${f}</li>`).join('')}</ul>` : ''}
      ${v.warn.length ? `<ul class="warns">${v.warn.slice(0, 3).map(t => `<li>${t}</li>`).join('')}</ul>${v.warn.length > 3 ? `<details class="extra"><summary>Nog ${v.warn.length - 3} punten</summary><ul class="warns">${v.warn.slice(3).map(t => `<li>${t}</li>`).join('')}</ul></details>` : ''}` : ''}
      <label class="row seen"><span>${W().seen}</span><input type="checkbox" class="toggle" data-seen ${seen ? 'checked' : ''}></label>
      <button type="button" class="big primary" data-do="delen">Bewaren of mailen</button>
      <div class="two"><button type="button" class="big" data-do="aanpassen">Aanpassen</button><button type="button" class="big" data-do="bekijk">Groot bekijken</button></div>
      <div class="links"><button type="button" data-do="plaatje">Plaatje bewaren</button><button type="button" data-do="project">Project bewaren</button><button type="button" data-do="nieuw">${armed ? 'Zeker? Tik nog een keer' : 'Nieuw werkstuk'}</button></div>`;
    },
    kaak: () => {
      const c = ctx.canines.text(), up = ctx.jaw() === 'upper', pick = S.mode === 'papil';
      return `<h2>Hoektanden en middellijn</h2>
      ${pick ? '<p class="say let">Tik nu in beeld op de papil: het bultje achter de kam, op de middellijn.</p>' : c ? `<p class="say ${c.sure ? 'ok' : 'let'}">${c.how}</p>` : '<p class="say let">De kaak is niet goed te herkennen. Kies Alle instellingen en zet de punten zelf.</p>'}
      ${unfit()}${c ? `<ul class="facts">${c.facts.map(f => `<li>${f}</li>`).join('')}</ul>` : ''}
      <p class="lead">Klopt een punt niet? Pak het met je vinger en sleep het.</p>
      <div class="two"><button type="button" class="big" data-do="k-auto">Automatisch</button>${up ? `<button type="button" class="big" data-do="k-papil" aria-pressed="${pick}">Papil aanwijzen</button>` : ''}</div>
      <button type="button" class="big primary" data-do="k-klaar">Klaar</button>`;
    },
    aanpassen: () => {
      // v93: eerst wat je in beeld met de vinger verzet, daarna de maten
      const w = work(), drag = [...(w === 'prothese' || lined() ? [['kaak', 'Hoektanden']] : []), ...(w === 'prothese' ? [['tanden', 'Tanden']] : $(w === 'lepel' ? 'lepelHandle' : 'beetHandle').checked ? [['handvat', 'Handvat']] : []), ['rand', 'Rand']];
      return `<h2>Aanpassen</h2>
      <h3>Verslepen in beeld</h3><div class="${drag.length > 2 ? 'three' : 'two'}">${drag.map(([d, t]) => `<button type="button" class="big" data-do="${d}">${t}</button>`).join('')}</div>
      <div class="rows">${ADJUST[w].filter(a => !a.when || a.when($)).map(control).join('')}</div>
      <p class="hint" data-live>${running || dirty ? 'Wordt opnieuw gemaakt…' : 'Elke wijziging wordt meteen verwerkt.'}</p>
      <div class="foot"><button type="button" class="big primary" data-do="klaar" ${running || dirty ? 'disabled' : ''}>Klaar</button></div>`;
    },
    rand: () => `<h2>Rand verslepen</h2><p class="lead">Pak de lijn met je vinger en sleep. De rest van de rand gaat vloeiend mee.</p>
      <div class="three"><button type="button" class="big" data-do="r-teken" aria-pressed="${S.mode === 'contour'}">Overtekenen</button><button type="button" class="big" data-do="r-glad">Gladder</button><button type="button" class="big" data-do="r-auto">Automatisch</button></div>
      <p class="hint">Ernaast slepen draait het beeld. Twee vingers: zoomen.</p>
      <button type="button" class="big primary" data-do="r-klaar">Klaar, maak opnieuw</button>`,
    handvat: () => `<h2>Handvat vormen</h2><p class="lead">Sleep de oranje bol aan de punt van het handvat.</p>
      <div class="three">${[['recht', 'Recht'], ['schuin', 'Schuin'], ['l', 'L-vorm']].map(([k, t]) => `<button type="button" class="big" data-hp="${k}">${t}</button>`).join('')}</div>
      <p class="hint">Twee vingers op het handvat: breder of smaller.</p>
      <button type="button" class="big primary" data-do="h-klaar">Klaar</button>`,
    tanden: () => `<h2>Tanden verslepen</h2><p class="lead">Houd een tand even vast en sleep hem. De rij sluit vanzelf weer aan.</p>
      ${seg('sel', [['tooth', 'Eén tand'], ['group', 'Groep'], ['jaw', 'Hele rij']], document.querySelector('[data-selmode][aria-pressed="true"]')?.dataset.selmode ?? 'tooth')}
      <p class="hint">Ernaast slepen draait het beeld. De pijlen linksonder in beeld zetten een stap terug.</p>
      <button type="button" class="big primary" data-do="t-klaar">Klaar, maak opnieuw</button>`,
  };
  function control(a) {
    if (a.step) { const v = ctx.num(a.step); return `<div class="row"><span>${a.label}</span><span class="stepper"><button type="button" data-step-id="${a.step}" data-by="${-a.by}" aria-label="Minder" ${v <= a.min ? 'disabled' : ''}>−</button><output>${a.sign && v > 0 ? '+' : ''}${fmt(v, a.by < 1 ? 1 : 0)} ${a.unit}</output><button type="button" data-step-id="${a.step}" data-by="${a.by}" aria-label="Meer" ${v >= a.max ? 'disabled' : ''}>+</button></span></div>`; }
    if (a.keuze) return `<div class="row stack"><span>${a.label}</span><div class="pick" role="radiogroup">${a.opts.map(([v, t]) => `<button type="button" role="radio" data-keuze="${a.keuze}" data-v="${v}" aria-checked="${$(a.keuze).value === v}">${t}</button>`).join('')}</div></div>`;
    const e = $(a.aan), on = e.type === 'checkbox' ? e.checked : e.value === a.on;
    return row(a.aan, on, a.label);
  }
  // Oordeel in gewone woorden, uit dezelfde controles als stap Controle (zonder de vinkjes die de technicus zelf zet).
  function verdict() {
    const items = S.checkItems ?? [], warn = items.filter(([c, , k]) => c === 'warn' && k !== 'bevestig').map(i => i[1]), p = product(), w = work(), facts = [];
    const f = S.fit?.[w === 'prothese' ? 'basis' : w];
    if (w === 'lepel') facts.push(`Dikte ${fmt(ctx.num('lepelWall'))} mm`, `Afdrukruimte ${fmt(ctx.num('lepelGap'))} mm`);
    else if (w === 'beetplaat') { facts.push(`Dikte ${fmt(ctx.num('beetWall'))} mm`); if (S.rimLined) facts.push('Wal met middellijn en hoektandlijnen'); }
    else if (S.teeth.length) { facts.push(`${S.teeth.length} tanden`); const c = S.canineFit && ctx.canines.text(), L = S.toothLen, t = S.teeth.find(o => o.userData.fdi % 10 === 1)?.userData.dims; if (c) facts.push(`Hoektandafstand ${fmt(c.width)} mm`); if (c?.from) facts.push(c.from); if (L?.central && t) facts.push(`Voortand ${fmt(t.md)} × ${fmt(t.height)} mm`); }
    if (f && !f.gap) facts.push(`Pasvlak op ${fmt(Math.max(0.01, f.p99), 2)} mm`);
    if (p?.label?.ok) facts.push(`Code gegraveerd: <span translate="no">${esc(p.label.lines.join(' '))}</span>`);
    return { level: !p || warn.length ? 'let' : 'ok', warn, facts, file: ctx.fileText(), text: S.checkPending ? 'Laatste controle loopt nog…' : warn.length ? 'Bekijk deze punten voordat je gaat printen.' : 'Het model is gesloten en klaar voor de printer.' };
  }
  function when(at) { const d = new Date(at), today = new Date().toDateString() === d.toDateString(), l = document.documentElement.lang || 'nl'; return today ? d.toLocaleTimeString(l, { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString(l, { day: 'numeric', month: 'short' }); }

  function render(next = view) {
    const same = next === view; view = next; if (!active) return;
    const top = same ? host.scrollTop : 0;
    host.innerHTML = VIEWS[view](); host.dataset.view = view; body.dataset.simple = view; host.scrollTop = top;
    $('simpleView').classList.toggle('hide', !S.scan || view === 'start'); ctx.endView();
    if (!same) requestAnimationFrame(() => { viewer.resize(); if (S.scan) viewer.fitAll(); }); // ander scherm = andere hoogte van het beeld
  }
  const go = (v, step = null) => { if (step && S.step !== step) ctx.showStep(step); render(v); };
  // v93: punten van de modelanalyse: bekijken en verslepen; daarna zo nodig de tanden opnieuw opstellen
  const points = () => JSON.stringify(S.canines.hand);

  // ---------- maken ----------
  async function make() {
    if (running) return; running = true; error = '';
    steps = (work() === 'prothese' ? PLAN.prothese : PLAN.plaat).filter(l => l !== 'Scan schoonmaken' || S.prepared !== S.scan).map(label => ({ label, state: '' }));
    render('bezig');
    let ok = false; try { ok = await ctx.autoAll(); } finally { running = false; }
    if (!ok) { error = $('status').textContent; render('fout'); } else render('klaar');
  }
  // na een wijziging: alleen opnieuw maken wat nodig is; nieuwe tikken tijdens het rekenen komen er daarna achteraan
  function change(teeth = false) { dirty = { teeth: !!(dirty?.teeth || teeth) }; clearTimeout(timer); timer = setTimeout(rebuild, 650); render(); }
  async function rebuild() {
    if (running || !dirty) return; const job = dirty; dirty = null; running = true; render();
    const w = work(); let ok = true;
    try {
      if (w === 'lepel') ok = await ctx.busy('Lepel opnieuw maken…', async () => { await ctx.buildLepel(); return true; });
      else if (w === 'beetplaat') ok = await ctx.busy('Beetplaat opnieuw maken…', async () => { await ctx.buildBeet(); return true; });
      else if (job.teeth) ok = await ctx.autoAll();
      else ok = await ctx.busy('Prothese opnieuw maken…', async () => { await ctx.buildBasis(); return true; });
    } finally { running = false; }
    if (dirty) return rebuild();
    if (!ok || !product()) { error = $('status').textContent; return render('fout'); }
    ctx.showStep('controle'); ctx.autosaveSoon(); render(view === 'fout' || view === 'bezig' ? 'klaar' : view);
  }

  // ---------- knoppen ----------
  const DO = {
    demo: async () => { await ctx.openDemo(); jawOk = true; S.jawGuess = null; go('klaarzetten'); },
    maak: make, opnieuw: make,
    terug: () => go('klaarzetten'),
    alles: () => setMode(false),
    aanpassen: () => render('aanpassen'),
    geenvoorbeeld: () => { $('copyRemove').click(); render(); }, // v94
    proefwal: async () => { await ctx.tryExample('wal'); render(); }, proefoud: async () => { await ctx.tryExample('oud'); render(); },
    klaar: () => go('klaar', 'controle'),
    delen: async () => { await ctx.share(); render(); },
    bekijk: () => ctx.preview(),
    plaatje: () => ctx.picture(),
    project: () => ctx.saveProject(),
    nieuw: () => { if (!armed) { armed = setTimeout(() => { armed = 0; if (view === 'klaar') render(); }, 4000); return render(); } clearTimeout(armed); ctx.reset(); },
    // rand en tanden zoals bewaard: alleen het werkstuk zelf opnieuw maken (het projectbestand bevat geen werkstukken)
    verder: async () => {
      if (!await ctx.resume()) return render(); jawOk = true; const k = work() === 'prothese' ? 'basis' : work();
      if (!S.contours.get(k)?.closed || (k === 'basis' && !S.teeth.length)) { go('klaarzetten'); return make(); }
      steps = [{ label: 'Werkstuk maken', state: 'bezig' }]; render('bezig'); dirty = { teeth: false }; return rebuild();
    },
    kaak: async () => { const from = view; if (!await ctx.canines.ready()) return; back = { from, was: points() }; go('kaak', 'analyse'); ctx.viewDir('occlusal'); viewer.fitAll(); ctx.refresh(); },
    'k-auto': async () => { ctx.setMode('orbit'); await ctx.canines.auto(); render(); },
    'k-papil': () => { ctx.canines.pick(); render(); },
    'k-klaar': () => { ctx.setMode('orbit'); const b = back ?? { from: 'klaarzetten', was: points() }; back = null; if (b.from !== 'aanpassen') return go('klaarzetten', 'scan'); if (b.was !== points()) { ctx.showStep('controle'); view = 'aanpassen'; render('aanpassen'); return change(true); } go('aanpassen', 'controle'); },
    rand: () => go('rand', work() === 'prothese' ? 'basis' : work()),
    'r-teken': () => { $('contourToggle').click(); render(); }, 'r-glad': () => $('contourSmooth').click(), 'r-auto': () => $('contourAuto').click(),
    'r-klaar': () => { ctx.setMode('orbit'); if (product()) return go('klaar', 'controle'); dirty = { teeth: false }; view = 'aanpassen'; rebuild(); },
    handvat: () => { go('handvat', work()); if (!ctx.handle.active()) $(work() === 'lepel' ? 'handleEdit' : 'beetHandleEdit').click(); },
    'h-klaar': () => { ctx.setMode('orbit'); go('klaar', 'controle'); },
    tanden: () => go('tanden', 'opstelling'),
    't-klaar': () => { if (product()) return go('klaar', 'controle'); dirty = { teeth: false }; view = 'aanpassen'; rebuild(); },
  };
  host.addEventListener('click', e => {
    const b = e.target.closest('button, a'); if (!b || b.disabled) return; const d = b.dataset;
    if (d.do) return DO[d.do]?.();
    if (d.work) { if (d.work !== work()) ctx.unprepare(); set('work', d.work); return render(); }
    if (d.jaw) { if (d.jaw !== $('jaw').value) ctx.unprepare(); set('jaw', d.jaw); jawOk = true; if (S.jawGuess) S.jawGuess.clash = false; return render(); }
    if (d.part) { ctx.setPartMode(0, d.part); return render(); }
    if (d.sel) { document.querySelector(`[data-selmode="${d.sel}"]`)?.click(); return render(); }
    if (d.hp) return document.querySelector(`[data-panel="${work()}"] [data-hpreset="${d.hp}"]`)?.click();
    if (d.stepId) { const a = ADJUST[work()].find(x => x.step === d.stepId), v = Math.min(a.max, Math.max(a.min, Math.round((ctx.num(a.step) + +d.by) / a.by) * a.by)); set(a.step, String(+v.toFixed(2))); return change(a.teeth); }
    if (d.keuze) { const a = ADJUST[work()].find(x => x.keuze === d.keuze); if ($(a.keuze).value === d.v) return; set(a.keuze, d.v); return change(a.teeth); }
  });
  host.addEventListener('change', async e => {
    const t = e.target, d = t.dataset, file = t.files?.[0];
    if ('scan' in d) { if (!file) return; const f = file; t.value = ''; return openScan(f); }
    if ('project' in d) { if (!file) return; const f = file; t.value = ''; await ctx.openProject(f); if (S.scan) { jawOk = true; go('klaarzetten'); } return; }
    if ('copy' in d || 'ant' in d) { if (!file) return; const to = $('copy' in d ? 'fileCopySource' : 'fileAntagonist'), dt = new DataTransfer(); for (const f of t.files) dt.items.add(f); to.files = dt.files; to.dispatchEvent(new Event('change', { bubbles: true })); await ctx.idle(); return render(); }
    if ('seen' in d) { for (const id of ['landmarksReviewed', 'undercutsReviewed', 'splitReviewed']) set(id, t.checked); ctx.runChecks(); return; }
    if ('code' in d) { set('caseName', t.value.trim()); return; }
    if (d.aan) { const a = ADJUST[work()].find(x => x.aan === d.aan); set(d.aan, a?.on ? (t.checked ? a.on : a.off) : t.checked); if (view === 'aanpassen') change(a?.teeth); else render(); }
  });
  $('simpleView').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.look === 'scan') { const on = !$('layerScan').checked; for (const id of ['layerScan', 'layerOutside']) { $(id).checked = on; $(id).dispatchEvent(new Event('change', { bubbles: true })); } b.setAttribute('aria-pressed', String(on)); }
    else { ctx.viewDir(b.dataset.look); viewer.fitAll(); }
  });
  async function openScan(f) {
    if (!await ctx.loadScanFile(f)) { toast($('status').textContent, true); return; }
    const g = S.jawGuess; jawOk = !!g?.jaw; go('klaarzetten');
  }

  // ---------- wisselen tussen eenvoudig en alles ----------
  function setMode(on, { save = true } = {}) {
    active = !!on; body.classList.toggle('simple', active);
    if (save) try { localStorage.setItem(KEY, active ? 'eenvoudig' : 'alles'); } catch { /* geen opslag */ }
    $('modeSwitch').replaceChildren(document.createTextNode(active ? 'Alle instellingen' : 'Eenvoudig')); $('modeSwitch').title = active ? 'Elke stap en instelling apart' : 'Grote knoppen, één vraag per scherm';
    if (active) { ctx.setMode('orbit'); if (running) render(); else if (product()) go('klaar', 'controle'); else if (S.scan) { jawOk = true; render('klaarzetten'); } else render('start'); }
    else if (!S.scan) ctx.showStep('opdracht'); else if (product()) ctx.showStep(work() === 'prothese' ? 'basis' : work());
    ctx.refresh(); viewer.resize(); if (S.scan) viewer.fitAll();
  }
  $('modeSwitch').onclick = () => setMode(!active);
  let start = 'eenvoudig'; try { start = localStorage.getItem(KEY) || start; } catch { /* geen opslag */ }
  const q = new URLSearchParams(location.search); if (q.has('alles')) start = 'alles'; else if (q.has('eenvoudig')) start = 'eenvoudig';
  setMode(start !== 'alles', { save: false });
  ctx.autosaveInfo().then(i => { resume = i; if (view === 'start') render(); });

  return {
    get active() { return active; }, get view() { return view; }, setMode, make, openScan,
    onStep(label, state) {
      if (!active) return; const l = plain(label, work()); let s = steps.find(x => x.label === l);
      if (!s) { s = { label: l, state: '' }; const i = steps.findIndex(x => !x.state); steps.splice(i < 0 ? steps.length : i, 0, s); }
      s.state = state; if (view === 'bezig') render();
    },
    onAutoDone(ok) { if (active && !running) { if (ok) render('klaar'); } },
    onChecks() { if (active && view === 'klaar') render(); },
    onPoints() { if (active && view === 'kaak') render(); }, // v93: een hoektandpunt is versleept of de papil aangewezen
    onScan() { if (active && view === 'start') { jawOk = !!S.jawGuess?.jaw; render('klaarzetten'); } },
    onProject() { if (active && S.scan) { jawOk = true; render('klaarzetten'); } },
  };
}
