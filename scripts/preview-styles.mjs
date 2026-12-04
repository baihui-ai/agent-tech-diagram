#!/usr/bin/env node
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {themes,renderStylePreview,escapeXml} from './style-kit.mjs';
const {values}=parseArgs({options:{out:{type:'string'},outline:{type:'string',default:'hand-drawn'},help:{type:'boolean'}}});
if(values.help){console.log('node scripts/preview-styles.mjs [--out DIRECTORY] [--outline hand-drawn|normal]');process.exit(0)}
if(!['hand-drawn','normal'].includes(values.outline))throw Error('outline只支持hand-drawn/normal');
const out=resolve(values.out??'diagrams/style-previews');await mkdir(out,{recursive:true});
let cards='';for(const [id,t] of Object.entries(themes.styles)){await writeFile(resolve(out,id+'.svg'),await renderStylePreview(id,{outline:values.outline}));cards+=`<section><h2>${escapeXml(t.name)}${id===themes.default?' · 默认':''}</h2><img src="${id}.svg" alt="${escapeXml(t.name)}预览"></section>`}
await writeFile(resolve(out,'index.html'),`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>十二种风格组件预览</title><style>body{font:16px/1.6 system-ui;margin:32px;background:#f4f5f7;color:#20252b}main{max-width:1100px;margin:auto}section{background:white;margin:24px 0;padding:20px;border-radius:12px}img{width:100%;height:auto}h2{font-size:20px}p{max-width:70ch}</style><main><h1>十二种风格组件预览</h1><p>固定三节点仅用于比较视觉部件和默认风格；不是正式架构图、语义校验器或完整评测。主次、连接、字号与图标可由代码生成。</p>${cards}</main></html>`);
console.log(JSON.stringify({styles:Object.keys(themes.styles).length,default:themes.default,out}));
