import { overlap, MinHeap } from './panel-routing-grid.mjs';
import { MT19937 } from './usecase-perimeter-random.mjs';
const opposite = (d) => (d + 2) % 4;
function shape(grid, a, b) {
  const x = grid.x(a),
    y = grid.y(a),
    X = grid.x(b),
    Y = grid.y(b);
  return { x: Math.min(x, X), y: Math.min(y, Y), width: Math.abs(x - X), height: Math.abs(y - Y) };
}
function bridgeBox(g, v) {
  return { x: g.x(v) - 10, y: g.y(v) - 12, width: 20, height: 15 };
}
function neighborsOfBox(g, box, visit) {
  const pad = 6,
    P = g.pitch,
    ox = g.x(0),
    oy = g.y(0);
  const x0 = Math.max(0, Math.floor((box.x - ox - pad) / P) - 1),
    x1 = Math.min(g.width - 1, Math.ceil((box.x + box.width - ox + pad) / P) + 1),
    y0 = Math.max(0, Math.floor((box.y - oy - pad) / P) - 1),
    y1 = Math.min(g.height - 1, Math.ceil((box.y + box.height - oy + pad) / P) + 1);
  for (let j = y0; j <= y1; j++)
    for (let i = x0; i <= x1; i++) if (visit(j * g.width + i) === true) return true;
  return false;
}
function occupancy(g) {
  const mask = new Uint8Array(g.N),
    straight = new Int8Array(g.N).fill(-1),
    mayCross = g.bridges.slice(),
    block = new Uint8Array(g.N),
    blockArm = new Uint8Array(g.N),
    boxes = [];
  const walk = (v, inDir, out) => {
    if (opposite(inDir) === out) return false;
    const used = mask[v],
      arms = (1 << opposite(inDir)) | (1 << out);
    return (
      !(used & arms) &&
      (!used || (mayCross[v] && straight[v] >= 0 && straight[v] !== inDir % 2 && inDir === out))
    );
  };
  // Query the same open, padded rectangles against the four kinds of painted grid elements.
  // Each table is a summed-area table of occupied grid positions in the current routing state.
  const stride = g.width + 1,
    area = stride * (g.height + 1);
  const fields = Array.from({ length: 4 }, () => new Uint32Array(area));
  let fieldsValid = false;
  function updateFields() {
    for (let j = 0; j < g.height; j++) {
      const counts = [0, 0, 0, 0];
      for (let i = 0; i < g.width; i++) {
        const v = j * g.width + i,
          at = (j + 1) * stride + i + 1,
          m = mask[v];
        counts[0] += m ? 1 : 0;
        counts[1] += m === 15 ? 1 : 0;
        counts[2] += i + 1 < g.width && (m & 1 || mask[v + 1] & 4) ? 1 : 0;
        counts[3] += j + 1 < g.height && (m & 2 || mask[v + g.width] & 8) ? 1 : 0;
        for (let k = 0; k < 4; k++) fields[k][at] = fields[k][at - stride] + counts[k];
      }
    }
    fieldsValid = true;
  }
  function occupied(k, left, top, right, bottom) {
    const x0 = Math.max(0, Math.floor((left - g.x(0)) / g.pitch) + 1),
      x1 = Math.min(g.width, Math.ceil((right - g.x(0)) / g.pitch));
    const y0 = Math.max(0, Math.floor((top - g.y(0)) / g.pitch) + 1),
      y1 = Math.min(g.height, Math.ceil((bottom - g.y(0)) / g.pitch));
    if (x0 >= x1 || y0 >= y1) return false;
    const f = fields[k];
    return f[y1 * stride + x1] - f[y0 * stride + x1] - f[y1 * stride + x0] + f[y0 * stride + x0] > 0;
  }
  function blockedLabel(r) {
    if (boxes.some((b) => overlap(r, b, 8))) return true;
    if (!fieldsValid) updateFields();
    const x = r.x,
      y = r.y,
      X = x + r.width,
      Y = y + r.height;
    return (
      occupied(0, x - 6, y - 6, X + 6, Y + 6) ||
      occupied(1, x - 12, y - 5, X + 12, Y + 14) ||
      occupied(2, x - 6 - g.pitch, y - 6, X + 6, Y + 6) ||
      occupied(3, x - 6, y - 6 - g.pitch, X + 6, Y + 6)
    );
  }
  function reserveBox(r) {
    boxes.push(r);
    neighborsOfBox(g, r, (v) => {
      if (overlap(bridgeBox(g, v), r, 2)) mayCross[v] = 0;
      if (overlap(shape(g, v, v), r, 6)) block[v] = 1;
      for (let d = 0; d < 4; d++) {
        const n = g.next[v * 4 + d];
        if (n >= 0 && overlap(shape(g, v, n), r, 6)) blockArm[v] |= 1 << d;
      }
      return false;
    });
  }
  const conflict = (v, u) => {
    const dx = Math.abs(g.x(v) - g.x(u)),
      dy = Math.abs(g.y(v) - g.y(u));
    return Math.hypot(dx, dy) < 20 || (dx < 20 && dy < 16);
  };
  function reserveRoute(r, e) {
    fieldsValid = false;
    const a = r.vs;
    for (let i = 0; i < a.length; i++) {
      const v = a[i],
        inDir = i === 0 ? e.from[r.from].d : g.delta.indexOf(v - a[i - 1]),
        out = i === a.length - 1 ? opposite(e.to[r.to].d) : g.delta.indexOf(a[i + 1] - v);
      if (mask[v])
        for (let dx = -2; dx <= 2; dx++)
          for (let dy = -2; dy <= 2; dy++) {
            const X = (v % g.width) + dx,
              Y = Math.floor(v / g.width) + dy;
            if (X < 0 || X >= g.width || Y < 0 || Y >= g.height) continue;
            const u = Y * g.width + X;
            if (conflict(v, u)) mayCross[u] = 0;
          }
      straight[v] = !mask[v] && inDir === out && i && i < a.length - 1 ? out % 2 : -1;
      mask[v] |= (1 << opposite(inDir)) | (1 << out);
    }
    reserveBox(r.dock.box);
  }
  return { mask, block, blockArm, walk, blockedLabel, reserveRoute, conflict };
}
// Preserve the small terminal-congestion cost even when two long paths have the same rounded sum.
// At the bounded positive grid costs, split products and a compensated sum retain the low bits.
function addTerminalCost(base, demand) {
  if (!demand) return base;
  const scale = 0.23,
    split = 134217729,
    a = split * demand,
    b = split * scale;
  const ah = a - (a - demand),
    al = demand - ah,
    bh = b - (b - scale),
    bl = scale - bh,
    product = demand * scale;
  const residual = ah * bh - product + ah * bl + al * bh + al * bl;
  const sum = base + product,
    carry = base >= product ? base - sum + product : product - sum + base;
  return sum + (carry + residual);
}
function dijkstra(g, ports, state, ledger, inside, portCost) {
  const phaseStart = ledger.expanded;
  const n = 4 * g.N,
    dist = new Float64Array(n).fill(Infinity),
    prev = new Int32Array(n).fill(-3),
    start = new Int32Array(n).fill(-1),
    heap = new MinHeap();
  for (const [i, p] of ports.entries()) {
    if (state.mask[p.v] || state.block[p.v]) continue;
    const s = p.v * 4 + p.d;
    dist[s] = 0;
    prev[s] = -1;
    start[s] = i;
    heap.push(0, s);
  }
  for (let item; (item = heap.pop()); ) {
    const { cost, id } = item;
    if (dist[id] !== cost) continue;
    if (
      ledger.expanded >= ledger.maxExpanded ||
      ledger.expanded - phaseStart >= 300000 ||
      (ledger.expanded % 2048 === 0 && Date.now() >= ledger.deadline)
    )
      throw Error('GRID_SEARCH_LIMIT');
    ledger.expanded++;
    const v = id >> 2,
      inDir = id % 4;
    for (let d = 0; d < 4; d++) {
      if (!state.walk(v, inDir, d) || state.blockArm[v] & (1 << d)) continue;
      const u = g.next[v * 4 + d];
      if (
        u < 0 ||
        (inside && !inside(u)) ||
        (g.pitch < 20 && state.mask[v] && state.mask[u]) ||
        state.block[u] ||
        state.mask[u] & (1 << opposite(d))
      )
        continue;
      const s = u * 4 + d,
        fixedCost = cost + 1 + (inDir === d ? 0 : 2.4) + (state.mask[v] ? 7 : 0);
      const nextCost = portCost ? addTerminalCost(fixedCost, portCost[u]) : fixedCost;
      if (nextCost >= dist[s]) continue;
      dist[s] = nextCost;
      prev[s] = id;
      start[s] = start[id];
      heap.push(nextCost, s);
    }
  }
  return { dist, prev, start };
}
function oneRoute(g, e, state, rng, ledger) {
  let inside;
  if (ledger.sideDocks) {
    if (!e.from.length || !e.to.length || !e.profiles.length) return null;
    const { left, right, top, bottom } = e.window;
    inside = (v) =>
      v % g.width >= left &&
      v % g.width <= right &&
      Math.floor(v / g.width) >= top &&
      Math.floor(v / g.width) <= bottom;
  }
  let portCost;
  if (g.portDemand) {
    portCost = g.portDemand.slice();
    for (const p of [...e.from, ...e.to])
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const x = (p.v % g.width) + dx,
            y = Math.floor(p.v / g.width) + dy;
          if (x >= 0 && x < g.width && y >= 0 && y < g.height) portCost[y * g.width + x] = 0;
        }
  }
  const S = dijkstra(g, e.from, state, ledger, inside, portCost),
    T = dijkstra(g, e.to, state, ledger, inside, portCost),
    options = [];
  let inspected = 0;
  for (const k of e.docks) {
    if (++inspected % 1024 === 0 && Date.now() >= ledger.deadline) throw Error('GRID_SEARCH_LIMIT');
    if (
      (inside && !inside(k.center)) ||
      state.block[k.a] ||
      state.block[k.b] ||
      state.block[k.center] ||
      state.mask[k.a] ||
      state.mask[k.b] ||
      state.blockedLabel(k.box)
    )
      continue;
    if (ledger.sideDocks) {
      let clear = true;
      for (let v = k.a; v !== k.b; v += g.delta[k.axis])
        if (
          state.block[v] ||
          state.blockArm[v] & (1 << k.axis) ||
          state.mask[v] ||
          state.mask[v + g.delta[k.axis]]
        ) {
          clear = false;
          break;
        }
      if (!clear) continue;
    }
    for (let sign = 0; sign < 2; sign++) {
      const d = k.axis + 2 * sign,
        a = sign ? k.b : k.a,
        b = sign ? k.a : k.b;
      let ss = -1,
        st = -1,
        ds = Infinity,
        dt = Infinity;
      for (let dir = 0; dir < 4; dir++) {
        const s = 4 * a + dir,
          t = 4 * b + dir,
          as = S.dist[s] + (dir === d ? 0 : 2.4),
          at = T.dist[t] + (dir === opposite(d) ? 0 : 2.4);
        if (state.walk(a, dir, d) && as < ds) {
          ss = s;
          ds = as;
        }
        if (state.walk(b, dir, opposite(d)) && at < dt) {
          st = t;
          dt = at;
        }
      }
      if (options.length >= 2048) {
        options.sort((a, b) => a.cost - b.cost);
        options.length = 200;
      }
      if (ss >= 0 && st >= 0)
        options.push({
          cost:
            ds +
            dt +
            Math.abs((b - a) / g.delta[d]) +
            k.box.width * k.box.height * 0.00011 +
            (rng.uint() % 100) * 0.0005,
          k,
          ss,
          st,
          d,
        });
    }
  }
  options.sort((a, b) => a.cost - b.cost);
  for (const z of options.slice(0, 200)) {
    const { k, ss, st, d } = z,
      a = ss >> 2,
      b = st >> 2,
      vs = [];
    for (let s = ss; s !== -1; s = S.prev[s]) vs.push(s >> 2);
    vs.reverse();
    if (vs.slice(1).some((v, i) => overlap(shape(g, vs[i], v), k.box, 4))) continue;
    for (let u = a; u !== b; ) {
      u += g.delta[d];
      vs.push(u);
    }
    let valid = true;
    for (let s = st; T.prev[s] !== -1; ) {
      const old = s;
      s = T.prev[s];
      if (overlap(shape(g, old >> 2, s >> 2), k.box, 4)) {
        valid = false;
        break;
      }
      vs.push(s >> 2);
    }
    if (!valid || new Set(vs).size !== vs.length) continue;
    const crosses = vs.filter((v) => state.mask[v]);
    if (
      crosses.some(
        (v, i) =>
          overlap(bridgeBox(g, v), k.box, 2) || crosses.slice(0, i).some((u) => state.conflict(v, u)),
      )
    )
      continue;
    return { from: S.start[ss], to: T.start[st], dock: k, vs };
  }
  return null;
}
export function routePanelGrid(
  g,
  { maxRounds = 10, deadline = Date.now() + 30000, maxExpanded = 5000000 } = {},
) {
  const rng = new MT19937(273),
    priority = g.edges.map(() => 0),
    ledger = { expanded: 0, deadline, maxExpanded };
  let order = priority.map((_, i) => i),
    best = 0;
  function uniform() {
    const low = rng.uint(),
      high = rng.uint();
    return (low + high * 4294967296) / 18446744073709551616;
  }
  for (let round = 0; round < maxRounds; round++) {
    if (Date.now() >= deadline) break;
    const state = occupancy(g),
      routes = new Map();
    order = order
      .map((i) => ({ i, k: -priority[i] - 12 * uniform() }))
      .sort((a, b) => a.k - b.k || a.i - b.i)
      .map((x) => x.i);
    for (const i of order) {
      const e = g.edges[i];
      let r;
      try {
        r = oneRoute(g, e, state, rng, ledger);
      } catch (error) {
        if (error.message === 'GRID_SEARCH_LIMIT') return { ok: false, best, ledger };
        throw error;
      }
      if (!r) {
        priority[i] = Math.min(40, priority[i] + 5);
        continue;
      }
      state.reserveRoute(r, e);
      priority[i] *= 0.91;
      routes.set(e.id, routeDrawing(g, e, r));
    }
    best = Math.max(best, routes.size);
    if (routes.size === g.edges.length)
      return { ok: true, edges: g.edges.map((e) => routes.get(e.id)), ledger, round };
  }
  return { ok: false, best, ledger };
}

function routeDrawing(g, e, r) {
  const points = [],
    a = e.from[r.from],
    b = e.to[r.to];
  for (const p of [
    { x: a.x, y: a.y },
    ...r.vs.map((v) => ({ x: g.x(v), y: g.y(v) })),
    { x: b.x, y: b.y },
  ]) {
    const prev = points.at(-1);
    if (prev && p.x === prev.x && p.y === prev.y) continue;
    points.push(p);
    if (points.length > 2) {
      const [x, y, z] = points.slice(-3);
      if ((x.x === y.x && y.x === z.x) || (x.y === y.y && y.y === z.y)) points.splice(-2, 1);
    }
  }
  return {
    id: e.id,
    points,
    labels: [{ ...e.profiles[r.dock.profile], ...r.dock.box }],
  };
}

export function routeGroupedGrid(
  g,
  { deadline, maxExpanded = 5000000, maxRounds = 60, seed = 277, onRound } = {},
) {
  const rng = new MT19937(seed),
    ledger = { expanded: 0, deadline, maxExpanded, sideDocks: true },
    priority = g.edges.map(() => 0),
    ids = priority.map((_, i) => i);
  const uniform = () => {
    const lo = rng.uint(),
      hi = rng.uint();
    return (lo + hi * 4294967296) / 18446744073709551616;
  };
  const centroid = (ports) => {
    if (!ports.length) return 0;
    let x = 0,
      y = 0;
    for (const p of ports) {
      x += p.v % g.width;
      y += Math.floor(p.v / g.width);
    }
    return Math.floor(x / ports.length) + g.width * Math.floor(y / ports.length);
  };
  const centers = g.edges.map((e) => [centroid(e.from), centroid(e.to)]);
  let best = -1,
    record = -1,
    retained = Array(ids.length),
    global = Array(ids.length);
  for (let round = 0; round < maxRounds && Date.now() < deadline; round++) {
    const state = occupancy(g),
      result = Array(ids.length),
      bad = ids.filter((i) => !retained[i]);
    const goal = bad.length ? bad[rng.uint() % bad.length] : 0,
      cs = centers[goal];
    if (round % 11 === 10 && record >= 0) {
      retained = global;
      best = record;
    }
    const restart = round % 21 === 0;
    for (const i of ids)
      if (retained[i]) {
        let distance = Infinity;
        for (const v of retained[i].vs)
          for (const c of cs) {
            const dx = Math.abs((v % g.width) - (c % g.width)),
              dy = Math.abs(Math.floor(v / g.width) - Math.floor(c / g.width));
            distance = Math.min(distance, g.pitch * (dx + dy));
          }
        const chance = 0.08 + 0.06 * (round % 4) + 0.54 * Math.exp(-distance / 190);
        if (restart || uniform() < chance) continue;
        state.reserveRoute(retained[i], g.edges[i]);
        result[i] = retained[i];
      }
    const order = ids
      .filter((i) => !result[i])
      .map((i) => ({ i, k: -priority[i] - (retained[i] ? 0 : 12) - 16 * uniform() }))
      .sort((a, b) => a.k - b.k || a.i - b.i);
    for (const { i } of order) {
      let r;
      try {
        r = oneRoute(g, g.edges[i], state, rng, ledger);
      } catch (err) {
        if (err.message === 'GRID_SEARCH_LIMIT') return { ok: false, best: record, ledger };
        throw err;
      }
      if (!r) {
        priority[i] = Math.min(28, priority[i] + 3);
        continue;
      }
      state.reserveRoute(r, g.edges[i]);
      result[i] = r;
      priority[i] *= 0.91;
    }
    const done = result.filter(Boolean).length;
    if (done >= best || (done + 1 >= best && round % 5 === 3) || restart) {
      best = done;
      retained = result;
    }
    if (done > record) {
      global = result;
      record = done;
      onRound?.({ round, done, expanded: ledger.expanded });
    }
    if (done === ids.length)
      return {
        ok: true,
        edges: ids.map((i) => routeDrawing(g, g.edges[i], result[i])),
        ledger,
        round,
      };
  }
  return { ok: false, best: record, ledger };
}
