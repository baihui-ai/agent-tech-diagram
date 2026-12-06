import { orderedPanelLayouts } from './panel-placement.mjs';
import { createRoutingGrid, labelProfiles } from './panel-routing-grid.mjs';
import { routeGroupedGrid } from './panel-grid-paths.mjs';
import { clearNetworkBridgeTracks } from './network-panel-clearance.mjs';
import { auditLayout } from './quality.mjs';
import { createRouteContentGuard } from './route-content-integrity.mjs';
import { renderSvg } from './svg.mjs';

function entryZone(model) {
  const received = new Set(model.edges.map((e) => e.to));
  const counts = new Map(model.groups.map((g) => [g.id, 0]));
  for (const n of model.nodes) if (!received.has(n.id)) counts.set(n.group, counts.get(n.group) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0][0];
}
export async function layOutNetworkPanels(m, tools) {
  if (
    m.type !== 'network-topology' ||
    m.composition?.fontProfile !== 'ppt-readable' ||
    m.composition?.targetWidth !== 1920 ||
    m.composition.crossings !== 'bridge' ||
    (m.composition.lineStyle ?? 'orthogonal') !== 'orthogonal' ||
    m.nodes.length < 16 ||
    m.nodes.length > 56 ||
    m.edges.length < 20 ||
    m.edges.length > 100 ||
    m.groups.length < 4 ||
    m.groups.length > 8 ||
    m.groups.some((g) => g.parent) ||
    m.nodes.some((n) => !n.group)
  )
    return null;
  const width = m.composition.targetWidth - 24;
  const page = await renderSvg(
    { ...m, composition: { ...m.composition, showMascot: false } },
    { kind: 'graph', width, height: 1, nodes: [], groups: [], edges: [] },
    'koala-orange',
  );
  const height = 2 * Math.floor((1080 - (page.naturalHeight - 1)) / 2),
    deadline = Math.min(Date.now() + 20000, tools.deadline ?? Infinity);
  if (height <= 0) return null;
  try {
    const boxes = new Map(
      m.nodes.map((n) => [n.id, { ...tools.measureAtWidth(n, 180), group: n.group }]),
    );
    const layouts = orderedPanelLayouts(m, boxes, width, height, deadline),
      entry = entryZone(m);
    const distance = (variant) => {
      const f = variant.layout.groups.find((g) => g.id === entry);
      return f.x + f.y;
    };
    layouts.sort((a, b) => distance(a) - distance(b) || a.score - b.score);
    const candidate = layouts[0]?.layout;
    if (!candidate) return null;
    const guard = createRouteContentGuard(m, candidate, { edgeText: tools.edgeText });
    if (!guard.entryValid) return null;
    const grid = createRoutingGrid(
      m,
      candidate,
      10.5,
      labelProfiles(m, tools),
      { ...tools, sideDocks: true },
      deadline,
    );
    const paths = routeGroupedGrid(grid, { deadline, onRound: tools.onDiagnostic });
    if (!paths.ok) return null;
    const result = { ...candidate, edges: paths.edges };
    if (
      !clearNetworkBridgeTracks(m, result, tools.finalize, deadline) ||
      !guard.verify(result) ||
      !auditLayout(m, result).ok ||
      Date.now() > deadline
    )
      return null;
    result.presentation = { ...result.presentation, strategy: 'network-zone-label-grid' };
    return result;
  } catch (error) {
    if (['PANEL_PLACEMENT_TIME', 'GRID_BUILD_DEADLINE', 'GRID_DOCK_BUDGET'].includes(error.message))
      return null;
    throw error;
  }
}
