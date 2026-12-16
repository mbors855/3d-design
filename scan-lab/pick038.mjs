// Select a vertex only on the frontmost painted triangle at the pointer.
export function pickVertex(projected,x,y,radius=18){
 if(![x,y,radius].every(Number.isFinite)||radius<=0)return null;
 for(const t of [...projected].reverse()){
 const [a,b,c]=t.points;const cross=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
 const area=cross(a,b,c);if(Math.abs(area)<1e-9)continue;
 const signs=[cross(a,b,[x,y]),cross(b,c,[x,y]),cross(c,a,[x,y])];
 if(signs.some(s=>s*area< -1e-8))continue;
 const ds=t.points.map(p=>Math.hypot(p[0]-x,p[1]-y));const i=ds.indexOf(Math.min(...ds));return ds[i]<=radius?t.indices[i]:null;
 }return null;
}
