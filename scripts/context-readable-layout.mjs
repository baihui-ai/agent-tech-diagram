import { textTools } from './typography.mjs';
import { measureAtWidth, minimumNodeContentWidth, edgeText, finalizeLayoutGeometry } from './layout.mjs';
import { relationalGeometry } from './one-screen-relational.mjs';
import { improveRelationalPlacement } from './relational-placement.mjs';
import { relationalPackingScore } from './relational-packing-score.mjs';
import { routeRelationalDeferred } from './relational-deferred-router.mjs';
import { placeRelationalLabels } from './relational-label-plan.mjs';
import { renderSvg } from './svg.mjs';

function pointSegmentDistance(p, q, r) {
 const dx = q.x - p.x, dy = q.y - p.y;
 const t = Math.max(0, Math.min(1, ((r.x-p.x)*dx+(r.y-p.y)*dy)/(dx*dx+dy*dy || 1)));
 return Math.hypot(p.x + t*dx - r.x, p.y + t*dy - r.y);
}

// Reopen a small set of nearby routes when the remaining relation cannot leave its endpoints.
function recoverContextRoute(layout, failed, stalls) {
 const center = id => {
  const n = layout.nodes.find(n => n.id === id);
  return { x:n.x+n.width/2, y:n.y+n.height/2 };
 };
 const a = center(failed.from), b = center(failed.to);
 const routes = layout.edges.map(edge => {
  const proximity = Math.min(...edge.points.slice(1).flatMap((q,i) => [
   pointSegmentDistance(edge.points[i], q, a), pointSegmentDistance(edge.points[i], q, b)
  ]));
  const nearby = edge.points.filter(p => pointSegmentDistance(a, b, p) < 60).length;
  return {id:edge.id, nearby, proximity};
 }).sort((x,y) => y.nearby-x.nearby || x.proximity-y.proximity);
 const offset = stalls % 3, count = Math.min(6, 2 + stalls);
 return [failed.id, ...routes.slice(offset, offset+count).map(r => r.id)];
}

// Only labels introduced by the current search can move. Input labels remain immutable.
function retryContextLabels(model, candidate, tools, limits, trustedIds) {
 const trusted = new Set(trustedIds);
 for (const edge of candidate.edges) {
  if (Date.now() >= limits.deadline) break;
  if (!edge.labels.length || trusted.has(edge.id)) continue;
  const trial = structuredClone(candidate);
  trial.edges.find(e => e.id === edge.id).labels = [];
  const result = placeRelationalLabels(model, trial, {...tools, contextLabelFit:'dense'}, limits);
  if (result.ok) {
   candidate.edges = trial.edges;
   return result;
  }
 }
}

function fitPanels(model, boxes, tools, height) {
 let best = null, bestScore = Infinity;
 for (const nodeColumns of [2,3,4,5,6]) for (const panelColumns of [2,3,1])
  for (const gap of [48,72,96,120]) for (const rowGap of [24,48,64,88])
   for (const panelOrder of ['source','height','hub']) {
    const layout = relationalGeometry(model, boxes, tools, {
     nodeColumns, panelColumns, gap, rowGap, pad:12, panelColumnGap:64, panelRowGap:42, panelOrder
    });
    if (!layout || layout.height > height) continue;
    const s = relationalPackingScore(model, layout);
    const score = 8*s.crossings + 12*s.blocked + s.distance/512 - layout.height/64;
    if (score < bestScore) { best = layout; bestScore = score; }
   }
 return best && improveRelationalPlacement(model, best);
}

function spreadPanels(layout, width, height) {
 const sx = 1+(width-40-layout.width)/layout.width, sy = 1+(height-24-layout.height)/layout.height;
 const dx = (width-layout.width*sx)/2, dy = (height-layout.height*sy)/2;
 for (const node of layout.nodes) {
  node.x = dx+(node.x+node.width/2)*sx-node.width/2;
  node.y = dy+(node.y+node.height/2)*sy-node.height/2;
 }
 for (const panel of layout.groups) {
  panel.x = dx+panel.x*sx; panel.width *= sx;
  panel.y = dy+panel.y*sy; panel.height *= sy;
 }
 for (const station of layout.stations) {
  station.x = dx+station.x*sx; station.y = dy+station.y*sy;
 }
 layout.width = width; layout.height = height;
}

export async function layoutDenseContext(model) {
 const original = {...model, groups:[], nodes:model.nodes.map(({group, ...n}) => n)};
 const width = model.composition.targetWidth - 24;
 const header = await renderSvg({...original, composition:{...original.composition, showMascot:false}},
  {width, height:1, nodes:[], groups:[], edges:[], kind:'graph'}, 'koala-orange');
 const height = Math.floor(1080 - (header.naturalHeight - 1));
 const tools = {...textTools(model), edgeText, labelSize:12, finalize:l => finalizeLayoutGeometry(model,l)};
 const boxes = new Map(model.nodes.map(node => [node.id, measureAtWidth(node, model,
  Math.max(116, minimumNodeContentWidth(node,model)))]));
 const geometry = fitPanels(model, boxes, tools, height);
 if (!geometry) return null;
 spreadPanels(geometry, width, height);
 return routeRelationalDeferred(model, geometry, {
  ...tools, localLimit:8000, goalJumps:true, fitActivityBranchLabels:true, contextLabelFit:'normal',
  routeSearchOptions:{parallelClearance:12, crossingCost:8, heuristicWeight:2},
  futurePortLimit:1, adjacentLabelFractions:[.2,.5,.8], recoverContextRoute, retryContextLabels
 }, {attempts:12, wrapWidth:80});
}
