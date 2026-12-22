import {makeMeshBasePreview} from './mesh-base-preview082.mjs';
export function selectedBase(project, indices, lift){
 if(!project || !Array.isArray(indices)||!indices.length||indices.length>60000||new Set(indices).size!==indices.length||indices.some(i=>!Number.isInteger(i)||i<0||i>=project.faceCount))throw Error('Ongeldige driehoekselectie');
 return makeMeshBasePreview(project.selectedMesh(indices),lift);
}
