import { sourceRandom } from "./dense-er-random.mjs";
import { groupHeaderMetrics } from "./typography.mjs";

const rect = (r, p = 0) => [
  r.x - p,
  r.y - p,
  r.x + r.width + p,
  r.y + r.height + p,
];
const inflate = (b, p) => [b[0] - p, b[1] - p, b[2] + p, b[3] + p];
const overlap = (a, b) =>
  a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];
const bounds = (p, q) => [
  Math.min(p.x, q.x),
  Math.min(p.y, q.y),
  Math.max(p.x, q.x),
  Math.max(p.y, q.y),
];
const segments = (pts) => pts.slice(1).map((p, i) => bounds(pts[i], p));

/** Move the interior run that most completely shadows the entry face of either endpoint. */
export function freeExteriorPort(l, e, delta) {
  let best,
    score = 0;
  for (const id of [e.from, e.to]) {
    const n = l.nodes.find((x) => x.id === id),
      sign = n.x + n.width / 2 > l.width / 2 ? 1 : -1,
      side = n.x + (sign === 1 ? n.width : 0);
    for (const edge of l.edges)
      for (let i = 1; i < edge.points.length - 2; i++) {
        const p = edge.points[i],
          q = edge.points[i + 1];
        if (p.x !== q.x) continue;
        const d = (p.x - side) * sign;
        if (d < 0 || d > 12) continue;
        const span = Math.max(
          0,
          Math.min(n.y + n.height, Math.max(p.y, q.y)) -
            Math.max(n.y, Math.min(p.y, q.y)),
        );
        const value = span * (13 - d);
        if (
          value > score &&
          p.x + delta * sign >= 3 &&
          p.x + delta * sign <= l.width - 3
        ) {
          score = value;
          best = { p, q, sign };
        }
      }
  }
  if (!best) return false;
  best.p.x += delta * best.sign;
  best.q.x += delta * best.sign;
  return true;
}

export function* exteriorRoutes(m, l, e, faces, tools, search) {
  const nodes = new Map(l.nodes.map((n) => [n.id, n])),
    headers = groupHeaderMetrics(m);
  const obstacles = [
    ...l.nodes.map((n) => [n.id, rect(n, 3)]),
    ...l.groups.map((g) => [
      null,
      rect(
        {
          x: g.x + 9,
          y: g.y + 4,
          width: tools.textWidth(g.label, headers.font, 650) + 22,
          height: 34,
        },
        3,
      ),
    ]),
    ...l.edges.flatMap((r) => r.labels.map((b) => [null, rect(b, 4)])),
  ];
  const wires = l.edges.flatMap((edge) =>
    segments(edge.points).map((s) => [edge.id, s]),
  );
  const bridges = l.bridges.map((b) => [b.x - 11, b.y - 13, b.x + 11, b.y + 6]);
  function makeStubs(id) {
    const n = nodes.get(id),
      sign = n.x + n.width / 2 > l.width / 2 ? 1 : -1,
      port = n.x + (sign > 0 ? n.width : 0),
      result = [];
    for (let offset = 5; offset < 190; offset += 3)
      for (
        let y = Math.ceil(n.y + 9);
        y < Math.floor(n.y + n.height - 8);
        y += 4
      ) {
        const x = port + offset * sign,
          s = bounds({ x: port, y }, { x, y });
        if (
          x >= 4 &&
          x <= l.width - 4 &&
          !obstacles.some(([key, b]) => key !== id && overlap(s, b)) &&
          !wires.some(([, b]) => b[1] === b[3] && overlap(s, inflate(b, 1)))
        )
          result.push({ x, y });
      }
    return { port, result };
  }
  function placeLabel(parts) {
    const length = (b) => b[2] - b[0] + b[3] - b[1];
    for (const s of [...parts].sort((a, b) => length(b) - length(a))) {
      const h = s[3] === s[1],
        lo = s[h ? 0 : 1],
        hi = s[h ? 2 : 3];
      for (const face of faces)
        for (let t = Math.ceil(lo / 5) * 5; t < Math.floor(hi - 3); t += 5) {
          const half = (h ? face.height : face.width) / 2;
          for (const gap of [-3 - half * 2, 3, -half]) {
            const x = h ? t - face.width / 2 : s[0] + gap,
              y = h ? s[1] + gap : t - face.height / 2;
            if (
              x < 4 ||
              y < 5 ||
              x + face.width > l.width - 4 ||
              y + face.height > l.height - 4
            )
              continue;
            const label = { ...face, x, y },
              b = rect(label),
              pad = inflate(b, 3),
              safe = inflate(b, 5);
            if (
              !obstacles.some(([, r]) => overlap(pad, r)) &&
              !wires.some(([, r]) => overlap(safe, r)) &&
              !bridges.some((r) => overlap(pad, r))
            )
              return label;
          }
        }
    }
  }
  const src = makeStubs(e.from),
    dst = makeStubs(e.to);
  if (!src.result.length || !dst.result.length) return;
  const h = l.height,
    rails = [
      5,
      8,
      12,
      16,
      20,
      h - 4,
      h - 7,
      h - 10,
      h - 14,
      h - 18,
      h - 23,
      h - 29,
    ],
    rng = sourceRandom(61);
  // Both sides stay anchored on their original contours. The full local polish checks every candidate again.
  search.routeCalls++;
  const paddedWires = wires.map(([id, b]) => [id, b, inflate(b, 0.3)]);
  for (
    let trial = 0;
    trial < 6000 && search.expanded < 4000000 && Date.now() < search.deadline;
    trial++
  ) {
    search.expanded++;
    search.exteriorTrials++;
    const a = src.result[rng.below(src.result.length)],
      b = dst.result[rng.below(dst.result.length)],
      y = rails[rng.below(rails.length)];
    const points = [
      { x: src.port, y: a.y },
      a,
      { x: a.x, y },
      { x: b.x, y },
      b,
      { x: dst.port, y: b.y },
    ];
    if (
      points.some(
        (p, i) => i && p.x === points[i - 1].x && p.y === points[i - 1].y,
      )
    )
      continue;
    const parts = segments(points);
    if (
      parts.some((s, i) =>
        obstacles.some(
          ([id, bb]) =>
            !(
              (i === 0 && id === e.from) ||
              (i === parts.length - 1 && id === e.to)
            ) && overlap(s, bb),
        ),
      ) ||
      bridges.some((bb) => parts.some((s) => overlap(s, bb)))
    )
      continue;
    const conflicting = new Set(),
      cross = [];
    for (const s of parts)
      for (const [id, v, envelope] of paddedWires) {
        if (!overlap(s, envelope)) continue;
        if ((s[0] === s[2]) === (v[0] === v[2])) {
          conflicting.add(id);
          continue;
        }
        const [horizontal, vertical] = s[0] === s[2] ? [v, s] : [s, v],
          x = vertical[0],
          y = horizontal[1];
        if (
          Math.min(
            x - horizontal[0],
            horizontal[2] - x,
            y - vertical[1],
            vertical[3] - y,
          ) < 9
        )
          conflicting.add(id);
        const mask = [x - 9, y - 11, x + 9, y + 3];
        cross.push([mask, id]);
        if (
          wires.some(([tag, other]) => tag !== id && overlap(mask, other)) ||
          obstacles.some(([, r]) => overlap(mask, r)) ||
          bridges.some((r) => overlap(inflate(mask, 2), r))
        )
          conflicting.add(id);
      }
    for (let i = 0; i < cross.length; i++)
      for (let j = 0; j < i; j++)
        if (
          !conflicting.has(cross[i][1]) &&
          !conflicting.has(cross[j][1]) &&
          overlap(inflate(cross[i][0], 4), cross[j][0])
        )
          conflicting.add(cross[i][1]);
    if (conflicting.size > 2) continue;
    const label = placeLabel(parts);
    if (label) yield { id: e.id, points, labels: [label] };
  }
}
