import { buildRoutingBoard } from './panel-routing-grid.mjs';
export function denseBoard(m, l, pitch, profiles, tools, deadline, prior = []) {
  const grid = buildRoutingBoard(m, l, pitch, { ...tools, sideDocks: true }, deadline);
  const { width, height, next, bridges, ports, obstacles } = grid;
  const lines = [[width, height, m.edges.length].join(' ')];
  for (let i = 0; i < width * height; i++)
    lines.push(
      [0, 1, 2, 3]
        .map((d) => Number(next[i * 4 + d] >= 0))
        .concat(bridges[i])
        .join(' '),
    );
  for (const e of m.edges)
    for (const id of [e.from, e.to]) {
      const list = ports.get(id);
      lines.push([list.length, ...list.flatMap((p) => [p.v, p.d])].join(' '));
    }
  lines.push([pitch, 8, 8, obstacles.length].join(' '));
  for (const b of obstacles) lines.push([b.x, b.y, b.width, b.height].join(' '));
  for (const face of profiles)
    lines.push([face.length, ...face.flatMap((p) => [p.width, p.height])].join(' '));
  if (prior.length) {
    const segments = prior.flatMap((e, index) =>
      e.points.slice(1).map((p, i) => [index, e.points[i].x, e.points[i].y, p.x, p.y]),
    );
    const labels = prior.flatMap((e) => e.labels);
    lines.push(
      String(segments.length),
      ...segments.map((v) => v.join(' ')),
      String(labels.length),
      ...labels.map((b) => [b.x, b.y, b.width, b.height].join(' ')),
    );
  }
  return { body: lines.join('\n') + '\n', grid };
}
export function decodeDensePaths(log, m, grid, profiles, minimumCount = m.edges.length - 1) {
  const lines = log
    .trim()
    .split('\n')
    .slice(-(m.edges.length + 1));
  if (lines.length !== m.edges.length + 1) return null;
  const [count, total] = lines[0].split(' ').map(Number);
  if (total !== m.edges.length || count < minimumCount || count > total) return null;
  const result = [];
  for (const [i, e] of m.edges.entries()) {
    const [a, b, face, , lx, ly, n, ...vs] = lines[i + 1].trim().split(/\s+/).map(Number);
    if (a < 0) continue;
    const p = grid.ports.get(e.from)[a],
      q = grid.ports.get(e.to)[b];
    if (!p || !q || vs.length !== n || !profiles[i][face]) return null;
    const points = [];
    for (const pt of [
      { x: p.x, y: p.y },
      ...vs.map((v) => ({ x: grid.x(v), y: grid.y(v) })),
      { x: q.x, y: q.y },
    ]) {
      const prev = points.at(-1),
        old = points.at(-2);
      if (prev?.x === pt.x && prev?.y === pt.y) continue;
      if (old && ((old.x === prev.x && prev.x === pt.x) || (old.y === prev.y && prev.y === pt.y)))
        points.pop();
      points.push(pt);
    }
    result.push({ id: e.id, points, labels: [{ ...profiles[i][face], x: lx, y: ly }] });
  }
  return result.length === count ? result : null;
}
