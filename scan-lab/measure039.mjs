import {pickVertex} from './pick038.mjs';
export function canvasPoint(rect,w,h,x,y){if(!(rect.width>0&&rect.height>0))throw Error('Geen zichtbaar canvas');return [(x-rect.left)*w/rect.width,(y-rect.top)*h/rect.height]}
export function selectPair(pair,projected,x,y,radius){const i=pickVertex(projected,x,y,radius);if(i===null)return pair;if(pair.length===2)return [i];if(pair.includes(i))return pair;return [...pair,i]}
export function referenceLine(pair,mm){if(pair.length!==2||pair[0]===pair[1]||!Number.isFinite(mm)||mm<=0)throw Error('Kies twee verschillende punten en een positieve referentieafstand');return `${pair[0]},${pair[1]},${mm}`}
