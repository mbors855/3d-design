// Independent reference distances: fit on one pair, verify on other pairs. Diagnostic only.
export function referenceScale(mesh, references, toleranceMm){
 if(!Array.isArray(references)||references.length<2||!Number.isFinite(toleranceMm)||toleranceMm<=0) throw Error('Minimaal twee referentieafstanden en een positieve testtolerantie vereist');
 const used=new Set();const rows=references.map(({a,b,mm})=>{
 if(!Number.isInteger(a)||!Number.isInteger(b)||a===b||used.has(a)||used.has(b)||!Number.isFinite(mm)||mm<=0)throw Error('Onafhankelijke, niet gedeelde referentiepunten vereist');
 used.add(a);used.add(b);const p=mesh.vertices[a],q=mesh.vertices[b];if(!p||!q||p.length!==3||q.length!==3||![...p,...q].every(Number.isFinite))throw Error('Ongeldig referentiepunt');
 const distance=Math.hypot(...p.map((x,i)=>x-q[i]));if(!Number.isFinite(distance)||distance<=0)throw Error('Ongeldige modelafstand');return {a,b,mm,distance};});
 const factor=rows[0].mm/rows[0].distance;if(!Number.isFinite(factor)||factor<=0)throw Error('Ongeldige schaalfactor');
 const checks=rows.slice(1).map(r=>({...r,predictedMm:r.distance*factor,errorMm:r.distance*factor-r.mm}));
 return {factor,checks,toleranceMm,consistent:checks.every(r=>Math.abs(r.errorMm)<=toleranceMm),released:false,scope:'referentiecontrole, geen globale maatvalidatie'};
}
