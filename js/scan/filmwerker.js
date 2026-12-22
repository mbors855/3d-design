// v95: scannen met een film, in eigen threads, zodat de pagina blijft reageren. Eén thread kiest de beelden, rekent de
// camerastanden en maakt aan het eind het net; de dieptebeelden worden over alle threads verdeeld (rol 'hulp').
import { Film, roiFrom } from './film.js';
import { Diepte } from './diepte.js';
import { finish, gaps } from './meting.js';
import { keur } from './keuring.js';
let film = null, help = null, last = null, gray = null;
const tell = (step, v) => postMessage({ type: 'progress', step, v });
onmessage = e => {
  const m = e.data;
  try {
    if (m.type === 'frame') { film ??= new Film(); const t = performance.now(), n = m.w * m.h, c = new Uint8Array(m.buf); gray = new Uint8Array(n); for (let i = 0, o = 0; i < n; i++, o += 4) gray[i] = (c[o] * 77 + c[o + 1] * 150 + c[o + 2] * 29) >> 8; const r = film.add(gray, m.w, m.h, m.t); postMessage({ type: 'info', ...r, ms: performance.now() - t }); }
    else if (m.type === 'reset') { film = new Film(); help = null; }
    else if (m.type === 'keur') { let k = null; try { k = keur(film ?? new Film()); } catch (err) { console.error(err); } postMessage({ type: 'gekeurd', keur: k }); } // lukt het keuren niet, dan gewoon rekenen
    else if (m.type === 'solve') {
      const r = film.solve({ scale: m.scale, tell: v => tell('standen', v) }), { seeds, jobs } = film.plan(), frames = film.keys.map(k => k.L[1]);
      help = { K: film.K, cams: film.cams, size: film.size, seeds, area: film.area, step: film.raster, frames: frames.map(L => ({ L: [null, L] })) };
      postMessage({ type: 'solved', r, jobs, share: { K: film.K, cams: film.cams, size: film.size, seeds, area: film.area, step: film.raster, frames } });
    }
    else if (m.type === 'help') help = { ...m, frames: m.frames.map(L => ({ L: [null, L] })) };
    else if (m.type === 'job') {
      const H = help, D = new Diepte({ K: H.K, cams: H.cams, frames: H.frames, size: H.size, roi: roiFrom(H.area), step: H.step, ref: m.ref, src: m.src }); D.grow(H.seeds); D.widen(); D.trim();
      postMessage({ type: 'map', map: { ref: m.ref, src: m.src, gw: D.gw, gh: D.gh, h: D.h, hs: D.hs, ht: D.ht, info: D.info } }, [D.h.buffer, D.hs.buffer, D.ht.buffer, D.info.buffer]);
    }
    else if (m.type === 'build') { const r = film.build(m.maps, { tell: v => tell('net', v) }); last = r; postMessage({ type: 'built', ...r, soup: r.soup.slice(), onSheet: film.onSheet ?? null, keys: film.keys.length }); }
    else if (m.type === 'maat') { // zonder scanblad: de gebruiker gaf de maat; nu pas gaten dichten, net als bij een scan in mm
      const k = m.k, s = last.soup.map(v => v * k), missing = gaps(s), net = finish(s); postMessage({ type: 'built', ...last, soup: net.soup, metric: true, scaled: true, gaps: missing, filled: net.filled, noise: last.noise * k, onSheet: null, keys: film.keys.length }, [net.soup.buffer]); }
  } catch (err) { postMessage({ type: 'error', during: m.type, message: err?.message ?? String(err) }); }
};
