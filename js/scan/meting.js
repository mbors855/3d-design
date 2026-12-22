// v92: het verloop van een lijnscan, los van de pagina: beelden erin, punten en oppervlak eruit. Draait in een worker
// (werker.js) en in de tests. Per beeld worden alleen merktekens en laserpieken bewaard; aan het eind wordt het brandpunt uit
// alle beelden samen opnieuw bepaald en wordt elk beeld nog eens nauwkeurig uitgerekend.
import { findMarkers } from './merk.js';
import { BY_ID, DISC } from './blad.js';
import { calibrate, planarPose, unapply } from './camera.js';
import { laserPeaks, keepChains, triangulate } from './laser.js';
import { Cloud, orient, surface, peel } from './vlak.js';
import { weld, tidySheet, toSoup } from '../mesh.js';
import { fillInnerHoles, removeFringes } from '../border.js';

const sheets = ms => { const o = { disc: { pts: [], uv: [] }, wall: { pts: [], uv: [] } }; for (const m of ms) BY_ID.get(m.id).c.forEach((X, k) => { o[m.on].pts.push(X); o[m.on].uv.push(m.c[k]); }); return o; };
const MAP = 2 * (DISC.free + 4) + 1; // bovenaanzicht 1 mm per vakje
const beam = w => Math.max(0.4, (w - 0.7) / 1.25); // gemeten breedte op wit papier → zichtbare breedte van de lijn (overstraling eraf, geijkt op de nabootsing)
export const MAX_SPEED = 16; // graden per seconde: sneller, en het model verschuift tijdens het uitlezen van één beeld te veel

export class Scan {
  constructor() { this.reset(); }
  reset() { this.frames = []; this.views = []; this.K = null; this.size = null; this.map = new Float32Array(MAP * MAP).fill(-1); this.turn = { l: new Uint8Array(36), r: new Uint8Array(36) }; this.count = 0; this.red = null; this.last = null; this.seen = null; this.prev = null; this.lines = new Map(); }
  grayOf(rgba, n) { if (!this.gray || this.gray.length < n) this.gray = new Uint8Array(n); const g = this.gray; for (let i = 0, o = 0; i < n; i++, o += 4) g[i] = (rgba[o] * 77 + rgba[o + 1] * 150 + rgba[o + 2] * 29) >> 8; return g; }
  // Eén beeld. record = meetellen, t = tijdstip (ms) voor de draaisnelheid; geeft wat de pagina laat zien.
  frame(rgba, w, h, { record = false, t = null } = {}) {
    if (this.size && (this.size[0] !== w || this.size[1] !== h)) this.reset(); this.size = [w, h];
    const ms = findMarkers(this.grayOf(rgba, w * h), w, h), v = sheets(ms), nd = v.disc.pts.length / 4, nw = v.wall.pts.length / 4, info = { disc: nd, wall: nw, quads: ms.map(m => m.c), white: ms.map(m => m.white).sort((a, b) => a - b)[ms.length >> 1] ?? 0, laser: 0, points: 0, total: this.count, deg: null, ready: false };
    if (nd < 5 || nw < 3) return { ...info, why: nd < 5 ? 'schijf' : 'wand' };
    // precies hetzelfde beeld nog eens (camera of film levert minder beelden dan er gevraagd worden): niet dubbel tellen
    const uv = v.disc.uv, dup = this.seen?.length === uv.length && uv.every((p, i) => p[0] === this.seen[i][0] && p[1] === this.seen[i][1]); this.seen = uv; if (dup && this.prev) return { ...this.prev, total: this.count, dup };
    const r0 = this.measure(rgba, w, h, v, info, record, t); this.prev = r0; return r0;
  }
  measure(rgba, w, h, v, info, record, t) {
    // brandpunt: tijdens het opstellen uit een handvol beelden, daarna vast (aan het eind nog eens uit alles)
    if (!this.K) { this.views.push(v); if (this.views.length > 8) this.views.shift(); if (this.views.length < 4) return { ...info, why: 'meten' }; const c = calibrate(this.views, w, h); if (!c || c.rms > 1.2) return { ...info, why: 'meten' }; this.K = c.K; this.rms = c.rms; }
    else if (!record && this.views.length < 12 && this.frames.length === 0) { this.views.push(v); if (this.views.length === 12) { const c = calibrate(this.views, w, h); if (c && c.rms < 1.2) { this.K = c.K; this.rms = c.rms; } } }
    const disc = planarPose(this.K, v.disc.pts, v.disc.uv), wall = planarPose(this.K, v.wall.pts, v.wall.uv); if (!disc || !wall || disc.rms > 2.5 || wall.rms > 2.5) return { ...info, why: 'meten' };
    const eye = unapply(disc, [0, 0, 0]); info.high = Math.atan2(eye[2], Math.hypot(eye[0], eye[1])) * 180 / Math.PI; info.dist = Math.hypot(...eye); // stand van de telefoon: graden boven de schijf, mm
    // zoekgebied: schijf en wandkaart
    let x0 = w, y0 = h, x1 = 0, y1 = 0; for (const q of [...v.disc.uv, ...v.wall.uv]) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); } const pad = 12, box = [x0 - pad, Math.max(0, y0 - 60), x1 + pad, y1 + pad], d = Math.max(6, Math.min(22, Math.round(1.7 * this.K.f / disc.t[2])));
    // rode of groene laser: één keer uitzoeken welke een doorlopende lijn geeft
    const get = red => keepChains(laserPeaks(rgba, w, h, { box, d, red })); let pk;
    if (this.red == null) { const a = get(true), b = get(false); if (Math.max(a.length, b.length) < 4 * 60) pk = a; else { this.red = a.length >= b.length; pk = this.red ? a : b; } } else pk = get(this.red);
    info.laser = pk.length / 4; info.line = pk; const r = triangulate(this.K, disc, wall, pk), deg = (this.angle(disc, wall) * 180 / Math.PI + 360) % 360; info.deg = deg; info.side = r.normal ? this.side(r, disc) : null;
    if (r.why) return { ...info, why: r.why === 'vlak' ? 'vlak' : 'laser-' + r.why };
    info.ready = true; info.angle = r.angle; info.off = r.off; info.wide = beam(r.width); // off: hoe ver loopt de lijn langs het midden van de schijf (mm); wide: hoe breed is hij
    info.points = r.points.length; info.err = r.err;
    // te snel gedraaid sinds het vorige beeld? dan schuift het beeld tijdens het uitlezen: niet meetellen
    const step = this.last == null ? 0 : Math.abs(((deg - this.last.deg + 540) % 360) - 180), dt = this.last?.t != null && t != null ? (t - this.last.t) / 1000 : 0; this.last = { deg, t }; info.speed = dt > 0 ? step / dt : 0; if (info.speed > MAX_SPEED) return { ...info, why: 'snel' };
    // staat de schijf stil, dan ligt de lijn steeds op dezelfde plek: zes keer is genoeg (ruis middelen), meer kost alleen geheugen
    const line = `${Math.round(Math.atan2(r.normal[1], r.normal[0]) * 180 / Math.PI)},${Math.round(r.off * 2)},${info.side}`, often = this.lines.get(line) ?? 0;
    if (record && r.points.length && often < 6) {
      this.lines.set(line, often + 1);
      this.frames.push({ v, pk, deg }); this.count += r.points.length; info.total = this.count; const t = this.turn[info.side === 'r' ? 'r' : 'l']; t[Math.floor(deg / 10) % 36] = Math.min(255, t[Math.floor(deg / 10) % 36] + 1);
      for (const p of r.points) { const i = Math.round(p[0]) + (MAP >> 1), j = Math.round(p[1]) + (MAP >> 1); if (i >= 0 && j >= 0 && i < MAP && j < MAP) this.map[j * MAP + i] = Math.max(this.map[j * MAP + i], p[2]); }
    }
    return info;
  }
  // draaiing van de schijf ten opzichte van de wandkaart (rad)
  angle(disc, wall) { const x = [disc.R[0], disc.R[3], disc.R[6]], a = x[0] * wall.R[0] + x[1] * wall.R[3] + x[2] * wall.R[6], b = -(x[0] * wall.R[2] + x[1] * wall.R[5] + x[2] * wall.R[8]); return Math.atan2(b, a); }
  // komt de laser van links of van rechts van de camera? (de lijn loopt dan op het blad de andere kant op)
  side(r, disc) { const n = r.normal, c = r.cam, q = n[0] * c[0] + n[1] * c[1] + n[2] * c[2] < 0 ? -1 : 1, cross = (c[0] * n[1] - c[1] * n[0]) * q; return cross > 0 ? 'l' : 'r'; }
  coverage() { let l = 0, r = 0; for (let i = 0; i < 36; i++) { if (this.turn.l[i]) l++; if (this.turn.r[i]) r++; } return { map: this.map.slice(), size: MAP, left: [...this.turn.l].map(v => v > 0), right: [...this.turn.r].map(v => v > 0), done: (l + r) / 72, l: l / 36, r: r / 36 }; }
  // Alles samen uitrekenen. scale = gemeten lengte van de 100-mm-lijn / 100. tell(deel) meldt voortgang 0–1.
  build({ scale = 1, tell = () => {}, step = 0.4 } = {}) {
    const [w, h] = this.size ?? [0, 0], F = this.frames; if (F.length < 8) throw Error('Te weinig beelden. Draai de schijf een hele ronde terwijl de laserlijn over het model loopt.');
    const pick = F.filter((_, i) => i % Math.max(1, Math.floor(F.length / 30)) === 0).map(f => f.v), c = calibrate(pick, w, h); if (c && c.rms < 1.2) { this.K = c.K; this.rms = c.rms; } tell(0.1);
    // rond de as van de schijf komt de lijn in elk beeld langs: hooguit 5 punten per vakje van 0,25 mm (scheelt de helft van de
    // rekentijd); is het vakje vol, dan maakt het zwakste punt plaats voor een duidelijk beter
    const C = new Cloud(), errs = [], box = new Map(); let used = 0;
    const put = (p, cam) => {
      const k = (Math.floor(p[0] * 4) + 400) * 800000 + (Math.floor(p[1] * 4) + 400) * 1000 + Math.floor(p[2] * 4), l = box.get(k), w = p[3] * Math.min(1, p[4] / 120), at = [p[0] * scale, p[1] * scale, p[2] * scale, cam[0], cam[1], cam[2], w];
      if (!l) box.set(k, [C.n]); else if (l.length < 5) l.push(C.n); else { let low = l[0]; for (const i of l) if (C.w[i] < C.w[low]) low = i; if (C.w[low] < 0.6 * w) C.set(low, ...at); return; } C.add(...at);
    };
    const seen = [], widths = []; F.forEach((f, i) => { const disc = planarPose(this.K, f.v.disc.pts, f.v.disc.uv), wall = planarPose(this.K, f.v.wall.pts, f.v.wall.uv); if (i % 50 === 0) tell(0.1 + 0.5 * i / F.length); if (!disc || !wall) return; const r = triangulate(this.K, disc, wall, f.pk); if (!r.why) { seen.push(r); errs.push(r.err); widths.push(beam(r.width)); } });
    // beelden waarin de lijn op de wand en op de schijf minder goed bij elkaar passen dan gewoonlijk: niet meerekenen
    errs.sort((a, b) => a - b); const good = Math.max(0.06, 6 * (errs[errs.length >> 1] ?? 0)); for (const r of seen) if (r.err <= good) { used++; for (const p of r.points) put(p, r.cam); }
    const o = orient(C); tell(0.75); let soup = surface(C, o, { step }); tell(0.95); soup = largest(peel(soup, C, o)); if (tooSmall(soup)) throw Error('Er zijn te weinig punten op het model gemeten. Staat het model in het midden van de schijf en loopt de laserlijn eroverheen?');
    const missing = gaps(soup), net = finish(soup); tell(1); return { soup: net.soup, filled: net.filled, gaps: missing, frames: used, points: o.kept, noise: o.noise, rms: this.rms, plane: errs[errs.length >> 1] ?? 0, wide: widths.sort((a, b) => a - b)[widths.length >> 1] ?? 0, coverage: this.coverage() };
  }
}
// minder dan ± 12 cm² of korter dan 35 mm: dat is geen kaakmodel maar wat losse ruis
function tooSmall(s) { let a = 0; const lo = [Infinity, Infinity], hi = [-Infinity, -Infinity]; for (let i = 0; i < s.length; i += 9) { const u = [s[i + 3] - s[i], s[i + 4] - s[i + 1], s[i + 5] - s[i + 2]], v = [s[i + 6] - s[i], s[i + 7] - s[i + 1], s[i + 8] - s[i + 2]]; a += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2; for (let k = 0; k < 2; k++) { lo[k] = Math.min(lo[k], s[i + k]); hi[k] = Math.max(hi[k], s[i + k]); } } return a < 1200 || Math.max(hi[0] - lo[0], hi[1] - lo[1]) < 35; }
// Het net afwerken zoals bij elke scan: één samenhangend vel, gaten tot 12 mm dicht met een glad vlak, franjes aan de rand weg.
// filled = welk deel van het oppervlak is aangevuld (dus niet gemeten).
export function finish(soup) {
  const part = (m, from) => { const P = m.positions, f = m.indices; let a = 0; for (let t = from; t < f.length; t += 3) { const [i, j, k] = [f[t] * 3, f[t + 1] * 3, f[t + 2] * 3], u = [0, 1, 2].map(q => P[j + q] - P[i + q]), v = [0, 1, 2].map(q => P[k + q] - P[i + q]); a += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2; } return a; };
  let mesh = tidySheet(weld(soup, 1e-5)).mesh, added = 0; for (let k = 0; k < 2; k++) { const n = mesh.indices.length, r = fillInnerHoles(mesh, { maxSize: 12 }); if (r.filled) added += part(r.mesh, n); mesh = k ? r.mesh : removeFringes(r.mesh, 0.7).mesh; }
  return { soup: toSoup(tidySheet(mesh).mesh), filled: added / (part(mesh, 0) || 1) };
}
// Welk deel van het bovenaanzicht is niet gemeten? Vakjes van 1 mm; gaten en spleten tot 8 mm breed tellen als gemist.
export function gaps(soup) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (let i = 0; i < soup.length; i += 3) { x0 = Math.min(x0, soup[i]); x1 = Math.max(x1, soup[i]); y0 = Math.min(y0, soup[i + 1]); y1 = Math.max(y1, soup[i + 1]); } if (!(x1 > x0)) return 1;
  const R = 4, w = Math.ceil(x1 - x0) + 2 * R + 3, h = Math.ceil(y1 - y0) + 2 * R + 3, full = new Uint8Array(w * h), fat = new Uint8Array(w * h), D = []; for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) if (a * a + b * b <= R * R + 1) D.push(b * w + a);
  for (let i = 0; i < soup.length; i += 3) full[(Math.floor(soup[i + 1] - y0) + R + 1) * w + Math.floor(soup[i] - x0) + R + 1] = 1; let have = 0, all = 0;
  for (let k = 0; k < w * h; k++) if (full[k]) { have++; for (const d of D) fat[k + d] = 1; } for (let k = R * w + R; k < w * h - R * w - R; k++) if (fat[k] && D.every(d => fat[k + d])) all++; return Math.max(0, 1 - have / all);
}
// kleine losse stukjes weg (spiegeling, stof): alles kleiner dan 2 % van het grootste deel
export function largest(soup) {
  const n = soup.length / 9, key = (i) => `${Math.round(soup[i] * 1000)},${Math.round(soup[i + 1] * 1000)},${Math.round(soup[i + 2] * 1000)}`, id = new Map(), par = []; const find = a => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
  const V = new Int32Array(n * 3); for (let i = 0; i < n * 3; i++) { const k = key(i * 3); let v = id.get(k); if (v === undefined) { v = par.length; par.push(v); id.set(k, v); } V[i] = v; } for (let t = 0; t < n; t++) { const a = find(V[t * 3]), b = find(V[t * 3 + 1]), c = find(V[t * 3 + 2]); par[b] = a; par[find(c)] = a; }
  const size = new Map(); for (let t = 0; t < n; t++) { const r = find(V[t * 3]); size.set(r, (size.get(r) ?? 0) + 1); } const big = Math.max(0, ...size.values()), out = []; for (let t = 0; t < n; t++) if (size.get(find(V[t * 3])) >= Math.max(60, big * 0.02)) for (let k = 0; k < 9; k++) out.push(soup[t * 9 + k]); return Float32Array.from(out);
}
