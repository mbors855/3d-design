const point = p => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite)
const copy = ({vertices,faces}) => ({vertices:vertices.map(v=>v.slice()),faces:faces.map(f=>f.slice())})
const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const sub = (a,b) => a.map((v,i)=>v-b[i])
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
export function beginDesign(mesh) {
  if (!mesh || !Array.isArray(mesh.vertices) || !Array.isArray(mesh.faces) ||
      !mesh.vertices.length || !mesh.faces.length || !mesh.vertices.every(point) ||
      !mesh.faces.every(f=>Array.isArray(f)&&f.length===3&&new Set(f).size===3&&
        f.every(i=>Number.isInteger(i)&&i>=0&&i<mesh.vertices.length))) throw Error('Ongeldig werkmodel.')
  const source=copy(mesh)
  let working=copy(source)
  let undo=[]
  let edited=false
  return {
    original:()=>copy(source),
    current:()=>copy(working),
    trim(normal,offset){
      if(!point(normal)||!Number.isFinite(offset)||!Math.hypot(...normal)) throw Error('Ongeldig snijvlak.')
      const len=Math.hypot(...normal)
      if(!Number.isFinite(len)) throw Error('Ongeldig snijvlak.')
      const n=normal.map(v=>v/len)
      const d=working.vertices.map(p=>dot(p,n)-offset)
      if(!d.every(Number.isFinite)) throw Error('Snijvlak buiten bereik.')
      const vertices=[],faces=[],seen=new Map()
      function put(key,p){
        if(!seen.has(key)){seen.set(key,vertices.length);vertices.push(p.slice())}
        return seen.get(key)
      }
      const vertex=i=>put('v'+i,working.vertices[i])
      function edge(i,j){
        if(d[i]===0)return vertex(i)
        if(d[j]===0)return vertex(j)
        const a=Math.min(i,j),b=Math.max(i,j)
        const s=Math.max(Math.abs(d[a]),Math.abs(d[b]))
        const t=(Math.abs(d[a])/s)/(Math.abs(d[a])/s+Math.abs(d[b])/s)
        return put(a+':'+b,working.vertices[a].map((x,k)=>x*(1-t)+working.vertices[b][k]*t))
      }
      for(const f of working.faces){
        const poly=[]
        for(let k=0;k<3;k++){
          const a=f[k],b=f[(k+1)%3]
          if(d[a]>=0)poly.push(vertex(a))
          if((d[a]>0&&d[b]<0)||(d[a]<0&&d[b]>0))poly.push(edge(a,b))
        }
        for(let k=1;k+1<poly.length;k++){
          const ids=[poly[0],poly[k],poly[k+1]]
          const [a,b,c]=ids.map(i=>vertices[i])
          const area=Math.hypot(...cross(sub(b,a),sub(c,a)))
          if(area>0&&Number.isFinite(area))faces.push(ids)
        }
      }
      if(!faces.length)throw Error('Dit snijvlak verwijdert het hele werkmodel.')
      const unique=new Map()
      const compact=[]
      for(const f of faces) for(let k=0;k<3;k++){
        const i=f[k]
        if(!unique.has(i)){unique.set(i,compact.length);compact.push(vertices[i])}
        f[k]=unique.get(i)
      }
      undo.push({working,edited})
      if(undo.length>16)undo.shift()
      working={vertices:compact,faces}
      edited=true
      return copy(working)
    },
    undo(){if(undo.length)({working,edited}=undo.pop());return copy(working)},
    reset(){undo=[];working=copy(source);edited=false;return copy(working)},
    quality(){return {edited,scaleVerified:false,exportAllowed:false}}
  }
}
