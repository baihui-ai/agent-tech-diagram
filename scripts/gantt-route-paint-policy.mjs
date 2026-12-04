import { dependencyInk } from './dependency-ink.mjs';
export const usesGanttRoutePaint = (m) => m?.type === 'gantt' && m.composition?.fontProfile === 'ppt-readable';
/** Frozen producer contract. Future per-owner marker variant is a different proposed source version, never model-controlled. */
export function ganttRoutePaintPlan(m, theme) {
  const ns = new Map(m.nodes.map((n) => [n.id, n]));
  return {
    active: usesGanttRoutePaint(m),
    theme,
    allowBridges: m.composition?.crossings === 'bridge',
    rows: m.edges.map((e) => {
      const crossPanel = ns.get(e.from)?.group !== ns.get(e.to)?.group;
      const ink = dependencyInk(theme, crossPanel);
      return {
        id: e.id,
        ...ink,
        width: crossPanel ? 1.8 : 1.6,
        markerColor: ink.color,
        markerOpacity: 1,
        start: e.direction === 'both' ? { kind: 'arrow', d: 'M3 3L18 10L3 17', fill: 'none', width: 1.8 } : null,
        end: e.kind === 'association' ? null : { kind: 'arrow', d: 'M3 3L18 10L3 17', fill: 'none', width: 1.8 },
        dashed: ['dependency', 'realization', 'return', 'backup', 'include', 'extend', 'id-reference'].includes(e.kind),
        labels: 1,
      };
    }),
  };
}
