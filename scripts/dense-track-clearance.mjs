import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let solverApi;
const fixed = (v) => ({ v, k: 0 });
const plus = (c, n) => ({ ...c, v: c.v + n });
const rectangle = (x, y, w, h) => [x, y, plus(x, w), plus(y, h)];
const bounds = (b) => rectangle(fixed(b.x), fixed(b.y), b.width, b.height);
const minimum = (a, b) => (a.v <= b.v ? a : b);
const maximum = (a, b) => (a.v >= b.v ? a : b);
/** A variable shifts a whole orthogonal run, preserving both ends of every bend.
 * Relationships and endpoints remain those of the original model. */
export async function separateDenseTracks(model, layout, deadline) {
  const scale = 4,
    travel = 7,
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
        axis = p.x === q.x ? 'x' : 'y';
      return {
        axis,
        k: variable((delta) => {
          p[axis] += delta;
          q[axis] += delta;
        }),
      };
    });
    const points = edge.points.map((p, i) =>
      ['x', 'y'].map((axis) => ({
        v: p[axis],
        k: rows.slice(Math.max(0, i - 1), i + 1).find((v) => v.axis === axis)?.k ?? 0,
      })),
    );
    for (const [side, p] of [
      ['from', points[0]],
      ['to', points.at(-1)],
    ]) {
      const box = nodes.get(edges.get(edge.id)[side]);
      for (let j = 0; j < 2; j++)
        if (p[j].k) {
          add(gap(box[j], p[j], 1));
          add(gap(p[j], box[j + 2], 1));
        }
    }
    const segments = rows.map(({ axis, k }, i) => {
      const p = points[i],
        q = points[i + 1],
        r = [minimum(p[0], q[0]), minimum(p[1], q[1]), maximum(p[0], q[0]), maximum(p[1], q[1])];
      const dim = Number(axis === 'x');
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
      r: rectangle({ v: label.x, k: x }, { v: label.y, k: y }, label.width, label.height),
    });
    const centre = [label.x + label.width / 2, label.y + label.height / 2];
    let nearest = null;
    for (const s of segments) {
      const dim = Number(s.axis === 'y'),
        side = centre[dim],
        along = centre[1 - dim],
        dist = Math.abs(s.r[dim].v - side),
        half = (dim ? label.height : label.width) / 2;
      if (along < s.r[1 - dim].v - 1 || along > s.r[3 - dim].v + 1 || dist > half + 6) continue;
      const score = Math.min(dist, Math.abs(dist - half - 5));
      if (!nearest || score < nearest.score) nearest = { score, anchor: dim ? y : x, run: s.k };
    }
    if (nearest) {
      add([nearest.anchor, nearest.run, 0]);
      add([nearest.run, nearest.anchor, 0]);
    }
  }
  for (const [i, s] of runs.entries()) {
    const e = edges.get(s.id);
    for (const [id, b] of nodes) if (id !== e.from && id !== e.to) separate(s.r, b, 0.35);
    for (const l of labels) if (l.id !== s.id) separate(s.r, l.r, 0.35);
    for (let j = 0; j < i; j++) if (s.id !== runs[j].id) separate(runs[j].r, s.r, 0.6);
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
    for (const s of runs) if (s !== h && s !== v) separate(mask, s.r, 0.15, true);
    for (const r of [...nodes.values(), ...headings, ...labels.map((l) => l.r)])
      separate(arch, r, 0.3, true);
    for (const [u, w] of crossPoints) {
      if (Math.abs(x.v - u.v) > 2 * travel + 21 || Math.abs(y.v - w.v) > 2 * travel + 21) continue;
      const horizontal = (g) => gap(minimum(u, x), maximum(u, x), g),
        vertical = (g) => gap(minimum(w, y), maximum(w, y), g);
      add(horizontal(20.3), vertical(16.3));
      add(horizontal(20.3), vertical(20.3), horizontal(12.3));
      add(horizontal(20.3), vertical(20.3), vertical(16.3));
    }
    crossPoints.push([x, y]);
  }
  if (impossible || Date.now() >= deadline) return false;
  solverApi ??= require('z3-solver').init();
  const { Context } = await solverApi,
    c = new Context('track'),
    solver = new c.Solver();
  const sym = (k) => (k ? 'x' + k : '0');
  const atom = ([i, j, k]) => '(>= (- ' + sym(j) + ' ' + sym(i) + ') ' + k + ')';
  const text = variables
    .slice(1)
    .map((_, i) => '(declare-const x' + (i + 1) + ' Int)')
    .concat(
      [...rules.values()].map(
        (r) => '(assert ' + (r.length === 1 ? atom(r[0]) : '(or ' + r.map(atom).join(' ') + ')') + ')',
      ),
    )
    .join('\n');
  solver.set('timeout', Math.max(1, deadline - Date.now()));
  solver.set('rlimit', 5000000);
  solver.fromString(text);
  if ((await solver.check()) !== 'sat' || Date.now() >= deadline) return false;
  const answer = solver.model();
  variables
    .slice(1)
    .forEach((apply, i) => apply(Number(answer.eval(c.Int.const(sym(i + 1)), true).value()) / scale));
  return true;
}
