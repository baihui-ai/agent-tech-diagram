// Keep each source table inside its group while making connected tables easier
// to route. Evaluate only relationships affected by the two exchanged tables.
export function refineErTableOrders(model, portfolio, search, eventLimit) {
  function take(amount) {
    if (
      search.panelEvents + amount > eventLimit ||
      Date.now() >= search.deadline
    )
      return false;
    search.panelEvents += amount;
    return true;
  }
  if (
    !take(
      model.nodes.length +
        model.edges.length +
        model.groups.length * model.nodes.length,
    )
  )
    return [];
  const index = new Map(model.nodes.map((node, i) => [node.id, i]));
  const links = model.edges.map((edge) => [
    index.get(edge.from),
    index.get(edge.to),
  ]);
  const members = model.groups.map((group) =>
    model.nodes.flatMap((node, i) => (node.group === group.id ? [i] : [])),
  );
  const swapCount = members.reduce(
    (count, ids) => count + (ids.length * (ids.length - 1)) / 2,
    0,
  );
  if (!swapCount || !take(swapCount)) return [];
  const swaps = members.flatMap((group) =>
    group.flatMap((a, i) => group.slice(i + 1).map((b) => [a, b])),
  );
  const termCount =
    links.length * (model.nodes.length - 1) +
    (links.length * (links.length - 1)) / 2;
  if (!take(termCount)) return [];
  const terms = [],
    touched = model.nodes.map(() => []);
  function add(ids, cost) {
    const term = terms.push(cost) - 1;
    for (const id of ids) touched[id].push(term);
  }
  const orient = (a, b, c) =>
    (b.cx - a.cx) * (c.cy - a.cy) - (b.cy - a.cy) * (c.cx - a.cx);
  function crosses(a, b, c, d) {
    return (
      orient(a, b, c) * orient(a, b, d) < 0 &&
      orient(c, d, a) * orient(c, d, b) < 0
    );
  }
  function hits(a, b, r) {
    let lo = 0,
      hi = 1;
    for (const [p, d, left, right] of [
      [a.cx, b.cx - a.cx, r.x - 6, r.x + r.width + 6],
      [a.cy, b.cy - a.cy, r.y - 6, r.y + r.height + 6],
    ]) {
      if (!d) {
        if (p <= left || p >= right) return false;
        continue;
      }
      const first = (left - p) / d,
        last = (right - p) / d;
      lo = Math.max(lo, Math.min(first, last));
      hi = Math.min(hi, Math.max(first, last));
      if (lo >= hi) return false;
    }
    return true;
  }
  for (let i = 0; i < links.length; i++) {
    const [a, b] = links[i];
    add(
      [a, b],
      (p) => (Math.abs(p[a].cx - p[b].cx) + Math.abs(p[a].cy - p[b].cy)) / 110,
    );
    for (let k = 0; k < model.nodes.length; k++)
      if (k !== a && k !== b)
        add([a, b, k], (p) => Number(hits(p[a], p[b], p[k])));
    for (let j = 0; j < i; j++) {
      const [c, d] = links[j];
      if (a === c || b === c || a === d || b === d) continue;
      add([a, b, c, d], (p) => (crosses(p[a], p[b], p[c], p[d]) ? 1.7 : 0));
    }
  }
  // Build affected-term lists lazily. Even a very large group stays within the
  // same panel work budget as packing and initial candidate ranking.
  const changed = new Map();
  function affected(i) {
    if (changed.has(i)) return changed.get(i);
    const [a, b] = swaps[i];
    if (!take(touched[a].length + touched[b].length)) return null;
    const terms = [...new Set([...touched[a], ...touched[b]])];
    changed.set(i, terms);
    return terms;
  }
  let state = 273;
  const random = () =>
    (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 2 ** 32;
  const estimate = (l) => {
    const p = l.nodes.map((n) => ({
        ...n,
        cx: n.x + n.width / 2,
        cy: n.y + n.height / 2,
      })),
      groups = new Map(l.groups.map((g) => [g.id, g]));
    if (!take(terms.length + p.length + groups.size)) return;
    const scores = terms.map((term) => term(p));

    function reposition(n, x, y) {
      n.x = x;
      n.y = y;
      n.cx = x + n.width / 2;
      n.cy = y + n.height / 2;
    }
    const clips = (v, w, g) =>
      Math.max(g.x + 6, Math.min(g.x + g.width - 6 - w, v));
    const overlap = (a, b) =>
      a.x < b.x + b.width + 12 &&
      a.x + a.width + 12 > b.x &&
      a.y < b.y + b.height + 8 &&
      a.y + a.height + 8 > b.y;
    for (let pass = 0; pass < 3; pass++) {
      let improved = false;
      // Each pass creates one shuffled list and performs a stable sort.
      // Precharge initialization, conservative comparison count, and each swap.
      const sortingWork =
        swapCount * (2 + Math.ceil(Math.log2(Math.max(2, swapCount))));
      if (!take(sortingWork)) break;
      const order = swaps
        .map((_, i) => [random(), i])
        .sort((a, b) => a[0] - b[0]);
      for (const [, i] of order) {
        if (!take(1)) break;
        const [a, b] = swaps[i],
          left = p[a],
          right = p[b],
          group = groups.get(model.nodes[a].group);
        const previous = [left.x, left.y, right.x, right.y];
        const restore = () => {
          reposition(left, previous[0], previous[1]);
          reposition(right, previous[2], previous[3]);
        };
        let leftX = right.cx - left.width / 2,
          rightX = left.cx - right.width / 2;
        // In a shared row preserve its two outer margins when widths differ.
        if (Math.abs(left.y - right.y) < 0.01) {
          if (left.x < right.x) {
            rightX = left.x;
            leftX = right.x + right.width - left.width;
          }
          if (left.x > right.x) {
            rightX = left.x + left.width - right.width;
            leftX = right.x;
          }
        }
        const leftY = right.cy - left.height / 2,
          rightY = left.cy - right.height / 2;
        if (
          leftY < group.y + 42 ||
          rightY < group.y + 42 ||
          leftY + left.height > group.y + group.height - 5 ||
          rightY + right.height > group.y + group.height - 5
        )
          continue;
        if (!take(2 * p.length)) break;
        reposition(left, clips(leftX, left.width, group), leftY);
        reposition(right, clips(rightX, right.width, group), rightY);
        if (
          p.some(
            (node, j) =>
              (j !== a && overlap(left, node)) ||
              (j !== b && overlap(right, node)),
          )
        ) {
          restore();
          continue;
        }
        const affectedTerms = affected(i);
        if (!affectedTerms || !take(affectedTerms.length)) {
          restore();
          break;
        }
        const values = affectedTerms.map((t) => terms[t](p));
        const delta = values.reduce(
          (v, c, j) => v + c - scores[affectedTerms[j]],
          0,
        );
        if (delta < -0.0001) {
          improved = true;
          values.forEach((v, j) => (scores[affectedTerms[j]] = v));
        } else restore();
      }
      if (!improved) break;
    }
    p.forEach((n, i) => {
      l.nodes[i].x = n.x;
      l.nodes[i].y = n.y;
    });
    return l;
  };
  return portfolio
    .map((candidate) => estimate(structuredClone(candidate.l)))
    .filter(Boolean);
}
