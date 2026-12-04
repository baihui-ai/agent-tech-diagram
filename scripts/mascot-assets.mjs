import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {escapeXml} from './xml-text.mjs';

const assetRoot=new URL('../assets/',import.meta.url);
const manifest=JSON.parse(await readFile(new URL('mascots/cape/manifest.json',assetRoot),'utf8'));
export const CAPE_POSE_IDS=Object.freeze(Object.keys(manifest.poses));
const aliases=new Map();
const normalize=value=>typeof value==='string'?value.trim().toLowerCase().replace(/[\s_-]+/g,''):'';
const extraAliases={thinking:['think'],explaining:['explain','default'],checking:['check','inspection'],waiting:['wait'],success:['complete','completed','done'],alert:['warning','warn'],confused:['confusion','困惑'],failure:['failed','fail'],celebrating:['celebrate','celebration'],defense:['defensive','shield','防御'],guardian:['guard','cape-shield','守护'],hero:['hero-cape','英雄'],reading:['read'],coffee:['cafe'],laptop:['notebook','工作'],sport:['sports','exercise'],travel:['trip'],rest:['sleep','sleeping']};
for(const [id,pose] of Object.entries(manifest.poses))for(const name of [id,pose.label,...(extraAliases[id]??[])])aliases.set(normalize(name),id);

/** Resolve an explicit pose name only; decorations never infer business facts. */
export function resolveCape(value){return aliases.get(normalize(value))??null;}
export function getCapeManifest(){return structuredClone(manifest);}
export function capeMetadata(value){const id=resolveCape(value);return id?{id,...structuredClone(manifest.poses[id])}:null;}

/** Read an approved, prebuilt, upright theme asset. No recoloring or geometry transforms. */
export async function capeImage(state='explaining',x=0,y=0,size=112,{style=manifest.default}={}){
 const id=resolveCape(state);
 if(!id)throw Error('未知披风考拉造型：'+String(state));
 if(!manifest.styleIds.includes(style))throw Error('未知披风考拉风格：'+String(style));
 if(![x,y,size].every(Number.isFinite)||size<=0)throw Error('考拉坐标和尺寸必须有效');
 const pose=manifest.poses[id],entry=pose.styles[style];
 if(!entry)throw Error('该考拉缺少风格素材：'+id+'/'+style);
 const data=await readFile(new URL(entry.file,assetRoot));
 if(createHash('sha256').update(data).digest('hex')!==entry.sha256)throw Error('披风考拉素材完整性不匹配：'+id+'/'+style);
 return `<image data-prepared-mascots="${escapeXml(id)}" data-cape-pose="${escapeXml(id)}" data-cape-state="${escapeXml(pose.state)}" data-cape-outfit="${escapeXml(pose.outfit)}" data-cape-style="${escapeXml(style)}" x="${x}" y="${y}" width="${size}" height="${size}" href="data:image/svg+xml;base64,${data.toString('base64')}"/>`;
}
