import { preflight } from './production-base082.mjs'

// Experimental geometric preview. No calibration or production release.
export function makeMeshBasePreview(patch, lift) {
  const fail=(why)=>{ throw new Error(why) }
  const {vertices:v,faces:f}=patch??{}
  if(!Array.isArray(v)||!Array.isArray(f)||v.length<3||v.length>30000||
     f.length<1||f.length>60000||!Number.isFinite(lift)||lift<=0) fail('Ongeldige selectie of hoogte.')
  const projected=new Set()
  for(const p of v){
    if(!Array.isArray(p)||p.length!==3||!p.every(Number.isFinite)||
       !Number.isFinite(p[2]+lift)||p[2]+lift<=p[2]) fail('Onbruikbare hoogte of coördinaten.')
    const xy=p[0]+':'+p[1]
    if(projected.has(xy)) fail('Meerdere hoogten of dubbele punten op dezelfde positie.')
    projected.add(xy)
  }
  const xs=v.map(p=>p[0]),ys=v.map(p=>p[1])
  const maxRange=Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys))
  const tol=32*Number.EPSILON*maxRange*maxRange
  if(!Number.isFinite(tol)||tol<=0)fail('Numeriek onbruikbare projectie.')
  const area=(a,b,c)=>(v[b][0]-v[a][0])*(v[c][1]-v[a][1])-
                        (v[b][1]-v[a][1])*(v[c][0]-v[a][0])
  const edge=new Map(), faceSeen=new Set(), links=Array.from(v,()=>new Map())
  const neighbors=Array.from(f,()=>[])
  let grad=0,sign=0
  const forward=[]
  const addLink=(a,b,c)=>{
    const l=links[a]
    if(!l.has(b))l.set(b,new Set())
    if(!l.has(c))l.set(c,new Set())
    l.get(b).add(c);l.get(c).add(b)
  }
  for(const [i,t] of f.entries()){
    if(!Array.isArray(t)||t.length!==3||new Set(t).size!==3||
       !t.every(j=>Number.isInteger(j)&&j>=0&&j<v.length)) fail('Ongeldige driehoek.')
    const lo=Math.min(...t), hi=Math.max(...t), mid=t[0]+t[1]+t[2]-lo-hi
    const key=(lo*v.length+mid)*v.length+hi
    if(faceSeen.has(key))fail('Dubbele driehoek.')
    faceSeen.add(key)
    const [a,b,c]=t,d=area(a,b,c)
    if(!Number.isFinite(d)||Math.abs(d)<=tol)fail('Te steile of vlakgevallen projectie.')
    if(sign && Math.sign(d)!==sign)fail('Pasvlak vouwt of heeft gedraaide vlakken.')
    sign=Math.sign(d)
    const u=v[b].map((x,j)=>x-v[a][j]), w=v[c].map((x,j)=>x-v[a][j])
    const g=Math.hypot((u[2]*w[1]-u[1]*w[2])/d,(u[0]*w[2]-u[2]*w[0])/d)
    if(!Number.isFinite(g))fail('Onbruikbare helling.')
    grad=Math.max(grad,g)
    const face=sign>0?[a,b,c]:[a,c,b]
    forward.push(face)
    for(let k=0;k<3;k++){
      const p=face[k],q=face[(k+1)%3]
      addLink(p,q,face[(k+2)%3])
      const key=Math.min(p,q)*v.length+Math.max(p,q)
      const prior=edge.get(key)
      if(!prior)edge.set(key,{p,q,i,count:1})
      else {
        if(prior.count!==1||prior.p===p)fail('Niet-manifold of verkeerd gerichte rand.')
        prior.count++
        neighbors[i].push(prior.i);neighbors[prior.i].push(i)
      }
    }
  }
  const reached=new Set([0]), queue=[0]
  for(let i=0;i<queue.length;i++)for(const p of neighbors[queue[i]])if(!reached.has(p)){reached.add(p);queue.push(p)}
  if(reached.size!==f.length||v.length-edge.size+f.length!==1)fail('Pasvlak is geen enkel schijfvormig oppervlak.')
  const next=new Map(), incoming=new Set()
  for(const {p,q,count} of edge.values()) if(count===1){
    if(next.has(p)||incoming.has(q))fail('Rand raakt zichzelf.')
    next.set(p,q);incoming.add(q)
  }
  if(next.size<3||next.size>1000)fail('Geen geschikte buitenrand.')
  const boundary=[],seen=new Set()
  let p=next.keys().next().value
  while(!seen.has(p)){
    if(!next.has(p))fail('Onvolledige buitenrand.')
    seen.add(p);boundary.push(p);p=next.get(p)
  }
  if(p!==boundary[0]||boundary.length!==next.size)fail('Rand bestaat uit meerdere lussen.')
  for(const [j,l] of links.entries()){
    if(!l.size)fail('Ongebruikt punt.')
    const n=[...l.keys()][0], found=new Set([n]), todo=[n]
    for(let i=0;i<todo.length;i++)for(const k of l.get(todo[i]))if(!found.has(k)){found.add(k);todo.push(k)}
    const degree=[...l.values()].map(s=>s.size)
    if(found.size!==l.size||degree.some(d=>d!==1&&d!==2)||
       degree.filter(d=>d===1).length!==(seen.has(j)?2:0))fail('Pasvlak heeft een niet-manifold punt.')
  }
  for(let j=0;j<boundary.length;j++){
    const a=boundary[j], b=boundary[(j+1)%boundary.length], c=boundary[(j+2)%boundary.length]

    if(area(a,b,c)===0&&
       (v[b][0]-v[a][0])*(v[c][0]-v[b][0])+(v[b][1]-v[a][1])*(v[c][1]-v[b][1])<=0)fail('Buitenrand loopt terug.')
  }
  // A consistently oriented triangulated disk with a simple projected boundary
  // has a one-to-one planar projection. Reject ambiguous near contacts conservatively.
  const on=(a,b,c)=>Math.abs(area(a,b,c))<=tol &&
    v[c][0]>=Math.min(v[a][0],v[b][0]) && v[c][0]<=Math.max(v[a][0],v[b][0]) &&
    v[c][1]>=Math.min(v[a][1],v[b][1]) && v[c][1]<=Math.max(v[a][1],v[b][1]);
  const segments=boundary.map((a,i)=>{const b=boundary[(i+1)%boundary.length];return [v[a][0],v[a][1],v[b][0]-v[a][0],v[b][1]-v[a][1],Math.min(v[a][0],v[b][0]),Math.max(v[a][0],v[b][0]),Math.min(v[a][1],v[b][1]),Math.max(v[a][1],v[b][1])]});
  const side=(e,p)=>e[2]*(v[p][1]-e[1])-e[3]*(v[p][0]-e[0]);
  for(let i=0;i<boundary.length;i++)for(let j=i+2;j<boundary.length;j++){
    if(i===0&&j===boundary.length-1)continue;
    const a=boundary[i],b=boundary[(i+1)%boundary.length],c=boundary[j],d=boundary[(j+1)%boundary.length];
    const e=segments[i],h=segments[j];
    // Strict separation is safe even for the conservative near-contact predicate.
    const disjoint=e[5]<h[4]||h[5]<e[4]||e[7]<h[6]||h[7]<e[6];
    const s=side(segments[i],c),t=side(segments[i],d),u=side(segments[j],a),w=side(segments[j],b);
    if((Math.sign(s)!==Math.sign(t)&&Math.sign(u)!==Math.sign(w))||(!disjoint&&(on(a,b,c)||on(a,b,d)||on(c,d,a)||on(c,d,b))))fail('Buitenrand doorsnijdt of raakt zichzelf.');
  }
  const offset=v.length
  const vertices=v.map(p=>[...p]).concat(v.map(([x,y,z])=>[x,y,z+lift]))
  const faces=forward.flatMap(([a,b,c])=>[[a,c,b],[a+offset,b+offset,c+offset]])
  for(const [a,b] of next)faces.push([a,b,b+offset],[a,b+offset,a+offset])
  const mesh={vertices,faces}, report=preflight(mesh)
  if(!report.edgeCheckPassed)fail('De geslotenheidscontrole is mislukt.')
  return {mesh,report,unit:'unverified',lift,maxProjectedSlope:grad,sourcePreserved:true,
      surfaceSeparationLowerBound:lift/Math.hypot(1,grad),productionExportAllowed:false}
}
