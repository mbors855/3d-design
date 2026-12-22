import {WorkModel} from './workmodel022.mjs';
// Store original plus replayable operations, never replace original with trimmed geometry.
export class Project {
 #work; #ops=[];
 constructor(mesh){this.#work=new WorkModel(mesh)}
 get mesh(){return this.#work.mesh} get original(){return this.#work.original} get canExport(){return false}
 trim(z){const m=this.#work.trim(z);this.#ops.push(['trim',z]);return m}
 orient(a){const m=this.#work.orient(a);this.#ops.push(['orient',a]);return m}
 undo(){this.#ops.pop();return this.#work.undo()}
 reset(){this.#ops=[];return this.#work.reset()}
 serialize(){return JSON.stringify({version:1,original:this.original,operations:this.#ops})}
 static restore(raw){const d=JSON.parse(raw);if(d.version!==1||!Array.isArray(d.operations)||d.operations.length>256)throw Error('Ongeldig project');const p=new Project(d.original);for(const op of d.operations){if(!Array.isArray(op)||op.length!==2||!['trim','orient'].includes(op[0])||!Number.isFinite(op[1]))throw Error('Ongeldige bewerking');p[op[0]](op[1])}return p}
}
