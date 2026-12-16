import {WorkModel} from './workmodel081.mjs';
// Store original plus replayable operations, never replace original with trimmed geometry.
export const MAX_OPERATIONS=256;
export class Project {
 #work; #ops=[]; #revision=0;
 get revision(){return this.#revision}
 constructor(mesh){this.#work=new WorkModel(mesh)}
 selectedMesh(indices){return this.#work.selectedMesh(indices)}
 scale(refs,tolerance){return this.#work.scale(refs,tolerance)}
 preview(limit){return this.#work.preview(limit)}
 get faceCount(){return this.#work.faceCount} get mesh(){return this.#work.mesh} get original(){return this.#work.original} get canExport(){return false}
 trim(z){this.#checkCapacity();const m=this.#work.trim(z);this.#revision++;this.#ops.push(['trim',z]);return m}
 orient(a){this.#checkCapacity();const m=this.#work.orient(a);this.#revision++;this.#ops.push(['orient',a]);return m}
 #checkCapacity(){if(this.#ops.length>=MAX_OPERATIONS)throw Error('Bewerkingslimiet bereikt; maak een bewerking ongedaan of herstel het origineel')}
 undo(){this.#revision++;this.#ops.pop();return this.#work.undo()}
 reset(){this.#revision++;this.#ops=[];return this.#work.reset()}
 serialize(){return JSON.stringify({version:1,original:this.original,operations:this.#ops})}
 static restore(raw){const d=JSON.parse(raw);if(d.version!==1||!Array.isArray(d.operations)||d.operations.length>MAX_OPERATIONS)throw Error('Ongeldig project');const p=new Project(d.original);for(const op of d.operations){if(!Array.isArray(op)||op.length!==2||!['trim','orient'].includes(op[0])||!Number.isFinite(op[1]))throw Error('Ongeldige bewerking');p[op[0]](op[1])}return p}
}
