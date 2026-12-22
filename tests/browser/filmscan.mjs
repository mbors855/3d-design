// v95: nagebootste films voor het scannen zonder laser (gipsmodel op het scanblad, of op tafel zonder blad), als WebM voor
// Chrome. Maken kost ± een halve minuut per film; daarna liggen ze klaar in tests/.film/ (niet in git).
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import '../setup.mjs';
const here = path.dirname(new URL(import.meta.url).pathname), dir = path.join(here, '../.film');
const OPT = { w: 720, h: 1280, frames: 48, surf: 'stippen', ss: 1, blur: 0.7 };
if (!isMainThread) { const { FilmSim } = await import('../filmsim.mjs'), S = new FilmSim(workerData); for (let i = workerData.part; i < S.n; i += 2) parentPort.postMessage({ i, g: S.frame(i) }); parentPort.postMessage(null); }
export async function filmScan(opt = {}) {
  const o = { ...OPT, ...opt }, hash = createHash('sha1'); for (const f of ['../filmsim.mjs', '../lijnsim.mjs', '../../js/scan/blad.js', '../../js/demo.js', 'filmscan.mjs']) hash.update(fs.readFileSync(path.join(here, f))); const file = path.join(dir, `film-${hash.update(JSON.stringify(o)).digest('hex').slice(0, 12)}.webm`); if (fs.existsSync(file)) return { file, ...o };
  fs.mkdirSync(dir, { recursive: true }); const raw = file + '.gray', fd = fs.openSync(raw, 'w');
  await Promise.all([0, 1].map(part => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: { ...o, part } }); w.on('message', m => { if (!m) { w.terminate(); ok(); } else fs.writeSync(fd, m.g, 0, m.g.length, m.i * o.w * o.h); }); w.on('error', no); })));
  fs.closeSync(fd); const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'gray', '-s', `${o.w}x${o.h}`, '-r', '12', '-i', raw, '-c:v', 'libvpx-vp9', '-b:v', '5M', '-deadline', 'realtime', '-cpu-used', '6', '-pix_fmt', 'yuv420p', file + '.deel.webm']); fs.rmSync(raw); if (r.status !== 0) throw Error('ffmpeg: ' + r.stderr); fs.renameSync(file + '.deel.webm', file); return { file, ...o };
}
if (isMainThread && process.argv[1] === new URL(import.meta.url).pathname) { const t = Date.now(); for (const o of [{}, { sheet: false }]) console.log((await filmScan(o)).file); console.log(((Date.now() - t) / 1000).toFixed(0), 's'); }
