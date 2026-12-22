// v92: boven- of onderkaak herkennen aan de vorm van de scan, zodat je dat niet zelf hoeft in te stellen.
// Binnen de tandboog ligt bij de bovenkaak het verhemelte: overal oppervlak, dat vanaf de voorkam geleidelijk dieper
// wordt. Bij de onderkaak zit daar de tongruimte: geen scan, of vlak achter de kam al de volle diepte (mondbodem, sokkel).
// Geeft { jaw: 'upper' | 'lower', sure: 0–1, cover, drop } of null als de kamlijn niet te vinden is.
import { occlusalAxis, autoLandmarks, vec } from './analysis.js';
const { sub, dot, cross, norm } = vec;

const MOST = 60000; // zoveel driehoeken is genoeg voor een hoogtekaart van 1 mm (een labscan heeft er 300.000)
export function guessJaw(full, axis0 = null) {
  let soup = full; const step = Math.ceil(full.length / 9 / MOST);
  if (step > 1) { const n = Math.floor(full.length / 9 / step); soup = new Float32Array(n * 9); for (let i = 0; i < n; i++) soup.set(full.subarray(i * step * 9, i * step * 9 + 9), i * 9); }
  const axisInfo = axis0 ?? occlusalAxis(soup);
  let lm; try { lm = autoLandmarks(soup, axisInfo); } catch { return null; }
  const N = norm(lm.axis ?? axisInfo.axis), mid = lm.R.map((v, i) => (v + lm.L[i]) / 2);
  let Y = sub(lm.M, mid); Y = norm(sub(Y, N.map(v => v * dot(Y, N)))); const X = cross(Y, N); // Y = naar voren
  const depth = dot(sub(lm.M, mid), Y), half = Math.abs(dot(sub(lm.R, lm.L), X)) / 2;
  if (!(depth > 10 && half > 10)) return null;
  // hoogtekaart (1 mm) van bovenaf, t.o.v. het midden van de boog
  const cell = 1, w = Math.ceil(half + 14), y0 = -14, y1 = Math.ceil(depth + 14), nx = 2 * w + 1, ny = y1 - y0 + 1, H = new Float32Array(nx * ny).fill(-Infinity);
  const put = (x, y, h) => { const i = Math.round(x / cell) + w, j = Math.round(y / cell) - y0; if (i >= 0 && i < nx && j >= 0 && j < ny && h > H[j * nx + i]) H[j * nx + i] = h; };
  for (let o = 0; o < soup.length; o += 9) {
    const p = [0, 3, 6].map(k => { const d = [soup[o + k] - mid[0], soup[o + k + 1] - mid[1], soup[o + k + 2] - mid[2]]; return [dot(d, X), dot(d, Y), dot(d, N)]; });
    const size = Math.max(Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]), Math.hypot(p[1][0] - p[2][0], p[1][1] - p[2][1]), Math.hypot(p[2][0] - p[0][0], p[2][1] - p[0][1]));
    const n = Math.min(40, Math.max(1, Math.ceil(size / 0.7))); // grote (platte) driehoeken vullen meerdere cellen
    for (let a = 0; a <= n; a++) for (let b = 0; b <= n - a; b++) { const u = a / n, v = b / n, t = 1 - u - v; put(t * p[0][0] + u * p[1][0] + v * p[2][0], t * p[0][1] + u * p[1][1] + v * p[2][1], t * p[0][2] + u * p[1][2] + v * p[2][2]); }
  }
  const at = (x, y) => { const i = Math.round(x) + w, j = Math.round(y) - y0; return i >= 0 && i < nx && j >= 0 && j < ny ? H[j * nx + i] : -Infinity; };
  // 1. bedekking: hoeveel van het gebied binnen de boog (10 mm vanaf de kam) is gescand?
  let inside = 0, seen = 0;
  for (let y = 0; y <= depth - 10; y++) { const r = (half - 10) * Math.sqrt(Math.max(0, 1 - (y / depth) ** 2)); for (let x = -r; x <= r; x++) { inside++; if (Number.isFinite(at(x, y))) seen++; } }
  const cover = inside ? seen / inside : 0;
  // 2. verval op de middellijn: hoe diep ligt het oppervlak 6–10 mm achter de voorkam, vergeleken met het diepste punt erachter?
  const top = dot(sub(lm.M, mid), N), prof = [];
  for (let d = 0; d <= depth + 8; d++) { let h = -Infinity; for (let x = -2; x <= 2; x++) h = Math.max(h, at(x, depth - d)); if (Number.isFinite(h)) prof.push([d, top - h]); }
  const near = prof.filter(([d]) => d >= 6 && d <= 10).map(p => p[1]), deep = Math.max(0.5, ...prof.filter(([d]) => d > 10).map(p => p[1]));
  const drop = near.length ? near.reduce((a, b) => a + b, 0) / near.length / deep : 1; // 1 = meteen op volle diepte
  // een smalle hoefijzerscan zonder verhemelte én zonder duidelijke tongruimte kan allebei zijn: dan is 'sure' laag en
  // vraagt het programma het (bedekking telt daarom richting onderkaak minder zwaar)
  const score = (cover - 0.72) * (cover > 0.72 ? 4 : 2) + (0.72 - drop) * 2.5; // > 0 = bovenkaak
  return { jaw: score > 0 ? 'upper' : 'lower', sure: Math.min(1, Math.abs(score)), cover, drop };
}

// kaak uit de bestandsnaam: 'jansen 1234 bk.stl', 'UpperJaw.stl', 'Oberkiefer.ply' (losse afkorting of heel woord)
export function jawFromName(name) {
  const n = ' ' + String(name).replace(/\.[a-z0-9]+$/i, '').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().replace(/[_\-.,()]+/g, ' ') + ' ';
  const up = /( bk[ \d]| boven| upper| maxil| oberk)/.test(n), low = /( ok[ \d]| onder| lower| mandib| unterk)/.test(n);
  return up === low ? null : up ? 'upper' : 'lower';
}
