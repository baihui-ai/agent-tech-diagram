import { calendarGeometry } from "./calendar-geometry.mjs";
import { placeCalendarHeaders } from "./calendar-headers.mjs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { auditLayout } from "./quality.mjs";
import {
  computeGanttBridges,
  ganttRouteContacts,
} from "./one-screen-gantt-router.mjs";
import { attachGanttAliases, edgeAlias } from "./one-screen-gantt.mjs";
import { prepareTypography, typography } from "./typography.mjs";
import { calendarDay } from "./model.mjs";
import { scheduleGraph } from "./schedule.mjs";
const runtimeScript = fileURLToPath(
  new URL("./native-calendar/run.mjs", import.meta.url),
);
const execute = promisify(execFile);

// Preserve the original global budget when the previous renderer tries a fallback.
// A killed child cannot report its work, so the caller must finish this attempt.
async function solveTracks(board, search) {
  const remaining = search.deadline - Date.now();
  if (remaining <= 0) return null;
  const directory = await mkdtemp(join(tmpdir(), "calendar-track-"));
  const input = join(directory, "input"),
    output = join(directory, "output"),
    diagnostics = join(directory, "diagnostics");
  try {
    await writeFile(input, board);
    let completed = true;
    try {
      await execute(
        process.execPath,
        [runtimeScript, input, output, diagnostics],
        { timeout: remaining, maxBuffer: 64 * 1024 },
      );
    } catch {
      completed = false;
    }
    const ledger = await readFile(diagnostics, "utf8").catch(() => "");
    const line = /^calendar-work (\d+) (\d+) (\d+) (\d+) (\d+) (\d+)$/mu.exec(
      ledger,
    );
    if (!line) {
      search.deadline = 0;
      return null;
    }
    const [expanded, prepared, calls, templates, scored, local] = line
      .slice(1)
      .map(Number);
    search.expanded += expanded;
    search.gridPrepCells += prepared;
    search.routeCalls += calls;
    if (
      !completed ||
      Date.now() >= search.deadline ||
      expanded !== scored + local ||
      templates > prepared ||
      search.expanded > 4000000 ||
      search.gridPrepCells > 240000000 ||
      search.routeCalls > 4000
    )
      return null;
    const result = JSON.parse(await readFile(output, "utf8"));
    if (!Array.isArray(result.paths) || !Array.isArray(result.labels))
      return null;
    return {
      ...result,
      work: {
        expanded,
        gridPrepCells: prepared,
        routeCalls: calls,
        templateChecks: templates,
        scoredCandidates: scored,
        localExpansions: local,
      },
    };
  } finally {
    await rm(directory, { force: true, recursive: true });
  }
}
export async function compactCalendar(m, tools, search) {
  if (
    m.type !== "gantt" ||
    !typography(m).explicit ||
    typography(m).body !== 12 ||
    !m.edges.length ||
    m.edges.length > 120 ||
    !m.groups.length ||
    m.groups.length > 8 ||
    !m.nodes.length ||
    m.composition.crossings !== "bridge" ||
    !m.composition.targetWidth ||
    m.nodes.length > 80 ||
    m.groups.some((g) => g.parent || !m.nodes.some((n) => n.group === g.id)) ||
    m.nodes.some(
      (n) =>
        n.kind !== "task" ||
        !n.group ||
        n.description ||
        n.icon ||
        n.english ||
        n.status ||
        n.assumption ||
        (n.details ?? []).length,
    ) ||
    m.edges.some((e) => e.dependencyType !== "FS")
  )
    return null;
  const nodeIds = new Set(m.nodes.map((n) => n.id)),
    groupIds = new Set(m.groups.map((g) => g.id));
  if (
    nodeIds.size !== m.nodes.length ||
    groupIds.size !== m.groups.length ||
    m.nodes.some((n) => !groupIds.has(n.group)) ||
    m.edges.some((e) => !nodeIds.has(e.from) || !nodeIds.has(e.to))
  )
    return null;
  const data = m.nodes.map((n) => {
    const b = tools.measureAtWidth(n, 1500);
    return {
      n,
      b,
      body: b.lines
        .slice(1)
        .map((l) => l.text)
        .join(" "),
    };
  });
  const index = m.edges.map((e, i) => {
    let text = tools.edgeText(e, m);
    if (e.label === (e.dependencyType ?? "FS"))
      text = text.replace(/^[^·]+·\s*/u, "");
    return (
      edgeAlias(i) + " [" + e.id + "] " + e.from + "→" + e.to + " · " + text
    );
  });
  const dates = m.nodes.flatMap((n) => [
      calendarDay(n.start),
      calendarDay(n.end) + 1,
    ]),
    first = Math.min(...dates),
    last = Math.max(...dates),
    iso = (d) => new Date(d * 86400000).toISOString().slice(0, 10);
  // Each day needs a readable axis interval. Reject a long calendar before
  // expanding/formatting its date range, and let the general renderer handle it.
  if (
    !Number.isFinite(first) ||
    !Number.isFinite(last) ||
    last <= first ||
    last - first > Math.floor(m.composition.maxWidth / 16)
  )
    return null;
  await prepareTypography(m, {
    texts: [
      ...data.flatMap((v) => [v.n.id, v.n.label, v.body]),
      ...index,
      ...Array.from({ length: last - first + 1 }, (_, i) => iso(first + i)),
    ],
  });
  const idW =
      Math.ceil(Math.max(...data.map((v) => tools.textWidth(v.n.id, 12)))) + 10,
    nameW =
      Math.ceil(
        Math.max(...data.map((v) => tools.textWidth(v.n.label, 16, 700))),
      ) + 16,
    bodyW =
      Math.ceil(Math.max(...data.map((v) => tools.textWidth(v.body, 12)))) + 12,
    tableWidth = idW + nameW + bodyW + 16;
  const chartOrigin = Math.ceil((tableWidth + 105) / 10) * 10;

  const { renderSvg } = await import("./svg.mjs");
  const empty = await renderSvg(
    { ...m, composition: { ...m.composition, showMascot: false } },
    {
      width: m.composition.maxWidth - 24,
      height: 1,
      nodes: [],
      groups: [],
      edges: [],
      ticks: [],
      kind: "gantt",
    },
    "koala-orange",
  );
  const body = Math.floor((1080 - (empty.naturalHeight - 1)) / 5) * 5;
  const widthBudget = m.composition.maxWidth - 24;
  const maxIndex = Math.max(...index.map((v) => tools.textWidth(v, 12)));
  const indexReserve = Math.max(199, Math.ceil(maxIndex) + 22);
  const geom = calendarGeometry(m, {
    width: widthBudget,
    height: body,
    origin: chartOrigin,
    indexWidth: indexReserve,
  });
  if (
    !geom ||
    geom.nodes.some((bar) => tools.textWidth(bar.id, 12) + 4 > bar.width) ||
    10 + 28 * m.nodes.length > body ||
    12 + 19 * index.length > body
  )
    return null;
  const unit = geom.unit;
  const solved = await solveTracks(geom.board, search);
  if (
    !solved ||
    solved.paths.length !== m.edges.length ||
    solved.labels.length !== m.edges.length
  )
    return null;
  const { paths, labels: pickedLabels } = solved;
  const width = m.composition.maxWidth - 24,
    indexCell = width - geom.width - 12,
    idxTop = 12,
    height = geom.height;
  if (index.some((v) => tools.textWidth(v, 12) + 6 > indexCell)) return null;
  const all = new Map(geom.nodes.map((n) => [n.id, n]));
  const nodes = data.map(({ n, b, body }, i) => {
    const real = all.get(n.id);
    const top = 10 + i * 28;
    return {
      ...b,
      ...real,
      contentHeight: 28,
      textBox: { x: 12, y: top, width: tableWidth, height: 28 },
      lines: [
        { text: n.label, role: "name", size: 16 },
        { text: n.id, size: 12 },
        { text: body, size: 12 },
      ],
      inlineGanttCaption: {
        positions: [
          { x: idW + nameW / 2, y: 14 },
          { x: idW / 2, y: 14 },
          { x: idW + nameW + bodyW / 2 + 8, y: 14 },
        ],
      },
      sharedCalendarTask: true,
      ganttBarIdentifier: {
        text: n.id,
        size: 12,
        x: real.x + real.width / 2,
        y: real.y + real.height / 2,
      },
    };
  });
  const ticks = [];
  const endX = chartOrigin + (last - first) * unit;
  for (let d = first; d < last; d += 7) {
    const x = chartOrigin + (d - first) * unit;
    if (endX - x < 72) continue;
    ticks.push({
      x,
      y: 17,
      lineTop: 24,
      lineBottom: geom.height - 5,
      text: iso(d),
    });
  }
  ticks.push({
    x: endX,
    labelX: endX,
    anchor: "end",
    y: 17,
    lineTop: 24,
    lineBottom: geom.height - 5,
    text: iso(last - 1),
  });
  const edges = m.edges.map((e, i) => ({
    id: e.id,
    points: paths[i].map(([x, y]) => ({ x, y })),
    labels: [],
  }));
  const l = {
    kind: "gantt",
    nodes,
    groups: geom.groups,
    edges,
    ticks,
    width,
    height,
    ...(m.criticalPath ? { criticalPath: scheduleGraph(m) } : {}),
    presentation: {
      strategy: "grouped-calendar-date-tracks",
      sourceScale: 1,
      calendarUnit: unit,
      routingWork: solved.work,
      dependencyLabels:
        "printed-letter-edge-alias-and-complete-dependency-index",
    },
  };
  l.bridges = computeGanttBridges(m, l);
  if (auditLayout(m, l).findings.length || ganttRouteContacts(m, l).length)
    return null;
  l.ganttAliasSuggestions = Object.fromEntries(
    m.edges.map((e, i) => [e.id, pickedLabels[i]]),
  );
  if (!attachGanttAliases(m, l, tools)) return null;
  delete l.ganttAliasSuggestions;
  for (const [i, e] of edges.entries())
    e.labels.push({
      x: geom.width + 8,
      y: idxTop + i * 19,
      width: indexCell,
      height: 16,
      text: index[i],
      size: 12,
      owner: e.id,
    });
  if (
    !placeCalendarHeaders(m, l, tools) ||
    auditLayout(m, l).findings.length ||
    Date.now() >= search.deadline
  )
    return null;
  return l;
}
