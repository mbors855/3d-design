// Explicit source-face candidate region; never use simplified preview indices.
export function zonePayload(work,input,lift){
 if(!Number.isFinite(lift)||lift<=0)throw Error('Ongeldige afstand');
 const raw=input.trim();
 if(!raw){if(work.faceCount>12000)throw Error('Geef eerst een lokale zone met werkmodelindices op');return {payload:{mesh:work.mesh,lift},mapIds:ids=>ids};}
 if(raw.length>100000||!/^\d+(?:\s*,\s*\d+)*$/.test(raw))throw Error('Ongeldige werkmodelindices');
 const ids=raw.split(',').map(Number);
 if(ids.length<12||ids.length>12000||new Set(ids).size!==ids.length||ids.some(i=>!Number.isSafeInteger(i)||i<0||i>=work.faceCount))throw Error('Lokale zoekzone vereist 12–12000 unieke werkmodelindices');
 return {payload:{mesh:work.selectedMesh(ids),lift},mapIds:local=>{if(!Array.isArray(local)||local.length!==12||new Set(local).size!==12||local.some(i=>!Number.isInteger(i)||i<0||i>=ids.length))throw Error('Ongeldig workerresultaat');return local.map(i=>ids[i]);}};
}
