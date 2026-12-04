import { MT19937 } from './usecase-perimeter-random.mjs';
const orient = (a, b, c) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
/** Source/slot affinity only. Does not create or certify relationship paths. */
export function optimizePerimeterSlots(
  points,
  edges,
  actorCount,
  { steps = 26000, restarts = 5, seed = 7301, deadline = Date.now() + 30000 } = {},
) {
  const n = points.length,
    nn = n * n;
  if (
    n < 2 ||
    n > 64 ||
    edges.length > 160 ||
    actorCount < 1 ||
    actorCount >= n ||
    !Number.isSafeInteger(steps) ||
    steps < 1 ||
    steps > 26000 ||
    !Number.isSafeInteger(restarts) ||
    restarts < 1 ||
    restarts > 5
  )
    throw Error('USECASE_PLACEMENT_INPUT');
  const base = new Float64Array(nn),
    crossings = new Uint8Array(nn * nn);
  let geometryComparisons = 0,
    scoreCalls = 0,
    searchSteps = 0;
  const key = (a, b) => a * n + b;
  for (let a = 0; a < n; a++)
    for (let b = 0; b < n; b++)
      if (a !== b) {
        const A = points[a],
          B = points[b],
          dx = B.x - A.x,
          dy = B.y - A.y;
        let count = 0;
        for (let i = 0; i < n; i++)
          if (i !== a && i !== b) {
            const p = points[i];
            let hi = 1,
              lo = 0,
              hit = true;
            for (let axis = 0; axis < 2; axis++) {
              const start = axis ? A.y : A.x,
                d = axis ? dy : dx,
                t = axis ? p.y : p.x,
                w = axis ? 33 : 80;
              if (Math.abs(d) < 0.00001) {
                if (Math.abs(start - t) > w) hit = false;
                continue;
              }
              let u = (t - w - start) / d,
                v = (t + w - start) / d;
              if (u > v) [u, v] = [v, u];
              lo = Math.max(lo, u);
              hi = Math.min(hi, v);
            }
            if (hit && lo < hi) count++;
          }
        base[key(a, b)] = (Math.abs(dx) + Math.abs(dy)) / 160 + count * 11;
        for (let i = 0; i < n; i++)
          for (let j = 0; j < n; j++)
            if (a !== i && a !== j && b !== i && b !== j && i !== j) {
              geometryComparisons++;
              if (
                orient(A, B, points[i]) * orient(A, B, points[j]) < 0 &&
                orient(points[i], points[j], A) * orient(points[i], points[j], B) < 0
              )
                crossings[key(a, b) * nn + key(i, j)] = 1;
            }
        if (Date.now() > deadline) throw Error('USECASE_PLACEMENT_DEADLINE');
      }
  const rng = new MT19937(seed),
    pos = Array.from({ length: n }, (_, i) => i),
    score = () => {
      scoreCalls++;
      let value = 0;
      const prior = [];
      for (const [a, b] of edges) {
        const id = key(pos[a], pos[b]);
        for (const other of prior) value += 24 * crossings[id * nn + other];
        prior.push(id);
        value += base[id];
      }
      return value;
    },
    candidates = [];
  for (let rep = 0; rep < restarts; rep++) {
    rng.shuffle(pos, 0, actorCount);
    rng.shuffle(pos, actorCount, n);
    let current = score(),
      best = current,
      kept = [...pos];
    for (let t = 0; t < steps; t++) {
      searchSteps++;
      if (t % 256 === 0 && Date.now() > deadline) throw Error('USECASE_PLACEMENT_DEADLINE');
      const actor = rng.uint() % 8 === 0,
        start = actor ? 0 : actorCount,
        count = actor ? actorCount : n - actorCount,
        a = start + (rng.uint() % count),
        b = start + (rng.uint() % count);
      if (a === b) continue;
      [pos[a], pos[b]] = [pos[b], pos[a]];
      const s = score(),
        temp = 12 * Math.pow(0.014, t / steps);
      if (s < current || rng.real() < Math.exp((current - s) / temp)) {
        current = s;
        if (s < best) {
          kept = [...pos];
          best = s;
        }
      } else [pos[a], pos[b]] = [pos[b], pos[a]];
    }
    candidates.push({ score: best, positions: kept });
  }
  candidates.sort((a, b) => {
    if (a.score !== b.score) return a.score - b.score;
    for (let i = 0; i < n; i++)
      if (a.positions[i] !== b.positions[i]) return a.positions[i] - b.positions[i];
    return 0;
  });
  return {
    candidates,
    ledger: {
      geometryComparisons,
      scoreCalls,
      searchSteps,
      restarts,
      steps,
      seed,
      oldRoutingCalls: 0,
    },
  };
}
