import { calendarDay } from "./model.mjs";
import { orderCalendarGroups } from "./calendar-order.mjs";
export function calendarGeometry(m, { width, height, origin, indexWidth }) {
  const chartWidth = width - indexWidth,
    days = m.nodes.map((n) => [calendarDay(n.start), calendarDay(n.end) + 1]),
    first = Math.min(...days.map((r) => r[0])),
    last = Math.max(...days.map((r) => r[1])),
    unit = Math.floor((chartWidth - origin - 32) / (last - first));
  const labelLeft = origin - 80;
  if (
    ![chartWidth, height, origin, labelLeft, unit].every(Number.isFinite) ||
    chartWidth <= 64 ||
    chartWidth > 1920 ||
    height <= 70 ||
    height > 1080 ||
    labelLeft < 0 ||
    labelLeft >= chartWidth ||
    unit < 16 ||
    days.some(([start, finish]) => finish <= start)
  )
    return null;
  const ranges = days.map(([s, f]) => ({ start: s - first, end: f - first })),
    maps = new Map(m.nodes.map((n, i) => [n.id, i])),
    arrivals = m.nodes.map(() => []),
    departures = m.nodes.map(() => []);
  for (const e of m.edges) {
    departures[maps.get(e.from)].push(e);
    arrivals[maps.get(e.to)].push(e);
  }
  // Keep every arrow on the true flat 30px task face and clear of its neighbors.
  if ([...arrivals, ...departures].some((side) => (side.length - 1) * 6.8 > 28))
    return null;
  const order = orderCalendarGroups(m, ranges, unit),
    nodes = [],
    groups = [],
    byId = new Map();
  let y = 34;
  for (const lanes of order) {
    const group = m.nodes[lanes[0][0]].group,
      top = y;
    y += 16;
    for (const lane of lanes) {
      const touched = new Set();
      for (const i of lane) {
        const n = m.nodes[i],
          r = ranges[i],
          bar = {
            id: n.id,
            x: origin + r.start * unit,
            width: (r.end - r.start) * unit,
            y,
            height: 30,
          };
        nodes.push(bar);
        byId.set(n.id, bar);
        for (const e of [...arrivals[i], ...departures[i]]) {
          const a = maps.get(e.from),
            b = maps.get(e.to);
          if (
            m.nodes[a].group === m.nodes[b].group &&
            ranges[a].end === ranges[b].start
          )
            touched.add(e.id);
        }
      }
      y += 30 + 5 + Math.min(10, 3 * touched.size);
    }
    const boxes = lanes.flatMap((lane) =>
        lane.map((i) => byId.get(m.nodes[i].id)),
      ),
      x = Math.max(4, Math.min(...boxes.map((r) => r.x)) - 87);
    groups.push({
      id: group,
      x,
      y: top,
      width: Math.max(...boxes.map((r) => r.x + r.width)) + 6 - x,
      height: y - top,
    });
    y += 6;
  }
  if (y - 6 > height) return null;
  const ports = m.edges.map((e) =>
    [true, false].flatMap((from) => {
      const field = from ? "from" : "to",
        other = from ? "to" : "from",
        i = maps.get(e[field]),
        r = byId.get(e[field]);
      const sorted = [...(from ? departures : arrivals)[i]].sort((a, b) => {
        const p = byId.get(a[other]),
          q = byId.get(b[other]);
        return (
          p.y - q.y || p.x - q.x || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
        );
      });
      return [
        r.x + (from ? r.width : 0),
        r.y + 15 + (sorted.indexOf(e) - (sorted.length - 1) / 2) * 6.8,
      ];
    }),
  );
  const board =
    [
      [
        chartWidth,
        height,
        m.nodes.length,
        groups.length,
        m.edges.length,
        labelLeft,
      ],
      ...m.nodes.map((n) => {
        const r = byId.get(n.id);
        return [r.x, r.y, r.width, r.height];
      }),
      ...groups.map((g) => [g.x, g.y, g.width, Math.min(42, g.height)]),
      ...m.edges.map((e, i) => [maps.get(e.from), maps.get(e.to), ...ports[i]]),
    ]
      .map((r) => r.join(" "))
      .join("\n") + "\n";
  return { nodes, groups, width: chartWidth, height, unit, first, last, board };
}
