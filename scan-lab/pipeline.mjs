import {match2D} from './matching2d.mjs';
import {pose} from './pose.mjs';
export function reconstructPair(a,b,calibration,options={}){
 const {matches,candidates,stationary}=match2D(a,b,options);
 if(matches.length<16)throw Error('Onvoldoende unieke overlappende beeldpunten');
 const result=pose(matches,calibration);
 const vertices=result.points.map(x=>x.p), ids=new Map(result.points.map((x,i)=>{const m=matches[x.index];return [`${m.row},${m.col}`,i]}));
 const faces=[]; const distance=(i,j)=>Math.hypot(...vertices[i].map((x,k)=>x-vertices[j][k]));
 for(const [key,i] of ids){const [r,c]=key.split(',').map(Number);const j=ids.get(`${r},${c+1}`),k=ids.get(`${r+1},${c}`),l=ids.get(`${r+1},${c+1}`);for(const face of [[i,j,k],[j,l,k]]){if(face.some(x=>x===undefined))continue;const [x,y,z]=face;if(Math.max(distance(x,y),distance(y,z),distance(z,x))<=.15*Math.min(...face.map(n=>vertices[n][2])))faces.push(face);}}
 if(faces.length<8)throw Error('Onvoldoende betrouwbaar oppervlak');
 return {vertices,faces,observations:result.points.map(x=>matches[x.index]),metric:false,diagnostics:{matches:matches.length,candidates,stationary,inliers:result.inliers},R:result.R,t:result.t};
}
