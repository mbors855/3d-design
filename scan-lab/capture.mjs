// Independent capture controller; injected platform APIs allow deterministic tests.
export class Capture {
 constructor(media,Recorder){this.media=media;this.Recorder=Recorder;this.state='idle';this.stream=null;this.rec=null;}
 async open(){if(this.state!=='idle')throw Error('Camera is al actief');this.state='opening';try{this.stream=await this.media.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:3840},height:{ideal:2160}}});this.state='preview';return this.stream;}catch(e){this.state='idle';throw e;}}
 start(){if(this.state!=='preview')throw Error('Open eerst de camera');const r=new this.Recorder(this.stream);const chunks=[];this.rec=r;this.result=new Promise((resolve,reject)=>{r.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};r.onstop=()=>{this.state='preview';const b=new Blob(chunks,{type:r.mimeType});b.size?resolve(b):reject(Error('Lege opname'));};r.onerror=()=>{this.state='preview';reject(Error('Opname mislukt'));};});this.result.catch(()=>{});r.start();this.state='recording';}
 async stop(){if(this.state!=='recording')throw Error('Geen actieve opname');this.state='stopping';this.rec.stop();return this.result;}
 close(){if(this.state!=='preview')throw Error('Stop eerst de opname');this.stream.getTracks().forEach(t=>t.stop());this.stream=null;this.state='idle';}
}
