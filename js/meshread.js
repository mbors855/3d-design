// v92: scans openen in de formaten die scanners en scan-apps uitvoeren: STL, PLY en OBJ. Alles wordt een 'soup' (9 getallen
// per driehoek, in millimeters). PLY/OBJ uit een telefoon-app staan vaak in meters: dat wordt herkend en omgerekend.
import { parseSTL } from './stl.js';

const TYPES = { char: ['Int8', 1], int8: ['Int8', 1], uchar: ['Uint8', 1], uint8: ['Uint8', 1], short: ['Int16', 2], int16: ['Int16', 2], ushort: ['Uint16', 2], uint16: ['Uint16', 2], int: ['Int32', 4], int32: ['Int32', 4], uint: ['Uint32', 4], uint32: ['Uint32', 4], float: ['Float32', 4], float32: ['Float32', 4], double: ['Float64', 8], float64: ['Float64', 8] };

export function parsePLY(buffer) {
  const bytes = new Uint8Array(buffer), head = new TextDecoder('latin1').decode(bytes.subarray(0, Math.min(bytes.length, 65536)));
  const end = /end_header\r?\n/.exec(head); if (!/^ply\s/.test(head) || !end) throw Error('Geen geldig PLY-bestand.');
  const els = []; let format = 'ascii';
  for (const l of head.slice(0, end.index).split(/\r?\n/)) {
    const w = l.trim().split(/\s+/);
    if (w[0] === 'format') format = w[1];
    else if (w[0] === 'element') els.push({ name: w[1], count: +w[2], props: [] });
    else if (w[0] === 'property' && els.length) els.at(-1).props.push(w[1] === 'list' ? { list: true, n: w[2], type: w[3], name: w[4] } : { type: w[1], name: w[2] });
  }
  let V = null; const F = [], start = end.index + end[0].length;
  const addFace = idx => { for (let k = 1; k + 1 < idx.length; k++) F.push(idx[0], idx[k], idx[k + 1]); };
  if (format === 'ascii') {
    const L = new TextDecoder().decode(bytes.subarray(start)).split('\n'); let i = 0;
    for (const e of els) {
      const at = n => e.props.findIndex(p => p.name === n), x = at('x'), y = at('y'), z = at('z');
      if (e.name === 'vertex') V = new Float64Array(e.count * 3);
      for (let k = 0; k < e.count; k++) {
        while (i < L.length && !L[i].trim()) i++;
        const w = (L[i++] ?? '').trim().split(/\s+/).map(Number);
        if (e.name === 'vertex') { V[k * 3] = w[x]; V[k * 3 + 1] = w[y]; V[k * 3 + 2] = w[z]; }
        else if (e.name === 'face') { let o = 0; for (const p of e.props) { if (!p.list) { o++; continue; } const n = w[o]; if (/vertex_ind/.test(p.name)) addFace(w.slice(o + 1, o + 1 + n)); o += n + 1; } }
      }
    }
  } else {
    const dv = new DataView(buffer), le = format !== 'binary_big_endian'; let o = start;
    const get = t => { const T = TYPES[t]; if (!T) throw Error(`PLY: onbekend type ${t}.`); const v = dv[`get${T[0]}`](o, le); o += T[1]; return v; };
    for (const e of els) {
      const size = e.props.some(p => p.list) ? 0 : e.props.reduce((a, p) => a + TYPES[p.type][1], 0);
      if (e.name === 'vertex' && size) {
        V = new Float64Array(e.count * 3); const off = {}; let q = 0; for (const p of e.props) { off[p.name] = [q, p.type]; q += TYPES[p.type][1]; }
        const base = o, rd = ['x', 'y', 'z'].map(n => { const [d, t] = off[n]; return [d, `get${TYPES[t][0]}`]; });
        for (let k = 0; k < e.count; k++) for (let c = 0; c < 3; c++) V[k * 3 + c] = dv[rd[c][1]](base + k * size + rd[c][0], le);
        o = base + e.count * size;
      } else if (e.name === 'face') {
        for (let k = 0; k < e.count; k++) for (const p of e.props) { if (!p.list) { get(p.type); continue; } const n = get(p.n), idx = []; for (let j = 0; j < n; j++) idx.push(get(p.type)); if (/vertex_ind/.test(p.name)) addFace(idx); }
      } else if (size) o += size * e.count;
      else for (let k = 0; k < e.count; k++) for (const p of e.props) { if (!p.list) get(p.type); else { const n = get(p.n); for (let j = 0; j < n; j++) get(p.type); } }
    }
  }
  return toSoup(V, F, 'PLY');
}

export function parseOBJ(text) {
  const V = [], F = [];
  for (const l of text.split('\n')) {
    if (l.charCodeAt(0) === 118 && l.charCodeAt(1) === 32) { const w = l.slice(2).trim().split(/\s+/); V.push(+w[0], +w[1], +w[2]); } // 'v '
    else if (l.charCodeAt(0) === 102 && l.charCodeAt(1) === 32) { // 'f '
      const idx = l.slice(2).trim().split(/\s+/).map(q => { const i = parseInt(q, 10); return i < 0 ? V.length / 3 + i : i - 1; });
      for (let k = 1; k + 1 < idx.length; k++) F.push(idx[0], idx[k], idx[k + 1]);
    }
  }
  return toSoup(V, F, 'OBJ');
}
function toSoup(V, F, what) {
  if (!V?.length) throw Error(`${what}-bestand zonder punten.`);
  if (!F.length) throw Error(`Dit ${what}-bestand bevat alleen losse punten, geen oppervlak. Exporteer uit de scanner een mesh (driehoeken).`);
  const n = V.length / 3, out = new Float32Array(F.length * 3); let o = 0;
  for (let t = 0; t < F.length; t += 3) { const a = F[t], b = F[t + 1], c = F[t + 2]; if (!(a >= 0 && b >= 0 && c >= 0 && a < n && b < n && c < n) || a === b || b === c || a === c) continue; for (const v of [a, b, c]) { out[o++] = V[v * 3]; out[o++] = V[v * 3 + 1]; out[o++] = V[v * 3 + 2]; } }
  return o === out.length ? out : out.slice(0, o);
}

// Maat nagaan: een kaak is 4 tot 12 cm. Is het model in meters of centimeters opgeslagen, dan omrekenen naar mm.
export function fixUnits(soup) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < soup.length; i++) { const v = soup[i], k = i % 3; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  const size = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  const f = size > 0.02 && size < 0.5 ? 1000 : size > 2.5 && size < 15 ? 10 : 1;
  if (f === 1) return { soup, factor: 1, size };
  const out = new Float32Array(soup.length); for (let i = 0; i < soup.length; i++) out[i] = soup[i] * f;
  return { soup: out, factor: f, size: size * f };
}

export const MESH_TYPES = /\.(stl|ply|obj)$/i, MESH_ACCEPT = '.stl,.ply,.obj';
// Bestand → { soup, factor }. Het type volgt uit de naam, en bij twijfel uit de inhoud.
export function readMesh(buffer, name = '') {
  const head = new TextDecoder('latin1').decode(new Uint8Array(buffer, 0, Math.min(300, buffer.byteLength)));
  if (/^ply\s/.test(head)) return fixUnits(parsePLY(buffer));
  if (/\.obj$/i.test(name) || /^\s*(#[^\n]*\n\s*)*(mtllib|o |g |v )/.test(head)) return fixUnits(parseOBJ(new TextDecoder().decode(buffer)));
  const soup = parseSTL(buffer); return { soup, factor: 1 }; // STL is in de tandtechniek altijd mm (3Shape, exocad)
}
