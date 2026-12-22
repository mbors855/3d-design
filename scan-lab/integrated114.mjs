import {roleZoneGuard} from './role-zone114.mjs';
import {patchArea} from './patch-area101.mjs';
import {zonePayload} from './zone-payload101.mjs';
import {zoneJob} from './zone-job092.mjs';
const zone=zoneJob(()=>new Worker(new URL('./zone-worker111.mjs',import.meta.url),{type:'module'}));
import {selectedBaseFromInput} from './base-input097.mjs';
import {createPicker} from './pick062.mjs';
const picker=createPicker();
import {heatJob} from './heat-job054.mjs';
const jobs=heatJob(()=>new Worker(new URL('./heat-worker055.mjs',import.meta.url),{type:'module'}));

import {readLab} from './import065.mjs';
import {scaleReport} from './report040.mjs';
import {inspectContacts} from "./intersection034.mjs";
import {sampleClearance} from "./clearance063.mjs";
import {normalSeparation} from "./thickness030.mjs";
import {buildBase} from './base028.mjs';
let base=null;
import {ScanCase} from './case114.mjs';
import {Project} from './persistence023.mjs';
import {production} from './production024.mjs';
import {mountView} from './mesh_view060.mjs';
import {thicknessColors} from './thickness043.mjs';
import {referenceLine} from './measure039.mjs';
let pair=[],view=null,activePreview=null,heat=null;
function clearDeviation(){picker.clear();jobs.cancel();activePreview=null;heat=null;$('deviationMode').checked=false;$('deviationMode').disabled=true;$('deviationStatus').textContent='';}


function onPair(p,angles){pair=p;const status=$('pairStatus');if(activePreview&&p.length){try{const candidates=p.map(i=>picker.pick(work.mesh,activePreview,i,angles.yaw,angles.pitch));status.textContent='Indicatieve zichtbare bronindices: '+candidates.map(r=>`${r.index} (verschuiving ${r.distance.toPrecision(4)} modeleeneenheden; ${r.count} kandidaten)`).join(' – ')+'. Controleer zelfstandig; geen automatische referentie.';}catch(e){status.textContent=e.message;}return;}status.textContent=p.length?'Punten: '+p.join(' – '):'Geen punten gekozen';}

import {Capture} from './capture.mjs';import {decodeFilm} from './video.mjs';import {reconstructSequence} from './sequence019.mjs';
const $=id=>document.getElementById(id), c=new Capture(navigator.mediaDevices,globalThis.MediaRecorder);let dossier=new ScanCase();let work=null;let film=null,busy=false,timer;
$('deviationMode').onchange=()=>{const status=$('deviationStatus');const show=()=>{status.textContent=`Blauw: nul; rood: grootste gemeten afwijking ${heat.max.toPrecision(4)} modeleeneenheden. Alleen previewhoekpunten → origineel; geen productiecontrole.`;view?.redraw()};const fail=message=>{$('deviationMode').checked=false;status.textContent=message;view?.redraw()};try{if(!$('deviationMode').checked){jobs.cancel();status.textContent='';view?.redraw();return}if(!activePreview||base||busy)throw Error('Geen actieve vereenvoudigde preview');if(heat){show();return}status.textContent='Afwijkingen berekenen…';const faces=activePreview.mesh.faces;const indices=new Map(faces.map((f,i)=>[f.join(','),i]));jobs.start({source:work.mesh,preview:activePreview.mesh},r=>{heat={...r,colorFor:f=>r.colors[indices.get(f.join(','))]};show()},fail,p=>{status.textContent=`Afwijkingen berekenen… ${p}% (indicatief)`})}catch(e){fail(e.message)}};
$('addRef').onclick=()=>{try{if(!work||base||busy||work.faceCount>12000)throw Error('Selecteer het werkmodel');const line=referenceLine(pair,Number($('refMm').value));$('refs').value=[$('refs').value.trim(),line].filter(Boolean).join('\n');view.clearPair();view?.setDiagnosis(null);$('scaleStatus').textContent='';}catch(e){$('pairStatus').textContent=e.message}};
function sync(){$('saveProject').disabled=busy||c.state==='recording';$('restoreProject').disabled=busy||c.state==='recording';$('role').disabled=busy||c.state==='recording';$('clearRole').disabled=busy||c.state==='recording';$('meshfile').disabled=busy||c.state==='recording';const s=c.state;for(const [id,ok] of Object.entries({open:s==='idle',record:s==='preview',stop:s==='recording',close:s==='preview',file:s==='idle'||s==='preview',process:!!film&&(s==='idle'||s==='preview')}))$(id).disabled=busy||!ok;}
function action(id,fn){$(id).onclick=async()=>{busy=true;sync();try{await fn()}catch(e){$('status').textContent=e.message}finally{busy=false;sync()}};}
action('open',async()=>{$('preview').srcObject=await c.open();$('status').textContent='Camera geopend. Controleer scherpte.'});
action('record',()=>{film=null;$('model').hidden=true;c.start();$('status').textContent='Opname loopt';timer=setTimeout(()=>$('stop').click(),120000)});
action('stop',async()=>{clearTimeout(timer);film=await c.stop();$('status').textContent='Film opgenomen.'});
action('close',()=>{c.close();$('preview').srcObject=null});
$('file').onchange=()=>{film=$('file').files[0]||null;$('model').hidden=true;$('status').textContent=film?'Film gekozen.':'Geen film gekozen.';sync()};
action('process',async()=>{$('model').hidden=true;const cal=Object.fromEntries(['f','cx','cy'].map(k=>[k,$(k).value===''?NaN:Number($(k).value)]));if(!Object.values(cal).every(Number.isFinite)||cal.f<=0)throw Error('Geldige camerakalibratie vereist');$('status').textContent='Film decoderen…';const {frames}=await decodeFilm(film,{count:12,maxWidth:320});const r=reconstructSequence(frames,cal);work=dossier.load(r.surface,"film");showWork();$('status').textContent=`Experimenteel oppervlak (${r.accepted.length} beelden): ${r.surface.vertices.length} punten, ${r.surface.faces.length} driehoeken. Geen metrische schaal.`});sync();

function showWork(){zone.cancel();clearDeviation();base=null;view=null;$('baseSelection').value='';clearScale();$('baseStatus').textContent='';const p=work.preview();activePreview=p.partial?p:null;$('deviationMode').disabled=!p.partial;$('measureMode').disabled=false;$('addRef').disabled=p.partial;$('basePreview').disabled=false;updateProduction();const m=view=mountView($('mesh'),p.mesh,{measuring:()=>!busy&&!base&&$('measureMode').checked,onPair,partial:p.partial,faceColor:t=>$('deviationMode').checked?heat?.colorFor(t):undefined});$('model').hidden=false;$('quality').textContent=p.partial?`Vereenvoudigde weergave: ${p.shown} van ${p.total} driehoeken; geometrische details kunnen afwijken. Previewselectie geeft uitsluitend indicatieve bronindices.`:`Open randen: ${m.boundary}. Export geblokkeerd.`;$('designStatus').textContent=`Werkmodel: ${p.total} driehoeken (volledige geometrie behouden)`;}
$('meshfile').onchange=async()=>{if(busy)return;busy=true;sync();try{work=dossier.load(await readLab($('meshfile').files[0]),'labmesh');showWork();$('status').textContent=work.faceCount>12000?'Grote mesh geladen; steekproefweergave, eenheden onbekend, productie geblokkeerd.':'Privé testmesh geladen; eenheden onbekend.'}catch(e){work=dossier.current;if(work)showWork();else $('model').hidden=true;$('status').textContent=e.message}finally{busy=false;sync()}};
for(const [id,fn] of Object.entries({orient:()=>work.orient(Math.PI/2),trim:()=>work.trim($('trimZ').value===''?NaN:Number($('trimZ').value)),undo:()=>work.undo(),reset:()=>work.reset()}))$(id).onclick=()=>{try{fn();showWork()}catch(e){$('designStatus').textContent=e.message}};

function updateProduction(){if(!work)return;if(work.faceCount>12000){$("production").textContent=JSON.stringify({profile:$("profile").value,released:false,reason:"Volledige grote mesh nog niet gecontroleerd"});return;}const r=production(base?.mesh??work.mesh,$("profile").value);$("production").textContent=JSON.stringify({...r,inspectContacts:inspectContacts(base?.mesh??work.mesh)},null,2)}
$("profile").onchange=updateProduction;

function switchRole(){zone.cancel();clearDeviation();clearScale();work=dossier.select($('role').value);film=null;$('file').value='';$('meshfile').value='';$('model').hidden=!work;if(work)showWork();$('status').textContent='Scanrol: '+dossier.active+(work&&work.faceCount>12000?' — grote mesh; steekproefweergave.':'');sync()}
$('role').onchange=switchRole; $('clearRole').onclick=()=>{if(!busy&&confirm('Actieve scan en bewerkingen wissen?')){dossier.clear();switchRole()}};
// Local project archive, not a production mesh export.
$('saveProject').onclick=()=>{const url=URL.createObjectURL(new Blob([dossier.serialize()],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='scan-design-project.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
$('restoreProject').onchange=async()=>{if(busy||c.state==='recording')return;busy=true;sync();try{const file=$('restoreProject').files[0];if(!file)return;const next=ScanCase.restore(await file.text());if(!confirm('Huidig project vervangen door opgeslagen project?'))return;dossier=next;$('role').value=dossier.active;switchRole();$('status').textContent='Project hersteld; productie geblokkeerd.'}catch(e){$('status').textContent='Herstel geweigerd: '+e.message}finally{$('restoreProject').value='';busy=false;sync()}};

$('autoZone').onclick=()=>{try{if(busy||!work||base)return;const current=work,valid=roleZoneGuard(dossier,work,()=>dossier,()=>work),lift=Number($('baseThickness').value);const request=zonePayload(work,$('baseSelection').value,lift);$('baseStatus').textContent='Proefzone zoeken…';zone.start(request.payload,r=>{if(!valid()||work!==current||base||busy||Number($('baseThickness').value)!==lift)return;try{$('baseSelection').value=request.mapIds(r.ids).join(',');$('basePreview').click();if(r.searchComplete===false)$('baseStatus').textContent+=' Zoekopdracht onvolledig ('+r.stopReason+'); probeer opnieuw of kies handmatig.'}catch(e){$('baseStatus').textContent=e.message}},e=>{if(valid())$('baseStatus').textContent=e});}catch(e){$('baseStatus').textContent=e.message}};
$('baseThickness').addEventListener('input',()=>{zone.cancel();$('baseStatus').textContent='Afstand gewijzigd; zoek opnieuw.'});
$('basePreview').onclick=()=>{zone.cancel();clearDeviation();clearScale();try{if(busy||!work)return;const nextSelected=selectedBaseFromInput(work,$('baseSelection').value,Number($('baseThickness').value));if(nextSelected){const next=nextSelected;mountView($('mesh'),next.mesh);base=next;$('baseStatus').textContent='Afgeleide proefbasis: '+next.mesh.faces.length+' driehoeken; pasvlakoppervlak '+patchArea(next).toPrecision(5)+' modeleenheden²; maximale helling '+(Math.atan(next.maxProjectedSlope)*180/Math.PI).toFixed(1)+'°; eenheden onbevestigd; geen export.';updateProduction();return;}const next=buildBase(work.mesh,Number($('baseThickness').value));const separation=normalSeparation(work.mesh,next);const sampled=sampleClearance(work.mesh,next);const heat=thicknessColors(next,separation);mountView($('mesh'),next.mesh,{faceColor:heat.colorFor});base=next;$('baseStatus').textContent='Experimentele basis: '+next.mesh.faces.length+' driehoeken; lokale normale afstand '+separation.min.toFixed(3)+'–'+separation.max.toFixed(3)+' modeleeneenheden; kortste afstand op '+sampled.samples+' meetpunten: '+sampled.min.toFixed(3)+'–'+sampled.max.toFixed(3)+'; conservatieve ondergrens pasvlak–buitenvlak '+sampled.lowerBound.toFixed(3)+' (modeleenheden, zonder zijwanden); geen globale wanddikte of schaal. '+heat.legend;updateProduction()}catch(e){if(work)showWork();$('baseStatus').textContent='Basis afgewezen: '+e.message}};
$('baseBack').onclick=()=>{if(work)showWork()};

function clearScale(){view?.setDiagnosis(null);onPair([]);$('measureMode').checked=false;$('refMm').value=''; $('scaleStatus').textContent=''; $('refs').value=''; $('tol').value=''; }
$('scaleCheck').onclick=()=>{try{if(busy||!work||base)throw Error('Selecteer eerst het werkmodel');const refs=$('refs').value.trim().split(/\n/).map(line=>{const p=line.split(',');if(p.length!==3||p.some(x=>!x.trim()))throw Error('Gebruik A,B,mm per regel');const [a,b,mm]=p.map(Number);return {a,b,mm}});const r=work.scale(refs,Number($('tol').value));$('scaleStatus').textContent=scaleReport(r);if(!activePreview)view?.setDiagnosis(r)}catch(e){view?.setDiagnosis(null);$('scaleStatus').textContent=e.message}};

for(const id of ['refs','tol']) $(id).addEventListener('input',()=>{view?.setDiagnosis(null);$('scaleStatus').textContent='Referenties gewijzigd; controle opnieuw uitvoeren.'});

$('baseSelection').addEventListener('input',()=>{zone.cancel();$('baseStatus').textContent='Selectie gewijzigd; zoek opnieuw.'});
