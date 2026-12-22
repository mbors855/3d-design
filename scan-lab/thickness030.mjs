// Local normal separation for the paired, vertically translated base surfaces.
// Not a global minimum wall thickness or a clinical measurement.
export function normalSeparation(source, base){
 const n=source.vertices.length, d=base.verticalThickness;
 if(!Number.isFinite(d)||d<=0||base.mesh.vertices.length!==2*n||!source.faces.length)throw Error('Ongeldige basis');
 for(let i=0;i<n;i++){const p=source.vertices[i],a=base.mesh.vertices[i],b=base.mesh.vertices[i+n];if(!p.every((x,j)=>x===a[j]&&Math.abs(b[j]-x-(j===2?d:0))<=1e-10*Math.max(1,Math.abs(x),d)))throw Error('Geen gepaarde verticale basis');}
 const values=source.faces.map(t=>{const [a,b,c]=t.map(i=>source.vertices[i]);const u=b.map((x,i)=>x-a[i]),v=c.map((x,i)=>x-a[i]);const cross=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];const l=Math.hypot(...cross);if(!(l>0&&cross[2]>0))throw Error('Ongeldig pasvlak');return d*cross[2]/l;});
 return {min:values.reduce((a,b)=>Math.min(a,b),Infinity),max:values.reduce((a,b)=>Math.max(a,b),0),values,units:'modeleenheden',globalWallThickness:'niet gemeten',released:false};
}
