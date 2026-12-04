/** Improve independent nodes inside their original supplied group. No text,
 * membership, size, edge, or boundary is changed. The real router remains the
 * acceptance authority; this bounded search only chooses better cell occupants.
 */
export function improveRelationalPlacement(model,geometry){
 const l=structuredClone(geometry),nm=new Map(l.nodes.map(n=>[n.id,n])),source=new Map(model.nodes.map(n=>[n.id,n])),cent=n=>({x:n.x+n.width/2,y:n.y+n.height/2}),hit=(a,b)=>a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y;
 const edges=model.edges.map(e=>({...e,a:nm.get(e.from),b:nm.get(e.to)})).filter(e=>e.a&&e.b),cross=(a,b,c,d)=>{const side=(p,q,r)=>(q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x);return side(a,b,c)*side(a,b,d)<0&&side(c,d,a)*side(c,d,b)<0;};
 const score=()=>{const es=edges.map(e=>({...e,p:cent(e.a),q:cent(e.b)}));let s=0;for(let i=0;i<es.length;i++){const a=es[i];s+=(Math.abs(a.p.x-a.q.x)+Math.abs(a.p.y-a.q.y))/1000;for(let j=i+1;j<es.length;j++){const b=es[j];if([a.from,a.to].some(id=>id===b.from||id===b.to))continue;if(cross(a.p,a.q,b.p,b.q))s+=30;}}return s;};
 const groupSources=new Map((model.groups??[]).map(g=>[g.id,g])),ancestors=id=>{const out=new Set();while(id&&!out.has(id)){out.add(id);id=groupSources.get(id)?.parent;}return out;};
 const fits=n=>{const allowed=ancestors(source.get(n.id)?.group),g=l.groups.find(g=>g.id===source.get(n.id)?.group);return n.x>=4&&n.y>=4&&n.x+n.width<=l.width-4&&n.y+n.height<=l.height-4&&(!g||n.x>=g.x+4&&n.y>=g.y+42&&n.x+n.width<=g.x+g.width-4&&n.y+n.height<=g.y+g.height-4)&&l.groups.every(other=>allowed.has(other.id)||!hit(n,other))&&l.nodes.every(o=>o===n||!hit(n,o));};
 const maxCandidates=Math.min(256,Math.max(1,Math.floor(2_000_000/Math.max(1,edges.length*edges.length))));let best=score(),swaps=0,candidates=0;
 search: for(let pass=0;pass<2;pass++){let changed=false;for(let i=0;i<l.nodes.length;i++)for(let j=i+1;j<l.nodes.length;j++){const a=l.nodes[i],b=l.nodes[j];if(source.get(a.id)?.group!==source.get(b.id)?.group)continue;if(candidates>=maxCandidates)break search;candidates++;const oldA={x:a.x,y:a.y},oldB={x:b.x,y:b.y},ca=cent(a),cb=cent(b);Object.assign(a,{x:cb.x-a.width/2,y:cb.y-a.height/2});Object.assign(b,{x:ca.x-b.width/2,y:ca.y-b.height/2});const value=fits(a)&&fits(b)?score():Infinity;if(value<best-1e-6){best=value;swaps++;changed=true;}else{Object.assign(a,oldA);Object.assign(b,oldB);}}if(!changed)break;}
 l.presentation={...l.presentation,placementSearch:{strategy:'within-source-group-cell-swaps',passes:2,candidates,maxCandidates,swaps,score:best}};return l;
}
