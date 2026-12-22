// v93: hoektanden en middellijn in beeld (stap Analyse, en het scherm 'Hoektanden en middellijn' in de eenvoudige bediening).
// Rekenkern: ../canines.js. Getoond: de middellijn, de lijn door de papil, de tandboog tussen de hoektanden en drie punten:
// beide hoektanden en de papil (BK) of het midden (OK, of als de papil niet te vinden is). Elk punt is met de vinger te
// verslepen; ernaast slepen draait het beeld. Wat je zelf zet blijft staan tot 'Automatisch'.
import * as THREE from 'three';
import { makeFatLine, makeRoundDots, makeLabel } from '../viewer.js';
import { createLoupe } from './contour-tools.js';
import { surfaceAt } from '../anatomy.js';
import { framePoint } from '../setup.js';
import { tr } from '../i18n.js';

const C = { mid: 0x55d8f5, line: 0xffc24b, arch: 0xffffff, tooth: 0xffc24b, halo: 0x0a2230 };

/** ctx: { S, viewer, can() → uitkomst van canineAnalysis of null, shown() → 'sleep' | 'kijk' | null, moved(key, punt), done(key) } */
export function initCanineTools(ctx) {
  const { S, viewer } = ctx, canvas = viewer.canvas, loupe = createLoupe(viewer), down = new Set(); let act = null, hover = null, queued = false;
  const local = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, touchy = e => e.pointerType !== 'mouse';
  const redraw = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; ctx.refreshOverlay(); }); };

  /** de punten die je kunt pakken: [{ key, p, label, own }] */
  function handles() {
    const c = ctx.can(); if (!c) return []; const out = ['R', 'L'].map(k => ({ key: k, p: c.points[k].p, label: String(c.points[k].fdi), own: c.points[k].hand, color: C.tooth }));
    if (c.papilla?.p) out.push({ key: 'P', p: c.papilla.p, label: tr('papil'), own: !!c.papilla.hand, color: C.mid }); else if (S.landmarks.M) out.push({ key: 'M', p: act?.key === 'M' && S.canines.hand.M || S.landmarks.M, label: tr('midden'), own: !!S.canines.hand.M, color: C.mid });
    return out;
  }
  function near(e) {
    const pr = viewer.projector(), q = local(e), tol = touchy(e) ? 34 : 18; let best = null;
    for (const h of handles()) { const [x, y, w] = pr(...h.p); if (w <= 0) continue; const d = Math.hypot(x - q[0], y - q[1]); if (d <= tol && (!best || d < best.d)) best = { ...h, d, off: [x - q[0], y - q[1]] }; } return best;
  }
  canvas.addEventListener('pointerdown', e => {
    if (e.isPrimary && !act) down.clear(); down.add(e.pointerId);
    if (act) { if (down.size > 1) end(true); return; } // tweede vinger: afbreken, het beeld mag zoomen
    if (ctx.shown() !== 'sleep' || S.mode !== 'orbit' || down.size > 1 || e.button > 0) return;
    const h = near(e); if (!h) return; e.stopImmediatePropagation(); e.preventDefault();
    act = { id: e.pointerId, key: h.key, off: h.off, x0: e.clientX, y0: e.clientY, moved: false, touch: touchy(e), before: structuredClone(S.canines.hand) }; viewer.controls.enabled = false; canvas.setPointerCapture?.(e.pointerId); canvas.style.cursor = 'grabbing'; redraw();
  }, { capture: true });
  canvas.addEventListener('pointermove', e => {
    if (act && e.pointerId === act.id) {
      e.stopImmediatePropagation(); if (!act.moved && Math.hypot(e.clientX - act.x0, e.clientY - act.y0) < 4) return; act.moved = true; const [x, y] = local(e); if (act.touch) loupe.show(x + act.off[0], y + act.off[1]);
      const hit = viewer.pick(e.clientX + act.off[0], e.clientY + act.off[1]); if (hit) { ctx.moved(act.key, hit.point.toArray()); redraw(); } return;
    }
    if (e.pointerType !== 'mouse' || e.buttons || ctx.shown() !== 'sleep' || S.mode !== 'orbit') { if (hover) { hover = null; canvas.style.cursor = ''; redraw(); } return; }
    const k = near(e)?.key ?? null; if (k !== hover) { hover = k; canvas.style.cursor = k ? 'grab' : ''; redraw(); }
  }, { capture: true });
  function end(cancel = false) { const a = act; act = null; viewer.controls.enabled = true; loupe.hide(); canvas.style.cursor = ''; if (cancel) { S.canines.hand = a.before; ctx.done(null); } else if (a.moved) ctx.done(a.key); else redraw(); }
  const up = e => { down.delete(e.pointerId); if (!act || e.pointerId !== act.id) return; e.stopImmediatePropagation(); end(e.type === 'pointercancel'); };
  canvas.addEventListener('pointerup', up, { capture: true }); canvas.addEventListener('pointercancel', up, { capture: true });
  addEventListener('pointerup', e => down.delete(e.pointerId), true); addEventListener('pointercancel', e => down.delete(e.pointerId), true);

  // ---------- tekenen ----------
  const add = (g, pts, color, width, { dash = false } = {}) => { // lijn op het model met een donkere rand; achter de kam blijft hij vaag zichtbaar
    if (pts.length < 2) return; for (const o of [makeFatLine(pts, color, { width: Math.max(1.5, width - 1), opacity: 0.4, depthTest: false, renderOrder: 9 }), makeFatLine(pts, C.halo, { width: width + 3, opacity: 0.8, bias: 2, renderOrder: 10 }), makeFatLine(pts, color, { width, bias: 3, renderOrder: 11 })]) g.add(o); };
  let lines = null; // de lijnen over het model uitrekenen kost stralen: bewaren tot er iets verandert
  function geometry(c) {
    const a = S.anatomy, f = S.frame, key = [a.an, f, c]; if (lines && key.every((v, i) => v === lines.key[i])) return lines;
    const at = (x, y) => surfaceAt(a.cast, f, framePoint(f, x, y)), drape = (P, Q, n) => { const out = []; for (let i = 0; i <= n; i++) { const p = at(P[0] + (Q[0] - P[0]) * i / n, P[1] + (Q[1] - P[1]) * i / n); if (p) out.push(p); } return out; };
    const R = c.points.R.xy, L = c.points.L.xy, y1 = (a.arch?.(0) ?? c.arch(0))[1] + 4, arch = []; // tandboog tussen de hoektanden
    for (const p of c.arch.points) if (p[1] > (p[0] < 0 ? R : L)[1] - 0.5 && p[0] > R[0] - 0.5 && p[0] < L[0] + 0.5) { const q = at(p[0], p[1]); if (q) arch.push(q); }
    return lines = { key, mid: drape([0, y1], [0, Math.max(0, y1 - 34)], 60), cross: c.papilla ? [...drape(R, [c.papilla.x, c.papilla.y], 30), ...drape([c.papilla.x, c.papilla.y], L, 30)] : [], arch };
  }
  function draw(g) {
    const how = ctx.shown(); if (!how) return; const c = ctx.can(); if (!c || !S.frame) return; const W = S.coarsePointer ? 3.5 : 2.5, q = geometry(c), h = viewer.canvas.clientHeight || 600;
    if (how === 'sleep') { add(g, q.mid, C.mid, W); add(g, q.cross, C.line, W); add(g, q.arch, C.arch, W - 0.5); }
    // bij het opstellen: de hoektandlijn recht omhoog tot aan het occlusievlak, zoals op een beetwal
    if (how === 'kijk') { const N = S.frame.N, up = (S.teethPlan?.rule?.front ?? 10) + 1.5; for (const k of ['R', 'L']) { const o = c.points[k].p, top = o.map((v, i) => v + N[i] * up); for (const l of [makeFatLine([o, top], C.halo, { width: W + 2, opacity: 0.7, depthTest: false, renderOrder: 12 }), makeFatLine([o, top], C.tooth, { width: W - 0.5, opacity: 0.95, depthTest: false, renderOrder: 13 })]) g.add(l); g.add(makeLabel(String(c.points[k].fdi), top, { color: '#ffd98a', px: S.coarsePointer ? 25 : 21, view: h, lift: 0.2 })); } }
    for (const p of handles()) { if (how !== 'sleep' && p.key !== 'R' && p.key !== 'L') continue; const on = act?.key === p.key || hover === p.key, size = how === 'sleep' ? (S.coarsePointer ? 24 : 17) + (on ? 5 : 0) : 11; const d = makeRoundDots([p.p], on ? 0xffffff : p.color, size, { renderOrder: 14 }); if (d) g.add(d); if (how === 'sleep' && act?.key !== p.key) g.add(makeLabel(p.label, p.p, { color: p.key === 'R' || p.key === 'L' ? '#ffd98a' : '#a9ecf7', px: S.coarsePointer ? 25 : 21, view: h, lift: p.key === 'P' ? -1.9 : 0.75 })); }
  }
  return { draw, handles, busy: () => !!act };
}
