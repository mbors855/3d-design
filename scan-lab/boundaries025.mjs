// Diagnostic edges only; never infer or fill missing anatomy.
export function boundaryEdges(mesh){const counts=new Map();for(const t of mesh.faces)for(let j=0;j<3;j++){const a=t[j],b=t[(j+1)%3],pair=[Math.min(a,b),Math.max(a,b)],key=pair.join(',');const e=counts.get(key)||{pair,n:0};e.n++;counts.set(key,e)}return [...counts.values()].filter(e=>e.n===1).map(e=>e.pair)}
