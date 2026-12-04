import{bridgeMaskPlanningBox,bridgeMaskTouchesSegment}from './bridge-planning-clearance.mjs';
/** Added work counters describe invocations/visited input units, NOT audit internals or A* expansions. */
export function repairMaskElbow(layout,{audit,original,finalize,deadline,ledger,charge=()=>{}}){
 const live=()=>ledger?.open&&Number.isFinite(deadline)&&Date.now()<deadline;
 if(!live())return null;
 if(!original){charge('maskRepairAuditCalls');original=audit(layout);}
 if(!live()||original.ok)return null;
 const ids=new Set();for(const finding of original.findings){charge('maskRepairFindingChecks');if(finding.code==='BRIDGE_CLEARANCE')ids.add(finding.items[0]);}
 for(const bridge of layout.bridges??[]){charge('maskRepairBridgeChecks');if(!live())return null;if(!ids.has(bridge.id))continue;const r=bridgeMaskPlanningBox(bridge);
 for(const edge of layout.edges){charge('maskRepairEdgeChecks');for(let i=2;i<edge.points.length-1;i++){charge('maskRepairSegmentChecks');if(!live())return null;if(edge.id===bridge.horizontal&&i===bridge.hSegment||edge.id===bridge.vertical&&i===bridge.vSegment)continue;const a=edge.points[i-1],b=edge.points[i],H=a.y===b.y;if(!H&&a.x!==b.x||!bridgeMaskTouchesSegment(a,b,bridge))continue;const values=(H?[r.y-1,r.y+r.height+1]:[r.x-1,r.x+r.width+1]).sort((v,w)=>Math.abs(v-(H?a.y:a.x))-Math.abs(w-(H?a.y:a.x)));
 for(const value of values){if(!live()||ledger.trials>=2)return null;ledger.trials++;charge('maskRepairSelectionRevisions');charge('maskElbowTrialAudits');charge('maskRepairLayoutCloneCalls');const trial=structuredClone(layout);let owner;for(const candidate of trial.edges){charge('maskRepairOwnerChecks');if(candidate.id===edge.id){owner=candidate;break;}}if(!owner||!live())return null;owner.points[i-1][H?'y':'x']=value;owner.points[i][H?'y':'x']=value;charge('maskRepairPointWrites',2);finalize(trial);if(!live())return null;const checked=audit(trial);if(!live())return null;if(checked.ok){ledger.repairs++;charge('maskElbowRepairs');return trial;}
 }}}
 }return null;
}
