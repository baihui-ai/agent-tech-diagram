/** Target colors are visual tracing aids, never business state or edge types. */
export const usesTargetRouteColors=m=>m.composition?.fontProfile==='ppt-readable'&&['flowchart','state','context-map'].includes(m.type);
