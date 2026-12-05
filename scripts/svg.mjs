import{usesC4RouteSignatures,c4RouteSignature,c4RouteMarkers}from'./c4-route-signature.mjs';
import{usesTargetRouteColors}from'./route-paint-policy.mjs';
import{dependencyInk,PPT_MARKER_FACTOR,LABEL_KEY_OFFSET_X,LABEL_KEY_WIDTH}from'./dependency-ink.mjs';
export{dependencyInk};
import{defaultRouteColor,usesDefaultRoutePaint}from'./default-route-paint-policy.mjs';
import {selectMascot} from './mascot-selector.mjs';
import {eventColors} from './event-colors.mjs';
import {renderCallout} from './callouts.mjs';
import {sketchOutline} from './sketch-outline.mjs';
import {getTheme,preparedImage,iconImage} from './style-kit.mjs';
import {escapeXml as esc} from './xml-text.mjs';
import {placeMascot,placedMascotSvg,emphasizedLines,statusBadge,statusBadgeMetrics,themeWhitespaceDecoration} from './visual-parts.mjs';
import {linesFor,textWidth,nodeIcon,nodeIconChoice,nodeSizing,edgeLineGap,typography,groupHeaderMetrics,prepareTypography,textTools,rootBadgeMetrics} from './layout.mjs';
const arcData=(b,direction=1)=>`M${b.x-b.radius*direction} ${b.y}C${b.x-b.radius*direction} ${b.y-10} ${b.x+b.radius*direction} ${b.y-10} ${b.x+b.radius*direction} ${b.y}`;
const pathData=(points,bridges=[],corners=[],legacyZeros={})=>{let d=`M${points[0].x} ${points[0].y}`;if(legacyZeros.start)d+=` L${points[0].x} ${points[0].y}`;for(let i=1;i<points.length;i++){const p=points[i-1],q=points[i],direction=Math.sign(q.x-p.x),corner=corners.find(c=>c.vertex===i);for(const b of bridges.filter(b=>b.hSegment===i).sort((a,b)=>(a.x-b.x)*direction))d+=` L${b.x-b.radius*direction} ${b.y} `+arcData(b,direction).replace(/^M[^C]+/,'');const target=corner?.entry??q;d+=` L${target.x} ${target.y}`;if(corner)d+=` Q${q.x} ${q.y} ${corner.exit.x} ${corner.exit.y}`;}if(legacyZeros.end)d+=` L${points.at(-1).x} ${points.at(-1).y}`;return d;};

/** Serialization-only historical zero commands; canonical points and bridge segment indices stay unchanged. */
function legacyTerminalZeros(m,layout,source,points){
 if(typography(m).explicit||m.type!=='flowchart'||points.length<2)return{};
 const endpoint=(id,p,next)=>{const n=m.nodes.find(n=>n.id===id),b=layout.nodes.find(n=>n.id===id);if(!n||!b||!['start','end'].includes(n.kind)||p.x===next.x&&p.y===next.y)return false;const r=Math.min(b.width,b.height)/2;return((p.y===b.y||p.y===b.y+b.height)&&p.x>=b.x+r&&p.x<=b.x+b.width-r)||((p.x===b.x||p.x===b.x+b.width)&&p.y>=b.y+r&&p.y<=b.y+b.height-r);};
 return{start:endpoint(source.from,points[0],points[1]),end:endpoint(source.to,points.at(-1),points.at(-2))};
}
function border(x,y,w,h,fill,stroke,rough,radius=18,dashed=false,dashPattern='7 5'){
 if(!rough)return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" fill="${fill}" stroke="${stroke}" stroke-width="1.6" ${dashed?`stroke-dasharray="${dashPattern}"`:''}/>`;
 return (dashed?`<g stroke-dasharray="${dashPattern==='7 5'?'6 4':dashPattern}">`:'')+sketchOutline({x,y,width:w,height:h,fill,stroke,strokeWidth:1.8,radius})+(dashed?'</g>':'');
}
const markerColorKey=c=>String(c).replace(/[^0-9a-f]/gi,'').toLowerCase();
const CARD_GLYPHS={'1':'M8 3V17 M13 3V17','0..1':'M14 3V17 M8 5a5 5 0 1 0 0 10a5 5 0 1 0 0-10','1..*':'M18 10L3 2 M18 10L3 18 M7 3V17','0..*':'M18 10L3 2 M18 10L3 18 M3 5a5 5 0 1 0 0 10a5 5 0 1 0 0-10'};
const ALL_MARKER_KINDS=['sync-arrow','arrow','triangle','diamond','filled-diamond',...Object.keys(CARD_GLYPHS).map(c=>'card-'+c.replace(/\W/g,'_'))];
function edgeMarkerKinds(m,e){
 let start='',end='';
 if(m.type==='er'){start=`card-${e.fromCard.replace(/\W/g,'_')}`;end=`card-${e.toCard.replace(/\W/g,'_')}`;}
 else if(m.type==='class'){if(['inheritance','realization'].includes(e.kind))end='triangle';else if(['composition','aggregation'].includes(e.kind))start=e.kind==='composition'?'filled-diamond':'diamond';else if(e.kind==='dependency')end='arrow';}
 else if(m.type==='domain-model'){if(e.kind==='composition')start='filled-diamond';else end='arrow';}
 else if(m.type==='sequence')end=e.kind==='sync'?'sync-arrow':'arrow';
 else if(e.kind!=='association')end='arrow';
 if(e.direction==='both'||['Partnership','Shared-Kernel'].includes(e.pattern))start='arrow';
 return {start,end};
}
function singleMarkerDef(kind,t,factor,color,suffix=''){
 let body='';
 if(kind==='sync-arrow')body=`<path d="M18 10L2 2V18Z" fill="${color}" stroke="${color}"/>`;
 else if(kind==='arrow')body=`<path d="M3 3L18 10L3 17" fill="none" stroke="${color}" stroke-width="1.8"/>`;
 else if(kind==='triangle')body=`<path d="M18 10L2 2V18Z" fill="${t.background}" stroke="${color}" stroke-width="1.6"/>`;
 else if(kind==='diamond')body=`<path d="M18 10L10 3L2 10L10 17Z" fill="${t.background}" stroke="${color}" stroke-width="1.6"/>`;
 else if(kind==='filled-diamond')body=`<path d="M18 10L10 3L2 10L10 17Z" fill="${color}" stroke="${color}"/>`;
 else if(kind.startsWith('card-')){const card=Object.keys(CARD_GLYPHS).find(c=>'card-'+c.replace(/\W/g,'_')===kind);if(card)body=`<path d="${CARD_GLYPHS[card]}" fill="none" stroke="${color}" stroke-width="1.5"/>`;}
 return body?`<marker id="${kind}${suffix}" viewBox="0 0 20 20" markerWidth="${14*factor}" markerHeight="${14*factor}" refX="18" refY="10" orient="auto-start-reverse" markerUnits="userSpaceOnUse">${body}</marker>`:'';
}
function markers(t,factor=1,usedColoredMarkers=new Map()){
 const base=ALL_MARKER_KINDS.map(k=>singleMarkerDef(k,t,factor,t.ink,'')).join('');
 const colored=[...usedColoredMarkers.values()].map(({kind,color,key})=>singleMarkerDef(kind,t,factor,color,'-c-'+key)).join('');
 return base+colored;
}
const hexToRgb=h=>/^#[0-9a-f]{6}$/i.test(h??'')?[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)):null;
function tintFill(baseHex,tintHex,ratio){
 const a=hexToRgb(baseHex),b=hexToRgb(tintHex);
 if(!a||!b)return baseHex;
 return '#'+a.map((v,i)=>Math.round(v*(1-ratio)+b[i]*ratio).toString(16).padStart(2,'0')).join('');
}
function nodeSemanticStyle(m,n,t,focus,roleColor){
 if(roleColor)return {fill:roleColor.fill,stroke:roleColor.accent};
 if(focus)return {fill:t.focusFill??t.nodeFill,stroke:t.accent};
 const base=t.regularFill??t.nodeFill,dark=(hexToRgb(t.background)?.reduce((s,v)=>s+v,0)??765)<340,r=dark?.2:.085;
 if(m.composition?.fontProfile!=='ppt-readable')return {fill:base,stroke:t.outline};
 if(m.type==='flowchart'){
  if(n.kind==='start')return {fill:tintFill(base,t.accent,r*1.4),stroke:t.accent};
  if(n.kind==='end'){
   if(/拒绝|取消|失败|终止/.test(n.label))return {fill:tintFill(base,'#DC2626',r*1.2),stroke:dark?'#F87171':'#B91C1C'};
   if(/人工|核对|待处理|异常/.test(n.label))return {fill:tintFill(base,'#D97706',r*1.3),stroke:dark?'#FBBF24':'#B45309'};
   return {fill:tintFill(base,'#0F766E',r*1.2),stroke:dark?'#2DD4BF':'#0F766E'};
  }
  if(n.kind==='decision')return {fill:tintFill(base,'#2563EB',r*.85),stroke:t.outline};
 }else if(m.type==='c4'){
  if(n.kind==='person')return {fill:tintFill(base,'#4338CA',r),stroke:t.outline};
  if(n.kind==='software-system'||n.external)return {fill:tintFill(base,'#64748B',r*1.2),stroke:t.outline};
  if(/PostgreSQL|MySQL|Mongo|Redis|OpenSearch|RabbitMQ|Kafka|S3/i.test(n.technology??'')||/数据库|缓存|消息|凭证库|检索库/.test(n.label))return {fill:tintFill(base,'#0F766E',r),stroke:t.outline};
 }else if(m.type==='network-topology'){
  if(n.kind==='firewall')return {fill:tintFill(base,'#DC2626',r*1.1),stroke:dark?'#F87171':'#B91C1C'};
  if(n.kind==='router'||n.kind==='switch')return {fill:tintFill(base,'#0369A1',r*1.1),stroke:t.outline};
  if(n.kind==='host')return {fill:tintFill(base,'#64748B',r),stroke:t.outline};
 }else if(m.type==='class'){
  if(n.kind==='interface')return {fill:tintFill(base,'#2563EB',r),stroke:t.outline};
  if(n.kind==='abstract')return {fill:tintFill(base,'#7E22CE',r),stroke:t.outline};
  if(n.kind==='enumeration')return {fill:tintFill(base,'#0F766E',r),stroke:t.outline};
 }else if(m.type==='context-map'){
  if(n.kind==='core')return {fill:tintFill(base,t.accent,r*1.15),stroke:t.accent};
  if(n.kind==='supporting')return {fill:tintFill(base,'#0369A1',r*.9),stroke:t.outline};
  if(n.kind==='generic')return {fill:tintFill(base,'#64748B',r*1.1),stroke:t.outline};
 }else if(m.type==='roadmap'&&n.kind==='milestone'){
  return {fill:t.focusFill??tintFill(base,t.accent,r*1.6),stroke:t.accent};
 }
 return {fill:base,stroke:t.outline};
}
function nodeShadow(m,box,n,t,focus,isDark){
 const pseudo=m.type==='state'&&['initial','final'].includes(n.kind)||m.type==='activity'&&['start','end'].includes(n.kind);
 const terminal=m.type==='flowchart'&&['start','end'].includes(n.kind),diamond=n.kind==='decision',ellipse=n.kind==='usecase',actor=m.type==='usecase'&&n.kind==='actor',bar=['fork','join'].includes(n.kind);
 if(m.type==='gantt'||pseudo||bar||actor)return '';
 const accentNode=focus||['start','root','core'].includes(n.kind);
 const dx=t.handDrawnOutline?3.5:0,dy=t.handDrawnOutline?4:3.5;
 const fill=accentNode&&(!isDark||t.handDrawnOutline)?t.accent:(isDark?'#000000':t.ink);
 const opacity=accentNode?(isDark?(t.handDrawnOutline?0.24:0.42):0.13):(isDark?0.36:0.085);
 if(terminal)return `<rect x="${box.x+dx}" y="${box.y+dy}" width="${box.width}" height="${box.height}" rx="${Math.min(box.width,box.height)/2}" fill="${fill}" fill-opacity="${opacity}"/>`;
 if(diamond)return `<path d="M${box.x+dx+box.width/2} ${box.y+dy}L${box.x+dx+box.width} ${box.y+dy+box.height/2}L${box.x+dx+box.width/2} ${box.y+dy+box.height}L${box.x+dx} ${box.y+dy+box.height/2}Z" fill="${fill}" fill-opacity="${opacity}"/>`;
 if(ellipse)return `<ellipse cx="${box.x+dx+box.width/2}" cy="${box.y+dy+box.height/2}" rx="${box.width/2}" ry="${box.height/2}" fill="${fill}" fill-opacity="${opacity}"/>`;
 const rx=m.type==='flowchart'?Math.min(6,box.height*.15):['class','er','dfd'].includes(m.type)?6:t.handDrawnRadius;
 return `<rect x="${box.x+dx}" y="${box.y+dy}" width="${box.width}" height="${box.height}" rx="${rx}" fill="${fill}" fill-opacity="${opacity}"/>`;
}
function flowMarkers(m,t,factor){return m.nodes.map((n,i)=>{const color=dependencyInk({...t,focusText:eventColors(t,i,'query').accent},true).color;return `<marker id="flow-arrow-${i}" viewBox="0 0 20 20" markerWidth="${14*factor}" markerHeight="${14*factor}" refX="18" refY="10" orient="auto-start-reverse" markerUnits="userSpaceOnUse"><path d="M3 3L18 10L3 17" fill="none" stroke="${color}" stroke-width="1.8"/></marker>`;}).join('');}
const legendFor=type=>({
 'domain-model':'根/实体/值对象见类型文字；虚线框=聚合；虚线箭头=跨聚合ID引用；菱形端=整体；两端数字=多重性',
 'event-storming':'command=命令，event=已发生事件，query=查询；分组仅盘点，不表达因果或先后',
 'context-map':'箭头由上游指向下游；ACL=下游防腐层；Shared-Kernel/Partnership为双向关系；core/supporting/generic为核心/支撑/通用域',
 c4:'边界框=所示系统/容器/部署范围；类型文字=抽象层级；实线箭头=使用或通信；强调色=阅读重点；技术与协议来自输入',
 sequence:'实心箭头=同步，开放箭头=异步，虚线箭头=返回；虚线竖线=生命线；短激活条不表示耗时；分支守卫见方括号',
 class:'空心三角指向父类/接口；实心菱形端=组合整体，空心菱形端=聚合整体；虚线=依赖/实现；分隔区=名称/属性/方法',
 activity:'实心圆=开始，靶心=结束，菱形=条件判断，粗条=并行分叉/汇聚；边界=责任泳道',
 state:'实心圆=初态，靶心=终态；箭头标签=触发/守卫；状态描述同一对象生命周期',
 usecase:'人员在系统边界外；椭圆=用例；include指向必选用例，extend指向被扩展用例；虚线箭头无时序含义',
 gantt:'横条=任务日期区间，菱形=零工期里程碑；依赖FS/SS/FF/SF按起止约束；关键任务仅按显式ASAP机械计算',
 er:'PK=主键，FK=外键；关系由外键指向被引用键；端点圆圈=可选，竖杠=一，叉脚=多',
 flowchart:'胶囊=开始/结束，卡片=处理，菱形=判断；箭头=已确认流程方向，标签=条件',
 roadmap:'列=已给定时段，行边界=主题泳道；initiative=事项，milestone=里程碑；不表达精确日期或依赖',
 dfd:'external=外部实体，process=编号加工，开放框store=数据存储；箭头标签=数据流，不表示控制顺序',
 'network-topology':'边界=安全域；实线=主链路，虚线=备用链路；箭头=给定方向；地址/协议/端口来自输入'
}[type]);
/** Render an already validated semantic layout. Geometry acceptance is a separate step. */
const rebalanceBody = Symbol("rebalance unused vertical page padding");
export async function renderSvg(m,layout,style='koala-orange',{outline='hand-drawn',draft=false,caption,captionDetail='',captionFocus=[],[rebalanceBody]:retryPlacement=false}={}){
 await prepareTypography(m);const type=typography(m),header=groupHeaderMetrics(m),{textWidth,linesFor}=textTools(m);
 const t=getTheme(style,{outline});const isDark=(hexToRgb(t.background)?.reduce((s,v)=>s+v,0)??765)<340;if(type.explicit)t.fontFamily=type.fontFamily;if(type.explicit)t.mascot=true;if(m.composition.showMascot!==undefined)t.mascot=m.composition.showMascot;if(type.explicit&&style!=='koala-orange')t.mascot=false;if(m.caption){caption=m.caption.title+(m.caption.assumption?' · 假设':'');captionDetail=m.caption.text??'';captionFocus=m.caption.focus??[];}const compact=m.composition.nodeSizing==='compact'||type.explicit,factor=compact?.6:1,markerFactor=type.explicit?PPT_MARKER_FACTOR:factor,labelSize=type.explicit?type.edge:Math.max(compact?7.2:12,m.composition.minFontSize??(compact?7.2:12)),metaFont=type.explicit?type.body:compact?labelSize:Math.max(13,labelSize),titleFont=type.explicit?type.page:Math.max(28*factor,labelSize),titleY=type.explicit?titleFont+8:compact?Math.max(36*factor,titleFont+6):36,titleGap=type.explicit?8:8*factor,metaGap=type.explicit?6:9*factor;
 const lightGantt=type.explicit&&m.type==='gantt',lightFlow=usesTargetRouteColors(m),c4Signatures=usesC4RouteSignatures(m),defaultPaint=usesDefaultRoutePaint(m);
 const domainRole=m.type==='event-storming'&&m.composition.eventColorMode==='domain-role';
 const hasColoredRoutes=(lightFlow&&layout.edges.some(e=>e.points.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p.x-e.points[i].x,p.y-e.points[i].y),0)>300||(layout.convergences??[]).some(c=>c.owners.includes(e.id))))||(c4Signatures&&m.edges.length>=12)||(defaultPaint&&m.edges.some(e=>defaultRouteColor(m,e,t)!==t.ink));
 const meta=[m.type==='c4'?'C4 '+m.level:m.type,'图例：'+(m.type==='domain-model'&&m.composition.domainLabels==='names-only'?'英文模型名 / 中文名；R角标=聚合根；对象虚线框=值对象；大虚线框=聚合；跨聚合用ID引用':domainRole?'各领域色带独立；浅色命令/较深色事件；查询单贴；多候选事件非同时发生；不表示因果或时间顺序':legendFor(m.type))+(hasColoredRoutes?'；彩色连线=按目标或跨区辅助区分，不改变关系语义':'')+(layout.convergences?.length?'；实心汇合点=同目标支线共用通道，不表示并行等待':'')+(m.composition.crossings==='bridge'?'；跨线拱桥=两关系交叉但不连接':'')+(m.composition.focusDecoration==='ring'?'；外圈仅表示阅读重点，不是系统/安全边界':''),m.context?'上下文：'+m.context:'',m.environment?'环境：'+m.environment:'',layout.presentation?.strategy==='compact-folded-book'?(layout.presentation.columns===3?'布局提示：从左到右三列依次向下、向上、向下；跨列见连接线':'布局提示：左列向下、右列向上；跨列见连接线'):'','范围：'+m.scope].filter(Boolean).join(' · ');
 const scale=Math.max(1,labelSize/14),capX=t.mascot?190:32,longest=(text,size)=>Math.max(0,...(String(text??'').match(/[A-Za-z0-9_:/.-]+|[^\s]/gu)??[]).map(v=>textWidth(v,size)));
 const showMeta=m.composition.showMeta!==false;
 let naturalWidth=Math.max(160,layout.width+24,m.composition.showTitle===false?0:(type.explicit?Math.max(0,...(String(m.title).match(/[A-Za-z0-9_:/.-]+|[^\s]/gu)??[]).map(v=>textWidth(v,titleFont,700,.3))):longest(m.title,titleFont))+64,showMeta?longest(meta,metaFont)+64:0,caption?capX+72+Math.max(longest(caption,Math.max(18,labelSize)),longest(captionDetail,Math.max(13,labelSize))):0,...(m.notes??[]).map(n=>Math.max(160*scale+64,Math.max(longest(n.text,14*scale),longest(n.trigger,14*scale),longest(n.impact,14*scale))+72*scale+64)));
 if(m.composition.targetWidth!==undefined){if(naturalWidth>m.composition.targetWidth)throw Error(`WIDTH_BUDGET: 内容需要宽度${Math.ceil(naturalWidth)}px，目标页宽${m.composition.targetWidth}px；需重新排布`);naturalWidth=m.composition.targetWidth;}
 if(m.composition.canvas?.width){if(m.composition.canvas.width<naturalWidth)throw Error(`CAPACITY: 内容需要宽度至少${Math.ceil(naturalWidth)}，固定宽度仅${m.composition.canvas.width}`);naturalWidth=m.composition.canvas.width;}
 let capLines=[],detailLines=[];for(let attempt=0;attempt<20;attempt++){const capWidth=naturalWidth-capX-32;capLines=caption?linesFor(caption,capWidth-40,Math.max(18,labelSize)):[];detailLines=captionDetail?linesFor(captionDetail,capWidth-40,Math.max(13,labelSize)):[];if(capLines.length+detailLines.length<=4)break;if(m.composition.canvas||naturalWidth*1.3>16384)throw Error('CAPACITY: 底部说明超过可读容量，请放正文或扩画布');naturalWidth*=1.3;}
 const titleLines=m.composition.showTitle===false?[]:linesFor(m.title,naturalWidth-64,titleFont,700,.3),metaLines=!showMeta?[]:(()=>{const maximum=naturalWidth-64, original=linesFor(meta,maximum,metaFont);
  if(!retryPlacement || original.length<2)return original;
  let low=Math.max(48,Math.floor(maximum/original.length)),high=maximum,best=original;
  // Keep the same number of complete lines, but release empty space at both ends.
  while(high-low>2){const width=Math.floor((low+high)/2),test=linesFor(meta,width,metaFont);if(test.length>original.length)low=width;else{best=test;high=width;}}
  return best;
 })(),top=titleY+titleLines.length*(titleFont+titleGap)+metaLines.length*(metaFont+metaGap)+24*factor;
 const notePlans=(m.notes??[]).map(n=>{const target=[...m.nodes,...m.groups,...m.edges].find(v=>v.id===n.anchor);const text=(n.assumption?'假设：':'')+(target?'关于 '+(target.label??target.id)+'：':'')+n.text;return {id:n.id,...renderCallout({kind:n.kind,text,source:n.evidence.map(id=>m.sources[id].location).join('; '),trigger:n.trigger,impact:n.impact,width:(naturalWidth-64)/scale,theme:t})};});
 const capHeight=caption?44+capLines.length*(Math.max(18,labelSize)+6)+detailLines.length*(Math.max(13,labelSize)+7):0,roleZone=type.explicit&&m.type==='flowchart'&&m.composition.crossings==='bridge'&&layout.convergences?.length&&!caption&&!m.notes?.length?0:Math.max(caption?capHeight+48:24,t.mascot&&!type.explicit?150*factor:24*factor),bottom=24*factor+notePlans.reduce((sum,n)=>sum+n.height*scale+16*factor,0)+roleZone;
 const naturalHeight=layout.height+top+bottom;
 const ratio=m.composition.aspectRatio?m.composition.aspectRatio[0]/m.composition.aspectRatio[1]:null;const width=m.composition.canvas?.width??(ratio?Math.max(naturalWidth,naturalHeight*ratio):naturalWidth),height=m.composition.canvas?.height??(ratio?Math.max(naturalHeight,naturalWidth/ratio):naturalHeight);
 if(m.composition.targetWidth!==undefined&&width!==m.composition.targetWidth)throw Error('CAPACITY: 精确目标页宽与显式比例/画布约束无法同时满足；请调整比例或画布约束');
 if(m.composition.maxWidth!==undefined&&Math.ceil(width)>m.composition.maxWidth)throw Error(`WIDTH_BUDGET: 需要宽度${Math.ceil(width)}px，当前上限${m.composition.maxWidth}px；请纵向重排或分图，不整体缩字/裁切`);
 if(width<naturalWidth||height<naturalHeight||width>16384||height>16384)throw Error(`CAPACITY: 需要至少${Math.ceil(naturalWidth)}×${Math.ceil(naturalHeight)}，固定/允许画布仅${width}×${height}；请扩画布或拆图`);
 // A dense captionless page can transfer unused footer padding to its header while
 // keeping the same height. The complete decoration and obstacle search is repeated.
 const availableFooter = type.explicit && !caption && !notePlans.length && m.nodes.length > 12 ? Math.max(0, bottom - 24) : 0;
 const ox=(width-layout.width)/2,oy=top+(retryPlacement ? availableFooter : 0);
 const ns=new Map(m.nodes.map(n=>[n.id,n])),es=new Map(m.edges.map(e=>[e.id,e])),gs=new Map(m.groups.map(g=>[g.id,g]));
 const eventIndex=id=>{let g=gs.get(id),i=0;while(g?.parent&&i++<8)g=gs.get(g.parent);return m.groups.filter(v=>!v.parent).findIndex(v=>v.id===g?.id);};
 const assumption=m.nodes.some(n=>n.assumption)||m.edges.some(e=>e.assumption)||m.groups.some(g=>g.assumption)||m.caption?.assumption||(m.notes??[]).some(n=>n.assumption);
 const usedColoredMarkers=new Map();
 if(defaultPaint||lightGantt){for(const edge of layout.edges??[]){const e=es.get(edge.id);if(!e)continue;const {start,end}=edgeMarkerKinds(m,e);const crossPanel=lightGantt&&ns.get(e.from)?.group!==ns.get(e.to)?.group;const lineColor=lightGantt?dependencyInk(t,crossPanel).color:defaultRouteColor(m,e,t);if(!lineColor||lineColor.toLowerCase()===t.ink.toLowerCase())continue;const key=markerColorKey(lineColor);for(const kind of [start,end])if(kind){const idKey=kind+'|'+key;if(!usedColoredMarkers.has(idKey))usedColoredMarkers.set(idKey,{kind,color:lineColor,key});}}}
 const showTitleAccent=type.explicit&&m.composition.showTitle!==false&&!assumption;
 const titleAccentY=top-15;
 const out=[`<svg xmlns="http://www.w3.org/2000/svg" ${m.composition.targetWidth!==undefined||compact?`width="${width}" height="${height}" `:''}viewBox="0 0 ${width} ${height}" role="img" data-line-style="${m.composition.lineStyle??'orthogonal'}" font-family="${esc(t.fontFamily)}"><title>${esc(m.title)}</title><desc>${esc(m.question)}</desc><defs>${markers(t,markerFactor,usedColoredMarkers)}${lightFlow?flowMarkers(m,t,markerFactor):''}${c4Signatures?c4RouteMarkers(m,t,markerFactor):''}<pattern id="theme-hatch" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V12" stroke="${t.accent}" stroke-width=".8" opacity=".22"/></pattern>${type.explicit?`<pattern id="canvas-dot-grid" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="12" cy="12" r="1.15" fill="${t.ink}" fill-opacity="${isDark?0.13:0.08}"/></pattern>`:''}</defs><rect width="${width}" height="${height}" fill="${t.background}"/>${type.explicit?`<rect data-canvas-texture="true" width="${width}" height="${height}" fill="url(#canvas-dot-grid)" pointer-events="none"/>`:''}${titleLines.map((line,i)=>`<text${type.explicit?` data-page-text="title" text-anchor="middle" `:' '}x="${type.explicit?width/2:32}" y="${titleY+i*(titleFont+titleGap)}" font-size="${titleFont}" font-weight="700" fill="${t.ink}" letter-spacing=".3">${esc(line)}</text>`).join('')}${metaLines.map((line,i)=>`<text${type.explicit?` data-page-text="meta" text-anchor="middle" `:' '}x="${type.explicit?width/2:32}" y="${titleY+titleLines.length*(titleFont+titleGap)+i*(metaFont+metaGap)}" font-size="${metaFont}" fill="${t.ink}" fill-opacity="0.74">${esc(line)}</text>`).join('')}${showTitleAccent?`<rect data-title-accent="true" x="${width/2-28}" y="${titleAccentY}" width="56" height="3" rx="1.5" fill="${t.accent}" fill-opacity="0.72" pointer-events="none"/>`:''}${assumption?`<text${type.explicit?` data-page-text="assumption" text-anchor="middle" `:' '}x="${type.explicit?width/2:width-160}" y="${top-12}" font-size="${labelSize}" fill="${t.focusText??t.accent}">含显式假设</text>`:''}<g transform="translate(${ox} ${oy})">`];

 for(const g of layout.groups){const original=gs.get(g.id),label=original?.label??g.label??'',side=type.explicit&&m.type==='gantt'&&g.sideGanttHeader,groupColor=domainRole?eventColors(t,eventIndex(g.id),'query'):null,groupFont=type.explicit?type.group:Math.max(compact?11:15,labelSize),capHeight=header?.capHeight??(compact?Math.max(28*factor,groupFont*1.3+8*factor):28),groupBaseline=header?.baseline??(compact?9*factor+capHeight/2+groupFont*.4:29),pillStroke=type.explicit?` stroke="${groupColor?.accent??t.accent}" stroke-opacity="0.26" stroke-width="1"`:'';if(side?.lines){const cx=g.x+side.x+side.width/2,cy=g.y+side.y+side.height/2,step=20;out.push(`<g data-group="${esc(g.id)}">${border(g.x,g.y,g.width,g.height,t.regularFill??t.nodeFill,t.accent,false,20,false)}<rect x="${g.x+side.x}" y="${g.y+side.y}" width="${side.width}" height="${side.height}" rx="5" fill="${t.nodeFill}"${pillStroke}/><text text-anchor="middle" dominant-baseline="central" font-size="${groupFont}" font-weight="650" fill="${t.focusText??t.accent}">${side.lines.map((line,index)=>`<tspan x="${cx}" y="${cy+(index-(side.lines.length-1)/2)*step}">${esc(line)}</tspan>`).join('')}</text></g>`);continue;}out.push(`<g data-group="${esc(g.id)}" ${groupColor?`data-domain-color="${groupColor.accent}"`:''}>${border(g.x,g.y,g.width,g.height,groupColor?.fill??t.regularFill??t.nodeFill,groupColor?.accent??t.accent,false,20,m.type==='domain-model','10 6')}<rect x="${side?g.x+side.x-8:g.x+(header?.capX??16*factor)}" y="${side?g.y+side.y-capHeight/2:g.y+(header?.capY??9*factor)}" width="${Math.min(g.width-2*(header?.capX??16*factor),textWidth(label,groupFont,650)+(header?2*header.capPaddingX:28*factor))}" height="${capHeight}" rx="${14*factor}" fill="${t.nodeFill}"${pillStroke}/><text x="${side?g.x+side.x:g.x+(header?.textX??30*factor)}" y="${side?g.y+side.y+groupFont*.35:g.y+groupBaseline}" font-size="${groupFont}" font-weight="650" fill="${groupColor?.accent??t.focusText??t.accent}">${esc(label)}${original?.assumption?' · 假设':''}</text></g>`);}
 if(lightGantt){const grouped=new Map();for(const box of layout.nodes){const gid=ns.get(box.id)?.group;if(!gid)continue;if(!grouped.has(gid))grouped.set(gid,[]);grouped.get(gid).push(box);}for(const [gid,boxes]of grouped){const g=layout.groups.find(v=>v.id===gid);if(!g||boxes.length<2)continue;const rightHeader=g.sideGanttHeader&&g.sideGanttHeader.x>g.width/2,left=g.sideGanttHeader&&!rightHeader?g.x+g.sideGanttHeader.x+g.sideGanttHeader.width+6:g.x+10,right=rightHeader?g.x+g.sideGanttHeader.x-6:g.x+g.width-10,bandW=right-left;if(bandW<=20)continue;const isShared=boxes.some(b=>b.sharedCalendarTask);const rows=[...new Set(boxes.map(b=>b.y))].sort((a,b)=>a-b);rows.forEach((ry,idx)=>{if(idx%2===1){const rowBoxes=boxes.filter(b=>b.y===ry),topY=isShared?ry-2:Math.min(ry-2,...rowBoxes.map(b=>b.textBox?.y??ry-2)),botY=isShared?ry+32:Math.max(ry+32,...rowBoxes.map(b=>b.textBox?b.textBox.y+b.textBox.height:ry+32));out.push(`<rect data-row-guide="true" x="${left}" y="${topY}" width="${bandW}" height="${Math.max(34,botY-topY)}" rx="4" fill="${t.ink}" fill-opacity="0.035"/>`);}});}const sharedList=layout.nodes.filter(b=>b.sharedCalendarTask&&b.textBox).sort((a,b)=>a.textBox.y-b.textBox.y);if(sharedList.length>=2){const tblLeft=Math.min(...sharedList.map(b=>b.textBox.x))-4,tblRight=Math.max(...sharedList.map(b=>b.textBox.x+b.textBox.width))+4;sharedList.forEach((b,idx)=>{if(idx%2===1)out.push(`<rect data-row-guide="true" x="${tblLeft}" y="${b.textBox.y}" width="${tblRight-tblLeft}" height="${b.textBox.height}" rx="3" fill="${t.ink}" fill-opacity="0.035"/>`);});}}
 for(const ring of layout.focusRings??[])out.push(`<ellipse data-focus-decoration="ring" data-focus-node="${esc(ring.node)}" cx="${ring.x+ring.width/2}" cy="${ring.y+ring.height/2}" rx="${ring.width/2-3}" ry="${ring.height/2-3}" fill="${t.focusFill??t.nodeFill}" fill-opacity=".25" stroke="${t.accent}" stroke-width="2.4"/>`);
 if(layout.kind==='sequence'){for(const n of layout.nodes.filter(n=>m.composition.focus.includes(n.id)))out.push(`<rect x="${n.x}" y="${n.y}" width="${n.width}" height="${layout.lifelineBottom-n.y}" rx="18" fill="${t.nodeFill}" opacity=".32"/>`);}
 if(layout.kind==='sequence')for(const n of layout.nodes)out.push(`<path ${type.explicit?`data-lifeline="${esc(n.id)}" `:''}d="M${n.x+n.width/2} ${m.composition.nodeSizing==='adaptive'?n.y+n.height:layout.lifelineTop}V${layout.lifelineBottom}" stroke="${t.ink}" stroke-dasharray="5 5" opacity=".5"/>`);
 for(const f of layout.fragments??[]){out.push(`<g data-fragment="${esc(f.id)}"><rect x="${f.x}" y="${f.y}" width="${f.width}" height="${f.height}" rx="8" fill="none" stroke="${t.ink}"/><text x="${f.x+8}" y="${f.headerY??f.y+22}" font-size="${labelSize}" fill="${t.ink}">${esc(f.kind+' '+f.label+(f.assumption?' · 假设':'')+(f.operands[0]?.inlineHeader?' ['+f.operands[0].guard+']':''))}</text>`);for(const [i,o] of f.operands.entries())out.push(`${i?`<path d="M${f.x} ${o.separatorY??o.y-4}h${f.width}" stroke="${t.ink}" stroke-dasharray="5 4"/>`:''}${i===0&&o.inlineHeader?'':`<text x="${f.x+12}" y="${o.guardY??o.y+18}" font-size="${labelSize}" fill="${t.ink}">[${esc(o.guard)}]</text>`}`);out.push('</g>');}

 for(const tick of layout.ticks??[])out.push(`<text x="${tick.labelX??tick.x}" y="${tick.y??32}" ${tick.anchor==='middle'?'text-anchor="middle"':tick.anchor==='end'?'text-anchor="end"':''} font-size="${labelSize}" fill="${t.ink}">${esc(tick.text)}</text><path d="M${tick.x} ${tick.lineTop??46}V${tick.lineBottom??layout.height-24}" stroke="${t.ink}" opacity="${lightGantt?'.18':'.24'}"/>`);
 for(const a of layout.activations??[])out.push(`<rect data-activation="${esc(a.id)}" x="${a.x}" y="${a.y}" width="${a.width}" height="${a.height}" rx="3" fill="${t.focusFill??t.nodeFill}" stroke="${t.accent}" stroke-width="1.6"/>`);
 for(const edge of layout.edges){const e=es.get(edge.id),dashed=['dependency','realization','return','backup','include','extend'].includes(e.kind)||e.kind==='id-reference';let {start,end}=edgeMarkerKinds(m,e);
  const crossPanel=lightGantt&&ns.get(e.from)?.group!==ns.get(e.to)?.group;
  const routeLength=edge.points.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p.x-edge.points[i].x,p.y-edge.points[i].y),0),colorRoute=lightFlow&&(routeLength>300||(layout.convergences??[]).some(c=>c.owners.includes(e.id)));
  const targetColor=colorRoute?eventColors(t,m.nodes.findIndex(n=>n.id===e.to),'query').accent:null;
  const c4Ink=c4Signatures?c4RouteSignature(m,e,t):null;
  const defaultColor=defaultPaint?defaultRouteColor(m,e,t):null;
  const lightInk=c4Ink??(lightGantt?dependencyInk(t,crossPanel):colorRoute?dependencyInk({...t,focusText:targetColor},true):null),lineColor=lightInk?.color??defaultColor??t.ink,lineWeight=c4Ink?.width??(lightGantt?(crossPanel?1.8:1.6):1.8),lineOpacity=lightInk?.opacity??1;
  if(c4Ink){if(start!=='')throw Error('C4_SIGNATURE_UNEXPECTED_START_MARKER');if(end!=='arrow')throw Error('C4_SIGNATURE_UNEXPECTED_END_MARKER');end='c4-arrow-'+m.edges.indexOf(e);}
  else if(colorRoute){const marker='flow-arrow-'+m.nodes.findIndex(n=>n.id===e.to);if(end==='arrow')end=marker;if(start==='arrow')start=marker;}
  else if((defaultPaint||lightGantt)&&lineColor.toLowerCase()!==t.ink.toLowerCase()){const suffix='-c-'+markerColorKey(lineColor);if(start)start+=suffix;if(end)end+=suffix;}
  out.push(`<g data-edge="${esc(e.id)}" data-endpoints="${esc(e.from)} ${esc(e.to)}" data-rounded-count="${(layout.roundedCorners??[]).filter(c=>c.edge===e.id).length}"><path d="${pathData(edge.points,(layout.bridges??[]).filter(b=>b.horizontal===edge.id),(layout.roundedCorners??[]).filter(c=>c.edge===edge.id),legacyTerminalZeros(m,layout,e,edge.points))}" fill="none"${c4Ink?` data-route-signature="${esc(e.id)}"`:""} stroke="${lineColor}" stroke-width="${lineWeight}" ${lightInk?`stroke-opacity="${lineOpacity}"`:""} stroke-linecap="round" stroke-linejoin="round" ${dashed?'stroke-dasharray="6 5"':''} ${start?`marker-start="url(#${start})"`:''} ${end?`marker-end="url(#${end})"`:''}/>`);
  for(const l of edge.labels){const hasKey=Boolean(colorRoute||c4Ink),textPadX=l.paddingX??(hasKey?8.0:5*factor),chipStroke=type.explicit?` stroke="${hasKey?lineColor:t.outline}" stroke-opacity="${isDark?0.34:0.24}" stroke-width="0.9"`:'';out.push(`<rect x="${l.x}" y="${l.y}" width="${l.width}" height="${l.height}" rx="${type.explicit?6:5}" fill="${t.background}"${chipStroke}/>${hasKey?`<line${c4Ink?` data-route-signature="${esc(e.id)}" stroke-opacity="${c4Ink.keyOpacity}"`:''} data-label-line-key="${esc(e.to)}" x1="${l.x+LABEL_KEY_OFFSET_X}" y1="${l.y+2}" x2="${l.x+LABEL_KEY_OFFSET_X}" y2="${l.y+l.height-2}" stroke="${lineColor}" stroke-width="${LABEL_KEY_WIDTH}"/>`:""}${l.text.split('\n').map((line,i)=>`<text x="${l.x+textPadX}" y="${l.y+(l.size??labelSize)+3*factor+i*((l.size??labelSize)+edgeLineGap(m,l.size??labelSize))}" font-size="${l.size??labelSize}" fill="${t.ink}">${esc(line)}</text>`).join('')}`);}out.push('</g>');
 }
 for(const convergence of layout.convergences??[]){const targetColor=eventColors(t,m.nodes.findIndex(n=>n.id===convergence.target),'query').accent,ink=dependencyInk({...t,focusText:targetColor},true);out.push(`<g data-convergence="${esc(convergence.id)}" data-target="${esc(convergence.target)}" data-owners="${esc(convergence.owners.join(' '))}">${convergence.junctions.map(j=>`<circle data-junction-owners="${esc(j.owners.join(' '))}" cx="${j.point.x}" cy="${j.point.y}" r="3" fill="${ink.color}"/>`).join('')}</g>`);}
 for(const bridge of layout.bridges??[]){const edge=es.get(bridge.horizontal),dashed=['dependency','realization','return','backup','include','extend'].includes(edge.kind)||edge.kind==='id-reference',d=arcData(bridge),ganttCrossPanel=lightGantt&&ns.get(edge.from)?.group!==ns.get(edge.to)?.group,ganttInk=lightGantt?dependencyInk(t,ganttCrossPanel):null,ownerRoute=layout.edges.find(e=>e.id===bridge.horizontal),flowColored=lightFlow&&(ownerRoute.points.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p.x-ownerRoute.points[i].x,p.y-ownerRoute.points[i].y),0)>300||(layout.convergences??[]).some(c=>c.owners.includes(edge.id))),bridgeDefaultColor=defaultPaint?defaultRouteColor(m,edge,t):null,bridgeInk=(c4Signatures?c4RouteSignature(m,edge,t):null)??ganttInk??(flowColored?dependencyInk({...t,focusText:eventColors(t,m.nodes.findIndex(n=>n.id===edge.to),'query').accent},true):null),bridgeStroke=bridgeInk?.color??bridgeDefaultColor??t.ink,bridgeWeight=bridgeInk?.width??(lightGantt?(ganttCrossPanel?1.8:1.6):1.8);out.push(`<g data-bridge="${bridge.id}" data-owner-edge="${bridge.horizontal}" data-cross-edge="${bridge.vertical}"><path d="${d}" fill="none" stroke="${t.background}" stroke-width="6"/><path d="${d}" fill="none" stroke="${bridgeStroke}" stroke-width="${bridgeWeight}" ${bridgeInk?`stroke-opacity="${bridgeInk.opacity}"`:''} ${dashed?'stroke-dasharray="6 5"':''}/></g>`);}

 if(type.explicit){const shadows=layout.nodes.map(box=>{const n=ns.get(box.id);return nodeShadow(m,box,n,t,m.composition.focus.includes(n.id),isDark);}).filter(Boolean);if(shadows.length)out.push(`<g data-card-shadows="true" pointer-events="none" aria-hidden="true">${shadows.join('')}</g>`);}

 for(const box of layout.nodes){const n=ns.get(box.id),focus=m.composition.focus.includes(n.id),roleColor=domainRole?eventColors(t,eventIndex(n.group),n.kind):null,{fill,stroke}=nodeSemanticStyle(m,n,t,focus,roleColor);
  const textBox=box.textBox??{x:box.x,y:box.y,width:box.width,height:box.height};
  out.push(`<g data-node="${esc(n.id)}" data-kind="${n.kind}" ${['adaptive','compact'].includes(m.composition.nodeSizing)?`data-sizing="${m.composition.nodeSizing}"`:''} ${roleColor?`data-domain-color="${roleColor.accent}" data-event-role="${n.kind}"`:''} data-text-box='${JSON.stringify(textBox)}'>`);
  const pseudo=m.type==='state'&&['initial','final'].includes(n.kind)||m.type==='activity'&&['start','end'].includes(n.kind);
  const terminal=m.type==='flowchart'&&['start','end'].includes(n.kind),diamond=n.kind==='decision',ellipse=n.kind==='usecase',actor=m.type==='usecase'&&n.kind==='actor',bar=['fork','join'].includes(n.kind);
  if(m.type==='gantt'){if(n.kind==='milestone')out.push(`<path d="M${box.x} ${box.y+15}l9-9 9 9-9 9Z" fill="${t.accent}" stroke="${t.ink}"/>`);else out.push(`<rect x="${box.x}" y="${box.y}" width="${box.width}" height="30" rx="${box.sharedCalendarTask?1:5}" fill="${focus?t.accent:t.nodeFill}" stroke="${stroke}"/>`);}
  else if(pseudo){const cx=m.composition.direction==='DOWN'?box.x+box.width-30:box.x+box.width/2,cy=box.y+22;out.push(`<circle cx="${cx}" cy="${cy}" r="${['final','end'].includes(n.kind)?15:10}" fill="${['final','end'].includes(n.kind)?t.background:t.ink}" stroke="${t.ink}" stroke-width="2"/>${['final','end'].includes(n.kind)?`<circle cx="${cx}" cy="${cy}" r="10" fill="${t.ink}"/>`:''}`);}
  else if(bar){const cx=m.composition.direction==='DOWN'?box.x+box.width-30:box.x+box.width/2;out.push(m.composition.direction==='DOWN'?`<rect x="${cx-25}" y="${box.y+18}" width="50" height="8" rx="2" fill="${t.ink}"/>`:`<rect x="${cx-4}" y="${box.y+7}" width="8" height="30" rx="2" fill="${t.ink}"/>`);}
  else if(terminal){out.push(border(box.x,box.y,box.width,box.height,fill,stroke,false,Math.min(box.width,box.height)/2));if(t.handDrawnOutline)out.push(`<rect x="${box.x+2}" y="${box.y+1}" width="${box.width-4}" height="${box.height-3}" rx="${Math.min(box.width-4,box.height-3)/2}" fill="none" stroke="${stroke}" stroke-width=".7"/>`);}else if(diamond)out.push(`<path d="M${box.x+box.width/2} ${box.y}L${box.x+box.width} ${box.y+box.height/2}L${box.x+box.width/2} ${box.y+box.height}L${box.x} ${box.y+box.height/2}Z" fill="${fill}" stroke="${stroke}" stroke-width="2"/>`);
  else if(actor){const cx=m.composition.direction==='DOWN'?box.x+box.width-32:box.x+box.width/2;out.push(`<circle cx="${cx}" cy="${box.y+18}" r="12" fill="${t.background}" stroke="${t.ink}" stroke-width="2"/><path d="M${cx} ${box.y+30}v30m-22-15h44m-22 15l-18 22m18-22l18 22" fill="none" stroke="${t.ink}" stroke-width="2"/>`);}
  else if(ellipse)out.push(`<ellipse cx="${box.x+box.width/2}" cy="${box.y+box.height/2}" rx="${box.width/2}" ry="${box.height/2}" fill="${fill}" stroke="${stroke}" stroke-width="1.8"/>`);
  else if(m.type==='dfd'&&n.kind==='store')out.push(`<path d="M${box.x+box.width} ${box.y}H${box.x}V${box.y+box.height}H${box.x+box.width}" fill="${fill}" stroke="${stroke}" stroke-width="2"/><path d="M${box.x+9} ${box.y}v${box.height}" stroke="${stroke}"/>`);
  else out.push(border(box.x,box.y,box.width,box.height,fill,stroke,t.handDrawnOutline,type.explicit&&m.type==='flowchart'?Math.min(6,box.height*.15):['class','er','dfd'].includes(m.type)?6:t.handDrawnRadius,m.type==='domain-model'&&m.composition.domainLabels==='names-only'&&n.kind==='value-object'));

  // Decorative fills stay inside standard semantic shapes; glyphs and timeline bars retain their notation.
  if(!pseudo&&!bar&&!actor&&m.type!=='gantt'){
   if(t.hatch&&focus){const clip='hatch-'+n.id,mask=diamond?`<path d="M${box.x+box.width/2} ${box.y+2}L${box.x+box.width-2} ${box.y+box.height/2}L${box.x+box.width/2} ${box.y+box.height-2}L${box.x+2} ${box.y+box.height/2}Z"/>`:ellipse?`<ellipse cx="${box.x+box.width/2}" cy="${box.y+box.height/2}" rx="${box.width/2-2}" ry="${box.height/2-2}"/>`:`<rect x="${box.x+2}" y="${box.y+2}" width="${box.width-4}" height="${box.height-4}" rx="${terminal?Math.min(box.width,box.height)/2:16}"/>`;out.push(`<clipPath id="${clip}">${mask}</clipPath><rect data-hatch="true" x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" fill="url(#theme-hatch)" clip-path="url(#${clip})"/>`);}
   if(t.treatment==='sticky'&&!diamond&&!ellipse&&!terminal&&!(m.type==='dfd'&&n.kind==='store'))out.push(`<path data-fold="true" d="M${box.x+box.width-16} ${box.y+2}l14 14h-14Z" fill="${t.background}" stroke="${t.accent}" stroke-width="1"/>`);
  }

  const sizing=nodeSizing(m,n),iconChoice=type.explicit?nodeIconChoice(n,m):null,centered=sizing.adaptive&&!actor&&!pseudo&&!bar&&(m.type!=='gantt'||type.explicit);
  const insetX=diamond||ellipse||terminal?(box.width-box.contentWidth)/2:0,insetY=diamond||ellipse||terminal?(box.height-box.contentHeight)/2:0;
  const rootBadge=m.type==='domain-model'&&m.composition.domainLabels==='names-only'&&n.kind==='root'?rootBadgeMetrics(m):null;
  let tx=centered?textBox.x+(textBox.width-(rootBadge?.reserve??0))/2:textBox.x+sizing.padding+insetX,textY=textBox.y+Math.max(sizing.compact?12:sizing.adaptive?20:26,(box.lines[0]?.size??16)+(sizing.compact?2.4:sizing.adaptive?4:6))+insetY+(m.composition.direction==='DOWN'?0:actor?(type.explicit?84:64):pseudo?42:bar?(type.explicit?42:24):0);
  const adaptiveIcon=centered&&(type.explicit?Boolean(iconChoice):(n.technology||(!(m.type==='domain-model'&&m.composition.domainLabels==='names-only'&&!n.icon)&&nodeIcon(n,m)))),adaptiveTextHeight=box.lines.reduce((sum,l)=>sum+l.size,0)+Math.max(0,box.lines.length-1)*sizing.lineGap;
  if(centered)textY=textBox.y+insetY+(box.contentHeight-adaptiveTextHeight-(adaptiveIcon?sizing.iconBlock:0)-(n.status?statusBadgeMetrics(n.status).height*Math.max(1,labelSize/12)+sizing.lineGap:0))/2+(box.lines[0]?.size??12)/2;
  if(m.type!=='gantt'&&!pseudo&&!bar&&!actor&&!(type.explicit&&m.type==='c4'&&box.inlineC4Header)){
   const generic=m.type==='domain-model'&&m.composition.domainLabels==='names-only'&&!n.icon?null:nodeIcon(n,m);
   const iconX=centered?box.x+(box.width-sizing.iconSize)/2:box.x+18+insetX,iconY=centered?textY-(box.lines[0]?.size??12)/2:box.y+(sizing.adaptive?9:12)+insetY;
   const symbol=type.explicit?(iconChoice?.kind==='technology'?await iconImage(iconChoice.name,iconX,iconY,sizing.iconSize,{style}):iconChoice?.kind==='family'?await preparedImage('family',iconChoice.name,iconX,iconY,sizing.iconSize,{style,outline:t.outlineMode??(t.handDrawnOutline?'hand-drawn':'normal')}):null):(n.technology?await iconImage(n.technology,(centered?box.x+(box.width-sizing.iconSize)/2:box.x+18+insetX),(centered?textY-(box.lines[0]?.size??12)/2:box.y+(sizing.adaptive?9:12)+insetY),sizing.iconSize,{style}):generic?await preparedImage('family',generic,(centered?box.x+(box.width-sizing.iconSize)/2:box.x+18+insetX),(centered?textY-(box.lines[0]?.size??12)/2:box.y+(sizing.adaptive?9:12)+insetY),sizing.iconSize,{style,...(type.explicit?{outline:t.outlineMode??(t.handDrawnOutline?'hand-drawn':'normal')}:{})}):null);
   if(symbol){out.push(symbol);textY+=sizing.iconBlock;}
  }
  if(n.status){const badgeScale=Math.max(1,labelSize/12);out.push(`<g transform="translate(${centered?tx-statusBadgeMetrics(n.status).center*badgeScale:tx} ${textY-(box.lines[0]?.size??16)/(centered?2:1)}) scale(${badgeScale})">${statusBadge(n.status,{ink:t.ink,accent:t.accent})}</g>`);textY+=centered?statusBadgeMetrics(n.status).height*badgeScale+sizing.lineGap:30*badgeScale;}
  if(m.type==='domain-model'&&m.composition.domainLabels==='names-only'&&n.kind==='root'){const rx=rootBadge?box.x+box.width-rootBadge.rightInset-rootBadge.width:box.x+box.width-16,ry=rootBadge?box.y+rootBadge.baseline:box.y+17,rf=rootBadge?.font??12,rw=rootBadge?.width??9;if(type.explicit)out.push(`<g data-root-badge-bg="true" aria-hidden="true"><rect x="${rx-3.5}" y="${ry-rf+0.5}" width="${rw+7}" height="${rf+3.5}" rx="4" fill="${tintFill(fill,t.accent,isDark?0.28:0.14)}" stroke="${t.accent}" stroke-opacity="0.55" stroke-width="0.9"/></g>`);out.push(`<text data-root-badge="true" x="${rx}" y="${ry}" font-size="${rf}" font-weight="700" fill="${t.focusText??t.accent}">R</text>`);}
  const inlineC4=type.explicit&&m.type==='c4'&&box.inlineC4Header,inlineEr=type.explicit&&m.type==='er'&&box.inlineTypeHeader;
  const inlineGantt=type.explicit&&m.type==='gantt'&&box.inlineGanttCaption;
  const descOpacityAttr=type.explicit&&!roleColor?` fill-opacity="${isDark?0.82:0.76}"`:'';
  if(inlineGantt){
   if(inlineGantt.positions.length!==box.lines.length||inlineGantt.positions.some(p=>![p.x,p.y].every(Number.isFinite)))throw Error('GANTT_INLINE_CAPTION: complete finite source text positions required');
   for(const [i,line]of box.lines.entries()){const p=inlineGantt.positions[i];out.push(`<text x="${textBox.x+p.x}" y="${textBox.y+p.y}" text-anchor="middle" dominant-baseline="central" data-text-role="${line.role==='name'?'name':'description'}" font-size="${line.size}" font-weight="${line.role==='name'?700:400}" fill="${line.role==='name'&&focus?(t.focusText??t.accent):t.ink}"${line.role==='name'?'':descOpacityAttr}>${esc(line.text)}</text>`);}
  }else if(inlineC4){
   if(inlineC4.positions.length!==box.lines.length||Boolean(inlineC4.icon)!==Boolean(iconChoice))throw Error('C4_INLINE_HEADER: all original rows and the original source icon must be positioned');
   if(inlineC4.icon){const p=inlineC4.icon,symbol=iconChoice.kind==='technology'?await iconImage(iconChoice.name,box.x+p.x,box.y+p.y,p.size,{style}):await preparedImage('family',iconChoice.name,box.x+p.x,box.y+p.y,p.size,{style,outline:t.outlineMode??(t.handDrawnOutline?'hand-drawn':'normal')});out.push(symbol);}
   for(const [i,line]of box.lines.entries()){const p=inlineC4.positions[i];out.push(`<text x="${box.x+p.x}" y="${box.y+p.y}" text-anchor="${p.anchor==='middle'?'middle':'start'}" dominant-baseline="central" data-text-role="${line.role==='name'?'name':'description'}" font-size="${line.size}" font-weight="${line.role==='name'?700:400}" fill="${line.role==='name'&&focus?(t.focusText??t.accent):t.ink}"${line.role==='name'?'':descOpacityAttr}>${esc(line.text)}</text>`);}
  }else if(inlineEr){
   if(inlineEr.positions.length!==box.lines.length)throw Error('ER_INLINE_HEADER: every original row needs a position');
   out.push(`<path data-compartment="true" d="M${box.x+1} ${box.y+inlineEr.separatorY}h${box.width-2}" stroke="${stroke}" opacity=".5"/>`);
   if(inlineEr.fieldDividerX!==undefined)out.push(`<path data-compartment="true" d="M${box.x+inlineEr.fieldDividerX} ${box.y+inlineEr.separatorY+3}V${box.y+box.height-sizing.paddingY}" stroke="${stroke}" opacity=".35"/>`);
   for(const [i,line]of box.lines.entries()){const pos=inlineEr.positions[i];out.push(`<text x="${box.x+pos.x}" y="${box.y+pos.y}" text-anchor="${pos.anchor==='middle'?'middle':'start'}" dominant-baseline="central" data-text-role="${line.role==='name'?'name':'description'}" font-size="${line.size}" font-weight="${line.role==='name'?700:400}" fill="${line.role==='name'&&focus?(t.focusText??t.accent):t.ink}"${line.role==='name'?'':descOpacityAttr}>${esc(line.text)}</text>`);}
  }else{
  let previousRole;for(const [lineIndex,line] of box.lines.entries()){if(['class','er'].includes(m.type)&&line.role&&previousRole&&line.role!==previousRole)out.push(`<path ${centered?'data-compartment="true"':''} d="M${box.x+1} ${textY-(centered?line.size/2+sizing.lineGap/2:17)}h${box.width-2}" stroke="${stroke}" opacity=".5"/>`);out.push(`<text x="${centered&&['class','er'].includes(m.type)&&line.role!=='name'?textBox.x+sizing.padding+insetX:tx}" y="${textY}" ${centered?(["class","er"].includes(m.type)&&line.role!=="name"?'dominant-baseline="central"':'text-anchor="middle" dominant-baseline="central"'):''} data-text-role="${line.role==='name'?'name':'description'}" font-size="${line.size}" font-weight="${line.role==='name'?700:400}" ${n.kind==='abstract'&&line.role==='name'?'font-style="italic"':''} fill="${roleColor?roleColor.ink:line.role==='name'&&focus?(t.focusText??t.accent):t.ink}"${line.role==='name'?'':descOpacityAttr}>${esc(line.text)}</text>`);textY+=centered?line.size/2+sizing.lineGap+(box.lines[lineIndex+1]?.size??line.size)/2:line.size+sizing.lineGap;previousRole=line.role??previousRole;}
  }

  out.push('</g>');
  if(type.explicit&&m.type==='gantt'&&box.ganttBarIdentifier){const p=box.ganttBarIdentifier;if(p.text!==n.id||p.size!==12||![p.x,p.y].every(Number.isFinite))throw Error('GANTT_TASK_IDENTIFIER: source ID and finite position required');out.push(`<g data-gantt-bar-identifier="${esc(n.id)}"><text x="${p.x}" y="${p.y}" text-anchor="middle" dominant-baseline="central" font-size="12" fill="${focus?(t.focusText??t.ink):t.ink}">${esc(n.id)}</text></g>`);}
 }
 out.push('</g>');
 let noteY=top+layout.height+24;for(const note of notePlans){out.push(`<g data-note="${esc(note.id)}" transform="translate(32 ${noteY}) scale(${scale})">${note.svg}</g>`);noteY+=note.height*scale+16;}
 if(caption){const cx=t.mascot?190:32,cw=width-cx-32,markup=emphasizedLines(caption,capLines,captionFocus,t.focusText??t.accent),cy=height-capHeight-24;out.push(`<g data-caption="true">`+border(cx,cy,cw,capHeight,t.captionFill??t.nodeFill,t.accent,t.handDrawnOutline));for(const [i,line] of markup.entries())out.push(`<text x="${cx+20}" y="${cy+32+i*(Math.max(18,labelSize)+6)}" font-size="${Math.max(18,labelSize)}" font-weight="650" fill="${t.ink}">${line}</text>`);for(const [i,line] of detailLines.entries())out.push(`<text x="${cx+20}" y="${cy+38+capLines.length*(Math.max(18,labelSize)+6)+i*(Math.max(13,labelSize)+7)}" font-size="${Math.max(13,labelSize)}" fill="${t.ink}">${esc(line)}</text>`);out.push('</g>');}
 const decorationAllowed=type.explicit&&style!=='koala-orange'&&m.composition.showMascot!==false;
 if(t.mascot||decorationAllowed){
  // All coordinates are final canvas coordinates. Conservative boxes protect
  // group interiors and the full routed stroke, including arrowheads/curves.
  const obstacles=[],box=(x,y,w,h,pad=0)=>obstacles.push({x:x-pad,y:y-pad,width:w+2*pad,height:h+2*pad});
  for(const [i,line] of titleLines.entries())box(type.explicit?width/2-(textWidth(line,titleFont,700,.3))/2:32,titleY+i*(titleFont+titleGap)-titleFont,type.explicit?textWidth(line,titleFont,700,.3):textWidth(line,titleFont)+line.length*.3,titleFont*1.3,2);
  for(const [i,line] of metaLines.entries())box(type.explicit?width/2-textWidth(line,metaFont)/2:32,titleY+titleLines.length*(titleFont+titleGap)+i*(metaFont+metaGap)-metaFont,textWidth(line,metaFont),metaFont*1.3,2);
  if(showTitleAccent)box(width/2-28,titleAccentY,56,3,2);
  if(assumption)box(type.explicit?width/2-textWidth('含显式假设',labelSize)/2:width-160,top-12-labelSize,type.explicit?textWidth('含显式假设',labelSize):160,labelSize*1.4,2);
  if(!type.explicit&&(layout.kind==='sequence'||m.type==='gantt'||m.type==='roadmap'))box(ox,oy,layout.width,layout.height,3);
  else {
   for(const b of [...layout.nodes,...layout.groups,...(layout.focusRings??[]),...(layout.fragments??[]),...(layout.activations??[])])box(ox+b.x,oy+b.y,b.width,b.height,4);
   for(const n of layout.nodes){if(!n.inlineGanttCaption)continue;const r=n.textBox,x=Math.min(n.x,r.x),y=Math.min(n.y,r.y);box(ox+x,oy+y,Math.max(n.x+n.width,r.x+r.width)-x,Math.max(n.y+n.height,r.y+r.height)-y,4);}
   for(const e of layout.edges){for(const l of e.labels??[])box(ox+l.x,oy+l.y,l.width,l.height,3);
    for(let i=1;i<e.points.length;i++){const a=e.points[i-1],b=e.points[i];box(ox+Math.min(a.x,b.x),oy+Math.min(a.y,b.y),Math.abs(a.x-b.x),Math.abs(a.y-b.y),14*markerFactor+2);}}
   for(const c of layout.convergences??[])for(const j of c.junctions)box(ox+j.point.x-5,oy+j.point.y-5,10,10,4);
   for(const b of layout.bridges??[])box(ox+b.x-b.radius,oy+b.y-12,b.radius*2,24,3);
   if(layout.kind==='sequence')for(const n of layout.nodes){const start=m.composition.nodeSizing==='adaptive'?n.y+n.height:layout.lifelineTop;box(ox+n.x+n.width/2-1,oy+start,2,Math.max(0,layout.lifelineBottom-start),2);}
   for(const tick of layout.ticks??[]){const tw=textWidth(tick.text,labelSize),tx=ox+(tick.labelX??tick.x)-(tick.anchor==='middle'?tw/2:tick.anchor==='end'?tw:0);box(tx,oy+(tick.y??32)-labelSize,tw,labelSize*1.4,3);const start=tick.lineTop??46;box(ox+tick.x-.5,oy+start,1,Math.max(0,(tick.lineBottom??layout.height-24)-start),1);}
  }
  let noteObstacleY=top+layout.height+24;for(const n of notePlans){box(32,noteObstacleY,naturalWidth-64,n.height*scale,3);noteObstacleY+=n.height*scale+16;}
  if(caption)box(190,height-capHeight-24,width-222,capHeight,3);
  if(decorationAllowed){const decoration=await themeWhitespaceDecoration({width,height,obstacles,whitespaceBounds:{x:32,y:top,width:width-64,height:Math.max(0,height-top-24)},focus:{x:ox,y:oy,width:layout.width,height:layout.height},theme:t,style,model:m,prepareImage:preparedImage});if(decoration)out.push(decoration.svg);}
  else {
  const mascotFactor=type.explicit?1:factor,plan={width:width/mascotFactor,height:height/mascotFactor,...(type.explicit?{whitespaceBounds:{x:24,y:oy,width:width-48,height:layout.height},focus:{x:ox,y:oy,width:layout.width,height:layout.height},...(m.nodes.length>12?{preferredSizes:[128,108,88]}:{})}:{}),obstacles:obstacles.map(b=>({x:b.x/mascotFactor,y:b.y/mascotFactor,width:b.width/mascotFactor,height:b.height/mascotFactor}))};let pos=placeMascot(plan);
  if(!pos.placed&&type.explicit)pos=placeMascot({...plan,whitespaceBounds:{x:24,y:24,width:width-48,height:height-48}});
  if(!pos.placed&&!retryPlacement&&availableFooter>0)return renderSvg(m,layout,style,{outline,draft,caption,captionDetail,captionFocus,[rebalanceBody]:true});
  if(!pos.placed)throw Error('CAPACITY: '+pos.reason+'；新PPT不能为角色追加尾部或扩高画布');
  const choice=selectMascot(m);out.push(`<g data-mascot-choice="${choice.pose}" data-mascot-selection="${choice.reason}">`+placedMascotSvg(pos,await preparedImage('mascots',choice.pose,0,0,pos.width*mascotFactor,{style}),{factor:mascotFactor,state:choice.pose})+'</g>');
  }
 }

 out.push('</svg>');return {svg:out.join(''),width,height,naturalWidth,naturalHeight};
}
