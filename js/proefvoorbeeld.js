// v94: proefvoorbeelden bij de demo-kaak, om te zien hoe de maat van de tanden een waswal of een oude prothese volgt. Nagemaakt, geen
// echte scans: een beetplaat met een waswal waar de lijnen in staan (de hoektanden wat verder naar achteren dan gemiddeld), en een
// prothese met kleine tanden. Allebei met de binnenkant erbij, en in een andere stand: het programma past ze zelf op de kaak.
import * as THREE from 'three';
import { biteRim, rimGrooves } from './construct.js';
import { setupArch, occlusalPlaneRule, crestArch } from './anatomy.js';
import { canineAnalysis, archSides } from './canines.js';
import { placeTeeth } from './setup.js';
import { ArchRow, contactPack } from './arrange.js';
import { shell } from './shell.js';
import { concatSoups } from './stl.js';
import { unionSubtract } from './csg.js';
import { applyMatrixToSoup } from './mesh.js';

// zoals apart gescand: gekanteld en een eind verderop
const AWAY = new THREE.Matrix4().makeTranslation(45, -30, 20).multiply(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(0.5, 0.3, 1).normalize(), 0.9)).elements;

/**
 * kind: 'wal' of 'oud'. frame, an, cast: de kaak (analyseJaw); under: het deel van de kaak onder de plaat (soup); conform: sluit de
 * onderkant van de wal aan op de plaat (zie biteRim). Geeft { soup, reach (mm langs de boog tot de hoektandlijn) | scale }.
 */
export async function demoExample(kind, { frame, an, cast, under, conform = null }) {
  const upper = frame.jaw === 'upper', rule = occlusalPlaneRule(an), crest = crestArch(an), plate = shell(under, { gap: 0, wall: 2 }), at = h => t => Math.max(h(t), crest.heightAt(t) + 9);
  if (kind === 'wal') {
    const arch = setupArch(an, { concept: 'gysi', extend: 0 }), can = canineAnalysis(cast, an), sides = archSides(can.arch), reach = Math.min(can.reach, can.mean * 1.06) + (upper ? 1.2 : 1);
    const near = xy => { let t = 0, d = Infinity; for (let i = 0; i <= 1200; i++) { const u = -1 + i / 600, p = arch(u), e = (p[0] - xy[0]) ** 2 + (p[1] - xy[1]) ** 2; if (e < d) { d = e; t = u; } } return t; };
    const geo = { width: 8, anteriorWidth: 5.5, height: at(t => rule?.at(Math.abs(t), 1) ?? 11), embed: 3, arch }, marks = [0, near(sides.at(-1, reach)), near(sides.at(1, reach))].map(t => ({ t, from: crest.heightAt(t) + 3 }));
    const wax = await unionSubtract([biteRim(frame, { ...geo, conform })], rimGrooves(frame, marks, { ...geo, depth: 0.5 })); return { soup: applyMatrixToSoup(concatSoups([plate, wax]), AWAY), reach };
  }
  const scale = 0.9, arch = setupArch(an, { concept: 'gysi', scale, extend: 6 }), ids = [1, 2, 3, 4, 5, 6].flatMap(t => upper ? [10 + t, 20 + t] : [40 + t, 30 + t]), h = rule ? s => Math.max(rule.at(s, 40), 9) - 1 : () => 10;
  const objs = placeTeeth(ids, frame, { arch, scale, occlusalHeight: h }).map(t => { const o = new THREE.Object3D(); o.position.copy(t.position); o.quaternion.copy(t.quaternion); o.userData = { fdi: t.fdi, soup: t.soup }; o.updateMatrix(); return o; }); contactPack(new ArchRow(frame, arch), objs, { overlap: 0.05 });
  const teeth = objs.map(o => { o.updateMatrix(); return applyMatrixToSoup(o.userData.soup, o.matrix.elements); }), gum = biteRim(frame, { width: 9, height: t => crest.heightAt(t) + 3.5, embed: 3, arch: setupArch(an, { concept: 'gysi', scale, extend: 0 }), conform });
  return { soup: applyMatrixToSoup(concatSoups([plate, gum, ...teeth]), AWAY), scale };
}
