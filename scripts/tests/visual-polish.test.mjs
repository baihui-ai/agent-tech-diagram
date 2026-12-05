import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {validateModel} from '../model.mjs';
import {screenCandidates, renderScreenDiagram} from '../screen-render.mjs';
import {layoutModel} from '../layout.mjs';
import {renderSvg} from '../svg.mjs';
import {validateLandscape} from '../../gallery/domain-landscape.mjs';

function makeFlowModel(edgeCount = 2) {
  const nodes = [
    {id: 's', label: '开始', kind: 'start', evidence: ['s1']},
    {id: 'e', label: '结束', kind: 'end', evidence: ['s1']},
  ];
  const edges = [];
  for (let i = 0; i < Math.max(1, edgeCount - 1); i++) {
    nodes.push({id: `p${i}`, label: `处理${i}`, kind: 'process', evidence: ['s1']});
  }
  edges.push({id: 'e0', from: 's', to: 'p0', kind: 'flow', evidence: ['s1']});
  for (let i = 1; i < Math.max(1, edgeCount - 1); i++) {
    edges.push({id: `e${i}`, from: `p${i - 1}`, to: `p${i}`, kind: 'flow', evidence: ['s1']});
  }
  edges.push({id: 'elast', from: `p${Math.max(1, edgeCount - 1) - 1}`, to: 'e', kind: 'flow', evidence: ['s1']});
  return {
    version: 1,
    type: 'flowchart',
    title: '测试流程',
    question: '验证视觉精修与开关',
    scope: '单元测试范围',
    sources: {s1: {text: 'test', location: 'unit'}},
    groups: [],
    nodes,
    edges,
    composition: {density: 'medium', focus: [], direction: 'RIGHT', readingWidth: 1200},
  };
}

test('screenCandidates defaults curved for <=18 non-bridge edges with orthogonal fallback and skips auto-curved for >18 edges or bridge', () => {
  const normal = makeFlowModel(4);
  const cands = screenCandidates(normal, 1920, {
    targetWidth: 1920,
    readingWidth: 1920,
    defaultNodeSizing: 'compact',
    fontProfile: 'ppt-readable',
  });
  assert.equal(cands[0].composition.lineStyle, 'curved');
  assert.ok(cands.some((c) => c.composition.lineStyle === 'orthogonal'), 'must include orthogonal fallback');

  const bridged = screenCandidates(normal, 1920, {
    targetWidth: 1920,
    readingWidth: 1920,
    defaultNodeSizing: 'compact',
    fontProfile: 'ppt-readable',
    crossings: 'bridge',
  });
  assert.equal(bridged[0].composition.lineStyle, undefined);

  const explicit = makeFlowModel(4);
  explicit.composition.lineStyle = 'orthogonal';
  const explicitCands = screenCandidates(explicit, 1920, {
    targetWidth: 1920,
    readingWidth: 1920,
    defaultNodeSizing: 'compact',
    fontProfile: 'ppt-readable',
  });
  assert.ok(explicitCands.every((c) => c.composition.lineStyle === 'orthogonal'));

  const dense = makeFlowModel(20);
  const denseCands = screenCandidates(dense, 1920, {
    targetWidth: 1920,
    readingWidth: 1920,
    defaultNodeSizing: 'compact',
    fontProfile: 'ppt-readable',
  });
  assert.equal(denseCands[0].composition.lineStyle, undefined);
});

test('composition.showMeta=false validates cleanly and omits meta text while keeping visual polish', async () => {
  const bad = makeFlowModel(2);
  bad.composition.showMeta = 'no';
  assert.equal(validateModel(bad).ok, false);

  const good = makeFlowModel(2);
  good.composition.nodeSizing = 'compact';
  good.composition.fontProfile = 'ppt-readable';
  good.composition.targetWidth = 1920;
  good.composition.maxWidth = 1920;
  good.composition.showMeta = false;
  const v = validateModel(good);
  assert.equal(v.ok, true);
  const layout = await layoutModel(v.model);
  const rendered = await renderSvg(v.model, layout, 'koala-orange', {outline: 'hand-drawn'});
  assert.ok(rendered.svg.includes('data-page-text="title"'));
  assert.ok(!rendered.svg.includes('data-page-text="meta"'));
  assert.ok(rendered.svg.includes('data-canvas-texture="true"'));
  assert.ok(rendered.svg.includes('data-card-shadows="true"'));
  assert.ok(rendered.svg.includes('data-title-accent="true"'));
});

test('validateLandscape accepts boolean composition.showReferenceIndex and rejects non-boolean', async () => {
  const sample = JSON.parse(
    await readFile(new URL('../../gallery/scenarios/landscape/commerce-56.json', import.meta.url), 'utf8'),
  );
  const clean = structuredClone(sample);
  clean.composition = {...clean.composition, fontProfile: 'ppt-readable', showReferenceIndex: false};
  assert.equal(validateLandscape(clean, {profile: 'ppt-readable'}).ok, true);

  const invalid = structuredClone(sample);
  invalid.composition = {...invalid.composition, fontProfile: 'ppt-readable', showReferenceIndex: 'false'};
  assert.equal(validateLandscape(invalid, {profile: 'ppt-readable'}).ok, false);
});

test('browser-free renderScreenDiagram produces verified SVG and resvg PNG with zero Playwright launch', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'atd-browser-free-'));
  try {
    const model = makeFlowModel(3);
    model.composition.showMeta = false;
    const res = await renderScreenDiagram(model, dir, {
      pageWidth: 1920,
      style: 'koala-orange',
      outline: 'hand-drawn',
      png: true,
      verify: 'static',
    });
    assert.equal(res.ok, true, JSON.stringify(res.errors));
    assert.equal(res.visual?.browserFree, true);
    assert.equal(res.visual?.mode, 'static-resvg');
    const png = await readFile(res.output.png);
    assert.equal(png.subarray(0, 4).toString('hex'), '89504e47');
    assert.equal(png.readUInt32BE(16), 1920);
  } finally {
    await rm(dir, {recursive: true, force: true});
  }
});
