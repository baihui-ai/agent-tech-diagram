import{straightContact}from'./straight-contact.mjs';
/** Only a real common node interior makes a route crossing a connection.
 * A common source/target elsewhere on the page does not justify an unmarked X.
 */
export function connectionBounds(m,node,box,{actual=false}={}){
 if(actual)return box;
 const circle=m.type==='state'&&['initial','final'].includes(node.kind)||m.type==='activity'&&['start','end'].includes(node.kind);
 if(circle){const radius=['final','end'].includes(node.kind)?15:10,cx=m.composition.direction==='DOWN'?box.x+box.width-30:box.x+box.width/2;return{x:cx-radius,y:box.y+22-radius,width:radius*2,height:radius*2};}
 if(m.type==='usecase'&&node.kind==='actor'){const cx=m.composition.direction==='DOWN'?box.x+box.width-32:box.x+box.width/2;return{x:cx-22,y:box.y+30,width:44,height:52};}
 if(['fork','join'].includes(node.kind)){const cx=m.composition.direction==='DOWN'?box.x+box.width-30:box.x+box.width/2;return m.composition.direction==='DOWN'?{x:cx-25,y:box.y+18,width:50,height:8}:{x:cx-4,y:box.y+7,width:8,height:30};}
 if(m.type==='gantt')return node.kind==='milestone'?{x:box.x,y:box.y+6,width:18,height:18}:{...box,height:30};
 return box;
}
const segmentDistance=(p,a,b)=>{const dx=b.x-a.x,dy=b.y-a.y,k=dx*dx+dy*dy,t=k?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/k)):0;return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy);};
/** Distance to the actual native glyph outline in source-layout coordinates. */
export function nativeEndpointDistance(m,node,box,p){
 const b=connectionBounds(m,node,box),cx=b.x+b.width/2,cy=b.y+b.height/2;
 if(m.type==='state'&&['initial','final'].includes(node.kind)||m.type==='activity'&&['start','end'].includes(node.kind))return Math.abs(Math.hypot(p.x-cx,p.y-cy)-b.width/2);
 if(m.type==='usecase'&&node.kind==='actor'){const at=(x,y)=>({x:cx+x,y:b.y+y}),segments=[[at(0,0),at(0,30)],[at(-22,15),at(22,15)],[at(0,30),at(-18,52)],[at(0,30),at(18,52)]];return Math.min(Math.abs(Math.hypot(p.x-cx,p.y-(b.y-12))-12),...segments.map(([a,c])=>segmentDistance(p,a,c)));}
 if(m.type==='gantt'&&node.kind==='milestone'){const points=[{x:cx,y:b.y},{x:b.x+b.width,y:cy},{x:cx,y:b.y+b.height},{x:b.x,y:cy}];return Math.min(...points.map((a,i)=>segmentDistance(p,a,points[(i+1)%4])));}
 if(p.x<b.x||p.x>b.x+b.width||p.y<b.y||p.y>b.y+b.height)return Math.hypot(Math.max(b.x-p.x,0,p.x-b.x-b.width),Math.max(b.y-p.y,0,p.y-b.y-b.height));
 return Math.min(p.x-b.x,b.x+b.width-p.x,p.y-b.y,b.y+b.height-p.y);
}
// Normalized-radius inflation stretches a 3px allowance along a wide axis.
// Use physical distance instead. The upper bisection bracket is inside the
// ellipse, so its distance cannot underestimate the true outside clearance.
function withinEllipse(dx,dy,rx,ry,margin=3){
 if(![dx,dy,rx,ry].every(Number.isFinite)||rx<=0||ry<=0)return false;
 if(rx===ry)return Math.hypot(dx,dy)<=rx+margin;
 if((dx/rx)**2+(dy/ry)**2<=1)return true;
 if(dx>rx+margin||dy>ry+margin)return false;
 if(dy===0)return dx<=rx+margin;if(dx===0)return dy<=ry+margin;
 const xx=rx*rx,yy=ry*ry;let lo=0,hi=rx*dx+ry*dy;
 for(let i=0;i<64;i++){const t=(lo+hi)/2,value=(rx*dx/(t+xx))**2+(ry*dy/(t+yy))**2;if(value>1)lo=t;else hi=t;}
 return Math.hypot(dx-xx*dx/(hi+xx),dy-yy*dy/(hi+yy))<=margin;
}
// A 3px allowance is physical distance, including a sharp diamond tip.
// Scaling the normalized L1 radius stretches that allowance on a long axis.
function withinDiamond(dx,dy,rx,ry,margin=3){
 if(![dx,dy,rx,ry,margin].every(Number.isFinite)||rx<=0||ry<=0||margin<0)return false;
 if(dx/rx+dy/ry<=1)return true;
 return segmentDistance({x:dx,y:dy},{x:rx,y:0},{x:0,y:ry})<=margin;
}
export function insideSharedNode(m,l,a,b,p,{actual=false}={}){
 const shared=[a.from,a.to].filter(id=>id===b.from||id===b.to);
 for(const id of shared){const node=m.nodes.find(n=>n.id===id),box=l.nodes.find(n=>n.id===id);if(!node||!box)continue;const r=connectionBounds(m,node,box,{actual}),dx=Math.abs(p.x-r.x-r.width/2),dy=Math.abs(p.y-r.y-r.height/2),rx=r.width/2,ry=r.height/2;
  const circle=m.type==='state'&&['initial','final'].includes(node.kind)||m.type==='activity'&&['start','end'].includes(node.kind);
  if(circle){if(Math.hypot(dx,dy)<=rx+3)return true;}
  else if(node.kind==='decision'||m.type==='gantt'&&node.kind==='milestone'){if(withinDiamond(dx,dy,rx,ry))return true;}
  else if(m.type==='flowchart'&&['start','end'].includes(node.kind)){const radius=Math.min(rx,ry),qx=dx-(rx-radius),qy=dy-(ry-radius);if(Math.hypot(Math.max(qx,0),Math.max(qy,0))+Math.min(Math.max(qx,qy),0)-radius<=3)return true;}
  else if(node.kind==='usecase'){if(withinEllipse(dx,dy,rx,ry))return true;}
  else if(m.type==='usecase'&&node.kind==='actor'){
   const cx=r.x+r.width/2,sx=r.width/44,sy=r.height/52,head=box.headBounds??{x:cx-12*sx,y:r.y-24*sy,width:24*sx,height:24*sy},hx=head.x+head.width/2,hy=head.y+head.height/2;
   if(withinEllipse(Math.abs(p.x-hx),Math.abs(p.y-hy),head.width/2,head.height/2))return true;
   if(actual&&box.connectionSamples){if(box.connectionSamples.some(q=>Math.hypot(p.x-q.x,p.y-q.y)<=3))return true;}
   else{const at=(x,y)=>({x:cx+x*sx,y:r.y+y*sy}),segments=[[at(0,0),at(0,30)],[at(-22,15),at(22,15)],[at(0,30),at(-18,52)],[at(0,30),at(18,52)]];if(segments.some(([a,b])=>segmentDistance(p,a,b)<=3))return true;}
  }
  else if(p.x>=r.x-3&&p.x<=r.x+r.width+3&&p.y>=r.y-3&&p.y<=r.y+r.height+3)return true;
 }
 return false;
}
/** Actual DOM straight pieces contain no chord through an audited curved bridge. */
export function auditSharedNodeCrossings(m,l){
 if(m.composition.fontProfile!=='ppt-readable'||['sequence','event-storming','roadmap'].includes(m.type))return[];
 const source=new Map(m.edges.map(e=>[e.id,e])),findings=[];
 for(let i=0;i<l.edges.length;i++)for(let j=i+1;j<l.edges.length;j++){const a=l.edges[i],b=l.edges[j],sa=source.get(a.id),sb=source.get(b.id);if(!sa||!sb)continue;const shared=[sa.from,sa.to].some(id=>id===sb.from||id===sb.to);
  for(const [p,q]of a.segments??[])for(const [u,v]of b.segments??[]){const hit=straightContact(p,q,u,v);if(hit?.kind==='proper'&&!insideSharedNode(m,l,sa,sb,hit.point,{actual:true}))findings.push({code:shared?'ACTUAL_SHARED_ROUTE_CROSSING':'ACTUAL_ROUTE_CROSSING',message:'独立关系在真实节点外交叉，必须有明确安全跨线桥',items:[a.id,b.id],point:hit.point});}
 }
 return findings;
}
