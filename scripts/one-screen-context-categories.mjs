import{layoutDenseContext}from'./context-readable-layout.mjs';
import{typography,prepareTypography,textTools}from'./typography.mjs';
import{measureAtWidth,minimumNodeContentWidth,edgeText,nodeContent,finalizeLayoutGeometry}from'./layout.mjs';
import{panelGridGraph,routePlacedGraph}from'./one-screen-graphs.mjs';
import{contactRouteBackend,validateRouteCandidate}from'./contact-route-backend.mjs';
import{bridgeRoutingObstacles}from'./bridge-routing-obstacles.mjs';
import{auditLayout}from'./quality.mjs';

/** Only the existing core/supporting/generic display projection; never creates
 * business groups, relations, nodes, IDs or shortened source text. */
export async function oneScreenContextCategoriesLayout(m,opts={}){
 if(m.type!=='context-map'||!typography(m).explicit||!m.composition.targetWidth||m.nodes.length<8||m.nodes.length>80||m.edges.length>120||m.composition.focusDecoration==='ring'||m.groups.some(g=>g.parent)||m.nodes.some(n=>n.group!=='@'+n.kind||!['core','supporting','generic'].includes(n.kind)))return null;
 const loopDeadline=Math.min(Date.now()+15000,opts.deadline??Infinity);
 await prepareTypography(m,{texts:[...m.nodes.flatMap(n=>nodeContent(n,m).map(r=>r.text)),...m.edges.map(e=>edgeText(e,m)),...m.groups.map(g=>g.label)]});
 if(m.composition.crossings==='bridge'&&m.edges.length>=12&&m.composition.targetWidth===1920&&m.composition.maxWidth===1920){const fast=await layoutDenseContext(m);if(fast&&auditLayout(m,fast).ok)return fast;}
 const tools={...textTools(m),deadline:loopDeadline,edgeText,labelSize:typography(m).edge,measureAtWidth:(n,w)=>measureAtWidth(n,m,w),finalize:l=>finalizeLayoutGeometry(m,l)},boxes=new Map(m.nodes.map(n=>[n.id,measureAtWidth(n,m,Math.max(180,minimumNodeContentWidth(n,m)))])),geometries=[];
 for(const columns of[2,3])for(const columnGap of[96,160])for(const rowGap of[80,120]){const g=panelGridGraph(m,boxes,tools,columns,'source',{columnGap,rowGap,panelGap:40,heightCap:900,geometryOnly:true});if(g){g.presentation.columnGap=columnGap;geometries.push(g);}}
 // Cheap geometry choices share at most twelve expensive routing attempts.
 for(const geometry of geometries.sort((a,b)=>a.height-b.height).slice(0,6))for(const order of['source','hub']){
  if(Date.now()>=loopDeadline)return null;
  const candidate=routePlacedGraph(m,structuredClone(geometry),{...tools,preferDirectLabels:true,pathRouter:contactRouteBackend(m,tools),validateCandidate:l=>validateRouteCandidate(m,l,tools),crossingObstacles:edges=>bridgeRoutingObstacles(edges)},order);
  if(!candidate)continue;tools.finalize(candidate);if(auditLayout(m,candidate).ok)return candidate;
 }return null;
}
