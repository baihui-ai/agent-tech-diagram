// A visual OR junction preserves every original edge; it is never a business node.
const close=(a,b)=>Math.abs(a-b)<.001, same=(a,b)=>a&&b&&close(a.x,b.x)&&close(a.y,b.y);
const on=(p,a,b)=>close(a.x,b.x)?close(p.x,a.x)&&p.y>=Math.min(a.y,b.y)-.001&&p.y<=Math.max(a.y,b.y)+.001:close(a.y,b.y)&&close(p.y,a.y)&&p.x>=Math.min(a.x,b.x)-.001&&p.x<=Math.max(a.x,b.x)+.001;
const hit=(a,b,r)=>{if(close(a.x,b.x))return a.x>r.x&&a.x<r.x+r.width&&Math.max(a.y,b.y)>r.y&&Math.min(a.y,b.y)<r.y+r.height;if(close(a.y,b.y))return a.y>r.y&&a.y<r.y+r.height&&Math.max(a.x,b.x)>r.x&&Math.min(a.x,b.x)<r.x+r.width;return false;};
const distance=(p,a,b)=>{const dx=b.x-a.x,dy=b.y-a.y,den=dx*dx+dy*dy,t=den?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/den)):0;return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy);};
const pathDistance=(p,points)=>Math.min(Infinity,...points.slice(1).map((q,i)=>distance(p,points[i],q)));
export function auditConvergences(m,l){
 const findings=[],bad=(message,items=[])=>findings.push({code:'CONVERGENCE',message,items}),rows=l.convergences??[],ids=new Set(),claimed=new Set(),source=new Map(m.edges.map(e=>[e.id,e])),routes=new Map(l.edges.map(e=>[e.id,e]));
 if(rows.length&&(m.type!=='flowchart'||m.composition.fontProfile!=='ppt-readable'))bad('当前图型/视图不允许共用流程干线');
 for(const c of rows){
  const owners=c.owners??[],points=c.sharedPoints??[],joins=c.junctions??[];
  if(!c.id||ids.has(c.id))bad('汇线ID必须唯一',[c.id]);ids.add(c.id);
  if(owners.length<2||new Set(owners).size!==owners.length||points.length<2||!joins.length){bad('汇线缺少唯一owner、连续干线或汇合点',[c.id]);continue;}
  if(points.some(p=>![p.x,p.y].every(Number.isFinite)||p.x<0||p.y<0||p.x>l.width||p.y>l.height))bad('干线坐标越界',[c.id]);
  for(let i=1;i<points.length;i++)if(!close(points[i-1].x,points[i].x)&&!close(points[i-1].y,points[i].y)||same(points[i-1],points[i]))bad('干线必须由非零正交段组成',[c.id]);
  const kinds=new Set(owners.map(id=>source.get(id)?.kind??'flow'));if(kinds.size!==1)bad('不同关系线型不能合并',[c.id]);
  const partition=joins.flatMap(j=>j.owners??[]);if(partition.length!==owners.length||new Set(partition).size!==owners.length||partition.some(id=>!owners.includes(id)))bad('汇合点owner必须恰好分区',[c.id]);
  const starts=new Map();
  for(const [joinIndex,j] of joins.entries()){if(!j.owners?.length||joinIndex===0&&j.owners.length<2)bad('每个汇合点必须有真实支线加入，首点至少两条支线',[c.id]);const index=points.findIndex(p=>same(p,j.point));if(index<0||index===points.length-1)bad('汇合点必须在真实干线且在目标之前',[c.id]);for(const id of j.owners??[])starts.set(id,index);}
  for(const id of owners){
   const original=source.get(id),edge=routes.get(id),index=starts.get(id),suffix=points.slice(index);
   if(claimed.has(id))bad('一条原边不得重复声明属于多条干线',[c.id,id]);claimed.add(id);
   if(!original||original.to!==c.target||!edge){bad('汇线owner必须全部存在并指向同一真实目标',[c.id,id]);continue;}
   if(index===undefined||index<0||edge.points.length<suffix.length||!suffix.every((p,i)=>same(p,edge.points[edge.points.length-suffix.length+i])))bad('原边必须保持完整连续路径并以声明干线后缀结尾',[c.id,id]);
   const prefix=edge.points.slice(0,edge.points.length-suffix.length+1);
   for(const label of edge.labels??[]){const center={x:label.x+label.width/2,y:label.y+label.height/2};if(pathDistance(center,prefix)+.5>=pathDistance(center,points))bad('完整分支条件必须更接近独立支线，不能附在汇合后的公共干线上',[c.id,id]);for(let i=1;i<points.length;i++)if(hit(points[i-1],points[i],label))bad('分支条件必须保留在汇合前，不能覆盖公共干线',[c.id,id]);}
  }
  const targetBox=l.nodes.find(n=>n.id===c.target),atTarget=p=>targetBox&&p.x>=targetBox.x-3&&p.x<=targetBox.x+targetBox.width+3&&p.y>=targetBox.y-3&&p.y<=targetBox.y+targetBox.height+3;
  for(const edge of l.edges){if(owners.includes(edge.id))continue;for(let i=1;i<points.length;i++)for(let j=1;j<edge.points.length;j++){
   const a=points[i-1],b=points[i],u=edge.points[j-1],v=edge.points[j];let intersection;
   if(close(a.x,b.x)&&close(u.y,v.y)){const p={x:a.x,y:u.y};if(on(p,a,b)&&on(p,u,v))intersection=p;}
   else if(close(a.y,b.y)&&close(u.x,v.x)){const p={x:u.x,y:a.y};if(on(p,a,b)&&on(p,u,v))intersection=p;}
   else if(close(a.x,b.x)&&close(u.x,v.x)&&close(a.x,u.x)){const lo=Math.max(Math.min(a.y,b.y),Math.min(u.y,v.y)),hi=Math.min(Math.max(a.y,b.y),Math.max(u.y,v.y));if(hi-lo>.001)intersection={x:a.x,y:(lo+hi)/2};}
   else if(close(a.y,b.y)&&close(u.y,v.y)&&close(a.y,u.y)){const lo=Math.max(Math.min(a.x,b.x),Math.min(u.x,v.x)),hi=Math.min(Math.max(a.x,b.x),Math.max(u.x,v.x));if(hi-lo>.001)intersection={x:(lo+hi)/2,y:a.y};}
   if(intersection&&!atTarget(intersection))bad('非owner原边不可触碰或重合公共干线，以免假汇入',[c.id,edge.id]);
  }}
  for(const j of joins){const r={x:j.point.x-4,y:j.point.y-4,width:8,height:8};
   if(l.nodes.some(n=>hit({x:r.x,y:j.point.y},{x:r.x+r.width,y:j.point.y},n)))bad('汇合点遮挡业务节点',[c.id]);
   for(const edge of l.edges){for(const label of edge.labels??[])if(hit({x:r.x,y:j.point.y},{x:r.x+r.width,y:j.point.y},label))bad('汇合点遮挡条件文字',[c.id,edge.id]);
    if(owners.includes(edge.id))continue;
    for(let i=1;i<edge.points.length;i++)if(hit(edge.points[i-1],edge.points[i],r))bad('无关边穿入汇合点，可能误读为连接',[c.id,edge.id]);
   }
  }
 }
 return findings;
}
