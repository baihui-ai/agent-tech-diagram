import {capeImage} from './mascot-assets.mjs';
import {sketchOutline} from './sketch-outline.mjs';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const root=new URL('../',import.meta.url);
export const themes=JSON.parse(await readFile(new URL('assets/styles/themes.json',root),'utf8'));
export const icons=JSON.parse(await readFile(new URL('assets/icons/manifest.json',root),'utf8'));
export {escapeXml} from './xml-text.mjs';
import {escapeXml} from './xml-text.mjs';
import {renderKoala,placeMascot,placedMascotSvg,statusBadge,wrapText,emphasizedLines} from './visual-parts.mjs';

const normalize=value=>String(value).toLowerCase().replace(/[\s._-]+/g,'');
export function resolveIcon(name){
 const key=normalize(name);
 return Object.entries(icons.icons).find(([id,item])=>[id,...item.aliases].some(alias=>normalize(alias)===key))?.[0]??null;
}
async function imageResource(file,sha,x,y,size,attributes='',height=size){
 if(![x,y,size,height].every(Number.isFinite)||size<=0||height<=0)throw Error('图标坐标和尺寸必须有效');
 const data=await readFile(new URL('assets/'+file,root));
 if(createHash('sha256').update(data).digest('hex')!==sha)throw Error('预制图标完整性不匹配：'+file);
 return `<image ${attributes} x="${x}" y="${y}" width="${size}" height="${height}" href="data:image/svg+xml;base64,${data.toString('base64')}"/>`;
}
export async function iconImage(name,x,y,size=36,{style=themes.default}={}){
 const id=resolveIcon(name);if(!id)return null;getTheme(style);
 const entry=icons.icons[id].themed?.[style];
 if(!entry)throw Error('缺少预制技术图标：'+id+'/'+style);
 return imageResource(entry.file,entry.sha256,x,y,size,`data-icon="${id}" data-icon-style="${style}"`);
}
let prepared;
export async function preparedImage(category,id,x,y,size=category==='status'?96:36,{style=themes.default,height=category==='status'?size/4:size,outline}={}){
 if(category==='status'&&Math.min(size/96,height/24)*12<10)throw Error('状态图标文字过小，至少需要80×20显示区域');
 getTheme(style);if(category==='mascots'){if(height!==size)throw Error('考拉素材需保持等比方形');return capeImage(id,x,y,size,{style});}prepared??=JSON.parse(await readFile(new URL('assets/prepared-assets.json',root),'utf8'));
 if(!['family','mascots','status'].includes(category)||!Object.hasOwn(prepared[category],id))throw Error('未知预制图标：'+category+'/'+id);
 const base=prepared[category][id].styles[style];if(!base)throw Error('该图标与风格未配置适配：'+id+'/'+style);if(outline!==undefined&&!['normal','hand-drawn'].includes(outline))throw Error('未知线条模式：'+outline);const entry=category==='family'&&outline!==undefined?base.outlines?.[outline]:base;if(!entry)throw Error('该通用图标缺少所选线条资源：'+id+'/'+style+'/'+outline);
 if(category==='family'&&outline!==undefined){
  const b=entry.actualGlyphBounds,v=String(entry.viewBox??'').split(/[ ,]+/).map(Number);if(!b||v.length!==4||![...v,b.x,b.y,b.width,b.height].every(Number.isFinite)||b.width<=0||b.height<=0||v[2]<=0||v[3]<=0)throw Error('通用图标缺少已实测的可见边界：'+id+'/'+style+'/'+outline);
  const scale=Math.min((size-2)/b.width,(height-2)/b.height);if(!(scale>0))throw Error('图标槽不足2px安全内距');
  const frameWidth=v[2]*scale,frameHeight=v[3]*scale,frameX=x+(size-b.width*scale)/2-(b.x-v[0])*scale,frameY=y+(height-b.height*scale)/2-(b.y-v[1])*scale;
  return imageResource(entry.file,entry.sha256,frameX,frameY,frameWidth,`data-prepared-family="${id}" data-icon-outline="${outline}" data-optical-slot='${JSON.stringify({x,y,width:size,height})}' data-optical-padding="1"`,frameHeight);
 }
 return imageResource(entry.file,entry.sha256,x,y,size,`data-prepared-${category}="${id}"`,height);
}
export function getTheme(id=themes.default,{outline='hand-drawn'}={}){
 if(!['hand-drawn','normal'].includes(outline))throw Error('未知线条模式：'+outline);
 const value=Object.hasOwn(themes.styles,id)?themes.styles[id]:null;if(!value)throw Error(`未知风格：${id}；可选 ${Object.keys(themes.styles).join(', ')}`);
 return {...themes.common,...value,id,handDrawnOutline:outline==='hand-drawn',...(outline==='normal'?{rough:false}:{}),outlineMode:outline};
}
function sketchBox(x,y,w,h,stroke,width,fill='white'){return sketchOutline({x,y,width:w,height:h,stroke,strokeWidth:width,fill});}

/** Preview only: fixed, explicitly supplied sample content; no architecture semantics inferred. */
export async function renderStylePreview(id=themes.default,{outline='hand-drawn',brand=false,caption,captionDetail='',captionFocus=[],mascotState='explaining',statuses=null}={}){
 const t=getTheme(id,{outline});const prefix=`p-${id}`;const w=920;
 const captionX=t.mascot?180:40,captionWidth=880-captionX;
 for(const phrase of captionFocus)if(!String(caption??'').includes(phrase))throw Error('强调内容不在说明中：'+phrase);
 const captionLines=caption?wrapText(caption,captionWidth-36,18):[];const detailLines=captionDetail?wrapText(captionDetail,captionWidth-36,13):[];
 if(captionLines.length+detailLines.length>5)throw Error('说明栏过长，请放正文或分图');
 const captionMarkup=emphasizedLines(String(caption??''),captionLines,captionFocus,t.focusText??t.accent);
 const captionHeight=caption?42+captionLines.length*25+detailLines.length*20:0;
 const h=caption?Math.max(t.mascot?342:238,220+captionHeight+24):(t.mascot?342:238);
 const nodes=[{id:'input',label:'接收请求',detail:'输入',kind:'browser',x:40},{id:'verify',label:'校验内容',detail:'重点步骤',kind:'gateway',x:350,focus:true},{id:'output',label:'输出结果',detail:'输出',kind:'server',x:660}];
 const out=[`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${w} ${h}" role="img" aria-label="${escapeXml(t.name)}风格组件预览" font-family="${escapeXml(t.fontFamily)}"><title>${escapeXml(t.name)}风格组件预览；固定示例，不是正式架构模型</title><defs><marker id="${prefix}-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0 0L8 4L0 8" fill="none" stroke="${t.ink}" stroke-width="1.4"/></marker><pattern id="${prefix}-hatch" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V9" stroke="${t.accent}" stroke-width=".7" opacity=".45"/></pattern></defs><rect width="${w}" height="${h}" fill="${t.background}"/>`];
 if(t.id==='tech')out.push(`<path d="M24 30H896M24 205H896" stroke="#30363D" stroke-width=".6"/>`);
 if(t.id==='cloud')out.push(`<rect x="24" y="24" width="872" height="192" rx="10" fill="none" stroke="${t.outline}" stroke-dasharray="6 5"/><text x="42" y="45" fill="${t.ink}" font-size="12">示例范围</text>`);
 for(const [a,b] of [[260,350],[570,660]])out.push(`<path data-connection="true" d="${t.rough?`M${a} 124Q${(a+b)/2} 117 ${b-5} 124`:`M${a} 124H${b-5}`}" fill="none" stroke="${t.ink}" stroke-width="1.6" marker-end="url(#${prefix}-arrow)"/>`);
 for(const n of nodes){
  const y=60,nw=220,nh=132,color=n.focus?t.accent:t.outline;
  let fill=t.rough?(n.focus?(t.focusFill??t.nodeFill):(t.regularFill??'#FFFFFF')):t.id==='sticky'?(n.focus?'#D3F9D8':'#FFF3BF'):(t.id==='pastel'?(n.focus?'#E5F2EA':'#EEF4FA'):(n.focus&&!t.rough?t.nodeFill:(['minimal','animated','cloud'].includes(t.id)?'#FFFFFF':t.nodeFill)));
  out.push(`<g data-node="${n.id}">`);
  out.push((t.handDrawnOutline??t.rough)?sketchBox(n.x,y,nw,nh,color,n.focus?2.4:1.6,fill):`<rect x="${n.x}" y="${y}" width="${nw}" height="${nh}" rx="${t.id==='sticky'?2:t.radius}" fill="${fill}" stroke="${color}" stroke-width="${n.focus?2.4:1.5}"/>`);
  if(t.hatch&&n.focus)out.push(`<rect x="${n.x+2}" y="${y+2}" width="${nw-4}" height="${nh-4}" rx="9" fill="url(#${prefix}-hatch)"/><rect x="${n.x+30}" y="${y+60}" width="160" height="57" fill="${t.background}"/>`);
  if(t.id==='sticky')out.push(`<path d="M${n.x+nw-14} ${y}h14v14Z" fill="${color}" opacity=".45"/>`);
  if(t.id==='claude'&&n.focus)out.push(`<path d="M${n.x+12} ${y+3}H${n.x+nw-12}" stroke="${t.accent}" stroke-width="3"/>`);
  out.push(await preparedImage('family',n.kind==='server'?'service':n.kind,n.x+92,y+15,36,{style:t.id}));
  if(statuses?.[n.id])out.push(statusBadge(statuses[n.id],{x:n.x+135,y:y+8,ink:t.ink,accent:t.accent}));
  out.push(`<text data-label="${n.id}" x="${n.x+110}" y="${y+85}" text-anchor="middle" font-size="${n.focus?22:20}" font-weight="${n.focus?700:600}" fill="${n.focus?(t.focusText??t.accent):t.ink}">${escapeXml(n.label)}</text><text x="${n.x+110}" y="${y+110}" text-anchor="middle" font-size="13" fill="${t.ink}">${escapeXml(n.detail)}</text></g>`);
 }
 if(caption)out.push(`<g data-caption="true"><rect x="${captionX}" y="220" width="${captionWidth}" height="${captionHeight}" rx="14" fill="${t.captionFill??t.nodeFill}" stroke="${t.accent}" stroke-width="1"/><text x="${captionX+18}" y="242" fill="${t.accent}" font-size="12" font-weight="600">图意说明</text>${captionLines.map((line,i)=>`<text x="${captionX+18}" y="${267+i*25}" fill="${t.ink}" font-size="18" font-weight="600">${captionMarkup[i]}</text>`).join('')}${detailLines.map((line,i)=>`<text x="${captionX+18}" y="${267+captionLines.length*25+i*20}" fill="${t.ink}" font-size="13">${escapeXml(line)}</text>`).join('')}</g>`);
 if(t.mascot){
  const obstacles=[...nodes.map(n=>({x:n.x,y:60,width:220,height:132})),{x:260,y:116,width:90,height:16},{x:570,y:116,width:90,height:16},...(caption?[{x:captionX,y:220,width:captionWidth,height:captionHeight}]:[])];
  const placement=placeMascot({width:w,height:h,obstacles,focus:{x:350,y:60,width:220,height:132}});
  if(!placement.placed)throw Error(placement.reason);
  out.push(placedMascotSvg(placement,await preparedImage('mascots',mascotState,0,0,placement.width,{style:t.id}),{state:mascotState}));
 }
 if(t.id==='animated')out.push(`<circle cx="550" cy="78" r="4" fill="${t.accent}"/>`);
 if(brand){const image=await iconImage('postgresql',876,8,25,{style:t.id});if(image)out.push(image)}
 out.push('</svg>');return out.join('');
}
