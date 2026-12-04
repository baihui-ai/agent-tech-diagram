import { optimizePerimeterSlots } from './usecase-perimeter-placement.mjs';
/** Only large use-case grids use this replacement; existing small/medium paths stay intact. */
export function isPerimeterUsecaseEligible(m) {
  if (
    m.type !== 'usecase' ||
    m.composition?.fontProfile !== 'ppt-readable' ||
    m.composition?.targetWidth !== 1920 ||
    m.composition.crossings !== 'bridge' ||
    m.groups.length !== 1 ||
    m.groups[0].parent
  )
    return false;
  const actors = m.nodes.filter((n) => n.kind === 'actor'),
    cases = m.nodes.filter((n) => n.kind === 'usecase');
  return (
    cases.length >= 17 &&
    actors.length >= 2 &&
    actors.length <= 12 &&
    m.nodes.length <= 64 &&
    m.edges.length <= 160 &&
    actors.length + cases.length === m.nodes.length &&
    actors.every((n) => !n.group) &&
    cases.every((n) => n.group === m.groups[0].id)
  );
}
export function perimeterUsecaseGeometries(
  m,
  measures,
  { width = 1896, height = 919, deadline = Date.now() + 30000, steps = 26000, restarts = 5 } = {},
) {
  if (!isPerimeterUsecaseEligible(m)) return { applicable: false, geometries: [] };
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width > 1896 ||
    height > 1080 ||
    height < 300
  )
    throw Error('USECASE_BODY_BUDGET');
  height = Math.floor(height);
  const actors = m.nodes.filter((n) => n.kind === 'actor'),
    cases = m.nodes.filter((n) => n.kind === 'usecase'),
    source = [...actors, ...cases],
    indices = new Map(source.map((n, i) => [n.id, i])),
    edges = m.edges.map((e) => [indices.get(e.from), indices.get(e.to)]);
  if (edges.some((e) => e.some((v) => v === undefined))) throw Error('USECASE_SOURCE_ENDPOINT');
  for (const n of source) {
    const box = measures.get(n.id);
    if (
      !box ||
      !Array.isArray(box.lines) ||
      box.lines[0]?.size !== 16 ||
      box.lines.slice(1).some((l) => l.size !== 12) ||
      ![box.width, box.height].every((v) => Number.isFinite(v) && v > 0)
    )
      throw Error('USECASE_CURRENT_MEASUREMENT_REQUIRED');
  }
  const columns = Math.ceil(Math.sqrt(cases.length)),
    rows = Math.ceil(cases.length / columns),
    geometries = [],
    ledger = [];
  let order = 0;
  for (const top of [2, 3])
    for (const bottom of [0, 1]) {
      if (top + bottom > actors.length) continue;
      const left = Math.ceil((actors.length - top - bottom) / 2),
        right = actors.length - top - bottom - left,
        x0 = left ? 170 : 46,
        x1 = width - (right ? 170 : 46),
        y0 = top ? 154 : 16,
        y1 = height - (bottom ? 148 : 12),
        loc = [
          ...Array.from({ length: top }, (_, i) => ({
            x: x0 + ((x1 - x0) * (i + 1)) / (top + 1),
            y: 66,
          })),
          ...Array.from({ length: bottom }, (_, i) => ({
            x: x0 + ((x1 - x0) * (i + 1)) / (bottom + 1),
            y: height - 66,
          })),
          ...Array.from({ length: left }, (_, i) => ({
            x: 48,
            y: y0 + ((y1 - y0) * (i + 1)) / (left + 1),
          })),
          ...Array.from({ length: right }, (_, i) => ({
            x: width - 48,
            y: y0 + ((y1 - y0) * (i + 1)) / (right + 1),
          })),
          ...Array.from({ length: cases.length }, (_, i) => ({
            x: x0 + 138 + ((x1 - x0 - 276) * (i % columns)) / Math.max(1, columns - 1),
            y: y0 + 77 + ((y1 - y0 - 134) * Math.floor(i / columns)) / Math.max(1, rows - 1),
          })),
        ];
      const solved = optimizePerimeterSlots(loc, edges, actors.length, {
        steps,
        restarts,
        seed: 7301,
        deadline,
      });
      ledger.push({ top, bottom, ...solved.ledger });
      for (const result of solved.candidates.slice(0, 2)) {
        const nodes = source.map((n, i) => {
            const box = structuredClone(measures.get(n.id)),
              p = loc[result.positions[i]];
            return { ...box, x: p.x - box.width / 2, y: p.y - box.height / 2 };
          }),
          group = { id: m.groups[0].id, x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
        const overlaps = (a, b) =>
          a.x < b.x + b.width &&
          a.x + a.width > b.x &&
          a.y < b.y + b.height &&
          a.y + a.height > b.y;
        const fits =
          nodes.every(
            (n) => n.x >= 4 && n.y >= 0 && n.x + n.width <= width - 4 && n.y + n.height <= height,
          ) &&
          nodes.every((a, i) => nodes.slice(i + 1).every((b) => !overlaps(a, b))) &&
          nodes.every((n, i) =>
            i < actors.length
              ? !overlaps(n, group)
              : n.x >= x0 && n.x + n.width <= x1 && n.y >= y0 + 42 && n.y + n.height <= y1,
          );
        if (!fits) continue;
        geometries.push({
          score: result.score,
          order: order++,
          layout: {
            width,
            height,
            nodes,
            groups: [group],
            edges: [],
            stations: [],
            kind: 'graph',
            presentation: {
              strategy: 'source-perimeter-affinity',
              sourceScale: 1,
              fontProfile: 'ppt-readable',
              sourceDirection: m.composition.direction,
              actualDirection: 'SOURCE_RELATIONS',
              columns,
              rows,
              actorPlacement: { top, bottom, left, right },
              geometryScore: result.score,
            },
          },
        });
      }
    }
  geometries.sort((a, b) => a.score - b.score || a.order - b.order);
  return { applicable: true, geometries: geometries.map((g) => g.layout), ledger };
}
