import { activityGridPort } from './activity-grid-ports.mjs';
import { groupHeaderMetrics, typography } from './typography.mjs';
export function overlap(a, b, pad = 0) {
  return (
    a.x < b.x + b.width + pad &&
    a.x + a.width > b.x - pad &&
    a.y < b.y + b.height + pad &&
    a.y + a.height > b.y - pad
  );
}
const segment = (x, y, a, b) => ({
  x: Math.min(x, a),
  y: Math.min(y, b),
  width: Math.abs(a - x),
  height: Math.abs(b - y),
});
export function labelProfiles(m, tools) {
  const t = typography(m);
  return m.edges.map((e) => {
    const text = tools.edgeText(e, m),
      profiles = [];
    for (const w of [80, 120, 64, 190, 48]) {
      const lines = [];
      let line = '';
      for (const word of text.match(/[A-Za-z0-9_:/.-]+|[\s\S]/gu) ?? []) {
        if (line && tools.textWidth(line + word, t.edge) > w) {
          lines.push(line);
          line = word;
        } else line += word;
      }
      if (line) lines.push(line);
      const full = lines.join('\n');
      if (lines.length && !profiles.some((p) => p.text === full))
        profiles.push({
          text: full,
          width: Math.max(...lines.map((s) => tools.textWidth(s, t.edge))) + 8,
          height: lines.length * (t.edge + t.edgeGap) + 6,
          size: t.edge,
        });
    }
    return profiles;
  });
}
// Share identical label footprints across edges. Each edge references its own measured text profile.
class SharedLabelDocks {
  constructor(pool, budget) {
    this.pool = pool;
    this.budget = budget;
    this.chunks = [];
    this.length = 0;
  }
  add(index) {
    if (this.length % 4096 === 0) {
      if (this.budget.bytes + 16384 > 16 * 1024 * 1024) throw Error('GRID_DOCK_BUDGET');
      this.budget.bytes += 16384;
      this.chunks.push(new Uint32Array(4096));
    }
    this.chunks.at(-1)[this.length % 4096] = index;
    this.length++;
  }
  *[Symbol.iterator]() {
    for (let i = 0; i < this.length; i++) yield this.pool[this.chunks[i >>> 12][i & 4095]];
  }
}
function labelDockBox(X, Y, w, h, axis, side, offset) {
  const box = { x: X - w / 2, y: Y - h / 2, width: w, height: h };
  if (side) {
    if (axis === 0) {
      box.y = Y + (side === 1 ? 5 : -5 - h);
      box.x += offset * Math.max(0, w / 2 - 8);
    } else {
      box.x = X + (side === 1 ? 5 : -5 - w);
      box.y += offset * Math.max(0, h / 2 - 8);
    }
  }
  return box;
}
function flowGridPort(node, kind, direction, x, y) {
  if (kind !== 'start' && kind !== 'end')
    return activityGridPort(node, kind, direction, x, y);
  // A terminal has flat top/bottom segments and semicircular ends. The
  // endpoint must lie on the capsule itself, including on an oblique flank.
  const rx = node.width / 2, ry = node.height / 2;
  const cx = node.x + rx, cy = node.y + ry;
  const radius = Math.min(rx, ry), outward = direction < 2 ? 1 : -1;
  if (direction % 2 === 0 && Math.abs(y - cy) <= ry - 4) {
    const flank = Math.sqrt(Math.max(0, radius * radius - (y - cy) ** 2));
    return { x: cx + outward * (rx - radius + flank), y };
  }
  if (direction % 2 === 1 && Math.abs(x - cx) <= rx - radius - 4)
    return { x, y: cy + outward * ry };
  return null;
}
function buildRoutingBoard(m, l, pitch, tools, deadline) {
  const ox = 8,
    oy = 8,
    width = Math.floor((l.width - 8 - ox) / pitch) + 1,
    height = Math.floor((l.height - 8 - oy) / pitch) + 1,
    N = width * height;
  const dx = [1, 0, -1, 0],
    dy = [0, 1, 0, -1],
    delta = [1, width, -1, -width],
    x = (v) => ox + (v % width) * pitch,
    y = (v) => oy + Math.floor(v / width) * pitch;
  const header = groupHeaderMetrics(m);
  const headings = l.groups.map((g) => ({
    ...g,
    x: g.x + header.textX - 6,
    y: g.y + header.boundsTop - 6,
    width: tools.textWidth(m.groups.find((s) => s.id === g.id).label, header.font, 650) + 12,
    height: header.boundsHeight + 12,
  }));
  const obstacles = [...l.nodes, ...headings],
    hit = (box, rad, skip) => obstacles.some((b) => b !== skip && overlap(box, b, rad));
  const orthogonalObstacles = tools.sideDocks
    ? [
        ...l.nodes,
        ...l.groups.map((g) => {
          const label = m.groups.find((x) => x.id === g.id).label;
          return {
            x: g.x + 9,
            y: g.y + 4,
            width: 29 + [...label].reduce((k, c) => k + (c.codePointAt(0) > 127 ? 18 : 11), 0),
            height: 34,
          };
        }),
      ]
    : obstacles;
  const pathHit = (box, rad, skip) =>
    orthogonalObstacles.some((n) => n !== skip && overlap(box, n, rad));
  const next = new Int32Array(4 * N).fill(-1),
    bridges = new Uint8Array(N);
  for (let j = 0; j < height; j++)
    for (let i = 0; i < width; i++) {
      if (i === 0 && Date.now() > deadline) throw Error('GRID_BUILD_DEADLINE');
      const v = j * width + i,
        X = x(v),
        Y = y(v);
      bridges[v] =
        !pathHit({ x: X, y: Y, width: 0, height: 0 }, 14) &&
        !l.groups.some((g) => X > g.x - 10 && X < g.x + g.width + 10 && Y > g.y - 4 && Y < g.y + 54);
      for (let d = 0; d < 4; d++) {
        if (i + dx[d] < 0 || i + dx[d] >= width || j + dy[d] < 0 || j + dy[d] >= height) continue;
        const n = v + delta[d];
        if (!pathHit(segment(X, Y, x(n), y(n)), 3)) next[4 * v + d] = n;
      }
    }
  const ports = new Map(),
    nodeKinds = new Map(m.nodes.map((n) => [n.id, n.kind]));
  for (const node of l.nodes) {
    const ps = [];
    for (let d = 0; d < 4; d++) {
      const horizontal = d % 2 === 0,
        side = [node.x + node.width, node.y + node.height, node.x, node.y][d],
        normal = d < 2 ? 1 : -1,
        offset = horizontal ? ox : oy;
      const track =
        normal === 1 ? Math.ceil((side + 3 - offset) / pitch) : Math.floor((side - 3 - offset) / pitch);
      for (let tr = 0; tr < (horizontal ? height : width); tr++) {
        const i = horizontal ? track : tr,
          j = horizontal ? tr : track;
        if (i < 0 || i >= width || j < 0 || j >= height) continue;
        const v = i + j * width,
          X = x(v),
          Y = y(v),
          px = horizontal ? side : X,
          py = horizontal ? Y : side;
        if (tools.flowPorts && m.type === 'flowchart') {
          const native = flowGridPort(node, nodeKinds.get(node.id), d, X, Y);
          if (native && !pathHit(segment(X, Y, native.x, native.y), 3, node))
            ps.push({ v, d, ...native });
          continue;
        }
        if (tools.activityPorts) {
          const native = activityGridPort(node, nodeKinds.get(node.id), d, X, Y);
          if (native && !pathHit(segment(X, Y, native.x, native.y), 3, node))
            ps.push({ v, d, ...native });
          continue;
        }
        if (
          horizontal
            ? Y < node.y + 8 || Y > node.y + node.height - 8
            : X < node.x + 8 || X > node.x + node.width - 8
        )
          continue;
        if (!pathHit(segment(X, Y, px, py), 3, node)) ps.push({ v, d, x: px, y: py });
      }
    }
    ports.set(node.id, ps);
  }
  return { width, height, N, x, y, delta, next, bridges, ports, obstacles, hit };
}
export { buildRoutingBoard };
export function createRoutingGrid(m, l, pitch, profiles, tools, deadline) {
  const { width, height, N, x, y, delta, next, bridges, ports, hit } = buildRoutingBoard(
    m,
    l,
    pitch,
    tools,
    deadline,
  );
  const dockPool = [],
    sharedBudget = { bytes: 0 },
    indexedProfiles = new Map();
  const graphEdges = m.edges.map((e, idx) => ({
    id: e.id,
    from: ports.get(e.from),
    to: ports.get(e.to),
    profiles: profiles[idx],
    docks: tools.activityPorts ? new SharedLabelDocks(dockPool, sharedBudget) : [],
  }));
  for (const edge of graphEdges)
    if (tools.sideDocks) {
      const ports = [...edge.from, ...edge.to],
        pad = Math.max(8, Math.ceil((tools.terminalPressure ? 162 : 130) / pitch));
      const cols = ports.map((p) => p.v % width),
        rows = ports.map((p) => Math.floor(p.v / width));
      edge.window = {
        left: Math.min(...cols) - pad,
        right: Math.max(...cols) + pad,
        top: Math.min(...rows) - pad,
        bottom: Math.max(...rows) + pad,
      };
    }
  let cells = 0,
    allocatedDocks = 0;
  for (const edge of graphEdges)
    for (const [profile, rect] of edge.profiles.entries()) {
      const w = rect.width,
        h = rect.height;
      let cache;
      if (tools.activityPorts) {
        const key = profile + ':' + w + ':' + h;
        if (!indexedProfiles.has(key)) {
          if ((indexedProfiles.size + 1) * N * 18 * 4 > 64 * 1024 * 1024)
            throw Error('GRID_DOCK_BUDGET');
          indexedProfiles.set(key, new Int32Array(N * 18));
        }
        cache = indexedProfiles.get(key);
      }
      for (let v = 0; v < N; v++) {
        if (++cells % 4096 === 0 && Date.now() > deadline) throw Error('GRID_BUILD_DEADLINE');
        if (
          edge.window &&
          (v % width < edge.window.left ||
            v % width > edge.window.right ||
            Math.floor(v / width) < edge.window.top ||
            Math.floor(v / width) > edge.window.bottom)
        )
          continue;
        const X = x(v),
          Y = y(v);
        const place = (axis, side, offset) => {
          if (!side && offset) return;
          const code = v * 18 + axis * 9 + (offset + 1) * 3 + side + 1;
          if (cache) {
            const saved = cache[code];
            if (saved !== 0) {
              if (saved > 0) edge.docks.add(saved - 1);
              return;
            }
            cache[code] = -1;
          }
          const box = labelDockBox(X, Y, w, h, axis, side, offset);
          if (box.x < 6 || box.y < 6 || box.x + w > x(width - 1) || box.y + h > y(N - 1) || hit(box, 7))
            return;
          const steps = side ? 1 : Math.ceil(((axis ? h : w) / 2 + 6) / pitch);
          let a = v,
            b = v;
          for (let step = 0; step < steps && a >= 0 && b >= 0; step++) {
            a = next[4 * a + axis + 2];
            b = next[4 * b + axis];
          }
          if (a >= 0 && b >= 0) {
            if (tools.activityPorts) {
              if (dockPool.length >= 2000000) throw Error('GRID_DOCK_BUDGET');
              const index = dockPool.length;
              dockPool.push({ profile, center: v, axis, a, b, box });
              cache[code] = index + 1;
              edge.docks.add(index);
              return;
            }
            if (tools.sideDocks && allocatedDocks >= 2000000) throw Error('GRID_DOCK_BUDGET');
            allocatedDocks++;
            edge.docks.push({ profile, center: v, axis, a, b, box });
          }
        };
        for (let axis = 0; axis < 2; axis++)
          for (const offset of tools.terminalPressure || tools.activityPorts ? [-1, 0, 1] : [0])
            for (const side of tools.sideDocks ? [-1, 0, 1] : [0]) place(axis, side, offset);
      }
    }
  let portDemand;
  if (tools.terminalPressure) {
    portDemand = new Float64Array(N);
    for (const edge of graphEdges)
      for (const ports of [edge.from, edge.to]) {
        const local = new Float64Array(N);
        for (const port of ports)
          for (let dy = -3; dy <= 3; dy++)
            for (let dx = -3; dx <= 3; dx++) {
              const X = (port.v % width) + dx,
                Y = Math.floor(port.v / width) + dy;
              if (X < 0 || X >= width || Y < 0 || Y >= height) continue;
              const v = Y * width + X;
              local[v] = Math.max(local[v], 1 / (1 + 0.5 * (Math.abs(dx) + Math.abs(dy))));
            }
        for (let i = 0; i < N; i++) portDemand[i] += local[i];
      }
  }
  return { width, height, N, x, y, delta, pitch, next, bridges, edges: graphEdges, portDemand };
}
export class MinHeap {
  constructor() {
    this.data = [];
  }
  push(cost, id) {
    const item = { cost, id },
      a = this.data;
    let at = a.length;
    a.push(item);
    while (at > 0) {
      const parent = (at - 1) >> 1,
        other = a[parent];
      if (other.cost < cost || (other.cost === cost && other.id <= id)) break;
      a[at] = other;
      at = parent;
    }
    a[at] = item;
  }
  pop() {
    const a = this.data;
    if (!a.length) return null;
    const first = a[0],
      last = a.pop();
    if (!a.length) return first;
    let at = 0;
    while (true) {
      let i = at * 2 + 1;
      if (i >= a.length) break;
      const j = i + 1;
      if (j < a.length && (a[j].cost < a[i].cost || (a[j].cost === a[i].cost && a[j].id < a[i].id)))
        i = j;
      if (a[i].cost > last.cost || (a[i].cost === last.cost && a[i].id >= last.id)) break;
      a[at] = a[i];
      at = i;
    }
    a[at] = last;
    return first;
  }
}
