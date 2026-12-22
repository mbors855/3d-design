// The preview stores the source and translated faces interleaved, followed by walls.
export function patchArea(base){
 const {vertices,faces}=base.mesh, n=vertices.length/2;let sum=0;
 for(const f of faces){if(!f.every(i=>i<n))continue;const [a,b,c]=f.map(i=>vertices[i]);const [x,y,z]=b.map((v,i)=>v-a[i]),[u,v,w]=c.map((v,i)=>v-a[i]);sum+=Math.hypot(y*w-z*v,z*u-x*w,x*v-y*u)/2;}
 if(!Number.isFinite(sum)||sum<=0)throw Error('Ongeldig pasvlakoppervlak');return sum;
}
