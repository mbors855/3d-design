import {beginDesign} from './workmodel-base082.mjs'

export function preflight(mesh) {
  const {vertices,faces}=beginDesign(mesh).original()
  const edges=new Map(), seenFaces=new Set()
  const parent=faces.map((_,i)=>i)
  const root=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}return i}
  let duplicateFaces=0, zeroArea=0
  for(const [i,face] of faces.entries()){
    const key=[...face].sort((a,b)=>a-b).join(':')
    if(seenFaces.has(key)) duplicateFaces++
    seenFaces.add(key)
    const [a,b,c]=face.map(j=>vertices[j])
    const [x,y,z]=b.map((p,j)=>p-a[j]), [u,v,w]=c.map((p,j)=>p-a[j])
    const area=Math.hypot(y*w-z*v,z*u-x*w,x*v-y*u)
    if(!Number.isFinite(area)||area===0) zeroArea++
    for(let k=0;k<3;k++){
      const p=face[k],q=face[(k+1)%3]
      const ekey=p<q?p+':'+q:q+':'+p
      const prior=edges.get(ekey)||{index:i,count:0,orientation:0}
      parent[root(i)]=root(prior.index)
      prior.count++
      prior.orientation+=p<q?1:-1
      edges.set(ekey,prior)
    }
  }
  let openEdges=0, nonManifoldEdges=0, wrongOrientation=0
  for(const e of edges.values()){
    if(e.count===1)openEdges++
    else if(e.count>2)nonManifoldEdges++
    else if(e.orientation!==0)wrongOrientation++
  }
  const components=new Set(parent.map((_,i)=>root(i))).size
  const edgeCheckPassed=!(openEdges||nonManifoldEdges||wrongOrientation||duplicateFaces||zeroArea||components!==1)
  return {openEdges,nonManifoldEdges,wrongOrientation,duplicateFaces,zeroArea,components,edgeCheckPassed,
    exportAllowed:false, pending:['Schaal met fysieke referentie', 'Zelfdoorsnijding en lokale topologie',
      'Pasvlak en dikte', 'Productieprofiel en export-herimportcontrole']}
}
