import{segmentTouchesRect}from'./route-geometry.mjs';

// Planning obstacle only. For the canonical radius6 cubic with controls10px
// above its baseline, the opaque6px butt stroke lies in x±9,y[-10.5,0].
// Add1px for the approved original route strokes (maximum width1.8px).
// Actual SVG checks still decide visibility, dash phase and real C/Q geometry.
export function bridgeMaskPlanningBox(bridge){
 if(!Number.isFinite(bridge.x)||!Number.isFinite(bridge.y)||bridge.radius!==6)throw Error('CANONICAL_BRIDGE_REQUIRED');
 return{x:bridge.x-10,y:bridge.y-11.5,width:20,height:12.5};
}
export function bridgeMaskTouchesSegment(a,b,bridge){return segmentTouchesRect(a,b,bridgeMaskPlanningBox(bridge));}
