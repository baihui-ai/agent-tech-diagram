/** Shared finite candidate policy; callbacks keep layout/rendering and geometry audits independent. */
export async function selectLayout(model,{layoutModel,auditLayout,renderCandidate,onLayout,onAttempt,deadline}={}){
 const bounded=model.composition.maxWidth!==undefined;let layout,audit,rendered;
 for(let attempt=0;attempt<3;attempt++){
  if(attempt>0&&deadline!==undefined&&Date.now()>=deadline)break;
  layout=await layoutModel(model,{attempt,deadline});audit=auditLayout(model,layout);audit.attempt=attempt+1;onLayout?.({layout,audit});
  const trace=bounded?{attempt:attempt+1,layout:structuredClone(audit),status:'layout-rejected'}:undefined;if(trace)onAttempt?.(trace);
  if(!audit.ok){if(audit.findings.some(f=>f.code==='ROUTE_CROSSING')&&attempt<2)continue;break;}
  if(!bounded)break;
  try{rendered=await renderCandidate(model,layout);Object.assign(trace,{status:'selected',width:rendered.width,height:rendered.height});break;}
  catch(error){const code=String(error.message).split(':')[0];Object.assign(trace,{status:code==='WIDTH_BUDGET'?'width-rejected':'render-rejected',error:{code,message:error.message}});if(code==='WIDTH_BUDGET'&&attempt<2)continue;throw error;}
 }
 return {layout,audit,rendered};
}
