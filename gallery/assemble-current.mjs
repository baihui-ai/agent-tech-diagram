#!/usr/bin/env node
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const skillRoot=fileURLToPath(new URL('..',import.meta.url));
const base=resolve(process.argv[2]??'tech-diagram-workspace/iteration-10'),largeDir=process.argv[3]??'large-certified',stressDir=process.argv[4]??'stress-certified';
const load=async p=>JSON.parse(await readFile(p,'utf8'));
const large=await load(base+'/'+largeDir+'/results.json'),catalog=await load(base+'/catalog/latest/results.json');
if(!large.sourceStable||!catalog.coverage.complete)throw Error('当前评测未完成或依赖发生变化');
const motions=new Map(catalog.motion.filter(r=>r.status==='passed').map(r=>[r.key,r.output.svg]));
const stress=await load(base+'/'+stressDir+'/results.json'),cross=await load(base+'/'+stressDir+'/cross-results.json');if(stress.failed||cross.failed||stress.splitChecks.some(c=>!c.split.ok))throw Error('容量检查未通过');const results=[...large.results.map(r=>({...r,check:(r.check??'')+' 这是旧直接接口的源阅读预算对照，不采用屏幕80%默认；新默认见屏宽预算示例。'})),...stress.results,...cross.results];
for(const c of stress.splitChecks){for(const p of c.split.pages){const svg=await readFile(p.output.svg,'utf8'),vb=svg.match(/viewBox="([^"]+)"/)[1].split(/\s+/).map(Number);p.width=vb[2];}const dir=base+'/'+stressDir+'/'+c.count+'-split-index';await mkdir(dir,{recursive:true});const html='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>容量分组阅读</title><style>body{font:16px/1.7 system-ui;margin:24px}section{margin:24px 0;overflow:auto}img{max-width:none}</style><h1>'+c.count+'节点容量分组</h1><p>机械压力数据，非真实业务。完整覆盖'+c.split.covered+'个原ID；命令/事件配对不拆散；原模型无跨组因果。</p>'+c.split.pages.map((p,i)=>'<section><h2>分组'+(i+1)+'</h2><a href="../'+c.count+'-page-'+(i+1)+'.svg">原尺寸SVG</a><br><img src="../'+c.count+'-page-'+(i+1)+'.svg" style="width:'+p.width+'px" alt="分组'+(i+1)+'"></section>').join('')+'</html>';await writeFile(dir+'/index.html',html);const r=results.find(r=>r.case==='stress-'+c.count);if(r)r.split=dir+'/index.html';}

for(const r of [...catalog.baseline.filter(r=>r.renderer!=='core'),...catalog.features]){
 const input=r.input??(r.model?resolve(skillRoot,r.model):r.output?.svg?.replace(/\.svg$/,'.model.json'));
 const model=await load(resolve(input));
 results.push({...r,model,input:resolve(input),case:r.id??r.feature??(r.type==='domain-landscape'?'commerce-56':'enterprise-overview'),expect:'accept',actual:r.status==='passed'?'accept':'reject',business:true,motionSvg:motions.get(r.key),check:'当前注册表真实渲染与可见特征检查；教学合成案例，请核对领域边界、关系及完整名称。'});
}
if(process.argv[5]){const screen=await load(resolve(process.argv[5]));if(!screen.ok||!screen.sourceStable||screen.rows?.some(r=>r.status!=='passed'))throw Error('屏宽预算矩阵尚未有效通过');for(const r of screen.rows){const input=r.originalModel,model=await load(input),type=r.type??(r.renderer==='overview'?'enterprise-overview':r.renderer==='landscape'?'domain-landscape':model.type);results.push({...r,type,case:'screen-'+r.id,input,model,business:r.group==='complex',errors:r.check?.errors??[],check:'屏宽预算入口：目标显示宽'+r.screenWidth+'px × 80%，上限'+r.widthBudget.maxWidth+'px。源模型保留原事实；实际排版模型见报告output.model。'+(r.expect==='reject'?'本例要求明确拒绝，未找到合格候选不能交付超宽图。':r.group==='alternate-screen'?'显式另一台目标电脑宽度示例，不是本机默认。':'真实源SVG与PNG都核对宽度，未整体缩放。')});}}
const report={sourceStable:true,scope:'本轮复杂业务、自适应与屏宽预算；源旧接口对照和新默认预算明确区分，交叉矩阵不相加宣称独立图数',passed:results.filter(r=>r.status==='passed').length,failed:results.filter(r=>r.status==='failed').length,results};
await writeFile(base+'/additional-results.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({passed:report.passed,failed:report.failed}));
