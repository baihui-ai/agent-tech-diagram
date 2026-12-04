import {readFile} from 'node:fs/promises';
import {extname} from 'node:path';
export async function loadMermaid(file){
 const data=await readFile(file);if(data.byteLength>4*1024*1024)throw Error('CAPACITY: Mermaid输入超过4MiB');
 const metadataFile=file.slice(0,-extname(file).length)+'.metadata.json',metadataData=await readFile(metadataFile);if(metadataData.byteLength>4*1024*1024)throw Error('CAPACITY: metadata超过4MiB');
 return parseMermaid(data.toString('utf8'),JSON.parse(metadataData.toString('utf8')));
}
export function parseMermaid(text,metadata){
 if(Buffer.byteLength(String(text),'utf8')>4*1024*1024)throw Error('CAPACITY: Mermaid超过4MiB');
 if(!metadata||typeof metadata!=='object'||Array.isArray(metadata))throw Error('MERMAID_METADATA: 需要元数据对象');
 const {evidence,...base}=metadata;if(!Array.isArray(evidence)||!evidence.length)throw Error('MERMAID_METADATA: 需要语句evidence来源');
 if(base.nodes!==undefined||base.edges!==undefined||base.groups!==undefined||base.type!==undefined&&base.type!=='flowchart')throw Error('MERMAID_METADATA: 不能覆盖源码节点/关系/类型');
 const nodes=[],edges=[],ids=new Set(),round=new Set();let direction;
 const fail=(line,message)=>{throw Error(`MERMAID_LINE_${line}: ${message}`);};
 for(const [index,raw] of String(text).split(/\r?\n/).entries()){
  const line=raw.trim(),number=index+1;if(!line)continue;
  if(!direction){const match=line.match(/^(?:flowchart|graph)\s+(LR|TD|TB)$/);if(!match)fail(number,'首行仅支持flowchart/graph LR/TD/TB');direction=match[1]==='LR'?'RIGHT':'DOWN';continue;}
  const edge=line.match(/^([A-Za-z][A-Za-z0-9_-]{0,79})\s+-->(?:\|([^|<>]+)\|)?\s+([A-Za-z][A-Za-z0-9_-]{0,79})$/);
  if(edge){if(!ids.has(edge[1])||!ids.has(edge[3]))fail(number,'端点需先显式定义');if(edges.length>=1000)fail(number,'关系超过1000');edges.push({id:'mermaidEdge'+(edges.length+1),from:edge[1],to:edge[3],kind:'flow',label:edge[2]?.trim()??'',evidence:[...evidence]});continue;}
  const node=line.match(/^([A-Za-z][A-Za-z0-9_-]{0,79})(\[([^\[\]{}<>]+)\]|\{([^\[\]{}<>]+)\}|\(\[([^\[\]{}<>]+)\]\))$/);
  if(!node)fail(number,'未支持或有尾随内容；不能部分消费');const id=node[1];if(ids.has(id))fail(number,'节点重复定义');ids.add(id);let label=(node[3]??node[4]??node[5]).trim();if(/^".*"$/.test(label))label=label.slice(1,-1);if(!label||/["\r\n]/.test(label))fail(number,'节点标签为空或引号无效');if(node[5])round.add(id);nodes.push({id,label,kind:node[4]?'decision':'process',evidence:[...evidence]});
  if(nodes.length>200||edges.length>1000)fail(number,'内容超过容量上限');
 }
 if(!direction)throw Error('MERMAID: 输入为空');
 if(base.composition?.direction&&base.composition.direction!==direction)throw Error('MERMAID_DIRECTION: 元数据与源码方向冲突');
 for(const node of nodes)if(round.has(node.id)){const incoming=edges.filter(e=>e.to===node.id).length,outgoing=edges.filter(e=>e.from===node.id).length;if(!incoming&&outgoing)node.kind='start';else if(incoming&&!outgoing)node.kind='end';else throw Error('MERMAID_ROUND: 圆角仅用于明确起终点');}
 const all=new Set([...nodes.map(n=>n.id),...(Array.isArray(base.notes)?base.notes.map(n=>n?.id):[])]);let edgeNumber=1;for(const e of edges){do{e.id='mermaidEdge'+edgeNumber++;}while(all.has(e.id));all.add(e.id);}
 return {...base,version:base.version??1,type:'flowchart',nodes,edges,groups:[],composition:{...base.composition,direction}};
}
