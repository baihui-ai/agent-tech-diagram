import{groupHeaderMetrics,typography}from'./typography.mjs';
import{auditEdgeLabelAttachment}from'./edge-label-audit.mjs';
import{maxTokenWidth,wrapCjkSync}from'./cjk-wrap.mjs';
const hit=(a,b,p=0)=>a.x-p<b.x+b.width&&a.x+a.width+p>b.x&&a.y-p<b.y+b.height&&a.y+a.height+p>b.y;
const inflate=(r,p)=>({x:r.x-p,y:r.y-p,width:r.width+2*p,height:r.height+2*p});
const strips=points=>points.slice(1).map((p,i)=>inflate({x:Math.min(p.x,points[i].x),y:Math.min(p.y,points[i].y),width:Math.abs(p.x-points[i].x),height:Math.abs(p.y-points[i].y)},3));
/** Full original labels, attached to their own real carrier; no alias/index or omitted text. */
export function placeRelationalLabels(m,l,tools,{deadline=Date.now()+30000,wrapWidth=220}={}){
 if(!Number.isFinite(wrapWidth)||(wrapWidth!==220&&(wrapWidth<48||wrapWidth>80)))throw new TypeError('Internal label wrapWidth must be 48..80 or default220');
 const allowTightPad=['state','context-map'].includes(m.type);
 const first=placeRelationalLabelsPass(m,l,tools,{deadline,wrapWidth,extraKeyPad:true,maxAttempts:allowTightPad&&l.edges.length>=36?8000:20000});
 if(first.ok||!allowTightPad||Date.now()>=deadline)return first;
 return placeRelationalLabelsPass(m,l,tools,{deadline,wrapWidth,extraKeyPad:false,maxAttempts:20000});
}
function placeRelationalLabelsPass(m,l,tools,{deadline,wrapWidth,extraKeyPad,maxAttempts}){
 const contextFit=tools.contextLabelFit, dense=contextFit==='dense', t=typography(m),head=groupHeaderMetrics(m),fixed=[...l.nodes.map(n=>inflate(n,4)),...l.groups.map(g=>({x:g.x+head.textX-6,y:g.y+head.boundsTop-6,width:tools.textWidth(m.groups.find(v=>v.id===g.id).label,head.font,650)+12,height:head.boundsHeight+12}))],placed=l.edges.flatMap(e=>(e.labels??[]).map(r=>inflate(r,3))),pending=[];
 for(const e of l.edges){if(e.labels?.length)continue;const original=m.edges.find(v=>v.id===e.id),text=tools.edgeText(original,m);if(!text)continue;const choices=[],repairChoices=[],seen=new Set();
  const other=l.edges.filter(v=>v.id!==e.id).flatMap(v=>strips(v.points).map(r=>({...r,owner:v.id}))),profiles=new Set();
  const routeLen=e.points.slice(1).reduce((s,p,i)=>s+Math.hypot(p.x-e.points[i].x,p.y-e.points[i].y),0);
  const edgeHasKey=m.type==='c4'||m.type==='flowchart'||(['state','context-map'].includes(m.type)&&(routeLen>300||(l.convergences??[]).some(c=>c.owners.includes(e.id))));
  const labelPad=edgeHasKey?(extraKeyPad||m.type==='c4'||m.type==='flowchart'?11:10):8;
  const measure=(widthHint,wordSegment=true)=>{const lines=contextFit?wrapContextRelation(text,widthHint,tools,t.edge,wordSegment,dense):tools.linesFor(text,maxTokenWidth(text,s=>tools.textWidth(s,t.edge),{hint:widthHint}),t.edge),width=Math.max(...lines.map(s=>tools.textWidth(s,t.edge)))+labelPad,height=lines.length*(t.edge+t.edgeGap)+6;if(dense){const key=lines.join('\n');if(profiles.has(key))return;profiles.add(key);}
  const candidate=(x,y)=>{const box={x,y,width,height,text:lines.join('\n'),size:t.edge},key=[x.toFixed(3),y.toFixed(3),width,height].join('|');if(seen.has(key)||x<4||y<4||x+width>l.width-4||y+height>l.height-4||[...fixed,...placed].some(r=>hit(box,r,3)))return;const trial={...l,edges:dense?[{...e,labels:[box]}]:l.edges.map(v=>v.id===e.id?{...v,labels:[box]}:{...v,labels:[]})};if(auditEdgeLabelAttachment(m,trial).length)return;seen.add(key);const blocked=[...new Set([...other.filter(r=>hit(box,r,3)).map(r=>r.owner),...(l.bridges??[]).filter(b=>hit(box,{x:b.x-13,y:b.y-13,width:26,height:26},3)).flatMap(b=>[b.horizontal,b.vertical]).filter(id=>id!==e.id)])];if(blocked.length)repairChoices.push({label:box,removeEdgeIds:blocked});else choices.push(box);};
  for(let i=1;i<e.points.length;i++){const a=e.points[i-1],b=e.points[i],H=a.y===b.y,lo=Math.min(H?a.x:a.y,H?b.x:b.y),hi=Math.max(H?a.x:a.y,H?b.x:b.y);const centers=[(lo+hi)/2,lo+(H?width:height)/2+8,hi-(H?width:height)/2-8];for(let v=lo+8;v<hi-8;v+=dense?6:tools.fitActivityBranchLabels?8:24)centers.push(v);for(const c of centers)if(H){for(const off of(dense?[-height/2,-height-4,4,-height-8,8,-height,0]:[-height/2,-height-4,4,-height-10,10]))candidate(c-width/2,a.y+off);}else{for(const off of (dense?[4,-width-4,-width/2,8,-width-8,0,-width]:tools.fitActivityBranchLabels?[4,-width-4,-width/2,8,-width-8]:[6,-width-6,12,-width-12]))candidate(a.x+off,c-height/2);}}
  };
  for(const widthHint of (dense?[80,64,48,72,56,88,96,108,120,132,148,165,190,220]:tools.fitActivityBranchLabels?[80,64,48,220]:[wrapWidth])) measure(widthHint,true);
  if(dense&&!choices.length){for(const widthHint of [80,64,48,72,56]) measure(widthHint,false);}
  if(!choices.length)return{ok:false,failed:original,reason:'no-complete-attached-label-slot',candidates:0,repair:repairChoices.sort((a,b)=>a.removeEdgeIds.length-b.removeEdgeIds.length)[0]};pending.push({e,choices});
 }
 let attempts=0;const assigned=new Map();function solve(rest){if(!rest.length)return true;if(++attempts>maxAttempts||Date.now()>deadline)return false;let chosen,valid;for(const item of rest){const available=item.choices.filter(c=>![...assigned.values()].some(v=>hit(c,v,6)));if(!available.length)return false;if(!valid||available.length<valid.length){chosen=item;valid=available;}}for(const c of valid){assigned.set(chosen.e.id,c);if(solve(rest.filter(v=>v!==chosen)))return true;}assigned.delete(chosen.e.id);return false;}
 if(!solve(pending))return{ok:false,failed:m.edges.find(v=>v.id===pending.reduce((a,b)=>a.choices.length<b.choices.length?a:b).e.id),reason:'bounded-complete-label-assignment-exhausted',attempts};for(const item of pending)item.e.labels.push(assigned.get(item.e.id));return{ok:true,attempts,labels:pending.length};
}


function wrapContextRelation(text, hint, tools, font, wordSegment = true, dense = false) {
 const measure = s => tools.textWidth(s, font);
 const limit = maxTokenWidth(text, measure, { allowHyphenBreak: true, hint });
 return wrapCjkSync(text, limit, measure, { allowHyphenBreak: true, wordSegment, preserveLineCount: wordSegment && (dense || hint <= 64) });
}
