import {shortenCrowdedDetour} from './route-shortcuts.mjs';
import {isDeepStrictEqual} from 'node:util';
import { groupHeaderMetrics, textTools } from './typography.mjs';
import { segmentTouchesRect } from './route-geometry.mjs';
import { auditLayout } from './quality.mjs';
import { finalizeLayoutGeometry } from './layout.mjs';

const graphTypes = new Set(['activity', 'flowchart', 'domain-model', 'usecase', 'class', 'dfd', 'network-topology', 'state', 'context-map', 'er', 'c4']);
const desiredGap = 10;
const minimumRun = 90;
const near = (a, b) => Math.abs(a - b) < .01;

function lineSegments(layout) {
  return layout.edges.flatMap(edge => edge.points.slice(1).flatMap((b, index) => {
    const a = edge.points[index];
    const axis = near(a.x, b.x) ? 'x' : near(a.y, b.y) ? 'y' : null;
    if (!axis) return [];
    const tangent = axis === 'x' ? 'y' : 'x';
    const length = Math.abs(a[tangent] - b[tangent]);
    if (length < minimumRun) return [];
    return [{edge, index, axis, tangent, pos: a[axis], lo: Math.min(a[tangent], b[tangent]), hi: Math.max(a[tangent], b[tangent])}];
  }));
}
function parallelRuns(layout) {
  const lines = lineSegments(layout), pairs = [];
  for (let i = 0; i < lines.length; i++) {
    const a = lines[i];
    for (const b of lines.slice(i + 1)) {
      if (a.edge.id === b.edge.id || a.axis !== b.axis) continue;
      const gap = Math.abs(a.pos - b.pos);
      const overlap = Math.min(a.hi, b.hi) - Math.max(a.lo, b.lo);
      if (gap < .01 || gap >= desiredGap || overlap < minimumRun) continue;
      pairs.push({a, b, score: overlap * (desiredGap - gap)});
    }
  }
  return pairs.sort((a,b) => b.score - a.score);
}
function shift(layout, segment, coordinate) {
  const {edge, index, axis, tangent, pos, lo, hi} = segment;
  const original = edge.points;
  const hasEntryElbow = index > 0;
  const hasExitElbow = index + 2 < original.length;
  const p = original[index], q = original[index + 1];
  const approach = Math.sign(q[tangent] - p[tangent]);
  const before = original[index - 1], after = original[index + 2];
  const legalElbow = (outside, end) => near(outside[tangent], end[tangent]) &&
    (pos - outside[axis]) * (coordinate - outside[axis]) > 0 && Math.abs(coordinate - outside[axis]) >= 3;
  if (hasEntryElbow && !legalElbow(before, p) || hasExitElbow && !legalElbow(after, q)) return null;
  if (coordinate < 4 || coordinate > (axis === 'x' ? layout.width : layout.height) - 4) return null;
  // At a terminal, keep a straight lead with its original direction and arrowhead clearance.
  const lead = 24;
  const entry = hasEntryElbow ? p : {...p, [tangent]: p[tangent] + approach * lead};
  const exit = hasExitElbow ? q : {...q, [tangent]: q[tangent] - approach * lead};
  if ((exit[tangent] - entry[tangent]) * approach < 40) return null;
  const next = structuredClone(layout);
  const changed = next.edges.find(e => e.id === edge.id);
  changed.points.splice(index, 2,
    ...hasEntryElbow ? [] : [{...p}, entry],
    {...entry, [axis]: coordinate}, {...exit, [axis]: coordinate},
    ...hasExitElbow ? [] : [exit, {...q}]);
  for (const label of changed.labels ?? []) {
    const extent = axis === 'x' ? label.width : label.height;
    const length = axis === 'x' ? label.height : label.width;
    const gap = Math.max(0,label[axis]-pos,pos-label[axis]-extent);
    if (gap <= 8 && label[tangent] + length > lo && label[tangent] < hi) label[axis] += coordinate-pos;
    if (label.x<0||label.y<0||label.x+label.width>next.width||label.y+label.height>next.height) return null;
  }
  return next;
}

function textContacts(model,layout) {
  const header=groupHeaderMetrics(model), {textWidth}=textTools(model);
  const rectangles=layout.groups.map(group=>{
    const source=model.groups.find(g=>g.id===group.id);
    const text=(source?.label??group.label??'')+(source?.assumption?' · 假设':'');
    return {id:'group:'+group.id,x:group.x+header.textX-3,y:group.y+header.boundsTop-3,width:textWidth(text,header.font,650)+6,height:header.boundsHeight+6};
  });
  for(const edge of layout.edges) for(const [i,r] of (edge.labels??[]).entries())
    rectangles.push({...r,owner:edge.id,id:'label:'+edge.id+'/'+i,x:r.x-1,y:r.y-1,width:r.width+2,height:r.height+2});
  const touched=new Set();
  for(const edge of layout.edges) for(const rect of rectangles) {
    if(rect.owner===edge.id)continue;
    if(edge.points.slice(1).some((p,i)=>segmentTouchesRect(edge.points[i],p,rect))) touched.add(edge.id+'|'+rect.id);
  }
  return touched;
}

// If spreading two tracks would put the other owner's label on the new line,
// search only the original label's own real carrier. Its text and font stay intact.
const overlaps = (a, b, gap) => a.x < b.x + b.width + gap && a.x + a.width + gap > b.x &&
  a.y < b.y + b.height + gap && a.y + a.height + gap > b.y;
function moveDisplacedLabels(model, layout, baseline) {
  const contacts = [...textContacts(model, layout)].filter(hit => !baseline.has(hit));
  if (!contacts.length) return true;
  if (contacts.some(hit => !hit.includes('|label:'))) return false;
  const labels = new Set(contacts.map(hit => hit.slice(hit.indexOf('|label:') + 7)));
  if (labels.size > 2) return false;
  for (const key of labels) {
    const split = key.lastIndexOf('/');
    const id = key.slice(0, split);
    const edge = layout.edges.find(e => e.id === id);
    const label = edge?.labels[Number(key.slice(split + 1))];
    if (!label) return false;
    const blocked = [...layout.nodes, ...layout.edges.flatMap(e => (e.labels ?? []).filter(l => l !== label))];
    const otherSegments = layout.edges.filter(e => e !== edge).flatMap(e =>
      e.points.slice(1).map((p, i) => [e.points[i], p]));
    const bridges = (layout.bridges ?? []).map(b => ({x:b.x - 13, y:b.y - 13, width:26, height:26}));
    const slots = [];
    for (let index = 1; index < edge.points.length; index++) {
      const a = edge.points[index-1], b = edge.points[index];
      const horizontal = near(a.y, b.y);
      if (!horizontal && !near(a.x,b.x)) continue;
      const axis = horizontal ? 'x' : 'y';
      const cross = horizontal ? 'y' : 'x';
      const extent = horizontal ? label.width : label.height;
      const breadth = horizontal ? label.height : label.width;
      const lo = Math.min(a[axis],b[axis]), hi = Math.max(a[axis],b[axis]);
      if (hi-lo < extent) continue;
      const nearOld = Math.max(lo, Math.min(hi-extent,label[axis]));
      for (const start of new Set([nearOld,(lo+hi-extent)/2,lo+3,hi-extent-3])) {
        for (const offset of [4,-breadth-4,-breadth/2]) {
          const box = {...label,[axis]:start,[cross]:a[cross]+offset};
          if (box.x<2 || box.y<2 || box.x+box.width>layout.width-2 || box.y+box.height>layout.height-2 ||
              blocked.some(other=>overlaps(box,other,3)) || bridges.some(b=>overlaps(box,b,2))) continue;
          const region = {x:box.x-3,y:box.y-3,width:box.width+6,height:box.height+6};
          if (otherSegments.some(([p,q])=>segmentTouchesRect(p,q,region))) continue;
          slots.push({box,distance:Math.hypot(label.x-box.x,label.y-box.y)});
        }
      }
    }
    slots.sort((a,b)=>a.distance-b.distance);
    let found = false;
    for(const {box} of slots.slice(0,3)) {
      const old = {...label};
      Object.assign(label,box);
      if(auditLayout(model,layout).ok){found=true;break;}
      Object.assign(label,old);
    }
    if(!found)return false;
  }
  return [...textContacts(model, layout)].every(hit => baseline.has(hit));
}
// Geometry finalization may reattach terminals. Check the final position, ownership and
// complete labels against the trusted original, including diagram-specific synthetic headers.
function sameMeaningAndTerminals(original, candidate) {
  if (!isDeepStrictEqual(candidate.nodes, original.nodes) || !isDeepStrictEqual(candidate.groups, original.groups) ||
      candidate.edges.length !== original.edges.length) return false;
  return original.edges.every((trusted, i) => {
    const edge = candidate.edges[i];
    const labels = value => (value.labels ?? []).map(({x, y, ...content}) => content);
    return edge.id === trusted.id && edge.from === trusted.from && edge.to === trusted.to &&
      isDeepStrictEqual(edge.points[0], trusted.points[0]) &&
      isDeepStrictEqual(edge.points.at(-1), trusted.points.at(-1)) &&
      isDeepStrictEqual(labels(edge), labels(trusted));
  });
}

export function improveParallelTracks(model, original) {
  if (!graphTypes.has(model.type) || model.composition?.fontProfile !== 'ppt-readable' || !model.composition.targetWidth ||
      !['graph','context-bands'].includes(original.kind) || !original.edges?.length || original.convergences?.length) return original;
  let layout=original, pairs=parallelRuns(layout), score=pairs.reduce((sum,pair)=>sum+pair.score,0);
  let examined=0;
  const originalScore=score, changes=[], baselineContacts=textContacts(model,original);
  const shortcut=shortenCrowdedDetour(model,original,pairs[0],{
    score: trial=>parallelRuns(trial).reduce((sum,pair)=>sum+pair.score,0),
    preservesSource: trial=>sameMeaningAndTerminals(original,trial),
    validatesText: trial=>moveDisplacedLabels(model,trial,baselineContacts)
  });
  if(shortcut){layout=shortcut.layout;pairs=parallelRuns(layout);score=pairs.reduce((sum,p)=>sum+p.score,0);changes.push(shortcut.edge);}
  while (pairs.length && changes.length<8 && examined<72) {
    let best=null;
    for(const pair of pairs.slice(0,6)){
      for(const [line,other] of [[pair.a,pair.b],[pair.b,pair.a]]){
        const direction=Math.sign(line.pos-other.pos);
        for(const gap of [12,9,6]){
          if(++examined>72)break;
          const coordinate=other.pos+direction*gap, candidate=shift(layout,line,coordinate);
          if(!candidate)continue;
          finalizeLayoutGeometry(model,candidate);
          if((candidate.bridges?.length??0)>(layout.bridges?.length??0) || !sameMeaningAndTerminals(original,candidate))continue;
          const nextPairs=parallelRuns(candidate),nextScore=nextPairs.reduce((total,p)=>total+p.score,0);
          if(nextScore>=score-.1 || best&&nextScore>=best.score || !moveDisplacedLabels(model,candidate,baselineContacts) || !auditLayout(model,candidate).ok)continue;
          best={layout:candidate,pairs:nextPairs,score:nextScore,edge:line.edge.id};
        }
      }
      if(best||examined>=72)break;
    }
    if(!best)break;
    layout=best.layout;pairs=best.pairs;score=best.score;changes.push(best.edge);
  }
  if(layout!==original)layout.presentation={...layout.presentation,parallelTrackSpacing:{changed:changes,comparisonBudget:examined,before:originalScore,after:score}};
  return layout;
}
