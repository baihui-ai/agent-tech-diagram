/** Closed segment/rectangle contact, including diagonal segments and zero-length points. */
export function segmentTouchesRect(a,b,r){
 if(![a.x,a.y,b.x,b.y,r.x,r.y,r.width,r.height].every(Number.isFinite))return false;
 let low=0,high=1;
 for(const [start,delta,min,max]of [[a.x,b.x-a.x,r.x,r.x+r.width],[a.y,b.y-a.y,r.y,r.y+r.height]]){
  if(Math.abs(delta)<1e-9){if(start<min||start>max)return false;continue;}
  let enter=(min-start)/delta,exit=(max-start)/delta;if(enter>exit)[enter,exit]=[exit,enter];low=Math.max(low,enter);high=Math.min(high,exit);if(low>high)return false;
 }
 return true;
}
