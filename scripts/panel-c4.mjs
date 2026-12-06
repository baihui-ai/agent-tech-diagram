import { compactC4Rows } from './c4-inline-header.mjs';
import { orderedPanelLayouts } from './panel-placement.mjs';
import { createRoutingGrid, labelProfiles } from './panel-routing-grid.mjs';
import { routePanelGrid } from './panel-grid-paths.mjs';
import { auditLayout } from './quality.mjs';
import { createRouteContentGuard } from './route-content-integrity.mjs';
export function supportsC4PanelGrid(m) {
  if (
    m.type !== 'c4' ||
    m.composition?.fontProfile !== 'ppt-readable' ||
    m.composition?.targetWidth !== 1920 ||
    m.composition.crossings !== 'bridge' ||
    (m.composition.lineStyle ?? 'orthogonal') !== 'orthogonal'
  )
    return false;
  const roots = m.groups.filter((g) => !g.parent);
  if (
    roots.length !== 1 ||
    m.nodes.length < 24 ||
    m.nodes.length > 56 ||
    !m.edges.length ||
    m.edges.length > 100
  )
    return false;
  const leaf = m.groups.filter((g) => g.parent === roots[0].id);
  return (
    leaf.length >= 4 &&
    leaf.length <= 8 &&
    m.groups.length === leaf.length + 1 &&
    m.nodes.some((n) => !n.group) &&
    m.nodes.every((n) => !n.group || leaf.some((g) => g.id === n.group))
  );
}
export async function layOutPanelC4(m, tools) {
  if (!supportsC4PanelGrid(m)) return null;
  try {
    return await routeC4Panels(m, tools);
  } catch (error) {
    if (['PANEL_PLACEMENT_TIME', 'GRID_BUILD_DEADLINE'].includes(error.message)) return null;
    throw error;
  }
}
async function routeC4Panels(m, tools) {
  const { renderSvg } = await import('./svg.mjs'),
    width = m.composition.targetWidth - 24;
  const page = await renderSvg(
    { ...m, composition: { ...m.composition, showMascot: false } },
    { kind: 'graph', width, height: 1, nodes: [], groups: [], edges: [] },
    'koala-orange',
  );
  const height = Math.floor(1080 - (page.naturalHeight - 1)),
    start = Date.now(),
    deadline = Math.min(start + 20000, tools.deadline ?? Infinity);
  const boxes = new Map(
    m.nodes.map((n) => [
      n.id,
      compactC4Rows(m, n, tools.measureAtWidth(n, 160), tools, { kindRow: true }),
    ]),
  );
  if (height <= 0) return null;
  const profiles = labelProfiles(m, tools);
  const budget = { expanded: 0 };
  if (m.nodes.length >= 40 && m.groups.length >= 7 && m.edges.length >= m.nodes.length) {
    const { routeDenseC4 } = await import('./dense-c4.mjs');
    const candidate = await routeDenseC4(m, tools, width, height, boxes, profiles, deadline, budget);
    if (candidate) return candidate;
    if (Date.now() >= deadline || budget.expanded >= 5000000) return null;
  }
  const layouts = orderedPanelLayouts(m, boxes, width, height, deadline);
  let expanded = budget.expanded;
  for (const { layout } of layouts.slice(0, 3))
    for (const pitch of [14, 21, 18]) {
      if (Date.now() >= deadline || expanded >= 5000000) return null;
      const guard = createRouteContentGuard(m, layout, { edgeText: tools.edgeText });
      if (!guard.entryValid) continue;
      const grid = createRoutingGrid(m, layout, pitch, profiles, tools, deadline),
        routes = routePanelGrid(grid, { maxRounds: 6, maxExpanded: 5000000 - expanded, deadline });
      expanded += routes.ledger.expanded;
      tools.onDiagnostic?.({
        phase: 'atomic-label-grid',
        pitch,
        ok: routes.ok,
        coverage: routes.ok ? routes.edges.length : routes.best,
        expanded,
        elapsed: Date.now() - start,
      });
      if (!routes.ok) continue;
      const candidate = { ...layout, edges: routes.edges };
      tools.finalize(candidate);
      if (
        Date.now() <= deadline &&
        guard.verify(candidate) &&
        auditLayout(m, candidate).ok &&
        Date.now() <= deadline
      )
        return candidate;
    }
  return null;
}
