#!/usr/bin/env node
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,dirname,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {launchChromium} from './launch-browser.mjs';
import {renderSvgToPngBuffer} from './raster-engine.mjs';

// Inspect every embedded SVG, not just the outer file: successful decode alone
// does not prove an SVG's nested images were available.
export function inspectSvg(text,state={bytes:0,documents:[]},depth=0){
 if(depth>4||state.documents.length>=128)throw Error('内嵌SVG层级或数量过大');
 state.bytes+=Buffer.byteLength(text,'utf8');if(state.bytes>10_000_000)throw Error('SVG及内嵌资源超过10MB限制');
 const svg=text.replace(/^\s*<\?xml[^>]*>\s*/i,'').trim();
 if(!/^<svg[\s>]/i.test(svg)||!/<\/svg>\s*$/i.test(svg))throw Error('输入必须是完整SVG');
 if(/<!DOCTYPE|<!ENTITY|<\s*(script|iframe|object|embed)\b/i.test(svg)||[...svg.matchAll(/<[^>]+>/g)].some(m=>/\s+on[a-z]+\s*=/i.test(m[0])))throw Error('SVG含不允许的活动内容');
 if(/\bxml:base\s*=|\bsrcset\s*=/i.test(svg))throw Error('SVG不支持外部基地址或响应式资源');
 if(/<style\b[^>]*>[\s\S]*?@import[\s\S]*?<\/style>/i.test(svg))throw Error('SVG样式禁止外部导入');
 state.documents.push(svg);
 function resource(value){
  // XMLSerializer escapes CSS url("#id") quotes inside attributes. Decode
  // equivalent XML spelling before applying the same self-contained allowlist.
  value=value.replace(/&(?:quot|apos|amp|lt|gt|#x[0-9a-f]+|#\d+);/gi,entity=>{const key=entity.slice(1,-1).toLowerCase(),named={quot:'"',apos:"'",amp:'&',lt:'<',gt:'>'};return Object.hasOwn(named,key)?named[key]:String.fromCodePoint(key.startsWith('#x')?parseInt(key.slice(2),16):parseInt(key.slice(1),10));}).trim();
  if((value.startsWith('"')&&value.endsWith('"'))||(value.startsWith("'")&&value.endsWith("'")))value=value.slice(1,-1).trim();
  if(value.startsWith('#'))return;
  const data=value.match(/^data:image\/(png|jpeg|svg\+xml);base64,([a-z0-9+/=\s]+)$/i);
  if(!data)throw Error('SVG资源必须自包含；禁止外部链接/文件');
  if(data[1].toLowerCase()==='svg+xml')inspectSvg(Buffer.from(data[2].replace(/\s/g,''),'base64').toString('utf8'),state,depth+1);
 }
 for(const match of svg.matchAll(/(?:\bxlink:href|\bhref|\bsrc)\s*=\s*['"]([^'"]+)['"]/gi))resource(match[1]);
 for(const match of svg.matchAll(/url\(\s*['"]?([^)'"\s]+)['"]?\s*\)/gi))resource(match[1]);
 return {svg,documents:state.documents};
}

/** Self-contained SVG to PNG/JPEG; content/architecture validity is checked elsewhere. */
export async function exportImage(input,output,{width,scale=1,background='transparent',browser:browserPath}={}){
 if(width!==undefined&&(!Number.isInteger(width)||width<1||width>16384))throw Error('width须为1–16384整数');
 if(!Number.isFinite(scale)||scale<.25||scale>4)throw Error('scale须在0.25–4之间');
 if(!['transparent','white'].includes(background))throw Error('background只支持transparent或white');
 const format=extname(output).toLowerCase();if(!['.png','.jpg','.jpeg'].includes(format))throw Error('只支持PNG/JPEG输出');
 const {svg,documents}=inspectSvg(await readFile(input,'utf8'));
 if(format==='.png'&&!browserPath){
  const vbMatch=svg.match(/\bviewBox\s*=\s*["']\s*([+-]?[\d.eE+-]+)[\s,]+([+-]?[\d.eE+-]+)[\s,]+([+-]?[\d.eE+-]+)[\s,]+([+-]?[\d.eE+-]+)\s*["']/i);
  if(!vbMatch)throw Error('根SVG须有有效viewBox数值');
  const vb=vbMatch.slice(1).map(Number);
  if(vb.some(v=>!Number.isFinite(v))||vb[2]<=0||vb[3]<=0)throw Error('根SVG须有有效viewBox');
  const targetWidth=width??Math.ceil(vb[2]),targetHeight=Math.ceil(targetWidth*vb[3]/vb[2]);
  if(targetWidth>16384||targetHeight>16384||targetWidth*targetHeight*scale*scale>40_000_000)throw Error('导出尺寸过大；请调整宽度或比例');
  await mkdir(dirname(resolve(output)),{recursive:true});
  const rendered=renderSvgToPngBuffer(svg,{width:targetWidth,scale,background});
  await writeFile(resolve(output),rendered.buffer);
  return {output:resolve(output),format:'png',width:rendered.width,height:rendered.height,scale,engine:'resvg'};
 }
 const {chromium}=await import('playwright').catch(()=>{throw Error('JPEG或指定浏览器导出需要Playwright：请运行 npm install playwright。')});
 const browser=await launchChromium(chromium,browserPath).catch(e=>{throw Error('未找到可用Chrome/Edge/Chromium；可指定 --browser PATH、设置 CHROME_PATH 或在Skill目录运行 npx playwright install chromium。'+e.message.split('\n')[0])});
 try{
  const context=await browser.newContext({javaScriptEnabled:false,viewport:{width:1200,height:800},deviceScaleFactor:scale});
  await context.route('**/*',route=>route.abort());const page=await context.newPage();
  const parsed=await page.evaluate(documents=>{
   let viewBox;
   for(const [i,text] of documents.entries()){
    const doc=new DOMParser().parseFromString(text,'image/svg+xml');
    const error=doc.querySelector('parsererror')?.textContent;
    if(error)return {error:'SVG XML格式错误：'+error.slice(0,180)};
    const root=doc.documentElement;
    if(root.localName!=='svg'||root.namespaceURI&&root.namespaceURI!=='http://www.w3.org/2000/svg')return {error:'根元素必须为SVG'};
    if(i===0)viewBox=root.getAttribute('viewBox');
   }
   return {viewBox};
  },documents);
  if(parsed.error)throw Error(parsed.error);
  const parts=parsed.viewBox?.trim().split(/[\s,]+/);
  const svgNumber=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
  if(!parts||parts.length!==4||!parts.every(part=>svgNumber.test(part)))throw Error('根SVG须有有效viewBox数值');
  const vb=parts.map(Number);
  if(!vb||vb.length!==4||!vb.every(Number.isFinite)||vb[2]<=0||vb[3]<=0)throw Error('根SVG须有有效viewBox');
  const targetWidth=width??Math.ceil(vb[2]),targetHeight=Math.ceil(targetWidth*vb[3]/vb[2]);
  if(targetWidth>16384||targetHeight>16384||targetWidth*targetHeight*scale*scale>40_000_000)throw Error('导出尺寸过大；请调整宽度或比例');
  await page.setViewportSize({width:targetWidth,height:targetHeight});
  await page.setContent(`<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src 'none'; frame-src 'none'"><style>html,body{margin:0;padding:0;background:${background==='white'||format!=='.png'?'white':'transparent'}}body>svg{display:block;width:${targetWidth}px;height:${targetHeight}px}</style>${svg}`);
  await page.evaluate(async()=>{
   await document.fonts.ready;
   for(const element of document.querySelectorAll('svg *')){
    const href=element.getAttribute('href')??element.getAttributeNS('http://www.w3.org/1999/xlink','href')??element.getAttribute('src');
    if(href?.startsWith('data:')){const image=new Image();image.src=href;await image.decode();}
   }
  });
  const check=await page.evaluate(()=>{const s=document.querySelector('body>svg'),bounds=s?.getBoundingClientRect();return {width:bounds?.width,height:bounds?.height,textElements:s?.querySelectorAll('text').length,foreignObjects:s?.querySelectorAll('foreignObject').length}});
  if(!check.width||!check.height)throw Error('SVG未能形成有效导出区域');
  await mkdir(dirname(resolve(output)),{recursive:true});await page.locator('body>svg').screenshot({path:resolve(output),type:format==='.png'?'png':'jpeg',omitBackground:format==='.png'&&background==='transparent',animations:'disabled',...(format==='.png'?{}:{quality:92})});
  const data=await readFile(output);if(!data.length)throw Error('导出文件为空');
  return {input:resolve(input),output:resolve(output),format:format==='.png'?'png':'jpeg',width:targetWidth,height:targetHeight,scale,background:format==='.png'?background:'white',bytes:data.length,scriptDisabled:true,externalRequestsBlocked:true,embeddedSvgDocuments:documents.length-1,...check};
 }finally{await browser.close()}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  const args=process.argv.slice(2);if(args.includes('--help')){console.log('node scripts/export-image.mjs INPUT.svg --out OUTPUT.png|jpg [--width 1200] [--scale 2] [--background transparent|white] [--browser PATH]');process.exit(0)}
  const input=args.shift();const options={};let out;
  while(args.length){const key=args.shift(),value=args.shift();if(!value)throw Error('缺少参数值');if(key==='--out')out=value;else if(['--width','--scale'].includes(key))options[key.slice(2)]=Number(value);else if(['--background','--browser'].includes(key))options[key.slice(2)]=value;else throw Error(`未知参数${key}`)}
  if(!input||!out)throw Error('须提供INPUT.svg与--out OUTPUT.png|jpg');console.log(JSON.stringify(await exportImage(input,out,options),null,2));
 }catch(e){console.error(JSON.stringify({ok:false,error:e.message}));process.exitCode=1}
}
