import{repairMaskElbow}from'./bridge-mask-elbow-repair.mjs';
import{groupHeaderMetrics}from'./typography.mjs';
import{segmentTouchesRect}from'./route-geometry.mjs';
// Scope is owned by exactly one deferred controller, never by source-model identity.
// Internal type selector is NOT repair authority: a live private controller scope is still required.
export function isMaskRepairType(m){return ['c4','usecase'].includes(m.type)&&m.composition.fontProfile==='ppt-readable';}
const repairScopes=new WeakMap(),approvedMaskPointRepairs=new WeakMap(),pointRepairCommitScopes=new WeakMap();
export function beginMaskRepairLifecycle(tools){const copy={...tools};repairScopes.set(copy,{open:true,trials:0,repairs:0,work:{},deadline:Infinity,budget:null});return copy;}
export function bindMaskRepairLifecycle(parent,copy){const scope=repairScopes.get(parent);if(scope)repairScopes.set(copy,scope);return copy;}
export function endMaskRepairLifecycle(tools){const scope=repairScopes.get(tools);if(scope)scope.open=false;return scope?{trials:scope.trials,repairs:scope.repairs,work:{...scope.work},open:scope.open}:null;}
export function maskRepairLifecycleStats(tools){const scope=repairScopes.get(tools);return scope?{trials:scope.trials,repairs:scope.repairs,work:{...scope.work},open:scope.open}:null;}
function repairWork(scope,key,n=1){if(!scope)return;scope.work[key]=(scope.work[key]??0)+n;if(scope.budget)scope.budget[key]=(scope.budget[key]??0)+n;}
function live(scope){return scope?.open&&Number.isFinite(scope.deadline)&&Date.now()<scope.deadline;}
export function beginMaskPointRepairCommit(trial,tools){const scope=repairScopes.get(tools);if(live(scope))pointRepairCommitScopes.set(trial,scope);}
export function consumeApprovedMaskPointRepairs(trial){const receipt=approvedMaskPointRepairs.get(trial);approvedMaskPointRepairs.delete(trial);pointRepairCommitScopes.delete(trial);return receipt&&live(receipt.scope)?receipt.repairs:undefined;}
// Resolve every owner and copy every point before writing any live route. Expiry is atomic.
export function commitApprovedMaskPointRepairs(trial,layout,edge){const receipt=approvedMaskPointRepairs.get(trial);approvedMaskPointRepairs.delete(trial);pointRepairCommitScopes.delete(trial);if(!receipt)return true;const{scope,repairs}=receipt;if(!live(scope))return false;const prepared=[];for(const repair of repairs){let owner;if(repair.id===edge.id)owner=edge;else for(const old of layout.edges){repairWork(scope,'maskRepairCommitOwnerChecks');if(old.id===repair.id){owner=old;break;}}if(!owner)return false;const points=[];for(const point of repair.points){repairWork(scope,'maskRepairCommitPointCopies');points.push({...point});}prepared.push({owner,points});}if(!live(scope))return false;for(const row of prepared)row.owner.points=row.points;return true;}
import{connectionBounds,insideSharedNode}from'./shared-node-crossing.mjs';
import{auditLayout}from'./quality.mjs';
import {bridgeAwarePath} from'./one-screen-gantt-router.mjs';

/** Opt-in path search; ordinary strict geometry/real-SVG checks remain authoritative. */
export function contactRouteBackend(m,tools){
 if(m.composition.crossings!=='bridge')return undefined;
 const localLimit=tools.localLimit===undefined?64000:tools.localLimit;if(!Number.isSafeInteger(localLimit)||localLimit<=0||localLimit>64000)throw Error('LAYOUT_ROUTER_LOCAL_LIMIT: internal localLimit must be a positive safe integer <=64000');
 const rawSearch=tools.routeSearchOptions??{};if(typeof rawSearch!=='object'||Array.isArray(rawSearch)||![Object.prototype,null].includes(Object.getPrototypeOf(rawSearch))||Reflect.ownKeys(rawSearch).some(key=>!['heuristicWeight','parallelClearance','crossingCost'].includes(key)))throw Error('LAYOUT_ROUTER_SEARCH_OPTIONS: only heuristicWeight/parallelClearance/crossingCost are allowed');const search=Object.freeze({...rawSearch});
 const candidates=new WeakMap(),backendDeadline=Math.min(Date.now()+15000,tools.searchControl?.deadline??tools.deadline??Infinity);
 return(start,end,options)=>{
  let state=candidates.get(options.oldEdges);
  if(!state){state={length:-1,deadline:Math.min(Date.now()+8000,backendDeadline),bridges:[]};candidates.set(options.oldEdges,state);}
  if(state.length!==options.oldEdges.length){const old={width:options.width,height:options.height,nodes:[...options.nodeMap.values()],groups:options.groups??[],edges:structuredClone(options.oldEdges),kind:'graph'};tools.finalize?.(old);state={...state,length:options.oldEdges.length,bridges:old.bridges??[]};candidates.set(options.oldEdges,state);}
  options.budget.deadline=state.deadline;const repairScope=repairScopes.get(tools);if(repairScope?.open){repairScope.deadline=state.deadline;repairScope.budget=options.budget;}options.budget.localLimit=Math.min(localLimit,options.budget.limit);
  const direction=(p,n)=>n&&p.x>=n.x-1&&p.x<=n.x+n.width+1&&(p.y<n.y||p.y>n.y+n.height)?'V':'H';
  // Port reservations constrain search paths; they are planning hints, not
  // visible geometry. The full 42px protected header band matches auditLayout.
  // Bridge isolation still checks real obstacles/old edges
  // here and the independent complete geometry and actual SVG audits below.
  return bridgeAwarePath(start,end,{...options,sharedPointAllowed:m.composition.fontProfile==='ppt-readable'?(peer,p)=>insideSharedNode(m,{nodes:[...options.nodeMap.values()]},options.currentEdge,options.sourceEdges.get(peer),p):undefined,allowSharedBridges:true,protectActualMask:m.composition.fontProfile==='ppt-readable',maskHistoryAware:!['class','er','c4','activity'].includes(m.type)&&!(m.type==='usecase'&&isMaskRepairType(m)),maskPrefixAware:m.type!=='gantt',goalJumps:tools.goalJumps??false,nodeMap:new Map([...options.nodeMap].map(([id,box])=>[id,connectionBounds(m,m.nodes.find(n=>n.id===id),box)])),...(m.nodes.length>=20?{heuristicWeight:2,parallelClearance:12,crossingCost:16}:{}),...search,bridgeObstacles:[...options.obstacles,...(options.groups??[]).map(g=>({x:g.x,y:g.y,width:g.width,height:42}))],obstacles:[...options.obstacles,...(tools.reservePorts===false?[]:reservePortSpace(options,start,end))],oldBridges:state.bridges,initialDirection:direction(start,options.nodeMap.get(options.currentEdge.from)),finalDirection:direction(end,options.nodeMap.get(options.currentEdge.to))});
 };
}


/** Return repair hints only; no finding is suppressed or treated as an accepted route. */
export function validateRouteCandidate(m,trial,tools){
 for(const edge of trial.edges)for(const label of edge.labels??[])label.text=label.text.replaceAll('\\n','\n');
 tools.finalize?.(trial);
 const scoped={...m,edges:m.edges.filter(e=>trial.edges.some(r=>r.id===e.id))},inspect=l=>{const active=pointRepairCommitScopes.get(trial);repairWork(active,'maskRepairAuditCalls');repairWork(active,'maskRepairAuditInputNodes',l.nodes.length);repairWork(active,'maskRepairAuditInputGroups',l.groups.length);repairWork(active,'maskRepairAuditInputEdges',l.edges.length);repairWork(active,'maskRepairAuditInputSegments',l.edges.reduce((n,e)=>n+Math.max(0,e.points.length-1),0));const checked=auditLayout(scoped,l);if(isMaskRepairType(m)){const head=groupHeaderMetrics(m);for(const e of l.edges)for(const g of l.groups){repairWork(active,'maskRepairHeaderPairs');const source=m.groups.find(v=>{repairWork(active,'maskRepairGroupMemberChecks');return v.id===g.id;}),r={x:g.x+head.textX-3,y:g.y+head.boundsTop-3,width:tools.textWidth(source.label+(source.assumption?' · 假设':''),head.font,650)+6,height:head.boundsHeight+6};if(e.points.slice(1).some((b,i)=>(repairWork(active,'maskRepairHeaderSegmentChecks'),segmentTouchesRect(e.points[i],b,r))))checked.findings.push({code:'ROUTE_HEADER',items:[e.id,g.id]});}checked.ok=checked.findings.length===0;}return checked;};let audit=inspect(trial);const context=pointRepairCommitScopes.get(trial);if(isMaskRepairType(m)&&m.composition.crossings==='bridge'&&!audit.ok&&live(context)){const repaired=repairMaskElbow(trial,{audit:inspect,original:audit,finalize:l=>{repairWork(context,'maskRepairFinalizeCalls');tools.finalize?.(l);},deadline:context.deadline,ledger:context,charge:(key,n=1)=>repairWork(context,key,n)});if(repaired&&live(context)){const changed=[];for(const e of repaired.edges){let before;for(const prior of trial.edges){repairWork(context,'maskRepairChangedOwnerChecks');if(prior.id===e.id){before=prior;break;}}if(!before)return{ok:false,findings:[{code:'MASK_REPAIR_OWNER',items:[e.id]}],avoidObstacles:[]};repairWork(context,'maskRepairComparedPointInputCount',e.points.length+before.points.length);repairWork(context,'maskRepairPointSerializationCalls',2);if(JSON.stringify(e.points)!==JSON.stringify(before.points)){repairWork(context,'maskRepairReceiptPointCopies',e.points.length);repairWork(context,'maskRepairReceiptCloneCalls');changed.push({id:e.id,points:structuredClone(e.points)});}}if(changed.length&&live(context)){Object.assign(trial,repaired);audit=inspect(trial);if(audit.ok&&live(context)){approvedMaskPointRepairs.set(trial,{repairs:changed,scope:context});tools.onDiagnostic?.({phase:'mask-elbow-repaired',edges:changed.map(e=>e.id),maskElbowTrialAudits:context.trials,maskElbowRepairs:context.repairs,repairWork:{...context.work}});}else if(audit.ok)audit={ok:false,findings:[{code:'MASK_REPAIR_DEADLINE',items:[]} ]};}}}const avoidObstacles=[];
 for(const finding of audit.findings){
  if(finding.code==='BRIDGE_CLEARANCE'){const bridge=trial.bridges?.find(b=>b.id===finding.items[0]);if(bridge)avoidObstacles.push({x:bridge.x-14,y:bridge.y-14,width:28,height:28});}
  if(finding.code==='ROUTE_AMBIGUOUS_JOIN'&&finding.contact){const{from:a,to:b}=finding.contact;avoidObstacles.push({x:Math.min(a.x,b.x)-3,y:Math.min(a.y,b.y)-3,width:Math.abs(a.x-b.x)+6,height:Math.abs(a.y-b.y)+6});}
 }
 return{...audit,avoidObstacles};
}


// Keep earlier paths away from ports that later independent relations may need.
// In tight lanes the reservation contracts to the actual available clearance.
function reservePortSpace(options,start,end){
 const nodes=[...options.nodeMap.values()],out=[],overlap=(a,b,key,size)=>a[key]<b[key]+b[size]&&a[key]+a[size]>b[key],near=(p,n)=>p.x>=n.x-20&&p.x<=n.x+n.width+20&&p.y>=n.y-20&&p.y<=n.y+n.height+20;
 for(const n of nodes){
  const gaps={L:Infinity,R:Infinity,T:Infinity,B:Infinity};
  for(const other of nodes){if(n.id===other.id)continue;if(overlap(n,other,'y','height')){if(other.x+other.width<=n.x)gaps.L=Math.min(gaps.L,n.x-other.x-other.width);if(n.x+n.width<=other.x)gaps.R=Math.min(gaps.R,other.x-n.x-n.width);}if(overlap(n,other,'x','width')){if(other.y+other.height<=n.y)gaps.T=Math.min(gaps.T,n.y-other.y-other.height);if(n.y+n.height<=other.y)gaps.B=Math.min(gaps.B,other.y-n.y-n.height);}}
  const distance=side=>Math.min(16,Math.max(4,(gaps[side]-8)/2)),x=n.x-distance('L'),y=n.y-distance('T'),right=n.x+n.width+distance('R'),bottom=n.y+n.height+distance('B'),p=n.id===options.currentEdge.from&&near(start,n)?start:n.id===options.currentEdge.to&&near(end,n)?end:null;
  if(!p){out.push({x,y,width:right-x,height:bottom-y});continue;}
  if(p.x<n.x||p.x>n.x+n.width){
   if(p.y-6>y)out.push({x,y,width:right-x,height:p.y-6-y});if(bottom>p.y+6)out.push({x,y:p.y+6,width:right-x,height:bottom-p.y-6});
   if(p.x<n.x)out.push({x:n.x+n.width+4,y,width:Math.max(0,right-n.x-n.width-4),height:bottom-y});else out.push({x,y,width:Math.max(0,n.x-4-x),height:bottom-y});
  }else{
   if(p.x-6>x)out.push({x,y,width:p.x-6-x,height:bottom-y});if(right>p.x+6)out.push({x:p.x+6,y,width:right-p.x-6,height:bottom-y});
   if(p.y<n.y)out.push({x,y:n.y+n.height+4,width:right-x,height:Math.max(0,bottom-n.y-n.height-4)});else out.push({x,y,width:right-x,height:Math.max(0,n.y-4-y)});
  }
 }
 return out.filter(r=>r.width>0&&r.height>0);
}
