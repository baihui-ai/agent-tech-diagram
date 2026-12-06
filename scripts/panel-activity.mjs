import { placeActivityLanes } from './activity-lane-placement.mjs';
import { createRoutingGrid } from './panel-routing-grid.mjs';
import { routeGroupedGrid } from './panel-grid-paths.mjs';
import { createRouteContentGuard } from './route-content-integrity.mjs';
import { auditLayout } from './quality.mjs';
import { renderSvg } from './svg.mjs';
import { typography } from './typography.mjs';

function conditionProfiles(model, tools) {
  const t = typography(model);
  return model.edges.map((edge) => {
    const text = tools.edgeText(edge, model),
      words = text.match(/[A-Za-z0-9_:/.-]+/g) ?? [];
    const tokenWidth = Math.max(0, ...words.map((word) => tools.textWidth(word, t.edge)));
    const byText = new Map();
    for (const wrap of [220, 80, 64, 48]) {
      const lines = tools.linesFor(text, Math.max(wrap, tokenWidth), t.edge);
      const label = lines.join('\n');
      byText.set(label, {
        text: label,
        width: Math.max(1, ...lines.map((s) => tools.textWidth(s, t.edge))) + 8,
        height: lines.length * (t.edge + t.edgeGap) + 6,
        size: t.edge,
      });
    }
    return [...byText.values()];
  });
}
export async function layOutActivityPanels(model, tools) {
  const spec = model.composition;
  if (
    model.type !== 'activity' ||
    spec?.fontProfile !== 'ppt-readable' ||
    spec.targetWidth !== 1920 ||
    spec.crossings !== 'bridge' ||
    (spec.lineStyle ?? 'orthogonal') !== 'orthogonal' ||
    spec.direction !== 'RIGHT' ||
    model.groups.length < 4 ||
    model.groups.length > 8 ||
    model.nodes.length < 28 ||
    model.nodes.length > 55 ||
    model.edges.length < 35 ||
    model.edges.length > 80 ||
    model.groups.some((g) => g.parent)
  )
    return null;
  const width = spec.targetWidth - 24,
    deadline = Math.min(Date.now() + 20000, tools.deadline ?? Infinity);
  const page = await renderSvg(
    { ...model, composition: { ...spec, showMascot: false } },
    { kind: 'graph', width, height: 1, nodes: [], groups: [], edges: [] },
    'koala-orange',
  );
  const height = 2 * Math.floor((1080 - (page.naturalHeight - 1)) / 2);
  const measured = new Map(
    model.nodes.map((n) => {
      const box = tools.measureAtWidth(n, 1, { decisionWrapWidth: 112 });
      if (['start', 'end', 'fork', 'join'].includes(n.kind)) box.height += 8;
      return [n.id, box];
    }),
  );
  const layout = placeActivityLanes(model, measured, width, height, deadline);
  if (!layout) return null;
  const guard = createRouteContentGuard(model, layout, { edgeText: tools.edgeText });
  if (!guard.entryValid) return null;
  try {
    const grid = createRoutingGrid(
      model,
      layout,
      12,
      conditionProfiles(model, tools),
      { ...tools, sideDocks: true, activityPorts: true },
      deadline,
    );
    for (const seed of [611, 617, 613, 619, 631]) {
      const remaining = deadline - Date.now();
      if (remaining <= 0) break;
      const routed = routeGroupedGrid(grid, { deadline: Date.now() + Math.min(remaining, 5500), seed });
      if (!routed.ok) continue;
      const result = {
        ...layout,
        edges: routed.edges,
        presentation: { strategy: 'activity-lane-panels' },
      };
      tools.finalize(result);
      if (guard.verify(result) && auditLayout(model, result).ok && Date.now() <= deadline) return result;
    }
    return null;
  } catch (e) {
    if (['GRID_BUILD_DEADLINE', 'GRID_DOCK_BUDGET'].includes(e.message)) return null;
    throw e;
  }
}
