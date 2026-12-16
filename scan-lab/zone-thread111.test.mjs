import test from 'node:test';
import assert from 'node:assert/strict';
import {Worker} from 'node:worker_threads';
import {Project} from './persistence081.mjs';
import {zoneJob} from './zone-job092.mjs';
import {selectedBaseFromInput} from './base-input085.mjs';
const vertices=[[0,0,0]],faces=[];for(let i=0;i<12;i++)vertices.push([Math.cos(i*Math.PI/6),Math.sin(i*Math.PI/6),0]);for(let i=0;i<12;i++)faces.push([0,i+1,(i+1)%12+1]);
function factory(){const thread=new Worker(new URL('./zone-thread-fixture111.mjs',import.meta.url));const w={postMessage:x=>thread.postMessage(x),terminate:()=>thread.terminate()};thread.on('message',data=>w.onmessage({data}));thread.on('error',e=>w.onerror(e));return w;}
test('actual isolated Node thread roundtrip and main revalidation',{timeout:10000},async()=>{const p=new Project({vertices,faces}),before=p.serialize();const job=zoneJob(factory);let ticks=0;const timer=setInterval(()=>ticks++,1);const t=performance.now();try{const r=await new Promise((resolve,reject)=>job.start({mesh:p.mesh,lift:.1,distributed:true},resolve,reject));assert.equal(r.ids.length,12);assert.equal(selectedBaseFromInput(p,r.ids.join(','),.1).report.openEdges,0);assert.equal(p.serialize(),before);assert.equal(p.canExport,false);assert.ok(ticks>0);console.log(JSON.stringify({roundtripMs:performance.now()-t,mainThreadTicks:ticks}));}finally{clearInterval(timer);job.cancel()}});
test('actual thread reports invalid lift',{timeout:10000},async()=>{const job=zoneJob(factory);try{await assert.rejects(new Promise((resolve,reject)=>job.start({mesh:{vertices,faces},lift:0},resolve,e=>reject(new Error(e)))));}finally{job.cancel()}});
test('current distributed worker cancellation suppresses result and preserves project',{timeout:10000},async()=>{const p=new Project({vertices,faces}),before=p.serialize();const job=zoneJob(factory);let callbacks=0;job.start({mesh:p.mesh,lift:.1,distributed:true},()=>callbacks++,()=>callbacks++);job.cancel();await new Promise(r=>setTimeout(r,100));assert.equal(callbacks,0);assert.equal(p.serialize(),before);assert.equal(p.canExport,false)});
