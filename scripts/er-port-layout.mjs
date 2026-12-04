import { reserveNumericReferenceWidth } from "./er-numeric-ref-width.mjs";
import { refineErTableOrders } from "./er-topology-order.mjs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { compactErRows } from "./er-inline-header.mjs";
import { deriveDenseErPanels } from "./dense-er-panels.mjs";
import { denseBoard, decodeDensePaths } from "./dense-c4-board.mjs";
import { exteriorRoutes, freeExteriorPort } from "./er-exterior.mjs";
import { orbitTracks } from "./er-track-clearance.mjs";
import { auditLayout } from "./quality.mjs";
import { typography } from "./typography.mjs";

const runner = fileURLToPath(new URL("./native-er/run.mjs", import.meta.url));
export function fitsErPorts(m) {
  const t = typography(m);
  if (
    m.type !== "er" ||
    m.composition.crossings !== "bridge" ||
    t.edge !== 12 ||
    m.nodes.length < 24 ||
    m.nodes.length > 72 ||
    m.edges.length < 32 ||
    m.edges.length > 100 ||
    m.groups.length < 3 ||
    m.groups.length > 8
  )
    return false;
  const groups = new Set(m.groups.map((g) => g.id));
  return (
    !m.groups.some((g) => g.parent || !m.nodes.some((n) => n.group === g.id)) &&
    m.nodes.every((n) => groups.has(n.group)) &&
    m.edges.every((e) => e.from !== e.to)
  );
}

function edgeFaces(m, tools) {
  const t = typography(m);
  return m.edges.map((e) => {
    const text = tools.edgeText(e, m),
      words = text.match(/[A-Za-z0-9_:/.-]+(?:\s+·)?/g) ?? [],
      longest = Math.max(0, ...words.map((w) => tools.textWidth(w, t.edge))),
      faces = [];
    for (const width of [68, 88, 126, 164, 240, 400]) {
      const lines = tools.linesFor(text, Math.max(longest, width), t.edge),
        full = lines.join("\n");
      if (!faces.some((f) => f.text === full))
        faces.push({
          text: full,
          size: t.edge,
          width: Math.ceil(
            Math.max(...lines.map((w) => tools.textWidth(w, t.edge))) + 8,
          ),
          height: lines.length * (t.edge + t.edgeGap) + 6,
        });
    }
    return faces;
  });
}

function projection(m, l, search) {
  const points = new Map(
    l.nodes.map((n) => [n.id, { x: n.x + n.width / 2, y: n.y + n.height / 2 }]),
  );
  const orient = (a, b, c) =>
    (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  let crossings = 0,
    distance = 0;
  for (const [i, e] of m.edges.entries()) {
    const a = points.get(e.from),
      b = points.get(e.to);
    distance += Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
    for (let j = 0; j < i; j++) {
      if (search.panelEvents >= 2000000) return null;
      search.panelEvents++;
      const f = m.edges[j];
      if (
        e.from === f.from ||
        e.to === f.from ||
        e.from === f.to ||
        e.to === f.to
      )
        continue;
      const c = points.get(f.from),
        d = points.get(f.to);
      if (
        orient(a, b, c) * orient(a, b, d) < 0 &&
        orient(c, d, a) * orient(c, d, b) < 0
      )
        crossings++;
    }
  }
  return { crossings, distance, l };
}

function gridFor(m, l, pitch, faces, tools, search, prior = []) {
  const w = Math.floor((l.width - 16) / pitch) + 1,
    h = Math.floor((l.height - 16) / pitch) + 1;
  if (
    w < 1 ||
    h < 1 ||
    w > 600 ||
    h > 320 ||
    Date.now() >= search.deadline ||
    search.gridPrepCells + w * h > 240000000
  )
    return null;
  search.gridPrepCells += w * h;
  return denseBoard(m, l, pitch, faces, tools, search.deadline, prior);
}
function runGrid(m, grid, faces, search, rounds, cap) {
  const time = search.deadline - Date.now(),
    expanded = Math.min(cap, 4000000 - search.expanded),
    calls = 4000 - search.routeCalls,
    prep = 240000000 - search.gridPrepCells;
  if (!grid || time <= 0 || expanded <= 0 || calls <= 0 || prep <= 0) return [];
  const r = spawnSync(
    process.execPath,
    [
      "--no-warnings",
      runner,
      "895",
      "28",
      String(expanded),
      String(rounds),
      String(calls),
      String(prep),
    ],
    {
      input: grid.body,
      encoding: "utf8",
      timeout: time,
      maxBuffer: 4 * 1024 * 1024,
    },
  );
  const work = /^ER_WORK (\d+) (\d+) (\d+)$/m.exec(r.stderr ?? "");
  if (!work) {
    search.deadline = 0;
    return [];
  }
  search.expanded += Number(work[1]);
  search.routeCalls += Number(work[2]);
  search.gridPrepCells += Number(work[3]);
  if (r.status !== 0 || Date.now() >= search.deadline) return [];
  return decodeDensePaths(r.stdout, m, grid.grid, faces, 0) ?? [];
}

export async function routeDenseEr(m, tools, width, height, search) {
  if (!fitsErPorts(m)) return null;
  const glyph = new Map(
    m.nodes.map((n) => [
      n.id,
      reserveNumericReferenceWidth(
        n,
        compactErRows(m, n, tools.measureAtWidth(n, 640), tools, { fieldColumns: 1 }),
        tools,
      ),
    ]),
  );
  // Scoring each retained layout examines one event per unordered pair of
  // relationships. Reserve that exact work inside the existing shared limit.
  const keep = 20;
  const pairEvents = (m.edges.length * (m.edges.length - 1)) / 2;
  const placed = deriveDenseErPanels(m, glyph, tools, {
    keep,
    refineReserve: 225000,
    eventLimit: 2000000 - keep * pairEvents,
    width,
    height,
    deadline: search.deadline,
  });
  if (!placed.applicable) return null;
  search.panelEvents = placed.ledger.events;
  search.choices = 0;
  search.relaxations = 0;
  search.exteriorTrials = 0;
  const ranked = placed.candidates
      .map((c) => projection(m, c.layout, search))
      .filter(Boolean)
      .sort((a, b) => a.crossings - b.crossings || a.distance - b.distance),
    faces = edgeFaces(m, tools);
  // When packing has found many feasible arrangements, exchange tables in the
  // leading panels before spending the path budget. Sparse portfolios retain
  // their wider set of unmodified candidates.
  let ordered = ranked;
  if (placed.ledger.refine) {
    const frontier = ranked.slice(0, 5);
    const refined = refineErTableOrders(
      m,
      frontier,
      search,
      2000000 - frontier.length * pairEvents,
    )
      .map((layout) => projection(m, layout, search))
      .filter(Boolean)
      .sort((a, b) => a.crossings - b.crossings || a.distance - b.distance);
    if (refined.length) ordered = refined.slice(0, 1);
  }
  let best;
  for (const c of ordered.slice(0, 5)) {
    const g = gridFor(m, c.l, 12, faces, tools, search),
      paths =
        ordered !== ranked ? [] : runGrid(m, g, faces, search, 1, 450000);
    if (!g || Date.now() >= search.deadline) return null;
    if (!best || paths.length > best.paths.length) best = { g, l: c.l, paths };
  }
  if (!best) return null;
  const l = best.l;
  const complete = runGrid(m, best.g, faces, search, 600, 1900000);
  l.edges = complete.length > best.paths.length ? complete : best.paths;
  for (const [i, e] of m.edges.entries()) {
    if (l.edges.some((row) => row.id === e.id)) continue;
    const single = { ...m, edges: [e] };
    for (const pitch of [6, 4]) {
      const g = gridFor(single, l, pitch, [faces[i]], tools, search, l.edges);
      const path = runGrid(single, g, [faces[i]], search, 1, 150000)[0];
      if (path) {
        l.edges.push(path);
        break;
      }
    }
    if (Date.now() >= search.deadline) break;
  }
  const accept = (layout) => {
    if (Date.now() >= search.deadline || layout.edges.length !== m.edges.length)
      return null;
    // A fine-grid or exterior repair can finish an earlier foreign key last.
    // Restore source order before computing bridges and the SVG paint order.
    const byId = new Map(layout.edges.map(edge => [edge.id, edge]));
    if (!m.edges.every(edge => byId.has(edge.id))) return null;
    layout.edges = m.edges.map(edge => byId.get(edge.id));
    tools.finalize(layout);
    if (!auditLayout(m, layout).ok || Date.now() >= search.deadline)
      return null;
    for (const edge of layout.edges)
      for (const other of layout.edges)
        if (other.id !== edge.id)
          for (const lb of other.labels ?? [])
            for (let k = 1; k < edge.points.length; k++) {
              const a = edge.points[k - 1],
                b = edge.points[k];
              if (
                a.x === b.x
                  ? a.x > lb.x - 1 && a.x < lb.x + lb.width + 1 && Math.max(a.y, b.y) > lb.y - 1 && Math.min(a.y, b.y) < lb.y + lb.height + 1
                  : a.y === b.y && a.y > lb.y - 1 && a.y < lb.y + lb.height + 1 && Math.max(a.x, b.x) > lb.x - 1 && Math.min(a.x, b.x) < lb.x + lb.width + 1
              )
                return null;
            }
    const { deadline, started, ...counters } = search;
    layout.presentation.routingWork = {
      ...counters,
      elapsedMs: Date.now() - started,
    };
    return layout;
  };
  const direct = accept(l);
  if (direct) return direct;
  if (l.edges.length === m.edges.length && Date.now() < search.deadline && orbitTracks(m, l, search, 16).ok)
    return accept(l);
  const missing = m.edges.filter((e) => !l.edges.some((v) => v.id === e.id));
  if (missing.length === 1 && search.routeCalls < 4000) {
    const e = missing[0],
      facesForEdge = faces[m.edges.indexOf(e)];
    for (const step of [24, 36, 12, 48]) {
      const trial = structuredClone(l);
      if (!freeExteriorPort(trial, e, step)) continue;
      tools.finalize(trial);
      for (const edge of exteriorRoutes(
        m,
        trial,
        e,
        facesForEdge,
        tools,
        search,
      )) {
        const candidate = {
          ...trial,
          edges: structuredClone([...trial.edges, edge]),
        };
        tools.finalize(candidate);
        if (orbitTracks(m, candidate, search, 16).ok) {
          const result = accept(candidate);
          if (result) return result;
        }
        if (
          search.relaxations >= 5000000 ||
          search.choices >= 20000 ||
          Date.now() >= search.deadline
        )
          break;
      }
      if (
        Date.now() >= search.deadline ||
        search.expanded >= 4000000 ||
        search.routeCalls >= 4000
      )
        break;
    }
  }
  return null;
}
