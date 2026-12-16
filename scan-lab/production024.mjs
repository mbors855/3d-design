// Independent diagnostic; never grants production permission.
export function inspect(mesh){
 const {vertices:v,faces:f}=mesh;if(!Array.isArray(v)||!Array.isArray(f)||!f.length||v.some(p=>!Array.isArray(p)||p.length!==3||!p.every(Number.isFinite)))throw Error('Ongeldige mesh');
 const edges=new Map(),seen=new Set(),parent=f.map((_,i)=>i);let degenerate=0,duplicate=0;
 const root=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}return i};
 for(const [i,t] of f.entries()){if(!Array.isArray(t)||t.length!==3||t.some(j=>!Number.isInteger(j)||j<0||j>=v.length))throw Error('Ongeldig vlak');const k=[...t].sort((a,b)=>a-b).join(',');if(seen.has(k))duplicate++;seen.add(k);const [a,b,c]=t.map(j=>v[j]);const u=b.map((x,j)=>x-a[j]),w=c.map((x,j)=>x-a[j]);if(Math.hypot(u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0])===0)degenerate++;
 for(let j=0;j<3;j++){const a=t[j],b=t[(j+1)%3],k=`${Math.min(a,b)},${Math.max(a,b)}`,e=edges.get(k)||[];if(e.length)parent[root(i)]=root(e[0].i);e.push({i,sign:Math.sign(b-a)});edges.set(k,e)}}
 let open=0,nonManifold=0,orientation=0;for(const e of edges.values()){if(e.length===1)open++;if(e.length>2)nonManifold++;if(e.length===2&&e[0].sign===e[1].sign)orientation++}return {open,nonManifold,orientation,duplicate,degenerate,components:new Set(f.map((_,i)=>root(i))).size};
}
export function production(mesh,profile='asiga-max2'){if(!['asiga-max2','milling'].includes(profile))throw Error('Onbekend profiel');const topology=inspect(mesh);return {profile,topology,scale:'niet gemeten',selfIntersections:'niet getest',settings:'niet gevalideerd',released:false};}
