import{isPerimeterUsecaseEligible,oneScreenPerimeterUsecaseLayout}from'./usecase-perimeter-native.mjs';
import{contactRouteBackend,validateRouteCandidate,beginMaskRepairLifecycle,bindMaskRepairLifecycle,endMaskRepairLifecycle,isMaskRepairType}from'./contact-route-backend.mjs';
import{typography,groupHeaderMetrics}from'./typography.mjs';
import{auditLayout}from'./quality.mjs';
import{routePlacedGraph}from'./one-screen-graphs.mjs';
import{bridgeRoutingObstacles}from'./bridge-routing-obstacles.mjs';

/** Every actor remains outside the one supplied system; every use case stays inside. */
export function oneScreenUsecaseLayout(m,measures,tools){
 if(m.type!=='usecase'||!typography(m).explicit||!m.composition.targetWidth||m.groups.length!==1||m.groups[0].parent)return null;
 const group=m.groups[0],actors=m.nodes.filter(n=>n.kind==='actor'),cases=m.nodes.filter(n=>n.kind==='usecase');
 if(cases.length<8||actors.some(n=>n.group)||cases.some(n=>n.group!==group.id)||actors.length+cases.length!==m.nodes.length)return null;
 const repairLifecycle=isMaskRepairType(m)&&m.composition.crossings==='bridge';if(repairLifecycle)tools=beginMaskRepairLifecycle(tools);try{
 const head=groupHeaderMetrics(m),cap=Math.min(m.composition.targetWidth,m.composition.maxWidth??m.composition.targetWidth)-24,boxes=new Map(m.nodes.map(n=>[n.id,tools.measureAtWidth(n,n.kind==='actor'?112:128)])),left=actors.slice(0,Math.ceil(actors.length/2)),right=actors.slice(Math.ceil(actors.length/2)),leftW=Math.max(0,...left.map(n=>boxes.get(n.id).width)),rightW=Math.max(0,...right.map(n=>boxes.get(n.id).width));
 const top=[],sides=[];
 function caseGrid(columns,gap,xGroup,yGroup,groupW){const nodes=[];let y=yGroup+head.height+16;const widths=Array.from({length:columns},(_,c)=>Math.max(0,...cases.filter((_,i)=>i%columns===c).map(n=>boxes.get(n.id).width))),inner=widths.reduce((a,b)=>a+b,0)+gap*(columns-1);for(let i=0;i<cases.length;i+=columns){const row=cases.slice(i,i+columns),h=Math.max(...row.map(n=>boxes.get(n.id).height));let x=xGroup+16+(groupW-32-inner)/2;for(const[c,n]of row.entries()){const b=boxes.get(n.id);nodes.push({...b,group:n.group,x:x+(widths[c]-b.width)/2,y:y+(h-b.height)/2});x+=widths[c]+gap;}y+=h+gap;}return{nodes,height:y-gap+16-yGroup};}
 for(const columns of(actors.length?[5,4,6,3]:[])){
  if(actors.length>=2&&cases.length>=12&&(columns===5||columns===6)){const geometry=actorAnchoredGeometry(m,boxes,head,cap,columns===5?80:96,tools);if(geometry)top.push(geometry);continue;}
  const gap=48,actorGap=48,actorW=actors.reduce((sum,n)=>sum+boxes.get(n.id).width,0)+actorGap*Math.max(0,actors.length-1),actorH=Math.max(0,...actors.map(n=>boxes.get(n.id).height)),widths=Array.from({length:columns},(_,c)=>Math.max(0,...cases.filter((_,i)=>i%columns===c).map(n=>boxes.get(n.id).width))),groupW=Math.max(widths.reduce((a,b)=>a+b,0)+gap*(columns-1)+32,tools.textWidth(group.label,head.font,650)+36);
  if(Math.max(actorW,groupW+16)>cap-160)continue;
  const xGroup=(cap-groupW)/2,yGroup=16+actorH+48,grid=caseGrid(columns,gap,xGroup,yGroup,groupW),nodes=[...grid.nodes];let x=(cap-actorW)/2;for(const n of actors){nodes.push({...boxes.get(n.id),x,y:16});x+=boxes.get(n.id).width+actorGap;}
  if(yGroup+grid.height+16>900)continue;
  top.push({width:cap,height:Math.min(900,yGroup+grid.height+80),nodes,groups:[{id:group.id,x:xGroup-8,y:yGroup,width:groupW+16,height:grid.height}],edges:[],kind:'graph',presentation:{strategy:'ppt-usecase-system-and-external-actors',actorPlacement:'above',actualDirection:'SOURCE_RELATIONS',sourceDirection:m.composition.direction,fontProfile:typography(m).profile,sourceScale:1,columns,gap}});
 }
 // Retain every original left/right geometry, including both spacing options.
 for(const columns of[5,4,6,3])for(const gap of[48,32]){
  const widths=Array.from({length:columns},(_,c)=>Math.max(0,...cases.filter((_,i)=>i%columns===c).map(n=>boxes.get(n.id).width))),inner=widths.reduce((a,b)=>a+b,0)+gap*(columns-1),groupW=Math.max(inner+32,tools.textWidth(group.label,head.font,650)+36),sideGap=64,width=160+leftW+(left.length?sideGap:0)+groupW+(right.length?sideGap:0)+rightW;if(width>cap)continue;
  const xGroup=80+leftW+(left.length?sideGap:0),grid=caseGrid(columns,gap,xGroup,16,groupW),nodes=grid.nodes,sideH=rows=>rows.reduce((sum,n)=>sum+boxes.get(n.id).height,0)+Math.max(0,rows.length-1)*32,bodyH=Math.max(grid.height,sideH(left),sideH(right)),height=bodyH+32;if(height>940)continue;
  for(const[rows,x]of[[left,80],[right,xGroup+groupW+sideGap]]){let y=16+(bodyH-sideH(rows))/2;for(const n of rows){nodes.push({...boxes.get(n.id),x,y});y+=boxes.get(n.id).height+32;}}
  sides.push({width,height,nodes,groups:[{id:group.id,x:xGroup,y:16,width:groupW,height:grid.height}],edges:[],kind:'graph',presentation:{strategy:'ppt-usecase-system-and-external-actors',actorPlacement:'sides',actualDirection:'SOURCE_RELATIONS',sourceDirection:m.composition.direction,fontProfile:typography(m).profile,sourceScale:1,columns,gap}});
 }
 // Original maximum was eight geometries × three orders = 24 route attempts.
 // Two orders per retained geometry leave room for the new above-system view;
 // unused slots restore the original third order to side geometries.
 const anchored=top.some(g=>g.presentation.actorAnchored),topCandidates=top.map(geometry=>({geometry,orders:geometry.presentation.actorAnchored?['short','repair','hub']:anchored?['hub']:['hub','short']}));let extra=Math.max(0,24-topCandidates.reduce((sum,c)=>sum+c.orders.length,0)-2*sides.length),attempts=0;const candidates=[...topCandidates,...sides.map(geometry=>({geometry,orders:extra-->0?['hub','short','source']:['hub','short']}))],recovery=new Map(),loopDeadline=Math.min(Date.now()+18000,tools.deadline??Infinity);
 for(const{geometry,orders}of candidates)for(const order of orders){
  if(attempts++>=24||Date.now()>=loopDeadline)return null;
  const routeTools=bindMaskRepairLifecycle(tools,geometry.presentation.actorAnchored?{...tools,goalJumps:true,routeSearchOptions:{parallelClearance:0,crossingCost:8,heuristicWeight:2},labelWrapWidth:240,adjacentLabelFractions:[.5,.1,.9],consumeSelectedPortLabels:true}:tools);
  let failed,actualOrder=order;const working=structuredClone(geometry),prior=recovery.get(geometry);
  if(order==='repair'&&prior){const endpoints=new Set([prior.edge.from,prior.edge.to]);working.edges=structuredClone(prior.layout.edges.filter(r=>{const e=m.edges.find(e=>e.id===r.id);return !endpoints.has(e.from)&&!endpoints.has(e.to);}));tools.finalize?.(working);if(!validateRouteCandidate(m,working,tools).ok)working.edges=[];const missing=m.edges.filter(e=>!working.edges.some(r=>r.id===e.id));actualOrder='rotate'+missing.findIndex(e=>e.id===prior.edge.id);}
  const candidate=routePlacedGraph(m,working,bindMaskRepairLifecycle(routeTools,{...routeTools,onDiagnostic:d=>{if(d.phase==='free-grid-route'||d.phase==='free-grid-unlabeled-route')failed=d;tools.onDiagnostic?.(d);},pathRouter:contactRouteBackend(m,routeTools),preferDirectLabels:true,validateCandidate:trial=>validateRouteCandidate(m,trial,routeTools),crossingObstacles:edges=>bridgeRoutingObstacles(edges)}),actualOrder);
  if(!candidate){if(failed)recovery.set(geometry,{layout:working,edge:m.edges.find(e=>e.id===failed.edge)});continue;}
  for(const e of candidate.edges)for(const label of e.labels??[])label.text=label.text.replaceAll('\\n','\n');tools.finalize?.(candidate);if(!auditLayout(m,candidate).ok)continue;if(geometry.presentation.actorPlacement==='above'){const bottom=Math.max(...candidate.nodes.map(n=>n.y+n.height),...candidate.groups.map(g=>g.y+g.height),...candidate.edges.flatMap(e=>[...e.points.map(p=>p.y),...(e.labels??[]).map(l=>l.y+l.height)]));candidate.height=Math.ceil(bottom+16);}candidate.presentation.routeAttempts=attempts;return candidate;
 }

 return null;
 }finally{if(repairLifecycle){const stats=endMaskRepairLifecycle(tools);tools.onDiagnostic?.({phase:'mask-repair-lifecycle-closed',...stats});}}
}

// Only existing association/include/extend facts determine physical proximity.
function actorAnchoredGeometry(m,boxes,head,cap,gap,tools){
 const actors=m.nodes.filter(n=>n.kind==='actor'),cases=m.nodes.filter(n=>n.kind==='usecase'),ids=new Set(cases.map(n=>n.id)),adj=new Map(cases.map(n=>[n.id,[]])),direct=new Map(cases.map(n=>[n.id,new Set()]));
 for(const e of m.edges){if(ids.has(e.from)&&ids.has(e.to)){adj.get(e.from).push(e.to);adj.get(e.to).push(e.from);}for(const[i,a]of actors.entries()){if(e.kind==='association'&&e.from===a.id&&ids.has(e.to))direct.get(e.to).add(i);if(e.kind==='association'&&e.to===a.id&&ids.has(e.from))direct.get(e.from).add(i);}}
 if(!actors.length)return null;const cols=actors.map(()=>[]),pending=[...cases].sort((a,b)=>Number(!direct.get(a.id).size)-Number(!direct.get(b.id).size));
 for(const n of pending){let options=[...direct.get(n.id)];if(!options.length){const seen=new Set([n.id]);let frontier=[n.id];while(frontier.length&&!options.length){const next=[];for(const id of frontier)for(const v of adj.get(id)){if(seen.has(v))continue;seen.add(v);options.push(...direct.get(v));next.push(v);}frontier=next;}}if(!options.length)options=actors.map((_,i)=>i);options=[...new Set(options)].sort((a,b)=>cols[a].length-cols[b].length||a-b);cols[options[0]].push(n);}
 const panels=cols.map((ns,i)=>{const count=Math.max(1,Math.ceil(ns.length/4)),chunks=Array.from({length:count},(_,c)=>ns.slice(c*4,c*4+4)),widths=chunks.map(chunk=>Math.max(128,...chunk.map(n=>boxes.get(n.id).width)));return{chunks,widths,width:Math.max(boxes.get(actors[i].id).width,widths.reduce((a,b)=>a+b,0)+gap*(count-1))};}),groupW=Math.max(panels.reduce((a,p)=>a+p.width,0)+gap*(panels.length-1)+32,tools.textWidth(m.groups[0].label,head.font,650)+36);if(groupW>cap-160)return null;const actorH=Math.max(...actors.map(n=>boxes.get(n.id).height)),yGroup=16+actorH+48,xGroup=(cap-groupW)/2,nodes=[];let x=xGroup+16,bottom=yGroup;
 for(const[i,panel]of panels.entries()){const a=boxes.get(actors[i].id);nodes.push({...a,x:x+(panel.width-a.width)/2,y:16});let xx=x;for(const[c,ns]of panel.chunks.entries()){let y=yGroup+head.height+16;for(const n of ns){const b=boxes.get(n.id);nodes.push({...b,group:n.group,x:xx+(panel.widths[c]-b.width)/2,y});y+=b.height+gap;}bottom=Math.max(bottom,y-gap+16);xx+=panel.widths[c]+gap;}x+=panel.width+gap;}if(bottom+16>900)return null;return{width:cap,height:Math.min(900,bottom+80),nodes,groups:[{id:m.groups[0].id,x:xGroup-8,y:yGroup,width:groupW+16,height:bottom-yGroup}],edges:[],kind:'graph',presentation:{strategy:'ppt-usecase-system-and-external-actors',actorPlacement:'above',actorAnchored:true,fontProfile:typography(m).profile,sourceDirection:m.composition.direction,columns:panels.reduce((sum,p)=>sum+p.chunks.length,0),gap,sourceScale:1,actualDirection:'SOURCE_RELATIONS'}};
}

/** Async factory adapter; the original synchronous helper API remains intact. */
export async function oneScreenUsecaseFactoryLayout(m,measures,tools){return isPerimeterUsecaseEligible(m)?oneScreenPerimeterUsecaseLayout(m,measures,tools):oneScreenUsecaseLayout(m,measures,tools);}
