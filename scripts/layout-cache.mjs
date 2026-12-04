// Current-process pure geometry only. Never stores a rendered image, candidate
// acceptance or browser verdict. Full source/model/style audits remain outside.
const entries=new Map(),limit=32;
let hits=0,misses=0;
export async function rememberedLayout(model,attempt,build){
 const key=JSON.stringify([model,attempt]);
 let pending=entries.get(key);
 if(pending){hits++;entries.delete(key);entries.set(key,pending);}
 else{misses++;pending=Promise.resolve().then(build).then(value=>structuredClone(value));entries.set(key,pending);while(entries.size>limit)entries.delete(entries.keys().next().value);}
 try{return structuredClone(await pending);}catch(error){if(entries.get(key)===pending)entries.delete(key);throw error;}
}
export function clearLayoutCache(){entries.clear();hits=0;misses=0;}
export function layoutCacheStats(){return {entries:entries.size,limit,hits,misses,scope:'current-process full-model/attempt geometry, no images or verdicts'};}
