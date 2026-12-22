// v96: de film keuren vóór het rekenen. In een paar seconden is te zien of een film genoeg houvast geeft; het rekenen zelf duurt
// 1 à 2 minuten. Gekeken wordt alleen naar het model (op het scanblad: binnen de ring; anders: het midden van het beeld).
import { klt, Mal } from './volgen.js';
import { homography, planarPose } from './camera.js';
import { BY_ID } from './blad.js';

const at = (a, q) => { if (!a.length) return NaN; const s = Float64Array.from(a).sort(); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
const MODEL = 32; // mm: straal van het stuk waar vrijwel elk model onder ligt (de ring is vrij tot 50 mm)

// Waar staat het model in beeld? { x, y, rx, ry, mm } (midden en halve assen in pixels, mm = pixels per mm of null)
export function modelArea(marks, w, h) {
  const from = [], to = []; for (const m of marks ?? []) { const q = BY_ID.get(m.id); if (!q) continue; for (let k = 0; k < 4; k++) { from.push(q.c[k]); to.push(m.c[k]); } }
  if (from.length >= 16) { const K = { f: Math.max(w, h), cx: w / 2, cy: h / 2, k1: 0 }, H = homography(from, to, K); if (H) { const p = (x, y) => { const d = H[6] * x + H[7] * y + H[8]; return [K.cx + K.f * (H[0] * x + H[1] * y + H[2]) / d, K.cy + K.f * (H[3] * x + H[4] * y + H[5]) / d]; }, P = Array.from({ length: 16 }, (_, i) => p(MODEL * Math.cos(i * Math.PI / 8), MODEL * Math.sin(i * Math.PI / 8))), xs = P.map(q => q[0]), ys = P.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); if (x1 > x0 && y1 > y0 && x1 - x0 < 3 * w) return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, rx: (x1 - x0) / 2, ry: (y1 - y0) / 2, mm: Math.max(x1 - x0, y1 - y0) / 2 / MODEL }; } }
  return { x: w / 2, y: h / 2, rx: 0.22 * Math.min(w, h), ry: 0.2 * Math.min(w, h), mm: null };
}
const inside = (A, x, y) => ((x - A.x) / A.rx) ** 2 + ((y - A.y) / A.ry) ** 2 <= 1;

// Licht op het model in één beeld: welk deel is uitgebeten wit, en hoe licht is het in het midden (0–255)
export function lightOf(gray, w, h, A) {
  const n = new Uint32Array(256); let all = 0; for (let y = Math.max(0, Math.floor(A.y - A.ry)); y < Math.min(h, A.y + A.ry); y += 3) for (let x = Math.max(0, Math.floor(A.x - A.rx)); x < Math.min(w, A.x + A.rx); x += 3) if (inside(A, x, y)) { n[gray[y * w + x]]++; all++; }
  if (!all) return { white: 0, mid: 128 }; let s = 0, mid = 0; while (mid < 255 && (s += n[mid]) < all / 2) mid++; let white = 0; for (let v = 250; v < 256; v++) white += n[v]; return { white: white / all, mid };
}
// Hoeveel houvast geeft het oppervlak? Punten verspreid over het model terugzoeken in het volgende bewaarde beeld: op een model
// met tekening lijkt elk stukje sterk op zichzelf, op glad gips blijft alleen ruis over.
export function gripOf(A, B, way, area, { side = 13, r = 10, l = 1 } = {}) {
  const P = [], m = way, M = m ? [m[0], m[1], m[3], m[4]] : [1, 0, 0, 1];
  const look = (p, u, v) => { const q = klt(A, B, p.x, p.y, u, v, { top: 4, low: 1, M }); if (!q) return; const s = [q.x, q.y, ...M], c = p.mal.find(B, s, { reach: 6 }) || 0; if (c > p.c) { p.c = c; p.du = s[0] - p.u0; p.dv = s[1] - p.v0; } };
  for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) {
    const x = area.x + area.rx * (2 * (i + 0.5) / side - 1), y = area.y + area.ry * (2 * (j + 0.5) / side - 1); if (!inside(area, x, y) || x < 30 || y < 30 || x > A.w - 30 || y > A.h - 30) continue;
    const p = { x, y, c: 0, u0: m ? m[0] * x + m[1] * y + m[2] : x, v0: m ? m[3] * x + m[4] * y + m[5] : y, mal: new Mal(A, x, y, { r, l }) }; if (p.u0 < 24 || p.v0 < 24 || p.u0 > B.w - 24 || p.v0 > B.h - 24) continue; P.push(p); if (p.mal.ok) look(p, p.u0, p.v0);
  }
  // hoge delen van het model schuiven anders dan de tafel: wat niet gevonden is nog eens zoeken vanaf de buren die wel lukten
  for (let round = 0; round < 3; round++) { const good = P.filter(p => p.c > 0.8); for (const p of P) if (p.c < 0.7 && p.mal.ok) { const near = good.map(q => [Math.hypot(q.x - p.x, q.y - p.y), q]).sort((a, b) => a[0] - b[0]).slice(0, 3); for (const [, q] of near) if (p.c < 0.7) look(p, p.u0 + q.du, p.v0 + q.dv); } }
  return P.map(p => p.c);
}

// Hoe ver ging de camera om het model heen (graden)? Met het blad uit de stand van de camera; zonder blad uit de draaiing van het
// beeld van stap tot stap (alleen als die stappen bijna allemaal te volgen zijn, anders null).
export function wentAround(keys, w, h) {
  const K = { f: 0.88 * Math.max(w, h), cx: w / 2, cy: h / 2, k1: 0 }, az = []; for (const k of keys) { if (!(k.marks?.length >= 4)) continue; const pts = [], uv = []; for (const m of k.marks) BY_ID.get(m.id).c.forEach((X, i) => { pts.push(X); uv.push(m.c[i]); }); const p = planarPose(K, pts, uv); if (p) az.push(Math.atan2(-(p.R[1] * p.t[0] + p.R[4] * p.t[1] + p.R[7] * p.t[2]), -(p.R[0] * p.t[0] + p.R[3] * p.t[1] + p.R[6] * p.t[2])) * 180 / Math.PI); }
  if (az.length >= 0.6 * keys.length && az.length > 2) { az.sort((a, b) => a - b); let gap = az[0] + 360 - az[az.length - 1]; for (let i = 1; i < az.length; i++) gap = Math.max(gap, az[i] - az[i - 1]); return gap < 45 ? 360 : 360 - gap; }
  let sum = 0, lo = 0, hi = 0, n = 0; for (const k of keys.slice(1)) if (k.way?.sure) { const [a, b, , c, e] = k.way; sum += Math.atan2(c - b, a + e) * 180 / Math.PI / 0.8; lo = Math.min(lo, sum); hi = Math.max(hi, sum); n++; } // 0,8: van schuin boven draait het beeld wat minder dan de camera
  return n >= 0.8 * (keys.length - 1) && n > 2 ? Math.min(360, hi - lo) : null;
}

// Grenzen, getoetst op tien nagebootste films van 1080 × 1920, samengedrukt zoals op een telefoon. grip: het deel van het model dat
// in het volgende beeld terug te vinden is. Films tot 0,60 gaven een scan met 13–29 % binnen
// 0,2 mm, films rond 0,78 34–48 %, films vanaf 0,88 64–78 %.
export const GRENS = { grip: [0.68, 0.85], rond: 270, wit: 0.1, donker: 55, wazig: 0.35, klein: 4.5 };
// Het oordeel over een gelezen film: { oordeel: 'goed' | 'let' | 'slecht', punten: [wat er niet goed is, het ergste eerst], maten }
export function keur(film, { pairs = 14 } = {}) {
  const keys = film.keys, [w, h] = film.size ?? [0, 0], out = [], put = (id, erg) => out.push({ id, erg }), maten = { beelden: keys.length };
  if (keys.length < 5) { put('kort', 3); return { oordeel: 'slecht', punten: ['kort'], maten }; }
  // Houvast meten bij beeldparen waarvan de beweging zeker is: daar komt een laag getal van het oppervlak, niet van het zoeken.
  // Zijn die er bijna niet, dan de beste tien procent van de andere paren (die geven op dezelfde films dezelfde grens).
  const areas = keys.map(k => modelArea(k.marks, w, h)), all = keys.slice(1).map((k, i) => i), sure = all.filter(i => keys[i + 1].way?.sure), use = sure.length >= 3 ? sure : all, n = Math.min(pairs, use.length), G = [];
  for (let q = 0; q < n; q++) { const i = use[Math.floor((q + 0.5) * use.length / n)], g = gripOf(keys[i], keys[i + 1], keys[i + 1].way?.sure ? keys[i + 1].way : null, areas[i]); if (g.length > 20) G.push(g.filter(v => v > 0.7).length / g.length); }
  if (G.length) { maten.grip = at(G, use === sure ? 0.5 : 0.9); if (maten.grip < GRENS.grip[0]) put('glad', 3); else if (maten.grip < GRENS.grip[1]) put('glad', 1); }
  const L = keys.map(k => k.light).filter(Boolean); maten.wit = at(L.map(l => l.white), 0.5) || 0; maten.licht = at(L.map(l => l.mid), 0.5); if (maten.wit > GRENS.wit) put('wit', maten.wit > 0.3 ? 2.5 : 1.5); else if (maten.licht < GRENS.donker) put('donker', 1.5);
  const s = film.sharp, ref = at(s, 0.75); maten.wazig = s.filter(v => v < 0.55 * ref).length / Math.max(1, s.length); if (maten.wazig > GRENS.wazig) put('wazig', 2);
  const mm = areas.map(a => a.mm).filter(Boolean); maten.mm = mm.length >= 0.6 * keys.length ? at(mm, 0.5) : null; if (maten.mm && maten.mm < GRENS.klein) put('klein', 1);
  maten.rond = wentAround(keys, w, h); if (maten.rond != null && maten.rond < GRENS.rond) put('rond', maten.rond < 120 ? 2 : 1);
  out.sort((a, b) => b.erg - a.erg); return { oordeel: !out.length ? 'goed' : out[0].erg >= 2.5 ? 'slecht' : 'let', punten: out.map(p => p.id), maten };
}
