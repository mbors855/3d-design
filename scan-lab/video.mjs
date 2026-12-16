// Browser decoder. Each seek has a deadline; never wait for seeked at the current time.
function wait(video,event,action,ms=5000){return new Promise((resolve,reject)=>{let timer;const clean=()=>{clearTimeout(timer);video.removeEventListener(event,ok);video.removeEventListener('error',bad)};const ok=()=>{clean();resolve()};const bad=()=>{clean();reject(Error('Video: '+event+' mislukt'))};video.addEventListener(event,ok,{once:true});video.addEventListener('error',bad,{once:true});timer=setTimeout(bad,ms);try{action()}catch(e){clean();reject(e)}})}
export async function decodeFilm(blob,{count=12,maxWidth=320}={}){
 if(!Number.isInteger(count)||count<2||count>24||!Number.isInteger(maxWidth)||maxWidth<64||maxWidth>640)throw Error('Ongeldige decoderinstellingen');
 const v=document.createElement('video');v.muted=true;v.playsInline=true;v.preload='auto';const url=URL.createObjectURL(blob);
 try{await wait(v,'loadeddata',()=>{v.src=url;v.load()});if(!Number.isFinite(v.duration)||v.duration<.2||v.duration>120||!v.videoWidth)throw Error('Filmduur of formaat niet ondersteund');
 const c=document.createElement('canvas');const scale=Math.min(1,maxWidth/Math.max(v.videoWidth,v.videoHeight));c.width=Math.round(v.videoWidth*scale);c.height=Math.round(v.videoHeight*scale);const ctx=c.getContext('2d',{willReadFrequently:true});const frames=[];
 for(let i=0;i<count;i++){const t=v.duration*(i+.5)/count;if(Math.abs(v.currentTime-t)>.001)await wait(v,'seeked',()=>{v.currentTime=t});ctx.drawImage(v,0,0,c.width,c.height);const rgba=ctx.getImageData(0,0,c.width,c.height).data;const data=new Uint8Array(c.width*c.height);for(let j=0;j<data.length;j++)data[j]=Math.round(.299*rgba[j*4]+.587*rgba[j*4+1]+.114*rgba[j*4+2]);frames.push({width:c.width,height:c.height,data,time:v.currentTime});}return {frames,sourceWidth:v.videoWidth,sourceHeight:v.videoHeight};
 }finally{v.pause();v.removeAttribute('src');v.load();URL.revokeObjectURL(url)}
}
