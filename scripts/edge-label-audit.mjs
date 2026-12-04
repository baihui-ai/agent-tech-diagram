import{segmentTouchesRect}from'./route-geometry.mjs';
const pointDistance=(p,r)=>Math.hypot(Math.max(r.x-p.x,0,p.x-r.x-r.width),Math.max(r.y-p.y,0,p.y-r.y-r.height));
const toSegment=(p,a,b)=>{const dx=b.x-a.x,dy=b.y-a.y,k=dx*dx+dy*dy,t=k?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/k)):0;return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy);};
function distance(r,a,b){if(segmentTouchesRect(a,b,r))return 0;return Math.min(pointDistance(a,r),pointDistance(b,r),...[[r.x,r.y],[r.x+r.width,r.y],[r.x,r.y+r.height],[r.x+r.width,r.y+r.height]].map(([x,y])=>toSegment({x,y},a,b)));}
/** Edge-label ownership is determined by real placement, not its parent ID.
 * Special timelines, messages and event cards have their own semantic audits.
 */
export function auditEdgeLabelAttachment(m,l){
 if(m.composition.fontProfile!=='ppt-readable'||['gantt','sequence','event-storming','roadmap'].includes(m.type))return[];
 const findings=[];
 for(const e of l.edges??[]){for(const glyph of e.glyphs??[]){if(!(e.labels??[]).some(r=>glyph.x>=r.x-1&&glyph.y>=r.y-1&&glyph.x+glyph.width<=r.x+r.width+1&&glyph.y+glyph.height<=r.y+r.height+1))findings.push({code:'EDGE_LABEL_FRAME',message:'关系文字的真实字形必须位于所属标签框内，不能单独移到其他线路旁',items:[e.id,glyph.text]});}const segments=e.segments??e.points?.slice(1).map((p,i)=>[e.points[i],p])??[];for(const label of e.labels??[]){if(![label.x,label.y,label.width,label.height].every(Number.isFinite)||label.width<=0||label.height<=0)continue;const gap=Math.min(Infinity,...segments.map(([a,b])=>distance(label,a,b)));if(gap>8.001)findings.push({code:'EDGE_LABEL_ATTACHMENT',message:'关系标签必须贴近其实际所属路径，不能移到其他关系旁',items:[e.id],gap});}}
 return findings;
}
