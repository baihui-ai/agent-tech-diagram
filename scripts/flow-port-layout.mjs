import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { denseBoard, decodeDensePaths } from "./dense-c4-board.mjs";
import { createRouteContentGuard } from "./route-content-integrity.mjs";
import { auditLayout } from "./quality.mjs";
import { orbitTracks } from "./er-track-clearance.mjs";
import { typography } from "./typography.mjs";

const runner = fileURLToPath(new URL("./native-flow/run.mjs", import.meta.url));
const limits = { expanded: 300000, routeCalls: 160, gridPrepCells: 16000000 };
const counters = () => ({ expanded: 0, routeCalls: 0, gridPrepCells: 0 });
export function denseFlowSearch(m) {
  const t = typography(m);
  if (
    m.type !== "flowchart" ||
    t.name !== 16 ||
    t.edge !== 12 ||
    m.composition.targetWidth !== 1920 ||
    m.composition.crossings !== "bridge" ||
    m.composition.focusDecoration === "ring" ||
    m.groups.length ||
    m.nodes.length < 32 ||
    m.nodes.length > 80 ||
    m.edges.length < 48 ||
    m.edges.length > 100 ||
    m.nodes.some(
      (n) =>
        !["decision", "process", "start", "end"].includes(n.kind) ||
        n.icon ||
        n.group,
    ) ||
    m.edges.some((e) => !e.label || e.from === e.to || e.kind !== "flow")
  )
    return null;
  const started = Date.now();
  return {
    started,
    deadline: started + 30000,
    edges: new Map(m.edges.map((e) => [e.id, counters()])),
    total: counters(),
    attempts: 0,
  };
}

// A diamond narrows linearly on either side of its horizontal center. Measure
// every line at its furthest painted corner before choosing the smallest shape.
function boxFor(n, tools, t) {
  const box = tools.measureAtWidth(n, 1, { decisionWrapWidth: 112 });
  if (n.kind !== "decision") return box;
  if (box.lines.length === 0 || box.icon) return box;
  const widths = box.lines.map((line) =>
    tools.textWidth(line.text, line.size, 700),
  );
  let best;
  for (let height = 72; height <= 116; height += 4) {
    let offset = -(box.contentHeight - 2 * t.paddingY) / 2,
      required = 0;
    for (const [i, line] of box.lines.entries()) {
      const center = offset + line.size / 2;
      const fraction =
        1 - (2 * (Math.abs(center) + line.size * 0.66 + 2)) / height;
      required =
        fraction > 0
          ? Math.max(required, (widths[i] + 9) / fraction)
          : Infinity;
      offset += line.size + t.nodeGap;
    }
    const score = required * (height + 25);
    if (Number.isFinite(score) && (!best || score < best.score))
      best = { width: Math.ceil(required), height, score };
  }
  return best ? { ...box, width: best.width, height: best.height } : box;
}
function labelFaces(m, tools, t) {
  return m.edges.map((e) => {
    const text = tools.edgeText(e, m),
      words = text.match(/[A-Za-z0-9_:/.-]+/g) ?? [];
    const longest = Math.max(
        0,
        ...words.map((w) => tools.textWidth(w, t.edge)),
      ),
      faces = [];
    for (const wrap of [68, 88, 108, 132, 164, 212, 400]) {
      const lines = tools.linesFor(text, Math.max(longest, wrap), t.edge),
        full = lines.join("\n");
      if (!faces.some((f) => f.text === full))
        faces.push({
          text: full,
          size: t.edge,
          width: Math.ceil(
            Math.max(...lines.map((s) => tools.textWidth(s, t.edge))) + 8,
          ),
          height: lines.length * (t.edge + t.edgeGap) + 6,
        });
    }
    return faces;
  });
}
function child(search, args, input) {
  const time = search.deadline - Date.now();
  if (time <= 0) return null;
  const r = spawnSync(process.execPath, ["--no-warnings", runner, ...args], {
    input,
    encoding: "utf8",
    timeout: time,
    maxBuffer: 4 * 1024 * 1024,
  });
  if (r.error || r.signal) search.deadline = 0;
  return r;
}
function place(m, tools, search, width, height) {
  const glyphs = m.nodes.map((n) => boxFor(n, tools, typography(m)));
  const columns = Math.min(
    glyphs.length,
    Math.floor((width - 16) / (Math.max(...glyphs.map((b) => b.width)) + 10)),
  );
  if (columns < 1) return null;
  const rows = Math.ceil(glyphs.length / columns),
    stepX = (width - 16) / columns,
    stepY = (height - 16) / rows;
  if (glyphs.some((b) => b.height + 10 > stepY)) return null;
  const index = new Map(m.nodes.map((n, i) => [n.id, i]));
  const input = [
    [glyphs.length, m.edges.length, width, height, columns],
    ...glyphs.map((b) => [b.width, b.height]),
    ...m.edges.map((e) => [index.get(e.from), index.get(e.to)]),
  ]
    .map((a) => a.join(" "))
    .join("\n");
  const r = child(search, ["place"], input);
  if (!r || r.status !== 0) return null;
  const work = /^FLOW_PLACEMENT (\d+) (\d+)$/m.exec(r.stderr),
    slots = r.stdout.trim().split(/\s+/).slice(1).map(Number);
  if (
    !work ||
    +work[1] > 20000 ||
    slots.length !== glyphs.length ||
    new Set(slots).size !== glyphs.length ||
    slots.some((s) => !Number.isInteger(s) || s < 0 || s >= columns * rows)
  )
    return null;
  search.placement = { swaps: +work[1], pairInspections: +work[2] };
  const nodes = glyphs.map((b, i) => ({
    ...b,
    x: 8 + stepX * ((slots[i] % columns) + 0.5) - b.width / 2,
    y: 8 + stepY * (Math.floor(slots[i] / columns) + 0.5) - b.height / 2,
  }));
  return {
    kind: "graph",
    width,
    height,
    nodes,
    edges: [],
    groups: [],
    presentation: {
      strategy: "flow-contour-ports",
      columns,
      rows,
      originalNodesUnchanged: true,
    },
  };
}
function routes(m, l, faces, pitch, tools, search, prior = []) {
  const w = Math.floor((l.width - 16) / pitch) + 1,
    h = Math.floor((l.height - 16) / pitch) + 1;
  const participants = m.edges.map((e) => search.edges.get(e.id)),
    cells = w * h;
  if (
    w < 1 ||
    h < 1 ||
    w > 600 ||
    h > 320 ||
    Date.now() >= search.deadline ||
    participants.some((u) => u.gridPrepCells + cells >= limits.gridPrepCells)
  )
    return [];
  search.total.gridPrepCells += cells;
  for (const u of participants) u.gridPrepCells += cells;
  const grid = denseBoard(
    m,
    l,
    pitch,
    faces,
    { ...tools, flowPorts: true },
    search.deadline,
    prior,
  );
  const caps = participants.map((u) => [
    limits.expanded - u.expanded,
    limits.routeCalls - u.routeCalls,
    limits.gridPrepCells - u.gridPrepCells,
  ]);
  if (caps.some((row) => row.some((v) => v <= 0))) return [];
  const aggregate = (i) => caps.reduce((sum, row) => sum + row[i], 0);
  const args = [
    "route",
    "895",
    pitch >= 10 ? "28" : "20",
    String(Math.min(2200000, aggregate(0))),
    pitch >= 10 ? "600" : "1",
    String(Math.min(4000, aggregate(1))),
    String(Math.min(240000000, aggregate(2))),
    caps.map((row) => row.join(",")).join("/"),
  ];
  const r = child(search, args, grid.body);
  if (!r) return [];
  const total = /^ER_WORK (\d+) (\d+) (\d+)$/m.exec(r.stderr ?? ""),
    shared = /^FLOW_SHARED (\d+)$/m.exec(r.stderr ?? "");
  const rows = [
    ...(r.stderr ?? "").matchAll(/^FLOW_EDGE (\d+) (\d+) (\d+) (\d+)$/gm),
  ];
  if (
    !shared ||
    !total ||
    rows.length !== participants.length ||
    rows.some((row, i) => +row[1] !== i)
  ) {
    search.deadline = 0;
    return [];
  }
  for (const [i, row] of rows.entries()) {
    const u = participants[i];
    u.expanded += +row[2];
    u.routeCalls += +row[3];
    u.gridPrepCells += +row[4] + Number(shared[1]);
  }
  search.total.expanded += +total[1];
  search.total.routeCalls += +total[2];
  search.total.gridPrepCells += +total[3];
  if (r.status !== 0 || Date.now() >= search.deadline) return [];
  return decodeDensePaths(r.stdout, m, grid.grid, faces, 0) ?? [];
}
export async function routeDenseFlow(m, tools, search) {
  const { renderSvg } = await import("./svg.mjs"),
    width = m.composition.targetWidth - 24;
  const empty = await renderSvg(
    { ...m, composition: { ...m.composition, showMascot: false } },
    { kind: "graph", width, height: 1, nodes: [], edges: [], groups: [] },
    "koala-orange",
  );
  const height = Math.floor(1081 - empty.naturalHeight);
  if (height <= 0) return null;
  const l = place(m, tools, search, width, height);
  if (!l) return null;
  const guard = createRouteContentGuard(m, structuredClone(l), {
    edgeText: tools.edgeText,
  });
  const faces = labelFaces(m, tools, typography(m));
  try {
    for (const pitch of [12, 10]) {
      if (Date.now() >= search.deadline) break;
      const placed = routes(m, l, faces, pitch, tools, search);
      if (!placed.length) continue;
      let ok = true;
      for (const [i, e] of m.edges.entries()) {
        if (placed.some((r) => r.id === e.id)) continue;
        let complete;
        for (const subPitch of [6, 4]) {
          complete = routes({ ...m, edges: [e] }, l, [faces[i]], subPitch, tools, search, placed)[0];
          if (complete) break;
        }
        if (!complete) { ok = false; break; }
        placed.push(complete);
      }
      if (!ok) continue;
      const byId = new Map(placed.map((r) => [r.id, r]));
      const candidate = { ...l, edges: m.edges.map((e) => byId.get(e.id)) };
      tools.finalize(candidate);
      if (Date.now() < search.deadline && !auditLayout(m, candidate).ok) {
        const orbSearch = { choices: 0, relaxations: 0, deadline: search.deadline };
        if (orbitTracks(m, candidate, orbSearch, 16).ok) tools.finalize(candidate);
      }
      if (Date.now() < search.deadline && guard.verify(candidate) && auditLayout(m, candidate).ok) {
        l.edges = candidate.edges;
        l.bridges = candidate.bridges;
        l.roundedCorners = candidate.roundedCorners;
        break;
      }
    }
    if (l.edges.length !== m.edges.length) return null;
  } catch (error) {
    if (error.message === "GRID_BUILD_DEADLINE") return null;
    throw error;
  }
  tools.finalize(l);
  if (
    Date.now() >= search.deadline ||
    !guard.verify(l) ||
    !auditLayout(m, l).ok
  )
    return null;
  l.presentation.routingWork = {
    elapsedMs: Date.now() - search.started,
    placement: search.placement,
    ...search.total,
    perEdge: Object.fromEntries(search.edges),
    graftAttempts: search.attempts,
  };
  return l;
}
