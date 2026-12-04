import{flowPanelGeometry,trimFlowSearchSpace}from'./one-screen-flow-panels.mjs';
import{routeFlowWithTrunks}from'./one-screen-flow-routing.mjs';
import{contactRouteBackend}from'./contact-route-backend.mjs';
import {flowGridGeometry} from './flow-grid-geometry.mjs';
import {auditLayout} from './quality.mjs';
import {typography} from './typography.mjs';

/** Candidate reflow only: it retains every original decision, branch and condition. */
export function oneScreenFlowLayout(m,measures,tools){
 if(m.type!=='flowchart'||!typography(m).explicit||!m.composition.targetWidth||m.composition.focusDecoration==='ring'||m.nodes.length<20||m.nodes.length>80||m.edges.length>120)return null;
 if(m.groups.length){
  if(m.groups.some(g=>g.parent)||m.groups.length>4)return null;
  for(const contentWidth of [112,128])for(const rowGap of [64,48,80]){
   const boxes=new Map(m.nodes.map(n=>[n.id,tools.measureAtWidth(n,contentWidth,{decisionWrapWidth:contentWidth})]));
   const geometry=flowPanelGeometry(m,boxes,{columns:2,rowGap,routeSpace:180,branches:true,headerWidths:new Map(m.groups.map(g=>[g.id,tools.textWidth(g.label+(g.assumption?' · 假设':''),18,650)+28]))});if(!geometry)continue;
   for(const order of ['target-hub','short']){const candidate=routeFlowWithTrunks(m,geometry,{...tools,pathRouter:contactRouteBackend(m,tools),preferDirectLabels:true,adjacentLabelFractions:[.1,.5,.9]},order);if(candidate){trimFlowSearchSpace(candidate);}if(candidate&&auditLayout(m,candidate).ok){candidate.presentation={...candidate.presentation,originalNodesUnchanged:true,sourceBoundariesUnchanged:true};return candidate;}}
  }
  return null;
 }
 const candidates=[],visited=new Set(),ordered=[],byId=new Map(m.nodes.map(n=>[n.id,n]));
 const visit=id=>{if(visited.has(id))return;const n=byId.get(id);if(!n||n.kind==='end')return;visited.add(id);ordered.push(n);for(const e of m.edges.filter(e=>e.from===id))visit(e.to);};
 for(const n of m.nodes.filter(n=>n.kind==='start'))visit(n.id);for(const n of m.nodes)visit(n.id);ordered.push(...m.nodes.filter(n=>n.kind==='end'));
 const views=[{...m,nodes:ordered},m];
 for(const view of views)for(const [contentWidth,columns]of [[112,6],[128,6],[160,5]]){
  const boxes=new Map(m.nodes.map(n=>[n.id,tools.measureAtWidth(n,contentWidth,{decisionWrapWidth:contentWidth})]));
  const geometry=[32,24,16].map(rowGap=>flowGridGeometry(view,boxes,{columns,rowGap,heightCap:920})).find(Boolean);if(!geometry)continue;const rowGap=geometry.presentation.rowGap;
  for(const order of ['hub','short']){
   const candidate=routeFlowWithTrunks(view,geometry,{...tools,pathRouter:contactRouteBackend(m,tools),preferDirectLabels:true},order==='hub'?'target-hub':'short');
   if(!candidate)continue;const audit=auditLayout(m,candidate);tools.onDiagnostic?.({columns,rowGap,order,contentWidth,width:candidate.width,height:candidate.height,audit});
   if(audit.ok){candidate.presentation={...candidate.presentation,strategy:'ppt-flow-snake-grid',rowGap,nodeOrder:view===m?'source':'source-edge-depth-first',originalNodesUnchanged:true};candidates.push(candidate);}
   if(candidates.length)return candidates[0];
  }
 }
 return null;
}
