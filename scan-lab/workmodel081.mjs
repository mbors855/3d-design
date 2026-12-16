import {packedScale} from './scale071.mjs';
import {previewPacked} from './preview068.mjs';
import {prepareMesh} from './validate080.mjs';
// Private packed snapshots: Float64 preserves source coordinates exactly.
const pack=m=>{const vertices=new Float64Array(m.vertices.length*3),faces=new Uint32Array(m.faces.length*3);m.vertices.forEach((p,i)=>vertices.set(p,i*3));m.faces.forEach((p,i)=>faces.set(p,i*3));return {vertices,faces}};
const unpack=m=>{const triples=a=>Array.from({length:a.length/3},(_,i)=>[a[i*3],a[i*3+1],a[i*3+2]]);return {vertices:triples(m.vertices),faces:triples(m.faces)}};
export const HISTORY_BYTES=64*1024*1024;
const bytes=m=>m.vertices.byteLength+m.faces.byteLength;
export class WorkModel {
 #source; #mesh; #history=[]; #historyBytes=0;
 constructor(mesh){prepareMesh(mesh,true);this.#source=pack(mesh);this.#mesh=this.#source}
 scale(refs,tolerance){return packedScale(this.#mesh,refs,tolerance)}
 preview(limit){return previewPacked(this.#mesh,limit)}
 get faceCount(){return this.#mesh.faces.length/3} get original(){return unpack(this.#source)} get mesh(){return unpack(this.#mesh)} get canExport(){return false}
 selectedMesh(indices){
  if(!Array.isArray(indices)||!indices.length||indices.length>60000||new Set(indices).size!==indices.length||indices.some(i=>!Number.isInteger(i)||i<0||i>=this.faceCount))throw Error('Ongeldige driehoekselectie');
  const vertices=[],map=new Map(),faces=[];const m=this.#mesh;
  for(const i of indices){const face=[];for(let k=0;k<3;k++){const j=m.faces[3*i+k];if(!map.has(j)){map.set(j,vertices.length);vertices.push([m.vertices[3*j],m.vertices[3*j+1],m.vertices[3*j+2]])}face.push(map.get(j))}faces.push(face)}return {vertices,faces};
 }
 get historyBytes(){return this.#historyBytes}
 #capacity(){const extra=this.#mesh===this.#source?0:bytes(this.#mesh);if(this.#historyBytes+extra>HISTORY_BYTES)throw Error('Geheugenlimiet bewerkingsgeschiedenis bereikt; maak een bewerking ongedaan');return extra}
 #commit(m){const extra=this.#capacity();prepareMesh(m,true);const next=pack(m);this.#history.push(this.#mesh);this.#historyBytes+=extra;this.#mesh=next;return this.mesh}
 undo(){if(this.#history.length){this.#mesh=this.#history.pop();if(this.#mesh!==this.#source)this.#historyBytes-=bytes(this.#mesh); }return this.mesh}
 reset(){this.#history=[];this.#historyBytes=0;this.#mesh=this.#source;return this.mesh}
 orient(angle){if(!Number.isFinite(angle))throw Error('Ongeldige hoek');this.#capacity();const m=this.mesh,c=Math.cos(angle),s=Math.sin(angle);m.vertices=m.vertices.map(([x,y,z])=>[x,c*y-s*z,s*y+c*z]);return this.#commit(m)}
 trim(z){if(!Number.isFinite(z))throw Error('Ongeldige trimgrens');this.#capacity();const m=this.mesh,v=m.vertices,f=[],edges=new Map();// Snap only numerical near-plane points in the private working copy.
const tolerance=1e-10;for(const p of v)if(Math.abs(p[2]-z)<=tolerance)p[2]=z;const inside=i=>v[i][2]>=z;const cut=(a,b)=>{if(v[a][2]===z)return a;if(v[b][2]===z)return b;const k=[a,b].sort((a,b)=>a-b).join(',');if(edges.has(k))return edges.get(k);const t=(z-v[a][2])/(v[b][2]-v[a][2]);const i=v.length;v.push([v[a][0]+t*(v[b][0]-v[a][0]),v[a][1]+t*(v[b][1]-v[a][1]),z]);edges.set(k,i);return i};for(const tri of m.faces){const p=[];for(let j=0;j<3;j++){const a=tri[j],b=tri[(j+1)%3];if(inside(a))p.push(a);if(inside(a)!==inside(b))p.push(cut(a,b))}const q=[...new Set(p)];for(let j=1;j+1<q.length;j++)f.push([q[0],q[j],q[j+1]])}if(!f.length)throw Error('Trim verwijdert het volledige oppervlak');const map=new Int32Array(v.length);map.fill(-1);const vertices=[];for(const t of f){for(let j=0;j<3;j++){const i=t[j];if(map[i]===-1){map[i]=vertices.length;vertices.push(v[i]);}t[j]=map[i];}}return this.#commit({vertices,faces:f})}
}
export function fromScan(result){return new WorkModel(result.surface)}
