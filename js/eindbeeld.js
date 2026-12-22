// v93: aan het einde van het werk het STL-bestand zelf in 3D, in het gewone beeld (dezelfde 3D-weergave, geen tweede venster).
// Getoond worden de driehoeken die in het bestand staan: eerst geschreven als STL en weer ingelezen, alle hoofdbestanden van
// het werkstuk samen op hun eigen plek. Het model draait één keer langzaam rond, tot je het aanraakt. 'Op de kaak' gaat terug
// naar het ontwerp met de scan eronder. Wanneer het beeld hoort te staan bepaalt de pagina (wanted): het scherm 'Klaar' van
// de eenvoudige bediening en stap Productie.
import * as THREE from 'three';
import { makeMesh } from './viewer.js';
import { writeSTL, parseSTL } from './stl.js';
import { tr } from './i18n.js';

const STONE = 0xe9e1d4, TOOTH = 0xfaf7ef, SIDE = ['scan', 'steg', 'antagonist', 'losse', 'tegenkaak']; // bijlagen: niet in beeld

/** ctx: { S, $, viewer, fmt, wanted() → boolean, outputs() → [{ key, available, files }], axes() → { N, Y }, onChange() } */
export function initEndView(ctx) {
  const { $, viewer } = ctx, bar = $('fileView'), caption = $('fileName'), group = viewer.groups.file, calm = matchMedia('(prefers-reduced-motion: reduce)');
  let shown = null, choice = 'bestand', spin = 0, done = null; // shown = wat er nu in de groep staat; done = waarvoor al rondgedraaid is

  // één geheel: alleen dat bestand (Elementen.stl zijn dezelfde tanden nog eens los); losse tanden: basis en tanden samen
  const main = () => { const list = ctx.outputs().filter(o => o.available && !SIDE.includes(o.key)), mono = list.filter(o => o.key === 'monoblock'); return mono.length ? mono : list; };
  const list = () => main().flatMap(o => o.files().map(([name, soup]) => ({ key: o.key, name: name.replace(/^.*\//, ''), soup }))), LINE = new WeakMap();
  function line(files = list()) { // naam, maat en grootte van het bestand (een STL: 84 bytes + 50 per driehoek)
    if (!files.length) return ''; let t = LINE.get(files[0].soup); if (t) return t; const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; let bytes = 0;
    for (const { soup } of files) { bytes += 84 + soup.length / 9 * 50; for (let i = 0; i < soup.length; i++) { const k = i % 3, v = soup[i]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; } }
    LINE.set(files[0].soup, t = `${files.map(f => f.name).join(' + ')} · ${hi.map((v, k) => ctx.fmt(v - lo[k], 0)).join(' × ')} mm · ${ctx.fmt(bytes / 1048576, 1)} MB`); return t;
  }
  function load() { // het bestand schrijven, weer inlezen en tonen (alleen als het werkstuk veranderd is)
    const files = list(); if (!files.length) return false; if (shown && shown.files.length === files.length && files.every((f, i) => f.soup === shown.files[i].soup)) return true;
    clear(); let same = true;
    for (const f of files) {
      const back = parseSTL(writeSTL(f.soup, f.name)); if (back.length !== f.soup.length) same = false; for (let i = 0; same && i < back.length; i += 7) if (back[i] !== f.soup[i]) same = false;
      const m = makeMesh(back, f.key === 'elementen' ? TOOTH : STONE, { roughness: 0.5, side: THREE.DoubleSide }); m.name = f.key; group.add(m);
    }
    shown = { files, same }; caption.textContent = line(files); return true;
  }
  function clear() { viewer.clearGroup('file'); shown = null; }
  function look(dir) { // vaste aanzichten; het pasvlak van onderen met het front weer boven in beeld
    stop(); const { N, Y } = ctx.axes(), n = new THREE.Vector3(...N).normalize(), y = new THREE.Vector3(...Y).normalize(), x = new THREE.Vector3().crossVectors(y, n);
    const d = { occlusal: n, under: n.clone().negate(), front: y.clone().addScaledVector(n, 0.55), side: x.clone().addScaledVector(n, 0.3) }[dir], up = dir === 'occlusal' || dir === 'under' ? y : n; viewer.view(d.toArray(), up.toArray()); viewer.fitAll();
  }
  function turn() { // één rustige rondgang (± 10 s); stopt bij de eerste aanraking
    stop(); if (calm.matches) return; let last = 0, sum = 0; const step = t => { if (!spin) return; const dt = last ? Math.min(60, t - last) : 0; last = t; const a = dt * 2 * Math.PI / 10000; sum += a; viewer.orbit(a); if (sum < 2 * Math.PI && viewer.solo) spin = requestAnimationFrame(step); else spin = 0; }; spin = requestAnimationFrame(step);
  }
  function stop() { if (spin) cancelAnimationFrame(spin); spin = 0; }
  for (const ev of ['pointerdown', 'wheel']) viewer.canvas.addEventListener(ev, stop, { capture: true, passive: true });

  /** beeld bijwerken: hoort het bestand nu in beeld, en staat het goede erin? */
  function sync() {
    const want = ctx.wanted() && main().length > 0, file = want && choice === 'bestand'; bar.classList.toggle('hide', !want); document.body.classList.toggle('endview', want);
    for (const b of bar.querySelectorAll('[data-fv]')) b.setAttribute('aria-pressed', String(b.dataset.fv === choice));
    if (!file || !load()) { stop(); caption.classList.add('hide'); if (viewer.solo) { viewer.solo = null; viewer.render(); if (want) viewer.fitAll(); else viewer.setPad(null); } if (!want) { clear(); done = null; choice = 'bestand'; } return; }
    caption.classList.remove('hide'); viewer.setPad(matchMedia('(max-width: 850px)').matches ? [document.body.classList.contains('simple') ? 52 : 74, 6, 66, 6] : [76, 12, 66, 12]); const first = viewer.solo !== group; viewer.solo = group; viewer.render();
    if (first || done !== shown.files[0].soup) { const again = done === shown.files[0].soup; done = shown.files[0].soup; requestAnimationFrame(() => { if (viewer.solo !== group) return; look('front'); if (!again) turn(); }); }
  }
  // Vier aanzichten op wit, met naam en maat: om te bewaren of mee te mailen naar iemand die geen STL kan openen.
  async function picture({ title = '' } = {}) {
    stop(); if (!load()) return null; const W = 900, H = 660, PAD = 34, TOP = 104, c = document.createElement('canvas'); c.width = 2 * W; c.height = 2 * H + TOP; const g = c.getContext('2d'), r = viewer.renderer, cam = viewer.camera;
    const was = { solo: viewer.solo, pad: viewer.pad ?? null, ratio: r.getPixelRatio(), color: r.getClearColor(new THREE.Color()).getHex(), pos: cam.position.clone(), up: cam.up.clone(), at: viewer.controls.target.clone() };
    const font = (px, bold) => `${bold ? 600 : 400} ${px}px system-ui, -apple-system, "Segoe UI", sans-serif`; g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#12222e'; g.textBaseline = 'middle'; g.font = font(34, true); g.fillText(title || line().split(' · ')[0], PAD, 36); g.fillStyle = '#4b6070'; g.font = font(26); g.fillText(line(), PAD, 78);
    try {
      viewer.solo = group; viewer.setPad(null); r.setPixelRatio(1); r.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); r.setClearColor(0xffffff);
      [['front', 'Voor'], ['side', 'Zij'], ['occlusal', 'Boven'], ['under', 'Pasvlak']].forEach(([d, name], i) => { look(d); viewer.renderNow(); const x = (i % 2) * W, y = TOP + (i >> 1) * H; g.drawImage(viewer.canvas, 0, 0, W, H, x, y, W, H); g.fillStyle = '#4b6070'; g.font = font(28, true); g.fillText(tr(name), x + PAD, y + 30); });
      g.strokeStyle = '#d5dde3'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, TOP); g.lineTo(2 * W, TOP); g.moveTo(W, TOP); g.lineTo(W, c.height); g.moveTo(0, TOP + H); g.lineTo(2 * W, TOP + H); g.stroke();
    } finally { r.setPixelRatio(was.ratio); r.setClearColor(was.color); viewer.solo = was.solo; viewer.setPad(was.pad); viewer.resize(); cam.up.copy(was.up); cam.position.copy(was.pos); viewer.controls.target.copy(was.at); viewer.controls.update(); viewer.render(); }
    return new Promise(ok => c.toBlob(ok, 'image/png'));
  }
  bar.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.fv) { choice = b.dataset.fv; sync(); ctx.onChange?.(); } else if (b.dataset.dir) look(b.dataset.dir); });
  return { sync, look, picture, text: () => line(), get active() { return viewer.solo === group; }, get info() { return shown && { names: shown.files.map(f => f.name), line: line(), same: shown.same, turning: !!spin }; } };
}
