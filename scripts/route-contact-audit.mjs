import{straightContact,pointOnStraight}from'./straight-contact.mjs';
import{insideSharedNode}from'./shared-node-crossing.mjs';
/** Reject accidental buses/T joins; proper isolated crossings remain the bridge audit's job. */
export function auditRouteContacts(m,l,{validatedConvergences=false,actual=false}={}){
 if(m.composition.fontProfile!=='ppt-readable'||['sequence','event-storming','roadmap'].includes(m.type))return [];
 const source=new Map(m.edges.map(e=>[e.id,e])),findings=[],eps=1e-6;
 const on=pointOnStraight;
 const segments=e=>e.segments??(e.points??[]).slice(1).map((q,i)=>[e.points[i],q]);
 for(let i=0;i<l.edges.length;i++)for(let j=i+1;j<l.edges.length;j++){
  const a=l.edges[i],b=l.edges[j],sa=source.get(a.id),sb=source.get(b.id);if(!sa||!sb)continue;let bad=false,contact;
  const permitted=(p,q)=>{
   if([sa.from,sa.to].filter(id=>id===sb.from||id===sb.to).some(id=>{const owner={from:id,to:id};if(!insideSharedNode(m,l,owner,owner,p,{actual})||!insideSharedNode(m,l,owner,owner,q,{actual}))return false;if(m.type==='usecase'&&m.nodes.find(n=>n.id===id)?.kind==='actor'){const steps=Math.ceil(Math.hypot(q.x-p.x,q.y-p.y)/2);for(let i=1;i<steps;i++)if(!insideSharedNode(m,l,owner,owner,{x:p.x+(q.x-p.x)*i/steps,y:p.y+(q.y-p.y)*i/steps},{actual}))return false;}return true;}))return true;
   if(validatedConvergences&&m.type==='flowchart')for(const c of l.convergences??[]){if(!c.owners.includes(a.id)||!c.owners.includes(b.id))continue;for(let k=1;k<c.sharedPoints.length;k++)if(on(p,c.sharedPoints[k-1],c.sharedPoints[k])&&on(q,c.sharedPoints[k-1],c.sharedPoints[k]))return true;}
   return false;
  };
  for(const [p,q]of segments(a))for(const [u,v]of segments(b)){
   if(bad)break;if(Math.hypot(p.x-q.x,p.y-q.y)<eps||Math.hypot(u.x-v.x,u.y-v.y)<eps)continue;
   const hit=straightContact(p,q,u,v);let start,end;if(hit?.kind==='overlap'||hit?.kind==='touch'){start=hit.from;end=hit.to;}else if(hit?.kind==='point')start=end=hit.point;
   if(start&&!permitted(start,end)){bad=true;contact={from:start,to:end};}
  }
  if(bad)findings.push({code:'ROUTE_AMBIGUOUS_JOIN',message:'独立关系在真实节点外共线或相触，未声明的接点可能误读为汇合',items:[a.id,b.id],contact});
 }
 return findings;
}
