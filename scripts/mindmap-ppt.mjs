import { mkdir, mkdtemp, writeFile, rename } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { renderMindMap } from '../gallery/mindmap.mjs';

/**
 * Atomic generation-directory publisher for Mind Map diagrams (svg + png + interactive html + report.json).
 * Mirrors panorama-ppt.mjs atomic publication & path remapping semantics.
 */
export async function renderMindMapPpt(model, output, options = {}) {
  const root = resolve(output);
  await mkdir(root, { recursive: true });
  const stage = await mkdtemp(join(root, '.mindmap-'));

  const modelJson = JSON.stringify(model, null, 2) + '\n';
  await writeFile(join(stage, 'source.model.json'), modelJson, 'utf8');
  await writeFile(
    join(stage, 'source.meta.json'),
    JSON.stringify({
      kind: 'original-source-model',
      type: 'mindmap',
      sha256: createHash('sha256').update(modelJson).digest('hex'),
    }, null, 2) + '\n',
    'utf8',
  );

  let raw;
  try {
    raw = await renderMindMap(model, {
      style: options.style,
      outline: options.outline,
      layout: options.layout,
      width: options.explicitWidth ? options.width : undefined,
      png: options.png !== false,
      interactive: options.interactive !== false,
      respectCollapsed: Boolean(options.respectCollapsed),
      out: join(stage, 'diagram'),
    });
  } catch (err) {
    const failed = {
      ok: false,
      type: 'mindmap',
      error: err.message,
      diagnostic: stage,
      sourceModel: join(stage, 'source.model.json'),
      entryReport: join(root, 'report.json'),
    };
    const tmp = join(root, 'report.' + randomUUID() + '.tmp');
    await writeFile(tmp, JSON.stringify(failed, null, 2) + '\n', 'utf8');
    await rename(tmp, join(root, 'report.json'));
    return failed;
  }

  const generation = join(root, 'generation-' + randomUUID());
  const remap = (v) =>
    typeof v === 'string'
      ? v === stage
        ? generation
        : v.startsWith(stage + '/')
          ? generation + v.slice(stage.length)
          : v
      : Array.isArray(v)
        ? v.map(remap)
        : v && typeof v === 'object'
          ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, remap(x)]))
          : v;

  const report = remap({
    ...raw,
    sourceModel: join(stage, 'source.model.json'),
    sourceMetadata: join(stage, 'source.meta.json'),
    report: join(stage, 'diagram.report.json'),
    publication: {
      mode: 'atomic-generation-directory',
      directory: stage,
    },
    entryReport: join(root, 'report.json'),
  });

  await writeFile(join(stage, 'diagram.report.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');
  await rename(stage, generation);

  const tmp = join(root, 'report.' + randomUUID() + '.tmp');
  await writeFile(tmp, JSON.stringify(report, null, 2) + '\n', 'utf8');
  await rename(tmp, join(root, 'report.json'));
  return report;
}
