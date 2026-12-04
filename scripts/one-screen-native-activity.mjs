/** Original activity lanes and native glyphs; one complete-label seed plus eleven bounded rounds. */
import{relationalGeometry}from'./one-screen-relational.mjs';
import{relationalPackingScore}from'./relational-packing-score.mjs';
import{routeRelationalDeferred}from'./relational-deferred-router.mjs';
import{routePlacedGraph}from'./one-screen-graphs.mjs';
import{contactRouteBackend,validateRouteCandidate}from'./contact-route-backend.mjs';
import{renderSvg}from'./svg.mjs';
import{typography}from'./typography.mjs';
import{minimumNodeContentWidth}from'./layout.mjs';
// Widen the gutters between responsibility lanes without expanding their contents.
function spreadActivityLanes(layout, sourceNodes, width) {
 const panels = [...layout.groups].sort((a,b) => a.x - b.x);
 if (panels.length < 2) return;
 const extra = width - layout.width;
 const original = panels.map((panel,index) => ({
  id: panel.id, left: panel.x, right: panel.x + panel.width, top: panel.y,
  shift: extra * index / (panels.length - 1)
 }));
 for (const station of layout.stations) {
  const owner = original.find(p => station.x >= p.left && station.x <= p.right && station.y >= p.top);
  if (owner) station.x += owner.shift;
 }
 const shiftByGroup = new Map(original.map(p => [p.id,p.shift]));
 for (const node of layout.nodes) node.x += shiftByGroup.get(sourceNodes.get(node.id).group) ?? 0;
 for (const panel of panels) panel.x += shiftByGroup.get(panel.id);
}
export function isNativeDeferredActivityEligible(m){const native=new Set(m.nodes.filter(n=>['fork','join'].includes(n.kind)).map(n=>n.id));return m.type==='activity'&&typography(m).explicit&&!!m.composition.targetWidth&&m.composition.crossings==='bridge'&&m.composition.focusDecoration!=='ring'&&m.edges.some(e=>native.has(e.from)||native.has(e.to))&&m.nodes.length>=18&&m.nodes.length<=80&&m.edges.length<=120&&m.groups.length>0&&m.groups.length<=6&&!m.groups.some(g=>g.parent);}
export async function oneScreenNativeActivityLayout(m,measures,tools){
 if(!isNativeDeferredActivityEligible(m))return null;
 const sourceNodes = new Map(m.nodes.map(n => [n.id,n]));
 const incoming = new Map();
 for (const edge of m.edges) incoming.set(edge.to,(incoming.get(edge.to) ?? 0) + 1);
 const busyTerminals = new Set(m.nodes.filter(n => n.kind === 'end' && incoming.get(n.id) >= 3).map(n => n.id));
 const spread = busyTerminals.size > 0;
 const cap=Math.min(m.composition.targetWidth,m.composition.maxWidth??m.composition.targetWidth)-24,empty=await renderSvg(m,{width:cap,height:200,nodes:[],groups:[],edges:[],kind:'graph'},'koala-orange',{outline:'normal'}),bodyLimit=Math.floor(1080-(empty.height-200))-2,cache=new Map(),boxes=new Map(m.nodes.map(n=>{const b=tools.measureAtWidth(n,minimumNodeContentWidth(n,m));const measured=['start','end','fork','join'].includes(n.kind)?{...b,height:b.height+8}:b;cache.set(n.id,measured);return[n.id,measured]})),local={...tools,measureAtWidth:n=>cache.get(n.id),localLimit:8000,goalJumps:true,routeSearchOptions:{parallelClearance:spread ? 12 : 0,crossingCost:8,heuristicWeight:2}},geometries=[];
 for(const gap of[160,144,128,112,96,80,64])for(const rowGap of[64,56,52,48,40,32])for(const panelOrder of['source','hub'])for(const nodeOrder of['source','bfs','hub']){const g=relationalGeometry(m,boxes,local,{nodeColumns:1,panelColumns:m.groups.length,gap,rowGap,pad:8,cardWidth:1,looseColumns:3,panelOrder,nodeOrder});if(g&&g.width<=cap&&g.height<=bodyLimit)geometries.push(g);}
 const chosen=geometries.sort((a,b)=>relationalPackingScore(m,a).score-relationalPackingScore(m,b).score)[0];if(!chosen)return null;
 if(spread) spreadActivityLanes(chosen,sourceNodes,cap);
 chosen.width=cap;chosen.height=Math.min(bodyLimit,chosen.height+16);
 // One bounded full-text seed stage plus eleven bounded deferred stages; twelve total.
 const native=new Set(m.nodes.filter(n=>['fork','join'].includes(n.kind)).map(n=>n.id)),scope=m.edges.filter(e=>native.has(e.from)||native.has(e.to)||busyTerminals.has(e.to)).map(e=>e.id),seed=structuredClone(chosen);
 if(!scope.length)return null;
 const seeded=routePlacedGraph(m,seed,{...local,...(spread ? {labelWrapWidth:80} : {}),onlyEdgeIds:scope,preferDirectLabels:true,pathRouter:contactRouteBackend(m,local),validateCandidate:l=>validateRouteCandidate(m,l,local)},'short');if(!seeded)return null;const expected=new Set(scope),ids=seed.edges.map(e=>e.id),normalize=t=>String(t).replace(/\s+/g,'');if(ids.length!==expected.size||new Set(ids).size!==ids.length||ids.some(id=>!expected.has(id)))return null;for(const edge of seed.edges){const source=m.edges.find(e=>e.id===edge.id),text=local.edgeText(source,m);if(text&&((edge.labels??[]).length!==1||normalize(edge.labels[0].text)!==normalize(text)))return null;}local.finalize?.(seed);
 if(!validateRouteCandidate(m,seed,local).ok)return null;
 return routeRelationalDeferred(m,seed,{...local,fitActivityBranchLabels:spread},{attempts:11,wrapWidth:80});
}
