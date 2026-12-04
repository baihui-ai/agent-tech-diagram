#!/usr/bin/env node
import {mkdir,readdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,basename} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {createHash} from 'node:crypto';
import {renderDiagram} from './diagram.mjs';
import {QualityBrowser} from './quality.mjs';
import {TYPES} from './model.mjs';
import {themes} from './style-kit.mjs';
export function variants(base,{features=true}={}){
 const rows=[{id:'base',model:base,expect:'accept',png:true,features:['G02','G10','G11','G12','G13']}];if(!features)return rows;
 const add=(id,change,expect='accept',keys=[])=>{const m=structuredClone(base);change(m);rows.push({id,model:m,expect,png:false,features:keys});};
 add('low',m=>m.composition.density='low','accept',['G01']);add('high',m=>m.composition.density='high','accept',['G03']);
 for(const [id,label,key] of [['long-cn','用于核对长中文内容完整保留以及自动换行不会裁切的订单对象名称'.repeat(2),'G04'],['long-en','OrderReconciliationInternationalWarehouseConsistencyReadModelIdentifier','G05']])add(id,m=>{m.nodes[0].label=label;m.composition.direction='DOWN';m.composition.readingWidth=2400;m.lockText=[label];},'accept',[key]);
 add('focus',m=>m.composition.focus=[m.nodes.at(-1).id],'accept',['G06']);
 add('fixed',m=>{m.composition.canvas={width:2400,height:2000};m.composition.readingWidth=2400;},'accept',['G07']);
 add('too-small',m=>m.composition.canvas={width:160,height:120},'reject-capacity',['G08']);
 add('evidence',m=>m.nodes[0].evidence=['missing-source'],'reject',['G09']);
 add('locked',m=>m.lockText=[...m.nodes.map(n=>n.label),...m.edges.map(e=>e.label).filter(Boolean)],'accept',['G12']);
 add('assumption',m=>{m.allowAssumptions=true;m.nodes[0].assumption=true;},'accept',['G09','G12']);
 add('xml-text',m=>{m.nodes[0].label='A&B <script> "PG"';m.lockText=[m.nodes[0].label];},'accept',['G10','G12']);
 add('annotations',m=>{m.sources.evalAnnotation={text:'合成测试说明：先核对内容，再生成静态图；来源不完整时需要重新核对，否则可能无法确认内容。',location:'synthetic-evaluation:annotation'};m.caption={title:'先核对内容，再生成静态图',text:'合成测试说明，不代表真实系统。',focus:['核对内容'],evidence:['evalAnnotation']};m.notes=[{id:'evalRiskNote',kind:'risk',text:'缺少来源时需要重新核对',trigger:'来源不完整',impact:'可能无法确认内容',anchor:m.nodes[0].id,evidence:['evalAnnotation']}];m.mascotState='checking';},'accept',['G06','G12']);
 add('overflow-word',m=>m.nodes[0].label='W'.repeat(2000),'reject-capacity',['G08']);
 return rows;
}
export async function evaluate({out,cases=new URL('../evals/pipeline/cases/',import.meta.url),extraCases,extraOnly=false,features=true,png=true,concurrency=3}={}){
 out=resolve(out??'diagrams/evaluation');await mkdir(out,{recursive:true});const browser=await QualityBrowser.create(),jobs=[],results=[];
 if(!extraOnly)for(const type of TYPES){const base=JSON.parse(await readFile(new URL(type+'.json',typeof cases==='string'?pathToFileURL(resolve(cases)+'/'):cases),'utf8'));for(const variant of variants(base,{features}))for(const style of Object.keys(themes.styles))for(const outline of variant.id==='base'?['hand-drawn','normal']:['hand-drawn'])jobs.push({type,style,outline,...variant});}
 if(extraCases)for(const file of (await readdir(resolve(extraCases))).filter(f=>f.endsWith('.json'))){const model=JSON.parse(await readFile(resolve(extraCases,file),'utf8'));for(const style of Object.keys(themes.styles))for(const outline of ['hand-drawn','normal'])jobs.push({type:model.type,style,outline,id:'extra-'+basename(file,'.json'),model,expect:'accept',png:true,features:['type-specific-extended']});}
 const fingerprint=async()=>{const result={},files=[...(await readdir(new URL('./',import.meta.url))).filter(f=>f.endsWith('.mjs')),'../package.json','../package-lock.json','../assets/styles/themes.json','../assets/icons/manifest.json','../assets/prepared-assets.json',...(await readdir(new URL('../evals/pipeline/',import.meta.url),{recursive:true})).filter(f=>/\.(?:json|mmd)$/.test(f)).map(f=>'../evals/pipeline/'+f)];for(const file of files.sort())result[file]=createHash('sha256').update(await readFile(new URL(file,import.meta.url))).digest('hex');return result;};
 const startedFingerprints=await fingerprint();
 let next=0;async function worker(){while(next<jobs.length){const index=next++,job=jobs[index],prefix=resolve(out,job.type,job.id,job.style+'-'+job.outline);const report=await renderDiagram(job.model,prefix,{style:job.style,outline:job.outline,png:png&&job.png,qualityBrowser:browser});const actual=report.ok?'accept':report.errors.some(e=>String(e.code).includes('CAPACITY')||e.code==='READABILITY')?'reject-capacity':'reject';const passed=job.expect==='accept'?actual==='accept':job.expect==='reject-capacity'?actual==='reject-capacity':actual!=='accept';results.push({type:job.type,case:job.id,style:job.style,outline:job.outline,features:job.features,expect:job.expect,actual,status:passed?'passed':'failed',report:prefix+'.report.json',output:report.output,errors:report.errors});if(results.length%120===0)console.log(JSON.stringify({completed:results.length,total:jobs.length,failed:results.filter(x=>x.status==='failed').length}));}}
 try{await Promise.all(Array.from({length:concurrency},worker));}finally{await browser.close();}
 results.sort((a,b)=>(a.type+'/'+a.case+'/'+a.style+'/'+a.outline).localeCompare(b.type+'/'+b.case+'/'+b.style+'/'+b.outline));
 const fingerprints=await fingerprint();
 const sourceStable=JSON.stringify(startedFingerprints)===JSON.stringify(fingerprints);const summary={sourceStable,startedFingerprints,scope:'正式模型→图型校验→代码布局→静态SVG/PNG；基础15×12×2=360，另含跨风格容量/长文案/来源/保真变体；不是任意未来业务事实证明',cases:results.length,passed:results.filter(r=>r.status==='passed').length,failed:results.filter(r=>r.status==='failed').length+(sourceStable?0:1),basic:results.filter(r=>r.case==='base').length,featureScenarios:results.filter(r=>r.case!=='base').length,fingerprints,results};
 await writeFile(resolve(out,'results.json'),JSON.stringify(summary,null,2)+'\n');
 let html='';for(const type of TYPES){html+=`<section><h2>${type}</h2>`;for(const r of results.filter(v=>v.type===type&&v.case==='base')){const path=r.output?.svg?.slice(out.length+1);html+=`<article><h3>${r.style} · ${r.outline} · ${r.status}</h3>${path?`<a href="${path}"><img loading="lazy" src="${path}" alt="${type} ${r.style}"></a>`:'<p>失败诊断见results.json</p>'}</article>`;}html+='</section>';}
 await writeFile(resolve(out,'index.html'),`<!doctype html><meta charset="utf-8"><title>正式管线评测</title><style>body{font:16px system-ui;margin:24px;background:#f6f7f9;color:#20262e}section{display:flex;flex-wrap:wrap;gap:16px}h2{width:100%}article{background:white;width:calc(50% - 16px);padding:16px;box-sizing:border-box}h3{font-size:15px}img{width:100%}</style><h1>正式管线评测</h1><p>${summary.passed}通过 / ${summary.failed}失败；${summary.cases}场景。真实事实仍须对照来源核对。</p>${html}`);
 console.log(JSON.stringify({out,cases:summary.cases,passed:summary.passed,failed:summary.failed,basic:summary.basic}));return summary;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){try{const {values}=parseArgs({options:{out:{type:'string'},cases:{type:'string'},'extra-cases':{type:'string'},'extra-only':{type:'boolean'},'base-only':{type:'boolean'},'no-png':{type:'boolean'}}});const r=await evaluate({out:values.out,cases:values.cases,extraCases:values['extra-cases'],extraOnly:values['extra-only'],features:!values['base-only'],png:!values['no-png']});if(r.failed)process.exitCode=1;}catch(e){console.error(e.stack);process.exitCode=1;}}
