import { sourceRandom, shuffle } from './panel-source-random.mjs';

// Keep every native class compartment intact and reserve a little extra room beside busy groups.
export function placeClassPanels(m, measured, width, height, deadline) {
  const groups = m.groups.map((g) => ({
    id: g.id,
    members: m.nodes.filter((n) => n.group === g.id).map((n) => n.id),
  }));
  if (groups.some((g) => g.members.length < 2)) return null;
  const maximum = Math.ceil(Math.max(...[...measured.values()].map((b) => b.width)));
  const owner = new Map(m.nodes.map((n) => [n.id, n.group]));
  const pairs = m.edges.map((e) => [e.from, e.to]);
  const rng = sourceRandom(514);
  const specs = new Map(
    groups.map((g) => [
      g.id,
      [1, 2, 3].map((cols) => {
        const values = [...g.members].sort((a, b) => measured.get(b).height - measured.get(a).height);
        const rows = [];
        for (let i = 0; i < values.length; i += cols) rows.push(values.slice(i, i + cols));
        const heights = rows.map((row) => Math.max(...row.map((id) => measured.get(id).height)));
        return {
          width: Math.max(...rows.map((r) => r.length * maximum + (r.length - 1) * 16)) + 24,
          height: 62 + heights.reduce((a, b) => a + b, 0) + (rows.length - 1) * 10,
          rows,
          heights,
        };
      }),
    ]),
  );
  const memo = new Map();
  function makeBand(ids) {
    const key = JSON.stringify(ids);
    if (memo.has(key)) return memo.get(key);
    let best;
    function choose(i, selected, w, h, sh) {
      if (w > width - 26) return;
      if (i === ids.length) {
        const score = h + sh * 0.035;
        if (!best || score < best.score) best = { score, w, h, ids, selected: [...selected] };
        return;
      }
      for (const s of specs.get(ids[i])) {
        selected.push(s);
        choose(i + 1, selected, w + s.width, Math.max(h, s.height), sh + s.height);
        selected.pop();
      }
    }
    choose(0, [], (ids.length - 1) * 20, 0, 0);
    memo.set(key, best);
    return best;
  }
  const candidates = [];
  for (let j = 0; j < 600; j++) {
    if (Date.now() > deadline) return null;
    const ids = shuffle(
        groups.map((g) => g.id),
        rng,
      ),
      n = j % 3 === 2 ? 3 : 2;
    const bands = [];
    let offset = 0;
    for (let i = 0; i < n; i++) {
      const size = Math.floor(ids.length / n) + (i < ids.length % n ? 1 : 0);
      bands.push(makeBand(ids.slice(offset, offset + size)));
      offset += size;
    }
    if (bands.some((b) => !b)) continue;
    const dh = height - 24 - (bands.length - 1) * 20 - bands.reduce((t, b) => t + b.h, 0);
    if (dh < 0) continue;
    const frames = new Map(),
      slots = new Map(),
      limits = new Map();
    let y = 12;
    for (const band of bands) {
      const h = band.h + dh / bands.length;
      let x = 13;
      for (const [k, g] of band.ids.entries()) {
        const spec = band.selected[k],
          sw = spec.width + (width - 26 - band.w) / band.ids.length;
        frames.set(g, { id: g, x, y, width: sw, height: h });
        let ey = y + 42;
        const extra = (h - spec.height) / spec.rows.length;
        for (const [index, row] of spec.rows.entries()) {
          const rh = spec.heights[index];
          for (const [q, id] of row.entries()) {
            slots.set(id, [x + ((q + 0.5) * sw) / row.length, ey + (rh + extra) / 2]);
            limits.set(id, rh + extra);
          }
          ey += rh + extra + 10;
        }
        x += sw + 20;
      }
      y += h + 20;
    }
    const c = (g) => {
      const q = frames.get(g);
      return [q.x + q.width / 2, q.y + q.height / 2];
    };
    let coarse = 0;
    for (const [a, b] of pairs)
      if (owner.get(a) !== owner.get(b)) {
        const p = c(owner.get(a)),
          q = c(owner.get(b));
        coarse += Math.hypot(p[0] - q[0], p[1] - q[1]);
      }
    candidates.push({ coarse, frames, slots, limits });
  }
  candidates.sort((a, b) => a.coarse - b.coarse);
  const orient = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const rank = (mapping, slots) => {
    let value = 0;
    const edges = [];
    for (const [a, b] of pairs) {
      const p = slots.get(mapping.get(a)),
        q = slots.get(mapping.get(b));
      value += Math.hypot(p[0] - q[0], p[1] - q[1]) * 0.03;
      for (const [c, d] of edges)
        if (orient(p, q, c) * orient(p, q, d) < 0 && orient(c, d, p) * orient(c, d, q) < 0) value += 12;
      edges.push([p, q]);
    }
    return value;
  };
  let chosen;
  for (const candidate of candidates.slice(0, 2)) {
    const { frames, slots, limits } = candidate,
      mapping = new Map(m.nodes.map((n) => [n.id, n.id]));
    let current = rank(mapping, slots),
      score = current,
      best = new Map(mapping);
    for (let rep = 0; rep < 1500; rep++) {
      if (!(rep % 32) && Date.now() >= deadline) return null;
      const group = groups[rng.below(groups.length)],
        [a, b] = rng.sample(group.members, 2),
        ia = mapping.get(a),
        ib = mapping.get(b);
      if (measured.get(a).height > limits.get(ib) || measured.get(b).height > limits.get(ia)) continue;
      mapping.set(a, ib);
      mapping.set(b, ia);
      const next = rank(mapping, slots);
      if (
        next <= current ||
        rng() < Math.exp(Math.min(0, (current - next) / (16 * 0.02 ** (rep / 1500))))
      ) {
        current = next;
        if (next < score) {
          score = next;
          best = new Map(mapping);
        }
      } else {
        mapping.set(a, ia);
        mapping.set(b, ib);
      }
    }
    if (chosen && chosen.score <= score) continue;
    const nodes = m.nodes.map((n) => {
      const b = measured.get(n.id),
        [x, y] = slots.get(best.get(n.id));
      return { ...b, group: n.group, x: x - b.width / 2, y: y - b.height / 2 };
    });
    chosen = {
      score,
      layout: { kind: 'graph', width, height, nodes, groups: [...frames.values()], edges: [] },
    };
  }
  return chosen?.layout ?? null;
}
