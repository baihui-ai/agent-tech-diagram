import{routeBridgeCandidate}from'./one-screen-gantt-router.mjs';
/** Alternative bounded ER search: full labels remain attached to each real route. */
export function routeRelationalPorts(m,geometry,tools,searchControl){
 const points=(e,n)=>{const out=[];for(const side of['L','R'])for(const f of[.125,.25,.375,.5,.625,.75,.875]){const p={x:n.x+(side==='R'?n.width:0),y:n.y+n.height*f};out.push({key:side+f,p,q:{x:p.x+(side==='R'?12:-12),y:p.y}});}return out;};
 return routeBridgeCandidate(m,geometry,{...tools,searchControl,linesFor:(text,width,size)=>tools.linesFor(text,Math.max(220,width),size),routingModes:['short','degree','source','random1','random2','random3'],phaseExpansionLimit:300000,phaseCallLimit:160,phaseGridLimit:16000000,onCandidate:r=>tools.onDiagnostic?.({phase:'relational-port-search',...r})},{endpointPorts:points,stationHints:geometry.stations??[],maxCandidates:12});
}
