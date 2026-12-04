import {typography,groupHeaderMetrics} from './typography.mjs';
import {auditLayout} from './quality.mjs';

/** Source periods stay as columns; parallel initiatives share a cell without inventing order. */
function roadmapCandidate(m,measures,{measureAtWidth,textWidth,widthCap,singleColumnOnly=false}={}){
 const type=typography(m);if(m.type!=='roadmap'||!type.explicit||!m.composition.targetWidth||!measureAtWidth||m.edges.length||!m.periods?.length||m.periods.length>12||m.groups.some(g=>g.parent)||m.groups.length&&m.nodes.some(n=>!n.group))return null;
 const pageCap=Math.min(m.composition.targetWidth,m.composition.maxWidth??m.composition.targetWidth)-24,margin=16,gap=8,pad=6,head=groupHeaderMetrics(m),naturalColumn=Math.max(160,...m.periods.map(p=>textWidth(p,type.edge)+24),...m.nodes.map(n=>Math.min(320,measures.get(n.id).contentWidth??measures.get(n.id).width)+2*pad)),cap=m.nodes.length<=8?Math.min(pageCap,Math.max(2*margin+naturalColumn*m.periods.length,...m.groups.map(g=>textWidth(g.label+(g.assumption?' · 假设':''),head.font,650)+36+2*margin))):Math.min(pageCap,widthCap??pageCap),plotX=margin,columnWidth=(cap-2*margin)/m.periods.length;
 if(columnWidth<100)return null;
 const lanes=m.groups.length?m.groups:[{id:null,label:null}],nodes=[],groups=[],ticks=m.periods.map((text,i)=>({x:plotX+i*columnWidth,labelX:plotX+(i+.5)*columnWidth,text,anchor:'middle',y:22,lineTop:32}));let y=38;
 for(const g of lanes){const cells=m.periods.map(period=>m.nodes.filter(n=>(!m.groups.length||n.group===g.id)&&n.period===period)),cellPlans=[];let bodyHeight=0;
  for(const [period,items]of cells.entries()){
   let best;for(const columns of (singleColumnOnly?[1]:[2,1])){if(columns>items.length&&items.length)continue;const slot=(columnWidth-2*pad-(columns-1)*gap)/columns,boxes=items.map(n=>({n,b:measureAtWidth(n,Math.min(slot,measures.get(n.id).width))})),required=Array.from({length:columns},(_,c)=>Math.max(0,...boxes.filter((_,i)=>i%columns===c).map(v=>v.b.width))),used=required.reduce((sum,w)=>sum+w,0)+(columns-1)*gap;if(used>columnWidth-2*pad+.001)continue;const slots=required.map(w=>w+(columnWidth-2*pad-used)/columns);
    const rows=[];let cursor=0;for(let i=0;i<boxes.length;i+=columns){const row=boxes.slice(i,i+columns),height=Math.max(...row.map(v=>v.b.height));rows.push({boxes:row,y:cursor,height});cursor+=height+gap;}const candidate={columns,slots,rows,height:Math.max(0,cursor-gap)};if(!best||candidate.height<best.height)best=candidate;
   }
   if(!best)return null;cellPlans.push({...best,period});bodyHeight=Math.max(bodyHeight,best.height);
  }
  const top=y+(g.id?head.height:0)+pad,height=(g.id?head.height:0)+bodyHeight+2*pad;
  if(g.id){if(textWidth(g.label+(g.assumption?' · 假设':''),head.font,650)+36>cap-2*margin)return null;groups.push({id:g.id,x:margin,y,width:cap-2*margin,height});}
  for(const cell of cellPlans)for(const row of cell.rows)for(const [column,v]of row.boxes.entries()){const x=plotX+cell.period*columnWidth+pad+(row.boxes.length===1?(columnWidth-2*pad-v.b.width)/2:cell.slots.slice(0,column).reduce((sum,w)=>sum+w,0)+column*gap+(cell.slots[column]-v.b.width)/2);nodes.push({...v.b,x,y:top+row.y+(row.height-v.b.height)/2});}
  y+=height+12;
 }
 for(const tick of ticks)tick.lineBottom=y-12;
 const layout={width:cap,height:y+4,nodes,groups,edges:[],ticks,kind:'roadmap',presentation:{strategy:'ppt-period-lane-cells',actualDirection:'TIME_RIGHT_ROWS_DOWN',sourceDirection:m.composition.direction,fontProfile:type.profile,sourceScale:1,periods:[...m.periods],cellPacking:'independent initiatives in the same supplied period; no new precedence'}};
 return auditLayout(m,layout).ok?layout:null;
}


export function oneScreenRoadmapLayout(m,measures,tools={}){
 const cap=Math.min(m.composition.targetWidth,m.composition.maxWidth??m.composition.targetWidth)-24;
 if(m.nodes.length<=8)return roadmapCandidate(m,measures,{...tools,singleColumnOnly:true})??roadmapCandidate(m,measures,tools);
 let fallback;
 // Prefer consistent single-column stacking inside period cells and balanced side
 // margins; fall back to 2-column cell packing only when vertical budget requires it.
 for(const singleColumnOnly of [true,false])for(const reserve of [240,256,272,288,320,0]){const l=roadmapCandidate(m,measures,{...tools,widthCap:cap-reserve,singleColumnOnly});if(!l)continue;if(!fallback||l.height<fallback.height)fallback=l;if(l.height<=900)return l;}
 return fallback??null;
}
