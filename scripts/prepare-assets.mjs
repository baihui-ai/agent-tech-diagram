#!/usr/bin/env node
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {themes,getTheme} from './style-kit.mjs';
import {FAMILY_ICONS,FAMILY_ICON_VIEWBOX,renderFamilyIcon} from './icon-family.mjs';
import {STATUS_LABELS,statusBadge} from './visual-parts.mjs';
import {getCapeManifest} from './mascot-assets.mjs';
const root=new URL('../assets/',import.meta.url);const hash=value=>createHash('sha256').update(value).digest('hex');
const xml=(vb,body,title)=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" font-family="system-ui, 'PingFang SC', 'Microsoft YaHei', sans-serif"><title>${title}</title>${body}</svg>`;
let previousPrepared;try{previousPrepared=JSON.parse(await readFile(new URL('prepared-assets.json',root),'utf8'));}catch{}
async function prepareFamily(id,item,style){
 const variants={};await mkdir(new URL(`illustrations/${style}/`,root),{recursive:true});
 for(const outline of ['hand-drawn','normal']){
  const t=getTheme(style,{outline}),svg=xml(FAMILY_ICON_VIEWBOX,renderFamilyIcon(id,{size:48,theme:t}),item.label),file=`illustrations/${style}/${id}${outline==='normal'?'.normal':''}.svg`,geometrySignature=hash(JSON.stringify({body:item.body,rough:Boolean(t.rough),viewBox:FAMILY_ICON_VIEWBOX,stroke:'1.8-round'})),prior=previousPrepared?.family?.[id]?.styles?.[style],old=prior?.outlines?.[outline]??(outline==='hand-drawn'?prior:undefined);
  await writeFile(new URL(file,root),svg);
  variants[outline]={file,sha256:hash(svg),viewBox:FAMILY_ICON_VIEWBOX,geometrySignature,...(old?.geometrySignature===geometrySignature?{...(old.actualGlyphBounds?{actualGlyphBounds:old.actualGlyphBounds}:{}),...(old.geometryBounds?{geometryBounds:old.geometryBounds}:{}),...(old.measurement?{measurement:old.measurement}:{})}:{})};
 }
 return {...variants['hand-drawn'],outlines:variants};
}
if(process.argv.includes('--family-only')){
 const current=previousPrepared;if(!current)throw Error('family-only需要已有prepared-assets manifest，不能伪造非family资产');
 const family={};
 for(const[id,item]of Object.entries(FAMILY_ICONS)){
  family[id]={label:item.label,category:item.category,styles:{}};
  for(const style of Object.keys(themes.styles)){
   family[id].styles[style]=await prepareFamily(id,item,style);
  }
 }
 current.family=family;current.totals.family=Object.keys(family).length*Object.keys(themes.styles).length;
 await writeFile(new URL('prepared-assets.json',root),JSON.stringify(current,null,2)+'\n');
 console.log(JSON.stringify({scope:'family-only; approved capes/status/technology untouched',family:current.totals.family,outlineFiles:current.totals.family*2,viewBox:FAMILY_ICON_VIEWBOX}));process.exit(0);
}
const original=JSON.parse(await readFile(new URL('icons/manifest.json',root),'utf8'));
const manifest={version:1,default:themes.default,styleIds:Object.keys(themes.styles),family:{},mascots:{},status:{},totals:{family:0,technology:0,mascots:0,status:0},notes:'Prebuilt theme assets. Color-adapted technology graphics are project theme variants, not official recolored brand originals.'};
const rgb=hex=>hex.match(/[a-f0-9]{2}/gi).map(x=>parseInt(x,16)/255);
for(const [id,item] of Object.entries(FAMILY_ICONS))manifest.family[id]={label:item.label,category:item.category,styles:{}};
// The approved cape art is copied once into assets and only registered here.
// Never redraw it from renderKoala: gestures, outfits and exact source bytes are approved.
const cape=getCapeManifest();
for(const [id,pose] of Object.entries(cape.poses))manifest.mascots[id]={...pose,styles:{}};
for(const [id,label] of Object.entries(STATUS_LABELS))manifest.status[id]={label,styles:{}};
for(const entry of Object.values(original.icons))entry.themed={};
for(const style of Object.keys(themes.styles)){
 const t=getTheme(style);
 for(const kind of ['illustrations','status','mascots'])await mkdir(new URL(`${kind}/${style}/`,root),{recursive:true});
 await mkdir(new URL(`icons/themed/${style}/`,root),{recursive:true});
 for(const [id,item] of Object.entries(FAMILY_ICONS)){
  manifest.family[id].styles[style]=await prepareFamily(id,item,style);manifest.totals.family++;
 }
 for(const [id,label] of Object.entries(STATUS_LABELS)){
  const svg=xml('0 0 96 24',statusBadge(id,{x:4,y:4,ink:t.ink,accent:t.accent}),label),file=`status/${style}/${id}.svg`;
  await writeFile(new URL(file,root),svg);manifest.status[id].styles[style]={file,sha256:hash(svg)};manifest.totals.status++;
 }
 for(const [id,pose] of Object.entries(cape.poses)){
  const entry=pose.styles[style];if(!entry)throw Error('缺少已批准考拉风格：'+id+'/'+style);
  const svg=await readFile(new URL(entry.file,root));if(hash(svg)!==entry.sha256)throw Error('已批准考拉hash错误：'+id+'/'+style);
  manifest.mascots[id].styles[style]={...entry};manifest.totals.mascots++;
 }
 const foreground=rgb(t.iconInk??t.focusText??t.accent),paper=rgb(t.regularFill??t.nodeFill);
 const matrix=foreground.map((color,i)=>`${.2126*(paper[i]-color)} ${.7152*(paper[i]-color)} ${.0722*(paper[i]-color)} 0 ${color}`).join(' ')+' 0 0 0 1 0';
 for(const [id,item] of Object.entries(original.icons)){
  const data=await readFile(new URL('icons/'+item.file,root));if(hash(data)!==item.sha256)throw Error('原始技术图标hash错误：'+id);
  const [x,y,w,h]=item.viewBox.split(/[ ,]+/).map(Number),key=`tone-${style}-${id}`;
  const body=`<defs><filter id="${key}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="${matrix}"/></filter></defs><image x="${x}" y="${y}" width="${w}" height="${h}" href="data:image/svg+xml;base64,${data.toString('base64')}" filter="url(#${key})"/>`;
  const svg=xml(item.viewBox,body,id+' '+t.name+'配色版本'),file=`icons/themed/${style}/${id}.svg`;
  await writeFile(new URL(file,root),svg);item.themed[style]={file,sha256:hash(svg),foreground:t.iconInk??t.focusText??t.accent,paper:t.regularFill??t.nodeFill};manifest.totals.technology++;
 }
}
original.defaultColorPolicy='prebuilt-theme-duotone';original.themeVariants='Original source files are retained for provenance; drawing selects prebuilt theme variants by default.';
await writeFile(new URL('icons/manifest.json',root),JSON.stringify(original,null,2)+'\n');
await writeFile(new URL('prepared-assets.json',root),JSON.stringify(manifest,null,2)+'\n');
console.log(JSON.stringify({default:themes.default,styles:manifest.styleIds.length,totals:manifest.totals}));
