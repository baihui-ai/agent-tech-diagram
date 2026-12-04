/** Stable snake rows with measured local column widths. A single long action
 * cannot force all other columns to inherit its width. Only layout positions
 * change; complete node measures, source IDs and business relations remain.
 */
export function flowGridGeometry(m,boxes,{columns,rowGap=24,heightCap=920}={}){
 if(!Number.isInteger(columns)||columns<1||columns>200||!Number.isFinite(rowGap)||rowGap<0||!Number.isFinite(heightCap)||heightCap<=0)throw Error('CAPACITY: 无效流程网格预算');if(!m.nodes.length)return null;
 const width=Math.min(m.composition.targetWidth,m.composition.maxWidth??m.composition.targetWidth)-24,padding=16,gap=24,rows=Math.ceil(m.nodes.length/columns),column=i=>Math.floor(i/columns)%2?columns-1-i%columns:i%columns;
 if(!Number.isFinite(width)||width<=0)throw Error('CAPACITY: 无效流程画布宽度');
 const widths=Array.from({length:columns},(_,c)=>Math.max(0,...m.nodes.filter((_,i)=>column(i)===c).map(n=>boxes.get(n.id).width))),minimum=widths.reduce((s,w)=>s+w,0)+gap*(columns-1)+padding*2;
 if(minimum>width)return null;const surplus=(width-minimum)/columns,slots=widths.map(w=>w+surplus),nodes=[];let y=padding;
 for(let row=0;row<rows;row++){const ns=m.nodes.slice(row*columns,(row+1)*columns),h=Math.max(...ns.map(n=>boxes.get(n.id).height));for(const [i,n]of ns.entries()){const c=column(row*columns+i),b=boxes.get(n.id),x=padding+slots.slice(0,c).reduce((s,w)=>s+w,0)+c*gap+(slots[c]-b.width)/2;nodes.push({...b,x,y});}y+=h+rowGap;}
 const height=y-rowGap+20;if(height>heightCap)return null;
 return{width,height,nodes,groups:[],edges:[],kind:'graph',presentation:{strategy:'ppt-native-local-column-snake',actualDirection:'SNAKE_ROWS',sourceDirection:m.composition.direction,sourceScale:1,fontProfile:m.composition.fontProfile,columns,rowGap,columnWidths:widths}};
}
