import {referenceScale} from './scale035.mjs';
// Materialize only selected vertices; never expose packed storage.
export function packedScale(mesh,refs,tolerance){
 if(!Array.isArray(refs))throw Error('Referenties vereist');
 const points=Object.create(null),missing=new Set();
 for(const r of refs)for(const i of [r.a,r.b]){
  if(!Number.isInteger(i)||i<0||i>=mesh.vertices.length/3)throw Error('Ongeldig referentiepunt');
  points[i]=Array.from(mesh.vertices.subarray(i*3,i*3+3));missing.add(i);
 }
 const result=referenceScale({vertices:points},refs,tolerance);
 for(const i of mesh.faces){missing.delete(i);if(!missing.size)break;}
 if(missing.size)throw Error('Referentiepunt behoort niet tot het werkoppervlak');
 if(result.checks.some(r=>!Number.isFinite(r.predictedMm)||!Number.isFinite(r.errorMm)))throw Error('Ongeldige schaalberekening');
 return result;
}
