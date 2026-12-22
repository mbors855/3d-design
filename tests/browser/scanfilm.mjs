// v92: een nagebootste scanfilm (één ronde, 3° per beeld, telefoon rechtop) als camerabeeld voor Chrome. Maken kost ± 20 s, daarna ligt hij klaar
// in tests/.film/ (niet in git); verandert de nabootsing of het scanblad, dan wordt hij opnieuw gemaakt.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import '../setup.mjs';
const here = path.dirname(new URL(import.meta.url).pathname), dir = path.join(here, '../.film');
const OPT = { w: 540, h: 960, frames: 120, turns: 1 };
function yuv(rgba, w, h) { // I420, zoals een telefoonfilm (kleur op halve resolutie)
  const o = Buffer.alloc(w * h * 3 / 2), U = w * h, V = U + w * h / 4; for (let i = 0, p = 0; i < w * h; i++, p += 4) o[i] = 16.5 + (65.481 * rgba[p] + 128.553 * rgba[p + 1] + 24.966 * rgba[p + 2]) / 255;
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) { let r = 0, g = 0, b = 0; for (const k of [0, 1, w, w + 1]) { const p = (y * w + x + k) * 4; r += rgba[p] / 4; g += rgba[p + 1] / 4; b += rgba[p + 2] / 4; } const c = y / 2 * w / 2 + x / 2; o[U + c] = 128.5 + (-37.797 * r - 74.203 * g + 112 * b) / 255; o[V + c] = 128.5 + (112 * r - 93.786 * g - 18.214 * b) / 255; }
  return o;
}
if (!isMainThread) { const { LijnSim } = await import('../lijnsim.mjs'), S = new LijnSim(workerData); for (let i = workerData.part; i < workerData.frames; i += 2) parentPort.postMessage({ i, d: yuv(S.frame(i), workerData.w, workerData.h) }); parentPort.postMessage(null); }
export async function scanFilm(opt = {}) {
  const o = { ...OPT, ...opt }, hash = createHash('sha1'); for (const f of ['../lijnsim.mjs', '../../js/scan/blad.js', '../../js/demo.js', 'scanfilm.mjs']) hash.update(fs.readFileSync(path.join(here, f))); const file = path.join(dir, `scan-${hash.update(JSON.stringify(o)).digest('hex').slice(0, 12)}.y4m`); if (fs.existsSync(file)) return { file, ...o };
  fs.mkdirSync(dir, { recursive: true }); for (const f of fs.readdirSync(dir)) fs.rmSync(path.join(dir, f)); const size = o.w * o.h * 3 / 2, out = new Array(o.frames);
  await Promise.all([0, 1].map(part => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: { ...o, part } }); w.on('message', m => { if (!m) { w.terminate(); ok(); } else out[m.i] = Buffer.from(m.d); }); w.on('error', no); })));
  const fd = fs.openSync(file + '.deel', 'w'); fs.writeSync(fd, `YUV4MPEG2 W${o.w} H${o.h} F4:1 Ip A1:1 C420jpeg\n`); for (const d of out) { if (d.length !== size) throw Error('beeld mist'); fs.writeSync(fd, 'FRAME\n'); fs.writeSync(fd, d); } fs.closeSync(fd); fs.renameSync(file + '.deel', file); return { file, ...o };
}
if (isMainThread && process.argv[1] === new URL(import.meta.url).pathname) { const t = Date.now(), f = await scanFilm(); console.log(f.file, ((Date.now() - t) / 1000).toFixed(0), 's'); }
