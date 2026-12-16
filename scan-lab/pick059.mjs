import {pointVisible} from './visibility042.mjs';
// Only visible preview vertices may be selected. Source mapping remains indicative.
export function visiblePick(triangles,x,y,radius=18){
 if(![x,y,radius].every(Number.isFinite)||radius<=0)throw Error('Ongeldige selectie');
 const candidates=new Map();for(const t of triangles)t.indices.forEach((id,i)=>{const p=t.points[i],d=Math.hypot(p[0]-x,p[1]-y);if(d<=radius)candidates.set(id,{id,p,d})});
 const sorted=[...candidates.values()].sort((a,b)=>a.d-b.d||a.p[2]-b.p[2]||a.id-b.id);
 return sorted.find(c=>pointVisible(c.p,triangles))?.id??null;
}
export function visiblePair(pair,triangles,x,y,radius){const i=visiblePick(triangles,x,y,radius);if(i===null)return pair;if(pair.length===2)return [i];return pair.includes(i)?pair:[...pair,i];}
