// Capability matrices use explicit local columns. Width is allocated within each
// architectural layer, rather than independently centring unrelated small packs.
import {wrapCjkAsync} from '../scripts/cjk-wrap.mjs';
export const GRID_GAP=8, GRID_PAD=8;
const tokens=s=>String(s??'').match(/[A-Za-z0-9_./:-]+|\s+|[^\s]/gu)??[];
export async function wrapText(text,width,size,weight,measure){
 return wrapCjkAsync(text,width,async s=>(await measure.text(s,size,weight)).advance,{overflowError:'CAPACITY: 不拆长词',trimMode:'both'});
}
// A title band is measured from real glyph boxes, including multiline height.
export async function titleBlock(value,width,size,weight,measure,{padding=8,gap=3,minHeight=0}={}){
 const values=await wrapText(value,width-padding*2,size,weight,measure),metrics=await Promise.all(values.map(s=>measure.text(s,size,weight)));
 const contentHeight=metrics.reduce((h,m)=>h+m.height,0)+Math.max(0,metrics.length-1)*gap,height=Math.max(minHeight,Math.ceil(contentHeight+padding*2));let y=(height-contentHeight)/2;
 const lines=metrics.map(m=>{const line={text:m.text,size:m.size,weight:m.weight,x:(width-m.width)/2-m.x,baseline:y-m.y};y+=m.height+gap;return line;});return {width,height,contentHeight,lines};
}
async function minimum(g,columns,measure){
 const title=(await measure.text(g.label,16,650)).advance+2*GRID_PAD;
 let cell=56;for(const n of g.items){cell=Math.max(cell,(await measure.text(n.label,16,650)).advance+16);for(const token of tokens(n.description))cell=Math.max(cell,(await measure.text(token,12,400)).advance+16);}
 return Math.ceil(Math.max(title,columns*cell+(columns-1)*GRID_GAP+2*GRID_PAD));
}
export async function groupGrid(g,width,columns,measure){
 const cellWidth=(width-GRID_PAD*2-GRID_GAP*(columns-1))/columns;
 if(width+.01<await minimum(g,columns,measure))throw Error('CAPACITY: 分组必要文字宽度不足 '+g.id);
 const rows=[];for(let start=0;start<g.items.length;start+=columns){const items=[];
  for(const [col,n]of g.items.slice(start,start+columns).entries()){
   const description=await wrapText(n.description,cellWidth-16,12,400,measure);
   const metrics=await Promise.all([[n.label,16,650],...description.map(s=>[s,12,400])].map(([s,size,weight])=>measure.text(s,size,weight)));const blockHeight=metrics.reduce((h,m)=>h+m.height,0)+2*(metrics.length-1);items.push({n,col,width:cellWidth,description,metrics,blockHeight,height:Math.max(30,Math.ceil(blockHeight+8))});
  }rows.push({items,height:Math.max(...items.map(n=>n.height))});
 }return {g,width,columns,rows,subsetHead:(g.visualSubsets?.length??0)*20};
}
export async function layerGrid(layer,measure,available,{minHeight=0}={}){
 const specs=[];for(const g of layer.groups){
  const columns=g.columns??Math.min(g.items.length,Math.max(1,Math.ceil(Math.sqrt(g.items.length))));
  specs.push({g,columns,min:await minimum(g,columns,measure)});
 }
 const required=specs.reduce((s,g)=>s+g.min,0)+GRID_GAP*(specs.length-1);
 if(required>available+.01)throw Error('CAPACITY: 业务层必要网格宽度 '+layer.label+' '+required+' > '+available);
 const weights=specs.reduce((s,g)=>s+g.columns,0),extra=available-required;
 const groups=[];for(const s of specs)groups.push(await groupGrid(s.g,s.min+extra*s.columns/weights,s.columns,measure));
 // Every track within a layer shares the same row baseline. Empty cells stay empty;
 // no content is duplicated to fill a matrix.
 const subsetHead=Math.max(0,...groups.map(g=>g.subsetHead));
 const rowCount=Math.max(...groups.map(g=>g.rows.length)),tracks=[];
 for(let row=0;row<rowCount;row++)tracks.push(Math.max(...groups.map(g=>g.rows[row]?.height??0)));
 let gx=0;for(const g of groups){g.x=gx;gx+=g.width+GRID_GAP;}
 const centerTitles=[];for(const center of layer.centers??[]){const members=groups.filter(g=>center.groupIds.includes(g.g.id)),x=members[0].x,width=members.at(-1).x+members.at(-1).width-x;centerTitles.push({center,x,...await titleBlock(center.label,width,16,650,measure,{padding:4,minHeight:26})});}
 const centerHead=Math.max(0,...centerTitles.map(c=>c.height)),groupHead=30+subsetHead,baseGroupHeight=groupHead+tracks.reduce((s,h)=>s+h,0)+GRID_GAP*(rowCount-1)+GRID_PAD,extraHeight=Math.max(0,minHeight-centerHead-baseGroupHeight);
 if(extraHeight)for(let i=0;i<tracks.length;i++)tracks[i]+=extraHeight/tracks.length;
 const groupHeight=baseGroupHeight+extraHeight;
 let x=0;for(const g of groups){g.x=x;g.height=groupHeight;g.items=[];let y=groupHead;
  for(let row=0;row<g.rows.length;row++){for(const n of g.rows[row].items){let ty=(tracks[row]-n.blockHeight)/2;const lines=n.metrics.map((metric,index)=>{const line={text:metric.text,size:metric.size,weight:metric.weight,x:(n.width-metric.width)/2-metric.x,baseline:ty-metric.y,role:index?'body':'main'};ty+=metric.height+2;return line;});g.items.push({...n,x:GRID_PAD+n.col*(n.width+GRID_GAP),y,height:tracks[row],row,lines});}y+=tracks[row]+GRID_GAP;}
  x+=g.width+GRID_GAP;
 }
 return {layer,groups,width:available,height:groupHeight+centerHead,centerHead,centerTitles,tracks};
}
