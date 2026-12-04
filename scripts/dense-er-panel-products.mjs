export function feasibleProducts(arrays, limit, tick) {
  const minTail = Array(arrays.length + 1).fill(0);
  for (let i = arrays.length - 1; i >= 0; i--) {
    let min = Infinity;
    for (const p of arrays[i]) {
      tick();
      min = Math.min(min, p.height);
    }
    minTail[i] = min + minTail[i + 1];
  }
  const out = [];
  function visit(i, prefix, height, width) {
    if (i === arrays.length) {
      out.push({ ps: prefix, width, height });
      return;
    }
    for (const p of arrays[i]) {
      tick();
      const h = height + p.height;
      if (h + minTail[i + 1] > limit) continue;
      visit(i + 1, [...prefix, p], h, Math.max(width, p.width));
    }
  }
  visit(0, [], 0, 0);
  return out;
}
