import{createHash}from'node:crypto';
const sha=value=>createHash('sha256').update(value).digest('hex');
/** Binds this invocation's trusted source, exact SVG and selected theme. A matching hash is not by itself geometry authentication. */
export function paintSourceBinding(svg,model,theme){return{modelSha256:sha(JSON.stringify(model)),svgSha256:sha(svg),themeSha256:sha(JSON.stringify(theme)),sourceType:model.type};}
/** Preserve the existing four-field comparison, including absence rejection; no policy flags or metadata-authorized bypass. */
export function matchesPaintSourceBinding(binding,svg,model,theme){return Object.entries(paintSourceBinding(svg,model,theme)).every(([key,value])=>binding?.[key]===value);}
