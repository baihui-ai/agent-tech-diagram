import {CALLOUTS,renderFamilyIcon} from './icon-family.mjs';
import {escapeXml} from './xml-text.mjs';
import {wrapText} from './visual-parts.mjs';
export function renderCallout({kind,text,source,trigger,impact,x=0,y=0,width=500,theme}){
 if(!Object.hasOwn(CALLOUTS,kind))throw Error('未知提示类型');
 if(!source?.trim()||!text?.trim())throw Error('提示必须有文字和来源；来源字段存在仍需内容审查');
 if(kind==='risk'&&(!trigger?.trim()||!impact?.trim()))throw Error('风险必须说明触发条件与影响');
 if(![x,y,width].every(Number.isFinite)||width<160||!theme)throw Error('提示区域无效');
 const item=CALLOUTS[kind],body=kind==='risk'?`${text}；触发：${trigger}；影响：${impact}`:text,lines=wrapText(body,width-72,14);
 const height=54+lines.length*22;if(lines.length>5)throw Error('提示过长，放正文或展开说明');
 return {width,height,svg:`<g data-callout="${kind}" data-source="${escapeXml(source)}"><rect x="${x}" y="${y}" width="${width}" height="${height}" rx="12" fill="${theme.captionFill??theme.nodeFill}" stroke="${theme.accent}"/><path d="M${x+2} ${y+14}v${height-28}" stroke="${theme.accent}" stroke-width="4"/>${renderFamilyIcon(item.icon,{x:x+12,y:y+14,size:32,theme})}<text x="${x+56}" y="${y+28}" font-size="16" font-weight="700" fill="${theme.focusText??theme.accent}">${item.label}</text>${lines.map((line,i)=>`<text x="${x+56}" y="${y+53+i*22}" font-size="14" fill="${theme.ink}">${escapeXml(line)}</text>`).join('')}</g>`};
}
