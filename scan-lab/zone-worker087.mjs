import {autoZone} from './auto-zone086.mjs';
import {Project} from './persistence081.mjs';
export function runZone({mesh,lift}){const p=new Project(mesh);const {ids,attempts}=autoZone(p,lift);return {ids,attempts}}
if(typeof self!=='undefined')self.onmessage=e=>{try{self.postMessage({result:runZone(e.data)})}catch(err){self.postMessage({error:err.message})}};
