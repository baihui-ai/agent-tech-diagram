/** Calendar-day, acyclic general precedence. No resources/work calendars are inferred. */
export function scheduleGraph(model){
 const day=s=>Date.parse(s+'T00:00:00Z')/86400000,byId=new Map(model.nodes.map(n=>[n.id,n]));
 const duration=new Map(model.nodes.map(n=>[n.id,n.kind==='milestone'?0:day(n.end)-day(n.start)+1]));
 const counts=new Map(model.nodes.map(n=>[n.id,0])),out=new Map(model.nodes.map(n=>[n.id,[]]));
 const offset=e=>{const a=duration.get(e.from),b=duration.get(e.to),lag=e.lag??0;return ({FS:a+lag,SS:lag,FF:a-b+lag,SF:-b+lag})[e.dependencyType??'FS'];};
 for(const e of model.edges){if(!byId.has(e.from)||!byId.has(e.to))throw Error('SCHEDULE: 依赖端点缺失');out.get(e.from).push(e);counts.set(e.to,counts.get(e.to)+1);}
 const queue=model.nodes.filter(n=>counts.get(n.id)===0).map(n=>n.id),order=[];
 while(queue.length){const id=queue.shift();order.push(id);for(const e of out.get(id)){counts.set(e.to,counts.get(e.to)-1);if(counts.get(e.to)===0)queue.push(e.to);}}
 if(order.length!==model.nodes.length)throw Error('SCHEDULE: 依赖循环');
 const conflicts=model.edges.filter(e=>day(byId.get(e.to).start)<day(byId.get(e.from).start)+offset(e)).map(e=>e.id);
 const early=new Map(order.map(id=>[id,0]));for(const id of order)for(const e of out.get(id))early.set(e.to,Math.max(early.get(e.to),early.get(id)+offset(e)));
 const total=Math.max(...order.map(id=>early.get(id)+duration.get(id))),late=new Map(order.map(id=>[id,total-duration.get(id)]));
 for(const id of [...order].reverse())for(const e of out.get(id))late.set(id,Math.min(late.get(id),late.get(e.to)-offset(e)));
 const base=Math.min(...model.nodes.map(n=>day(n.start))),asap=model.nodes.every(n=>day(n.start)-base===early.get(n.id));
 return {conflicts,asap,duration:total,unit:'calendar-days',constraints:'显式FS/SS/FF/SF+日历日lag；无资源或工作日历假设',tasks:order.map(id=>({id,duration:duration.get(id),earlyStart:early.get(id),lateStart:late.get(id),totalFloat:late.get(id)-early.get(id),critical:late.get(id)===early.get(id)})),criticalNodes:order.filter(id=>late.get(id)===early.get(id))};
}
