const fixed = (v) => ({ v, k: 0 });
const plus = (c, n) => ({ ...c, v: c.v + n });
const rectangle = (x, y, w, h) => [x, y, plus(x, w), plus(y, h)];
const bounds = (b) => rectangle(fixed(b.x), fixed(b.y), b.width, b.height);
const minimum = (a, b) => (a.v <= b.v ? a : b);
const maximum = (a, b) => (a.v >= b.v ? a : b);
/** A variable shifts a whole orthogonal run, preserving both ends of every bend.
 * Relationships and endpoints remain those of the original model. */
export function orbitTracks(model, layout, search, travel = 16) {
  const scale = 4,
    variables = [null],
    rules = new Map(),
    runs = [],
    labels = [],
    crossPoints = [];
  const nodes = new Map(layout.nodes.map((n) => [n.id, bounds(n)]));
  const headings = layout.groups.map((g) => bounds({ ...g, height: 42 }));
  const edges = new Map(model.edges.map((e) => [e.id, e]));
  const indexed = new Map();
  let impossible = false;
  function add(...options) {
    if (options.includes(true)) return;
    const terms = options.filter((t) => t !== false);
    if (!terms.length) {
      impossible = true;
      return;
    }
    rules.set(JSON.stringify(terms), terms);
  }
  function variable(set) {
    const k = variables.push(set) - 1;
    add([0, k, -travel * scale]);
    add([k, 0, -travel * scale]);
    return k;
  }
  function gap(a, b, g) {
    const delta = Math.ceil((a.v + g - b.v) * scale - 0.00001);
    if (a.k === b.k) return delta <= 0;
    const reach = scale * travel * (Number(a.k !== 0) + Number(b.k !== 0));
    return delta <= -reach ? true : delta > reach ? false : [a.k, b.k, delta];
  }
  function separate(a, b, clearance, anySide = false) {
    const sides = [
      [a[2], b[0]],
      [b[2], a[0]],
      [a[3], b[1]],
      [b[3], a[1]],
    ].filter(([p, q]) => anySide || q.v - p.v >= -0.00001);
    if (sides.length) add(...sides.map(([p, q]) => gap(p, q, clearance)));
  }
  for (const edge of layout.edges) {
    const rows = edge.points.slice(1).map((q, i) => {
      const p = edge.points[i],
        axis = p.x === q.x ? "x" : "y";
      return {
        axis,
        k: variable((delta) => {
          p[axis] += delta;
          q[axis] += delta;
        }),
      };
    });
    const points = edge.points.map((p, i) =>
      ["x", "y"].map((axis) => ({
        v: p[axis],
        k:
          rows.slice(Math.max(0, i - 1), i + 1).find((v) => v.axis === axis)
            ?.k ?? 0,
      })),
    );
    for (const [side, p] of [
      ["from", points[0]],
      ["to", points.at(-1)],
    ]) {
      const box = nodes.get(edges.get(edge.id)[side]);
      for (let j = 0; j < 2; j++)
        if (p[j].k) {
          add(gap(box[j], p[j], 1));
          add(gap(p[j], box[j + 2], 1));
        }
    }
    for (const p of points)
      for (let j = 0; j < 2; j++) {
        add(gap(fixed(3), p[j], 0));
        add(gap(p[j], fixed((j ? layout.height : layout.width) - 3), 0));
      }
    const segments = rows.map(({ axis, k }, i) => {
      const p = points[i],
        q = points[i + 1],
        r = [
          minimum(p[0], q[0]),
          minimum(p[1], q[1]),
          maximum(p[0], q[0]),
          maximum(p[1], q[1]),
        ];
      const dim = Number(axis === "x");
      add(gap(r[dim], r[dim + 2], Math.min(1, r[dim + 2].v - r[dim].v)));
      const segment = { id: edge.id, r, axis, k };
      runs.push(segment);
      return segment;
    });
    indexed.set(edge.id, segments);
    const label = edge.labels[0],
      x = variable((d) => {
        label.x += d;
      }),
      y = variable((d) => {
        label.y += d;
      });
    labels.push({
      id: edge.id,
      r: rectangle(
        { v: label.x, k: x },
        { v: label.y, k: y },
        label.width,
        label.height,
      ),
    });
    const centre = [label.x + label.width / 2, label.y + label.height / 2];
    let nearest = null;
    for (const s of segments) {
      const dim = Number(s.axis === "y"),
        side = centre[dim],
        along = centre[1 - dim],
        dist = Math.abs(s.r[dim].v - side),
        half = (dim ? label.height : label.width) / 2;
      if (
        along < s.r[1 - dim].v - 1 ||
        along > s.r[3 - dim].v + 1 ||
        dist > half + 6
      )
        continue;
      const score = Math.min(dist, Math.abs(dist - half - 5));
      if (!nearest || score < nearest.score)
        nearest = { score, anchor: dim ? y : x, run: s.k };
    }
    if (nearest) {
      add([nearest.anchor, nearest.run, 0]);
      add([nearest.run, nearest.anchor, 0]);
    }
  }
  for (const [i, s] of runs.entries()) {
    const e = edges.get(s.id);
    for (const [id, b] of nodes)
      if (id !== e.from && id !== e.to) separate(s.r, b, 0.35);
    for (const l of labels)
      if (l.id !== s.id) {
        const hits = s.r[0].v < l.r[2].v && s.r[2].v > l.r[0].v && s.r[1].v < l.r[3].v && s.r[3].v > l.r[1].v;
        separate(s.r, l.r, hits ? 1.5 : 0.35, hits);
      }
    for (let j = 0; j < i; j++)
      if (s.id !== runs[j].id) separate(runs[j].r, s.r, 0.6);
  }
  for (const [i, l] of labels.entries()) {
    for (let j = 0; j < i; j++) separate(labels[j].r, l.r, 1);
    for (const b of nodes.values()) separate(l.r, b, 1.2);
    for (const h of headings) separate(l.r, h, 0.6);
  }
  for (const b of layout.bridges ?? []) {
    const h = indexed.get(b.horizontal)[b.hSegment - 1],
      v = indexed.get(b.vertical)[b.vSegment - 1],
      x = v.r[0],
      y = h.r[1];
    const mask = rectangle(plus(x, -10.05), plus(y, -11.56), 20.1, 14.61),
      arch = rectangle(plus(x, -9), plus(y, -11), 18, 14);
    for (const [a, c] of [
      [h.r[0], x],
      [x, h.r[2]],
      [v.r[1], y],
      [y, v.r[3]],
    ])
      add(gap(a, c, 8.35));
    for (const s of runs)
      if (s !== h && s !== v) separate(mask, s.r, 0.15, true);
    for (const r of [...nodes.values(), ...headings, ...labels.map((l) => l.r)])
      separate(arch, r, 0.3, true);
    for (const [u, w] of crossPoints) {
      if (
        Math.abs(x.v - u.v) > 2 * travel + 21 ||
        Math.abs(y.v - w.v) > 2 * travel + 21
      )
        continue;
      const horizontal = (g) => gap(minimum(u, x), maximum(u, x), g),
        vertical = (g) => gap(minimum(w, y), maximum(w, y), g);
      add(horizontal(20.3), vertical(16.3));
      add(horizontal(20.3), vertical(20.3), horizontal(12.3));
      add(horizontal(20.3), vertical(20.3), vertical(16.3));
    }
    crossPoints.push([x, y]);
  }
  if (impossible) return { ok: false, reason: "fixed" };

  const constraints = [...rules.values()],
    forced = constraints.filter((c) => c.length === 1).map((c) => c[0]),
    branches = constraints.filter((c) => c.length > 1);
  const n = variables.length,
    budget = { count: 0, visits: 0 };
  let solution;
  function solve(aa) {
    if (
      Date.now() >= search.deadline ||
      search.choices >= 20000 ||
      search.relaxations >= 5000000
    )
      return false;
    search.choices++;
    budget.count++;
    const graph = Array.from({ length: n }, () => []);
    for (const [a, b, c] of [...forced, ...aa]) graph[a].push([b, c]);
    const d = new Int32Array(n),
      depth = new Int32Array(n),
      parent = new Int32Array(n).fill(-1),
      weight = new Int32Array(n),
      inside = new Uint8Array(n).fill(1),
      q = Array.from({ length: n }, (_, i) => i);
    for (let i = 0; i < q.length; i++) {
      const u = q[i];
      inside[u] = 0;
      for (const [v, c] of graph[u]) {
        if (search.relaxations >= 5000000) return false;
        search.relaxations++;
        budget.visits++;
        if (d[v] >= d[u] + c) continue;
        d[v] = d[u] + c;
        parent[v] = u;
        weight[v] = c;
        depth[v] = depth[u] + 1;
        if (depth[v] >= 8) {
          let p = u,
            w = c;
          for (let k = 0; k < n && p !== -1; k++) {
            if (p === v) {
              if (w > 0) return false;
              break;
            }
            w += weight[p];
            p = parent[p];
          }
        }
        if (depth[v] >= n) return false;
        if (!inside[v]) {
          q.push(v);
          inside[v] = 1;
        }
      }
    }
    let next = null,
      strength = -Infinity;
    for (const clause of branches) {
      let slack = -Infinity;
      for (const [a, b, c] of clause) slack = Math.max(slack, d[b] - d[a] - c);
      if (slack >= 0) continue;
      const rank = -clause.length * 100 - slack;
      if (rank > strength) {
        next = clause;
        strength = rank;
      }
    }
    if (!next) {
      solution = d;
      return true;
    }
    const opts = [...next].sort(
      ([a, b, c], [x, y, z]) => d[y] - d[x] - z - (d[b] - d[a] - c),
    );
    for (const t of opts) {
      if (solve([...aa, t])) return true;
      if (
        Date.now() >= search.deadline ||
        search.choices >= 20000 ||
        search.relaxations >= 5000000
      )
        break;
    }
    return false;
  }
  const ok = solve([]);
  if (ok)
    variables
      .slice(1)
      .forEach((apply, i) => apply((solution[i + 1] - solution[0]) / scale));
  return {
    ok,
    reason: ok ? "solved" : "search",
    ...budget,
    c: constraints.length,
    f: forced.length,
  };
}
