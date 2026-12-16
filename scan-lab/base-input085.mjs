import {selectedBase} from './base-adapter082.mjs';
export function selectedBaseFromInput(work,input,lift){
 if(!work)throw Error('Geen werkmodel');
 const raw=input.trim();
 if(!raw){if(work.faceCount>12000)throw Error('Geef expliciete werkmodelindices op voor grote mesh');return null;}
 if(raw.length>600000||!/^\d+(?:\s*,\s*\d+)*$/.test(raw))throw Error('Gebruik komma-gescheiden werkmodelindices');
 return selectedBase(work,raw.split(',').map(Number),lift);
}
