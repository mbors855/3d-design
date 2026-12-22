import {inspect} from './production024.mjs';
// Experimental vertical shell of an explicitly selected height-field patch.
export function buildBase(mesh, thickness){
 if(!Number.isFinite(thickness)||thickness<=0)throw Error('Positieve dikte vereist');
 const q=inspect(mesh);if(q.components!==1||q.nonManifold||q.orientation||q.duplicate||q.degenerate||!q.open)throw Error('Ongeschikte basispatch');
 const {vertices,faces}=mesh,n=vertices.length,edges=new Map();
 for(const [a,b,c] of faces){const p=vertices[a],r=vertices[b],s=vertices[c];if((r[0]-p[0])*(s[1]-p[1])-(r[1]-p[1])*(s[0]-p[0])<=0)throw Error('Alleen omhoog georiënteerde hoogtevelden');for(const [i,j] of [[a,b],[b,c],[c,a]]){const k=[Math.min(i,j),Math.max(i,j)].join(',');const e=edges.get(k)||[];e.push([i,j]);edges.set(k,e)}}
 const out={vertices:[...vertices.map(p=>[...p]),...vertices.map(([x,y,z])=>[x,y,z+thickness])],faces:[...faces.map(([a,b,c])=>[c,b,a]),...faces.map(t=>t.map(i=>i+n))]};
 for(const e of edges.values())if(e.length===1){const [[a,b]]=e;out.faces.push([a,b,b+n],[a,b+n,a+n]);}
 const t=inspect(out);if(t.open||t.nonManifold||t.orientation||t.components!==1||t.degenerate||t.duplicate)throw Error('Basis topologisch afgewezen');return {mesh:out,verticalThickness:thickness,units:'onbekend',released:false};
}
