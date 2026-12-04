import{auditActualBridgeFootprints}from'./actual-bridge-footprint.mjs';
import{matchesPaintSourceBinding}from'./paint-source-binding.mjs';
import{extractVerifiedPaintCarriers}from'./verified-paint-carriers.mjs';
import{usesProtectedRoutePaint,protectedRoutePaintPlan}from'./protected-route-paint-policy.mjs';
import{inspectProtectedRoutePaint}from'./protected-route-paint-audit.mjs';
/** No layout calls, geometry injection, artifact-paint classification or cached verdicts. All three stages inspect this invocation's SVG. */
export async function inspectTrustedProtectedPaint(context,svg,trustedSourceModel,{theme}){
 if(!usesProtectedRoutePaint(trustedSourceModel))return{ok:true,findings:[],active:false};
 const verified=await extractVerifiedPaintCarriers(context,svg,trustedSourceModel,{theme});
 if(!matchesPaintSourceBinding(verified?.binding,svg,trustedSourceModel,theme))return{ok:false,findings:[{code:'ACTUAL_PROTECTED_CARRIERS_BINDING',message:'Geometry evidence must bind exact trusted source, current SVG, selected theme and family'}],carrierAudit:verified};
 if(verified?.ok!==true||verified.validated!==true||!Array.isArray(verified.findings)||verified.findings.length)return{ok:false,findings:[...(Array.isArray(verified?.findings)?verified.findings:[]),{code:'ACTUAL_PROTECTED_CARRIERS_UNVERIFIED',message:'Source-bound actual carriers must be independently verified before deriving expected paint'}],carrierAudit:verified};
 let plan;try{plan=protectedRoutePaintPlan(trustedSourceModel,theme,verified);}catch(e){return{ok:false,findings:[{code:'ACTUAL_PROTECTED_CARRIERS_UNVERIFIED',message:e.message}],carrierAudit:verified};}
 const page=await context.newPage();try{await page.setContent('<style>body{margin:0}body>svg{display:block}</style>'+svg);const actual=await page.evaluate(inspectProtectedRoutePaint,plan);return{...actual,active:true,carrierAudit:verified,expectedRows:plan.rows};}finally{await page.close();}
}

/** Mandatory direct actual mask audit for other core families; protected extraction itself mandatorily calls this same gate. */
export async function inspectTrustedBridgeFootprints(context,svg,trustedSourceModel,{theme}){const result=await auditActualBridgeFootprints(context,svg,trustedSourceModel,{theme});if(!matchesPaintSourceBinding(result?.binding,svg,trustedSourceModel,theme))return{ok:false,findings:[{code:'ACTUAL_BRIDGE_UNDERPAINT_BINDING',message:'Actual mask evidence must bind this exact trusted source, current SVG and theme'}],bridgeAudit:result};return result;}
