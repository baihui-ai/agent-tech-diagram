import{createRouteContentGuard}from'./route-content-integrity.mjs';
import{routePlacedGraph}from'./one-screen-graphs.mjs';
import{contactRouteBackend,validateRouteCandidate}from'./contact-route-backend.mjs';
import{bridgeRoutingObstacles}from'./bridge-routing-obstacles.mjs';
import{placeRelationalLabels}from'./relational-label-plan.mjs';
import{auditLayout}from'./quality.mjs';
const normalize=s=>String(s).replace(/\s+/g,'');
/** Bounded network-only route/complete-label repair. Empty temporary labels
 * never leave this helper as an accepted candidate. Original edges stay full. */
export function routeNetworkDeferred(m,geometry,tools){
 if(m.type!=='network-topology'||m.composition.fontProfile!=='ppt-readable')return null;
 const integrity=createRouteContentGuard(m,geometry,{edgeText:tools.edgeText});if(!integrity.entryValid)return null;
 const required=new Set(),originalText=tools.edgeText,orders=['short','hub','source','long','shuffle1','shuffle2'],attemptLimit=12,failures=new Map(),loopDeadline=Math.min(Date.now()+18000,tools.deadline??Infinity);let recovery;
 for(let attempt=0;attempt<attemptLimit;attempt++){
  if(!integrity.entryUnchanged()||Date.now()>=loopDeadline)return null;
  const order=required.size?'source':orders[attempt%orders.length],trial=structuredClone(geometry),deadline=Math.min(Date.now()+12000,loopDeadline);let failed;
  if(recovery)trial.edges=structuredClone(recovery.edges.filter(e=>e.id!==recovery.failed));
  const routeTools={...tools,...(!required.size?{deferredRoutePlanning:{stage:'deferred-labels',pairCap:32,directLimit:300000}}:{}),edgeText:e=>required.has(e.id)?originalText(e,m):'',labelWrapWidth:220,preferDirectLabels:true,pathRouter:contactRouteBackend(m,tools),crossingObstacles:bridgeRoutingObstacles,validateCandidate:l=>validateRouteCandidate(m,l,tools),onDiagnostic:r=>{if(['free-grid-route','free-grid-unlabeled-route'].includes(r.phase)&&r.edge)failed=r.edge;tools.onDiagnostic?.({...r,strategy:'network-complete-label-repair',attempt:attempt+1});}};
  const candidate=routePlacedGraph({...m,edges:[...m.edges].sort((a,b)=>[...required].indexOf(b.id)-[...required].indexOf(a.id))},trial,routeTools,order);
  if(!candidate){if(failed){const blocked=m.edges.find(e=>e.id===failed),related=r=>{const source=m.edges.find(e=>e.id===r.id);return source&&[source.from,source.to].some(id=>id===blocked.from||id===blocked.to);};failures.set(failed,(failures.get(failed)??0)+1);recovery={failed,edges:failures.get(failed)>1?[]:trial.edges.filter(r=>!related(r))};}continue;}
  for(const edge of candidate.edges){const original=m.edges.find(e=>e.id===edge.id);if(!original)return null;const expected=originalText(original,m);if(!edge.labels?.some(l=>normalize(l.text)===normalize(expected)))edge.labels=[];}
  tools.finalize?.(candidate);const labels=placeRelationalLabels(m,candidate,tools,{deadline});
  tools.onDiagnostic?.({phase:'network-complete-label-plan',attempt:attempt+1,order,...labels,required:[...required],edges:candidate.edges.length});
  if(!labels.ok){required.add(labels.failed.id);recovery={failed:labels.failed.id,edges:candidate.edges};continue;}
  const complete=integrity.verify(candidate);
  if(complete)delete candidate.presentation.deferredLabelPlanning;
  tools.finalize?.(candidate);const audit=auditLayout(m,candidate);tools.onDiagnostic?.({phase:'network-deferred-final',attempt:attempt+1,complete,audit});if(complete&&audit.ok&&integrity.verify(candidate)){candidate.presentation={...candidate.presentation,networkLabelPlanning:{attempt:attempt+1,attemptLimit,fullSourceLabels:true}};return candidate;}
 }
 return null;
}
