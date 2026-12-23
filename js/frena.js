// v92: lipbandjes, wangbandjes en de tongriem uitsparen in een omtrek die al glad is. Eerst zat de uitsparing in de ruwe omtrek
// (één dwarsdoorsnede per 1,8 mm) en maakte het gladstrijken daarna van de smalle V een boog van 6–8 mm: de flens eindigde in
// het front mm's boven de plooi. Nu: de omtrek loopt eerst glad langs de plooi, en pas dan wordt per bandje, op doorsneden om
// de 0,4 mm, precies zoveel weggehaald als het bandje hoog en breed is, plus wat speling.
import { RULES, crossSection, surfaceAt } from './anatomy.js';
import { smoothOutline } from './scan-edit.js';
import { resampleLoop, axisBasis } from './trim.js';
import { roundTips } from './contour.js';
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t), med = a => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };

// v97: welke elementen staan met de hals buiten de basisrand (> min mm), en komt dat door een bandje? teeth: [{ fdi, over, neck, me, w }]
// (neck = labiaalste halspunt, me = mesiaal, w = halve halsbreedte). Bij een bandje is de rand met opzet uitgespaard: ruimer
// tekenen zou de prothese op het bandje laten drukken, dus dat hoort een ander advies te krijgen dan een te krappe omtrek.
export function teethOverEdge(teeth, analysis, { min = 1, slack = 2.5 } = {}) {
  const bands = analysis ? analysis.frena.filter(f => f.side !== 'lingual').map(f => ({ p: analysis.profiles[f.i]?.crest, N: analysis.frame.N })).filter(b => b.p) : [], out = { band: [], edge: [] };
  for (const t of teeth ?? []) { if (!(t.over > min)) continue; const hit = bands.some(({ p, N }) => { const d = sub(p, t.neck), h = dot(d, N), q = d.map((v, k) => v - h * N[k]); return Math.abs(dot(q, t.me)) < t.w + slack && Math.hypot(...q) < 16; }); out[hit ? 'band' : 'edge'].push({ fdi: t.fdi, over: t.over }); }
  for (const k of ['band', 'edge']) out[k].sort((a, b) => a.fdi - b.fdi);
  return out;
}

/** points: gesloten omtrek op de scan (zonder uitsparingen). Geeft { points, frena: [{ side, t, depth, width }] }. */
export function carveFrena(points, cast, analysis, kind = 'beetplaat', { relief = 0.8, reach = 8, step = 0.4 } = {}) {
  const { frame, profiles, frena } = analysis, short = (RULES[kind] ?? RULES.beetplaat).short, N = frame.N, H = p => dot(sub(p, frame.O), N), flat = v => { const d = dot(v, N); return v.map((x, k) => x - d * N[k]); }, done = [];
  let loop = points.map(p => p.slice()); const touched = new Set();
  for (const f of frena) {
    const sign = f.side === 'lingual' ? -1 : 1, wide = f.side === 'buccal' && Math.abs(f.t) > 0.2 ? 1.2 : 0.8; // een wangbandje beweegt mee naar voren en achteren: ruimer
    // de kam rond het bandje als lijn, met de richting naar buiten erbij
    const line = profiles.map((p, i) => ({ p, i })).filter(({ p, i }) => !p.missing && Math.abs(i - f.i) <= 8), k0 = line.findIndex(q => q.i === f.i); if (k0 < 0 || line.length < 5) continue;
    const cum = [0]; for (let k = 1; k < line.length; k++) cum.push(cum[k - 1] + Math.hypot(...flat(sub(line[k].p.crest, line[k - 1].p.crest))));
    const cuts = []; for (let s = -reach; s <= reach + 1e-9; s += step) {
      const a = cum[k0] + s; if (a < 0 || a > cum.at(-1)) continue; let k = 0; while (k < cum.length - 2 && cum[k + 1] < a) k++; const u = (a - cum[k]) / (cum[k + 1] - cum[k] || 1), dir = mix(line[k].p.B, line[k + 1].p.B, u).map(v => v * sign), l = Math.hypot(...dir), c0 = mix(line[k].p.crest, line[k + 1].p.crest, u), c = surfaceAt(cast, frame, c0) ?? c0, dirN = dir.map(v => v / l);
      const w = crossSection(cast, frame, c, dirN, { stepD: 0.3 }); const side = [N[1] * dirN[2] - N[2] * dirN[1], N[2] * dirN[0] - N[0] * dirN[2], N[0] * dirN[1] - N[1] * dirN[0]]; cuts.push({ s, c, dir: dirN, side, pts: w.pts, low: w.sulcus ? w.sulcus.h : null, at: w.sulcus ? w.pts.indexOf(w.sulcus) : -1 });
    }
    // hoe diep is de plooi zonder bandje: de doorsneden op 3–7 mm ernaast, aan weerszijden
    const sideLow = (a, b) => { const v = cuts.filter(q => q.low != null && q.s >= a && q.s <= b).map(q => q.low); return v.length ? med(v) : null; }, L = sideLow(-7, -3), R = sideLow(3, 7); if (L == null && R == null) continue;
    const ref = s => { const a = L ?? R, b = R ?? L, u = Math.max(0, Math.min(1, (s + 5) / 10)); return a + (b - a) * u; };
    for (const q of cuts) {
      if (q.low == null) continue; let top = -Infinity; for (const r of cuts) if (r.low != null && Math.abs(r.s - q.s) <= wide + 1e-9) top = Math.max(top, r.low); const up = top - ref(q.s); q.need = null; if (up < 0.35) continue;
      const need = Math.min(top + short + relief * Math.min(1, up / 1.5), H(q.c) - 1.5); let k = q.at; while (k > 0 && q.pts[k].h < need) k--; const a = q.pts[k], b = q.pts[Math.min(q.pts.length - 1, k + 1)], t = a.h > b.h ? Math.max(0, Math.min(1, (a.h - need) / (a.h - b.h))) : 0; q.need = need; q.to = mix(a.p, b.p, t);
    }
    if (!cuts.some(q => q.need != null)) continue; let depth = 0, from = Infinity, till = -Infinity; const next = loop.map(p => p.slice());
    loop.forEach((p, i) => { // bij welke doorsnede hoort dit punt van de omtrek?
      let best = null, bd = 1; for (const q of cuts) { const d = sub(p, q.c), o = dot(d, q.dir); if (o < 0 || o > 22) continue; const e = Math.abs(dot(d, q.side)) / (0.3 + 0.08 * o); if (e < bd) { bd = e; best = q; } } if (!best || best.need == null || H(p) >= best.need) return;
      depth = Math.max(depth, best.need - H(p)); from = Math.min(from, best.s); till = Math.max(till, best.s); next[i] = best.to.slice(); touched.add(next[i]);
    });
    if (depth > 0.3) { loop = next; done.push({ side: f.side, t: f.t, depth, width: till - from }); }
  }
  if (!done.length) return { points, frena: done };
  // punten weer gelijkmatig verdelen en alleen rond de uitsparingen licht afronden (de hoeken van de V)
  const keep = [...touched], fine = resampleLoop(loop, 0.4, 900), near = (p, r) => keep.some(q => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < r), blend = (a, b, r) => a.map((p, i) => near(p, r) ? b[i] : p);
  const soft = blend(fine, smoothOutline(fine, 0.9), 2); // de hoeken waar de uitsparing begint minstens 2 mm rond: anders snijdt de afgeronde plaatrand zichzelf
  return { points: resampleLoop(blend(soft, roundTips(soft, axisBasis(N), { radius: 2, span: 1 }), 4), 0.6, 700), frena: done };
}
