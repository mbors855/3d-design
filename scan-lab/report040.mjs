// Diagnostic presentation only; never authorizes production.
export function scaleReport(result){
 const {factor,checks,toleranceMm,consistent}=result;
 if(!Number.isFinite(factor)||factor<=0||!Number.isFinite(toleranceMm)||toleranceMm<=0||!checks.length||checks.some(r=>![r.mm,r.predictedMm,r.errorMm].every(Number.isFinite)))throw Error('Ongeldige schaaldiagnose');
 const fmt=n=>n.toFixed(3).replace('.',',');
 return [consistent?'Referenties consistent binnen testtolerantie':'WAARSCHUWING: referenties wijken af',`Schaalfactor: ${fmt(factor)} mm/modeleenheid`,...checks.map(r=>`Punten ${r.a}–${r.b}: ${fmt(r.predictedMm)} mm berekend / ${fmt(r.mm)} mm gemeten; afwijking ${r.errorMm>0?'+':''}${fmt(r.errorMm)} mm (${Math.abs(r.errorMm)<=toleranceMm?'binnen':'buiten'} tolerantie)`),`Testtolerantie: ${fmt(toleranceMm)} mm`,'Geen globale maatvalidatie. Productie geblokkeerd.'].join('\n');
}
