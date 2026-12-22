// v95: scannen met alleen een film (zonder laser), los van de pagina: beelden erin, camerastanden en punten eruit. Draait in een
// worker en in de tests. Volgorde: scherpe beelden kiezen → punten volgen → camerastanden → punten in alle beelden nameten.
import { pyramid, corners, klt, Mal } from './volgen.js';
import { bundle, rms, spot, twoView, centre, similar } from './standen.js';
import { refinePose, project, apply, unapply, calibrate, planarPose, mul } from './camera.js';
import { findMarkers } from './merk.js';
import { BY_ID, DISC } from './blad.js';
import { partners, merge } from './diepte.js';
import { Cloud, orient, surface, peel } from './vlak.js';
import { finish, gaps, largest } from './meting.js';
import { lightOf, modelArea } from './keuring.js';

const med = a => { if (!a.length) return NaN; const s = Float64Array.from(a).sort(); return s[s.length >> 1]; };

export class Film {
  constructor({ most = 64 } = {}) { this.most = most; this.reset(); }
  reset() { this.keys = []; this.size = null; this.pool = []; this.step = 0.05; this.seen = 0; this.sharp = []; this.seed = null; }

  // Eén beeld uit de film, op volgorde. Bewaard wordt het scherpste beeld zodra de camera genoeg opgeschoven is.
  add(gray, w, h, t = 0) {
    if (this.size && (this.size[0] !== w || this.size[1] !== h)) this.reset(); this.size = [w, h];
    const F = pyramid(gray, w, h, 6), s = F.sharp; F.t = t; F.i = this.seen++; F.w = w; F.h = h; this.sharp.push(s); const info = { seen: this.seen, sharp: s, move: 0, keys: this.keys.length };
    const last = this.keys[this.keys.length - 1]; if (!last) { this.pool.push(F); if (this.pool.length >= 4) this.commit(); return { ...info, keys: this.keys.length }; } // het eerste beeld: het scherpste van de eerste vier
    if (!this.seed) { this.seed = corners(last, { cell: Math.round(w / 9), border: w * 0.12 }).slice(0, 90).map(p => ({ x: p[0], y: p[1], u: p[0], v: p[1], mal: new Mal(last, p[0], p[1], { r: 10, l: 1 }) })).filter(p => p.mal.ok); this.way = null; this.prev = last; }
    // elk volgpunt: eerst van het vorige beeld naar dit (kleine stap, zelfde draaiing als de vorige stap), dan nameten tegen het
    // laatste sleutelbeeld
    const live = this.seed.filter(p => !p.lost), st = guess(this.prev, F, live.map(p => [p.u, p.v]), this.vel), near = [], go = [];
    if (st) live.forEach((p, k) => { const r = st.hit[k]; if (r) near.push([p.x, p.y, r[0], r[1], p, p.u, p.v]); }); let m = affine(near);
    for (const q of near) { const p = q[4], s = [q[2], q[3], ...(m ? [m[0], m[1], m[3], m[4]] : [1, 0, 0, 1])]; if (p.mal.find(F, s, { reach: 5 }) > 0.7) { p.u = s[0]; p.v = s[1]; go.push([p.x, p.y, s[0], s[1]]); } else { p.u = q[2]; p.v = q[3]; } } m = affine(go) ?? m; if (m && !m.sure) m = null; F.way = m; this.prev = F;
    const v = affine(near.map(q => [q[5], q[6], q[4].u, q[4].v])); this.vel = v?.sure ? v : null; // de stap van het vorige beeld naar dit: voorspelt de volgende
    // hoeveel is het beeld veranderd? verschoven, gedraaid, dichterbij gekomen of scheefgetrokken (andere kijkhoek): 1 = tijd voor een nieuw beeld
    const move = go.length > 5 ? med(go.map(g => Math.hypot(g[2] - g[0], g[3] - g[1]))) / w : 1, part = go.length / Math.max(1, this.seed.length); let turned = 0; if (m) { const [a, b, , c, e] = m, z = Math.sqrt(Math.abs(a * e - b * c)) || 1; turned = Math.max(Math.abs(Math.atan2(c - b, a + e)) / 0.11, Math.hypot(a - e, b + c) / 2 / z / 0.03, Math.abs(Math.log(z)) / 0.07); }
    const far = Math.max(move / this.step, turned * 0.05 / this.step); Object.assign(info, { move, part, far });
    if (far > 0.75 || part < 0.6) this.pool.push(F); if (this.pool.length && (far > 1.2 || part < 0.5 || this.pool.length > 4)) this.commit();
    return { ...info, keys: this.keys.length, sheet: this.marked ?? 0 };
  }
  commit() { const b = this.pool.reduce((a, c) => c.sharp > a.sharp ? c : a, this.pool[0]); this.pool = []; this.seed = null; if (!b) return; b.marks = findMarkers(b.raw.d, b.w, b.h).filter(m => m.on === 'disc'); b.light = lightOf(b.raw.d, b.w, b.h, modelArea(b.marks, b.w, b.h)); b.raw = null; this.keys.push(b); if (b.marks.length >= 4) this.marked = (this.marked ?? 0) + 1; if (this.keys.length > this.most) { this.keys = this.keys.filter((k, i, all) => { if (i % 2) return false; if (i) k.way = join(all[i - 1].way, k.way); return true; }); this.step *= 1.6; } }
  end() { if (this.pool.length) this.commit(); const m = med(this.keys.map(k => k.sharp)), out = []; let way = null; for (const k of this.keys) { way = out.length ? (way ? join(way, k.way) : k.way) : null; if (k.sharp > 0.55 * m) { k.way = way; way = null; out.push(k); } } this.keys = out; this.prev = this.seed = null; return out.length; } // wazige beelden (scherpstellen, snelle beweging) tellen niet mee

  // Punten volgen van sleutelbeeld naar sleutelbeeld. Elk spoor: { f: [beeld], u: [], v: [] }
  follow({ tell = () => {}, cell = 40, r = 10 } = {}) {
    const K = this.keys, [w, h] = this.size, tracks = this.tracks = []; let live = []; this.flow = [];
    for (let i = 0; i < K.length; i++) {
      const B = K[i];
      if (i) {
        const A = K[i - 1]; let m = B.way?.sure ? B.way : null; if (!m) { const pts = live.filter((_, k) => k % Math.max(1, Math.floor(live.length / 140)) === 0), g = guess(A, B, pts.map(p => [p.x, p.y]), this.flow[i - 2] ?? null); m = g?.m ?? null; }
        const next = [], L = m && [m[0], m[1], m[3], m[4]], back = L && inv(L);
        for (const p of live) {
          const gx = m ? m[0] * p.x + m[1] * p.y + m[2] : p.x, gy = m ? m[3] * p.x + m[4] * p.y + m[5] : p.y, q = klt(A, B, p.x, p.y, gx, gy, { top: m ? 3 : 5, M: L }); if (!q || q.ncc < 0.5) continue; const X = q.x, Y = q.y, qn = q.ncc;
          const M = m ? [m[0] * p.M[0] + m[1] * p.M[2], m[0] * p.M[1] + m[1] * p.M[3], m[3] * p.M[0] + m[4] * p.M[2], m[3] * p.M[1] + m[4] * p.M[3]] : p.M, s = [X, Y, ...M]; const ncc = p.mal.find(B, s, { reach: 4 });
          if (ncc < 0.8) { const b = klt(B, A, X, Y, p.x, p.y, { top: 1, M: back }); if (!b || Math.hypot(b.x - p.x, b.y - p.y) > 0.35 || qn < 0.8) continue; s[0] = X; s[1] = Y; const mal = new Mal(B, X, Y, { r }); if (!mal.ok) continue; p.mal = mal; s.splice(2, 4, 1, 0, 0, 1); p.renew++; } // te veel veranderd: vanaf hier een nieuwe mal
          p.x = s[0]; p.y = s[1]; p.M = s.slice(2); p.T.f.push(i); p.T.u.push(p.x); p.T.v.push(p.y); next.push(p);
        }
        live = next; this.flow[i - 1] = m;
      }
      const cols = Math.ceil(w / cell), busy = new Uint8Array(cols * Math.ceil(h / cell)); for (const p of live) busy[Math.floor(p.y / cell) * cols + Math.floor(p.x / cell)] = 1;
      if (i < K.length - 1) for (const [x, y] of corners(B, { cell, busy, border: r + 6 })) { const mal = new Mal(B, x, y, { r }); if (!mal.ok) continue; const T = { f: [i], u: [x], v: [y] }; tracks.push(T); live.push({ x, y, M: [1, 0, 0, 1], mal, T, renew: 0 }); }
      tell((i + 1) / K.length);
    }
    return this.tracks = tracks.filter(T => T.f.length > 2);
  }

  // Alle waarnemingen van de geplaatste beelden samen vereffenen. free = beelden die mogen schuiven (leeg: allemaal behalve het
  // eerste), lens = 0 niets, 1 brandpunt, 2 ook de lensvervorming.
  adjust({ free = null, lens = 0, rounds = 15, soft = 1 } = {}) {
    const n = this.keys.length, T = this.tracks.filter(q => q.X), oc = [], op = [], ou = [], ov = [], oq = [], first = [0], use = []; for (const q of T) { const m = oc.length; for (let k = 0; k < q.f.length; k++) if (this.cams[q.f[k]] && !q.bad?.[k]) { oc.push(q.f[k]); op.push(use.length); ou.push(q.u[k]); ov.push(q.v[k]); oq.push(q.w?.[k] ?? 1); } if (oc.length - m < 2) { oc.length = op.length = ou.length = ov.length = oq.length = m; continue; } use.push(q); first.push(oc.length); }
    const S = { K: this.K, nc: n, np: use.length, on: new Uint8Array(n), R: new Float64Array(n * 9), t: new Float64Array(n * 3), X: new Float64Array(use.length * 3), oc: Int32Array.from(oc), op: Int32Array.from(op), ou: Float64Array.from(ou), ov: Float64Array.from(ov), oq: Float64Array.from(oq), first: Int32Array.from(first), fixed: use.some(q => q.fixed) ? Uint8Array.from(use, q => q.fixed ? 1 : 0) : null };
    this.cams.forEach((c, i) => { if (c) { S.on[i] = 1; S.R.set(c.R, i * 9); S.t.set(c.t, i * 3); } }); use.forEach((q, i) => S.X.set(q.X, i * 3)); const move = Uint8Array.from({ length: n }, (_, i) => free ? +free.includes(i) : S.fixed || i !== this.base ? 1 : 0);
    let hold = null; if (!S.fixed) { let far = 0; this.cams.forEach((c, i) => { if (c && move[i]) for (let a = 0; a < 3; a++) if (Math.abs(c.t[a]) > far) { far = Math.abs(c.t[a]); hold = [i, a]; } }); if (free && free.length < this.cams.filter(Boolean).length - 2) hold = null; } // de maat vasthouden: één verschuiving blijft zoals hij is
    const e = bundle(S, { free: move, lens, rounds, soft, hold }); this.cams.forEach((c, i) => { if (c) this.cams[i] = { R: Array.from(S.R.subarray(i * 9, i * 9 + 9)), t: Array.from(S.t.subarray(i * 3, i * 3 + 3)) }; }); use.forEach((q, i) => { if (!q.fixed) q.X = [S.X[i * 3], S.X[i * 3 + 1], S.X[i * 3 + 2]]; });
    const E = new Float64Array(oc.length); rms(S, E); this.err = med(E); let k = 0; for (const q of use) for (let j = 0; j < q.f.length; j++) if (this.cams[q.f[j]] && !q.bad?.[j]) (q.e ??= [])[j] = E[k++]; return { rms: e, med: this.err, n: oc.length, points: use.length, cost: S.cost };
  }
  // waarnemingen die niet passen eruit; een punt met te weinig goede waarnemingen vervalt (en wordt later opnieuw bepaald)
  clean(lim) { let out = 0; for (const q of this.tracks) { if (!q.X || !q.e) continue; let good = 0; for (let k = 0; k < q.f.length; k++) { if (!this.cams[q.f[k]] || q.bad?.[k]) continue; if (q.e[k] > lim) { (q.bad ??= [])[k] = 1; out++; } else good++; } if (good < 2 && !q.fixed) q.X = null; } return out; }
  // punten bepalen die nog geen plek hebben
  points(minAngle = 1.5, lim = 2.5) { let n = 0; for (const q of this.tracks) { if (q.X) continue; let V = []; for (let k = 0; k < q.f.length; k++) if (this.cams[q.f[k]]) V.push({ p: this.cams[q.f[k]], u: q.u[k], v: q.v[k], k }); if (V.length < 2) continue; q.bad = null; q.e = null; const s = spot(this.K, V); if (!s || s.angle < minAngle || s.err > lim) continue; q.X = s.X; n++; } return n; }
  // stand van beeld i uit de punten die al een plek hebben
  register(i, near) {
    const P = [], uv = [], Q = []; for (const q of this.at[i]) if (q[0].X) { P.push(q[0].X); uv.push([q[0].u[q[1]], q[0].v[q[1]]]); Q.push(q); } if (P.length < 20) return false;
    let p = refinePose(this.K, near, P, uv, 25); const err = P.map((X, k) => { const [u, v] = project(this.K, p, X); return apply(p, X)[2] > 0 ? Math.hypot(u - uv[k][0], v - uv[k][1]) : 99; }), lim = Math.max(2, 3 * med(err)), ok = err.map((e, k) => e < lim ? k : -1).filter(k => k >= 0); if (ok.length < 20 || ok.length < 0.4 * P.length || med(err) > 6) return false;
    p = refinePose(this.K, p, ok.map(k => P[k]), ok.map(k => uv[k]), 10); Q.forEach((q, k) => { if (err[k] >= lim) (q[0].bad ??= [])[q[1]] = 1; }); this.cams[i] = { R: Array.from(p.R), t: Array.from(p.t) }; return true;
  }
  // Ligt het model op het scanblad? Dan staan de merktekens van de draaischijf in beeld: zij geven van elk beeld meteen de stand
  // en de maat. Geeft in hoeveel beelden er genoeg te zien zijn.
  sheet() { let n = 0; for (const k of this.keys) if (k.marks?.length >= 4) n++; return n; }
  placeOnSheet({ log = null } = {}) {
    const [w, h] = this.size, n = this.keys.length, V = this.keys.map(k => { const o = { pts: [], uv: [] }; for (const m of k.marks) BY_ID.get(m.id).c.forEach((X, i) => { o.pts.push(X); o.uv.push(m.c[i]); }); return o; }), good = V.map((v, i) => i).filter(i => V[i].pts.length >= 16), pick = good.filter((_, i) => i % Math.max(1, Math.floor(good.length / 24)) === 0), c = calibrate(pick.map(i => ({ disc: V[i] })), w, h); if (!c || c.rms > 2.5) return false;
    this.K = { ...c.K, cx: (w - 1) / 2, cy: (h - 1) / 2 }; this.cams = V.map(v => { if (v.pts.length < 12) return null; const p = planarPose(this.K, v.pts, v.uv); return p && p.rms < 3 ? { R: Array.from(p.R), t: Array.from(p.t) } : null; }); if (this.cams.filter(Boolean).length < 4) return false; if (log) log(`scanblad: ${this.cams.filter(Boolean).length} van ${n} beelden, f ${(this.K.f / Math.max(w, h)).toFixed(4)}, fout ${c.rms.toFixed(2)} px`);
    this.at = Array.from({ length: n }, () => []); for (const q of this.tracks) { q.X = null; q.bad = null; q.e = null; q.f.forEach((i, k) => this.at[i].push([q, k])); } this.base = this.cams.findIndex(Boolean); this.tracks = this.tracks.concat(this.corners = this.marks()); this.points(1.5, 6);
    for (let r = 0; r < 4; r++) { const a = this.adjust({ lens: 2, rounds: 15 }); this.clean(Math.max(0.8, 4 * a.med)); this.points(1.5, r < 2 ? 3 : 2); for (let i = 0; i < n; i++) if (!this.cams[i]) { let near = null; for (let d = 1; d < n && !near; d++) near = this.cams[i - d] ?? this.cams[i + d] ?? null; this.register(i, near); } this.last = a; if (log) log(`vereffend: rms ${a.rms.toFixed(3)} med ${a.med.toFixed(3)} px, ${a.points} punten, f ${(this.K.f / Math.max(w, h)).toFixed(4)} k1 ${this.K.k1.toFixed(4)}`); }
    return true;
  }
  // de hoeken van de merktekens als sporen (met hun plek op het blad in mm)
  marks() { const M = new Map(); this.keys.forEach((k, i) => { for (const m of k.marks ?? []) m.c.forEach((p, c) => { const id = m.id * 4 + c; let t = M.get(id); if (!t) M.set(id, t = { f: [], u: [], v: [], on: BY_ID.get(m.id).c[c] }); t.f.push(i); t.u.push(p[0]); t.v.push(p[1]); }); }); return [...M.values()].filter(t => t.f.length > 2); }
  // Alles omzetten naar mm op het blad (x, y in het vlak, z omhoog). scale = gemeten lengte van de 100-mm-lijn / 100.
  toSheet(scale = 1) {
    const C = this.tracks.filter(q => q.on && q.X); if (C.length < 12) return null; const S = similar(C.map(q => q.X), C.map(q => q.on.map(v => v * scale))); if (!S || !(S.s > 0)) return null; this.change(S); const e = S.err.slice().sort((a, b) => a - b); return this.onSheet = { n: C.length, med: e[e.length >> 1], p90: e[Math.floor(e.length * 0.9)] };
  }
  // hele som omzetten met p → s·R·p + t
  change({ s, R, t, to }) { const inv3 = [R[0], R[3], R[6], R[1], R[4], R[7], R[2], R[5], R[8]]; this.cams = this.cams.map(c => { if (!c) return null; const Q = mul(c.R, inv3), k = [0, 1, 2].map(i => s * c.t[i] - (Q[i * 3] * t[0] + Q[i * 3 + 1] * t[1] + Q[i * 3 + 2] * t[2])); return { R: Q, t: k }; }); for (const q of this.tracks) { if (q.X) q.X = to(q.X); if (q.n) q.n = [R[0] * q.n[0] + R[1] * q.n[1] + R[2] * q.n[2], R[3] * q.n[0] + R[4] * q.n[1] + R[5] * q.n[2], R[6] * q.n[0] + R[7] * q.n[1] + R[8] * q.n[2]]; } }
  // Camerastanden voor alle sleutelbeelden. f = brandpunt als deel van de lange zijde (telefoon: ± 0,72–0,9)
  place({ f = 0.85, tell = () => {}, log = null } = {}) {
    const n = this.keys.length, [w, h] = this.size, L = Math.max(w, h), T = this.tracks; this.at = Array.from({ length: n }, () => []); for (const q of T) q.f.forEach((i, k) => this.at[i].push([q, k]));
    const K0 = { f: f * L, cx: (w - 1) / 2, cy: (h - 1) / 2, k1: 0 }, share = (i, j) => T.filter(q => q.f[0] <= i && q.f[q.f.length - 1] >= j), pairs = [];
    for (let i = 0; i < n - 3; i += Math.max(1, Math.floor(n / 16))) { let j = Math.min(n - 1, i + 14), c = share(i, j); while (j > i + 3 && c.length < 140) c = share(i, --j); if (c.length < 60) continue; const a = [], b = []; for (const q of c) { a.push([q.u[i - q.f[0]], q.v[i - q.f[0]]]); b.push([q.u[j - q.f[0]], q.v[j - q.f[0]]]); } for (const s of twoView(K0, a, b)) { const p1 = { R: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: [0, 0, 0] }, p2 = { R: s.R, t: s.T }, an = []; let good = 0; for (let k = 0; k < a.length; k++) { const r = spot(K0, [{ p: p1, u: a[k][0], v: a[k][1] }, { p: p2, u: b[k][0], v: b[k][1] }]); if (r && r.err < 2.5) { good++; an.push(r.angle); } } const par = an.length ? med(an) : 0, part = good / a.length; pairs.push({ i, j, R: s.R, T: s.T, par, part, n: good, sum: s.sum, score: part * part * Math.min(par, 10) * Math.min(1, good / 150) }); } }
    pairs.sort((a, b) => b.score - a.score); if (log) for (const p of pairs.slice(0, 8)) log(`paar ${p.i}-${p.j} parallax ${p.par.toFixed(1)}° passend ${(p.part * 100).toFixed(0)}% van ${p.n} score ${p.score.toFixed(2)}`); if (!pairs.length || pairs[0].par < 1) throw Error('Te weinig beweging: loop rustig om het model heen.');
    // elk kansrijk begin kort uitproberen: de tussenliggende beelden erbij en kijken wat het beste klopt
    let best = null; for (const s of pairs.filter(p => p.score > 0.4 * pairs[0].score).slice(0, 5)) {
      for (const q of T) { q.X = null; q.bad = null; q.e = null; } this.K = { ...K0 }; this.cams = new Array(n).fill(null); this.base = s.i; this.cams[s.i] = { R: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: [0, 0, 0] }; this.cams[s.j] = { R: s.R, t: s.T }; this.points(1.2, 4); this.adjust({ rounds: 10 });
      for (let i = s.i + 1; i < s.j; i++) { const u = (i - s.i) / (s.j - s.i); if (this.register(i, u < 0.5 ? this.cams[s.i] : this.cams[s.j]) || this.register(i, this.cams[i - 1] ?? this.cams[s.i])) continue; } for (let r = 0; r < 3; r++) { this.points(1.2, 4); const a = this.adjust({ lens: r ? 1 : 0, rounds: 15 }); this.clean(Math.max(1.5, 4 * a.med)); if (r === 2) s.end = a; }
      const done = this.cams.filter(Boolean).length; s.value = s.end.med + 0.5 * (s.j - s.i + 1 - done); if (log) log(`begin ${s.i}-${s.j}: ${done} beelden, fout ${s.end.med.toFixed(3)} px, ${s.end.points} punten, f ${(this.K.f / L).toFixed(3)}`); if (!(this.K.f > 0.5 * L && this.K.f < 1.6 * L)) s.value += 5;
      if (!best || s.value < best.value) best = { value: s.value, s, K: { ...this.K }, cams: this.cams.slice(), X: T.map(q => q.X), bad: T.map(q => q.bad?.slice()) };
    }
    this.K = best.K; this.cams = best.cams; this.base = best.s.i; T.forEach((q, i) => { q.X = best.X[i]; q.bad = best.bad[i] ?? null; q.e = null; });
    // de rest erbij, steeds het beeld naast wat er al staat
    let since = 0; const tried = new Set(); for (;;) {
      let pick = -1, most = 0, near = null; for (let i = 0; i < n; i++) if (!this.cams[i] && !tried.has(i)) { const c = this.at[i].reduce((s, q) => s + (q[0].X ? 1 : 0), 0); if (c > most) { most = c; pick = i; } } if (pick < 0) break;
      for (let d = 1; d < n && !near; d++) near = this.cams[pick - d] ?? this.cams[pick + d] ?? null; if (!this.register(pick, near)) { tried.add(pick); continue; } tried.clear(); this.points(); since++;
      const done = this.cams.filter(Boolean).length; tell(done / n); if (since % 3 === 0 || done === n) { const a = this.adjust({ lens: 1, rounds: 8 }); this.clean(Math.max(1.5, 4 * a.med)); this.points(); if (log) log(`${done} beelden: fout ${a.med.toFixed(3)} px, f ${(this.K.f / L).toFixed(4)}`); }
    }
    for (let r = 0; r < 3; r++) { this.points(1.5, 2); const a = this.adjust({ lens: 2, rounds: 20 }); this.clean(Math.max(0.8, 4 * a.med)); this.last = a; if (log) log(`vereffend: rms ${a.rms.toFixed(3)} med ${a.med.toFixed(3)} px, ${a.points} punten, ${a.n} waarnemingen, f ${(this.K.f / L).toFixed(4)} k1 ${this.K.k1.toFixed(4)}`); }
    return this.last;
  }

  // Alles tot en met de camerastanden. scale = gemeten lengte van de 100-mm-lijn / 100. Geeft { keys, placed, sheet, err, f }
  solve({ scale = 1, tell = () => {}, log = null } = {}) {
    if (this.end() < 5) throw Error('Te weinig bruikbare beelden. Film minstens 10 seconden en beweeg rustig om het model heen.');
    this.follow({ tell: v => tell(0.4 * v) }); if (this.tracks.length < 60) throw Error('Er is te weinig tekening in beeld om te volgen. Film dichterbij, met meer licht.');
    const seen = this.sheet(); let on = seen >= Math.max(5, 0.5 * this.keys.length) && this.placeOnSheet({ log }); if (!on) { for (const q of this.tracks) { q.X = null; q.bad = null; } this.tracks = this.tracks.filter(q => !q.on); this.place({ tell: v => tell(0.4 + 0.2 * v), log }); }
    for (let k = 0; k < 2; k++) { this.remeasure({ tell: v => tell(0.6 + 0.2 * (k + v)) }); let a = this.adjust({ lens: 2 }); this.clean(Math.max(0.5, 4 * a.med)); a = this.last = this.adjust({ lens: 2 }); if (log) log(`nagemeten: ${a.points} punten, med ${a.med.toFixed(3)} px, f ${(this.K.f / Math.max(...this.size)).toFixed(4)}, hoek ${this.ideal}° (${this.bins.join(' ')})`); }
    if (on) on = !!this.toSheet(scale); if (!on) { // zonder blad: de maat is nog vrij; doe alsof de telefoon 200 mm van het model af is
      const P = this.tracks.filter(q => q.X), z = med(P.map(q => apply(this.cams[this.base], q.X)[2])), k = 200 / z; this.change({ s: k, R: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: [0, 0, 0], to: p => p.map(v => v * k) }); const P0 = this.tracks.filter(q => q.X).map(q => [...q.X, ...centre(this.cams[q.f[0]] ?? this.cams[this.base])]); this.table = ground(P0); }
    this.metric = on; for (const k of this.keys) k.L[0] = null; const placed = this.cams.filter(Boolean).length; tell(1); return { keys: this.keys.length, placed, sheet: on, err: this.last.med, f: this.K.f / Math.max(...this.size), k1: this.K.k1, ideal: this.ideal, points: this.last.points };
  }
  // Wat hoort bij het model? Op het scanblad: alles binnen de ring met merktekens, boven het papier. Zonder blad: alles boven
  // de tafel, als er een tafel te zien is.
  get area() { return this.metric ? { blad: DISC.free + 6 } : this.table ? { tafel: this.table } : null; }
  get roi() { return roiFrom(this.area); }
  get raster() { return this.roi ? 2 : 3; } // zonder model om op te mikken is het hele beeld aan de beurt: dan wat ruimer
  // Werklijst voor de dieptebeelden: { seeds, jobs: [{ ref, src }] }
  plan() {
    const T = this.tracks.filter(q => q.X && !q.on), N = normals(T.map(q => q.X)), roi = this.roi, seeds = T.map((q, i) => ({ X: q.X, n: N[i] ?? q.n ?? [0, 0, 1] })).filter(q => !roi || roi(q.X)), pts = seeds.map(q => q.X), jobs = []; for (let ref = 0; ref < this.keys.length; ref++) { if (!this.cams[ref]) continue; const src = partners(this.K, this.cams, pts, ref, { size: this.size, ideal: this.ideal }); if (src.length >= 3) jobs.push({ ref, src }); } return { seeds, jobs };
  }

  // Van dieptebeelden naar een net. Op het scanblad in mm; anders in de aangenomen maat, met z omhoog en zonder de tafel.
  build(maps, { tell = () => {} } = {}) {
    const box = new Map(), q = { K: this.K, cams: this.cams, maps, step: this.raster, roi: this.roi }; let unit = 0.25; const put = (x, y, z, c, w) => { const k = (Math.floor(x / unit) + 2000) * 16e6 + (Math.floor(y / unit) + 2000) * 4000 + Math.floor(z / unit) + 2000; let b = box.get(k); if (!b) box.set(k, b = [0, 0, 0, 0, 0, 0, 0]); b[0] += w * x; b[1] += w * y; b[2] += w * z; b[3] += w * c[0]; b[4] += w * c[1]; b[5] += w * c[2]; b[6] += w; };
    let near = null; if (!this.metric) { near = merge({ ...q, maps: maps.filter((_, i) => i % 3 === 0), least: 99 }, put).near; unit = Math.max(0.25, Math.min(0.7, near * 0.8)); } const a = merge({ ...q, near }, put); tell(0.15); if (box.size < 400) throw Error('Te weinig tekening op het model. Zie de tips en film het nog een keer.');
    const k = unit / 0.25, P = []; for (const b of box.values()) { const w = b[6]; P.push([b[0] / w / k, b[1] / w / k, b[2] / w / k, b[3] / w / k, b[4] / w / k, b[5] / w / k, Math.min(1.5, w)]); } box.clear(); const table = this.metric ? null : this.table, C = new Cloud(); for (const p of P) C.add(...p); const o = orient(C, { radii: [0.8, 1.4, 2.2, 3.2], tell: v => tell(0.15 + 0.2 * v) }); tell(0.35); let soup = largest(peel(surface(C, o, { step: 0.4 }), C, o), this.metric ? 0.08 : 0.03); // losse stukjes weg; zonder blad wat minder streng (wat bij het model hoort, weet de gebruiker) tell(0.85); if (soup.length < 9 * 500) throw Error('Te weinig tekening op het model. Zie de tips en film het nog een keer.');
    if (!this.metric) { const up = table ? table.n : unit3([0, 1, 2].map(i => med(P.map(p => p[3 + i])) - med(P.map(p => p[i])))), R = upright(up); let z0 = Infinity; const c = [0, 0]; for (let i = 0; i < soup.length; i += 3) { const p = [soup[i] * k, soup[i + 1] * k, soup[i + 2] * k]; for (let j = 0; j < 3; j++) soup[i + j] = R[j * 3] * p[0] + R[j * 3 + 1] * p[1] + R[j * 3 + 2] * p[2]; z0 = Math.min(z0, soup[i + 2]); } for (let i = 0; i < soup.length; i += 3) { c[0] += 3 * soup[i] / soup.length; c[1] += 3 * soup[i + 1] / soup.length; } for (let i = 0; i < soup.length; i += 3) { soup[i] -= c[0]; soup[i + 1] -= c[1]; soup[i + 2] -= z0; } return { soup, metric: false, table: !!table, noise: o.noise * k, near: a.near, points: C.n, frame: { R, shift: [c[0], c[1], z0] } }; } // frame: terug naar de camerastanden met p = Rᵀ(q + shift)
    const missing = gaps(soup), net = finish(soup); tell(1); return { soup: net.soup, filled: net.filled, gaps: missing, metric: true, noise: o.noise, near: a.near, points: C.n };
  }

  // Elk punt nameten in alle beelden waar het te zien moet zijn, ook als de camera er later opnieuw langskomt. De mal komt uit
  // één beeld; hoe die in de andere beelden vervormt volgt uit de stand van het vlakje eromheen. Eerst grof (een groot stuk
  // beeld, dat ook van opzij nog lijkt), dan fijn; lukt fijn niet, dan telt de grove plek mee met minder gewicht.
  remeasure({ wide = 36, reach = 12, tell = () => {} } = {}) {
    const T = this.tracks.filter(q => q.X && !q.on), N = normals(T.map(q => q.X)), n = this.keys.length, C = this.cams.map(c => c && centre(c)), K = this.K, out = [], R = 34, cosW = Math.cos(wide * Math.PI / 180), bins = Array.from({ length: 10 }, () => []);
    T.forEach((q, i) => {
      if (i % 200 === 0) tell(i / T.length); const X = q.X; let nor = N[i], view = []; for (let c = 0; c < n; c++) { const p = this.cams[c]; if (!p) continue; const d = [C[c][0] - X[0], C[c][1] - X[1], C[c][2] - X[2]], l = Math.hypot(...d), Y = apply(p, X); if (!(Y[2] > 0)) continue; const [u, v] = project(K, p, X); if (u < 14 || v < 14 || u > this.size[0] - 15 || v > this.size[1] - 15) continue; view.push({ c, d: d.map(a => a / l), u, v, z: Y[2], in: u > R && v > R && u < this.size[0] - R && v < this.size[1] - R }); }
      const seen = []; for (let k = 0; k < q.f.length; k++) if (!q.bad?.[k] && this.cams[q.f[k]]) seen.push(k); if (seen.length < 2) return; if (nor) { const s = view.reduce((a, w) => a + dot(w.d, nor), 0); if (s < 0) nor = nor.map(v => -v); }
      const mid = seen.map(k => view.find(w => w.c === q.f[k])).filter(Boolean); if (!mid.length) return; const mean = unit3([0, 1, 2].map(a => mid.reduce((s, w) => s + w.d[a], 0))); if (!nor || dot(nor, mean) < 0.2) nor = mean;
      let ref = null, bs = -1; for (const k of seen) { const w = view.find(v => v.c === q.f[k]); if (!w) continue; const sc = dot(w.d, mean) * Math.min(1, this.keys[w.c].sharp) * (w.in ? 1 : 0.5); if (sc > bs) { bs = sc; ref = { ...w, k }; } } if (!ref) return;
      const x0 = q.u[ref.k], y0 = q.v[ref.k], A = this.keys[ref.c], rough = new Mal(A, x0, y0, { r: 7, l: 2 }), fine = new Mal(A, x0, y0, { r: 7, l: 1 }); if (!fine.ok) return; const H = warp(K, this.cams[ref.c], X, nor), t = { f: [ref.c], u: [x0], v: [y0], w: [1], X, n: nor }; if (!H) return;
      for (const w of view) {
        const co = dot(w.d, ref.d); if (w.c === ref.c || co < cosW || dot(w.d, nor) < 0.25) continue; const B = this.keys[w.c], M = H(this.cams[w.c]), p = [w.u, w.v, ...M], s = rough.ok ? rough.find(B, p, { reach }) : -1, far = s >= 0.75, p2 = far ? p.slice() : [w.u, w.v, ...M], s2 = fine.find(B, p2, { reach: far ? 2 : 4 }), an = Math.acos(Math.min(1, co)) * 180 / Math.PI; bins[Math.min(9, Math.floor(an / 2))].push(Math.max(0, s2));
        if (s2 >= 0.78) { t.f.push(w.c); t.u.push(p2[0]); t.v.push(p2[1]); t.w.push(1); } else if (far) { t.f.push(w.c); t.u.push(p[0]); t.v.push(p[1]); t.w.push(0.3); }
      }
      if (t.f.length > 2) out.push(t);
    });
    // hoe snel gaat het oppervlak er anders uitzien als je van opzij kijkt? Pluizig of glimmend: al na een paar graden
    this.ideal = 5; for (let k = 2; k < 6; k++) if (bins[k].length > 40 && med(bins[k]) > 0.66) this.ideal = Math.min(11, 2 * k + 1); else break; this.bins = bins.map(b => b.length ? +med(b).toFixed(2) : null);
    this.tracks = out.concat(this.marks().map(q => { const s = spot(this.K, q.f.map((i, k) => this.cams[i] && { p: this.cams[i], u: q.u[k], v: q.v[k] }).filter(Boolean)); return s && s.err < 4 ? { ...q, X: s.X } : null; }).filter(Boolean)); return out.length;
  }
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit3 = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
// De tafel onder het model: een vlak waar minstens een vijfde van de punten op ligt, met de camera's en een deel van de punten
// erboven.
function ground(P) {
  const st = Math.max(1, Math.floor(P.length / 3000)), S = P.filter((_, i) => i % st === 0), rnd = (s => () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; })(12345); let best = null; if (S.length < 300) return null;
  for (let it = 0; it < 400; it++) { const [a, b, c] = [0, 1, 2].map(() => S[Math.floor(rnd() * S.length)]), u = [0, 1, 2].map(k => b[k] - a[k]), v = [0, 1, 2].map(k => c[k] - a[k]), x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...x); if (l < 100) continue; let n = x.map(q => q / l), d = dot(n, a); if (n[0] * a[3] + n[1] * a[4] + n[2] * a[5] < d) { n = n.map(q => -q); d = -d; } let on = 0; for (const p of S) if (Math.abs(dot(n, p) - d) < 0.5) on++; if (!best || on > best.on) best = { n, d, on }; }
  if (!best || best.on < 0.2 * S.length) return null; const near = S.filter(p => Math.abs(dot(best.n, p) - best.d) < 0.8), n = flat(near), f = dot(n, best.n) < 0 ? -1 : 1, N = n.map(v => v * f), d = med(near.map(p => dot(N, p))), above = S.filter(p => dot(N, p) - d > 1.2).length; return above > 0.08 * S.length ? { n: N, d } : null; // wat onder de tafel lijkt te liggen is verkeerd gemeten (houtnerf): telt niet
}
const upright = n => { const x = unit3(Math.abs(n[0]) < 0.9 ? [1 - n[0] * n[0], -n[0] * n[1], -n[0] * n[2]] : [-n[1] * n[0], 1 - n[1] * n[1], -n[1] * n[2]]), y = [n[1] * x[2] - n[2] * x[1], n[2] * x[0] - n[0] * x[2], n[0] * x[1] - n[1] * x[0]]; return [...x, ...y, ...n]; }; // draaiing die n recht omhoog zet
// Hoe een vlakje (punt X, richting nor) van beeld 1 naar een ander beeld vervormt: geeft p2 → [a, b, c, d]
function warp(K, p1, X, nor) {
  const C = centre(p1), R = p1.R, Y = apply(p1, X), [u0, v0] = project(K, p1, X), off = dot(nor, X) - dot(nor, C), at = (u, v) => { const x = (u - K.cx) / K.f, y = (v - K.cy) / K.f, d = [R[0] * x + R[3] * y + R[6], R[1] * x + R[4] * y + R[7], R[2] * x + R[5] * y + R[8]], s = off / dot(nor, d); return [C[0] + d[0] * s, C[1] + d[1] * s, C[2] + d[2] * s]; }; if (!(Y[2] > 0)) return null;
  const O = at(u0, v0), A = at(u0 + 4, v0), B = at(u0, v0 + 4); return p2 => { const o = project(K, p2, O), a = project(K, p2, A), b = project(K, p2, B); return [(a[0] - o[0]) / 4, (b[0] - o[0]) / 4, (a[1] - o[1]) / 4, (b[1] - o[1]) / 4]; };
}
// richting van het oppervlak bij elk punt, uit zijn buren (kleinste spreiding)
export function normals(P, k = 12) {
  const n = P.length, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; const q = [0, 1, 2].map(a => P.map(p => p[a]).sort((x, y) => x - y)); for (let a = 0; a < 3; a++) { lo[a] = q[a][Math.floor(n * 0.02)]; hi[a] = q[a][Math.floor(n * 0.98)]; } const s = [0, 1, 2].map(a => hi[a] - lo[a]).sort((a, b) => b - a), cell = Math.sqrt(s[0] * s[1] / n) * 2 || 1, G = new Map(), key = (a, b, c) => (a + 512) * 1048576 + (b + 512) * 1024 + (c + 512), at = p => p.map((v, a) => Math.max(-500, Math.min(500, Math.floor((v - lo[a]) / cell))));
  P.forEach((p, i) => { const z = key(...at(p)); const l = G.get(z); if (l) l.push(i); else G.set(z, [i]); });
  return P.map(p => { const [a, b, c] = at(p), near = []; for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) for (const i of G.get(key(a + x, b + y, c + z)) ?? []) near.push([(P[i][0] - p[0]) ** 2 + (P[i][1] - p[1]) ** 2 + (P[i][2] - p[2]) ** 2, i]); if (near.length < 6) return null; near.sort((x, y) => x[0] - y[0]); return flat(near.slice(0, k).map(e => P[e[1]])); });
}
function flat(p) { const m = [0, 1, 2].map(a => p.reduce((s, q) => s + q[a], 0) / p.length); let A = [0, 0, 0, 0, 0, 0]; for (const q of p) { const x = q[0] - m[0], y = q[1] - m[1], z = q[2] - m[2]; A[0] += x * x; A[1] += x * y; A[2] += x * z; A[3] += y * y; A[4] += y * z; A[5] += z * z; } const [a, b, c, d, e, f] = A, tr = a + d + f || 1, B = [tr - a, -b, -c, tr - d, -e, tr - f]; let v = [0.3, 0.5, 0.8]; for (let i = 0; i < 30; i++) v = unit3([B[0] * v[0] + B[1] * v[1] + B[2] * v[2], B[1] * v[0] + B[3] * v[1] + B[4] * v[2], B[2] * v[0] + B[4] * v[1] + B[5] * v[2]]); return v; }

// wat hoort bij het model, uit een beschrijving die ook naar een andere thread kan
export function roiFrom(a) { if (!a) return null; if (a.blad) return X => Math.hypot(X[0], X[1]) < a.blad && X[2] > 0.8 && X[2] < 80; const { n, d } = a.tafel; return X => { const h = n[0] * X[0] + n[1] * X[1] + n[2] * X[2] - d; return h > 1.2 && h < 90; }; }
const inv = M => { const D = M[0] * M[3] - M[1] * M[2]; return [M[3] / D, -M[1] / D, -M[2] / D, M[0] / D]; };
const join = (a, b) => { if (!a || !b) return null; const o = [b[0] * a[0] + b[1] * a[3], b[0] * a[1] + b[1] * a[4], b[0] * a[2] + b[1] * a[5] + b[2], b[3] * a[0] + b[4] * a[3], b[3] * a[1] + b[4] * a[4], b[3] * a[2] + b[4] * a[5] + b[5]]; o.sure = a.sure && b.sure; return o; }; // eerst a, dan b
// Waar komen de punten pts van beeld A terecht in B? Eerst met de verwachte stap `base` (affien, of niets), en lukt dat maar voor
// een klein deel, dan ook met wat meer of minder draaiing. Geeft { hit: [[x, y] of null], m } of null.
function guess(A, B, pts, base) {
  let best = null; const L = base ? [base[0], base[1], base[3], base[4]] : [1, 0, 0, 1];
  for (const turn of [0, 0.17, -0.17, 0.34, -0.34]) {
    const c = Math.cos(turn), s = Math.sin(turn), M = [c * L[0] - s * L[2], c * L[1] - s * L[3], s * L[0] + c * L[2], s * L[1] + c * L[3]], hit = [], go = [];
    for (const [x, y] of pts) { const px = base ? base[0] * x + base[1] * y + base[2] : x, py = base ? base[3] * x + base[4] * y + base[5] : y, q = klt(A, B, x, y, px, py, { r: 7, top: 5, low: 1, M }); if (q && q.ncc > 0.65) { hit.push([q.x, q.y]); go.push([x, y, q.x, q.y]); } else hit.push(null); }
    const m = affine(go), score = m?.sure ? m.part * go.length : 0; if (!best || score > best.score) best = { hit, m: m?.sure ? m : null, score }; if (score > 0.6 * pts.length) break;
  }
  return best?.m ? best : null;
}
// de beste affiene verplaatsing door [x, y, x2, y2] heen; uitschieters tellen steeds minder mee
export function affine(p, rounds = 8) {
  if (p.length < 6) return null; let cx = 0, cy = 0; for (const q of p) { cx += q[0] / p.length; cy += q[1] / p.length; } const dx = med(p.map(q => q[2] - q[0])), dy = med(p.map(q => q[3] - q[1])); let m = [1, 0, dx + cx, 0, 1, dy + cy], s = 12; const k = 400;
  for (let it = 0; it < rounds; it++) {
    const A = [0, 0, 0, 0, 0, 0], b = [0, 0, 0, 0, 0, 0]; const e = []; for (const q of p) { const x = (q[0] - cx) / k, y = (q[1] - cy) / k, r = Math.hypot(q[2] - (m[0] * x * k + m[1] * y * k + m[2]), q[3] - (m[3] * x * k + m[4] * y * k + m[5])), v = 1 / (1 + (r / s) ** 2); e.push(r); A[0] += v * x * x; A[1] += v * x * y; A[2] += v * x; A[3] += v * y * y; A[4] += v * y; A[5] += v; b[0] += v * x * q[2]; b[1] += v * y * q[2]; b[2] += v * q[2]; b[3] += v * x * q[3]; b[4] += v * y * q[3]; b[5] += v * q[3]; }
    const [a, c, d, f, g, h] = A, c0 = f * h - g * g, c1 = d * g - c * h, c2 = c * g - d * f, D = a * c0 + c * c1 + d * c2; if (!(Math.abs(D) > 1e-9)) return null; const so = (x, y, z) => [(c0 * x + c1 * y + c2 * z) / D / k, (c1 * x + (a * h - d * d) * y + (c * d - a * g) * z) / D / k, (c2 * x + (c * d - a * g) * y + (a * f - c * c) * z) / D]; m = [...so(b[0], b[1], b[2]), ...so(b[3], b[4], b[5])]; s = Math.max(2, 2.5 * med(e));
  }
  let fit = 0; for (const q of p) { const x = (q[0] - cx) / k, y = (q[1] - cy) / k; if (Math.hypot(q[2] - (m[0] * x * k + m[1] * y * k + m[2]), q[3] - (m[3] * x * k + m[4] * y * k + m[5])) < 4) fit++; }
  const out = [m[0], m[1], m[2] - m[0] * cx - m[1] * cy, m[3], m[4], m[5] - m[3] * cx - m[4] * cy], D = m[0] * m[4] - m[1] * m[3]; out.part = fit / p.length; // gaat een draaiing, schaal of scheefheid te ver, of past maar een deel, dan is het geen betrouwbare voorspelling
  out.sure = out.part > 0.5 && D > 0.6 && D < 1.6 && Math.hypot(m[0] - m[4], m[1] + m[3]) / 2 / Math.sqrt(D) < 0.25; return out;
}
