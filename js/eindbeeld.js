// v93: aan het einde van het werk het STL-bestand zelf in 3D, in het gewone beeld (dezelfde 3D-weergave, geen tweede venster).
// Getoond worden de driehoeken die in het bestand staan: eerst geschreven als STL en weer ingelezen, alle hoofdbestanden van
// het werkstuk samen op hun eigen plek. Het model draait één keer langzaam rond, tot je het aanraakt. 'Op de kaak' gaat terug
// naar het ontwerp met de scan eronder. Wanneer het beeld hoort te staan bepaalt de pagina (wanted): het scherm 'Klaar' van
// de eenvoudige bediening en stap Productie.
import * as THREE from 'three';
import { makeMesh } from './viewer.js';
import { writeSTL, parseSTL } from './stl.js';

const STONE = 0xe9e1d4, TOOTH = 0xfaf7ef, SIDE = ['scan', 'steg', 'antagonist', 'losse', 'tegenkaak']; // bijlagen: niet in beeld

/** ctx: { S, $, viewer, fmt, wanted() → boolean, outputs() → [{ key, available, files }], axes() → { N, Y }, onChange() } */
export function initEndView(ctx) {
  const { $, viewer } = ctx, bar = $('fileView'), caption = $('fileName'), group = viewer.groups.file, calm = matchMedia('(prefers-reduced-motion: reduce)');
  let shown = null, choice = 'bestand', spin = 0, done = null; // shown = wat er nu in de groep staat; done = waarvoor al rondgedraaid is

  const main = () => ctx.outputs().filter(o => o.available && !SIDE.includes(o.key));
  function load() { // het bestand schrijven, weer inlezen en tonen (alleen als het werkstuk veranderd is)
    const files = main().flatMap(o => o.files().map(([name, soup]) => ({ key: o.key, name: name.replace(/^.*\//, ''), soup }))); if (!files.length) return false;
    if (shown && shown.files.length === files.length && files.every((f, i) => f.soup === shown.files[i].soup)) return true;
    clear(); let bytes = 0, same = true;
    for (const f of files) {
      const buf = writeSTL(f.soup, f.name), back = parseSTL(buf); bytes += buf.byteLength; for (let i = 0; same && i < back.length; i += 7) if (back[i] !== f.soup[i]) same = false; if (back.length !== f.soup.length) same = false;
      const m = makeMesh(back, f.key === 'elementen' ? TOOTH : STONE, { roughness: 0.5, side: THREE.DoubleSide }); m.name = f.key; group.add(m);
    }
    const box = new THREE.Box3().setFromObject(group), size = box.getSize(new THREE.Vector3()); shown = { files, box, size, bytes, same };
    caption.textContent = `${files.map(f => f.name).join(' + ')} · ${[size.x, size.y, size.z].map(v => ctx.fmt(v, 0)).join(' × ')} mm · ${ctx.fmt(bytes / 1048576, 1)} MB`; return true;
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
    if (!file || !load()) { stop(); caption.classList.add('hide'); if (viewer.solo) { viewer.solo = null; viewer.render(); if (want) viewer.fitAll(); } if (!want) { clear(); done = null; choice = 'bestand'; } return; }
    caption.classList.remove('hide'); const first = viewer.solo !== group; viewer.solo = group; viewer.render();
    if (first || done !== shown.files[0].soup) { const again = done === shown.files[0].soup; done = shown.files[0].soup; requestAnimationFrame(() => { if (viewer.solo !== group) return; look('front'); if (!again) turn(); }); }
  }
  bar.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.fv) { choice = b.dataset.fv; sync(); ctx.onChange?.(); } else if (b.dataset.dir) look(b.dataset.dir); });
  return { sync, look, get active() { return viewer.solo === group; }, get info() { return shown && { names: shown.files.map(f => f.name), size: shown.size.toArray(), bytes: shown.bytes, same: shown.same, turning: !!spin }; } };
}
