import{c4ExternalParticipantGeometry,assertRelationalPanelOptions}from'./c4-external-participants.mjs';
import{routeRelationalDeferred}from'./relational-deferred-router.mjs';
import{compactC4Rows}from'./c4-inline-header.mjs';
import{routeRelationalPorts}from'./relational-port-router.mjs';
import{boundedPanelPacking}from'./relational-panel-packing.mjs';
import{compactErRows}from'./er-inline-header.mjs';
import{relationalPackingScore}from'./relational-packing-score.mjs';
import{improveRelationalPlacement}from'./relational-placement.mjs';
import{contactRouteBackend,validateRouteCandidate}from'./contact-route-backend.mjs';
import {typography,groupHeaderMetrics} from './typography.mjs';
import {auditLayout} from './quality.mjs';
import {routePlacedGraph} from './one-screen-graphs.mjs';
import {bridgeRoutingObstacles} from './bridge-routing-obstacles.mjs';
export function relationalGeometry(m,measures,tools,{nodeColumns=2,panelColumns=3,gap=24,rowGap=24,pad=8,panelColumnGap=gap,panelRowGap=gap,looseColumns=6,panelOrder='height',nodeOrder='source',cardWidth=m.type==='c4'?128:160,erFieldColumns=0,c4InlineHeader=false}={}){
 assertRelationalPanelOptions(m,{nodeColumns,rowGap,panelColumnGap,panelRowGap,gap,panelOrder});
 const t=typography(m),head=groupHeaderMetrics(m),cap=m.composition.targetWidth-24,boxes=new Map(m.nodes.map(n=>[n.id,tools.measureAtWidth?.(n,cardWidth)??measures.get(n.id)]));if(m.type==='er'&&erFieldColumns)for(const n of m.nodes)boxes.set(n.id,compactErRows(m,n,boxes.get(n.id),tools,{fieldColumns:typeof erFieldColumns==='object'?(erFieldColumns[n.group]??1):erFieldColumns}));if(m.type==='c4'&&c4InlineHeader)for(const n of m.nodes)boxes.set(n.id,compactC4Rows(m,n,boxes.get(n.id),tools));
 function packPanels(items,cols,budget){
  if(!items.length)return {width:0,height:0};
  const heights=Array(cols).fill(0),widths=Array(cols).fill(0),assignment=[],owner=new Map(items.flatMap((p,i)=>p.nodes.map(n=>[n.id,i]))),degree=items.map(()=>0),weights=new Map();
  for(const e of m.edges){const a=owner.get(e.from),b=owner.get(e.to);if(a===undefined||b===undefined||a===b)continue;degree[a]++;degree[b]++;const key=[Math.min(a,b),Math.max(a,b)].join('|');weights.set(key,(weights.get(key)??0)+1);}
  if(panelOrder==='balanced'){const packed=boundedPanelPacking(items,cols,budget,gap,degree,weights);if(!packed)return null;for(const[p,c,y]of packed.assignment){p.x=packed.widths.slice(0,c).reduce((a,b)=>a+b,0)+gap*c+(packed.widths[c]-p.width)/2;p.y=y;}return{width:packed.width,height:packed.height};}
  const indexed=items.map((p,i)=>({p,i})),ordered=panelOrder==='height'?indexed.sort((a,b)=>b.p.height-a.p.height):panelOrder==='hub'?indexed.sort((a,b)=>degree[b.i]-degree[a.i]||b.p.height-a.p.height):indexed;
  const columnPreference=Array.from({length:cols},(_,i)=>i).sort((a,b)=>Math.abs(a-(cols-1)/2)-Math.abs(b-(cols-1)/2));
  for(const {p,i}of ordered){const min=Math.min(...heights),available=Array.from({length:cols},(_,c)=>c).filter(c=>heights[c]===min),c=panelOrder==='hub'?columnPreference.find(c=>available.includes(c)):available[0];assignment.push([p,c,heights[c],i]);heights[c]+=p.height+panelRowGap;widths[c]=Math.max(widths[c],p.width);}
  const width=widths.reduce((a,b)=>a+b,0)+panelColumnGap*(cols-1);if(width>budget)return null;for(const[p,c,y]of assignment){p.x=widths.slice(0,c).reduce((a,b)=>a+b,0)+panelColumnGap*c+(widths[c]-p.width)/2;p.y=y;}return{width,height:Math.max(...heights)-panelRowGap};
 }
 function panel(g,columns=(typeof nodeColumns==='object'?(Object.hasOwn(nodeColumns,g?.id)?nodeColumns[g.id]:2):nodeColumns)){let local=m.nodes.filter(n=>n.group===g?.id);const degree=n=>m.edges.filter(e=>e.from===n.id||e.to===n.id).length;if(nodeOrder==='hub')local=[...local].sort((a,b)=>degree(b)-degree(a));if(nodeOrder==='bfs'){const remaining=new Map(local.map(n=>[n.id,n])),ordered=[];while(remaining.size){const first=[...remaining.values()].sort((a,b)=>degree(b)-degree(a))[0],queue=[first];remaining.delete(first.id);while(queue.length){const n=queue.shift();ordered.push(n);const adjacent=m.edges.flatMap(e=>e.from===n.id?[e.to]:e.to===n.id?[e.from]:[]).map(id=>remaining.get(id)).filter(Boolean).sort((a,b)=>degree(b)-degree(a));for(const next of adjacent)if(remaining.delete(next.id))queue.push(next);}}local=ordered;}if(nodeOrder==='width-columns'&&local.length){const count=Math.min(columns,local.length),sorted=[...local].sort((a,b)=>boxes.get(b.id).width-boxes.get(a.id).width),bins=[];let offset=0;for(let c=0;c<count;c++){const size=Math.ceil((local.length-c)/count);bins.push(sorted.slice(offset,offset+size));offset+=size;}local=[];for(let r=0;r<Math.max(...bins.map(v=>v.length));r++)for(const bin of bins)if(bin[r])local.push(bin[r]);}const localRowGap=typeof rowGap==='object'?(Object.hasOwn(rowGap,g?.id)?rowGap[g.id]:80):rowGap;const children=m.groups.filter(c=>c.parent===g?.id&&g),ns=[],stations=[],gs=[],localCols=Math.min(columns,local.length),colWidths=Array.from({length:localCols},(_,i)=>Math.max(0,...local.filter((_,j)=>j%localCols===i).map(n=>boxes.get(n.id).width)));let y=g?head.height+6:0,w=0;for(let i=0;i<local.length;i+=localCols){const row=local.slice(i,i+localCols),rh=Math.max(...row.map(n=>boxes.get(n.id).height));let x=pad;for(const [j,n]of row.entries()){const b=boxes.get(n.id);ns.push({...b,x:x+(colWidths[j]-b.width)/2,y});stations.push({x:x+colWidths[j]/2,y:y+rh+10});x+=colWidths[j]+gap;}w=Math.max(w,x-gap+pad);y+=rh+localRowGap;}
 if(local.length&&!children.length)y-=localRowGap;
 const ps=children.map(c=>panel(c));if(ps.some(p=>!p))return null;if(ps.length){const packed=packPanels(ps,Math.min(panelColumns,ps.length),cap-4*pad);if(!packed)return null;for(const p of ps){p.x+=pad;p.y+=y;for(const n of p.nodes)ns.push({...n,x:n.x+p.x,y:n.y+p.y});for(const c of p.groups)gs.push({...c,x:c.x+p.x,y:c.y+p.y});for(const a of p.stations)stations.push({x:a.x+p.x,y:a.y+p.y});}w=Math.max(w,packed.width+2*pad);y+=packed.height+pad;}
 w=Math.max(w,g?tools.textWidth(g.label,head.font,650)+24:0);const height=y+pad;if(g)gs.unshift({id:g.id,x:0,y:0,width:w,height});return{width:w,height,nodes:ns,groups:gs,stations};}
 const roots=m.groups.filter(g=>!g.parent),ps=roots.map(g=>panel(g));if(ps.some(p=>!p))return null;const loose=m.nodes.filter(n=>!n.group);let top=12,nodes=[],groups=[],stations=[];if(loose.length){const b=panel(undefined,looseColumns);if(!b||b.width>cap-32)return null;for(const n of b.nodes)nodes.push({...n,x:n.x+16,y:n.y+top});for(const s of b.stations)stations.push({x:s.x+16,y:s.y+top});top+=b.height+gap;}
 const packed=packPanels(ps,Math.min(panelColumns,ps.length),cap-32);if(!packed)return null;for(const p of ps){for(const n of p.nodes)nodes.push({...n,x:n.x+p.x+16,y:n.y+p.y+top});for(const g of p.groups)groups.push({...g,x:g.x+p.x+16,y:g.y+p.y+top});for(const a of p.stations)stations.push({x:a.x+p.x+16,y:a.y+p.y+top});}const width=Math.max(packed.width+32,...nodes.map(n=>n.x+n.width+16)),height=top+packed.height+12;return{width,height,nodes,groups,stations,edges:[],kind:'graph',presentation:{strategy:'relational-masonry-native-text',fontProfile:t.profile,sourceScale:1,actualDirection:'GROUP_PANELS',sourceDirection:m.composition.direction,nodeColumns,panelColumns,gap,rowGap,looseColumns,panelOrder,nodeOrder,cardWidth,erFieldColumns,c4InlineHeader}};
}

/** Source-group membership and native field/type text remain authoritative. */
export async function oneScreenRelationalLayout(m,measures,tools){
 if(!['c4','er'].includes(m.type)||!typography(m).explicit||!m.composition.targetWidth||m.nodes.length<(m.type==='er'?12:16))return null;
 const solverDeadline=Math.min(Date.now()+20000,tools.searchControl?.deadline??tools.deadline??Infinity);
 const {renderSvg}=await import('./svg.mjs'),projection={...m,composition:{...m.composition,showMascot:false}},page=await renderSvg(projection,{width:m.composition.targetWidth-24,height:1,nodes:[],groups:[],edges:[],kind:'graph'},'koala-orange'),bodyLimit=Math.min(940,1081-page.naturalHeight),geometries=[];
 const measureCache=new Map(),cachedTools={...tools,measureAtWidth:(n,w)=>{const key=n.id+'|'+w;if(!measureCache.has(key))measureCache.set(key,tools.measureAtWidth?.(n,w)??measures.get(n.id));return measureCache.get(key);}};
 tools.onDiagnostic?.({phase:'relational-page-budget',pageOverhead:page.naturalHeight-1,bodyLimit});
 if(m.type==='er'&&m.composition.crossings==='bridge'&&!tools.searchControl){
  const {fitsErPorts,routeDenseEr}=await import('./er-port-layout.mjs');
  if(fitsErPorts(m)){
   const started=Date.now(),search={expanded:0,routeCalls:0,gridPrepCells:0,started,deadline:Math.min(started+20000,solverDeadline)};
   const routed=await routeDenseEr(m,cachedTools,m.composition.targetWidth-24,Math.floor(bodyLimit),search);
   if(routed)return routed;
   if(Date.now()<search.deadline&&search.expanded<4000000&&search.routeCalls<4000&&search.gridPrepCells<240000000){
    const legacy=await oneScreenRelationalLayout(m,measures,{...tools,relationalPortRouter:true,searchControl:search});
    if(legacy)return legacy;
   }
   throw Error('CAPACITY: 稠密外键关系未能在原有预算内全部排布');
  }
 }
 if(m.type==='c4'&&m.composition.crossings==='bridge'&&!tools.c4CompactOnly&&tools.relationalNodeColumns===undefined&&!tools.relationalPortRouter){const external=c4ExternalParticipantGeometry(m,measures,cachedTools,relationalGeometry);if(external&&external.height<=bodyLimit){tools.onDiagnostic?.({phase:'relational-selected',presentation:external.presentation,width:external.width,height:external.height});return routeRelationalDeferred(m,external,tools,{attempts:12,wrapWidth:80});}}
 for(const c4InlineHeader of(m.type==='c4'?[false,true]:[false]))for(const looseColumns of(c4InlineHeader?[8,4]:[8]))for(const erFieldColumns of (m.type==='er'?[0,1,2]:[0]))for(const cardWidth of (m.type==='c4'?(c4InlineHeader?[236,280,320,400]:[128,160,192]):[160,240,320,400,480]))for(const nodeOrder of (c4InlineHeader?['source','hub']:['source','hub','bfs','width-columns']))for(const panelOrder of ['height','source','hub'])for(const nodeColumns of [3,2,4,1])for(const panelColumns of (m.type==='c4'?[6,5,4,3,2]:[6,5,3,2]))for(const [gap,rowGap]of [[48,32],[32,48],[40,40],[32,40],[40,32],[32,32],[24,24],[24,20],[20,16],[16,8]]){
  if(Date.now()>=solverDeadline)return null;
  const geometry=relationalGeometry(m,measures,cachedTools,{nodeColumns,panelColumns,gap,rowGap,looseColumns,panelOrder,nodeOrder,cardWidth,erFieldColumns,c4InlineHeader});
  tools.onDiagnostic?.({phase:'relational-geometry',panelOrder,nodeOrder,cardWidth,erFieldColumns,c4InlineHeader,looseColumns,nodeColumns,panelColumns,gap,width:geometry?.width,height:geometry?.height});
  if(geometry&&geometry.width<=m.composition.targetWidth-24&&geometry.height<=bodyLimit)geometries.push(geometry);
 }
 if(m.type==='er'){const owners=m.groups.filter(g=>m.nodes.some(n=>n.group===g.id));if(owners.length<=8)for(let mask=0;mask<2**owners.length;mask++){const erFieldColumns=Object.fromEntries(owners.map((g,i)=>[g.id,mask&(1<<i)?2:1]));for(const panelColumns of[3,4,5,6])for(const[gap,rowGap]of[[32,24],[24,24],[24,20],[20,16],[16,8]]){if(tools.searchControl&&Date.now()>=tools.searchControl.deadline)return null;const geometry=relationalGeometry(m,measures,cachedTools,{nodeColumns:1,panelColumns,gap,rowGap,pad:8,looseColumns:8,panelOrder:'balanced',nodeOrder:'source',cardWidth:640,erFieldColumns});if(geometry&&geometry.width<=m.composition.targetWidth-24&&geometry.height<=bodyLimit)geometries.push(geometry);}}}
 // Native one-column tables can use the existing page height for real label lanes.
 const wideEr=[];if(m.type==='er')for(const cardWidth of[240,320])for(const panelOrder of['source','hub'])for(const panelColumns of[4,5,6])for(const[gap,rowGap]of[[64,80],[80,80],[96,80],[64,96],[80,96]]){if(tools.searchControl&&Date.now()>=tools.searchControl.deadline)return null;const geometry=relationalGeometry(m,measures,cachedTools,{nodeColumns:1,panelColumns,gap,rowGap,looseColumns:8,panelOrder,nodeOrder:'source',cardWidth,erFieldColumns:1,c4InlineHeader:false});if(geometry&&geometry.width<=m.composition.targetWidth-24&&geometry.height<=bodyLimit){geometry.presentation.completeLabelPlanning=true;wideEr.push(geometry);}}
 geometries.push(...wideEr);
 // Bound route work independently from the number of cheap packing candidates.
 const spacious=geometries.filter(g=>g.presentation.gap>=32&&g.presentation.rowGap>=32),pool=wideEr.length?wideEr:m.type==='c4'&&spacious.length?spacious:geometries,geometryKeys=new Set();
 const filteredPool=(tools.c4CompactOnly&&m.type==='c4'?pool.filter(g=>g.nodes.some(n=>n.inlineC4Header)):pool).filter(g=>tools.relationalNodeColumns===undefined||g.presentation.nodeColumns===tools.relationalNodeColumns);
 const ranked=filteredPool.map(g=>{g.presentation.packingScore=relationalPackingScore(m,g);return g;}).sort((a,b)=>a.presentation.packingScore.score-b.presentation.packingScore.score||a.height-b.height||a.width-b.width).filter(g=>{const key=JSON.stringify([g.nodes.map(n=>[n.id,n.x,n.y,n.width,n.height,n.inlineTypeHeader?.fieldColumns]),g.groups.map(n=>[n.id,n.x,n.y,n.width,n.height])]);if(geometryKeys.has(key))return false;geometryKeys.add(key);return true;}),packed=ranked.length?[ranked[0],...(ranked.find(g=>g.presentation.panelOrder!==ranked[0].presentation.panelOrder)?[ranked.find(g=>g.presentation.panelOrder!==ranked[0].presentation.panelOrder)]:ranked.slice(1,2))]:[],chosen=packed.flatMap(g=>{tools.onDiagnostic?.({phase:'relational-selected',presentation:g.presentation,width:g.width,height:g.height});const space=structuredClone(g),cap=m.composition.targetWidth-24,dx=Math.max(0,(cap-g.width)/2);for(const row of [...space.nodes,...space.groups,...space.stations])row.x+=dx;space.width=Math.max(space.width,cap);space.presentation={...space.presentation,routingWorkspaceWidth:space.width,contentWidth:g.width};const improved=improveRelationalPlacement(m,space);return[relationalPackingScore(m,improved).score<relationalPackingScore(m,space).score?improved:space];});
 if(wideEr.length&&!tools.searchControl){const geometry=chosen[0];return geometry?routeRelationalDeferred(m,geometry,tools,{attempts:12}):null;}
 if(tools.deferRelationalLabels){for(const geometry of chosen){const candidate=routeRelationalDeferred(m,geometry,tools);if(candidate)return candidate;}return null;}
 if(tools.relationalPortRouter){const searchControl=tools.searchControl??{expanded:0,routeCalls:0,gridPrepCells:0,deadline:solverDeadline};for(const geometry of chosen){if(Date.now()>=solverDeadline)return null;const candidate=routeRelationalPorts(m,structuredClone(geometry),tools,searchControl);if(candidate){tools.finalize?.(candidate);if(auditLayout(m,candidate).ok)return candidate;}}return null;}
 for(const geometry of chosen){if(Date.now()>=solverDeadline)return null;const{nodeColumns,panelColumns,gap}=geometry.presentation;
  const failed=[];let recovery;
  for(const order of ['short','hub','source','long','shuffle1','shuffle2']){if(Date.now()>=solverDeadline)return null;
   // Spend the existing third attempt on the relations proven difficult in
   // the first two orders. This changes presentation order only, not facts.
   const visual=order==='source'&&failed.length?{...m,edges:[...m.edges].sort((a,b)=>Number(failed.includes(b.id))-Number(failed.includes(a.id)))}:m;
   const trial=structuredClone(geometry);if(recovery){const source=new Map(m.edges.map(e=>[e.id,e])),related=e=>{const v=source.get(e.id);return [v.from,v.to].some(id=>id===recovery.failed.from||id===recovery.failed.to);},length=e=>e.points.slice(1).reduce((sum,p,i)=>sum+Math.abs(p.x-e.points[i].x)+Math.abs(p.y-e.points[i].y),0),ripup=new Set(recovery.edges.filter(related).sort((a,b)=>length(b)-length(a)).slice(0,2).map(e=>e.id));trial.edges=structuredClone(recovery.edges.filter(e=>{const v=source.get(e.id);if(related(e))return !ripup.has(e.id);const endpoints=trial.nodes.filter(n=>n.id===recovery.failed.from||n.id===recovery.failed.to);return !endpoints.some(n=>(e.labels??[]).some(label=>label.x<n.x+n.width+20&&label.x+label.width>n.x-20&&label.y<n.y+n.height+20&&label.y+label.height>n.y-20)||e.points.slice(1).some((b,i)=>{const a=e.points[i],r={x:n.x-20,y:n.y-20,width:n.width+40,height:n.height+40};return a.x===b.x?a.x>r.x&&a.x<r.x+r.width&&Math.max(a.y,b.y)>r.y&&Math.min(a.y,b.y)<r.y+r.height:a.y>r.y&&a.y<r.y+r.height&&Math.max(a.x,b.x)>r.x&&Math.min(a.x,b.x)<r.x+r.width;}));}));const seed=validateRouteCandidate(m,trial,tools);if(!seed.ok)trial.edges=[];}
   let failedEdge;const candidate=routePlacedGraph(visual,trial,{...tools,onDiagnostic:row=>{if(['free-grid-route','free-grid-unlabeled-route'].includes(row.phase)&&row.edge){failedEdge=m.edges.find(e=>e.id===row.edge);if(!failed.includes(row.edge))failed.push(row.edge);}tools.onDiagnostic?.(row);},pathRouter:contactRouteBackend(m,tools),validateCandidate:trial=>validateRouteCandidate(m,trial,tools),preferDirectLabels:true,labelWrapWidth:tools.labelWrapWidth??220,crossingObstacles:edges=>bridgeRoutingObstacles(edges)},order);
   if(!candidate&&failedEdge){recovery={edges:trial.edges,failed:failedEdge};tools.onDiagnostic?.({phase:'relational-recovery-prefix',done:trial.edges.length,failed:failedEdge.id,panelOrder:geometry.presentation.panelOrder,nodeOrder:geometry.presentation.nodeOrder});}
   if(!candidate)continue;
   for(const edge of candidate.edges)for(const label of edge.labels??[])label.text=label.text.replaceAll('\\n','\n');
   tools.finalize?.(candidate);const audit=auditLayout(m,candidate);tools.onDiagnostic?.({phase:'relational-audit',nodeColumns,panelColumns,gap,order,audit});
   if(audit.ok)return candidate;
  }
 }
 return null;
}
