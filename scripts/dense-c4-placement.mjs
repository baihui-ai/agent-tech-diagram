const sum = (v) => v.reduce((a, b) => a + b, 0);
const join = (groups, axis) => groups.reduceRight((b, a) => ({ axis, a, b }));
function variants(group, board) {
  if (group.members) {
    const options = [];
    for (let columns = 1; columns <= group.members.length; columns++) {
      const rows = [];
      for (let i = 0; i < group.members.length; i += columns)
        rows.push(group.members.slice(i, i + columns));
      const width =
        22 + Math.max(...rows.map((row) => sum(row.map((n) => n.width)) + 17 * (row.length - 1)));
      const height =
        58 + sum(rows.map((row) => Math.max(...row.map((n) => n.height)))) + 18 * (rows.length - 1);
      if (width < board.width - 20 && height < board.height - 35)
        options.push({ width, height, rows, id: group.id });
    }
    return options;
  }
  const options = [],
    right = variants(group.b, board);
  for (const a of variants(group.a, board))
    for (const b of right) {
      const horizontal = group.axis === 'horizontal';
      const width = horizontal ? a.width + b.width + 18 : Math.max(a.width, b.width);
      const height = horizontal ? Math.max(a.height, b.height) : a.height + b.height + 18;
      if (width < board.width - 18 && height < board.height - 38)
        options.push({ width, height, a, b, horizontal });
    }
  let bestHeight = Infinity;
  return options
    .sort((a, b) => a.width - b.width || a.height - b.height)
    .filter((o) => {
      if (o.height >= bestHeight) return false;
      bestHeight = o.height;
      return true;
    });
}
function place(shape, x, y, width, height, groups, positions) {
  if (shape.rows) {
    groups.push({ id: shape.id, x, y, width, height });
    const heights = shape.rows.map((row) => Math.max(...row.map((n) => n.height)));
    const free = (height - 58 - sum(heights) - (heights.length - 1) * 18) / heights.length;
    let top = y + 46;
    shape.rows.forEach((row, r) => {
      const gap = (width - sum(row.map((n) => n.width)) - (row.length - 1) * 17 - 12) / (row.length + 1);
      let left = x + 6 + gap;
      for (const n of row) {
        positions.set(n.id, { x: left + n.width / 2, y: top + (heights[r] + free) / 2 });
        left += n.width + gap + 17;
      }
      top += heights[r] + free + 18;
    });
  } else if (shape.horizontal) {
    const w = ((width - 18) * shape.a.width) / (shape.a.width + shape.b.width);
    place(shape.a, x, y, w, height, groups, positions);
    place(shape.b, x + w + 18, y, width - 18 - w, height, groups, positions);
  } else {
    const h = ((height - 18) * shape.a.height) / (shape.a.height + shape.b.height);
    place(shape.a, x, y, width, h, groups, positions);
    place(shape.b, x, y + h + 18, width, height - 18 - h, groups, positions);
  }
}
export function denseC4Placement(m, boxes, width, height) {
  const nodes = new Map(m.nodes.map((n) => [n.id, n]));
  const external = m.nodes.filter((n) => !n.group);
  const leaves = m.groups
    .filter((g) => g.parent)
    .map((g) => ({
      id: g.id,
      members: m.nodes.filter((n) => n.group === g.id).map((n) => boxes.get(n.id)),
      person: 0,
      degree: 0,
      external: 0,
    }));
  if (
    !external.length ||
    leaves.length < 6 ||
    leaves.length > 8 ||
    leaves.some((g) => !g.members.length)
  )
    return null;
  for (const g of leaves)
    for (const e of m.edges) {
      const a = nodes.get(e.from),
        b = nodes.get(e.to);
      if (a.group !== g.id && b.group !== g.id) continue;
      g.degree++;
      const other = a.group === g.id ? b : a;
      if (!other.group) {
        g.external++;
        if (other.kind === 'person') g.person++;
      }
    }
  const entry = leaves.sort((a, b) => b.person - a.person || b.external - a.external)[0];
  const [core, ...rest] = leaves.filter((g) => g !== entry).sort((a, b) => b.degree - a.degree);
  rest.sort((a, b) => b.members.length - a.members.length || b.external - a.external);
  const upper = Math.ceil((rest.length - 1) / 2);
  const tree = join(
    [
      entry,
      core,
      join(
        [join(rest.slice(0, upper), 'horizontal'), join(rest.slice(upper), 'horizontal')],
        'vertical',
      ),
    ],
    'horizontal',
  );
  const root = m.groups.find((g) => !g.parent);
  const outer = { id: root.id, x: 7, y: 6, width: width - 14, height: height - 110 };
  const options = variants(tree, { width, height }).filter(
    (v) => v.width <= outer.width - 16 && v.height <= outer.height - 44,
  );
  const choice = options.filter((v) => v.width <= (outer.width - 16) * 0.875).at(-1) ?? options[0];
  if (!choice) return null;
  const groups = [outer],
    positions = new Map();
  place(choice, outer.x + 8, outer.y + 37, outer.width - 16, outer.height - 44, groups, positions);
  const neighbourX = (n) => {
    const xs = m.edges
      .filter((e) => n.id === e.from || n.id === e.to)
      .map((e) => positions.get(e.from === n.id ? e.to : e.from)?.x)
      .filter(Number.isFinite);
    return xs.length ? sum(xs) / xs.length : width / 2;
  };
  external
    .sort((a, b) => neighbourX(a) - neighbourX(b))
    .forEach((n, i) =>
      positions.set(n.id, { x: ((i + 0.5) * width) / external.length, y: height - 50 }),
    );
  const slots = m.nodes.map((n) => positions.get(n.id)),
    ids = new Map(m.nodes.map((n, i) => [n.id, i]));
  const keys = m.nodes.map((n, i) => n.group ?? 'external-' + (slots[i].x > width * 0.5)),
    keysInOrder = [...new Set(keys)];
  const placementInput = [
    [m.nodes.length, m.edges.length],
    ...m.nodes.map((n, i) => [
      keysInOrder.indexOf(keys[i]),
      slots[i].x,
      slots[i].y,
      boxes.get(n.id).width,
      boxes.get(n.id).height,
    ]),
    ...m.edges.map((e) => [ids.get(e.from), ids.get(e.to)]),
  ]
    .map((r) => r.join(' '))
    .join('\n');
  return {
    placementInput,
    layout(order) {
      return {
        kind: 'graph',
        width,
        height,
        groups,
        edges: [],
        nodes: m.nodes.map((n, i) => {
          const b = boxes.get(n.id),
            p = slots[order[i]];
          return { ...b, x: p.x - b.width / 2, y: p.y - b.height / 2 };
        }),
      };
    },
  };
}
