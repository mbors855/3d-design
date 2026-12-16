import {runZone as legacy} from './zone-worker087.mjs';
import {makeMeshBasePreview} from './mesh-base-preview107.mjs';
export function runZone({mesh,lift,distributed=false}, {now=()=>performance.now(), maxAttempts=12000}={}){
 if(!distributed)return legacy({mesh,lift});
 const end=now()+14000, {vertices,faces}=mesh,n=faces.length;
 const edges=new Map(),adj=new Int32Array(n*3).fill(-1);
 for(let i=0;i<n;i++){if((i&4095)===0&&now()>=end)throw Error('Zoekopdracht onderbroken tijdens voorbereiding; werkmodel ongewijzigd');for(let j=0;j<3;j++){const a=faces[i][j],b=faces[i][(j+1)%3],k=Math.min(a,b)*vertices.length+Math.max(a,b),slot=3*i+j;const old=edges.get(k);if(old===undefined)edges.set(k,slot);else if(old>=0){adj[old]=i;adj[slot]=Math.floor(old/3);edges.set(k,-1)}else { /* nonmanifold: final preview validates */ }}}
 // Prefer locally horizontal faces, with both winding directions supported.
 const quality=new Float32Array(n);
 for(let i=0;i<n;i++){if((i&4095)===0&&now()>=end)throw Error('Zoekopdracht onderbroken tijdens voorbereiding; werkmodel ongewijzigd');const [a,b,c]=faces[i].map(j=>vertices[j]);const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],u=c[0]-a[0],v=c[1]-a[1],w=c[2]-a[2];const nz=x*v-y*u, norm=Math.hypot(y*w-z*v,z*u-x*w,nz);quality[i]=norm?nz/norm:0;}
 const seeds=[];const blocks=Math.min(n,256);
 for(let s=0;s<blocks;s++){let best=Math.floor(s*n/blocks);for(let i=best+1;i<Math.floor((s+1)*n/blocks);i++)if(Math.abs(quality[i])>Math.abs(quality[best]))best=i;seeds.push(best)}
 let attempts=0; const available=()=>now()<end&&attempts<maxAttempts; const result=ids=>{const stopReason=ids.length===512?"target":now()>=end?"deadline":attempts>=maxAttempts?"budget":"exhausted";return {ids,attempts,rejected,searchComplete:stopReason==="target"||stopReason==="exhausted",stopReason}};
 const grow=ids=>{let best=ids.slice();const members=new Set(best),frontier=new Set();const addNeighbors=i=>{for(let j=0;j<3;j++){const q=adj[i*3+j];if(q>=0&&!members.has(q))frontier.add(q)}};best.forEach(addNeighbors);while(best.length<512&&available()){const ordered=[...frontier].sort((a,b)=>Math.abs(quality[b])-Math.abs(quality[a]));let added=false;for(const i of ordered){if(!available())break;const candidate=[...best,i];if(check(candidate)){best=candidate;members.add(i);frontier.delete(i);addNeighbors(i);added=true;break}}if(!added)break}return best}; const rejected=Object.create(null);
 const check=ids=>{const map=new Map(),v=[],f=ids.map(i=>faces[i].map(j=>{if(!map.has(j)){map.set(j,v.length);v.push(vertices[j])}return map.get(j)}));attempts++;try{makeMeshBasePreview({vertices:v,faces:f},lift);return true}catch(e){const reason=e.message; rejected[reason]=(rejected[reason]||0)+1;return false}};
 for(let s=0;s<Math.min(n,256)&&available();s++){
 const seed=seeds[s], region=[seed],seen=new Set(region);
 for(let i=0;i<region.length&&region.length<64;i++)for(let j=0;j<3&&region.length<64;j++){const q=adj[region[i]*3+j];if(q>=0&&!seen.has(q)&&quality[q]*quality[seed]>0){seen.add(q);region.push(q)}}
 // Grow only valid convex prefixes, retaining up to four alternatives per depth.
 let beam=[[seed]];
 for(let depth=1;depth<12&&beam.length&&available();depth++){
  const next=[],keys=new Set();
  for(const ids of beam){
   const frontier=[...new Set(ids.flatMap(i=>Array.from(adj.subarray(i*3,i*3+3))))].filter(i=>i>=0&&seen.has(i)&&!ids.includes(i)).sort((a,b)=>Math.abs(quality[b])-Math.abs(quality[a]));
   for(const i of frontier){if(!available()||next.length>=4)break;const candidate=[...ids,i],key=candidate.slice().sort((a,b)=>a-b).join(',');if(keys.has(key))continue;keys.add(key);if(check(candidate)){if(candidate.length===12)return result(grow(candidate));next.push(candidate)}}
  }
  beam=next;
 }
 // Retain previous search as fallback for patches with nonconvex intermediate prefixes.
 for(let offset=0;offset+12<=region.length&&available();offset+=4){const ids=region.slice(offset,offset+12);if(check(ids))return result(grow(ids))}

 }
 throw Error('Geen geldige zone binnen gezamenlijke zoeklimiet; '+JSON.stringify({attempts,rejected}));
}
if(typeof self!=='undefined')self.onmessage=e=>{try{self.postMessage({result:runZone(e.data)})}catch(err){self.postMessage({error:err.message})}};
