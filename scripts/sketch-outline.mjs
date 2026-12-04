import {escapeXml} from './xml-text.mjs';
/** Deterministic two-pass outline; curvature is decorative, never a semantic dash. */
export function sketchOutline({x,y,width:w,height:h,stroke='#111111',fill='#FFFFFF',strokeWidth=2,roughness=1,radius=22}){
 if(![x,y,w,h,strokeWidth,roughness,radius].every(Number.isFinite)||w<24||h<24||strokeWidth<=0||roughness<0||roughness>2||radius<0)throw Error('无效手绘边框参数');
 const r=Math.min(radius,w/5,h/5),j=roughness;
 const first=`M${x+r} ${y+1*j}Q${x+w*.45} ${y-1.2*j} ${x+w-r} ${y+.6*j}Q${x+w+.8*j} ${y+.3*j} ${x+w} ${y+r}Q${x+w-1.8*j} ${y+h*.53} ${x+w+.3*j} ${y+h-r}Q${x+w-.4*j} ${y+h+.8*j} ${x+w-r} ${y+h}Q${x+w*.48} ${y+h-1.4*j} ${x+r} ${y+h+.4*j}Q${x-.6*j} ${y+h} ${x+.5*j} ${y+h-r}Q${x+1.5*j} ${y+h*.45} ${x} ${y+r}Q${x-.2*j} ${y+.2*j} ${x+r} ${y+1*j}Z`;
 const second=`M${x+r+2*j} ${y+3*j}Q${x+w*.5} ${y+.3*j} ${x+w-r-1*j} ${y+2.2*j}Q${x+w-2*j} ${y+1.4*j} ${x+w-2*j} ${y+r+1*j}Q${x+w+.5*j} ${y+h*.52} ${x+w-2.5*j} ${y+h-r-1*j}Q${x+w-1.5*j} ${y+h-2*j} ${x+w-r-1*j} ${y+h-2.3*j}Q${x+w*.46} ${y+h+.3*j} ${x+r+1*j} ${y+h-2*j}Q${x+2*j} ${y+h-1.2*j} ${x+2.4*j} ${y+h-r-1*j}Q${x-.2*j} ${y+h*.48} ${x+2.3*j} ${y+r+1*j}Q${x+1.2*j} ${y+2*j} ${x+r+2*j} ${y+3*j}Z`;
 return `<g data-outline="hand-drawn-double" stroke-linejoin="round" stroke-linecap="round"><path d="${first}" fill="${escapeXml(fill)}" stroke="${escapeXml(stroke)}" stroke-width="${strokeWidth}"/><path d="${second}" fill="none" stroke="${escapeXml(stroke)}" stroke-width="${Math.max(.65,strokeWidth*.42)}" opacity=".72"/></g>`;
}
