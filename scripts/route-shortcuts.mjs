import {segmentTouchesRect} from './route-geometry.mjs';
import {auditLayout} from './quality.mjs';
import {finalizeLayoutGeometry} from './layout.mjs';

const length = points => points.slice(1).reduce((distance, point, i) =>
  distance + Math.abs(point.x - points[i].x) + Math.abs(point.y - points[i].y), 0);

function simplify(points) {
  const output = [];
  for (const point of points) {
    const last = output.at(-1);
    if (last && last.x === point.x && last.y === point.y) continue;
    while (output.length >= 2) {
      const a = output.at(-2), b = output.at(-1);
      if (!(a.x === b.x && b.x === point.x) && !(a.y === b.y && b.y === point.y)) break;
      output.pop();
    }
    output.push(point);
  }
  return output;
}

function alternatives(layout, line) {
  const {edge, index} = line;
  const points = edge.points;
  const fixed = layout.nodes.map(n => ({x:n.x-2, y:n.y-2, width:n.width+4, height:n.height+4}));
  fixed.push(...layout.edges.filter(e => e !== edge).flatMap(e => e.labels ?? []));
  const oldLength = length(points), candidates = [], seen = new Set();
  function add(i, j, middle) {
    const through = [points[i], ...middle, points[j]];
    if (through.slice(1).some((p, k) => fixed.some(box => segmentTouchesRect(through[k], p, box)))) return;
    const path = simplify([...points.slice(0, i), ...through, ...points.slice(j+1)]);
    const saved = oldLength - length(path);
    if (saved < 50) return;
    const key = JSON.stringify(path);
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push({path, saved});
  }
  // Retain both attachment points and at least one approach point at either end.
  for (let i = Math.max(1, index-8); i <= index; i++) {
    for (let j = index+1; j < Math.min(points.length-1, index+10); j++) {
      if (j-i < 2) continue;
      const a = points[i], b = points[j];
      add(i,j,[{x:a.x,y:b.y}]); add(i,j,[{x:b.x,y:a.y}]);
      for (const offset of [0,12,-12,24,-24,44,-44,64,-64]) {
        for (const x of [a.x+offset,b.x+offset,(a.x+b.x)/2+offset])
          add(i,j,[{x,y:a.y},{x,y:b.y}]);
        for (const y of [a.y+offset,b.y+offset,(a.y+b.y)/2+offset])
          add(i,j,[{x:a.x,y},{x:b.x,y}]);
      }
    }
  }
  return candidates.sort((a,b) => b.saved-a.saved);
}

function matchingDirection(a, b, p, q) {
  return Math.sign(b.x-a.x) === Math.sign(q.x-p.x) && Math.sign(b.y-a.y) === Math.sign(q.y-p.y);
}

/** Reroute one expensive detour off a crowded corridor without changing either
 * association, label text or marker. A candidate has to pass the complete audit. */
export function shortenCrowdedDetour(model, layout, pair, {score, validatesText, preservesSource}) {
  if (!pair || Math.abs(pair.a.pos-pair.b.pos) >= 3 || Math.min(pair.a.hi,pair.b.hi)-Math.max(pair.a.lo,pair.b.lo) < 160) return null;
  const before = score(layout);
  for (const line of [pair.a,pair.b].sort((a,b)=>length(b.edge.points)-length(a.edge.points))) {
    const edge=line.edge, old=edge.points;
    if (old.length < 7 || length(old) < 1.5 * length([old[0],old.at(-1)])) continue;
    let nearMisses = [];
    const inspect = path => {
      if (!matchingDirection(old[0],old[1],path[0],path[1]) ||
          !matchingDirection(old.at(-2),old.at(-1),path.at(-2),path.at(-1))) return null;
      const trial = structuredClone(layout);
      trial.edges.find(e=>e.id===edge.id).points=structuredClone(path);
      finalizeLayoutGeometry(model, trial);
      if ((trial.bridges?.length??0) > (layout.bridges?.length??0)+2 || !preservesSource(trial) || score(trial)>=before) return null;
      const audit=auditLayout(model,trial);
      if (audit.ok) return validatesText(trial) && auditLayout(model,trial).ok ? trial : null;
      if (nearMisses && audit.findings.length === 1 && audit.findings[0].code === 'ROUTE_AMBIGUOUS_JOIN' &&
          audit.findings[0].items.includes(edge.id)) nearMisses.push(path);
      return null;
    };
    for (const {path} of alternatives(layout,line).slice(0,80)) {
      const trial=inspect(path);
      if (trial) return {layout:trial,edge:edge.id};
    }
    const repairs=nearMisses.slice(0,4); nearMisses=null;
    for (const path of repairs) for (let i=1; i<path.length-2; i++) {
      const axis=path[i].x===path[i+1].x?'x':'y';
      for (const offset of [12,-12,8,-8,20,-20]) {
        const shifted=structuredClone(path);
        shifted[i][axis]+=offset; shifted[i+1][axis]+=offset;
        const trial=inspect(shifted);
        if (trial) return {layout:trial,edge:edge.id};
      }
    }
  }
  return null;
}
