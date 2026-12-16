// One cached projection per active immutable work-model revision. Explicit clear on edits.
export function createPicker(){
 let cache=null, builds=0;
 function clear(){cache=null;}
 function pick(mesh,preview,index,yaw,pitch){
 const ids=preview.sourceToPreview,p=preview.mesh.vertices[index];
 if(!p||!ids||ids.length!==mesh.vertices.length||![yaw,pitch].every(Number.isFinite))throw Error('Ongeldige bronselectie');
 if(!cache||cache.mesh!==mesh||cache.preview!==preview||cache.yaw!==yaw||cache.pitch!==pitch){
 cache=null;
 const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
 const v=mesh.vertices.map(([x,y,z])=>{const b=-sy*x+cy*z;return [cy*x+sy*z,cp*y-sp*b,sp*y+cp*b]});
 // Conservative projected grid: large faces go into an always-checked overflow list.
 const size=64, buckets=Array.from({length:size*size},()=>[]),overflow=[];
 let xmin=Infinity,xmax=-Infinity,ymin=Infinity,ymax=-Infinity;
 for(const p of v){if(!p.every(Number.isFinite))throw Error('Ongeldig bronpunt');xmin=Math.min(xmin,p[0]);xmax=Math.max(xmax,p[0]);ymin=Math.min(ymin,p[1]);ymax=Math.max(ymax,p[1]);}
 const cell=(x,lo,hi)=>hi===lo?0:Math.max(0,Math.min(size-1,Math.floor((x-lo)/(hi-lo)*size)));
 const ix=x=>cell(x,xmin,xmax),iy=y=>cell(y,ymin,ymax);
 const groups=new Map();const seen=new Set();
 for(const f of mesh.faces){for(const i of f){if(!v[i])throw Error("Ongeldig bronpunt");if(!seen.has(i)){seen.add(i);const k=ids[i];if(!groups.has(k))groups.set(k,[]);groups.get(k).push(i);}}const [a,b,d]=f.map(i=>v[i]);const l=ix(Math.min(a[0],b[0],d[0])),r=ix(Math.max(a[0],b[0],d[0])),t=iy(Math.min(a[1],b[1],d[1])),u=iy(Math.max(a[1],b[1],d[1]));if((r-l+1)*(u-t+1)>64){overflow.push(f);continue;}for(let y=t;y<=u;y++)for(let x=l;x<=r;x++)buckets[y*size+x].push(f);}
 cache={mesh,preview,yaw,pitch,v,buckets,overflow,ix,iy,size,groups};builds++;
 }
 const {v,buckets,overflow,ix,iy,size,groups}=cache;
 const candidates=(groups.get(index)||[]).map(i=>({index:i,distance:Math.hypot(...mesh.vertices[i].map((x,k)=>x-p[k]))})).sort((a,b)=>a.distance-b.distance||a.index-b.index);
 const eps=1e-9;let rejected=0;
 for(const c of candidates){const q=v[c.index];let hidden=false;for(const f of [...buckets[iy(q[1])*size+ix(q[0])],...overflow]){const [a,b,d]=f.map(i=>v[i]);if(q[0]<Math.min(a[0],b[0],d[0])||q[0]>Math.max(a[0],b[0],d[0])||q[1]<Math.min(a[1],b[1],d[1])||q[1]>Math.max(a[1],b[1],d[1]))continue;const ux=b[0]-a[0],uy=b[1]-a[1],wx=d[0]-a[0],wy=d[1]-a[1],det=ux*wy-uy*wx;if(!det)continue;const x=q[0]-a[0],y=q[1]-a[1],s=(x*wy-y*wx)/det,t=(ux*y-uy*x)/det;if(s>=-eps&&t>=-eps&&s+t<=1+eps&&a[2]+s*(b[2]-a[2])+t*(d[2]-a[2])<q[2]-eps){hidden=true;break}}
 if(!hidden)return {...c,count:candidates.length,rejected};rejected++;
 }throw Error('Geen zichtbaar bronpunt in cluster');
}

 return {pick,clear,buildCount:()=>builds};
}
