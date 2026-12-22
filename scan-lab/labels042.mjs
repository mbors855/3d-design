// Diagnostic overlay, using the same projection as the displayed mesh.
export function measurementLabels(projected,result){
 if(!result)return [];
 const points=new Map();for(const t of projected) t.indices.forEach((id,i)=>points.set(id,t.points[i]));
 return result.checks.flatMap(r=>{const a=points.get(r.a),b=points.get(r.b);if(!a||!b||![r.predictedMm,r.errorMm].every(Number.isFinite))return [];return [{ids:[r.a,r.b],a:a.slice(0,2),b:b.slice(0,2),label:`${r.predictedMm.toFixed(3)} mm | Δ ${r.errorMm.toFixed(3)} mm`,ok:Math.abs(r.errorMm)<=result.toleranceMm}]});
}
