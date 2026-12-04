import {compactGridLayout} from './compact-layout.mjs';
import {auditLayout} from './quality.mjs';
import {typography,groupHeaderMetrics} from './typography.mjs';
import ELK from 'elkjs/lib/elk.bundled.js';
const elk=new ELK();

function routeScore(l){
 let totalLen=0,maxLen=0,bends=0,over1000=0;
 for(const e of l.edges??[]){
  const pts=e.points??[];let len=0;
  for(let i=1;i<pts.length;i++)len+=Math.hypot(pts[i].x-pts[i-1].x,pts[i].y-pts[i-1].y);
  totalLen+=len;if(len>maxLen)maxLen=len;if(len>1000)over1000++;
  bends+=Math.max(0,pts.length-2);
 }
 return{totalLen,maxLen,bends,over1000,cost:over1000*1200+totalLen+bends*40};
}

/** Bounded alternatives on genuine C4/ER models; source IDs, boundaries and members stay intact. */
export async function oneScreenCardsLayout(m,measures,tools){
 if(!['c4','er'].includes(m.type)||!typography(m).explicit||!m.composition.targetWidth||m.composition.focusDecoration==='ring'||m.nodes.length>80||m.edges.length>120||m.edges.some(e=>e.from===e.to))return null;
 const accepted=[];
 if(m.type==='c4'){const candidate=await c4Layered(m,measures,tools);if(candidate){if(m.edges.length>20||routeScore(candidate).maxLen<=1150)return candidate;accepted.push(candidate);}}
 const choices=m.type==='c4'?[[2,3,'wide'],[3,3,'wide'],[2,3,'degree'],[3,3,'degree'],[2,3,'reverse'],[3,3,'reverse']]:[[2,1],[3,1],[4,1],[1,1],[5,1],[6,1]];
 for(const[preferredColumns,preferredChildColumns,order]of choices){
  let model=m,boxes=measures;if(m.type==='c4'&&tools.measureAtWidth){boxes=new Map(m.nodes.map(n=>{const b=measures.get(n.id),needed=Math.max(b.contentWidth??b.width,...[n.description,n.technology,...n.details??[]].filter(Boolean).map(t=>tools.textWidth(t,typography(m).body)+12));return[n.id,tools.measureAtWidth(n,Math.min(240,needed))];}));if(order==='degree'){const degree=id=>m.edges.filter(e=>e.from===id||e.to===id).length;model={...m,nodes:[...m.nodes].sort((a,b)=>degree(b.id)-degree(a.id))};}if(order==='reverse')model={...m,nodes:[...m.nodes].reverse()};}
  const candidate=compactGridLayout(model,boxes,{...tools,attempt:0,preferredColumns,preferredChildColumns});
  if(!candidate)continue;for(const e of candidate.edges)for(const l of e.labels??[])l.text=l.text.replaceAll('\\n','\n');const audit=auditLayout(m,candidate);tools.onCandidate?.({preferredColumns,preferredChildColumns,order,width:candidate.width,height:candidate.height,audit});
  if(audit.ok){trimBlankFooter(m,candidate);accepted.push({...candidate,presentation:{...candidate.presentation,strategy:'ppt-content-card-grid',sourceType:m.type}});}
  if(m.type!=='c4'&&accepted.some(l=>l.height<760))break;
 }
 if(m.type==='c4'&&accepted.length>1){const fit=accepted.filter(l=>l.height<=900);const pool=fit.length?fit:accepted;return pool.sort((a,b)=>routeScore(a).cost-routeScore(b).cost||a.height-b.height)[0];}
 return accepted.sort((a,b)=>a.height-b.height||a.width*a.height-b.width*b.height)[0]??null;
}

function trimBlankFooter(m,l){
 // Keep every actual node, owned label and route. Only remove unused final row padding.
 const bounds=m.groups.map(g=>l.groups.find(b=>b.id===g.id));
 for(const box of [...bounds].reverse()){const nodes=l.nodes.filter(n=>m.nodes.find(v=>v.id===n.id).group===box.id),children=l.groups.filter(g=>m.groups.find(v=>v.id===g.id)?.parent===box.id),labels=l.edges.flatMap(e=>e.labels??[]).filter(a=>a.group===box.id);const bottom=Math.max(box.y+Math.max(44,groupHeaderMetrics(m)?.height??44),...[...nodes,...children,...labels].map(b=>b.y+b.height))+8;box.height=Math.min(box.height,bottom-box.y);}
 l.height=Math.max(...l.nodes.map(n=>n.y+n.height),...l.groups.map(g=>g.y+g.height),...l.edges.flatMap(e=>[...e.points.map(p=>p.y),...(e.labels??[]).map(b=>b.y+b.height)]))+16;
 l.presentation={...l.presentation,trimmedUnusedFooter:true};
}

async function c4Layered(m,measures,tools){
 if(m.nodes.length>80||m.edges.length>120||m.edges.some(e=>e.from===e.to))return null;
 const {textWidth,linesFor,edgeText,labelSize,measureAtWidth}=tools,head=groupHeaderMetrics(m),cap=Math.min(m.composition.targetWidth,m.composition.maxWidth??m.composition.targetWidth)-24,accepted=[];
 const boxes=new Map(m.nodes.map(n=>{const b=measures.get(n.id),needed=Math.max(b.contentWidth??b.width,...[n.description,n.technology,...n.details??[]].filter(Boolean).map(t=>textWidth(t,typography(m).body)+12));return[n.id,measureAtWidth?measureAtWidth(n,Math.min(240,needed)):b];}));
 for(const [wrap,gap]of [[80,6],[72,6],[64,6],[80,2]]){
  const groupMap=new Map(m.groups.map(g=>[g.id,{id:g.id,children:[],labels:[{text:g.label,width:textWidth(g.label,head.font,650),height:head.capHeight}],layoutOptions:{'elk.padding':`[top=${head.height+2},left=12,bottom=12,right=12]`,'elk.nodeSize.constraints':'MINIMUM_SIZE','elk.nodeSize.minimum':`(${textWidth(g.label,head.font,650)+40},80)`}}])),children=[];
  for(const g of m.groups)(g.parent?groupMap.get(g.parent).children:children).push(groupMap.get(g.id));
  for(const n of m.nodes){const b=boxes.get(n.id);(n.group?groupMap.get(n.group).children:children).push({id:n.id,width:b.width,height:b.height});}
  const graph={id:'@root',layoutOptions:{'elk.algorithm':'layered','elk.direction':'RIGHT','elk.hierarchyHandling':'INCLUDE_CHILDREN','elk.edgeRouting':'ORTHOGONAL','elk.spacing.nodeNode':String(gap),'elk.layered.spacing.nodeNodeBetweenLayers':String(gap+12),'elk.spacing.edgeNode':'10','elk.spacing.edgeEdge':'10','elk.padding':'[top=16,left=16,bottom=16,right=16]','elk.randomSeed':'1'},children,edges:m.edges.map(e=>{const text=edgeText(e,m),ls=text?linesFor(text,Math.max(wrap,...(text.match(/[A-Za-z0-9_:/.-]+/g)??[]).map(v=>textWidth(v,labelSize))),labelSize):[];return{id:e.id,sources:[e.from],targets:[e.to],labels:ls.length?[{text:ls.join('\n'),width:Math.max(...ls.map(t=>textWidth(t,labelSize)))+11,height:ls.length*(labelSize+typography(m).edgeGap)+6,layoutOptions:{'elk.edgeLabels.inline':'true'}}]:[]};})};
  const output=await elk.layout(graph),nodes=[],groups=[],edges=[];
  function visit(p,ox=0,oy=0){for(const item of p.children??[]){const x=ox+item.x,y=oy+item.y;if(groupMap.has(item.id)){groups.push({id:item.id,x,y,width:item.width,height:item.height});visit(item,x,y);}else nodes.push({...boxes.get(item.id),x,y});}for(const e of p.edges??[]){const part=e.sections?.[0];if(!part)continue;const origin=groups.find(g=>g.id===e.container)??{x:ox,y:oy};edges.push({id:e.id,points:[part.startPoint,...part.bendPoints??[],part.endPoint].map(v=>({x:v.x+origin.x,y:v.y+origin.y})),labels:(e.labels??[]).map(l=>({...l,x:l.x+origin.x,y:l.y+origin.y}))});}}
  visit(output);const candidate={width:output.width,height:output.height,nodes,groups,edges,kind:'graph',presentation:{strategy:'ppt-c4-layered',actualDirection:'RIGHT',sourceDirection:m.composition.direction,fontProfile:typography(m).profile,sourceScale:1,labelWrapWidth:wrap,spacing:gap}};
  const audit=auditLayout(m,candidate);tools.onCandidate?.({strategy:'layered',wrap,gap,width:candidate.width,height:candidate.height,audit});if(audit.ok&&candidate.width<=cap){shortenC4BackEdges(m,candidate);trimBlankFooter(m,candidate);accepted.push(candidate);if(candidate.height<900)break;}
 }
 return accepted.sort((a,b)=>a.height-b.height||a.width*a.height-b.width*b.height)[0]??null;
}

function shortenC4BackEdges(m,l){
 const nodeMap=new Map(l.nodes.map(n=>[n.id,n]));
 const pathLen=pts=>pts.slice(1).reduce((s,p,i)=>s+Math.hypot(p.x-pts[i].x,p.y-pts[i].y),0);
 for(const edge of l.edges){
  const curLen=pathLen(edge.points);if(curLen<=1000)continue;
  const spec=m.edges.find(e=>e.id===edge.id),src=nodeMap.get(spec?.from),dst=nodeMap.get(spec?.to);
  if(!src||!dst||src.x<=dst.x+dst.width)continue;
  const lbl=edge.labels?.[0];
  const proposals=[];
  const dstBottom=dst.y+dst.height;
  for(const sf of [0.55,0.7,0.4,0.82]){
   const sy=src.y+src.height*sf;
   if(sy>dstBottom+12){
    for(const df of [0.75,0.5,0.85,0.6]){
     const tx=dst.x+dst.width*df;
     proposals.push([{x:src.x,y:sy},{x:tx,y:sy},{x:tx,y:dstBottom}]);
    }
   }
  }
  const belowY=Math.max(src.y+src.height,...l.groups.map(g=>g.y+g.height))+16;
  for(const df of [0.75,0.5]){
   const sx=src.x+src.width*0.25,tx=dst.x+dst.width*df;
   proposals.push([{x:sx,y:src.y+src.height},{x:sx,y:belowY},{x:tx,y:belowY},{x:tx,y:dstBottom}]);
  }
  let best=null,bestLen=curLen-150;
  for(const pts of proposals){
   const len=pathLen(pts);if(len>=bestLen)continue;
   const hSeg=pts.length===3?[pts[0],pts[1]]:[pts[1],pts[2]];
   const loX=Math.min(hSeg[0].x,hSeg[1].x),hiX=Math.max(hSeg[0].x,hSeg[1].x),hy=hSeg[0].y;
   const labelSlots=lbl?[0.5,0.35,0.65,0.22,0.78].flatMap(f=>[{...lbl,x:loX+(hiX-loX)*f-lbl.width/2,y:hy-lbl.height/2},{...lbl,x:loX+(hiX-loX)*f-lbl.width/2,y:hy-lbl.height-4},{...lbl,x:loX+(hiX-loX)*f-lbl.width/2,y:hy+4}]):[null];
   for(const nextLbl of labelSlots){
    const nextEdge={...edge,points:pts,labels:nextLbl?[nextLbl]:[]};
    const trial={...l,edges:l.edges.map(e=>e.id===edge.id?nextEdge:e)};
    trial.height=Math.max(l.height,...pts.map(p=>p.y+16),...(nextLbl?[nextLbl.y+nextLbl.height+16]:[]));
    if(auditLayout(m,trial).ok){best={edge:nextEdge,height:trial.height};bestLen=len;break;}
   }
  }
  if(best){
   edge.points=best.edge.points;
   edge.labels=best.edge.labels;
   l.height=best.height;
  }
 }
}
