// Accumulate pair reconstructions in the first camera's coordinate system.
const mv=(R,p)=>R.map(r=>r.reduce((s,x,i)=>s+x*p[i],0));
const tr=R=>R[0].map((_,i)=>R.map(r=>r[i]));
const add=(a,b)=>a.map((x,i)=>x+b[i]);
const mul=(a,s)=>a.map(x=>x*s);
const key=(x,y)=>`${x},${y}`;
export function startChain(p){return {vertices:p.vertices.map(v=>[...v]),faces:p.faces.map(f=>[...f]),metric:false,views:2,last:p,ids:p.vertices.map((_,i)=>i),scale:1,toWorld:v=>v,drift:0};}
export function extendChain(c,b){
 const a=c.last, lookup=new Map(a.observations.map((o,i)=>[key(o.u2,o.v2),i])), shared=[];
 for(let j=0;j<b.observations.length;j++){const o=b.observations[j],i=lookup.get(key(o.u,o.v));if(i===undefined)continue;const p=add(mv(a.R,a.vertices[i]),a.t),q=b.vertices[j];if(p[2]>0&&q[2]>0)shared.push({i,j,p,q,r:p[2]/q[2]});}
 if(shared.length<12)throw Error('Onvoldoende overlap voor vervolgbeeld');
 const ratios=shared.map(s=>s.r).sort((a,b)=>a-b),s=ratios[Math.floor(ratios.length/2)];
 const error=Math.max(...shared.map(({p,q})=>Math.hypot(...p.map((x,k)=>x-s*q[k]))/p[2]));
 if(!Number.isFinite(s)||s<=0||!Number.isFinite(error)||error>.025||c.drift+error>.08)throw Error('Registratieafwijking te groot');
 const R=tr(a.R),toWorld=v=>c.toWorld(mv(R,add(mul(v,s),mul(a.t,-1))));
 const vertices=c.vertices.map(v=>[...v]),faces=c.faces.map(f=>[...f]),ids=Array(b.vertices.length);
 for(const {i,j} of shared)ids[j]=c.ids[i];
 for(let j=0;j<ids.length;j++)if(ids[j]===undefined){ids[j]=vertices.length;vertices.push(toWorld(b.vertices[j]));}
 const seen=new Set(faces.map(f=>[...f].sort((a,b)=>a-b).join(',')));let added=0;
 for(const f of b.faces){const t=f.map(i=>ids[i]),k=[...t].sort((a,b)=>a-b).join(',');if(new Set(t).size!==3)throw Error('Dubbele hoekpunten');if(!seen.has(k)){seen.add(k);faces.push(t);added++;}}
 const edges=new Map();for(const f of faces)for(let k=0;k<3;k++){const e=[f[k],f[(k+1)%3]].sort((a,b)=>a-b).join(',');const n=(edges.get(e)||0)+1;if(n>2)throw Error('Niet-manifold rand');edges.set(e,n);}
 return {vertices,faces,metric:false,views:c.views+1,last:b,ids,scale:c.scale*s,toWorld,drift:c.drift+error,added};
}
