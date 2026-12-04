#!/usr/bin/env node
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {themes,icons,getTheme,iconImage,preparedImage,renderStylePreview,escapeXml} from './style-kit.mjs';
import {FAMILY_ICONS,CALLOUTS} from './icon-family.mjs';
import {KOALA_LABELS,STATUS_LABELS} from './visual-parts.mjs';
import {umlClass,umlRelation} from './uml-parts.mjs';
import {renderCallout} from './callouts.mjs';
const args=process.argv.slice(2);if(args.includes('--help')){console.log('node scripts/preview-assets.mjs --out DIRECTORY');process.exit(0)}
if(args.length!==2||args[0]!=='--out')throw Error('须指定 --out DIRECTORY');const out=resolve(args[1]);const counts=JSON.parse(await readFile(new URL('../assets/prepared-assets.json',import.meta.url),'utf8')).totals;const total=Object.values(counts).reduce((a,b)=>a+b,0);await mkdir(out,{recursive:true});
const doc=(w,h,body,t)=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" font-family="system-ui,'PingFang SC','Microsoft YaHei',sans-serif"><rect width="${w}" height="${h}" fill="${t.background}"/>${body}</svg>`;
async function sheet(style,kind,entries,columns,cellW,cellH,render){
 const t=getTheme(style);let body='';
 for(const [i,[id,label]] of entries.entries()){
  const x=24+(i%columns)*cellW,y=24+Math.floor(i/columns)*cellH;
  body+=`<rect x="${x+3}" y="${y+3}" width="${cellW-6}" height="${cellH-6}" rx="10" fill="${t.nodeFill}" stroke="${t.outline}" stroke-opacity=".2"/>`;
  body+=await render(id,x,y,t);
  body+=`<text x="${x+cellW/2}" y="${y+cellH-19}" text-anchor="middle" font-size="14" fill="${t.ink}">${escapeXml(label)}</text>`;
 }
 const svg=doc(columns*cellW+48,Math.ceil(entries.length/columns)*cellH+48,body,t);await writeFile(resolve(out,`${kind}-${style}.svg`),svg);
}
let html='';
for(const style of Object.keys(themes.styles)){
 const t=getTheme(style);
 await sheet(style,'family',Object.entries(FAMILY_ICONS).map(([id,v])=>[id,v.label]),6,164,128,(id,x,y)=>preparedImage('family',id,x+54,y+15,56,{style}));
 await sheet(style,'technology',Object.keys(icons.icons).map(id=>[id,id]),5,194,128,(id,x,y)=>iconImage(id,x+65,y+15,64,{style}));
 await sheet(style,'status',Object.entries(STATUS_LABELS),4,194,80,(id,x,y)=>preparedImage('status',id,x+45,y+10,96,{style,height:24}));
 if(t.mascot)await sheet(style,'koalas',Object.entries(KOALA_LABELS),3,194,166,(id,x,y)=>preparedImage('mascots',id,x+41,y+5,112,{style}));
 html+=`<section id="${style}"><h2>${escapeXml(t.name)}${style===themes.default?' · 默认':''}</h2><p>通用图标</p><img loading="lazy" src="family-${style}.svg" alt="${escapeXml(t.name)}通用图标"><p>技术图标 · 主题配色版本</p><img loading="lazy" src="technology-${style}.svg" alt="${escapeXml(t.name)}技术图标"><p>状态符号图例，非业务状态结论</p><img loading="lazy" src="status-${style}.svg" alt="状态符号">${t.mascot?`<p>考拉状态与动作图例</p><img loading="lazy" src="koalas-${style}.svg" alt="考拉动作">`:''}</section>`;
}
const t=getTheme(),combined=await renderStylePreview(undefined,{caption:'先核对内容，再绘图与导出。',captionDetail:'这是组件组合预览；图标、状态和说明必须有内容依据。',captionFocus:['核对内容'],mascotState:'checking',statuses:{input:'pending',verify:'review',output:'pending'}});
await writeFile(resolve(out,'combined.svg'),combined);
let calls='';for(const [i,kind] of Object.keys(CALLOUTS).entries()){const result=renderCallout({kind,text:'提示样式示例，实际内容需要来源支持。',source:'preview:explicit-example',trigger:kind==='risk'?'示例触发条件':undefined,impact:kind==='risk'?'示例影响':undefined,x:24+(i%2)*534,y:24+Math.floor(i/2)*150,width:510,theme:t});calls+=result.svg}
await writeFile(resolve(out,'callouts.svg'),doc(1116,798,calls,t));
let uml='';for(const [i,kind] of ['class','interface','abstract','enumeration'].entries()){const card=umlClass({name:['Order','Repository','BaseOrder','OrderState'][i],kind,attributes:kind==='enumeration'?['CREATED','PAID']:['- id: Long'],methods:kind==='enumeration'?[]:['+ validate(): boolean'],x:24+i*258,y:24,width:234,ink:t.ink,fill:t.nodeFill});uml+=card.svg}
for(const [i,kind] of ['inheritance','realization','association','dependency','aggregation','composition'].entries()){const x=60+(i%3)*330,y=300+Math.floor(i/3)*100;uml+=umlRelation(kind,{x1:x,y1:y,x2:x+240,y2:y,ink:t.ink,paper:t.background});uml+=`<text x="${x+120}" y="${y+28}" text-anchor="middle" font-size="14" fill="${t.ink}">${kind}</text>`}
await writeFile(resolve(out,'uml-symbols.svg'),doc(1080,480,uml,t));
const nav=Object.entries(themes.styles).map(([id,v])=>`<a href="#${id}">${escapeXml(v.name)}</a>`).join(' · ');
await writeFile(resolve(out,'index.html'),`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>预制图标与视觉组件</title><style>body{font:16px/1.6 system-ui;margin:24px;background:#f4f5f7;color:#20252b}main{max-width:1120px;margin:auto}section{background:white;margin:24px 0;padding:20px;border-radius:12px}img{display:block;width:100%;height:auto}h2{font-size:22px}nav{line-height:2}a{color:#9d3b11}p{max-width:75ch}</style><main><h1>预制图标与视觉组件</h1><p>${Object.keys(FAMILY_ICONS).length}种通用/领域图标×12风格、${Object.keys(icons.icons).length}种技术/应用图标×12配色、7种状态×12风格、9种考拉动作×2考拉主题，共${total}份预制SVG。下列是素材与组件样例，不能代替真实图型/内容验收。</p><nav>${nav}</nav><section><h2>组合样例：填色、曲线、考拉避让、状态与说明</h2><img src="combined.svg" alt="组合样例"></section><section><h2>语义提示块</h2><img src="callouts.svg" alt="九类提示块"><h2>UML标准部件图例</h2><img src="uml-symbols.svg" alt="UML部件图例"></section>${html}</main></html>`);
console.log(JSON.stringify({out,styles:Object.keys(themes.styles).length,totalPrebuilt:total,scope:'预制资源与组件，不是完整图型渲染器'}));
