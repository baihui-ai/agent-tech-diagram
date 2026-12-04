import { isDeepStrictEqual } from "node:util";
import { sourceRandom, shuffle } from "./dense-er-random.mjs";
import { feasibleProducts } from "./dense-er-panel-products.mjs";
export { sourceRandom, shuffle } from "./dense-er-random.mjs";
export function deriveDenseErPanels(
  model,
  measures,
  tools,
  {
    width,
    height,
    deadline,
    iterations = 30000,
    keep = 20,
    eventLimit = 2000000,
    refineReserve = 0,
  } = {},
) {
  if (model.type !== "er" || model.groups.some((g) => g.parent))
    return {
      applicable: false,
      reason: "Only flat source ER groups are supported",
    };
  if (
    !(measures instanceof Map) ||
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    !Number.isFinite(deadline)
  )
    throw Error("ER_PANEL_INPUT");
  const random = sourceRandom(101),
    ledger = {
      iterations: 0,
      events: 0,
      feasible: 0,
      eventLimit,
      exhausted: null,
    },
    tick = () => {
      if (ledger.events >= eventLimit) throw Error("ER_PANEL_EVENTS");
      if (Date.now() > deadline) throw Error("ER_PANEL_TIME");
      ledger.events++;
    },
    choose = (a) => a[random.below(a.length)],
    sourceNodes = new Map(model.nodes.map((n) => [n.id, n])),
    members = new Map(
      model.groups.map((g) => [
        g.id,
        model.nodes.filter((n) => n.group === g.id).map((n) => n.id),
      ]),
    );
  if (
    model.nodes.some((n) => !members.has(n.group)) ||
    [...members.values()].some((a) => !a.length)
  )
    return {
      applicable: false,
      reason: "Every source node must belong to one nonempty source group",
    };
  const glyphs = new Map();
  for (const n of model.nodes) {
    const v = measures.get(n.id);
    if (
      !v ||
      !Number.isFinite(v.width) ||
      !Number.isFinite(v.height) ||
      v.width <= 0 ||
      v.height <= 0 ||
      Object.hasOwn(v, "x") ||
      Object.hasOwn(v, "y")
    )
      throw Error("ER_FRESH_GLYPH_REQUIRED");
    glyphs.set(n.id, { ...structuredClone(v), id: n.id });
  }
  function panel(ids, cols, dx, dy) {
    const rows = [];
    for (let i = 0; i < ids.length; i += cols)
      rows.push(ids.slice(i, i + cols));
    const widths = Array.from({ length: cols }, (_, c) =>
      Math.max(
        ...rows
          .filter((r) => r[c] !== undefined)
          .map((r) => glyphs.get(r[c]).width),
      ),
    );
    let y = 48;
    const xy = new Map();
    for (const row of rows) {
      const h = Math.max(...row.map((id) => glyphs.get(id).height));
      let x = 12;
      for (const [id, i] of row.map((id, i) => [id, i])) {
        const n = glyphs.get(id);
        xy.set(id, {
          x: x + (widths[i] - n.width) / 2,
          y: y + (h - n.height) / 2,
        });
        x += widths[i] + dx;
      }
      y += h + dy;
    }
    return {
      width: 24 + widths.reduce((a, b) => a + b, 0) + dx * (cols - 1),
      height: y - dy + 12,
      xy,
    };
  }
  function cost(xy) {
    let s = 0;
    for (const e of model.edges) {
      tick();
      const a = xy.get(e.from),
        b = xy.get(e.to),
        u = glyphs.get(e.from),
        v = glyphs.get(e.to);
      s +=
        Math.abs(a.x + u.width / 2 - (b.x + v.width / 2)) +
        Math.abs(a.y + u.height / 2 - (b.y + v.height / 2));
    }
    return s;
  }
  const compare = (a, b) => a.score - b.score;
  const kept = [];
  try {
    for (let it = 0; it < iterations; it++) {
      if (
        refineReserve &&
        ledger.events >= eventLimit - refineReserve &&
        ledger.feasible * 8 >= it
      ) {
        ledger.refine = true;
        break;
      }
      tick();
      ledger.iterations++;
      const groups = shuffle(model.groups, random),
        count = Math.min(groups.length, choose([3, 4, 5, 5]));
      if (count < 2) break;
      const cuts = random
          .sample(
            Array.from({ length: groups.length - 1 }, (_, i) => i + 1),
            count - 1,
          )
          .sort((a, b) => a - b),
        parts = [0, ...cuts, groups.length],
        columns = parts
          .slice(0, -1)
          .map((a, i) => groups.slice(a, parts[i + 1]));
      if (columns.some((c) => c.length > 4)) continue;
      const specs = new Map();
      let skipped = false;
      for (const col of columns) {
        const options = col.map((g) => {
          const ids = shuffle(members.get(g.id), random);
          return Array.from({ length: Math.min(4, ids.length) }, (_, i) =>
            panel(ids, i + 1, choose([14, 24, 32]), choose([8, 12, 20])),
          );
        });
        const combos = feasibleProducts(
          options,
          height - 24 - 14 * (col.length - 1),
          tick,
        ).sort((a, b) => a.width - b.width);
        if (!combos.length) {
          skipped = true;
          break;
        }
        const min = combos[0].width,
          selected = choose(
            combos.filter((p) => p.width <= min + choose([8, 22, 56])),
          );
        col.forEach((g, i) => specs.set(g.id, selected.ps[i]));
      }
      if (skipped) continue;
      const widths = columns.map((col) =>
          Math.max(...col.map((g) => specs.get(g.id).width)),
        ),
        heights = columns.map((col) =>
          col.reduce((s, g) => s + specs.get(g.id).height, 0),
        ),
        gap =
          (width - 40 - widths.reduce((a, b) => a + b, 0)) /
          (columns.length - 1);
      if (
        gap < 14 ||
        columns.some(
          (col, i) => heights[i] + 20 * (col.length - 1) > height - 24,
        )
      )
        continue;
      const xy = new Map(),
        frames = [];
      let x = 20;
      for (const [col, i] of columns.map((col, i) => [col, i])) {
        const gy = (height - 24 - heights[i]) / Math.max(1, col.length - 1);
        let y =
          col.length > 1
            ? 12
            : 12 +
              (height - 24 - heights[i]) *
                choose([0.05, 0.25, 0.5, 0.75, 0.95]);
        for (const g of col) {
          const spec = specs.get(g.id),
            xx = x + (widths[i] - spec.width) / 2;
          frames.push({
            ...structuredClone(g),
            x: xx,
            y,
            width: spec.width,
            height: spec.height,
          });
          for (const [id, p] of spec.xy)
            xy.set(id, { x: xx + p.x, y: y + p.y });
          y += spec.height + gy;
        }
        x += widths[i] + gap;
      }
      if (xy.size !== model.nodes.length)
        throw Error("ER_PANEL_SOURCE_COVERAGE");
      const score = cost(xy);
      ledger.feasible++;
      if (kept.length < keep || compare({ score }, kept.at(-1)) < 0) {
        const nodes = model.nodes
            .map((n) => n.id)
            .map((id) => ({
              ...structuredClone(glyphs.get(id)),
              ...xy.get(id),
            })),
          layout = {
            width,
            height,
            nodes,
            groups: model.groups.map((g) => frames.find((f) => f.id === g.id)),
            edges: [],
            stations: [],
            kind: "graph",
            presentation: { strategy: "dense-er-source-groups" },
          };
        kept.push({ score, generatedAtIteration: it, layout });
        kept.sort(compare);
        kept.length = Math.min(keep, kept.length);
      }
    }
  } catch (e) {
    if (!["ER_PANEL_EVENTS", "ER_PANEL_TIME"].includes(e.message)) throw e;
    ledger.exhausted = e.message;
  }
  for (const c of kept) {
    if (
      c.layout.nodes.length !== sourceNodes.size ||
      new Set(c.layout.nodes.map((n) => n.id)).size !== sourceNodes.size
    )
      throw Error("ER_PANEL_IDENTITY");
    for (const n of c.layout.nodes) {
      const clean = (o) =>
        Object.fromEntries(
          Object.entries(o).filter(([k]) => !["x", "y"].includes(k)),
        );
      if (!isDeepStrictEqual(clean(n), glyphs.get(n.id)))
        throw Error("ER_PANEL_GLYPH_MUTATION");
    }
  }
  return { applicable: true, candidates: kept, ledger };
}
