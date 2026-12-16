// Orthographic view: smaller depth is nearer, matching the painter convention.
export function pointVisible(p, triangles, eps=1e-8){
 if(!p||p.length!==3||!p.every(Number.isFinite))return false;
 for(const {points:[a,b,c]} of triangles){
 const ux=b[0]-a[0],uy=b[1]-a[1],vx=c[0]-a[0],vy=c[1]-a[1],x=p[0]-a[0],y=p[1]-a[1],d=ux*vy-uy*vx;
 if(Math.abs(d)<eps)continue;
 const s=(x*vy-y*vx)/d,t=(ux*y-uy*x)/d;
 if(s>=-eps&&t>=-eps&&s+t<=1+eps&&a[2]+s*(b[2]-a[2])+t*(c[2]-a[2])<p[2]-eps)return false;
 }return true;
}
export function visibleLabels(projected, labels){
 const points=new Map();for(const t of projected)t.indices.forEach((id,i)=>points.set(id,t.points[i]));
 return labels.filter(l=>pointVisible(points.get(l.ids[0]),projected)&&pointVisible(points.get(l.ids[1]),projected));
}
