import {reconstructPair} from './pipeline.mjs';
import {growSeeds} from './growth.mjs';
import {startChain,extendChain} from './chain.mjs';
import {sharpness} from './frames.mjs';
export function reconstructSequence(frames,cal,opts={}){
 if(frames.length<2||frames.length>24)throw Error('Gebruik 2–24 beelden');
 let chain=null,last=0;const accepted=[],rejected=[];
 for(let k=1;k<frames.length;k++){
  try{
   if(sharpness(frames[last])<100||sharpness(frames[k])<100)throw Error('Onvoldoende scherpte');
   const seeds=chain?growSeeds(chain.last.observations,frames[last].width,frames[last].height,opts):undefined;
   const pair=reconstructPair(frames[last],frames[k],cal,{...opts,seeds});
   chain=chain?extendChain(chain,pair):startChain(pair);
   if(!accepted.length)accepted.push(last);accepted.push(k);last=k;
  }catch(e){rejected.push({index:k,reason:e.message});if(!chain)last=k;}
 }
 if(!chain)throw Error('Geen betrouwbaar oppervlak');
 return {surface:chain,accepted,rejected};
}
