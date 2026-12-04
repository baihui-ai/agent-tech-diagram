/** Straight pieces only; actual audited C/Q sections are never converted into chords. */
export function straightContact(a,b,c,d,{epsilon=1e-6,properMargin=1,overlapMargin=.5}={}){
 if(![a,b,c,d].every(p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)))return null;
 const x=b.x-a.x,y=b.y-a.y,u=d.x-c.x,v=d.y-c.y,l=Math.hypot(x,y),r=Math.hypot(u,v);
 if(l<epsilon||r<epsilon)return null;
 const dx=c.x-a.x,dy=c.y-a.y,det=x*v-y*u;
 if(det===0||Math.max(Math.abs(dx*y-dy*x),Math.abs((d.x-a.x)*y-(d.y-a.y)*x))/l<=epsilon){
  if(Math.abs(dx*y-dy*x)/l>epsilon)return null;
  const t0=(dx*x+dy*y)/l,t1=((d.x-a.x)*x+(d.y-a.y)*y)/l,lo=Math.max(0,Math.min(t0,t1)),hi=Math.min(l,Math.max(t0,t1));
  const common=[a,b].find(p=>[c,d].some(q=>p.x===q.x&&p.y===q.y));
  if(common&&hi-lo<=epsilon)return{kind:'point',point:{...common}};
  if(hi<lo)return null;
  const from={x:a.x+lo*x/l,y:a.y+lo*y/l},to={x:a.x+hi*x/l,y:a.y+hi*y/l};
  if(hi===lo)return{kind:'point',point:from};
  return{kind:hi-lo>overlapMargin?'overlap':'touch',from,to};
 }
 const t=(dx*v-dy*u)/det,s=(dx*y-dy*x)/det;
 if(t < -epsilon/l||t > 1+epsilon/l||s < -epsilon/r||s > 1+epsilon/r)return null;
 const point={x:a.x+Math.max(0,Math.min(1,t))*x,y:a.y+Math.max(0,Math.min(1,t))*y};
 return{kind:Math.min(...[a,b,c,d].map(p=>Math.hypot(point.x-p.x,point.y-p.y)))>properMargin?'proper':'point',point};
}
export function pointOnStraight(p,a,b,epsilon=1e-6){
 const dx=b.x-a.x,dy=b.y-a.y,l=Math.hypot(dx,dy);if(!l)return Math.hypot(p.x-a.x,p.y-a.y)<=epsilon;
 return Math.abs((p.x-a.x)*dy-(p.y-a.y)*dx)/l<=epsilon&&((p.x-a.x)*dx+(p.y-a.y)*dy)>=-epsilon*l&&((p.x-b.x)*dx+(p.y-b.y)*dy)<=epsilon*l;
}
