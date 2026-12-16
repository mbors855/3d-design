export const MAX_TRIANGLES=600000;
// Binary STL only. Exact float-coordinate welding; no inferred units or repairs.
export function importSTL(buffer){
 const d=new DataView(buffer);if(d.byteLength<84)throw Error('STL-header ontbreekt');const n=d.getUint32(80,true);
 if(!n||n>MAX_TRIANGLES||84+50*n!==d.byteLength)throw Error('Ongeldige STL-lengte of limiet (600000 driehoeken)');
 const vertices=[],faces=[],map=new Map();for(let i=0;i<n;i++){const t=[];for(let j=0;j<3;j++){const p=[0,1,2].map(k=>d.getFloat32(84+50*i+12+12*j+4*k,true));if(!p.every(Number.isFinite))throw Error('Ongeldige STL-coördinaat');const key=p.join(',');if(!map.has(key)){map.set(key,vertices.length);vertices.push(p)}t.push(map.get(key))}faces.push(t)}return {vertices,faces};
}
