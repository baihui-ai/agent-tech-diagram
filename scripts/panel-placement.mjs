import { sourceRandom, shuffle } from './panel-source-random.mjs';
const center = (r) => [r.x + r.width / 2, r.y + r.height / 2];
const distance = (p, q) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]);

function packBand(groups, width) {
  const available = width - (groups.length - 1) * 32;
  let selected;
  function choose(i, entries, sumWidth, maxHeight, totalHeight) {
    if (sumWidth > available) return;
    if (i === groups.length) {
      const cost = maxHeight + 0.06 * totalHeight - 0.03 * (available - sumWidth);
      if (!selected || cost < selected.cost)
        selected = { cost, entries: [...entries], sumWidth, height: maxHeight };
      return;
    }
    const g = groups[i];
    for (let columns = 1; columns <= Math.min(5, g.members.length); columns++) {
      const w = columns * g.cardWidth + (columns - 1) * 26 + 28,
        h = 48 + Math.ceil(g.members.length / columns) * (g.cardHeight + 20);
      entries.push({ g, columns, w });
      choose(i + 1, entries, sumWidth + w, Math.max(maxHeight, h), totalHeight + h);
      entries.pop();
    }
  }
  choose(0, [], 0, 0, 0);
  return selected;
}

function geometries(m, boxes, width, height) {
  const byId = new Map(m.nodes.map((n, i) => [n.id, i]));
  const groups = m.groups
    .filter((g) => !m.groups.some((v) => v.parent === g.id))
    .map((g) => {
      const members = m.nodes.filter((n) => n.group === g.id).map((n) => byId.get(n.id));
      return {
        ...g,
        members,
        cardWidth: Math.max(...members.map((i) => boxes[i].width)),
        cardHeight: Math.max(...members.map((i) => boxes[i].height)),
      };
    });
  if (groups.some((g) => !g.members.length)) return [];
  const external = m.nodes.map((v, i) => (!v.group ? i : -1)).filter((i) => i >= 0);
  const x0 = 22,
    x1 = width - 22,
    y0 = external.length ? 146 : 12,
    y1 = height - 14;
  const rowCount = groups.length <= 7 ? 2 : 3,
    small = Math.floor(groups.length / rowCount);
  const baseCounts = Array.from(
    { length: rowCount },
    (_, i) => small + (i < groups.length % rowCount ? 1 : 0),
  );
  const rng = sourceRandom(2971),
    proposals = [],
    visited = new Set(),
    bandCache = new Map();
  for (let sample = 0; sample < 250; sample++) {
    const order = shuffle(groups, rng),
      cuts = sample % 2 ? [...baseCounts].reverse() : baseCounts;
    const key = order.map((g) => g.id).join('\0') + ':' + cuts.join(',');
    if (visited.has(key)) continue;
    visited.add(key);
    let offset = 0;
    const bands = cuts.map((count) => {
      const gs = order.slice(offset, (offset += count)),
        k = gs.map((g) => g.id).join('\0');
      if (!bandCache.has(k)) bandCache.set(k, packBand(gs, x1 - x0));
      return bandCache.get(k);
    });
    if (bands.some((b) => !b)) continue;
    const slack = y1 - y0 - bands.reduce((n, b) => n + b.height, 0) - (bands.length - 1) * 28;
    if (slack < 0) continue;
    const frame = new Map(),
      slots = Array(m.nodes.length),
      swaps = [];
    let y = y0;
    for (const band of bands) {
      const h = band.height + slack / rowCount,
        wExtra = (x1 - x0 - (band.entries.length - 1) * 32 - band.sumWidth) / band.entries.length;
      let x = x0;
      for (const { g, columns, w } of band.entries) {
        const w1 = w + wExtra,
          rows = Math.ceil(g.members.length / columns);
        frame.set(g.id, { id: g.id, x, y, width: w1, height: h });
        swaps.push(g.members);
        g.members.forEach((ni, j) => {
          const row = Math.floor(j / columns),
            col = j % columns,
            cols = Math.min(columns, g.members.length - row * columns);
          slots[ni] = [x + ((col + 0.5) * w1) / cols, y + 42 + ((row + 0.5) * (h - 42)) / rows];
        });
        x += w1 + 32;
      }
      y += h + 28;
    }
    external.forEach((ni, i) => {
      slots[ni] = [80 + ((width - 160) * (i + 0.5)) / external.length, 49];
    });
    if (external.length) swaps.push(external);
    const groupOf = (id) => m.nodes[byId.get(id)].group;
    let coarse = 0;
    for (const e of m.edges) {
      const g = groupOf(e.from),
        k = groupOf(e.to);
      if (g && k && g !== k) coarse += distance(center(frame.get(g)), center(frame.get(k)));
      else if (!g !== !k) coarse += 0.85 * center(frame.get(g || k))[1];
    }
    for (const gr of m.groups)
      if (!frame.has(gr.id))
        frame.set(gr.id, { id: gr.id, x: x0, y: y0 - 38, width: x1 - x0, height: y1 - y0 + 38 });
    proposals.push({ coarse, order: sample, frame, slots, swaps });
  }
  proposals.sort((a, b) => a.coarse - b.coarse || a.order - b.order);
  return proposals.slice(0, 6);
}

function alignByRelationships(points, groups, edges, deadline) {
  const n = points.length,
    nn = n * n,
    base = new Float64Array(nn),
    cross = new Uint8Array(nn * nn);
  const orient = (a, b, c) =>
    Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      if (j === 0 && Date.now() >= deadline) throw Error('PANEL_PLACEMENT_TIME');
      const a = points[i],
        b = points[j],
        id = i * n + j,
        dx = b[0] - a[0],
        dy = b[1] - a[1],
        den = dx * dx + dy * dy;
      let cost = distance(a, b) * 0.03;
      for (let k = 0; k < n; k++) {
        const p = points[k],
          t = Math.max(0.04, Math.min(0.96, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / den));
        if (
          k !== i &&
          k !== j &&
          Math.abs(p[0] - a[0] - t * dx) < 70 &&
          Math.abs(p[1] - a[1] - t * dy) < 35
        )
          cost += 7;
        for (let h = 0; h < n; h++)
          if (
            orient(a, b, p) * orient(a, b, points[h]) < 0 &&
            orient(p, points[h], a) * orient(p, points[h], b) < 0
          )
            cross[id * nn + k * n + h] = 1;
      }
      base[id] = cost;
    }
  const rng = sourceRandom(2731),
    pos = Array.from({ length: n }, (_, i) => i),
    sets = groups.filter((g) => g.length >= 2);
  function score() {
    let value = 0;
    const old = [];
    for (const [u, v] of edges) {
      const id = pos[u] * n + pos[v];
      value += base[id];
      for (const prior of old) value += 14 * cross[id * nn + prior];
      old.push(id);
    }
    return value;
  }
  let best = score(),
    bestSlots = pos.slice();
  if (!sets.length) return { best, pos: bestSlots };
  for (let rep = 0; rep < 2; rep++) {
    for (const g of sets) {
      const next = shuffle(
        g.map((i) => pos[i]),
        rng,
      );
      g.forEach((s, i) => (pos[s] = next[i]));
    }
    let current = score();
    for (let t = 0; t < 2900; t++) {
      if (t % 256 === 0 && Date.now() >= deadline) throw Error('PANEL_PLACEMENT_TIME');
      const group = sets[rng.below(sets.length)],
        [i, j] = rng.sample(group, 2);
      [pos[i], pos[j]] = [pos[j], pos[i]];
      const candidate = score(),
        temperature = 24 * 0.015 ** (t / 2900);
      if (
        candidate < current ||
        rng() < Math.exp(Math.min(0, (current - candidate) / temperature))
      ) {
        current = candidate;
        if (candidate < best) {
          best = candidate;
          bestSlots = pos.slice();
        }
      } else [pos[i], pos[j]] = [pos[j], pos[i]];
    }
  }
  return { best, pos: bestSlots };
}
export function orderedPanelLayouts(m, boxMap, width, height, deadline) {
  const index = new Map(m.nodes.map((n, i) => [n.id, i])),
    edges = m.edges.map((e) => [index.get(e.from), index.get(e.to)]),
    boxes = m.nodes.map((n) => boxMap.get(n.id));
  const layouts = [];
  for (const g of geometries(m, boxes, width, height)) {
    const { best, pos } = alignByRelationships(g.slots, g.swaps, edges, deadline);
    const nodes = boxes.map((box, i) => {
      const [x, y] = g.slots[pos[i]];
      return { ...structuredClone(box), x: x - box.width / 2, y: y - box.height / 2 };
    });
    layouts.push({
      score: best,
      layout: {
        kind: 'graph',
        width,
        height,
        nodes,
        groups: m.groups.map((v) => g.frame.get(v.id)),
        edges: [],
        stations: [],
        presentation: {
          strategy: 'grouped-labeled-grid',
          sourceScale: 1,
          fontProfile: 'ppt-readable',
        },
      },
    });
  }
  return layouts.sort((a, b) => a.score - b.score);
}
