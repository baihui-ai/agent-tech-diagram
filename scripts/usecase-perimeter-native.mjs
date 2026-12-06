import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import {
  isPerimeterUsecaseEligible,
  perimeterUsecaseGeometries,
} from './usecase-perimeter-geometry.mjs';
import { createRouteContentGuard } from './route-content-integrity.mjs';
import { placeRelationalLabels } from './relational-label-plan.mjs';
import { auditLayout } from './quality.mjs';
import { groupHeaderMetrics } from './typography.mjs';
export { isPerimeterUsecaseEligible };
/** Current model/current live measures only. No layout JSON, fixture selector, cache,
 * filename or previous solution input is accepted by this production adapter. */
export function layoutCurrentPerimeterUsecase(m, measures, tools, { width, height } = {}) {
  if (!isPerimeterUsecaseEligible(m))
    return { applicable: false, ok: false, reason: 'USECASE_NATIVE_NOT_APPLICABLE' };
  if (
    !['measureAtWidth', 'edgeText', 'textWidth', 'linesFor', 'finalize'].every(
      (k) => typeof tools[k] === 'function',
    ) ||
    !Number.isFinite(width) ||
    !Number.isFinite(height)
  )
    throw Error('USECASE_NATIVE_TRUSTED_TOOLS');
  const original = structuredClone(m),
    started = Date.now(),
    hardDeadline = Math.min(started + 20000, tools.deadline ?? Infinity),
    ledger = {
      geometryPreparationLimitMs: 30000,
      candidateLimit: 8,
      legacyReplacementSlots: 24,
      nativeCalls: 0,
      phaseResults: [],
      nativeExpanded:
        'unavailable; native process resource ledger is NOT an A* expansion equivalence',
    };
  const notify = (row) => {
    ledger.phaseResults.push(row);
    tools.onDiagnostic?.({ strategy: 'source-perimeter-native-usecase', ...row });
  };
  let result;
  try {
    const currentMeasures = new Map(m.nodes.map((n) => [n.id, tools.measureAtWidth(n, 1)])),
      prepared = perimeterUsecaseGeometries(m, currentMeasures, {
        width,
        height,
        deadline: Math.min(hardDeadline, started + 8000),
      });
    ledger.geometry = prepared.ledger;
    notify({
      phase: 'perimeter-usecase-geometries',
      count: prepared.geometries.length,
      elapsedMs: Date.now() - started,
    });
    for (const [rank, geometry] of prepared.geometries.entries()) {
      if (rank >= 8 || Date.now() >= hardDeadline) break;
      const deadline = Math.min(hardDeadline, Date.now() + 8000),
        integrity = createRouteContentGuard(m, geometry, { edgeText: tools.edgeText });
      if (!integrity.entryValid) throw Error('USECASE_NATIVE_TRUSTED_ENTRY');
      const head = groupHeaderMetrics(m),
        headers = geometry.groups.map((g) => ({
          x: g.x + 10,
          y: g.y + 4,
          width: tools.textWidth(m.groups.find((s) => s.id === g.id).label, head.font, 650) + 10,
          height: 32,
        })),
        payload = JSON.stringify({ model: m, geometry, headers });
      if (payload.length > 8000000) throw Error('USECASE_NATIVE_PAYLOAD_LIMIT');
      ledger.nativeCalls++;
      const child = spawnSync(
        process.execPath,
        [
          '--max-old-space-size=256',
          fileURLToPath(new URL('./usecase-native-route-child.mjs', import.meta.url)),
        ],
        {
          input: payload,
          encoding: 'utf8',
          timeout: Math.max(1, deadline - Date.now()),
          killSignal: 'SIGKILL',
          maxBuffer: 16000000,
        },
      );
      if (child.status !== 0) {
        notify({
          phase: 'perimeter-usecase-native-refusal',
          rank,
          exit: child.status,
          reason: child.error?.code ?? child.stderr.slice(-400),
        });
        continue;
      }
      const answer = JSON.parse(child.stdout);
      if (
        answer.inputSha256 !== createHash('sha256').update(payload).digest('hex') ||
        answer.ok !== true ||
        Date.now() > deadline
      )
        throw Error('USECASE_NATIVE_CHILD_BINDING');
      const candidate = answer.layout;
      notify({ phase: 'perimeter-usecase-native-result', rank, ledger: answer.ledger });
      if (
        !integrity.entryUnchanged() ||
        !isDeepStrictEqual(candidate.nodes, geometry.nodes) ||
        !isDeepStrictEqual(candidate.groups, geometry.groups) ||
        candidate.width !== geometry.width ||
        candidate.height !== geometry.height
      )
        throw Error('USECASE_NATIVE_GEOMETRY_MUTATION');
      tools.finalize(candidate);
      const physical = auditLayout(m, candidate);
      notify({ phase: 'perimeter-usecase-physical', rank, audit: physical });
      if (!physical.ok || Date.now() >= deadline) continue;
      const labels = placeRelationalLabels(
        m,
        candidate,
        { ...tools, labelSize: 12, contextLabelFit: 'dense' },
        { wrapWidth: 80, deadline },
      );
      notify({ phase: 'perimeter-usecase-full-labels', rank, ...labels });
      if (!labels.ok || !integrity.verify(candidate) || Date.now() >= deadline) continue;
      tools.finalize(candidate);
      const audit = auditLayout(m, candidate);
      if (audit.ok && integrity.verify(candidate) && Date.now() < deadline) {
        candidate.presentation = {
          ...candidate.presentation,
          nativeRouting: {
            engine: 'libavoid-js',
            version: '0.5.0-beta.8',
            parameters: { idealNudgingDistance: 21, shapeBufferDistance: 14 },
            originalRelationships: m.edges.length,
            completeFullLabels: true,
          },
          sourceComplete: true,
        };
        result = { applicable: true, ok: true, layout: candidate, audit, fullSourceLabels: true };
        break;
      }
      notify({ phase: 'perimeter-usecase-final-refusal', rank, audit });
    }
  } catch (error) {
    if (
      error instanceof ReferenceError ||
      error instanceof TypeError ||
      /MUTATION|BINDING|TRUSTED_ENTRY/.test(error.message)
    )
      throw error;
    notify({ phase: 'perimeter-usecase-refused', reason: error.message });
  } finally {
    if (!isDeepStrictEqual(m, original)) throw Error('USECASE_NATIVE_SOURCE_MUTATION');
    ledger.elapsedMs = Date.now() - started;
  }
  return result
    ? { ...result, ledger }
    : {
        applicable: true,
        ok: false,
        reason:
          Date.now() >= hardDeadline
            ? 'USECASE_NATIVE_DEADLINE_UNKNOWN'
            : 'USECASE_NATIVE_NO_COMPLETE_SAFE_CANDIDATE',
        ledger,
      };
}
export async function oneScreenPerimeterUsecaseLayout(m, measures, tools) {
  if (!isPerimeterUsecaseEligible(m)) return null;
  const { renderSvg } = await import('./svg.mjs'),
    width = m.composition.targetWidth - 24,
    page = await renderSvg(
      { ...m, composition: { ...m.composition, showMascot: false } },
      { kind: 'graph', width, height: 1, nodes: [], groups: [], edges: [] },
      'koala-orange',
    ),
    height = Math.floor(1080 - (page.naturalHeight - 1));
  const result = layoutCurrentPerimeterUsecase(m, measures, tools, { width, height });
  tools.onDiagnostic?.({
    phase: 'perimeter-usecase-controller',
    ok: result.ok,
    reason: result.reason,
    ledger: result.ledger,
  });
  return result.ok ? result.layout : null;
}
