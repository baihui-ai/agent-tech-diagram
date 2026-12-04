import {typography,groupHeaderMetrics} from './typography.mjs';
import {auditLayout} from './quality.mjs';

/** Finite root-domain packing; command/result pairs stay together without invented edges. */
export function oneScreenEventsLayout(m,measures,{textWidth,measureAtWidth,onDiagnostic}={}){
 const type=typography(m);
 if(m.type!=='event-storming'||!type.explicit||!m.composition.targetWidth||!measureAtWidth||m.edges.length||m.nodes.length>200||m.groups.length>50||m.nodes.some(n=>!n.group))return null;
 const roots=m.groups.filter(g=>!g.parent),header=groupHeaderMetrics(m),cap=Math.min(m.composition.targetWidth,m.composition.maxWidth??m.composition.targetWidth)-24;
 if(!roots.length)return null;
 const minima=new Map(m.nodes.map(n=>[n.id,measureAtWidth(n,1)]));
 const panelMinimum=g=>Math.max(textWidth(g.label+(g.assumption?' · 假设':''),header.font,650)+36,24,...m.nodes.filter(n=>n.group===g.id&&n.kind!=='event').map(n=>[n,...(n.pair??[]).map(id=>m.nodes.find(v=>v.id===id))].reduce((sum,v)=>sum+(minima.get(v?.id)?.width??Infinity),0)+(n.pair?.length??0)*12+24),...m.groups.filter(v=>v.parent===g.id).map(v=>panelMinimum(v)+24));
 const minWidths=new Map(roots.map(g=>[g.id,panelMinimum(g)]));
 const options=m.composition.eventColumns!==undefined?[m.composition.eventColumns]:[6,5,4,3,2,1],candidates=[];
 for(const columns of options)for(const packing of ['source','balanced']){if(!Number.isInteger(columns)||columns<1||columns>(m.composition.eventColumns!==undefined?4:6))continue;const gap=16,margin=12;
  if((cap-2*margin-gap*(columns-1))/columns<100)continue;
  const nodes=[],groups=[],seen=new Set();let failed=false;
  function panel(group,x,y,available){const startN=nodes.length,startG=groups.length,pad=12,pairGap=12,bodyY=y+header.height;let cursor=bodyY,right=x+textWidth(group.label+(group.assumption?' · 假设':''),header.font,650)+36;const localRows=[],childBlocks=[];
   const box={id:group.id,x,y,width:available,height:0};groups.push(box);
   if(textWidth(group.label+(group.assumption?' · 假设':''),header.font,650)+36>available){failed=true;return box;}
   for(const command of m.nodes.filter(n=>n.group===group.id&&n.kind!=='event')){
    const events=(command.pair??[]).map(id=>m.nodes.find(n=>n.id===id));if(events.some(n=>!n||n.group!==group.id||n.kind!=='event')){failed=true;return box;}
    const rowNodes=[command,...events],slots=rowNodes.length,rowMin=rowNodes.reduce((sum,n)=>sum+minima.get(n.id).width,0),surplus=(available-2*pad-pairGap*(slots-1)-rowMin)/slots;
    if(surplus<-.01){failed=true;return box;}
    const fit=n=>{const original=measures.get(n.id),texts=[n.description,n.technology,n.address,...n.details??[]].filter(Boolean),needed=Math.max(original.contentWidth??original.width,...texts.map(t=>textWidth(t,type.body)+2*type.paddingX));return measureAtWidth(n,Math.min(minima.get(n.id).width+Math.max(0,surplus),needed));};
    const a=fit(command),bs=events.map(fit),rightWidth=bs.reduce((sum,b)=>sum+b.width,0);
    if(a.width+rightWidth+events.length*pairGap>available-2*pad+.01){failed=true;return box;}
    if(seen.has(command.id)){failed=true;return box;}seen.add(command.id);const rowStart=nodes.length;nodes.push({...a,x:x+pad,y:cursor});let ex=x+pad+a.width+pairGap;
    for(const b of bs){if(seen.has(b.id)){failed=true;return box;}seen.add(b.id);nodes.push({...b,x:ex,y:cursor});ex+=b.width+pairGap;}
    right=Math.max(right,ex-pairGap+pad);localRows.push({nodes:nodes.slice(rowStart),width:a.width+rightWidth+events.length*pairGap});
    cursor+=Math.max(a.height,...bs.map(b=>b.height))+8;
   }
   for(const child of m.groups.filter(g=>g.parent===group.id)){const ni=nodes.length,gi=groups.length,b=panel(child,x+pad,cursor,available-2*pad);childBlocks.push({box:b,nodes:nodes.slice(ni),groups:groups.slice(gi)});cursor=b.y+b.height+8;right=Math.max(right,b.x+b.width+pad);}
   box.height=Math.max(header.height+16,cursor-y+4);box.width=right-x;for(const row of localRows){const dx=(box.width-2*pad-row.width)/2;for(const n of row.nodes)n.x+=dx;}for(const child of childBlocks){const dx=(box.width-2*pad-child.box.width)/2;for(const n of child.nodes)n.x+=dx;for(const g of child.groups)g.x+=dx;}if(nodes.length===startN&&groups.length===startG+1)box.height=header.height+16;return box;
  }
  let y=16,width=0;const rowColumns=[],packedRows=[];
  let rows=[];
  if(packing==='source'){for(let i=0;i<roots.length;i+=columns)rows.push(roots.slice(i,i+columns));}
  else{
   const bins=Array.from({length:Math.ceil(roots.length/columns)},()=>({groups:[],width:0}));
   for(const g of [...roots].sort((a,b)=>minWidths.get(b.id)-minWidths.get(a.id)||roots.indexOf(a)-roots.indexOf(b))){const bin=bins.filter(b=>b.groups.length<columns).sort((a,b)=>a.width-b.width||a.groups.length-b.groups.length)[0];bin.groups.push(g);bin.width+=minWidths.get(g.id)+gap;}
   rows=bins.map(b=>b.groups.sort((a,b)=>roots.indexOf(a)-roots.indexOf(b)));
  }
  for(const [rowIndex,row] of rows.entries()){const boxes=[],sum=row.reduce((v,g)=>v+minWidths.get(g.id),0),surplus=(cap-2*margin-gap*(row.length-1)-sum)/row.length;if(surplus<-.01){failed=true;break;}let x=margin;
   for(const g of row){const pw=minWidths.get(g.id)+Math.max(0,surplus),ni=nodes.length,gi=groups.length,b=panel(g,x,y,pw);boxes.push(b);packedRows.push({row:rowIndex,box:b,nodes:nodes.slice(ni),groups:groups.slice(gi)});x+=pw+gap;}
   y+=Math.max(...boxes.map(b=>b.height))+gap;width=Math.max(width,2*margin+boxes.reduce((sum,b)=>sum+b.width,0)+gap*(boxes.length-1));rowColumns.push(row.length);
  }
  for(const [rowIndex] of rows.entries()){const blocks=packedRows.filter(b=>b.row===rowIndex),used=blocks.reduce((sum,b)=>sum+b.box.width,0)+gap*Math.max(0,blocks.length-1);let x=(width-used)/2;for(const block of blocks){const dx=x-block.box.x;for(const n of block.nodes)n.x+=dx;for(const g of block.groups)g.x+=dx;x+=block.box.width+gap;}}
  const layout={width,height:y-gap+16,nodes,groups,edges:[],kind:'events',presentation:{strategy:'ppt-event-domain-grid',actualDirection:'ROW_MAJOR',sourceDirection:m.composition.direction,fontProfile:type.profile,sourceScale:1,columns,packing,domainOrder:rows.map(row=>row.map(g=>g.id)),rowColumns,commandResultPairs:m.nodes.filter(n=>n.kind!=='event').length}};
  const audit=failed||seen.size!==m.nodes.length||width>cap+.01?null:auditLayout(m,layout);onDiagnostic?.({columns,width,height:layout.height,failed,covered:seen.size,audit});
  if(audit?.ok)candidates.push(layout);
 }
 return candidates.sort((a,b)=>a.height-b.height||a.width*a.height-b.width*b.height)[0]??null;
}
