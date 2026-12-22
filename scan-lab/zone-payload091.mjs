import {zonePayload as previous} from './zone-payload088.mjs';
// Filter an explicit bounded region to the edge-connected, similarly oriented component of its first face.
export function zonePayload(work,input,lift){
 const q=previous(work,input,lift); if(!input.trim()){
  const count=q.payload.mesh.faces.length;
  return {...q,mapIds:local=>{
   if(!Array.isArray(local)||local.length!==12||new Set(local).size!==12||Array.from(local).some(i=>!Number.isSafeInteger(i)||i<0||i>=count))throw Error('Ongeldig workerresultaat');
   return local.slice();
  }};
 }
 const {vertices,faces}=q.payload.mesh; const edges=new Map(),adj=faces.map(()=>[]);
 const normals=faces.map(f=>{const [a,b,c]=f.map(i=>vertices[i]);const [x,y,z]=b.map((v,i)=>v-a[i]),[u,v,w]=c.map((v,i)=>v-a[i]);const n=[y*w-z*v,z*u-x*w,x*v-y*u],d=Math.hypot(...n);return d?n.map(x=>x/d):null});
 for(let i=0;i<faces.length;i++)for(let j=0;j<3;j++){const k=[faces[i][j],faces[i][(j+1)%3]].sort((a,b)=>a-b).join(',');const e=edges.get(k)||[];e.push(i);edges.set(k,e)}
 for(const e of edges.values())if(e.length===2){adj[e[0]].push(e[1]);adj[e[1]].push(e[0])}
 const dot=(a,b)=>a&&b?a.reduce((s,x,i)=>s+x*b[i],0):-1;
 let ids=[]; const tried=new Set();
 // Bounded seed search; skip already covered faces, prefer first viable region.
 for(let seed=0,attempts=0;seed<faces.length&&attempts<64;seed++){
  if(tried.has(seed))continue; attempts++;
  const region=[seed],seen=new Set(region);
  for(let i=0;i<region.length;i++)for(const j of adj[region[i]])if(!seen.has(j)&&dot(normals[seed],normals[j])>=.8660254037844386&&dot(normals[region[i]],normals[j])>=.8660254037844386){seen.add(j);region.push(j)}
  tried.add(seed); if(region.length>=12){ids=region;break;}
 }

 if(ids.length<12)throw Error('Samenhangende zoekzone heeft minder dan 12 driehoeken');
 const source=input.trim().split(',').map(Number);return previous(work,ids.map(i=>source[i]).join(','),lift);
}
