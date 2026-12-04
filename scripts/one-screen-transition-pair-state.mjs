import{stateTransitionPairGeometry}from'./state-transition-pair-geometry.mjs';
import{minimumNodeContentWidth}from'./layout.mjs';
import{typography}from'./typography.mjs';
import{renderSvg}from'./svg.mjs';
import{routePlacedGraph}from'./one-screen-graphs.mjs';
import{routeRelationalDeferred}from'./relational-deferred-router.mjs';
import{contactRouteBackend,validateRouteCandidate}from'./contact-route-backend.mjs';
import{createRouteContentGuard}from'./route-content-integrity.mjs';
import{wrapCjkSync}from'./cjk-wrap.mjs';
export function isTransitionPairStateEligible(m){return m.type==='state'&&typography(m).explicit&&!!m.composition.targetWidth&&m.composition.crossings==='bridge'&&m.composition.focusDecoration!=='ring'&&!m.groups.length&&m.nodes.length>=24&&m.nodes.length<=80&&m.edges.length<=120&&m.nodes.every(n=>['initial','state','final'].includes(n.kind))&&m.edges.some(e=>e.kind==='transition'&&e.from!==e.to);}
/** Real transition adjacency changes only positions. One full seed plus eleven bounded routes. */
export async function oneScreenTransitionPairStateLayout(m,measures,tools){
 if(!isTransitionPairStateEligible(m))return null;
 const width=Math.min(m.composition.targetWidth,m.composition.maxWidth??m.composition.targetWidth)-24,probe={width,height:200,nodes:[],groups:[],edges:[],kind:'graph'},empty=await renderSvg(m,probe,'koala-orange',{outline:'normal'}),long=await renderSvg(m,{...probe,edges:[{id:m.edges[0].id,points:[{x:0,y:0},{x:301,y:0}],labels:[]}]},'koala-orange',{outline:'normal'}),heightCap=Math.floor(1080-Math.max(empty.height-200,long.height-200))-2,boxes=new Map(m.nodes.map(n=>{const b=tools.measureAtWidth(n,minimumNodeContentWidth(n,m));return[n.id,['initial','final'].includes(n.kind)?{...b,height:b.height+8}:b]})),geometry=stateTransitionPairGeometry(m,boxes,{width,heightCap});if(!geometry)return null;
 const scope=m.edges.filter(e=>e.from===e.to||geometry.presentation.sourcePairs.some(p=>p.length===2&&p.includes(e.from)&&p.includes(e.to))).map(e=>e.id);if(!scope.length)return null;
 const expected=new Set(scope);
 const attemptWith=(activeTools)=>{
  const routeTools={...activeTools,labelWrapWidth:80,preferDirectLabels:true,localLimit:8000,goalJumps:true,routeSearchOptions:{parallelClearance:0,crossingCost:8,heuristicWeight:2}},seed=structuredClone(geometry),seeded=routePlacedGraph(m,seed,{...routeTools,onlyEdgeIds:scope,pathRouter:contactRouteBackend(m,routeTools),validateCandidate:l=>validateRouteCandidate(m,l,routeTools)},'source');if(!seeded)return null;
  if(seed.edges.length!==expected.size||new Set(seed.edges.map(e=>e.id)).size!==expected.size||seed.edges.some(e=>!expected.has(e.id)))return null;
  if(!validateRouteCandidate(m,seed,routeTools).ok)return null;const guard=createRouteContentGuard(m,seed,{edgeText:activeTools.edgeText});if(!guard.entryValid||seed.edges.some(e=>!guard.matchesEdgeContent(e)))return null;
  return routeRelationalDeferred(m,seed,routeTools,{attempts:11,wrapWidth:80});
 };
 const primary=attemptWith(tools);
 if(primary)return primary;
 const compactLines=(text,w,size=typography(m).edge,weight=400,ls=0,st='normal')=>wrapCjkSync(text,w,s=>tools.textWidth(s,size,weight,ls,st),{wordSegment:false});
 return attemptWith({...tools,linesFor:compactLines});
}
