import {CAPE_POSE_IDS,resolveCape} from './mascot-assets.mjs';
import {readFile} from 'node:fs/promises';
import {scheduleGraph} from './schedule.mjs';
import {CALLOUTS,FAMILY_ICONS} from './icon-family.mjs';
import {STATUS_LABELS} from './visual-parts.mjs';
export const TYPES=['domain-model','event-storming','context-map','c4','sequence','class','activity','state','usecase','gantt','roadmap','er','flowchart','dfd','network-topology'];
const kinds={
 'domain-model':['root','entity','value-object'],'event-storming':['command','event','query'],'context-map':['core','supporting','generic'],
 c4:['person','software-system','container','component','deployment-node'],sequence:['participant','actor'],class:['class','interface','abstract','enumeration'],
 activity:['start','process','decision','end','fork','join'],state:['initial','state','final'],usecase:['actor','usecase'],gantt:['task','milestone'],roadmap:['initiative','milestone'],er:['table'],flowchart:['start','process','decision','end'],dfd:['external','process','store'],'network-topology':['host','router','switch','firewall','service']};
const edgeKinds={'domain-model':['association','id-reference','composition'],'event-storming':[],'context-map':['integration'],c4:['uses'],sequence:['sync','async','return'],class:['inheritance','realization','association','dependency','aggregation','composition'],activity:['flow'],state:['transition'],usecase:['association','include','extend'],gantt:['dependency'],roadmap:[],er:['relationship'],flowchart:['flow'],dfd:['data'],'network-topology':['primary','backup']};
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const nonempty=v=>typeof v==='string'&&v.trim().length>0;
const idPattern=/^[A-Za-z][A-Za-z0-9_-]{0,79}$/;
const commonNode=['id','label','kind','evidence','assumption','description','technology','english','details','group','icon','status'];
const special={c4:['external','instances'],'domain-model':[],'event-storming':['pair'],sequence:[],class:['attributes','methods'],er:['fields'],dfd:['number'],'network-topology':['address'],gantt:['start','end'],roadmap:['period']};
const commonEdge=['id','from','to','kind','label','evidence','assumption'];
const edgeSpecial={gantt:['dependencyType','lag'],c4:['protocol'],'domain-model':['fromCard','toCard','reference'],class:['fromCard','toCard'],er:['fromCard','toCard','fromField','toField'],sequence:['order','condition','replyTo'],dfd:[],'context-map':['pattern'],'network-topology':['protocol','ports','direction']};
export function calendarDay(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return NaN;
 const time=Date.parse(value+'T00:00:00Z');return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===value?time/86400000:NaN;
}
export async function loadModel(path){const data=await readFile(path);if(data.byteLength>4*1024*1024)throw Error('MODEL_CAPACITY: 输入超过4MiB，不能截断');return JSON.parse(data.toString('utf8'));}
export function validateModel(input){
 const errors=[];const fail=(path,code,message)=>errors.push({path,code,message});
 if(!record(input))return {ok:false,errors:[{path:'$',code:'SCHEMA',message:'模型必须是对象'}]};
 let serialized;try{serialized=JSON.stringify(input);}catch{return {ok:false,errors:[{path:'$',code:'SCHEMA',message:'模型必须是无循环JSON数据'}]};}if(Buffer.byteLength(serialized,'utf8')>4*1024*1024)return {ok:false,errors:[{path:'$',code:'CAPACITY',message:'模型超过4MiB'}]};
 let m;try{m=structuredClone(input);}catch{return {ok:false,errors:[{path:'$',code:'SCHEMA',message:'模型必须为可复制JSON数据'}]};}m.groups??=[];m.edges??=[];m.composition??={};
 const keys=(obj,allowed,path)=>{for(const key of Object.keys(obj))if(!allowed.includes(key))fail(path+'.'+key,'UNSUPPORTED','不支持字段，不能静默忽略');};
 keys(m,['version','type','title','question','scope','sources','nodes','edges','groups','composition','allowAssumptions','lockText','level','boundary','environment','context','topology','periods','fragments','criticalPath','scheduleMode','caption','notes','mascotState'],'$');
 if(m.version!==1)fail('version','VERSION','仅支持模型版本1');if(!TYPES.includes(m.type))fail('type','TYPE','未知图型');
 for(const field of ['title','question','scope'])if(!nonempty(m[field]))fail(field,'REQUIRED','需要非空文字');
 if(!record(m.sources)||!Object.keys(m.sources).length)fail('sources','EVIDENCE','需要来源字典');
 else for(const [id,source] of Object.entries(m.sources)){if(!record(source)||!nonempty(source.text)||!nonempty(source.location))fail('sources.'+id,'EVIDENCE','来源需text与location');else keys(source,['text','location'],'sources.'+id);}
 if(m.allowAssumptions!==undefined&&typeof m.allowAssumptions!=='boolean')fail('allowAssumptions','SCHEMA','必须boolean');
 for(const [field,max] of [['nodes',200],['edges',1000],['groups',50]])if(!Array.isArray(m[field])||m[field].length>max||(field==='nodes'&&!m[field].length))fail(field,'CAPACITY',`需要数组；上限${max}，节点不可空`);
 if(errors.length)return {ok:false,errors};
 const textCheck=(v,path)=>{if(typeof v==='string'&&(v.length>4000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v)))fail(path,'TEXT_CAPACITY','文本超过4000字符或有非法控制字符');else if(Array.isArray(v))v.forEach((x,i)=>textCheck(x,`${path}[${i}]`));else if(record(v))Object.entries(v).forEach(([k,x])=>textCheck(x,path+'.'+k));};textCheck(m,'$');
 const used=new Set();
 const evidence=(item,path)=>{if(!Array.isArray(item.evidence)||!item.evidence.length||item.evidence.some(id=>typeof id!=='string'||!Object.hasOwn(m.sources,id)))fail(path+'.evidence','EVIDENCE','证据必须引用已登记来源');if(item.assumption!==undefined&&typeof item.assumption!=='boolean')fail(path+'.assumption','SCHEMA','必须boolean');if(item.assumption&&!m.allowAssumptions)fail(path+'.assumption','ASSUMPTION','假设需显式allowAssumptions授权');};
 const identity=(item,path,label=true)=>{if(!record(item)){fail(path,'SCHEMA','元素必须对象');return false;}if(!idPattern.test(item.id??'')||used.has(item.id))fail(path+'.id','ID','ID非法或重复');used.add(item.id);if(label&&!nonempty(item.label))fail(path+'.label','REQUIRED','需要完整名称');evidence(item,path);return true;};
 m.groups.forEach((g,i)=>{const p=`groups[${i}]`;if(identity(g,p)){keys(g,['id','label','kind','parent','evidence','assumption'],p);if(g.parent!==undefined&&typeof g.parent!=='string')fail(p+'.parent','SCHEMA','父边界必须ID');}});
 m.nodes.forEach((n,i)=>{const p=`nodes[${i}]`;if(!identity(n,p))return;keys(n,[...commonNode,...(special[m.type]??[])],p);if(!kinds[m.type]?.includes(n.kind))fail(p+'.kind','KIND','此图型不支持该节点类型');for(const key of ['description','technology','english','icon','status','group'])if(n[key]!==undefined&&!nonempty(n[key]))fail(p+'.'+key,'SCHEMA','必须非空文字');if(n.external!==undefined&&typeof n.external!=='boolean')fail(p+'.external','SCHEMA','external必须boolean');if(n.icon&&!Object.hasOwn(FAMILY_ICONS,n.icon))fail(p+'.icon','ICON','未知通用图标');if(n.status&&!Object.hasOwn(STATUS_LABELS,n.status))fail(p+'.status','STATUS','未知状态');if(n.details!==undefined&&(!Array.isArray(n.details)||n.details.some(v=>!nonempty(v))))fail(p+'.details','SCHEMA','必须文字数组');});
 m.edges.forEach((e,i)=>{const p=`edges[${i}]`;if(!identity(e,p,false))return;keys(e,[...commonEdge,...(edgeSpecial[m.type]??[])],p);if(!edgeKinds[m.type]?.includes(e.kind))fail(p+'.kind','KIND','此图型不支持该关系');if(e.label!==undefined&&typeof e.label!=='string')fail(p+'.label','SCHEMA','标签必须文字');});
 if(errors.length)return {ok:false,errors};
 const ns=new Map(m.nodes.map(n=>[n.id,n])),gs=new Map(m.groups.map(g=>[g.id,g]));
 for(const g of m.groups){let current=g,seen=new Set();while(current){if(seen.has(current.id)||seen.size>=8){fail('groups.'+g.id,'GROUP_CYCLE','边界有环或超过含根8层');break;}seen.add(current.id);if(!current.parent)break;if(!gs.has(current.parent)){fail('groups.'+g.id+'.parent','REFERENCE','父边界不存在');break;}current=gs.get(current.parent);}}

 for(const n of m.nodes)if(n.group&&!gs.has(n.group))fail('nodes.'+n.id+'.group','REFERENCE','所属边界不存在');
 for(const e of m.edges)if(!ns.has(e.from)||!ns.has(e.to))fail('edges.'+e.id,'REFERENCE','关系端点不存在');
 if(!record(m.composition)){fail('composition','SCHEMA','需要构图对象');return {ok:false,errors};}
 keys(m.composition,['density','focus','direction','readingWidth','canvas','showTitle','showMeta','aspectRatio','minFontSize','showMascot','crossings','domainLabels','eventColumns','eventColorMode','lineStyle','focusDecoration','nodeSizing','maxWidth','targetWidth','fontProfile'],'composition');
 const c=m.composition;if(c.fontProfile!==undefined){if(c.fontProfile!=='ppt-readable')fail('composition.fontProfile','SCHEMA','fontProfile只支持ppt-readable');if(c.nodeSizing!==undefined&&c.nodeSizing!=='compact')fail('composition.fontProfile','SCHEMA','ppt-readable与显式非compact视图冲突');c.nodeSizing??='compact';}if(c.targetWidth!==undefined){if(!Number.isInteger(c.targetWidth)||c.targetWidth<200||c.targetWidth>16384)fail('composition.targetWidth','CAPACITY','targetWidth需200..16384整数像素');if(c.maxWidth!==undefined&&c.targetWidth>c.maxWidth)fail('composition.targetWidth','WIDTH_BUDGET','目标页宽与更严格maxWidth冲突');if(c.canvas&&c.canvas.width!==c.targetWidth)fail('composition.targetWidth','WIDTH_BUDGET','目标页宽与显式固定画布宽度冲突');}if(c.maxWidth!==undefined&&(!Number.isInteger(c.maxWidth)||c.maxWidth<200||c.maxWidth>16384))fail('composition.maxWidth','CAPACITY','maxWidth需200..16384整数像素');if(c.canvas&&c.maxWidth!==undefined&&c.canvas.width>c.maxWidth)fail('composition.maxWidth','WIDTH_BUDGET','固定画布超出最大宽度，不能静默缩放');if(c.targetWidth!==undefined&&c.maxWidth===undefined)c.maxWidth=c.targetWidth;if(c.nodeSizing!==undefined&&!['comfortable','adaptive','compact'].includes(c.nodeSizing))fail('composition.nodeSizing','SCHEMA','nodeSizing只支持comfortable/adaptive/compact');if(c.crossings!==undefined&&(!['reject','bridge'].includes(c.crossings)||c.crossings==='bridge'&&['sequence','event-storming','roadmap'].includes(m.type)))fail('composition.crossings','SCHEMA','crossings只支持reject或一般图的显式bridge');if(c.nodeSizing==='compact')c.minFontSize??=7.2;c.density??='medium';c.focus??=[];c.direction??='RIGHT';c.readingWidth??=c.targetWidth??1200;
 if(!['low','medium','high'].includes(c.density))fail('composition.density','SCHEMA','密度只支持low/medium/high');if(!['RIGHT','DOWN'].includes(c.direction))fail('composition.direction','SCHEMA','方向只支持RIGHT/DOWN');
 if(!Array.isArray(c.focus)||c.focus.some(id=>!ns.has(id)))fail('composition.focus','REFERENCE','重点必须是现有节点ID数组');if(!Number.isFinite(c.readingWidth)||c.readingWidth<200||c.readingWidth>16384)fail('composition.readingWidth','CAPACITY','阅读宽度需200..16384');
 if(c.canvas!==undefined){if(!record(c.canvas)||!Number.isFinite(c.canvas.width)||!Number.isFinite(c.canvas.height)||c.canvas.width<120||c.canvas.height<120||c.canvas.width>16384||c.canvas.height>16384)fail('composition.canvas','CAPACITY','固定画布宽高需120..16384');else keys(c.canvas,['width','height'],'composition.canvas');}
 if(c.domainLabels!==undefined&&(m.type!=='domain-model'||!['legacy','names-only'].includes(c.domainLabels)))fail('composition.domainLabels','SCHEMA','domainLabels仅领域模型支持legacy/names-only');
 if(m.type==='domain-model'&&c.domainLabels==='names-only')for(const n of m.nodes){if(!nonempty(n.english))fail('nodes.'+n.id+'.english','REQUIRED','双语名称视图必须有来源英文名，不可编造');for(const k of ['description','technology','details','status'])if(n[k]!==undefined)fail('nodes.'+n.id+'.'+k,'UNSUPPORTED','名称视图不展示额外字段/详情，重要说明请放有来源的notes或正文');}
 if(c.eventColumns!==undefined&&(m.type!=='event-storming'||!Number.isInteger(c.eventColumns)||c.eventColumns<1||c.eventColumns>4))fail('composition.eventColumns','SCHEMA','事件列数仅支持1..4');
 if(c.eventColorMode!==undefined&&(m.type!=='event-storming'||!['theme','domain-role'].includes(c.eventColorMode)))fail('composition.eventColorMode','SCHEMA','事件配色仅支持theme/domain-role');
 if(c.lineStyle!==undefined&&(!['orthogonal','curved'].includes(c.lineStyle)||c.lineStyle==='curved'&&['sequence','event-storming','gantt','roadmap','context-map'].includes(m.type)))fail('composition.lineStyle','SCHEMA','仅一般图支持curved圆角路径');
 if(c.focusDecoration!==undefined&&(c.focusDecoration!=='ring'||!['c4','flowchart','activity'].includes(m.type)||!c.focus?.length||c.focus.some(id=>{const n=ns.get(id);return !n||!['process','software-system','container','component','deployment-node'].includes(n.kind);})))fail('composition.focusDecoration','SCHEMA','强调圈只用于明确的架构/流程普通卡片重点');
 if(c.showMascot!==undefined&&typeof c.showMascot!=='boolean')fail('composition.showMascot','SCHEMA','showMascot必须boolean');
 if(c.showTitle!==undefined&&typeof c.showTitle!=='boolean')fail('composition.showTitle','SCHEMA','showTitle必须boolean');if(c.showMeta!==undefined&&typeof c.showMeta!=='boolean')fail('composition.showMeta','SCHEMA','showMeta必须boolean');if(c.minFontSize!==undefined&&(!Number.isFinite(c.minFontSize)||c.minFontSize<(c.nodeSizing==='compact'?7.2:10)||c.minFontSize>32))fail('composition.minFontSize','CAPACITY','最小阅读字号通常10..32；compact允许7.2..32，默认7.2');if(c.aspectRatio!==undefined&&(!Array.isArray(c.aspectRatio)||c.aspectRatio.length!==2||c.aspectRatio.some(v=>!Number.isFinite(v)||v<=0||v>100)))fail('composition.aspectRatio','SCHEMA','比例为两个正数数组');if(c.canvas&&Array.isArray(c.aspectRatio)&&Math.abs(c.canvas.width/c.canvas.height-c.aspectRatio[0]/c.aspectRatio[1])>.002)fail('composition.aspectRatio','CAPACITY','固定画布与比例冲突');
 if(m.lockText!==undefined&&(!Array.isArray(m.lockText)||m.lockText.some(v=>!nonempty(v))))fail('lockText','SCHEMA','锁定文字必须非空文字数组');
 if(m.mascotState!==undefined&&m.mascotState!=='auto'&&!resolveCape(m.mascotState))fail('mascotState','SCHEMA','未知考拉姿态');
 if(m.caption!==undefined){const cap=m.caption;if(!record(cap))fail('caption','SCHEMA','底部说明需对象');else{keys(cap,['title','text','focus','evidence','assumption'],'caption');evidence(cap,'caption');if(!nonempty(cap.title)||cap.text!==undefined&&typeof cap.text!=='string')fail('caption','SCHEMA','说明需标题及可选正文');if(cap.focus!==undefined&&(!Array.isArray(cap.focus)||cap.focus.some(t=>!nonempty(t)||!(typeof cap.title==='string'&&cap.title.includes(t)))))fail('caption.focus','SCHEMA','重点词必须真实出现在说明标题');}}
 if(m.notes!==undefined){if(!Array.isArray(m.notes)||m.notes.length>12)fail('notes','CAPACITY','提示最多12条');else for(const [i,note] of m.notes.entries()){const path='notes['+i+']';if(!identity(note,path,false))continue;keys(note,['id','kind','text','evidence','assumption','anchor','trigger','impact'],path);if(!Object.hasOwn(CALLOUTS,note.kind)||!nonempty(note.text))fail(path,'SCHEMA','需要提示类型与正文');if(note.anchor!==undefined&&!nonempty(note.anchor))fail(path+'.anchor','SCHEMA','锚点必须非空ID');if(note.kind!=='risk'&&(note.trigger!==undefined||note.impact!==undefined))fail(path,'RISK','trigger/impact仅用于风险提示');if(note.anchor&&!ns.has(note.anchor)&&!gs.has(note.anchor)&&!m.edges.some(e=>e.id===note.anchor))fail(path+'.anchor','REFERENCE','提示锚点不存在');if(note.kind==='risk'&&(!nonempty(note.trigger)||!nonempty(note.impact)))fail(path,'RISK','风险必须有触发条件及影响');}}
 if(errors.length)return {ok:false,errors};
 const need=(obj,key,path)=>{if(!nonempty(obj[key]))fail(path+'.'+key,'REQUIRED','缺少'+key);};
 const requireKnown=(obj,key,path)=>{need(obj,key,path);if(typeof obj[key]==='string'&&(/^(?:tbd|unknown|n\/a|\?)$/i.test(obj[key].trim())||/^(?:未知|待定|未确认)/.test(obj[key].trim())))fail(path+'.'+key,'UNKNOWN_FACT','关键事实尚未确认，不能当作已知值绘制');};
 const requireGroup=n=>{if(!n.group)fail('nodes.'+n.id+'.group','REQUIRED','必须明确所属边界/泳道');};
 const incoming=id=>m.edges.filter(e=>e.to===id),outgoing=id=>m.edges.filter(e=>e.from===id);
 const inside=(n,boundary)=>{let id=n.group;for(let i=0;id&&i<9;i++){if(id===boundary)return true;id=gs.get(id)?.parent;}return false;};
 const reachable=(starts,reverse=false)=>{const result=new Set(starts);const queue=[...starts];while(queue.length){const id=queue.shift();for(const e of m.edges){const a=reverse?e.to:e.from,b=reverse?e.from:e.to;if(a===id&&!result.has(b)){result.add(b);queue.push(b);}}}return result;};
 const acyclic=()=>{const counts=new Map(m.nodes.map(n=>[n.id,incoming(n.id).length])),queue=m.nodes.filter(n=>counts.get(n.id)===0).map(n=>n.id),order=[];while(queue.length){const id=queue.shift();order.push(id);for(const e of outgoing(id)){counts.set(e.to,counts.get(e.to)-1);if(counts.get(e.to)===0)queue.push(e.to);}}if(order.length!==m.nodes.length)fail('edges','CYCLE','依赖存在循环');return order;};
 if(['flowchart','activity','state'].includes(m.type)){
  const state=m.type==='state',startKind=state?'initial':'start',endKind=state?'final':'end',starts=m.nodes.filter(n=>n.kind===startKind),ends=m.nodes.filter(n=>n.kind===endKind);
  if(starts.length!==1||!ends.length)fail('nodes','CONTROL','需要唯一开始/初态及至少一个结束/终态');
  const forwards=reachable(starts.map(n=>n.id)),backwards=reachable(ends.map(n=>n.id),true);
  for(const n of m.nodes){if(!forwards.has(n.id)||!backwards.has(n.id))fail('nodes.'+n.id,'REACHABILITY','节点必须从开始可达且能到达结束');if(n.kind===startKind&&incoming(n.id).length)fail('nodes.'+n.id,'CONTROL','初始节点不得有入边');if(n.kind===endKind&&outgoing(n.id).length)fail('nodes.'+n.id,'CONTROL','终节点不得有出边');
   if(n.kind==='decision'){const es=outgoing(n.id);if(es.length<2||es.some(e=>!nonempty(e.label))||new Set(es.map(e=>e.label)).size!==es.length)fail('nodes.'+n.id,'BRANCH','判断至少两条有不同条件标签的出边');}
   if(m.type==='activity'&&!['start','end'].includes(n.kind))requireGroup(n);
   if(n.kind==='fork'&&outgoing(n.id).length<2||n.kind==='join'&&incoming(n.id).length<2)fail('nodes.'+n.id,'PARALLEL','分叉至少两出；汇聚至少两入');
  }
  if(state)for(const e of m.edges)if(ns.get(e.from).kind!=='initial')need(e,'label','edges.'+e.id);
 }
 if(m.type==='domain-model'){
  need(m,'context','$');for(const g of m.groups){if(g.kind!=='aggregate'||g.parent)fail('groups.'+g.id,'AGGREGATE','领域图边界为不嵌套聚合');if(m.nodes.filter(n=>n.group===g.id&&n.kind==='root').length!==1)fail('groups.'+g.id,'ROOT','聚合必须恰有一个根');}
  for(const n of m.nodes)requireGroup(n);for(const e of m.edges){for(const field of ['fromCard','toCard']){need(e,field,'edges.'+e.id);const value=e[field],match=typeof value==='string'&&value.match(/^(\d+)(?:\.\.(\d+|\*))?$/);if(!match||match[2]&&match[2]!=='*'&&Number(match[1])>Number(match[2]))fail('edges.'+e.id+'.'+field,'CARDINALITY','多重性必须为非负整数或合法区间');}if(ns.get(e.from).group!==ns.get(e.to).group&&(e.kind!=='id-reference'||!nonempty(e.reference)))fail('edges.'+e.id,'AGGREGATE_REFERENCE','跨聚合只能用明确的ID引用');}
 }
 if(m.type==='event-storming'){
  const paired=new Set();for(const n of m.nodes){requireGroup(n);if(n.kind==='command'){if(!Array.isArray(n.pair)||!n.pair.length||new Set(n.pair).size!==n.pair.length)fail('nodes.'+n.id+'.pair','PAIR','命令需要非空去重event ID数组');else for(const id of n.pair){const event=ns.get(id);if(!event||event.kind!=='event'||event.group!==n.group||paired.has(id))fail('nodes.'+n.id+'.pair','PAIR','事件须在同组且不能重复配给多个命令');paired.add(id);}}else if(n.pair!==undefined)fail('nodes.'+n.id+'.pair','PAIR','仅命令可配事件');}
  for(const n of m.nodes)if(n.kind==='event'&&!paired.has(n.id))fail('nodes.'+n.id,'PAIR','事件必须有来源命令配对，不能推断');
 }
 if(m.type==='c4'){
  const allowed={context:['person','software-system'],container:['person','software-system','container'],component:['person','software-system','container','component'],deployment:['deployment-node','container']};
  if(!Object.hasOwn(allowed,m.level)){fail('level','C4_LEVEL','需要明确C4层级');return {ok:false,errors};}if(gs.get(m.boundary)?.parent)fail('boundary','C4_BOUNDARY','内部边界必须为根边界');if(!gs.has(m.boundary))fail('boundary','C4_BOUNDARY','需要内部边界ID');
  const internalKind={context:'software-system',container:'container',component:'component'}[m.level];let internals=0;
  for(const n of m.nodes){if(!allowed[m.level]?.includes(n.kind))fail('nodes.'+n.id,'C4_LEVEL','元素不属于所选层级');need(n,'description','nodes.'+n.id);if(['container','component'].includes(n.kind))requireKnown(n,'technology','nodes.'+n.id);
   if(m.level==='deployment'){if(!Number.isSafeInteger(n.instances)||n.instances<1)fail('nodes.'+n.id+'.instances','C4_DEPLOYMENT','部署元素需要正整数实例数');requireGroup(n);if(n.kind==='container'&&gs.get(n.group)?.kind!=='deployment-node')fail('nodes.'+n.id+'.group','C4_DEPLOYMENT','部署容器需放在部署节点边界内');}
   else if(n.kind==='person'){if(inside(n,m.boundary))fail('nodes.'+n.id,'C4_BOUNDARY','人员应在系统内部边界外');}else if(n.kind!=='person'){if(!n.external){if(n.kind!==internalKind||!inside(n,m.boundary))fail('nodes.'+n.id,'C4_BOUNDARY','内部元素类型/边界不匹配');internals++;}else if(inside(n,m.boundary))fail('nodes.'+n.id,'C4_BOUNDARY','外部元素不能放在内部边界');}
  }
  if(m.level!=='deployment'&&!internals)fail('nodes','C4_BOUNDARY','需要至少一个内部元素');if(m.level==='deployment')need(m,'environment','$');
  for(const e of m.edges){need(e,'label','edges.'+e.id);if(m.level!=='context')requireKnown(e,'protocol','edges.'+e.id);}
 }
 if(m.type==='context-map'){
  for(const n of m.nodes)need(n,'description','nodes.'+n.id);for(const e of m.edges)if(!['ACL','Conformist','Customer-Supplier','OHS','Published-Language','Partnership','Shared-Kernel'].includes(e.pattern))fail('edges.'+e.id+'.pattern','PATTERN','关系模式不支持');
 }
 if(m.type==='sequence'){
  const orders=new Set();for(const n of m.nodes)need(n,'description','nodes.'+n.id);
  for(const e of m.edges){need(e,'label','edges.'+e.id);if(!Number.isSafeInteger(e.order)||e.order<1||orders.has(e.order))fail('edges.'+e.id+'.order','ORDER','消息序号必须唯一正整数');orders.add(e.order);}
  for(const e of m.edges)if(e.replyTo!==undefined){const call=m.edges.find(c=>c.id===e.replyTo);if(e.kind!=='return'||!call||call.kind!=='sync'||call.from!==e.to||call.to!==e.from||call.order>=e.order)fail('edges.'+e.id+'.replyTo','RETURN','replyTo须引用之前同端点反向的同步调用');}
  if(!m.edges.length)fail('edges','ORDER','时序图至少一个消息');
  const fragments=m.fragments??[];if(!Array.isArray(fragments)||fragments.length>30)fail('fragments','CAPACITY','片段最多30个');else for(const [i,f] of fragments.entries()){
   const p='fragments['+i+']';if(!identity(f,p))continue;keys(f,['id','label','kind','start','end','operands','evidence','assumption'],p);
   if(!['alt','par','opt','loop'].includes(f.kind)||!orders.has(f.start)||!orders.has(f.end)||f.start>f.end)fail(p,'FRAGMENT','片段类型/消息区间无效');
   const ops=f.operands;if(!Array.isArray(ops)||ops.length<1||(['alt','par'].includes(f.kind)?ops.length<2:ops.length!==1)){fail(p+'.operands','FRAGMENT','alt/par至少两分支，opt/loop恰一分支');continue;}
   const covered=new Set();for(const [j,o] of ops.entries()){if(!record(o)){fail(p+'.operands','SCHEMA','分支必须对象');continue;}keys(o,['guard','start','end'],p+'.operands['+j+']');if(!nonempty(o.guard)||!orders.has(o.start)||!orders.has(o.end)||o.start>o.end||o.start<f.start||o.end>f.end)fail(p+'.operands','FRAGMENT','分支需要守卫及合法消息范围');for(const order of orders)if(order>=o.start&&order<=o.end){if(covered.has(order))fail(p+'.operands','FRAGMENT','分支消息重叠');covered.add(order);}}
   if([...orders].filter(o=>o>=f.start&&o<=f.end).some(o=>!covered.has(o)))fail(p+'.operands','FRAGMENT','分支须覆盖片段消息');
  }
  if(Array.isArray(fragments)&&!errors.length)for(const e of m.edges.filter(e=>e.replyTo)){const call=m.edges.find(c=>c.id===e.replyTo);for(const f of fragments){const a=f.operands.findIndex(o=>call.order>=o.start&&call.order<=o.end),b=f.operands.findIndex(o=>e.order>=o.start&&e.order<=o.end);if(a>=0&&b>=0&&a!==b&&f.kind==='alt')fail('edges.'+e.id+'.replyTo','RETURN','返回不能跨越互斥分支关联调用');}}
  if(Array.isArray(fragments)&&!errors.length)for(let i=0;i<fragments.length;i++)for(let j=i+1;j<fragments.length;j++){const a=fragments[i],b=fragments[j];if(a.start<=b.end&&b.start<=a.end&&!((a.start<=b.start&&a.end>=b.end)||(b.start<=a.start&&b.end>=a.end))||a.start===b.start&&a.end===b.end)fail('fragments','FRAGMENT_OVERLAP','片段只能嵌套不能交叉/同范围');const parent=a.start<=b.start&&a.end>=b.end?a:b,child=parent===a?b:a;if(parent.start<=child.start&&parent.end>=child.end&&!parent.operands.some(o=>o.start<=child.start&&o.end>=child.end))fail('fragments','FRAGMENT_OPERAND','子片段须在父片段一个分支内');}
 }
 if(m.type==='class')for(const n of m.nodes)for(const f of ['attributes','methods'])if(!Array.isArray(n[f])||n[f].some(v=>!nonempty(v)))fail('nodes.'+n.id+'.'+f,'MEMBERS','必须显式提供成员文字列表，可空');
 if(m.type==='er'){
  for(const n of m.nodes)if(!Array.isArray(n.fields)||!n.fields.length||n.fields.some(f=>!record(f)||!nonempty(f.name)||!nonempty(f.type)||!['PK','FK','PK+FK',''].includes(f.key)))fail('nodes.'+n.id+'.fields','FIELDS','字段需有效name/type/key对象');
  if(errors.length)return {ok:false,errors};
 }
 if(m.type==='er'){
  const cards=['0..1','1','0..*','1..*'];for(const n of m.nodes){if(!Array.isArray(n.fields)||!n.fields.length||n.fields.some(f=>!record(f)||!nonempty(f.name)||!nonempty(f.type)||!['PK','FK','PK+FK',''].includes(f.key))){fail('nodes.'+n.id+'.fields','FIELDS','字段需name/type/key');continue;}if(!n.fields.some(f=>['PK','PK+FK'].includes(f.key)))fail('nodes.'+n.id+'.fields','PK','实体需主键');if(new Set(n.fields.map(f=>f.name)).size!==n.fields.length)fail('nodes.'+n.id+'.fields','FIELDS','字段不能重名');for(const f of n.fields){keys(f,['name','type','key','references'],'nodes.'+n.id+'.fields');if(f.references!==undefined&&!['FK','PK+FK'].includes(f.key))fail('nodes.'+n.id+'.fields','FK','仅FK/PK+FK可声明引用');if(record(f.references))keys(f.references,['table','field'],'nodes.'+n.id+'.fields.references');if(['FK','PK+FK'].includes(f.key)){const r=f.references,target=ns.get(r?.table);if(!record(r)||!Array.isArray(target?.fields)||!target.fields.some(t=>t.name===r.field&&['PK','PK+FK'].includes(t.key)))fail('nodes.'+n.id+'.fields','FK','外键引用不存在');if(!m.edges.some(e=>e.from===n.id&&e.fromField===f.name&&e.to===r?.table&&e.toField===r?.field))fail('nodes.'+n.id+'.fields','FK','外键缺少关系');}}}
  for(const e of m.edges){const field=ns.get(e.from).fields?.find(f=>f.name===e.fromField);if(!field||!['FK','PK+FK'].includes(field.key)||field.references?.table!==e.to||field.references?.field!==e.toField)fail('edges.'+e.id,'FK','关系字段须与外键引用一致');need(e,'label','edges.'+e.id);if(!cards.includes(e.fromCard)||!cards.includes(e.toCard))fail('edges.'+e.id,'CARDINALITY','需要明确合法基数');if(e.fromCard?.endsWith('*')&&e.toCard?.endsWith('*'))fail('edges.'+e.id,'MANY_TO_MANY','多对多需拆关联实体');}
 }
 if(m.type==='usecase')for(const n of m.nodes){if(n.kind==='usecase')requireGroup(n);else if(n.group)fail('nodes.'+n.id,'ACTOR_BOUNDARY','参与者应在系统边界外');}
 if(m.type==='usecase')for(const e of m.edges){if(e.kind==='association'&&new Set([ns.get(e.from).kind,ns.get(e.to).kind]).size!==2)fail('edges.'+e.id,'USECASE_RELATION','关联必须连接参与者与用例');}if(m.type==='usecase')for(const e of m.edges)if(e.kind!=='association'&&[ns.get(e.from),ns.get(e.to)].some(n=>n.kind!=='usecase'))fail('edges.'+e.id,'USECASE_RELATION','include/extend只连接用例');
 if(m.type==='dfd'){
  const numbers=new Set();for(const n of m.nodes)if(n.kind==='process'){need(n,'number','nodes.'+n.id);if(numbers.has(n.number))fail('nodes.'+n.id+'.number','NUMBER','加工编号不能重复');numbers.add(n.number);if(!incoming(n.id).length||!outgoing(n.id).length)fail('nodes.'+n.id,'DFD_BALANCE','加工需至少一入一出');}
  for(const e of m.edges){need(e,'label','edges.'+e.id);if(ns.get(e.from).kind!=='process'&&ns.get(e.to).kind!=='process')fail('edges.'+e.id,'DFD_FLOW','数据不能绕过加工');}
 }
 if(m.type==='network-topology'){
  if(!['logical','physical'].includes(m.topology))fail('topology','TOPOLOGY','需明确逻辑或物理拓扑');for(const n of m.nodes){requireGroup(n);requireKnown(n,'address','nodes.'+n.id);}for(const e of m.edges){for(const key of ['label','protocol','ports'])need(e,key,'edges.'+e.id);if(!['forward','both'].includes(e.direction))fail('edges.'+e.id+'.direction','DIRECTION','需要明确链路方向');}
 }
 if(m.type==='gantt'){
  acyclic();for(const n of m.nodes){requireGroup(n);const start=calendarDay(n.start),end=calendarDay(n.end);if(!Number.isFinite(start)||!Number.isFinite(end)||end<start||n.kind==='milestone'&&end!==start)fail('nodes.'+n.id,'DATE','日期无效或区间冲突');}
  for(const e of m.edges){if(e.dependencyType!==undefined&&!['FS','SS','FF','SF'].includes(e.dependencyType))fail('edges.'+e.id,'DEPENDENCY_TYPE','依赖类型需FS/SS/FF/SF');if(e.lag!==undefined&&(!Number.isInteger(e.lag)||Math.abs(e.lag)>36500))fail('edges.'+e.id,'LAG','lag需±36500以内的日历天整数');}
  if(m.criticalPath!==undefined&&typeof m.criticalPath!=='boolean')fail('criticalPath','SCHEMA','criticalPath必须boolean');if(m.scheduleMode!==undefined&&m.scheduleMode!=='asap')fail('scheduleMode','SCHEMA','只支持显式asap');
  if(!errors.length){const computed=scheduleGraph(m);for(const id of computed.conflicts)fail('edges.'+id,'SCHEDULE','日期违反显式依赖关系，不能自动改期');if(m.criticalPath&&m.scheduleMode!=='asap'||m.scheduleMode==='asap'&&!computed.asap)fail('criticalPath','CPM_SCHEDULE','关键路径仅对显式ASAP且日期与网络最早排期一致的输入计算');}

 }
 if(m.type==='roadmap'){
  if(!Array.isArray(m.periods)||!m.periods.length||m.periods.some(v=>!nonempty(v))||new Set(m.periods).size!==m.periods.length){fail('periods','PERIODS','需要非空去重时段');return {ok:false,errors};}for(const n of m.nodes){requireGroup(n);if(!m.periods?.includes(n.period))fail('nodes.'+n.id+'.period','PERIOD','时段不存在');}
 }
 if(m.type!=='gantt'&&(m.criticalPath!==undefined||m.scheduleMode!==undefined))fail('criticalPath','UNSUPPORTED','关键路径仅适用甘特图');
 for(const f of ['level','boundary','environment','context','topology','periods','fragments'])if(m[f]!==undefined&&!({level:['c4'],boundary:['c4'],environment:['c4'],context:['domain-model'],topology:['network-topology'],periods:['roadmap'],fragments:['sequence']}[f].includes(m.type)))fail(f,'UNSUPPORTED','字段不适用于此图型');
 return {ok:errors.length===0,errors,model:errors.length?undefined:m};
}

/** Selected executable vocabulary; long modelling guidance remains in the type references. */
export function describeContract(type){
 if(!TYPES.includes(type))throw Error('未知图型：'+type);
 const top={c4:['level','boundary','environment(部署层)'],'domain-model':['context'],sequence:['fragments(可选，含operands)'],roadmap:['periods'],'network-topology':['topology'],gantt:['criticalPath(可选)','scheduleMode(关键路径须asap)']};
 return {version:1,required:['type','title(可隐藏)','question','scope','sources:{id:{text,location}}','nodes','edges','groups','composition'],typeFields:top[type]??[],nodeKinds:kinds[type],edgeKinds:edgeKinds[type],nodeFields:[...commonNode,...(special[type]??[])],edgeFields:[...commonEdge,...(edgeSpecial[type]??[])],identity:'跨节点/关系/组/片段/提示唯一的英文字母开头ID；evidence:[sourceID]非空；assumption需allowAssumptions=true且可见',composition:{fontProfile:'新PPT默认ppt-readable：主16/说明和边12/组18/页28；按真实字形紧包居中，旧无profile兼容',targetWidth:'可选200..16384整数精确源画布宽；PPT默认1920，高度自适应，和maxWidth/canvas冲突明确报错',maxWidth:'可选200..16384整数源图宽度上限；超限重排或明确拒绝，不scale',nodeSizing:'可选comfortable|adaptive|compact；adaptive保持原规则，compact约60%源字号/框体并尝试多列分层；adaptive普通等宽；compact按各自内容与形状测宽高，class/ER可共享宽；标题单行/内容完整',density:'low|medium|high',focus:'node ID[]',direction:'RIGHT|DOWN（时序/日程等遵循图型固有布局）',readingWidth:'200..16384目标阅读宽度',canvas:'可选{width,height}，不足报容量错误',aspectRatio:'可选[w,h]',minFontSize:'通常10..32；compact可7.2..32，默认7.2；显式值始终为下限',showTitle:'可选boolean',showMascot:'可选false',domainLabels:'领域新图names-only需english+label',eventColumns:'事件1..4列',eventColorMode:'事件theme|domain-role',lineStyle:'一般图orthogonal|curved',focusDecoration:'架构/流程普通卡片可选ring',crossings:'可选reject|bridge；显式跨线桥不表示连接，只适用于一般图'},presentation:{caption:'可选{title,text,focus,evidence,assumption}',notes:'最多12项{id,kind,text,anchor,evidence,trigger/impact仅risk}',mascotState:['auto',...CAPE_POSE_IDS]},limits:{nodes:200,edges:1000,groups:50,textCharacters:4000,bytes:4194304,groupLevels:8},fullContract:'references/model-contract.md'};
}
