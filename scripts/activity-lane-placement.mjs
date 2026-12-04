import { sourceRandom, shuffle } from './panel-source-random.mjs';

export function placeActivityLanes(model, measured, width, height, deadline) {
  const lanes = model.groups.map((g) => ({
    id: g.id,
    members: model.nodes.filter((n) => n.group === g.id).map((n) => n.id),
  }));
  if (lanes.some((g) => !g.members.length)) return null;
  const external = model.nodes.filter((n) => !n.group).map((n) => n.id);
  const ids = lanes.map((g) => g.id),
    owner = new Map(lanes.map((g) => [g.id, g]));
  const rng = sourceRandom(610),
    bands = new Map(),
    specs = new Map();
  function spec(id, columns, variant) {
    const key = JSON.stringify([id, columns, variant]);
    if (specs.has(key)) return specs.get(key);
    const v = [...owner.get(id).members];
    if (variant & 1) v.sort((a, b) => measured.get(b).height - measured.get(a).height);
    const rows = [];
    for (let i = 0; i < v.length; i += columns) {
      const row = v.slice(i, i + columns);
      if (variant & 2 && rows.length % 2) row.reverse();
      rows.push(row);
    }
    const sizes = rows.map((row) => ({
      width: row.reduce((sum, k) => sum + measured.get(k).width, 0) + (row.length - 1) * 18,
      height: Math.max(...row.map((k) => measured.get(k).height)),
    }));
    const value = {
      rows,
      sizes,
      width: Math.max(...sizes.map((r) => r.width)) + 28,
      height: 61 + sizes.reduce((sum, r) => sum + r.height, 0) + (rows.length - 1) * 14,
    };
    specs.set(key, value);
    return value;
  }
  function band(ids, variant) {
    const key = JSON.stringify([ids, variant]);
    if (bands.has(key)) return bands.get(key);
    let best;
    function choose(i, selected, w, h, sum) {
      if (w > width - 28) return;
      if (i === ids.length) {
        const score = h + 0.04 * sum;
        if (!best || score < best.score) best = { w, h, score, selected: [...selected] };
        return;
      }
      const id = ids[i];
      for (let k = 1; k <= Math.min(5, owner.get(id).members.length); k++) {
        const s = spec(id, k, variant);
        selected.push(s);
        choose(i + 1, selected, w + s.width, Math.max(h, s.height), sum + s.height);
        selected.pop();
      }
    }
    choose(0, [], 24 * (ids.length - 1), 0, 0);
    bands.set(key, best);
    return best;
  }
  const pairList = model.edges.map((e) => [e.from, e.to]),
    main = new Set(model.nodes.filter((n) => n.group).map((n) => n.id));
  const neighbors = new Map(
    external.map((n) => [
      n,
      pairList
        .filter(([a, b]) => (a === n && main.has(b)) || (b === n && main.has(a)))
        .map(([a, b]) => (a === n ? b : a)),
    ]),
  );
  const top = external.length ? Math.max(...external.map((id) => measured.get(id).height)) + 45 : 14;
  let best;
  for (let j = 0; j < 1100; j++) {
    if (!(j % 32) && Date.now() >= deadline) return null;
    const order = shuffle(ids, rng),
      variant = j % 4,
      k = Math.max(1, Math.min(ids.length - 1, Math.floor(ids.length / 2) - 1 + (j % 3))),
      parts = [order.slice(0, k), order.slice(k)],
      choices = parts.map((g) => band(g, variant));
    if (choices.some((v) => !v)) continue;
    const free = height - top - 16 - 26 - choices[0].h - choices[1].h;
    if (free < 0) continue;
    const loc = new Map(),
      groups = [];
    let y = top;
    for (const [t, row] of parts.entries()) {
      const b = choices[t],
        h = b.h + free / 2;
      let x = 14;
      for (const [ix, g] of row.entries()) {
        const s = b.selected[ix],
          sw = s.width + (width - 28 - b.w) / row.length;
        groups.push({ id: g, x, y, width: sw, height: h });
        let yg = y + 46;
        const dy = (h - s.height) / s.rows.length;
        for (const [ir, members] of s.rows.entries()) {
          const r = s.sizes[ir],
            gap = (sw - r.width - 16) / (members.length + 1);
          let xg = x + 8 + gap;
          for (const id of members) {
            const n = measured.get(id);
            loc.set(id, [xg + n.width / 2, yg + (r.height + dy) / 2]);
            xg += n.width + 18 + gap;
          }
          yg += r.height + dy + 14;
        }
        x += sw + 24;
      }
      y += h + 26;
    }
    const neighborX = (n) => {
      const ns = neighbors.get(n);
      return ns.reduce((sum, k) => sum + loc.get(k)[0], 0) / Math.max(1, ns.length);
    };
    [...external]
      .sort((a, b) => neighborX(a) - neighborX(b))
      .forEach((n, i) => loc.set(n, [((i + 0.5) * width) / external.length, top - 76]));
    let score = 0;
    for (const [a, b] of pairList) {
      const p = loc.get(a),
        q = loc.get(b);
      score += Math.hypot(p[0] - q[0], p[1] - q[1]);
    }
    if (!best || score < best.score) best = { score, loc, groups };
  }
  if (!best) return null;
  return {
    kind: 'graph',
    width,
    height,
    groups: best.groups,
    nodes: model.nodes.map((n) => {
      const b = measured.get(n.id),
        [x, y] = best.loc.get(n.id);
      return { ...b, group: n.group, x: x - b.width / 2, y: y - b.height / 2 };
    }),
    edges: [],
  };
}
