import{dfdSourcePairGeometry}from'./dfd-source-pairs.mjs';
import{typography}from'./typography.mjs';
import{routePlacedGraph}from'./one-screen-graphs.mjs';
import{contactRouteBackend,validateRouteCandidate}from'./contact-route-backend.mjs';
import{bridgeRoutingObstacles}from'./bridge-routing-obstacles.mjs';
import{auditLayout}from'./quality.mjs';

/** Physical neighborhoods only: never add a process, store, business group,
 * data flow, or temporal interpretation to the source DFD. */
export function dfdNeighborhoodGeometry(m,boxes,{columns=2,nodeGap=128,externalGap=64,rowGap=48,reverse=false}={}){
 if(!Number.isInteger(columns)||columns<1||columns>12||![nodeGap,externalGap,rowGap].every(n=>Number.isFinite(n)&&n>=0)||typeof reverse!=='boolean')throw Error('CAPACITY: 无效DFD邻近布局预算');
 const cap=m.composition.targetWidth-24,processes=m.nodes.filter(n=>n.kind==='process'),stores=m.nodes.filter(n=>n.kind==='store'),externals=m.nodes.filter(n=>n.kind==='external'),used=new Set(),paired=new Map(),weight=(a,b)=>m.edges.filter(e=>e.from===a&&e.to===b||e.from===b&&e.to===a).length;
 const affinity=processes.flatMap(p=>stores.map(s=>({p,s,weight:weight(p.id,s.id),degree:processes.filter(n=>weight(n.id,s.id)).length}))).filter(r=>r.weight).sort((a,b)=>b.weight-a.weight||a.degree-b.degree);for(const row of affinity)if(!paired.has(row.p.id)&&!used.has(row.s.id)){used.add(row.s.id);paired.set(row.p.id,row.s);}
 const clusters=externals.map(n=>({external:n,rows:[]})),loose={external:null,rows:[]};
 for(const p of processes){const external=externals.filter(n=>weight(n.id,p.id)).sort((a,b)=>weight(b.id,p.id)-weight(a.id,p.id))[0],cluster=external?clusters.find(c=>c.external.id===external.id):loose;cluster.rows.push({process:p,store:paired.get(p.id)});}
 for(const s of stores.filter(s=>!used.has(s.id))){const candidates=[...clusters,loose].map(c=>({c,weight:c.rows.reduce((sum,r)=>sum+(r.process?weight(r.process.id,s.id):0),0)})).sort((a,b)=>b.weight-a.weight);(candidates[0]?.weight?candidates[0].c:loose).rows.push({store:s});}if(loose.rows.length)clusters.push(loose);
 if(m.nodes.some(n=>!['external','process','store'].includes(n.kind)))return null;
 const panels=clusters.map(c=>{
  const rows=reverse?[...c.rows].reverse():c.rows,external=c.external&&boxes.get(c.external.id),pw=Math.max(0,...rows.map(r=>r.process?boxes.get(r.process.id).width:0)),sw=Math.max(0,...rows.map(r=>r.store?boxes.get(r.store.id).width:0)),px=external?external.width+externalGap:0,sx=px+pw+(pw&&sw?nodeGap:0),nodes=[],stations=[];
  let y=0;for(const r of rows){const p=r.process&&boxes.get(r.process.id),s=r.store&&boxes.get(r.store.id),h=Math.max(p?.height??0,s?.height??0);if(p)nodes.push({...p,x:px+(pw-p.width)/2,y:y+(h-p.height)/2});if(s)nodes.push({...s,x:sx+(sw-s.width)/2,y:y+(h-s.height)/2});if(p&&s)stations.push({x:px+pw+nodeGap/2,y:y+h/2});if(external&&p)stations.push({x:external.width+externalGap/2,y:y+h/2});y+=h+rowGap;}
  const height=Math.max(external?.height??0,rows.length?y-rowGap:0);if(external)nodes.push({...external,x:0,y:(height-external.height)/2});
  return{width:Math.max(external?.width??0,sx+sw,px+pw),height,nodes,stations};
 });
 const count=Math.min(columns,panels.length);if(!count)return null;const heights=Array(count).fill(0),widths=Array(count).fill(0),assignments=[];
 for(const panel of [...panels].sort((a,b)=>b.height-a.height)){const col=heights.indexOf(Math.min(...heights));assignments.push({panel,col,y:heights[col]});heights[col]+=panel.height+48;widths[col]=Math.max(widths[col],panel.width);}
 const width=widths.reduce((a,b)=>a+b,0)+48*(count-1),height=Math.max(...heights)-48+32;if(width+32>cap||height>900)return null;
 const nodes=[],stations=[],dx=(cap-width)/2;for(const{panel,col,y}of assignments){const x=dx+widths.slice(0,col).reduce((a,b)=>a+b,0)+48*col+(widths[col]-panel.width)/2;for(const n of panel.nodes)nodes.push({...n,x:n.x+x,y:n.y+y+16});for(const s of panel.stations)stations.push({x:s.x+x,y:s.y+y+16});}
 return{width:cap,height,nodes,groups:[],stations,edges:[],kind:'graph',presentation:{strategy:'ppt-dfd-source-neighborhoods',actualDirection:'EXTERNAL_PROCESS_STORE',sourceDirection:m.composition.direction,fontProfile:typography(m).profile,sourceScale:1,columns,nodeGap,externalGap,rowGap,reverse}};
}

export function oneScreenDfdLayout(m,measures,tools){
 if(m.type!=='dfd'||!typography(m).explicit||!m.composition.targetWidth||m.groups.length||m.composition.focusDecoration==='ring'||m.nodes.length<12||m.nodes.length>80||m.edges.length>120)return null;
 const boxes=new Map(m.nodes.map(n=>[n.id,tools.measureAtWidth(n,144)])),choices=[];
 for(const reverse of[false,true]){const candidates=[];for(const columns of[2,3])for(const nodeGap of[128,160])for(const externalGap of[64,88])for(const rowGap of[48,96,144,192,240,288]){const g=dfdNeighborhoodGeometry(m,boxes,{columns,nodeGap,externalGap,rowGap,reverse});if(g)candidates.push(g);}const selected=[];for(const target of[840,640,420]){const g=[...candidates].filter(g=>!selected.includes(g)).sort((a,b)=>Math.abs(a.height-target)-Math.abs(b.height-target)||b.presentation.nodeGap-a.presentation.nodeGap)[0];if(g)selected.push(g);}choices.push(...selected);}
 const routeChoices=m.nodes.filter(n=>n.kind==='process').length>=6?[...choices.slice(0,2),...[3,4,5,2].map(columns=>dfdSourcePairGeometry(m,tools,{columns})).filter(Boolean)]:choices;
 const failed=[];for(const geometry of routeChoices)for(const order of['source','short']){
  if(geometry.edges.length&&!validateRouteCandidate(m,structuredClone(geometry),tools).ok)continue;
  const visual=order==='source'&&failed.length?{...m,edges:[...m.edges].sort((a,b)=>{const rank=id=>{const i=failed.indexOf(id);return i<0?failed.length:i;};return rank(a.id)-rank(b.id);})}:m;
  const candidate=routePlacedGraph(visual,structuredClone(geometry),{...tools,onDiagnostic:r=>{if(['free-grid-route','free-grid-unlabeled-route'].includes(r.phase)&&r.edge){const index=failed.indexOf(r.edge);if(index>=0)failed.splice(index,1);failed.unshift(r.edge);}tools.onDiagnostic?.(r);},preferDirectLabels:true,pathRouter:contactRouteBackend(m,tools),validateCandidate:part=>validateRouteCandidate(m,part,tools),crossingObstacles:edges=>bridgeRoutingObstacles(edges)},order);
  if(!candidate)continue;
  if(candidate.presentation.strategy==='ppt-dfd-source-pairs'){const top=Math.min(...candidate.nodes.map(n=>n.y),...candidate.edges.flatMap(e=>[...e.points.map(p=>p.y),...(e.labels??[]).map(r=>r.y)])),trim=Math.max(0,top-16);if(trim){for(const n of candidate.nodes){n.y-=trim;if(n.textBox)n.textBox.y-=trim;}for(const e of candidate.edges){for(const p of e.points)p.y-=trim;for(const r of e.labels??[])r.y-=trim;}candidate.height-=trim;candidate.presentation.leadingWhitespaceTrim=trim;}}
  tools.finalize?.(candidate);const result=auditLayout(m,candidate);tools.onDiagnostic?.({phase:'dfd-neighborhood-audit',presentation:candidate.presentation,audit:result});if(result.ok)return candidate;
 }
 return null;
}
