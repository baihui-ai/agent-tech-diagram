#!/usr/bin/env node
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {inspectSvg} from '../scripts/export-image.mjs';
import {getTheme} from '../scripts/style-kit.mjs';
const flowTypes=new Set(['c4','sequence','flowchart','activity','state','dfd','network-topology']);
/** Opt-in decorative direction cue only. Original labels, arrowheads and semantic dash patterns stay intact. */
export function animatedSvg(svg,model,{style='tech'}={}){
 inspectSvg(svg);if(!flowTypes.has(model.type))throw Error('此图关系不表示执行流，不添加流向动效');const t=getTheme(style),ids=new Set(model.edges.filter(e=>e.direction!=='both').map(e=>e.id));let count=0;
 const result=svg.replace(/(<g data-edge="([A-Za-z][A-Za-z0-9_-]*)"[^>]*>)(<path\b[^>]*\bd="([^"]+)"[^>]*\/?>)/g,(all,start,id,path,d)=>{if(!ids.has(id))return all;count++;return start+path+`<path class="flow-cue" d="${d}" fill="none" stroke="${t.accent}" stroke-width="2.4" stroke-dasharray="3 23" stroke-linecap="round" pointer-events="none" aria-hidden="true"/>`;});
 if(!count)throw Error('没有可添加流向提示的单向关系');const css='<style>@keyframes flow-cue-offset{to{stroke-dashoffset:-52}}.flow-cue{animation:flow-cue-offset 2.4s linear infinite}@media(prefers-reduced-motion:reduce){.flow-cue{animation:none;visibility:hidden}}</style>';
 const output=result.replace('</defs>',css+'</defs>').replace('</desc>','；可选流向动效仅作阅读提示，不表示并发、调用耗时或完成状态。</desc>');inspectSvg(output);return {svg:output,animatedEdges:count,semantics:'流向提示，不表达时间/并发/状态；PNG应使用原始静态SVG'};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){const [input,modelPath,output]=process.argv.slice(2);if(!output)throw Error('用法：motion.mjs INPUT.svg INPUT.model.json OUTPUT.motion.svg');const r=animatedSvg(await readFile(input,'utf8'),JSON.parse(await readFile(modelPath,'utf8')));await writeFile(output,r.svg);console.log(JSON.stringify({output,animatedEdges:r.animatedEdges}));}
