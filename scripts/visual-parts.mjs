import {readFile} from 'node:fs/promises';
import {selectDecorationIcon} from './semantic-icons.mjs';
import {escapeXml} from './xml-text.mjs';
import {wrapCjkSync} from './cjk-wrap.mjs';
export const DECORATION_MIN_SIZE=72,DECORATION_MAX_SIZE=104,MIN_MASCOT_SIZE=64;
export const STATUS_LABELS=Object.freeze({pending:'未开始',running:'进行中',complete:'完成',warning:'风险',failed:'失败',review:'待复核',unknown:'未知'});
export const KOALA_LABELS=Object.freeze({thinking:'思考',explaining:'讲解',checking:'检查',waiting:'等待',success:'完成',alert:'警觉',confused:'困惑',failure:'失败',celebrating:'庆祝'});
export function statusBadgeMetrics(state){if(!Object.hasOwn(STATUS_LABELS,state))throw Error('未知状态：'+state);const left={pending:2,running:2,complete:2,warning:1,failed:3,review:2,unknown:5}[state],right=21+STATUS_LABELS[state].length*12;return {left,right,width:right-left,center:(left+right)/2,height:16};}
export function statusBadge(state,{x=0,y=0,ink='#111111',accent='#FF6A00'}={}){
 if(!Object.hasOwn(STATUS_LABELS,state))throw Error('未知状态：'+state);
 const marks={pending:'<circle cx="8" cy="8" r="6"/>',running:'<path d="M8 2a6 6 0 1 1-6 6"/><path d="M8 4v4l3 2"/>',complete:'<path d="M2 8l4 4 8-9"/>',warning:'<path d="M8 1L15 14H1Z M8 5v4 M8 11v1"/>',failed:'<path d="M3 3l10 10 M13 3L3 13"/>',review:'<path d="M2 7a6 6 0 0 1 11-3 M13 1v4H9 M14 9a6 6 0 0 1-11 3 M3 15v-4h4"/>',unknown:'<path d="M5 5a3 3 0 1 1 5 2c-2 1-2 2-2 3 M8 13v1"/>'};
 return `<g data-status="${state}" transform="translate(${x} ${y})"><g fill="none" stroke="${accent}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${marks[state]}</g><text x="21" y="12" font-size="12" fill="${ink}">${STATUS_LABELS[state]}</text></g>`;
}
export function renderKoala({x=0,y=0,accent='#FF6A00',secondary=null,state='explaining'}={}){
 if(!Object.hasOwn(KOALA_LABELS,state))throw Error('未知考拉状态：'+state);
 const happy=['success','celebrating','explaining'].includes(state);
 const eyes=happy?'<path d="M31 30q5-6 10 0 M65 30q5-6 10 0"/>':state==='failure'?'<path d="M32 29l9 4 M65 33l9-4"/>':'<circle cx="36" cy="31" r="2" fill="#111111"/><circle cx="70" cy="31" r="2" fill="#111111"/>';
 const mouth=state==='failure'?'<path d="M46 54q7-7 14 0"/>':state==='confused'?'<path d="M47 52l5-2 5 2 5-2"/>':'<path d="M47 52q6 5 12-1"/>';
 let action='<path d="M73 68q16-4 23-22q7-4 9 3q-7 27-30 34" fill="white"/>';
 if(state==='thinking')action='<path d="M72 76Q87 64 65 52l-6 6q17 9 5 15" fill="white"/>';
 if(state==='checking')action=`<path d="M72 77l17-12"/><circle cx="94" cy="49" r="11" fill="white" stroke="${accent}"/><path d="M86 58l-9 12" stroke="${accent}" stroke-width="4"/>`;
 if(state==='waiting')action=`<path d="M72 77l12-2"/><circle cx="94" cy="69" r="14" fill="white" stroke="${accent}"/><path d="M94 60v10l7 3"/>`;
 if(state==='success')action=`<path d="M72 77l12-5"/><rect x="82" y="50" width="25" height="31" rx="3" fill="white"/><path d="M86 65l6 6 11-14" stroke="${accent}" stroke-width="3"/>`;
 if(state==='alert')action=`<path d="M72 77l15-8"/><path d="M95 43l14 28H81Z" fill="white" stroke="${accent}"/><path d="M95 52v9 M95 65v1"/><path d="M29 23l12 3 M65 26l12-3"/>`;
 if(state==='confused')action=`<path d="M72 78l20-5"/><path d="M89 48q0-12 11-9q10 5-3 13v6 M97 65v1" stroke="${accent}"/><path d="M28 22l13 3"/>`;
 if(state==='failure')action=`<path d="M72 77l12-5"/><rect x="82" y="50" width="25" height="31" rx="3" fill="white"/><path d="M88 59l13 14 M101 59L88 73" stroke="${accent}"/>`;
 if(state==='celebrating')action=`<path d="M33 74Q12 65 12 47 M73 68q16-4 23-22q7-4 9 3q-7 27-30 34" fill="white"/><path d="M5 30l4 2-1 5-4-3-4 2 1-5-1-3Z M100 18l4 2 1 5-5-2-3 2 1-4-2-3Z" fill="${accent}" stroke="${accent}"/>`;
 return `<g data-mascot="koala" data-koala-state="${state}" aria-label="${escapeXml(KOALA_LABELS[state])}考拉，非业务节点" transform="translate(${x} ${y})" stroke="#111111" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="24" cy="24" rx="16" ry="19" fill="white"/><ellipse cx="79" cy="24" rx="16" ry="19" fill="white"/><ellipse cx="52" cy="31" rx="29" ry="27" fill="white"/><g fill="none">${eyes}<ellipse cx="53" cy="39" rx="7" ry="10" fill="#111111"/>${mouth}</g><path d="M34 57q-9 26 1 44h37q7-23-2-43" fill="white"/>${action}<path d="M39 61h28" stroke="${accent}" stroke-width="6"/>${secondary?`<circle cx="52" cy="77" r="3" stroke="none" fill="${secondary}"/>`:''}</g>`;
}
const overlap=(a,b,gap=0)=>a.x<b.x+b.width+gap&&a.x+a.width+gap>b.x&&a.y<b.y+b.height+gap&&a.y+a.height+gap>b.y;
/** Place only against supplied geometry; an upstream layout must supply all text/routes/boundaries. */
export function placeMascot({width,height,obstacles=[],focus,preferredSizes,padding=24,allowShrink=true,whitespaceBounds}){
 if(![width,height,padding].every(Number.isFinite)||width<=0||height<=0||padding<0)throw Error('无效考拉画布尺寸');
 for(const o of obstacles)if(![o.x,o.y,o.width,o.height].every(Number.isFinite)||o.width<0||o.height<0)throw Error('无效避让区域');
 if(preferredSizes&&(!Array.isArray(preferredSizes)||!preferredSizes.length||preferredSizes.some(s=>!Number.isFinite(s)||s<MIN_MASCOT_SIZE||s>300)))throw Error('无效角色候选尺寸');
 if(focus&&![focus.x,focus.y,focus.width,focus.height].every(Number.isFinite))throw Error('无效焦点区域');
 // New page layouts may fill an existing interior void before considering a footer.
 // Enumerate maximal horizontal free intervals over obstacle-aligned vertical bands.
 // No placement may overlap a group, text, route or the supplied protected geometry.
 if(whitespaceBounds){
  const b=whitespaceBounds;
  if(![b.x,b.y,b.width,b.height].every(Number.isFinite)||b.width<0||b.height<0)throw Error('无效留白搜索区域');
  const left=Math.max(padding,b.x),right=Math.min(width-padding,b.x+b.width),top=Math.max(padding,b.y),bottom=Math.min(height-padding,b.y+b.height),gap=8;
  // Keep illustration size proportional to the subject so it never dominates small diagrams.
  if(focus&&focus.width>0&&focus.height>0){
   const ideal=Math.min(128,Math.max(MIN_MASCOT_SIZE,Math.floor(Math.min(Math.max(focus.height,MIN_MASCOT_SIZE),Math.max(focus.width,MIN_MASCOT_SIZE),300)*.45))),sizes=[...new Set(preferredSizes??(allowShrink?[ideal,Math.min(ideal,96),MIN_MASCOT_SIZE]:[ideal,96]))],nearGap=24,canvasLeft=left,canvasRight=right;
   for(const size of sizes){
    const cy=Math.max(top,Math.min(bottom-size,focus.y+(focus.height-size)/2)),by=Math.max(top,Math.min(bottom-size,focus.y+focus.height-size)),cx=Math.max(canvasLeft,Math.min(canvasRight-size,focus.x+(focus.width-size)/2));
    const candidates=[['right',focus.x+focus.width+nearGap,by],['left',focus.x-nearGap-size,by],['right-center',focus.x+focus.width+nearGap,cy],['left-center',focus.x-nearGap-size,cy],['bottom',cx,focus.y+focus.height+nearGap],['top',cx,focus.y-nearGap-size]];
    for(const [side,x,y]of candidates){const p={x,y,width:size,height:size};if(x<canvasLeft||x+size>canvasRight||y<top||y+size>bottom||obstacles.some(o=>overlap(p,o,gap)))continue;return {placed:true,...p,corner:'near-subject-'+side,flipX:false,flipY:false,rotation:0,scale:size/112};}
   }
  }
  const blocked=obstacles.map(o=>({x:o.x-gap,y:o.y-gap,width:o.width+gap*2,height:o.height+gap*2}));
  const ys=[...new Set([top,bottom,...blocked.flatMap(o=>[Math.max(top,Math.min(bottom,o.y)),Math.max(top,Math.min(bottom,o.y+o.height))])])].sort((a,b)=>a-b);
  // Bound search cost on very large diagrams; collision checks still use every obstacle.
  const bands=ys.length<=96?ys:[...new Set(Array.from({length:96},(_,i)=>ys[Math.round(i*(ys.length-1)/95)]))];
  let best;
  for(let i=0;i<bands.length;i++)for(let j=i+1;j<bands.length;j++){
   const y=bands[i],h=bands[j]-y;if(h<MIN_MASCOT_SIZE)continue;
   const intervals=blocked.filter(o=>o.y<bands[j]&&o.y+o.height>y).map(o=>[Math.max(left,o.x),Math.min(right,o.x+o.width)]).filter(([a,z])=>z>a).sort((a,z)=>a[0]-z[0]);
   let x=left;const free=[];
   for(const [a,z] of intervals){if(a>x)free.push([x,a]);x=Math.max(x,z);}if(x<right)free.push([x,right]);
   for(const [a,z] of free){const w=z-a,available=Math.min(w,h),maxAllowed=preferredSizes?Math.max(...preferredSizes):128,minAllowed=preferredSizes?Math.min(...preferredSizes):MIN_MASCOT_SIZE,size=available>=96?Math.min(maxAllowed,Math.max(minAllowed,Math.floor(available*.7))):allowShrink&&available>=minAllowed?Math.min(maxAllowed,Math.floor(available*.88)):Math.max(minAllowed,96);if(w<size||h<size)continue;
    // Prefer outer margins over interior gaps that split core diagram columns.
    const cx=a+w/2,edgeBias=(focus&&(cx<focus.x||cx>focus.x+focus.width))?1.6:1;
    const score=edgeBias*Math.min(w,h)**2*Math.sqrt(Math.max(w,h)/Math.min(w,h));
    const p={x:a+(w-size)/2,y:y+(h-size)/2,width:size,height:size};
    if(!obstacles.some(o=>overlap(p,o,gap))&&(!best||score>best.score))best={...p,score};
   }
  }
  // Sampling only ranks spacious voids. An exact fixed-size feasibility pass
  // must run before declaring that no interior position exists.
  if(!best)for(const size of (preferredSizes??(allowShrink?[96,80,MIN_MASCOT_SIZE]:[112]))){
   if(right-left<size||bottom-top<size)continue;
   const starts=[...new Set([top,bottom-size,...blocked.flatMap(o=>[o.y+o.height,o.y-size])])].filter(y=>y>=top&&y+size<=bottom).sort((a,b)=>a-b);
   for(const y of starts){
    const intervals=blocked.filter(o=>o.y<y+size&&o.y+o.height>y).map(o=>[Math.max(left,o.x),Math.min(right,o.x+o.width)]).filter(([a,z])=>z>a).sort((a,z)=>a[0]-z[0]);
    let x=left;for(const [a,z] of [...intervals,[right,right]]){if(a-x>=size){const p={x:x+(a-x-size)/2,y,width:size,height:size};if(!obstacles.some(o=>overlap(p,o,gap))){best=p;break;}}x=Math.max(x,z);}if(best)break;
   }if(best)break;
  }
  if(best){const {score,...p}=best;return {placed:true,...p,corner:'interior-whitespace',flipX:false,flipY:false,rotation:0,scale:p.width/112};}
 }
 // Legacy callers retain their corner priority when no interior bounds are supplied.
 for(const corner of ['bottom-right','bottom-left','bottom-center','right-center','top-center'])for(const size of allowShrink?[96,80,MIN_MASCOT_SIZE]:[112]){
  const [x,y]=({'bottom-right':[width-padding-size,height-padding-size],'bottom-left':[padding,height-padding-size],'top-left':[padding,padding],'top-right':[width-padding-size,padding],'bottom-center':[(width-size)/2,height-padding-size],'top-center':[(width-size)/2,padding],'left-center':[padding,(height-size)/2],'right-center':[width-padding-size,(height-size)/2]})[corner],p={x,y,width:size,height:size};
  if(p.x>=padding&&p.y>=padding&&p.x+p.width<=width-padding&&p.y+p.height<=height-padding&&!obstacles.some(o=>overlap(p,o,8)))return {placed:true,...p,corner,flipX:false,flipY:false,rotation:0,scale:size/112};
 }
 return {placed:false,reason:'无不遮挡内容的考拉位置；画布可调时增加留白，否则返回容量冲突'};
}
/** Wrap an image drawn at local (0,0), sized placement.width * factor. */
export function placedMascotSvg(placement,image,{factor=1,state='explaining'}={}){
 if(!placement.placed||![placement.x,placement.y,placement.width,factor].every(Number.isFinite)||factor<=0)throw Error('无效考拉位置');
 const size=placement.width*factor,x=placement.x*factor,y=placement.y*factor,rotation=placement.rotation??0;
 const transform=rotation===90?`translate(${x+size} ${y}) rotate(90)`:rotation===-90?`translate(${x} ${y+size}) rotate(-90)`:`translate(${x+(placement.flipX?size:0)} ${y+(placement.flipY?size:0)}) scale(${placement.flipX?-1:1} ${placement.flipY?-1:1})`,head=rotation===90?'right':rotation===-90?'left':placement.flipY?'down':'up';
 return `<g data-mascot="koala" data-koala-state="${escapeXml(state)}" data-mascot-position="${placement.corner}" data-mascot-corner="${placement.corner}" data-mascot-size="${size}" data-mascot-facing="inward" data-mascot-head="${head}" transform="${transform}">${image}</g>`;
}
export function wrapText(text,width,fontSize){
 const measure=s=>[...String(s)].reduce((sum,c)=>sum+(/[\x00-\x7f]/.test(c)?.55:1),0)*fontSize;
 return wrapCjkSync(text,width,measure,{overflowError:'说明中的长词超过可用宽度，请扩大说明区或放正文'});
}
export function emphasizedText(text,phrases,color){
 const found=[...new Set(phrases??[])].filter(Boolean).sort((a,b)=>b.length-a.length);
 let output='',i=0;const value=String(text);
 while(i<value.length){const phrase=found.find(p=>value.startsWith(p,i));if(phrase){output+=`<tspan fill="${color}" font-weight="700">${escapeXml(phrase)}</tspan>`;i+=phrase.length}else{output+=escapeXml(value[i]);i++}}
 return output;
}

/** Keep emphasis anchored in the original text even when a phrase crosses a line. */
export function emphasizedLines(text,lines,phrases,color){
 const ranges=[],values=[...new Set(phrases??[])].filter(Boolean).sort((a,b)=>b.length-a.length);
 for(let i=0;i<text.length;){const phrase=values.find(p=>text.startsWith(p,i));if(phrase){ranges.push([i,i+phrase.length]);i+=phrase.length}else i++}
 let cursor=0;
 return lines.map(line=>{
  const start=text.indexOf(line,cursor);if(start<0)throw Error('换行文字与原文不一致');cursor=start+line.length;
  let result='',i=0;
  while(i<line.length){const active=ranges.some(([a,b])=>start+i>=a&&start+i<b);let end=i+1;while(end<line.length&&ranges.some(([a,b])=>start+end>=a&&start+end<b)===active)end++;
   const value=escapeXml(line.slice(i,end));result+=active?`<tspan fill="${color}" font-weight="700">${value}</tspan>`:value;i=end;
  }
  return result;
 });
}

let decorationAssets;
/** Optional theme ornament. It is never a node, state, brand, or routed symbol. */
export async function themeWhitespaceDecoration({width,height,obstacles=[],whitespaceBounds,focus,theme,style,enabled=true,model,prepareImage}){
 if(!enabled||style==='koala-orange'||obstacles.length>4096)return null;
 if(focus&&focus.height<360)return null;
 const bounds=whitespaceBounds??{x:24,y:24,width:width-48,height:height-48},p=placeMascot({width,height,obstacles,whitespaceBounds:bounds,focus,preferredSizes:[96,84,DECORATION_MIN_SIZE]});
 if(!p.placed||!(p.corner==='interior-whitespace'||p.corner.startsWith('near-subject-')))return null;
 const size=Math.max(DECORATION_MIN_SIZE,Math.min(DECORATION_MAX_SIZE,p.width)),x=p.x+(p.width-size)/2,y=p.y+(p.height-size)/2,box={x,y,width:size,height:size};
 if(x<Math.max(24,bounds.x)||y<Math.max(24,bounds.y)||x+size>Math.min(width-24,bounds.x+bounds.width)||y+size>Math.min(height-24,bounds.y+bounds.height)||obstacles.some(o=>overlap(box,o,8)))return null;
 const selection=model?selectDecorationIcon(model):null;
 if(selection){
  if(typeof prepareImage!=='function')throw Error('主题语义装饰缺少预制素材读取回调');
  const outline=theme.outlineMode??(theme.handDrawnOutline?'hand-drawn':'normal');decorationAssets??=JSON.parse(await readFile(new URL('../assets/prepared-assets.json',import.meta.url),'utf8'));
  const asset=decorationAssets.family?.[selection.icon]?.styles?.[style]?.outlines?.[outline],glyphBounds=asset?.actualGlyphBounds,viewBox=asset?.viewBox;
  if(!glyphBounds||!['x','y','width','height'].every(k=>Number.isFinite(glyphBounds[k]))||glyphBounds.width<=0||glyphBounds.height<=0||typeof viewBox!=='string')throw Error('预制语义图标缺少实际glyphBounds/viewBox：'+selection.icon+'/'+style+'/'+outline);
  const image=await prepareImage('family',selection.icon,0,0,144,{style,outline});return {placement:box,selection,glyphBounds,viewBox,outline,svg:`<g data-decoration="theme-icon" data-decoration-style="${escapeXml(style)}" data-decoration-icon="${escapeXml(selection.icon)}" data-decoration-outline="${outline}" data-decoration-native-viewbox="${escapeXml(viewBox)}" data-decoration-native-glyph-bounds="${escapeXml(JSON.stringify(glyphBounds))}" data-decoration-reason="${escapeXml(selection.reason)}" data-decoration-source="${escapeXml(selection.source)}" data-status-assertion="false" data-decoration-scale="${size/144}" data-decoration-native-size="144" data-decoration-box="${escapeXml(JSON.stringify(box))}" opacity="0.34" aria-hidden="true" role="presentation" transform="translate(${x} ${y}) scale(${size/144})">${image}</g>`};
 }

 const ink=escapeXml(theme.ink),accent=escapeXml(theme.accent),fill=escapeXml(theme.regularFill??theme.nodeFill??theme.background),kind=theme.treatment??'plain';
 const base=kind==='technical'?'<path d="M16 32H128 M16 72H128 M16 112H128 M32 16V128 M72 16V128 M112 16V128" opacity=".24"/><circle cx="72" cy="72" r="41"/>':kind==='motion'||kind==='cloud'?'<path d="M12 76C35 22 58 124 83 62S117 34 132 66 M12 100C35 46 58 148 83 86S117 58 132 90"/><circle cx="31" cy="39" r="9"/>':kind==='sticky'||kind==='cards'?'<path d="M23 28L100 17 123 112 46 127Z"/><path d="M45 45L95 37 M50 65L100 57 M55 85L105 77"/>':'<circle cx="54" cy="72" r="39"/><path d="M66 25L125 84 M53 43L112 102 M40 61L99 120"/>';
 const sketch=theme.handDrawnOutline?'<path d="M19 126Q69 119 124 127" opacity=".55"/>':'';
 return {placement:box,svg:`<g data-decoration="theme-icon" data-decoration-style="${escapeXml(style)}" data-decoration-scale="${size/144}" data-decoration-native-size="144" data-decoration-treatment="${escapeXml(kind)}" data-decoration-box="${escapeXml(JSON.stringify(box))}" opacity="0.38" aria-hidden="true" role="presentation" transform="translate(${x} ${y}) scale(${size/144})"><circle cx="72" cy="72" r="66" fill="${fill}" opacity=".3"/><g fill="none" stroke="${accent}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" opacity=".6">${base}</g><g stroke="${ink}" fill="${ink}" opacity=".35"><circle cx="122" cy="25" r="3"/><circle cx="22" cy="117" r="3"/>${sketch}</g></g>`};
}
