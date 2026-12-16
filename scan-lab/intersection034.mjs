// Floating-point separating-axis test for nondegenerate triangles, including coplanar pairs.
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export function triangleContact(a,b){
 const origin=a[0]; a=a.map(p=>sub(p,origin));b=b.map(p=>sub(p,origin));
 const scale=Math.max(...[...a,...b].map(p=>Math.hypot(...p)));if(!Number.isFinite(scale)||!scale)return 'uncertain';
 a=a.map(p=>p.map(x=>x/scale));b=b.map(p=>p.map(x=>x/scale));
 const edges=t=>t.map((p,i)=>sub(t[(i+1)%3],p));const e=edges(a),f=edges(b),n=cross(e[0],e[1]),m=cross(f[0],f[1]);
 if(Math.hypot(...n)<1e-12||Math.hypot(...m)<1e-12)return 'uncertain';
 const axes=[n,m,...e.flatMap(u=>f.map(v=>cross(u,v))),...e.map(u=>cross(n,u)),...f.map(v=>cross(m,v))];
 for(const axis of axes){const len=Math.hypot(...axis);if(len<1e-14)continue;const p=a.map(v=>dot(v,axis)/len),q=b.map(v=>dot(v,axis)/len);if(Math.max(...p)<Math.min(...q)-1e-10||Math.max(...q)<Math.min(...p)-1e-10)return 'separate';}
 return 'contact-or-near';
}
export function inspectContacts(mesh,limit=2000){const {vertices,faces}=mesh;if(faces.length>limit)return {status:'not-run',released:false};let contacts=0,uncertain=0,shared=0;const examples=[];for(let i=0;i<faces.length;i++)for(let j=i+1;j<faces.length;j++){if(faces[i].some(v=>faces[j].includes(v))){shared++;continue;}const r=triangleContact(faces[i].map(v=>vertices[v]),faces[j].map(v=>vertices[v]));if(r==='uncertain')uncertain++;if(r==='contact-or-near'){contacts++;if(examples.length<20)examples.push([i,j]);}}return {status:'partial',contacts,uncertain,shared,examples,released:false};}
