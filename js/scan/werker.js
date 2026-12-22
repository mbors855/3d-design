// v92: de lijnscan rekent in een eigen thread, zodat het camerabeeld vloeiend blijft lopen.
import { Scan } from './meting.js';
const scan = new Scan(); let tick = 0;
onmessage = e => {
  const m = e.data;
  try {
    if (m.type === 'frame') {
      const t = performance.now(), r = scan.frame(new Uint8ClampedArray(m.buf), m.w, m.h, { record: m.record, t: m.t }), out = { type: 'info', ...r, ms: performance.now() - t, buf: m.buf, frames: scan.frames.length }, move = [m.buf];
      if (r.line) { const n = r.line.length / 4, st = Math.max(1, Math.floor(n / 500)), L = new Float32Array(Math.ceil(n / st) * 2); for (let i = 0, o = 0; i < n; i += st) { L[o++] = r.line[i * 4]; L[o++] = r.line[i * 4 + 1]; } out.line = L; move.push(L.buffer); }
      if (m.record && tick++ % 6 === 0) { out.coverage = scan.coverage(); move.push(out.coverage.map.buffer); }
      postMessage(out, move);
    } else if (m.type === 'reset') { scan.reset(); postMessage({ type: 'reset' }); }
    else if (m.type === 'build') { const r = scan.build({ scale: m.scale, tell: v => postMessage({ type: 'progress', v }) }); postMessage({ type: 'built', ...r }, [r.soup.buffer, r.coverage.map.buffer]); }
  } catch (err) { postMessage({ type: 'error', during: m.type, message: err?.message ?? String(err), buf: m.buf }, m.buf ? [m.buf] : []); }
};
