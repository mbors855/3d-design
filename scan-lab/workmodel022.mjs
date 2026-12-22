import {prepareMesh} from './mesh_view.mjs';
const copy=m=>({vertices:m.vertices.map(p=>[...p]),faces:m.faces.map(f=>[...f])});
export class WorkModel {
 #source; #mesh; #history=[];
 constructor(mesh){prepareMesh(mesh);this.#source=copy(mesh);this.#mesh=copy(mesh)}
 get original(){return copy(this.#source)} get mesh(){return copy(this.#mesh)} get canExport(){return false}
 #commit(m){prepareMesh(m);this.#history.push(this.#mesh);this.#mesh=m;return this.mesh}
 undo(){if(this.#history.length)this.#mesh=this.#history.pop();return this.mesh}
 reset(){this.#history=[];this.#mesh=copy(this.#source);return this.mesh}
 orient(angle){if(!Number.isFinite(angle))throw Error('Ongeldige hoek');const m=this.mesh,c=Math.cos(angle),s=Math.sin(angle);m.vertices=m.vertices.map(([x,y,z])=>[x,c*y-s*z,s*y+c*z]);return this.#commit(m)}
 trim(z){if(!Number.isFinite(z))throw Error('Ongeldige trimgrens');const m=this.mesh,v=m.vertices,f=[],edges=new Map();const inside=i=>v[i][2]>=z;const cut=(a,b)=>{if(v[a][2]===z)return a;if(v[b][2]===z)return b;const k=[a,b].sort((a,b)=>a-b).join(',');if(edges.has(k))return edges.get(k);const t=(z-v[a][2])/(v[b][2]-v[a][2]);const i=v.length;v.push([v[a][0]+t*(v[b][0]-v[a][0]),v[a][1]+t*(v[b][1]-v[a][1]),z]);edges.set(k,i);return i};for(const tri of m.faces){const p=[];for(let j=0;j<3;j++){const a=tri[j],b=tri[(j+1)%3];if(inside(a))p.push(a);if(inside(a)!==inside(b))p.push(cut(a,b))}const q=[...new Set(p)];for(let j=1;j+1<q.length;j++)f.push([q[0],q[j],q[j+1]])}if(!f.length)throw Error('Trim verwijdert het volledige oppervlak');const used=[...new Set(f.flat())],map=new Map(used.map((i,j)=>[i,j]));return this.#commit({vertices:used.map(i=>v[i]),faces:f.map(t=>t.map(i=>map.get(i)))})}
}
export function fromScan(result){return new WorkModel(result.surface)}
