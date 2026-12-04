import { AvoidLib } from 'libavoid-js';
import { createHash } from 'node:crypto';
const started = Date.now(),
  usageBefore = process.resourceUsage();
let data = '';
for await (const x of process.stdin) {
  data += x;
  if (data.length > 8000000) throw Error('USECASE_NATIVE_INPUT_LIMIT');
}
const input = JSON.parse(data),
  m = input.model,
  l = structuredClone(input.geometry);
if (
  m?.type !== 'usecase' ||
  m.composition?.crossings !== 'bridge' ||
  !Array.isArray(m.nodes) ||
  !Array.isArray(m.edges) ||
  m.nodes.length > 64 ||
  m.edges.length > 160 ||
  m.groups.length !== 1 ||
  !Number.isFinite(l.width) ||
  !Number.isFinite(l.height)
)
  throw Error('USECASE_NATIVE_INPUT');
const exact = (a, b) =>
  a.length === b.length &&
  new Set(a).size === a.length &&
  [...a].sort().every((v, i) => v === [...b].sort()[i]);
if (
  !exact(
    m.nodes.map((n) => n.id),
    l.nodes.map((n) => n.id),
  ) ||
  !exact(
    m.groups.map((n) => n.id),
    l.groups.map((n) => n.id),
  ) ||
  l.edges.length ||
  !Array.isArray(input.headers)
)
  throw Error('USECASE_NATIVE_SOURCE_COVERAGE');
let router, result;
try {
  await AvoidLib.load();
  const A = AvoidLib.getInstance();
  router = new A.Router(A.RouterFlag.OrthogonalRouting);
  for (const [k, v] of Object.entries({
    shapeBufferDistance: 14,
    idealNudgingDistance: 21,
    crossingPenalty: 10000,
    fixedSharedPathPenalty: 15000,
    segmentPenalty: 10,
  }))
    router.setRoutingParameter(A.RoutingParameter[k], v);
  for (const k of [
    'nudgeOrthogonalSegmentsConnectedToShapes',
    'penaliseOrthogonalSharedPathsAtConnEnds',
    'nudgeOrthogonalTouchingColinearSegments',
    'nudgeSharedPathsWithCommonEndPoint',
  ])
    router.setRoutingOption(A.RoutingOption[k], true);
  const nodes = new Map(l.nodes.map((n) => [n.id, n])),
    source = new Map(m.nodes.map((n) => [n.id, n])),
    shapes = new Map();
  for (const n of l.nodes) {
    if (
      ![n.x, n.y, n.width, n.height].every(Number.isFinite) ||
      n.width <= 0 ||
      n.height <= 0 ||
      (n.height < 80 && source.get(n.id).kind === 'actor')
    )
      throw Error('USECASE_NATIVE_GLYPH');
    const s = router.addShape({ x: n.x, y: n.y, width: n.width, height: n.height });
    shapes.set(n.id, s);
    if (source.get(n.id).kind === 'actor') {
      const sys = l.groups[0];
      const deg = m.edges.filter((e) => e.from === n.id || e.to === n.id).length;
      const sides =
        n.x + n.width <= sys.x + 4
          ? ['Right']
          : n.x >= sys.x + sys.width - 4
            ? ['Left']
            : ['Left', 'Right'];
      const perSide = sides.length === 1 ? Math.max(12, deg + 4) : Math.max(10, Math.ceil(deg / 2) + 4);
      const baseOffsets = [42, 54, 34, 64, 74, 48, 59, 69, 79, 38, 51, 62, 72, 77, 36, 45, 56, 67];
      const offsets =
        perSide <= baseOffsets.length
          ? baseOffsets.slice(0, perSide)
          : [...baseOffsets, ...Array.from({ length: perSide - baseOffsets.length }, (_, i) => 35 + (44 * i) / Math.max(1, perSide - baseOffsets.length))];
      for (const off of offsets)
        for (const side of sides) {
          const pin = s.addPin({
            classId: 1,
            x: side === 'Left' ? 0 : 1,
            y: off / n.height,
            directions: A.ConnDirFlag['ConnDir' + side],
          });
          pin.setExclusive(true);
        }
    } else
      for (const f of [0.5, 0.25, 0.75, 0.125, 0.375, 0.625, 0.875])
        for (const side of ['Left', 'Right', 'Up', 'Down']) {
          const vertical = side === 'Left' || side === 'Right',
            pin = s.addPin({
              classId: 1,
              x: vertical ? (side === 'Left' ? 0 : 1) : f,
              y: vertical ? f : side === 'Up' ? 0 : 1,
              directions: A.ConnDirFlag['ConnDir' + side],
            });
          pin.setExclusive(true);
        }
  }
  for (const r of input.headers) {
    if (![r.x, r.y, r.width, r.height].every(Number.isFinite) || r.width <= 0 || r.height <= 0)
      throw Error('USECASE_NATIVE_HEADER');
    router.addShape(r);
  }
  for (const wall of [
    { x: -1000, y: -1000, width: l.width + 2000, height: 1004 },
    { x: -1000, y: l.height - 4, width: l.width + 2000, height: 1000 },
    { x: -1000, y: -1000, width: 1004, height: l.height + 2000 },
    { x: l.width - 4, y: -1000, width: 1000, height: l.height + 2000 },
  ])
    router.addShape(wall);
  const conns = m.edges.map((e) => {
    if (!shapes.has(e.from) || !shapes.has(e.to)) throw Error('USECASE_NATIVE_ENDPOINT');
    return router.addConnector(
      { shape: shapes.get(e.from), pin: 1 },
      { shape: shapes.get(e.to), pin: 1 },
    );
  });
  const nativeStarted = Date.now();
  router.processTransaction();
  l.edges = conns.map((c, i) => ({
    id: m.edges[i].id,
    points: c.displayRoute().map((p) => ({ x: p.x, y: p.y })),
    labels: [],
  }));
  if (
    l.edges.some(
      (e) =>
        e.points.length < 2 ||
        e.points.length > 256 ||
        e.points.some((p) => ![p.x, p.y].every(Number.isFinite)),
    )
  )
    throw Error('USECASE_NATIVE_ROUTE_BOUND');
  // Source-linked endpoints remain true actor strokes; layered bends stay OUTSIDE caption boxes.
  const fan = new Map();
  for (const e of l.edges) {
    const owner = m.edges.find((v) => v.id === e.id);
    for (const [id, atStart] of [
      [owner.from, true],
      [owner.to, false],
    ]) {
      if (source.get(id).kind !== 'actor') continue;
      const n = nodes.get(id),
        pts = atStart ? e.points : [...e.points].reverse(),
        old = pts[0],
        cx = m.composition.direction === 'DOWN' ? n.x + n.width - 32 : n.x + n.width / 2,
        sign = Math.sign(old.x - cx);
      if (!sign) throw Error('USECASE_ACTOR_PORT_SIDE');
      if (!fan.has(id)) fan.set(id, new Map());
      if (!fan.get(id).has(sign)) fan.get(id).set(sign, []);
      fan.get(id).get(sign).push({ n, pts, old, cx, sign, e, atStart });
    }
  }
  let actorFanEndpoints = 0;
  for (const sides of fan.values())
    for (const list of sides.values()) {
      list.sort((a, b) => a.old.y - b.old.y);
      const slope = 46 / Math.max(1, list.length - 1);
      for (const [i, row] of list.entries()) {
        const off = row.old.y - row.n.y,
          k = Math.min(6, slope),
          lower = 34 + k * i,
          upper = 80 - k * (list.length - 1 - i);
        row.offset = Math.min(upper, Math.max(lower, off));
        if (i) row.offset = Math.max(row.offset, list[i - 1].offset + k);
        row.dst = {
          x: row.cx + (row.offset > 60 ? (row.sign * 18 * (row.offset - 60)) / 22 : 0),
          y: row.n.y + row.offset,
        };
      }
      const earlier = new Map(list.map((v) => [v, []]));
      for (const [i, a] of list.entries())
        for (const b of list.slice(i + 1)) {
          if (a.dst.y > b.old.y - 0.01) earlier.get(a).push(b);
          if (a.old.y > b.dst.y - 0.01) earlier.get(b).push(a);
        }
      const order = [],
        pending = new Set(list);
      while (pending.size) {
        const row = [...pending].find((v) => earlier.get(v).every((d) => !pending.has(d)));
        if (!row) throw Error('USECASE_ACTOR_UNORDERED_FAN');
        order.push(row);
        pending.delete(row);
      }
      const room = Math.min(24, ...order.map((v) => Math.abs(v.pts[1].x - v.old.x) - 1));
      if (!Number.isFinite(room) || room < 0) throw Error('USECASE_ACTOR_NO_EXTERNAL_FAN_ROOM');
      for (const [k, row] of order.entries()) {
        const { dst, old, cx, sign, pts, e, atStart } = row,
          outer = Math.abs(old.x - cx),
          bx =
            cx +
            sign * (outer + 0.5 + (Math.max(0, room - 1) * (list.length - k - 0.5)) / list.length),
          points = [dst, { x: bx, y: dst.y }, { x: bx, y: old.y }, ...pts.slice(1)];
        e.points = atStart ? points : points.reverse();
        actorFanEndpoints++;
      }
    }
  result = {
    ok: true,
    layout: l,
    ledger: {
      nativeStarted,
      elapsedMs: Date.now() - started,
      nativeMs: Date.now() - nativeStarted,
      actorFanEndpoints,
      sourceNodes: m.nodes.length,
      sourceEdges: m.edges.length,
      sourceGroups: m.groups.length,
      nativeExpanded: 'unavailable, not zero and not an A* resource equivalence claim',
      memory: process.memoryUsage(),
      resourceUsageBefore: usageBefore,
      resourceUsageAfter: process.resourceUsage(),
    },
  };
} finally {
  router?.delete();
}
result.inputSha256 = createHash('sha256').update(data).digest('hex');
process.stdout.write(JSON.stringify(result));
