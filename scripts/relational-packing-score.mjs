/** Cheap presentation score only; the complete strict router/auditors decide acceptance. */
export function relationalPackingScore(model,geometry){
 const nodes=new Map(geometry.nodes.map(n=>[n.id,n])),center=n=>({x:n.x+n.width/2,y:n.y+n.height/2}),edges=model.edges.map(e=>({...e,a:center(nodes.get(e.from)),b:center(nodes.get(e.to))})),side=(p,q,r)=>(q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x);
 const hit=(a,b,r)=>a.x===b.x?a.x>r.x-4&&a.x<r.x+r.width+4&&Math.max(a.y,b.y)>r.y-4&&Math.min(a.y,b.y)<r.y+r.height+4:a.y>r.y-4&&a.y<r.y+r.height+4&&Math.max(a.x,b.x)>r.x-4&&Math.min(a.x,b.x)<r.x+r.width+4;let blocked=0;for(const e of edges){const others=geometry.nodes.filter(n=>n.id!==e.from&&n.id!==e.to);blocked+=Math.min(...[{x:e.a.x,y:e.b.y},{x:e.b.x,y:e.a.y}].map(turn=>others.filter(n=>hit(e.a,turn,n)||hit(turn,e.b,n)).length));}
 let distance=0,crossings=0;for(let i=0;i<edges.length;i++){const a=edges[i];distance+=Math.abs(a.a.x-a.b.x)+Math.abs(a.a.y-a.b.y);for(let j=i+1;j<edges.length;j++){const b=edges[j];if([a.from,a.to].some(id=>id===b.from||id===b.to))continue;if(side(a.a,a.b,b.a)*side(a.a,a.b,b.b)<0&&side(b.a,b.b,a.a)*side(b.a,b.b,a.b)<0)crossings++;}}
 const labelLanePenalty=Math.max(0,40-geometry.presentation.rowGap)*15;
 return{score:labelLanePenalty+distance/Math.max(1,edges.length)+crossings*20-(geometry.presentation.gap+geometry.presentation.rowGap)*4,distance,crossings,blocked,labelLanePenalty};
}
