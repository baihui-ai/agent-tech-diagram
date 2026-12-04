import { eventColors } from './event-colors.mjs';
import { dependencyInk } from './dependency-ink.mjs';

const families = new Set(['domain-model', 'class', 'sequence', 'activity', 'usecase', 'er', 'dfd', 'network-topology']);
const colorSplitFamilies = new Set(['class', 'er', 'activity', 'usecase', 'dfd', 'network-topology']);
export const usesDefaultRoutePaint = (m) => families.has(m?.type) && m?.composition?.fontProfile === 'ppt-readable';

const symbols = {
  arrow: ['M3 3L18 10L3 17', 'none', 1.8],
  'sync-arrow': ['M18 10L2 2V18Z', 'ink', 1],
  triangle: ['M18 10L2 2V18Z', 'background', 1.6],
  diamond: ['M18 10L10 3L2 10L10 17Z', 'background', 1.6],
  'filled-diamond': ['M18 10L10 3L2 10L10 17Z', 'ink', 1],
  '1': ['M8 3V17 M13 3V17', 'none', 1.5],
  '0..1': ['M14 3V17 M8 5a5 5 0 1 0 0 10a5 5 0 1 0 0-10', 'none', 1.5],
  '1..*': ['M18 10L3 2 M18 10L3 18 M7 3V17', 'none', 1.5],
  '0..*': ['M18 10L3 2 M18 10L3 18 M3 5a5 5 0 1 0 0 10a5 5 0 1 0 0-10', 'none', 1.5],
};

/** Pure source-fact route coloring for dense default-paint families to prevent solid-black web clutter. */
export function defaultRouteColor(m, e, theme) {
  if (!usesDefaultRoutePaint(m) || !colorSplitFamilies.has(m.type) || m.edges.length < 12) return theme.ink;
  const ns = new Map(m.nodes.map((n) => [n.id, n]));
  const from = ns.get(e.from),
    to = ns.get(e.to);
  if (!from || !to) return theme.ink;
  if (m.type === 'usecase') {
    if (e.kind !== 'association') return eventColors(theme, 2, 'query').accent;
    const actors = m.nodes.filter((n) => n.kind === 'actor');
    const actorIdx = actors.findIndex((a) => a.id === from.id || a.id === to.id);
    return actorIdx >= 0 ? dependencyInk({ ...theme, focusText: eventColors(theme, actorIdx, 'query').accent }, true).color : theme.ink;
  }
  if (m.type === 'dfd') {
    if (from.kind === 'external' || to.kind === 'external') return dependencyInk({ ...theme, focusText: eventColors(theme, 0, 'query').accent }, true).color;
    if (from.kind === 'store' || to.kind === 'store') return dependencyInk({ ...theme, focusText: eventColors(theme, 1, 'query').accent }, true).color;
    return theme.ink;
  }
  if (from.group !== to.group) {
    const groups = m.groups.map((g) => g.id);
    const idx = to.group ? groups.indexOf(to.group) : groups.indexOf(from.group);
    return dependencyInk({ ...theme, focusText: eventColors(theme, Math.max(0, idx), 'query').accent }, true).color;
  }
  return theme.ink;
}

export function defaultRoutePaintPlan(m, theme) {
  return {
    active: usesDefaultRoutePaint(m),
    theme,
    allowBridges: m.composition?.crossings === 'bridge',
    rows: m.edges.map((e) => {
      let start = null,
        end = null;
      if (m.type === 'er') {
        start = e.fromCard;
        end = e.toCard;
      } else if (m.type === 'class') {
        if (['inheritance', 'realization'].includes(e.kind)) end = 'triangle';
        else if (['composition', 'aggregation'].includes(e.kind)) start = e.kind === 'composition' ? 'filled-diamond' : 'diamond';
        else if (e.kind === 'dependency') end = 'arrow';
      } else if (m.type === 'domain-model') {
        if (e.kind === 'composition') start = 'filled-diamond';
        else end = 'arrow';
      } else if (m.type === 'sequence') end = e.kind === 'sync' ? 'sync-arrow' : 'arrow';
      else if (e.kind !== 'association') end = 'arrow';
      if (e.direction === 'both') start = 'arrow';
      const symbol = (k) => {
        if (!k) return null;
        const v = symbols[k];
        if (!v) throw Error('UNSUPPORTED_SOURCE_MARKER ' + k);
        return { kind: k, d: v[0], fill: v[1], width: v[2] };
      };
      const color = defaultRouteColor(m, e, theme);
      return {
        id: e.id,
        color,
        opacity: 1,
        width: 1.8,
        colored: color !== theme.ink,
        start: symbol(start),
        end: symbol(end),
        dashed: ['dependency', 'realization', 'return', 'backup', 'include', 'extend', 'id-reference'].includes(e.kind),
        labels: Number(Boolean([e.label, e.protocol, e.ports, e.reference, e.condition, e.assumption, e.fromCard, e.toCard].some(Boolean) || ['include', 'extend'].includes(e.kind))),
      };
    }),
  };
}
