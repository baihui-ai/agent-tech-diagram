import{mkdir,mkdtemp,writeFile,rename}from'node:fs/promises';
import{resolve,join}from'node:path';
import{randomUUID,createHash}from'node:crypto';
import{renderPanorama}from'../gallery/architecture-panorama.mjs';
export async function renderPanoramaPpt(model,output,{width=1920,...options}={}){
 const root=resolve(output);await mkdir(root,{recursive:true});const stage=await mkdtemp(join(root,'.panorama-'));
 await writeFile(join(stage,'source.model.json'),JSON.stringify(model,null,2)+'\n');await writeFile(join(stage,'source.meta.json'),JSON.stringify({kind:'original-source-model',sha256:createHash('sha256').update(JSON.stringify(model)).digest('hex')},null,2));
 const raw=await renderPanorama(model,{...options,width,out:join(stage,'diagram')});let report;
 if(raw.ok){const generation=join(root,'generation-'+randomUUID()),remap=v=>typeof v==='string'?(v===stage?generation:v.startsWith(stage+'/')?generation+v.slice(stage.length):v):Array.isArray(v)?v.map(remap):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,remap(x)])):v;
  report=remap({...raw,sourceModel:join(stage,'source.model.json'),sourceMetadata:join(stage,'source.meta.json'),report:join(stage,'diagram.report.json'),publication:{mode:'atomic-generation-directory',directory:stage},entryReport:join(root,'report.json'),widthBudget:{basis:'output-pixels',source:'PPT full-page width',mode:'ppt-full-width',pageWidth:1920,targetWidth:1920,maxWidth:1920,actualWidth:raw.width,actualPngWidth:raw.width,scaled:false}});await writeFile(join(stage,'diagram.report.json'),JSON.stringify(report,null,2)+'\n');await rename(stage,generation);
 }else report={...raw,diagnostic:stage,sourceModel:join(stage,'source.model.json'),entryReport:join(root,'report.json')};
 const temporary=join(root,'report.'+randomUUID()+'.tmp');await writeFile(temporary,JSON.stringify(report,null,2)+'\n');await rename(temporary,join(root,'report.json'));return report;
}
