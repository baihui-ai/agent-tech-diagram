import { placeClassPanels } from './panel-class-placement.mjs';
import { createRoutingGrid, labelProfiles } from './panel-routing-grid.mjs';
import { routeGroupedGrid } from './panel-grid-paths.mjs';
import { createRouteContentGuard } from './route-content-integrity.mjs';
import { auditLayout } from './quality.mjs';
import { renderSvg } from './svg.mjs';

export async function layOutClassPanels(model, tools) {
  const spec = model.composition;
  if (
    model.type !== 'class' ||
    spec?.fontProfile !== 'ppt-readable' ||
    spec.targetWidth !== 1920 ||
    spec.crossings !== 'bridge' ||
    (spec.lineStyle ?? 'orthogonal') !== 'orthogonal' ||
    model.groups.length < 4 ||
    model.groups.length > 8 ||
    model.nodes.length < 28 ||
    model.nodes.length > 55 ||
    model.edges.length < 35 ||
    model.edges.length > 80 ||
    model.groups.some((g) => g.parent) ||
    model.nodes.some((n) => !n.group)
  )
    return null;
  const width = spec.targetWidth - 24,
    deadline = Math.min(Date.now() + 20000, tools.deadline ?? Infinity);
  const page = await renderSvg(
    { ...model, composition: { ...spec, showMascot: false } },
    { kind: 'graph', width, height: 1, nodes: [], groups: [], edges: [] },
    'koala-orange',
  );
  const height = Math.floor(1080 - (page.naturalHeight - 1)) - 8;
  const commonWidth = Math.max(...model.nodes.map((n) => tools.measureAtWidth(n, 1).width));
  const measured = new Map(model.nodes.map((n) => [n.id, tools.measureAtWidth(n, commonWidth)]));
  const layout = placeClassPanels(model, measured, width, height, deadline);
  if (!layout) return null;
  const guard = createRouteContentGuard(model, layout, { edgeText: tools.edgeText });
  if (!guard.entryValid) return null;
  try {
    const grid = createRoutingGrid(
      model,
      layout,
      12,
      labelProfiles(model, tools),
      { ...tools, sideDocks: true, terminalPressure: true },
      deadline,
    );
    const routed = routeGroupedGrid(grid, { deadline, seed: 273 });
    if (!routed.ok) return null;
    const result = {
      ...layout,
      edges: routed.edges,
      presentation: { strategy: 'class-compartment-panels' },
    };
    tools.finalize(result);
    if (!guard.verify(result) || !auditLayout(model, result).ok || Date.now() > deadline) return null;
    return result;
  } catch (e) {
    if (['GRID_BUILD_DEADLINE', 'GRID_DOCK_BUDGET'].includes(e.message)) return null;
    throw e;
  }
}
