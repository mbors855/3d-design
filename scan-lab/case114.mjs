import {Project} from './persistence113.mjs';
const roles=['free','upper','lower','bite'];
export class ScanCase {
 #slots=new Map(); #active='free'; #epoch=0;
 select(role){if(!roles.includes(role))throw Error('Onbekende scanrol');if(this.#active!==role)this.#epoch++;this.#active=role;return this.current}
 get current(){return this.#slots.get(this.#active)?.project??null}
 get epoch(){return this.#epoch}
 get active(){return this.#active}
 load(mesh,source){if(!['film','labmesh'].includes(source))throw Error('Onbekende bron');if(this.current)throw Error('Scanrol bezet; wis deze eerst expliciet');const project=new Project(mesh);this.#slots.set(this.#active,{project,source});return project}
 clear(){this.#slots.delete(this.#active)}
 summary(){return roles.map(role=>({role,source:this.#slots.get(role)?.source??null,faces:this.#slots.get(role)?.project.faceCount??0,registration:'niet gevalideerd'}))}
 serialize(){return JSON.stringify({version:1,active:this.#active,slots:[...this.#slots].map(([role,s])=>({role,source:s.source,project:s.project.serialize()}))})}
 static restore(raw){const d=JSON.parse(raw),c=new ScanCase();if(d.version!==1||!Array.isArray(d.slots)||d.slots.length>4)throw Error('Ongeldig dossier');for(const s of d.slots){c.select(s.role);if(c.current||!['film','labmesh'].includes(s.source))throw Error('Ongeldige scanrol');c.#slots.set(s.role,{source:s.source,project:Project.restore(s.project)})}c.select(d.active);return c}
}
