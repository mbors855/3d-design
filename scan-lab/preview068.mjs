// Display-only vertex clustering; never a design or production mesh.
export function previewPacked(mesh,limit=12000){
 const {vertices:v,faces:f}=mesh; const nv=v.length/3,nf=f.length/3;if(!Number.isSafeInteger(limit)||limit<1||!nf)throw Error('Ongeldige preview');
 if(nf<=limit){const triples=a=>Array.from({length:a.length/3},(_,i)=>[a[i*3],a[i*3+1],a[i*3+2]]);return {mesh:{vertices:triples(v),faces:triples(f)},partial:false,total:nf,shown:nf};}
 const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];for(let i=0;i<v.length;i+=3)for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],v[i+k]);hi[k]=Math.max(hi[k],v[i+k])}
 const span=Math.max(...hi.map((x,k)=>x-lo[k]));if(!(span>0&&Number.isFinite(span)))throw Error('Ongeldige omvang');
 for(let bins=64;bins>=2;bins=Math.floor(bins/2)){
 const map=new Map(),ids=new Int32Array(nv),sums=[],faces=[],seen=new Set();
 for(let i=0;i<nv;i++){const p=[v[3*i],v[3*i+1],v[3*i+2]];const cell=k=>Math.min(bins-1,Math.floor((p[k]-lo[k])/span*bins));const key=(cell(0)*bins+cell(1))*bins+cell(2);let j=map.get(key);if(j===undefined){j=sums.length;map.set(key,j);sums.push([0,0,0,0])}ids[i]=j;const s=sums[j];for(let k=0;k<3;k++)s[k]+=p[k];s[3]++}
 const vertices=sums.map(s=>s.slice(0,3).map(x=>x/s[3]));
 for(let i=0;i<f.length;i+=3){const a=[ids[f[i]],ids[f[i+1]],ids[f[i+2]]];if(new Set(a).size!==3)continue;let [i0,i1,i2]=a;if(i0>i1)[i0,i1]=[i1,i0];if(i1>i2)[i1,i2]=[i2,i1];if(i0>i1)[i0,i1]=[i1,i0];const n=vertices.length;const key=n<=208063?(i0*n+i1)*n+i2:`${i0},${i1},${i2}`;if(seen.has(key))continue;seen.add(key);const [p,q,r]=a.map(i=>vertices[i]);const u=q.map((x,k)=>x-p[k]),w=r.map((x,k)=>x-p[k]);if(Math.hypot(u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0])>1e-12)faces.push(a)}
 if(faces.length&&faces.length<=limit)return {mesh:{vertices,faces},partial:true,total:nf,shown:faces.length,sourceToPreview:ids};
 }throw Error('Geen bruikbare vereenvoudigde weergave');
}
