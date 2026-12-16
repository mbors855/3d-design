// Bound worker lifetime; ignore replies after cancellation, timeout or replacement.
export function zoneJob(factory, timeoutMs=15000){
 if(!Number.isFinite(timeoutMs)||timeoutMs<=0)throw Error('Ongeldige zoektijd');
 let active=null;
 return {cancel(){if(active){const a=active;active=null;clearTimeout(a.timer);a.w.terminate()}},start(payload,done,fail){this.cancel();const w=factory(),a={w,timer:null};active=a;
 const finish=(fn,v)=>{if(active!==a)return;this.cancel();fn(v)};
 a.timer=setTimeout(()=>finish(fail,'Zoektijd verstreken; kies een kleinere zone.'),timeoutMs);
 w.onmessage=e=>{const d=e.data;if(!d||typeof d!=='object'||(!d.error&&!d.result))return finish(fail,'Ongeldig workerbericht');d.error?finish(fail,d.error):finish(done,d.result)};
 w.onerror=e=>finish(fail,e.message||'Zoekworker mislukt');try{w.postMessage(payload)}catch(e){finish(fail,e.message)}
 }};
}
