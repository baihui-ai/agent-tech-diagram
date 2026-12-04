import {escapeXml} from './xml-text.mjs';
export function umlClass({name,kind='class',attributes=[],methods=[],x=0,y=0,width=220,ink='#111111',fill='#FFFFFF'}){
 if(!name||!['class','interface','abstract','enumeration'].includes(kind))throw Error('类名与UML类型必须有效');
 if(![x,y,width].every(Number.isFinite)||width<100||!Array.isArray(attributes)||!Array.isArray(methods))throw Error('无效类图参数');
 const rows=values=>values.length?values:[''];
 const attrs=rows(attributes),ops=rows(methods),header=kind==='class'?42:60,aHeight=attrs.length*22+12,mHeight=ops.length*22+12,height=header+aHeight+mHeight;
 const textRows=[[name,16],...attributes.map(v=>[v,13]),...methods.map(v=>[v,13])];for(const [label,fontSize] of textRows)if([...String(label)].reduce((sum,c)=>sum+fontSize*(/[MWmw@%]/.test(c)?1.05:/[ilI1 .,:;!|()\[\]]/.test(c)?.4:/[A-Z]/.test(c)?.85:/[\x00-\x7f]/.test(c)?.7:1),0)>width-24)throw Error('类名或成员过长，需扩大类框，不能截断');
 return {width,height,svg:`<g data-uml-class="${escapeXml(name)}"><rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${fill}" stroke="${ink}"/><path d="M${x} ${y+header}h${width} M${x} ${y+header+aHeight}h${width}" fill="none" stroke="${ink}"/>${kind!=='class'?`<text x="${x+width/2}" y="${y+20}" text-anchor="middle" font-size="12" fill="${ink}">«${kind==='abstract'?'abstract':kind}»</text>`:''}<text x="${x+width/2}" y="${y+header-14}" text-anchor="middle" font-size="16" font-weight="600" font-style="${kind==='abstract'?'italic':'normal'}" fill="${ink}">${escapeXml(name)}</text>${attrs.map((v,i)=>`<text x="${x+12}" y="${y+header+24+i*22}" font-size="13" fill="${ink}">${escapeXml(v)}</text>`).join('')}${ops.map((v,i)=>`<text x="${x+12}" y="${y+header+aHeight+24+i*22}" font-size="13" fill="${ink}">${escapeXml(v)}</text>`).join('')}</g>`};
}
export function umlRelation(kind,{x1=0,y1=0,x2=180,y2=0,ink='#111111',paper='#FFFFFF'}={}){
 if(!['inheritance','realization','association','dependency','aggregation','composition'].includes(kind))throw Error('未知UML关系：'+kind);
 if(![x1,y1,x2,y2].every(Number.isFinite)||Math.hypot(x2-x1,y2-y1)<40)throw Error('UML关系需要有效空间');
 const length=Math.hypot(x2-x1,y2-y1),angle=Math.atan2(y2-y1,x2-x1)*180/Math.PI;
 const triangle=['inheritance','realization'].includes(kind),diamond=['aggregation','composition'].includes(kind),dashed=['realization','dependency'].includes(kind);
 const start=diamond?18:0,end=triangle?length-15:length;
 return `<g data-uml-relation="${kind}" transform="translate(${x1} ${y1}) rotate(${angle})" fill="none" stroke="${ink}" stroke-width="1.6"><path d="M${start} 0H${end}" ${dashed?'stroke-dasharray="6 4"':''}/>${triangle?`<path d="M${length} 0l-15-8v16Z" fill="${paper}"/>`:''}${diamond?`<path d="M0 0l9-6 9 6-9 6Z" fill="${kind==='composition'?ink:paper}"/>`:''}${kind==='dependency'?`<path d="M${length-10} -6l10 6-10 6"/>`:''}</g>`;
}
