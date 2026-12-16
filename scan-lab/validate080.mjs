// Display only measured/reconstructed faces, never fill holes.
export function prepareMesh(mesh,validateOnly=false){
 const {vertices:v,faces:f}=mesh;if(!Array.isArray(v)||!Array.isArray(f)||!f.length)throw Error('Geen oppervlak beschikbaar');
 if(v.some(p=>!Array.isArray(p)||p.length!==3||!p.every(Number.isFinite)))throw Error('Ongeldige 3D-punten');
 const edges=new Float64Array(f.length*3),seen=new Set(),used=new Uint8Array(v.length),usedOrder=[];
 const compact=v.length<=2097151;
 const keys=compact?new BigUint64Array(f.length):null;let keyIndex=0;
 const numericEdges=v.length<=Math.floor(Math.sqrt(Number.MAX_SAFE_INTEGER));
 const fallback=numericEdges?null:new Map();let edgeIndex=0;
 const edgeKey=(a,b)=>{if(a>b){const tmp=a;a=b;b=tmp;}return numericEdges?a*v.length+b:`${a},${b}`};
 for(const t of f){if(!Array.isArray(t)||t.length!==3||(t[0]===t[1]||t[1]===t[2]||t[0]===t[2])||t.some(i=>!Number.isInteger(i)||i<0||i>=v.length))throw Error('Ongeldige driehoek');let [i,j,k]=t;if(i>j)[i,j]=[j,i];if(j>k)[j,k]=[k,j];if(i>j)[i,j]=[j,i];const key=(BigInt(i)*BigInt(v.length)+BigInt(j))*BigInt(v.length)+BigInt(k);if(keys){keys[keyIndex++]=key;}else{if(seen.has(key))throw Error('Dubbele driehoek');seen.add(key);}const [a,b,c]=t.map(i=>v[i]);const u=b.map((x,i)=>x-a[i]),w=c.map((x,i)=>x-a[i]);if(!(Math.hypot(u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0])>1e-12))throw Error('Gedegenereerde driehoek');for(let j=0;j<3;j++){if(!used[t[j]]){used[t[j]]=1;usedOrder.push(t[j]);}const k=edgeKey(t[j],t[(j+1)%3]);if(fallback)fallback.set(k,(fallback.get(k)||0)+1);else edges[edgeIndex++]=k}}
 if(keys){keys.sort();for(let i=1;i<keys.length;i++)if(keys[i]===keys[i-1])throw Error('Dubbele driehoek');}
 let boundary=0,nonManifold=0;if(fallback){for(const n of fallback.values()){if(n===1)boundary++;else if(n>2)nonManifold++;}}else{edges.sort();for(let i=0;i<edges.length;){let j=i+1;while(j<edges.length&&edges[j]===edges[i])j++;if(j-i===1)boundary++;else if(j-i>2)nonManifold++;i=j;}}if(nonManifold)throw Error('Niet-manifold randen');
 const center=[0,0,0];for(const i of usedOrder){const p=v[i];for(let k=0;k<3;k++)center[k]+=p[k]}for(let k=0;k<3;k++)center[k]/=usedOrder.length;let radius=0;for(const i of usedOrder){const p=v[i];radius=Math.max(radius,Math.hypot(p[0]-center[0],p[1]-center[1],p[2]-center[2]))}if(!Number.isFinite(radius)||radius<=0)throw Error('Ongeldige modelomvang');
 if(validateOnly)return {boundary,nonManifold,metric:false};
 return {vertices:v.map(p=>p.map((x,k)=>(x-center[k])/radius)),faces:f.map(t=>[...t]),boundary,nonManifold,metric:false};
}
export function project(mesh,yaw,pitch,width,height){const s=Math.min(width,height)*.43,cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);const p=mesh.vertices.map(([x,y,z])=>{const a=cy*x+sy*z,b=-sy*x+cy*z;return [width/2+s*a,height/2+s*(cp*y-sp*b),sp*y+cp*b]});return mesh.faces.map(t=>({points:t.map(i=>p[i]),depth:t.reduce((a,i)=>a+p[i][2],0)/3})).sort((a,b)=>b.depth-a.depth)}
export function mountView(canvas,mesh){const m=prepareMesh(mesh),ctx=canvas.getContext('2d');let yaw=0,pitch=0,last=null;function draw(){const w=canvas.width,h=canvas.height;ctx.clearRect(0,0,w,h);for(const {points:p} of project(m,yaw,pitch,w,h)){ctx.beginPath();ctx.moveTo(...p[0].slice(0,2));for(const q of p.slice(1))ctx.lineTo(...q.slice(0,2));ctx.closePath();ctx.fillStyle='#b8e4d1';ctx.fill();ctx.strokeStyle='#39765f';ctx.stroke()}}canvas.onpointerdown=e=>{last=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId)};canvas.onpointermove=e=>{if(!last)return;yaw+=(e.clientX-last[0])*.012;pitch+=(e.clientY-last[1])*.012;last=[e.clientX,e.clientY];draw()};canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=()=>{last=null};draw();return m;}
