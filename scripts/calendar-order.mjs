// A seeded MT19937 stream keeps subrow choices reproducible across hosts.
class Sequence {
  constructor(seed) {
    const state = new Uint32Array(624);
    state[0] = 19650218;
    for (let i = 1; i < 624; i++)
      state[i] =
        Math.imul(1812433253, state[i - 1] ^ (state[i - 1] >>> 30)) + i;
    let i = 1;
    for (let k = 0; k < 624; k++) {
      state[i] =
        ((state[i] ^ Math.imul(state[i - 1] ^ (state[i - 1] >>> 30), 1664525)) +
          seed) >>>
        0;
      if (++i === 624) {
        state[0] = state[623];
        i = 1;
      }
    }
    for (let k = 0; k < 623; k++) {
      state[i] =
        ((state[i] ^
          Math.imul(state[i - 1] ^ (state[i - 1] >>> 30), 1566083941)) -
          i) >>>
        0;
      if (++i === 624) {
        state[0] = state[623];
        i = 1;
      }
    }
    state[0] = 0x80000000;
    this.s = state;
    this.at = 624;
  }
  bits() {
    const s = this.s;
    if (this.at >= 624) {
      for (let i = 0; i < 624; i++) {
        const y = (s[i] & 0x80000000) | (s[(i + 1) % 624] & 0x7fffffff);
        s[i] = s[(i + 397) % 624] ^ (y >>> 1) ^ (y & 1 ? 0x9908b0df : 0);
      }
      this.at = 0;
    }
    let y = s[this.at++];
    y ^= y >>> 11;
    y ^= (y << 7) & 0x9d2c5680;
    y ^= (y << 15) & 0xefc60000;
    return (y ^ (y >>> 18)) >>> 0;
  }
  next() {
    return (
      ((this.bits() >>> 5) * 67108864 + (this.bits() >>> 6)) / 9007199254740992
    );
  }
  below(n) {
    const k = 32 - Math.clz32(n);
    let v;
    do {
      v = this.bits() >>> (32 - k);
    } while (v >= n);
    return v;
  }
  pair(n) {
    const a = this.below(n),
      b = this.below(n - 1);
    return [a, b === a ? n - 1 : b];
  }
}
export function orderCalendarGroups(model, ranges, unit) {
  const nodes = model.nodes,
    idx = new Map(nodes.map((n, i) => [n.id, i]));
  const edges = model.edges.map((e) => [idx.get(e.from), idx.get(e.to)]),
    adj = nodes.map(() => [[], []]);
  for (const [a, b] of edges) {
    adj[a][0].push(b);
    adj[b][1].push(a);
  }
  const original = model.groups.map((g) => {
    const group = nodes
      .map((n, i) => ({ n, i }))
      .filter((v) => v.n.group === g.id)
      .sort(
        (a, b) =>
          a.n.start.localeCompare(b.n.start) || a.n.end.localeCompare(b.n.end),
      );
    const lanes = [];
    for (const { i } of group) {
      const prior = lanes.find(
        (l) => ranges[l.at(-1)].end + 1 <= ranges[i].start,
      );
      if (prior) prior.push(i);
      else lanes.push([i]);
    }
    return lanes;
  });
  const pairs = [];
  for (const [i, [a, b]] of edges.entries())
    for (const [c, d] of edges.slice(0, i)) {
      if (a === c || a === d || b === c || b === d) continue;
      const u = unit * ranges[a].end - 5,
        v = unit * ranges[b].start + 5,
        r = unit * ranges[c].end - 5,
        s = unit * ranges[d].start + 5,
        lo = Math.max(u, r),
        hi = Math.min(v, s);
      if (lo < hi)
        pairs.push([
          a,
          b,
          c,
          d,
          (lo - u) / (v - u),
          (lo - r) / (s - r),
          (hi - u) / (v - u),
          (hi - r) / (s - r),
        ]);
    }
  const y = new Int16Array(nodes.length);
  function grade(o) {
    let next = 0,
      total = 0;
    for (const g of o) {
      next++;
      for (const l of g) {
        for (const n of l) y[n] = next;
        next++;
      }
    }
    for (const [a, b, c, d, k, l, p, q] of pairs) {
      const x =
        (y[a] + k * (y[b] - y[a]) - y[c] - l * (y[d] - y[c])) *
        (y[a] + p * (y[b] - y[a]) - y[c] - q * (y[d] - y[c]));
      total += x < 0 ? 5 : x === 0 ? 2 : 0;
    }
    for (const [a, b] of edges) total += 0.1 * Math.abs(y[a] - y[b]);
    for (const [i, sets] of adj.entries())
      for (const peers of sets)
        if (peers.length >= 3) {
          let hi = 0,
            lo = 0;
          for (const v of peers) {
            if (y[v] > y[i]) hi++;
            if (y[v] < y[i]) lo++;
          }
          total += 2 * Math.max(0, Math.max(hi, lo) - 2);
        }
    return total;
  }
  const rng = new Sequence(7);
  let current = original,
    score = grade(current),
    best = score,
    order = current;
  for (let k = 0; k < 5500; k++) {
    if (k % 500 === 0) {
      current = order;
      score = best;
    }
    const next = [...current];
    if (rng.next() < 0.34 && next.length > 1) {
      const [a, b] = rng.pair(next.length);
      [next[a], next[b]] = [next[b], next[a]];
    } else {
      const flex = next
        .map((g, i) => (g.length > 1 ? i : -1))
        .filter((i) => i >= 0);
      if (!flex.length) continue;
      const i = flex[rng.below(flex.length)],
        g = [...next[i]],
        [a, b] = rng.pair(g.length);
      [g[a], g[b]] = [g[b], g[a]];
      next[i] = g;
    }
    const value = grade(next);
    if (
      value < score ||
      rng.next() <
        Math.exp(Math.min(0, (score - value) / (1 + 7 * (1 - (k % 500) / 500))))
    ) {
      current = next;
      score = value;
    }
    if (value < best) {
      best = value;
      order = next;
    }
  }
  return order;
}
