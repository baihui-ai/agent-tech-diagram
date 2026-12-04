#!/usr/bin/env node
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const run=promisify(execFile);
export function computeScreenBudget(screenWidth,{ratio=.8,source='explicit',basis='logical-pixels'}={}){
 if(!Number.isFinite(screenWidth)||screenWidth<=0)throw Error('SCREEN_WIDTH: 屏幕可用宽度必须是正有限数');
 if(!Number.isFinite(ratio)||ratio<=0||ratio>1)throw Error('SCREEN_RATIO: ratio必须大于0且不超过1');
 const maxWidth=Math.floor(screenWidth*ratio);if(maxWidth<200||maxWidth>16384)throw Error('WIDTH_BUDGET: 当次宽度预算需在200..16384逻辑像素内；不会擅自调整屏幕宽度或ratio');
 return {basis,source,screenWidth,ratio,maxWidth};
}
export async function resolveScreenBudget({screenWidth,ratio=.8,platform=process.platform}={}){
 if(screenWidth!==undefined)return computeScreenBudget(screenWidth,{ratio,source:'explicit --screen-width'});
 if(platform!=='darwin')throw Error('SCREEN_WIDTH_UNAVAILABLE: 当前平台无法可靠读取可用显示宽度，请显式提供--screen-width逻辑像素');
 let stdout;try{({stdout}=await run('/usr/bin/osascript',['-l','JavaScript','-e','ObjC.import("AppKit"); Number($.NSScreen.mainScreen.visibleFrame.size.width)'],{timeout:5000,maxBuffer:4096}));}catch(error){throw Error('SCREEN_WIDTH_UNAVAILABLE: 无法读取macOS可用显示宽度，请显式提供--screen-width；'+error.message);}
 const value=stdout.trim();if(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value))throw Error('SCREEN_WIDTH_UNAVAILABLE: AppKit未返回有效显示宽度，请提供--screen-width');
 return computeScreenBudget(Number(value),{ratio,source:'macOS NSScreen.mainScreen.visibleFrame.width'});
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))try{const args=process.argv.slice(2),opts={};while(args.length){const k=args.shift();if(!['--screen-width','--ratio'].includes(k))throw Error('未知参数 '+k);const v=args.shift();if(v===undefined)throw Error('缺少参数值 '+k);opts[k==='--ratio'?'ratio':'screenWidth']=Number(v);}console.log(JSON.stringify(await resolveScreenBudget(opts),null,2));}catch(error){console.error(JSON.stringify({ok:false,error:error.message}));process.exitCode=1;}
