import{typography}from'./typography.mjs';

/** Position and seed only existing DFD relations; no semantic grouping or bus.
 * Both seeded and searched routes must pass the same complete/actual audits. */
export function dfdSourcePairGeometry(m,tools,{columns:cols=3}={}){
 if(!Number.isSafeInteger(cols)||cols<2||cols>5)throw Error('CAPACITY: DFD source-pair columns must be an integer in2..5');
 if(m.type!=='dfd'||!typography(m).explicit||!m.composition.targetWidth||m.groups.length||m.nodes.some(n=>!['process','store','external'].includes(n.kind)))return null;
 const mode='snake';
 const p=m.nodes.filter(n=>n.kind==='process'),s=m.nodes.filter(n=>n.kind==='store'),ex=m.nodes.filter(n=>n.kind==='external'),boxes=new Map(m.nodes.map(n=>[n.id,tools.measureAtWidth(n,144)]));
 const weight=(a,b)=>m.edges.filter(e=>e.from===a&&e.to===b||e.from===b&&e.to===a).length,used=new Set(),paired=new Map();
 for(const r of p.flatMap(p=>s.map(s=>({p,s,w:weight(p.id,s.id)}))).sort((a,b)=>b.w-a.w))if(r.w&&!used.has(r.s.id)&&!paired.has(r.p.id)){used.add(r.s.id);paired.set(r.p.id,r.s);}

 const cap=Math.min(m.composition.targetWidth,m.composition.maxWidth??m.composition.targetWidth)-24,cw=(cap-32)/cols,rows=Math.ceil(p.length/cols),rh=Math.min(260,740/rows),nodes=[];
 for(const [i,n]of p.entries()){const row=Math.floor(i/cols),col=mode==='snake'&&row%2?cols-1-i%cols:i%cols,b=boxes.get(n.id),store=paired.get(n.id);nodes.push({...b,x:16+cw*col+(cw-b.width)/2,y:128+row*rh});if(store){const v=boxes.get(store.id);nodes.push({...v,x:16+cw*col+(cw-v.width)/2,y:128+row*rh+b.height+64});}}
 for(const[i,n]of ex.entries()){const b=boxes.get(n.id);nodes.push({...b,x:16+(cap-32)*(i+.5)/ex.length-b.width/2,y:16});}
 const extraTop=Math.max(...nodes.map(n=>n.y+n.height))+28,extra=s.filter(n=>!used.has(n.id));for(const[i,n]of extra.entries()){const b=boxes.get(n.id);nodes.push({...b,x:16+(cap-32)*(i+.5)/extra.length-b.width/2,y:extraTop});}
 const height=Math.ceil(Math.max(...nodes.map(n=>n.y+n.height))+24);if(height>900||nodes.some(n=>n.x<0||n.x+n.width>cap))return null;
 const geometry={width:cap,height,nodes,groups:[],edges:[],kind:'graph',presentation:{strategy:'ppt-dfd-source-pairs',columns:cols,placement:mode,actualDirection:'SOURCE_RELATIONS',sourceDirection:m.composition.direction,fontProfile:typography(m).profile,sourceScale:1}};
 for(const n of p){const store=paired.get(n.id);if(!store)continue;const a=nodes.find(v=>v.id===n.id),b=nodes.find(v=>v.id===store.id),edges=m.edges.filter(e=>e.from===n.id&&e.to===store.id||e.from===store.id&&e.to===n.id);for(const[i,e]of edges.entries()){const x=a.x+a.width/2+(i%2?24:-24),text=tools.edgeText(e,m),lines=tools.linesFor(text,200,12),width=Math.max(...lines.map(v=>tools.textWidth(v,12)))+12,height=lines.length*14+8,label={x:i%2?x+6:x-width-6,y:(a.y+a.height+b.y)/2-height/2,width,height,size:12,text:lines.join('\n')},points=[{x,y:a.y+a.height},{x,y:b.y}];if(e.from===store.id)points.reverse();geometry.edges.push({id:e.id,points,labels:[label]});}}
 for(const e of m.edges.filter(e=>p.some(n=>n.id===e.from)&&p.some(n=>n.id===e.to))){const ia=p.findIndex(n=>n.id===e.from),ib=p.findIndex(n=>n.id===e.to);if(ib!==ia+1&&!(ia===p.length-1&&ib===0))continue;const a=nodes.find(n=>n.id===e.from),b=nodes.find(n=>n.id===e.to),ra=Math.floor(ia/cols),rb=Math.floor(ib/cols),text=tools.edgeText(e,m),lines=tools.linesFor(text,220,12),w=Math.max(...lines.map(v=>tools.textWidth(v,12)))+12,h=lines.length*14+8;let points,label;
 if(ra===rb){const right=b.x>a.x;points=[{x:a.x+(right?a.width:0),y:a.y+a.height/2},{x:b.x+(right?0:b.width),y:b.y+b.height/2}];label={x:(points[0].x+points[1].x)/2-w/2,y:points[0].y-h/2,width:w,height:h,size:12,text:lines.join('\n')};}
 else if(ib===0){const sx=a.x+a.width,sy=a.y+a.height/2,tx=b.x,ty=b.y+b.height/2;points=[{x:sx,y:sy},{x:cap-8,y:sy},{x:cap-8,y:100},{x:tx-24,y:100},{x:tx-24,y:ty},{x:tx,y:ty}];label={x:cap/2-w/2,y:100-h/2,width:w,height:h,size:12,text:lines.join('\n')};}
 else{const right=ra%2===0,x=right?cap-28:28,sy=a.y+a.height/2,ty=b.y+b.height/2;points=[{x:a.x+(right?a.width:0),y:sy},{x,y:sy},{x,y:ty},{x:b.x+(right?b.width:0),y:ty}];label={x:right?x-6-w:x+6,y:sy+(ty-sy)*.7-h/2,width:w,height:h,size:12,text:lines.join('\n')};}
 geometry.edges.push({id:e.id,points,labels:[label]});}
 const placed=nodes.filter(n=>!ex.some(e=>e.id===n.id)),collide=(a,b,pad=8)=>a.x<b.x+b.width+pad&&a.x+a.width+pad>b.x&&a.y<b.y+b.height+pad&&a.y+a.height+pad>b.y,routeRects=geometry.edges.flatMap(e=>[...(e.labels??[]),...e.points.slice(1).map((q,i)=>({x:Math.min(q.x,e.points[i].x)-3,y:Math.min(q.y,e.points[i].y)-3,width:Math.abs(q.x-e.points[i].x)+6,height:Math.abs(q.y-e.points[i].y)+6}))]);
 for(const n of [...ex].sort((a,b)=>m.edges.filter(e=>e.from===b.id||e.to===b.id).length-m.edges.filter(e=>e.from===a.id||e.to===a.id).length)){const b=nodes.find(v=>v.id===n.id),neighbors=m.edges.filter(e=>e.from===n.id||e.to===n.id).map(e=>nodes.find(v=>v.id===(e.from===n.id?e.to:e.from))),choices=[];for(let y=16;y<=height-b.height-16;y+=24)for(let x=16;x<=cap-b.width-16;x+=32){const r={...b,x,y};if([...placed,...routeRects].some(v=>collide(r,v,10)))continue;choices.push({r,score:neighbors.reduce((sum,v)=>sum+Math.abs(x+b.width/2-v.x-v.width/2)+Math.abs(y+b.height/2-v.y-v.height/2),0)});}choices.sort((a,b)=>a.score-b.score);if(choices.length)Object.assign(b,choices[0].r);placed.push(b);}
 return geometry;
}
