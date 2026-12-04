import{flowBranchSlots}from'./one-screen-flow-branches.mjs';
/** Pack only original flat flow boundaries at their measured natural widths.
 * Extra search height is removed after routing; it is not a mascot footer. */
export function flowPanelGeometry(m,boxes,{columns=2,rowGap=40,routeSpace=180,branches=false,headerWidths=new Map()}={}){
 if(!m.groups.length||m.groups.length>4||m.groups.some(g=>g.parent)||m.nodes.some(n=>!m.groups.some(g=>g.id===n.group)))return null;
 const cap=Math.min(m.composition.targetWidth,m.composition.maxWidth??m.composition.targetWidth)-24,padding=16,panelGap=28,gap=32,panels=[];
 for(const g of m.groups){const ns=m.nodes.filter(n=>n.group===g.id);if(!ns.length)return null;const count=Math.min(columns,ns.length),branchSlots=branches&&count===2?flowBranchSlots(m,ns):null,col=i=>branchSlots?branchSlots.get(ns[i].id).col:Math.floor(i/count)%2?count-1-i%count:i%count,needed=Array.from({length:count},(_,c)=>Math.max(...ns.filter((_,i)=>col(i)===c).map(n=>boxes.get(n.id).width))),minimum=needed.reduce((s,w)=>s+w,0)+gap*(count-1),width=Math.max(minimum+72,headerWidths.get(g.id)??g.label.length*18+40);panels.push({g,ns,count,branchSlots,col,needed,minimum,width});}
 const width=panels.reduce((sum,p)=>sum+p.width,0)+panelGap*(panels.length-1)+2*padding;if(width>cap)return null;const nodes=[],groups=[];let x=padding;
 for(const {g,ns,count,branchSlots,col,needed,minimum,width:panelWidth}of panels){const slots=needed.map(w=>w+(panelWidth-32-minimum)/count);let y=padding+50;
  const rows=branchSlots?Math.max(...[...branchSlots.values()].map(s=>s.row))+1:Math.ceil(ns.length/count);
  for(let row=0;row<rows;row++){const children=branchSlots?ns.filter(n=>branchSlots.get(n.id).row===row):ns.slice(row*count,(row+1)*count),height=Math.max(0,...children.map(n=>boxes.get(n.id).height));for(const [i,n]of children.entries()){const c=branchSlots?branchSlots.get(n.id).col:col(row*count+i),b=boxes.get(n.id);nodes.push({...b,x:x+16+slots.slice(0,c).reduce((s,w)=>s+w,0)+c*gap+(slots[c]-b.width)/2,y:y+(height-b.height)/2});}y+=height+rowGap;}groups.push({id:g.id,x,y:padding,width:panelWidth,height:y-rowGap-padding+20});x+=panelWidth+panelGap;
 }
 const contentHeight=Math.max(...groups.map(g=>g.y+g.height));if(contentHeight+routeSpace>960)return null;return{width,height:contentHeight+routeSpace,nodes,groups,stations:[],edges:[],kind:'graph',presentation:{strategy:'ppt-flow-source-boundary-panels',sourceScale:1,fontProfile:m.composition.fontProfile,actualDirection:'SOURCE_PANELS',sourceDirection:m.composition.direction,columns,rowGap,routeSearchSpace:routeSpace,naturalBodyWidth:true}};
}
export function trimFlowSearchSpace(candidate){const bottom=Math.max(0,...candidate.nodes.map(n=>n.y+n.height),...candidate.groups.map(g=>g.y+g.height),...candidate.edges.flatMap(e=>[...e.points.map(p=>p.y),...(e.labels??[]).map(r=>r.y+r.height)]));candidate.height=Math.ceil(bottom+16);return candidate;}
