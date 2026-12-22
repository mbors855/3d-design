// Extend a tracked lattice at its boundary; new seeds still require reciprocal matching and triangulation.
export function growSeeds(observations,width,height,{step=8,radius=3,maxNew=128}={}){
 const seeds=observations.map(o=>({x:o.u2,y:o.v2,row:o.row,col:o.col}));
 const cells=new Set(seeds.map(p=>`${p.row},${p.col}`));
 const out=[...seeds]; let added=0;
 for(const p of seeds){for(const [dr,dc] of [[0,-1],[0,1],[-1,0],[1,0]]){
  if(added>=maxNew||out.length>=4096) return out;
  const row=p.row+dr,col=p.col+dc,k=`${row},${col}`;
  if(cells.has(k))continue;
  const x=p.x+dc*step,y=p.y+dr*step;
  if(x<radius||y<radius||x>=width-radius||y>=height-radius)continue;
  if(out.some(q=>Math.hypot(q.x-x,q.y-y)<step*.6))continue;
  cells.add(k);out.push({x,y,row,col});added++;
 }}return out;
}
