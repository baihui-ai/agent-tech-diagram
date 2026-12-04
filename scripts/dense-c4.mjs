import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { denseC4Placement } from './dense-c4-placement.mjs';
import { denseBoard, decodeDensePaths } from './dense-c4-board.mjs';
import { separateDenseTracks } from './dense-track-clearance.mjs';
import { createRouteContentGuard } from './route-content-integrity.mjs';
import { auditLayout } from './quality.mjs';
import { typography } from './typography.mjs';
const execute = promisify(execFile),
  runner = fileURLToPath(new URL('./native-dense/run.mjs', import.meta.url));
function compactTypeRow(m, n, box, tools) {
  const header = box.inlineC4Header,
    lines = box.lines;
  if (
    !header?.kindRow ||
    lines.length !== 4 ||
    header.pairedDescriptionTechnology ||
    lines[3].text !== n.technology ||
    lines[2].text !== n.description
  )
    return box;
  const kw = tools.textWidth(lines[1].text, lines[1].size),
    tw = tools.textWidth(lines[3].text, lines[3].size),
    t = typography(m);
  if (kw + tw + 14 + 2 * t.paddingX > box.width) return box;
  const start = (box.width - kw - tw - 14) / 2,
    y = header.positions[1].y,
    positions = [...header.positions];
  positions[1] = { x: start, y, anchor: 'start' };
  positions[3] = { x: start + kw + 14, y, anchor: 'start' };
  const height = box.height - lines[3].size - t.nodeGap;
  return {
    ...box,
    height,
    contentHeight: height,
    inlineC4Header: {
      ...header,
      positions,
      savedHeight: header.originalHeight - height,
      pairedTypeTechnology: true,
    },
  };
}
export async function routeDenseC4(m, tools, width, height, nodeBoxes, profiles, deadline, budget) {
  const boxes = new Map(m.nodes.map((n) => [n.id, compactTypeRow(m, n, nodeBoxes.get(n.id), tools)]));
  const placement = denseC4Placement(m, boxes, width, height);
  if (!placement) return null;
  const dir = await mkdtemp(join(tmpdir(), 'agent-c4-grid-'));

  async function native(name, seed, body) {
    if (Date.now() >= deadline) return null;
    const input = join(dir, 'input'),
      output = join(dir, 'output'),
      diag = join(dir, 'diagnostic');
    await writeFile(input, body);
    try {
      await execute(
        process.execPath,
        [runner, name, String(seed), String(5000000 - budget.expanded), input, output, diag],
        { timeout: Math.max(1, deadline - Date.now()), killSignal: 'SIGKILL' },
      );
    } catch (e) {
      if (e.code === 3 || e.killed || e.signal) {
        budget.expanded = 5000000;
        return null;
      }
      throw e;
    }
    const diagnostics = await readFile(diag, 'utf8');
    if (name === 'paths') {
      const match = /USED (\d+)/.exec(diagnostics);
      if (!match) {
        budget.expanded = 5000000;
        return null;
      }
      budget.expanded += Number(match[1]);
      if (budget.expanded > 5000000) return null;
    }
    return readFile(output, 'utf8');
  }
  try {
    const order = await native('slots', 12476, placement.placementInput);
    if (!order) return null;
    const indices = order.trim().split(/\s+/).map(Number);
    if (
      indices.length !== m.nodes.length ||
      new Set(indices).size !== indices.length ||
      indices.some((i) => !Number.isInteger(i) || i < 0 || i >= indices.length)
    )
      return null;
    const layout = placement.layout(indices),
      guard = createRouteContentGuard(m, layout, { edgeText: tools.edgeText });
    if (!guard.entryValid) return null;
    async function route(edges, pitch, faces, prior) {
      const partial = { ...m, edges },
        { body, grid } = denseBoard(partial, layout, pitch, faces, tools, deadline, prior);
      const log = await native('paths', 895, body);
      return log && decodeDensePaths(log, partial, grid, faces);
    }
    const coarse = await route(m.edges, 10.5, profiles, []);
    if (!coarse || Date.now() >= deadline) return null;
    const done = new Map(coarse.map((e) => [e.id, e]));
    const pending = m.edges.filter((e) => !done.has(e.id));
    if (pending.length) {
      if (pending.length !== 1) return null;
      const i = m.edges.indexOf(pending[0]),
        fine = await route(pending, 3.5, [profiles[i]], coarse);
      if (fine?.length !== 1) return null;
      done.set(fine[0].id, fine[0]);
    }
    const candidate = { ...layout, edges: m.edges.map((e) => done.get(e.id)) };
    tools.finalize(candidate);
    if (!(await separateDenseTracks(m, candidate, deadline))) return null;
    tools.finalize(candidate);
    return Date.now() <= deadline &&
      guard.verify(candidate) &&
      auditLayout(m, candidate).ok &&
      Date.now() <= deadline
      ? candidate
      : null;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
