#!/usr/bin/env node
import {createHash} from 'node:crypto';
import {readFile,mkdir,writeFile,rename,rm} from 'node:fs/promises';
import {resolve,extname,dirname,basename} from 'node:path';
import {fileURLToPath} from 'node:url';
import {validateModel,loadModel} from './model.mjs';
import {loadMermaid} from './mermaid-input.mjs';
import {auditLayout,QualityBrowser} from './quality.mjs';
import {inspectSvg} from './export-image.mjs';
import {renderSvgToPngBuffer} from './raster-engine.mjs';
import {getTheme,resolveIcon} from './style-kit.mjs';
import {lintModelContent} from './content-lint.mjs';
export async function readInput(file){return extname(file).toLowerCase()==='.mmd'?loadMermaid(file):loadModel(file);}
export async function renderDiagram(input,output,{style='koala-orange',outline='hand-drawn',target,png=false,verify='auto',qualityBrowser,deadline}={}){
 const extension=extname(output).toLowerCase();if(['.gif','.html','.htm','.mp4','.webp','.jpg','.jpeg','.json'].includes(extension))throw Error('输出仅支持静态SVG/PNG；JPEG请用已有export-image工具');if(extension==='.png'&&target&&target!=='png')throw Error('PNG文件名与target冲突');target??=extension==='.png'?'png':'svg';
 if(!['svg','png'].includes(target))throw Error('target只支持svg/png');if(target==='png')png=true;getTheme(style,{outline});if(!['auto','browser','static'].includes(verify))throw Error('verify仅支持auto/browser/static');
 const useBrowser=verify==='browser'||(verify==='auto'&&Boolean(qualityBrowser));
 const raw=typeof input==='string'?await readInput(input):input,validated=validateModel(raw);
 const out=resolve(output.replace(/\.(svg|png)$/i,''));await mkdir(dirname(out),{recursive:true});
 let inputHash=null;try{if(!validated.errors?.some(e=>e.code==='CAPACITY'))inputHash=createHash('sha256').update(JSON.stringify(raw)??String(raw)).digest('hex');}catch{}
 const report={ok:false,type:raw?.type,style,outline,factualReview:'程序检查来源引用/图型不变量，不能证明来源真实或业务陈述正确',errors:[],inputSha256:inputHash};
 if(!validated.ok){report.errors=validated.errors;await writeFile(out+'.report.json',JSON.stringify(report,null,2)+'\n');return report;}
 let owned,temporary;
 try{
  let layoutModel,renderSvg;try{({layoutModel}=await import('./layout.mjs'));({renderSvg}=await import('./svg.mjs'));}catch(error){if(error.code==='ERR_MODULE_NOT_FOUND')throw Error('DEPENDENCY: 绘图依赖未安装，请在Skill目录运行npm ci');throw error;}const m=validated.model;const contentLint=lintModelContent(m);if(contentLint.warnings.length)report.contentWarnings=contentLint.warnings;report.resourceFallbacks=m.nodes.filter(n=>n.technology&&!resolveIcon(n.technology)).map(n=>({node:n.id,technology:n.technology,action:'未匹配唯一预制图标，保留技术名称与通用类型形状'}));
  const {selectLayout}=await import('./select-layout.mjs');const bounded=m.composition.maxWidth!==undefined;if(bounded)report.layoutAttempts=[];
  const selected=await selectLayout(m,{layoutModel,auditLayout,deadline,renderCandidate:(model,layout)=>renderSvg(model,layout,style,{outline}),onLayout:({audit,layout})=>{report.layout=audit;if(layout.presentation)report.presentation=structuredClone(layout.presentation);else delete report.presentation;},onAttempt:trace=>report.layoutAttempts.push(trace)});let l=selected.layout,rendered=selected.rendered;
  if(l.criticalPath)report.derived={criticalPath:l.criticalPath};if(!report.layout.ok){report.errors=report.layout.findings;await writeFile(out+'.report.json',JSON.stringify(report,null,2)+'\n');return report;}
  rendered??=await renderSvg(m,l,style,{outline});
  if(useBrowser){
   const browser=qualityBrowser??(owned=await QualityBrowser.create());
   temporary=png?out+'.candidate.png':undefined;
   const preview=async drawing=>browser.inspect(drawing.svg,m,{png:temporary,style,outline});
   const {improveParallelTracks}=await import('./parallel-track-spacing.mjs');
   try{
    const proposal=improveParallelTracks(m,l);
    if(proposal!==l){
     const alternative=await renderSvg(m,proposal,style,{outline});
     if(alternative.width===rendered.width&&Math.ceil(alternative.height)<=1080){
      const examined=await preview(alternative);
      if(examined.ok){report.visual=examined;l=proposal;rendered=alternative;report.presentation=structuredClone(l.presentation);}

     }
    }
   }catch(error){report.spacingDiagnostic=String(error.message).slice(0,240);}
   report.visual??=await preview(rendered);
   if(!report.visual.ok){report.errors=report.visual.findings;await writeFile(out+'.candidate.svg',rendered.svg);await writeFile(out+'.report.json',JSON.stringify(report,null,2)+'\n');return report;}
  }
  else {
   inspectSvg(rendered.svg);
   const {improveParallelTracks}=await import('./parallel-track-spacing.mjs');
   try{
    const proposal=improveParallelTracks(m,l);
    if(proposal!==l&&auditLayout(m,proposal).ok){
     const alternative=await renderSvg(m,proposal,style,{outline});
     if(alternative.width===rendered.width&&Math.ceil(alternative.height)<=1080){inspectSvg(alternative.svg);l=proposal;rendered=alternative;report.presentation=structuredClone(l.presentation);}
    }
   }catch{}
   if(png){
    if(rendered.width>16384||rendered.height>16384||rendered.width*rendered.height>40_000_000)throw Error('CAPACITY: PNG超过尺寸/4000万像素上限');
    temporary=out+'.candidate.png';
    const raster=renderSvgToPngBuffer(rendered.svg,{width:Math.ceil(rendered.width)});
    await writeFile(temporary,raster.buffer);
   }
   report.visual={ok:true,mode:'static-resvg',width:rendered.width,height:rendered.height,findings:[],browserFree:true};
  }
  await writeFile(out+'.svg.tmp',rendered.svg);await rename(out+'.svg.tmp',out+'.svg');if(temporary){await rename(temporary,out+'.png');report.visual.png=out+'.png';}
  if(typeof input!=='string'||resolve(input)!==out+'.model.json')await writeFile(out+'.model.json',JSON.stringify(m,null,2)+'\n');report.ok=true;report.status=useBrowser?'verified-structure-and-geometry':'verified-static-browser-free';report.output={primary:target==='png'?out+'.png':out+'.svg',svg:out+'.svg',...(png?{png:out+'.png'}:{})};report.width=rendered.width;report.height=rendered.height;
  await writeFile(out+'.report.json',JSON.stringify(report,null,2)+'\n');return report;
 }catch(error){report.errors=[{code:String(error.message).split(':')[0],message:error.message}];await writeFile(out+'.report.json',JSON.stringify(report,null,2)+'\n');return report;}
 finally{if(temporary)await rm(temporary,{force:true});if(owned)await owned.close();}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{const [command,input,...args]=process.argv.slice(2);if(!command||command==='--help'){console.log('diagram.mjs validate INPUT.json|mmd\ndiagram.mjs render INPUT --out PATH [--style ID] [--outline hand-drawn|normal] [--png] [--target svg|png] [--verify browser|static]\nPNG目标直接输出PNG并保留SVG源；默认SVG。仅静态，不提供HTML动画/GIF。');process.exit(0);}if(!input)throw Error('缺少输入路径');
  if(command==='validate'){if(args.length)throw Error('validate不接受额外参数');const result=validateModel(await readInput(input));const lint=result.ok?lintModelContent(result.model):null;const codes=lint?.warningCount?[...new Set(lint.warnings.map(w=>w.code))]:[];console.log(JSON.stringify(result.ok?{ok:true,type:result.model.type,nodes:result.model.nodes.length,edges:result.model.edges.length,groups:result.model.groups.length,...(lint?.warningCount?{contentWarningCount:lint.warningCount,contentWarningCodes:codes.slice(0,4),...(codes.length>4?{contentWarningCodesTruncated:true}:{})}:{})}:result,null,2));if(!result.ok)process.exitCode=1;}
  else if(command==='render'){let out;const opts={};while(args.length){const key=args.shift();if(key==='--png'){opts.png=true;continue;}const value=args.shift();if(!value)throw Error('缺少参数值 '+key);if(key==='--out')out=value;else if(['--style','--outline','--verify'].includes(key))opts[key.slice(2)]=value;else if(key==='--target'){if(!['svg','png'].includes(value))throw Error('target只支持svg/png');opts.target=value;}else throw Error('未知参数 '+key);}if(!out)throw Error('需要--out输出路径');const result=await renderDiagram(input,out,opts);console.log(JSON.stringify({ok:result.ok,status:result.status,output:result.output,report:resolve(out.replace(/\.(svg|png)$/i,''))+'.report.json',...(result.contentWarnings?.length?{contentWarningCount:result.contentWarnings.length}:{}),errors:result.errors},null,2));if(!result.ok)process.exitCode=1;}
  else throw Error('未知命令 '+command);
 }catch(e){console.error(JSON.stringify({ok:false,error:e.message}));process.exitCode=1;}
}
