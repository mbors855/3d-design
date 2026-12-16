// Relative face-normal separation, not wall thickness or a clinical threshold.
export function thicknessColors(base, separation){
 const {values,min,max}=separation;
 if(!Array.isArray(values)||!values.length||values.some(v=>!Number.isFinite(v)||v<=0)||min!==Math.min(...values)||max!==Math.max(...values)||base.mesh.faces.length<2*values.length)throw Error('Ongeldige diktegegevens');
 const colors=new Map();const key=t=>[...t].sort((a,b)=>a-b).join(',');
 for(let i=0;i<values.length;i++){
 const t=max===min?.5:(values[i]-min)/(max-min);
 const color=`hsl(${Math.round(30+180*t)},65%,55%)`;
 for(const j of [i,i+values.length])colors.set(key(base.mesh.faces[j]),color);
 }
 return {colorFor:face=>colors.get(key(face))??'#b8e4d1',legend:`Relatieve normale afstand: ${min.toFixed(3)}–${max.toFixed(3)} modeleeneenheden. Oranje = lager, blauw = hoger; zijwanden mintgroen. Geen globale wanddikte of klinische grens.`};
}
