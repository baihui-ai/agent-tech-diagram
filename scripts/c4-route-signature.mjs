import { escapeXml as esc } from './xml-text.mjs';
import { eventColors } from './event-colors.mjs';
import { contrastRatio } from './dependency-ink.mjs';

export const usesC4RouteSignatures = (m) => m?.type === 'c4' && m.composition?.fontProfile === 'ppt-readable';
export const c4SignatureContrast = (color, alpha, background) => contrastRatio(color, alpha, background);

export function c4RouteSignature(m, edge, theme) {
  if (!usesC4RouteSignatures(m)) return null;
  const original = m.edges.find((e) => e.id === edge?.id);
  const from = m.nodes.find((n) => n.id === original?.from);
  const to = m.nodes.find((n) => n.id === original?.to);
  if (!original || original.kind !== 'uses' || !from || !to || typeof original.label !== 'string' || !original.label.trim())
    throw Error('C4_SIGNATURE_SOURCE_RELATION_REQUIRED');
  edge = original;
  const focus = new Set(m.composition.focus ?? []);
  const focused = focus.has(edge.from) && focus.has(edge.to);
  const externalRole = from.kind === 'person' || to.kind === 'person' || from.external === true || to.external === true;
  const crossGroup = from.group !== to.group;
  const crossScope = crossGroup || externalRole;
  const backgrounds = [...new Set([theme.background, theme.regularFill ?? theme.nodeFill, theme.nodeFill, theme.focusFill].filter(Boolean))];
  if (!backgrounds.length || backgrounds.some((v) => !/^#[0-9a-f]{6}$/i.test(v))) throw Error('C4_SIGNATURE_BACKGROUND_REQUIRED');
  const isDark = backgrounds.some((bg) => contrastRatio('#FFFFFF', 1, bg) > 8);
  const minContrast = isDark ? 5.0 : 4.5;
  // Give cross-group / external C4 calls deterministic high-contrast target-group colors so dense boards stay traceable.
  const groupIds = m.groups.map((g) => g.id);
  const targetIndex = to.group ? groupIds.indexOf(to.group) : m.nodes.findIndex((n) => n.id === to.id);
  const crossHue = crossScope && m.edges.length >= 12 ? eventColors(theme, Math.max(0, targetIndex), 'query').accent : null;
  const candidates = focused ? [theme.focusText ?? theme.accent, theme.ink] : crossHue ? [crossHue, theme.ink] : [theme.ink];
  const floor = focused ? 1 : crossScope ? 0.92 : 0.96;
  let paint;
  for (const color of [...new Set(candidates)]) {
    if (!/^#[0-9a-f]{6}$/i.test(color)) continue;
    for (let percent = Math.ceil(floor * 100); percent <= 100; percent++) {
      const opacity = percent / 100;
      if (backgrounds.every((bg) => c4SignatureContrast(color, opacity, bg) >= minContrast)) {
        paint = { color, opacity };
        break;
      }
    }
    if (paint) break;
  }
  if (!paint) paint = { color: theme.ink, opacity: 1 };
  return {
    id: edge.id,
    target: edge.to,
    ...paint,
    width: focused ? 2.2 : 1.8,
    markerOpacity: 1,
    keyOpacity: 1,
    focused,
    crossGroup,
    externalRole,
    traceCategory: focused ? 'explicit-reading-focus' : crossScope ? 'source-cross-group-or-external' : 'source-within-group',
    colored: true,
    labels: 1,
    dashed: false,
    start: false,
    end: true,
  };
}

export function c4RouteMarkers(m, theme, factor) {
  if (!usesC4RouteSignatures(m)) return '';
  return m.edges
    .map((e, i) => {
      const sig = c4RouteSignature(m, e, theme);
      return `<marker id="c4-arrow-${i}" data-route-owner="${esc(e.id)}" viewBox="0 0 20 20" markerWidth="${14 * factor}" markerHeight="${14 * factor}" refX="18" refY="10" orient="auto-start-reverse" markerUnits="userSpaceOnUse"><path d="M3 3L18 10L3 17" fill="none" stroke="${sig.color}" stroke-opacity="${sig.markerOpacity}" stroke-width="1.8"/></marker>`;
    })
    .join('');
}
