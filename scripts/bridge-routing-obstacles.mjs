/** Crossings remain explicit: only isolated windows in a straight segment are passable.
 * Endpoints/bends and all labels stay protected; final strict bridge audits decide acceptance.
 */
export function bridgeRoutingObstacles(edges,{window=20,spacing=32,padding=3,vertexMargin=12}={}){
 const boxes=[];
 for(const edge of edges){
  for(let i=1;i<edge.points.length;i++){
   const a=edge.points[i-1],b=edge.points[i],horizontal=a.y===b.y;
   if(!horizontal&&a.x!==b.x)continue;
   const low=Math.min(horizontal?a.x:a.y,horizontal?b.x:b.y),high=Math.max(horizontal?a.x:a.y,horizontal?b.x:b.y),fixed=horizontal?a.y:a.x;
   const add=(from,to)=>{if(to<=from)return;boxes.push(horizontal?{x:from,y:fixed-padding,width:to-from,height:padding*2}:{x:fixed-padding,y:from,width:padding*2,height:to-from});};
   let cursor=low;
   for(let centre=Math.ceil((low+vertexMargin+window/2)/spacing)*spacing;centre+window/2+vertexMargin<high;centre+=spacing){add(cursor,centre-window/2);cursor=centre+window/2;}
   add(cursor,high);
  }
 }
 return boxes;
}
