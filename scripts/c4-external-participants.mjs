export function c4ExternalParticipantGeometry(m,measures,tools,relationalGeometry){
 if(m.type!=='c4'||m.composition.targetWidth!==1920)return null;
 const roots=m.groups.filter(g=>!g.parent),loose=m.nodes.filter(n=>!n.group);
 if(roots.length!==1||!loose.length)return null;
 const root=roots[0],children=m.groups.filter(g=>g.parent===root.id);
 if(children.length<3||m.groups.length!==children.length+1||children.some(g=>m.groups.some(h=>h.parent===g.id))||m.nodes.some(n=>n.group&&!children.some(g=>g.id===n.group)))return null;
 const owner=new Map(m.nodes.map(n=>[n.id,n.group])),counts=new Map(children.map(g=>[g.id,m.nodes.filter(n=>n.group===g.id).length]));
 if([...counts.values()].some(n=>!n))return null;
 const largest=Math.max(...counts.values()),hubs=children.filter(g=>counts.get(g.id)===largest);if(hubs.length!==1)return null;const hub=hubs[0];
 const columns=Object.fromEntries(children.map(g=>[g.id,g.id===hub.id?3:m.edges.some(e=>owner.get(e.from)===undefined&&owner.get(e.to)===g.id)?2:1]));
 const single=children.filter(g=>columns[g.id]===1);if(single.length!==1)return null;
 const rowGaps=Object.fromEntries(children.map(g=>[g.id,columns[g.id]===1?32:80]));
 const g=relationalGeometry(m,measures,tools,{nodeColumns:columns,panelColumns:children.length,gap:32,rowGap:rowGaps,pad:8,panelColumnGap:48,panelRowGap:32,looseColumns:loose.length,panelOrder:'source',nodeOrder:'source',cardWidth:180,erFieldColumns:0,c4InlineHeader:false});if(!g)return null;
 const byId=new Map(g.nodes.map(n=>[n.id,n])),rootBox=g.groups.find(v=>v.id===root.id),incoming=n=>m.edges.filter(e=>e.to===n.id),outgoing=n=>m.edges.filter(e=>e.from===n.id),bidirectional=loose.filter(n=>incoming(n).length&&outgoing(n).length);
 if(bidirectional.length!==1)return null;const leftNode=bidirectional[0],leftBox=byId.get(leftNode.id),leftIncoming=incoming(leftNode);if(leftIncoming.length!==1||owner.get(leftIncoming[0].from)!==hub.id)return null;
 const anchor=byId.get(leftIncoming[0].from),prior=g.nodes.filter(n=>owner.get(n.id)===hub.id&&n.y<anchor.y);if(!prior.length)return null;
 const leftGap=(Math.max(...prior.map(n=>n.y+n.height))+anchor.y)/2;if(leftGap-leftBox.height/2<0)return null;
 const data=g.nodes.filter(n=>owner.get(n.id)===single[0].id).sort((a,b)=>a.y-b.y),gaps=data.slice(1).map((n,i)=>(data[i].y+data[i].height+n.y)/2);if(!gaps.length)return null;
 const sinks=loose.filter(n=>incoming(n).length&&!outgoing(n).length);if(sinks.some(n=>incoming(n).length!==1||owner.get(incoming(n)[0].from)!==hub.id))return null;
 const dx=16+leftBox.width+48-rootBox.x;for(const row of[...g.nodes,...g.groups,...g.stations])row.x+=dx;
 leftBox.x=16;leftBox.y=leftGap-leftBox.height/2;
 for(const n of sinks){const b=byId.get(n.id),source=byId.get(incoming(n)[0].from),center=source.y+source.height/2,y=[...gaps].sort((a,b)=>Math.abs(a-center)-Math.abs(b-center))[0];b.x=rootBox.x+rootBox.width+48;b.y=y-b.height/2;}
 const left=Math.min(...g.nodes.map(n=>n.x),...g.groups.map(n=>n.x)),right=Math.max(...g.nodes.map(n=>n.x+n.width),...g.groups.map(n=>n.x+n.width));if(right-left>1896-8)return null;
 const centerShift=(1896-(right-left))/2-left;for(const row of[...g.nodes,...g.groups,...g.stations])row.x+=centerShift;g.width=1896;g.height=Math.max(g.height,...g.nodes.map(n=>n.y+n.height+12));g.presentation={...g.presentation,strategy:'source-group-external-participants',sourceScale:1};return g;
}

/** Internal measured-layout options; never read from the business model. */
export function assertRelationalPanelOptions(m,{nodeColumns,rowGap,panelColumnGap,panelRowGap,gap=24,panelOrder}){
 const fail=()=>{const e=new Error('LAYOUT_RELATIONAL_OPTIONS: invalid internal panel options');e.code='LAYOUT_RELATIONAL_OPTIONS';throw e;},distance=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1920,groups=new Set(m.groups.map(g=>g.id));
 const map=(v,valid)=>{if(!v||typeof v!=='object'||Array.isArray(v)||![Object.prototype,null].includes(Object.getPrototypeOf(v)))fail();for(const key of Reflect.ownKeys(v))if(typeof key!=='string'||!groups.has(key)||!valid(v[key]))fail();};
 if(!distance(panelColumnGap)||!distance(panelRowGap))fail();
 if(panelOrder==='balanced'&&(panelColumnGap!==gap||panelRowGap!==gap))fail();
 if(typeof nodeColumns==='object')map(nodeColumns,v=>Number.isSafeInteger(v)&&v>=1&&v<=8);else if(!Number.isSafeInteger(nodeColumns)||nodeColumns<1||nodeColumns>8)fail();
 if(typeof rowGap==='object')map(rowGap,distance);else if(!distance(rowGap))fail();
}
