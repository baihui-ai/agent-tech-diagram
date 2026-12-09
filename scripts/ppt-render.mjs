#!/usr/bin/env node
import {resolve,join,extname} from 'node:path';
import {mkdir,mkdtemp,writeFile,rename,readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {renderScreenDiagram} from './screen-render.mjs';
/** Fixed output page width, independent of the monitor; preserve atomic publication. */
export async function renderPptDiagram(input,output,rawOptions={}){
 const {width=1920,smallViewport,...options}=rawOptions;
 const explicitWidth=options.explicitWidth??(rawOptions&&rawOptions.width!==undefined);
 if(typeof output!=='string'||!output.trim()||['.svg','.png','.gif','.html','.jpg','.jpeg','.webp','.mp4'].includes(extname(output).toLowerCase()))throw Error('ppt-render --out需要输出目录');
 // Layered panoramas & mind maps have their own schemas; never coerce them into
 // a legacy runtime graph validator.
 let parsedInput=input;if(typeof input==='string'&&extname(input).toLowerCase()==='.json')try{parsedInput=JSON.parse(await readFile(input,'utf8'));}catch{}
 const isMindMap=Boolean(parsedInput&&typeof parsedInput==='object'&&parsedInput.type==='mindmap');
 if(isMindMap){
  if(options.crossings!==undefined)throw Error('CROSSINGS_POLICY: 思维导图没有可配置的关系跨线方式');
  const {renderMindMapPpt}=await import('./mindmap-ppt.mjs');
  return renderMindMapPpt(parsedInput,output,{...options,width,explicitWidth});
 }
 if(options.layout!==undefined||options.respectCollapsed!==undefined||options.interactive===false){
  throw Error('MINDMAP_ONLY_OPTION: --layout / --respect-collapsed / --no-interactive 仅适用于 mindmap 图型');
 }
 if(parsedInput&&typeof parsedInput==='object'&&(parsedInput.type==='architecture-panorama'||['architecture-panorama','capability-map'].includes(parsedInput.kind))){if(options.crossings!==undefined)throw Error('CROSSINGS_POLICY: 能力全景没有可配置的关系跨线方式');const {renderPanoramaPpt}=await import('./panorama-ppt.mjs');return renderPanoramaPpt(parsedInput,output,{...options,width});}
 // Unknown viewport safely keeps the normal 1920px page. Caller supplies the
 // actual image content area, not a monitor frame or a scaled preview size.
 const validViewport=smallViewport&&Number.isFinite(smallViewport.width)&&Number.isFinite(smallViewport.height)&&smallViewport.width>=200&&smallViewport.height>=120&&typeof smallViewport.source==='string'&&smallViewport.source.trim();
 if(validViewport&&Number.isInteger(width)&&width>=200&&width<=16384&&typeof output==='string'&&output.trim()){
  const root=resolve(output);await mkdir(root,{recursive:true});const stage=await mkdtemp(join(root,'.small-trial-'));
  const small=await renderScreenDiagram(input,stage,{...options,png:true,pageWidth:Math.min(width,Math.floor(smallViewport.width)),pageHeight:Math.floor(smallViewport.height),naturalPage:true,viewportSource:smallViewport.source,imageViewport:smallViewport,normalPageWidth:width});
  if(small.ok){const from=small.publication.directory,to=join(root,'generation-'+randomUUID()),remap=value=>typeof value==='string'?(value===from?to:value.startsWith(from+'/')?to+value.slice(from.length):value):Array.isArray(value)?value.map(remap):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).map(([k,v])=>[k,remap(v)])):value,result=remap(small);result.entryReport=join(root,'report.json');result.publication.directory=to;result.publication.mode='atomic-generation-directory';await writeFile(join(from,'diagram.report.json'),JSON.stringify(result,null,2)+'\n');await rename(from,to);const temporary=join(root,'report.'+randomUUID()+'.tmp');await writeFile(temporary,JSON.stringify(result,null,2)+'\n');await rename(temporary,result.entryReport);return result;}
 }
 return renderScreenDiagram(input,output,{...options,pageWidth:width,pageHeight:1080});
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))try{
 const args=process.argv.slice(2),input=args.shift();
 if(!input||input==='--help')console.log('ppt-render.mjs INPUT.json|mmd --out DIRECTORY [--width 1920] [--style ID] [--outline hand-drawn|normal] [--crossings bridge|reject] [--verify auto|static|browser] [--png] [--layout auto|four-way|balanced|tree-right|top-down] [--respect-collapsed] [--no-interactive] [--small-width PX --small-height PX --viewport-source TEXT]\n默认零浏览器模式（fontkit+resvg），源宽1920px；mindmap 默认同时导出全展开 SVG/PNG 与离线交互 HTML。');
 else {let output;const options={},viewport={};while(args.length){const key=args.shift();if(key==='--png'){options.png=true;continue;}if(key==='--respect-collapsed'){options.respectCollapsed=true;continue;}if(key==='--no-interactive'){options.interactive=false;continue;}if(!['--out','--width','--style','--outline','--crossings','--verify','--layout','--small-width','--small-height','--viewport-source'].includes(key))throw Error('未知参数 '+key);const value=args.shift();if(value===undefined)throw Error('缺少参数值 '+key);if(key==='--out')output=value;else if(key==='--small-width')viewport.width=Number(value);else if(key==='--small-height')viewport.height=Number(value);else if(key==='--viewport-source')viewport.source=value;else if(key==='--width'){options.width=Number(value);options.explicitWidth=true;}else options[key.slice(2)]=value;}if(Object.keys(viewport).length)options.smallViewport=viewport;const result=await renderPptDiagram(input,output,options);console.log(JSON.stringify(result));if(!result.ok)process.exitCode=1;}
}catch(error){console.error(JSON.stringify({ok:false,error:error.message}));process.exitCode=1;}
