import {importSTL,MAX_TRIANGLES} from './parser065.mjs';
export {MAX_TRIANGLES};
export async function readLab(file){
 if(!file)throw Error('Geen bestand gekozen');
 if(file.size>40*1024*1024)throw Error('Bestand te groot (maximaal 40 MiB)');
 if(!/\.stl$/i.test(file.name))return JSON.parse(await file.text());
 if(file.size<84)throw Error('STL-header ontbreekt');
 const header=await file.slice(0,84).arrayBuffer();
 if(header.byteLength!==84)throw Error('STL-header ontbreekt');
 const n=new DataView(header).getUint32(80,true);
 if(!n||84+50*n!==file.size)throw Error('Ongeldige binaire STL-lengte');
 if(n>MAX_TRIANGLES)throw Error(`STL bevat ${n} driehoeken; huidige veilige importlimiet is ${MAX_TRIANGLES}. Origineel blijft ongewijzigd.`);
 return importSTL(await file.arrayBuffer());
}
