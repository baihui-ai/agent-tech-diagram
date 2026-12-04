import{isNetworkJointEligible,networkJointSourceBands}from'./network-joint-source-bands.mjs';
import{typography}from'./typography.mjs';
import{relationalGeometry}from'./one-screen-relational.mjs';
import{routeNetworkDeferred}from'./network-deferred-router.mjs';
/** Preserve source security-zone groups and every measured address. Network
 * paths and full labels receive at most twelve existing-budget route attempts. */
export async function oneScreenNetworkLayout(m,measures,tools){
 if(m.type!=='network-topology'||!typography(m).explicit||!m.composition.targetWidth||m.composition.focusDecoration==='ring'||m.nodes.length<12||m.nodes.length>80||m.edges.length>120||m.groups.some(g=>g.parent)||!m.groups.length)return null;
 const{renderSvg}=await import('./svg.mjs'),page=await renderSvg({...m,composition:{...m.composition,showMascot:false}},{width:m.composition.targetWidth-24,height:1,nodes:[],groups:[],edges:[],kind:'graph'},'koala-orange'),bodyLimit=Math.min(940,1081-page.naturalHeight),options=m.nodes.length<=16?{nodeColumns:2,panelColumns:2,gap:96,rowGap:160,pad:24,cardWidth:144,nodeOrder:'source',panelOrder:'source'}:{nodeColumns:2,panelColumns:3,gap:64,rowGap:80,pad:24,cardWidth:144,nodeOrder:'source',panelOrder:'source'},geometry=relationalGeometry(m,measures,tools,options);
 if(isNetworkJointEligible(m)){const joint=networkJointSourceBands(m,measures,tools,{cap:m.composition.targetWidth-24,bodyLimit});if(joint!==undefined)return joint;}
 if(!geometry||geometry.width>m.composition.targetWidth-24||geometry.height>bodyLimit)return null;
 const cap=m.composition.targetWidth-24,dx=(cap-geometry.width)/2;for(const row of[...geometry.nodes,...geometry.groups,...geometry.stations])row.x+=dx;geometry.width=cap;geometry.presentation={...geometry.presentation,strategy:'ppt-network-source-zones-complete-labels',pageOverhead:page.naturalHeight-1,bodyLimit};
 return routeNetworkDeferred(m,geometry,tools);
}
