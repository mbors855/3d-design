// v92: merktekens van het scanblad vinden in een beeld: donkere vlekken → vierhoek → code lezen → randen op een fractie van
// een pixel. Werkt op een grijsbeeld (Uint8Array, w × h); het zoeken gebeurt op halve grootte, het nameten op het volle beeld.
import { CODES, BY_ID, MARKERS } from './blad.js';

const rot = c => { let o = 0; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if (c >> (y * 4 + x) & 1) o |= 1 << (x * 4 + (3 - y)); return o; };
const bits = n => { let c = 0; while (n) { n &= n - 1; c++; } return c; };
const TABLE = MARKERS.map(m => { const r = [CODES[m.id]]; for (let k = 0; k < 3; k++) r.push(rot(r[k])); return { id: m.id, r }; });
const look = code => { let b = null; for (const t of TABLE) for (let k = 0; k < 4; k++) { const d = bits(code ^ t.r[k]); if (d <= 1 && (!b || d < b.d)) b = { id: t.id, turn: k, d }; } return b; };

const buf = { n: 0 }; // werkgeheugen hergebruiken tussen beelden
function work(n) { if (buf.n < n) Object.assign(buf, { n, half: new Uint8Array(n), sum: new Uint32Array(n + 8192), lab: new Int32Array(n), stack: new Int32Array(n) }); return buf; }

// vierhoek uit vier hoekpunten: zet (u,v) in het eenheidsvierkant om naar het beeld (projectief)
function quadMap(q) {
  const [a, b, c, d] = q, dx1 = b[0] - c[0], dx2 = d[0] - c[0], dy1 = b[1] - c[1], dy2 = d[1] - c[1], sx = a[0] - b[0] + c[0] - d[0], sy = a[1] - b[1] + c[1] - d[1], den = dx1 * dy2 - dx2 * dy1; if (Math.abs(den) < 1e-9) return null;
  const g = (sx * dy2 - dx2 * sy) / den, h = (dx1 * sy - sx * dy1) / den, e = [b[0] - a[0] + g * b[0], d[0] - a[0] + h * d[0], a[0], b[1] - a[1] + g * b[1], d[1] - a[1] + h * d[1], a[1]];
  return (u, v) => { const w = g * u + h * v + 1; return [(e[0] * u + e[1] * v + e[2]) / w, (e[3] * u + e[4] * v + e[5]) / w]; };
}
export function findMarkers(gray, w, h, { scale = Math.max(w, h) > 1100 ? 2 : 1, minSide = 9 } = {}) {
  const sw = Math.floor(w / scale), sh = Math.floor(h / scale), n = sw * sh, { half, sum, lab, stack } = work(n); let G = gray;
  if (scale === 2) { G = half; for (let y = 0, o = 0; y < sh; y++) { let p = y * 2 * w; for (let x = 0; x < sw; x++, p += 2, o++) G[o] = (gray[p] + gray[p + 1] + gray[p + w] + gray[p + w + 1] + 2) >> 2; } }
  // plaatselijke drempel: donkerder dan het gemiddelde van de omgeving (integraalbeeld)
  const W1 = sw + 1; sum.fill(0, 0, W1); for (let y = 0; y < sh; y++) { let r = 0; sum[(y + 1) * W1] = 0; for (let x = 0; x < sw; x++) { r += G[y * sw + x]; sum[(y + 1) * W1 + x + 1] = sum[y * W1 + x + 1] + r; } }
  const R = Math.max(8, Math.round(Math.max(sw, sh) / 28)); lab.fill(0, 0, n);
  for (let y = 0; y < sh; y++) { const y0 = Math.max(0, y - R), y1 = Math.min(sh, y + R + 1); for (let x = 0; x < sw; x++) { const x0 = Math.max(0, x - R), x1 = Math.min(sw, x + R + 1), area = (x1 - x0) * (y1 - y0), m = sum[y1 * W1 + x1] - sum[y0 * W1 + x1] - sum[y1 * W1 + x0] + sum[y0 * W1 + x0]; if (G[y * sw + x] * area < m * 0.8 - area * 4) lab[y * sw + x] = -1; } }
  const out = [], maxA = n / 40;
  for (let i0 = 0; i0 < n; i0++) {
    if (lab[i0] !== -1) continue;
    let top = 0, cnt = 0; stack[top++] = i0; lab[i0] = 1; let x0 = sw, x1 = 0, y0 = sh, y1 = 0; const px = [];
    while (top) { const i = stack[--top], x = i % sw, y = (i - x) / sw; if (cnt++ < 20000) px.push(i); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (x > 0 && lab[i - 1] === -1) { lab[i - 1] = 1; stack[top++] = i - 1; } if (x < sw - 1 && lab[i + 1] === -1) { lab[i + 1] = 1; stack[top++] = i + 1; } if (y > 0 && lab[i - sw] === -1) { lab[i - sw] = 1; stack[top++] = i - sw; } if (y < sh - 1 && lab[i + sw] === -1) { lab[i + sw] = 1; stack[top++] = i + sw; } }
    if (cnt < minSide * minSide * 0.35 || cnt > maxA || x1 - x0 < minSide * 0.7 || y1 - y0 < minSide * 0.45 || x0 < 1 || y0 < 1 || x1 > sw - 2 || y1 > sh - 2) continue;
    // hoekpunten: verst van het midden, verst daarvan, en aan weerszijden van die diagonaal
    let mx = 0, my = 0; for (const i of px) { mx += i % sw; my += Math.floor(i / sw); } mx /= px.length; my /= px.length;
    const far = f => { let b = -Infinity, p = null; for (const i of px) { const x = i % sw, y = Math.floor(i / sw), v = f(x, y); if (v > b) { b = v; p = [x, y, v]; } } return p; };
    const a = far((x, y) => (x - mx) ** 2 + (y - my) ** 2), c = far((x, y) => (x - a[0]) ** 2 + (y - a[1]) ** 2), nx = -(c[1] - a[1]), ny = c[0] - a[0], l = Math.hypot(nx, ny) || 1, b = far((x, y) => ((x - a[0]) * nx + (y - a[1]) * ny) / l), d = far((x, y) => -((x - a[0]) * nx + (y - a[1]) * ny) / l);
    if (b[2] < l * 0.12 || d[2] < l * 0.12) continue;
    let q = [a, b, c, d].map(p => [p[0], p[1]]); const ar = q.reduce((s, p, i) => { const r = q[(i + 1) % 4]; return s + p[0] * r[1] - r[0] * p[1]; }, 0) / 2; if (ar < 0) q.reverse(); // met de klok mee in het beeld (y omlaag)
    const A = Math.abs(ar); if (A < minSide * minSide * 0.45 || cnt > A * 1.5 + 12 || cnt < A * 0.3) continue;
    if (Math.min(...q.map((p, i) => Math.hypot(p[0] - q[(i + 1) % 4][0], p[1] - q[(i + 1) % 4][1]))) < minSide * 0.55) continue;
    q = q.map(p => [(p[0] + 0.5) * scale - 0.5, (p[1] + 0.5) * scale - 0.5]);
    const fine = refine(gray, w, h, q, scale); if (!fine) continue; const code = read(gray, w, h, fine); if (!code) continue;
    // hoeken op volgorde van het blad (linksboven, rechtsboven, rechtsonder, linksonder van het teken)
    const c4 = [0, 1, 2, 3].map(k => fine[(k + code.turn) % 4]); out.push({ id: code.id, on: BY_ID.get(code.id).on, c: c4, side: Math.sqrt(A) * scale, white: code.white });
  }
  const seen = new Map(); for (const m of out) if (!seen.has(m.id) || seen.get(m.id).side < m.side) seen.set(m.id, m); return [...seen.values()];
}
const sample = (g, w, h, x, y) => { const i = Math.floor(x), j = Math.floor(y); if (i < 0 || j < 0 || i >= w - 1 || j >= h - 1) return NaN; const u = x - i, v = y - j, o = j * w + i; return (g[o] * (1 - u) + g[o + 1] * u) * (1 - v) + (g[o + w] * (1 - u) + g[o + w + 1] * u) * v; };
// Camera's bewaren licht niet recht evenredig (gamma): de overgang lijkt dan naar de donkere kant te liggen, waardoor elk
// teken rondom 0,4 pixel te klein gemeten werd. Daarom eerst terug naar lichtsterkte.
const LIN = Float32Array.from({ length: 256 }, (_, v) => 255 * (v / 255) ** 2.2);
const light = (g, w, h, x, y) => { const i = Math.floor(x), j = Math.floor(y); if (i < 0 || j < 0 || i >= w - 1 || j >= h - 1) return NaN; const u = x - i, v = y - j, o = j * w + i; return (LIN[g[o]] * (1 - u) + LIN[g[o + 1]] * u) * (1 - v) + (LIN[g[o + w]] * (1 - u) + LIN[g[o + w + 1]] * u) * v; };
// randen nameten: langs elke zijde dwarsprofielen, de overgang wit → zwart als zwaartepunt van de helling, lijn erdoor
function refine(g, w, h, q0, scale) {
  let q = q0;
  for (let round = 0; round < 2; round++) {
    const reach = round ? 2.5 : 2.5 * scale + 1, L = [];
    for (let k = 0; k < 4; k++) {
      const a = q[k], b = q[(k + 1) % 4], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 6) return null; const tx = (b[0] - a[0]) / len, ty = (b[1] - a[1]) / len, nx = ty, ny = -tx; // naar buiten (met de klok mee, y omlaag)
      const n = Math.max(8, Math.min(40, Math.round(len * 0.7))), pts = [];
      for (let i = 0; i < n; i++) {
        const s = len * (0.1 + 0.8 * (i + 0.5) / n), px = a[0] + tx * s, py = a[1] + ty * s, st = 0.5; let sw = 0, sd = 0, prev = NaN, bad = false;
        for (let d = -reach; d <= reach + 1e-9; d += st) { const v = light(g, w, h, px + nx * d, py + ny * d); if (Number.isNaN(v)) { bad = true; break; } if (!Number.isNaN(prev)) { const r = v - prev; if (r > 2) { sw += r; sd += r * (d - st / 2); } } prev = v; }
        if (!bad && sw > 18) { const d = sd / sw; pts.push([px + nx * d, py + ny * d]); }
      }
      if (pts.length < 5) return null; let fit = line(pts); for (let r = 0; r < 2; r++) { const e = pts.map(p => Math.abs(p[0] * fit[0] + p[1] * fit[1] - fit[2])), lim = Math.max(0.15, 2.2 * med(e)), keep = pts.filter((_, i) => e[i] <= lim); if (keep.length < 5) break; fit = line(keep); }
      L.push(fit);
    }
    const nq = [0, 1, 2, 3].map(k => cross(L[(k + 3) % 4], L[k])); if (nq.some((p, i) => !p || Math.hypot(p[0] - q[i][0], p[1] - q[i][1]) > 5 * scale + 3)) return null; q = nq;
  }
  return q;
}
const med = a => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
function line(p) { let x = 0, y = 0; for (const q of p) { x += q[0]; y += q[1]; } x /= p.length; y /= p.length; let a = 0, b = 0, c = 0; for (const q of p) { const u = q[0] - x, v = q[1] - y; a += u * u; b += u * v; c += v * v; } const t = 0.5 * Math.atan2(2 * b, a - c), n = [-Math.sin(t), Math.cos(t)]; return [n[0], n[1], n[0] * x + n[1] * y]; }
function cross(a, b) { const d = a[0] * b[1] - a[1] * b[0]; return Math.abs(d) < 1e-6 ? null : [(a[2] * b[1] - a[1] * b[2]) / d, (a[0] * b[2] - a[2] * b[0]) / d]; }
function read(g, w, h, q) { // code lezen: gemiddelde van 5 punten per vakje, drempel halverwege rand (zwart) en omgeving (wit)
  const M = quadMap(q); if (!M) return null; const at = (x, y) => { let s = 0; for (const [a, b] of [[0, 0], [-0.2, -0.2], [0.2, -0.2], [0.2, 0.2], [-0.2, 0.2]]) { const p = M((x + 0.5 + a) / 6, (y + 0.5 + b) / 6); s += sample(g, w, h, p[0], p[1]); } return s / 5; };
  let black = 0, white = 0, worst = -1; const rim = []; for (let k = 0; k < 6; k++) { rim.push(at(k, 0), at(k, 5)); if (k && k < 5) rim.push(at(0, k), at(5, k)); } for (const v of rim) { if (Number.isNaN(v)) return null; black += v / rim.length; worst = Math.max(worst, v); }
  const out = []; for (let k = 0; k < 6; k++) out.push(at(k, -0.75), at(k, 5.75), at(-0.75, k), at(5.75, k)); out.sort((a, b) => a - b); white = out[Math.floor(out.length * 0.6)]; if (!(white - black > 25) || worst > (black + white) / 2) return null;
  const t = (black + white) / 2; let code = 0; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if (at(x + 1, y + 1) > t) code |= 1 << (y * 4 + x); const r = look(code); if (!r) return null; return { id: r.id, turn: r.turn, white };
}
