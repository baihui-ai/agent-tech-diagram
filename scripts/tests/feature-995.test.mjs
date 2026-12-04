import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

import { renderSvg } from '../svg.mjs';
import { validateModel } from '../model.mjs';
import { layoutModel } from '../layout.mjs';
import { buildActionableAdvice } from '../failure-advice.mjs';
import { renderScreenDiagram } from '../screen-render.mjs';
import { auditVisualGates } from '../check-visual-gates.mjs';
import { buildCompareGallery } from '../build-compare-gallery.mjs';

const execFileAsync = promisify(execFile);
const SKILL_ROOT = fileURLToPath(new URL('../../', import.meta.url));

function extractMarkerAudit(svg) {
  const defsMatch = svg.match(/<defs>([\s\S]*?)<\/defs>/i);
  const defs = defsMatch ? defsMatch[1] : '';
  const body = defsMatch ? svg.slice(defsMatch.index + defsMatch[0].length) : svg;
  const defined = new Set([...defs.matchAll(/<marker\b[^>]*\bid="([^"]+)"/g)].map((m) => m[1]));
  const definedColored = new Set([...defined].filter((id) => /-c-[0-9a-f]+$/i.test(id)));
  const referenced = new Set([...body.matchAll(/marker-(?:start|end)="url\(#([^)]+)\)"/g)].map((m) => m[1]));
  const referencedColored = new Set([...referenced].filter((id) => /-c-[0-9a-f]+$/i.test(id)));
  const missing = [...referenced].filter((id) => !defined.has(id));
  const unusedColored = [...definedColored].filter((id) => !referencedColored.has(id));
  return { defined, definedColored, referenced, referencedColored, missing, unusedColored };
}

test('svg.mjs generates colored <marker> defs strictly on demand with zero broken refs', async () => {
  // Dense 12-edge cross-group usecase (arrow only) + bidirectional context-map + empty-edge graph
  const baseMeta = {
    version: 1,
    question: '验证按需彩色箭头生成',
    scope: '测试范围',
    sources: { s: { text: '测试原文', location: 'unit-test' } },
  };
  const denseUsecase = validateModel({
    ...baseMeta,
    type: 'usecase',
    title: '按需彩色箭头测试',
    groups: [
      { id: 'sys', label: '核心系统', kind: 'boundary', evidence: ['s'] },
      { id: 'ops', label: '运营系统', kind: 'boundary', evidence: ['s'] },
    ],
    nodes: [
      { id: 'a1', label: '买家', kind: 'actor', evidence: ['s'] },
      { id: 'a2', label: '运营', kind: 'actor', evidence: ['s'] },
      ...Array.from({ length: 6 }, (_, i) => ({ id: `u${i + 1}`, label: `用例${i + 1}`, kind: 'usecase', group: i < 3 ? 'sys' : 'ops', evidence: ['s'] })),
    ],
    edges: [
      { id: 'e1', from: 'a1', to: 'u1', kind: 'association', label: '下单', evidence: ['s'] },
      { id: 'e2', from: 'a1', to: 'u2', kind: 'association', label: '支付', evidence: ['s'] },
      { id: 'e3', from: 'a1', to: 'u3', kind: 'association', label: '退款', evidence: ['s'] },
      { id: 'e4', from: 'a2', to: 'u4', kind: 'association', label: '审核', evidence: ['s'] },
      { id: 'e5', from: 'a2', to: 'u5', kind: 'association', label: '对账', evidence: ['s'] },
      { id: 'e6', from: 'a2', to: 'u6', kind: 'association', label: '导出', evidence: ['s'] },
      { id: 'e7', from: 'u1', to: 'u4', kind: 'include', label: '«include»', evidence: ['s'] },
      { id: 'e8', from: 'u2', to: 'u5', kind: 'include', label: '«include»', evidence: ['s'] },
      { id: 'e9', from: 'u3', to: 'u6', kind: 'extend', label: '«extend»', evidence: ['s'] },
      { id: 'e10', from: 'u1', to: 'u2', kind: 'include', label: '«include»', evidence: ['s'] },
      { id: 'e11', from: 'u4', to: 'u5', kind: 'include', label: '«include»', evidence: ['s'] },
      { id: 'e12', from: 'u5', to: 'u6', kind: 'extend', label: '«extend»', evidence: ['s'] },
    ],
    composition: { crossings: 'bridge' },
  }).model;
  assert.ok(denseUsecase, 'denseUsecase should validate');

  const layout = await layoutModel(denseUsecase);
  const { svg } = await renderSvg(denseUsecase, layout, 'koala-orange', { outline: 'hand-drawn' });
  const audit = extractMarkerAudit(svg);
  assert.deepEqual(audit.missing, [], `broken marker refs: ${JSON.stringify(audit.missing)}`);
  assert.deepEqual(audit.unusedColored, [], `unused colored markers: ${JSON.stringify(audit.unusedColored)}`);
  // Only arrow-c-* should exist among colored markers (no card-*-c-* or triangle-c-* bloat)
  for (const id of audit.definedColored) {
    assert.match(id, /^arrow-c-[0-9a-f]+$/i, `unexpected colored marker kind: ${id}`);
  }

  // Empty edges graph renders cleanly with 0 colored markers
  const roadmapRaw = JSON.parse(await readFile(join(SKILL_ROOT, 'evals/pipeline/cases/roadmap.json'), 'utf8'));
  const emptyEdgeModel = validateModel(roadmapRaw).model;
  assert.ok(emptyEdgeModel, 'emptyEdgeModel should validate');
  const { svg: emptySvg } = await renderSvg(emptyEdgeModel, await layoutModel(emptyEdgeModel), 'koala-orange');
  const emptyAudit = extractMarkerAudit(emptySvg);
  assert.deepEqual(emptyAudit.missing, []);
  assert.equal(emptyAudit.definedColored.size, 0);
});

test('failure-advice.mjs covers all 5 codes and safely handles malformed inputs without throwing', () => {
  // 1. CONFLICT_CONSTRAINT
  const conflict = buildActionableAdvice(
    { nodes: [{ id: 'n1', label: '节点A' }], edges: [] },
    { maxWidth: 1920 },
    [],
    [{ code: 'WIDTH_BUDGET', message: 'conflict' }],
  );
  assert.equal(conflict.length, 1);
  assert.equal(conflict[0].code, 'CONFLICT_CONSTRAINT');
  assert.ok(conflict[0].suggestions.length >= 1);

  // 2. HEIGHT_OVERFLOW + LONG_LABELS
  const longText = '这是一段非常长的业务说明文本用于验证超长标签识别与像素溢出定量定位能力';
  const heightFail = buildActionableAdvice(
    {
      groups: [{ id: 'g1', label: '大分组', nodes: ['n1', 'n2', 'n3', 'n4', 'n5', 'n6'] }],
      nodes: [
        { id: 'n1', label: '核心节点', description: longText, group: 'g1' },
        { id: 'n2', label: '次要节点', group: 'g1' },
      ],
      edges: [{ id: 'e1', from: 'n1', to: 'n2', label: '触发审批' }],
    },
    { maxWidth: 1920, maxHeight: 1080 },
    [{ attempt: 1, width: 1920, height: 1320, errors: [] }],
    [{ code: 'HEIGHT_BUDGET', message: 'too tall' }],
  );
  const hEntry = heightFail.find((a) => a.code === 'HEIGHT_OVERFLOW');
  assert.ok(hEntry, 'expected HEIGHT_OVERFLOW');
  assert.equal(hEntry.overflowPx, 240);
  assert.match(hEntry.summary, /240px/);
  assert.equal(hEntry.suspects[0].id, 'n1');
  assert.equal(hEntry.maxGroup?.id, 'g1');
  assert.equal(hEntry.maxGroup?.count, 6);
  assert.ok(heightFail.some((a) => a.code === 'LONG_LABELS'));

  // 3. WIDTH_OVERFLOW
  const widthFail = buildActionableAdvice(
    { nodes: [{ id: 'w1', label: 'SuperWideTitle' }], edges: [] },
    { maxWidth: 800 },
    [{ attempt: 1, width: 1050, height: 400, errors: [] }],
    [{ code: 'WIDTH_BUDGET', message: 'too wide' }],
  );
  const wEntry = widthFail.find((a) => a.code === 'WIDTH_OVERFLOW');
  assert.ok(wEntry);
  assert.equal(wEntry.overflowPx, 250);

  // 4. DENSE_CAPACITY + conditional --crossings bridge suggestion
  const crossingFail = buildActionableAdvice(
    { nodes: [{ id: 'a', label: 'A' }], edges: [] },
    { maxWidth: 1200 },
    [{ attempt: 1, errors: [{ code: 'ROUTE_CROSSING', message: 'crossing' }] }],
    [{ code: 'WIDTH_BUDGET', message: 'failed' }],
  );
  const dEntry = crossingFail.find((a) => a.code === 'DENSE_CAPACITY');
  assert.ok(dEntry);
  assert.ok(dEntry.suggestions.some((s) => s.includes('--crossings bridge')));

  // Already bridge -> must NOT recommend --crossings bridge again
  const alreadyBridge = buildActionableAdvice(
    { nodes: [{ id: 'a', label: 'A' }], edges: [], composition: { crossings: 'bridge' } },
    { maxWidth: 1200 },
    [{ attempt: 1, errors: [{ code: 'ROUTE_CROSSING', message: 'crossing' }] }],
    [{ code: 'WIDTH_BUDGET', message: 'failed' }],
  );
  assert.ok(!alreadyBridge.find((a) => a.code === 'DENSE_CAPACITY').suggestions.some((s) => s.includes('--crossings bridge')));

  // 5. Malformed / null / NaN / oversized inputs never throw
  const malformedInputs = [
    [null, null, null, null],
    [undefined, undefined, undefined, undefined],
    [[], { maxWidth: NaN, maxHeight: Infinity }, 'not-array', {}],
    [{ nodes: 'bad', edges: 123, groups: null }, { maxWidth: -Infinity }, [null, { width: NaN, height: 'x', errors: [null, 42] }], [{ code: 123 }]],
    [{ nodes: Array.from({ length: 650 }, (_, i) => ({ id: i, label: i % 2 ? null : '节点' + i })) }, {}, [], [{ code: 'SCHEMA' }]],
  ];
  for (const args of malformedInputs) {
    assert.doesNotThrow(() => {
      const res = buildActionableAdvice(...args);
      assert.ok(Array.isArray(res));
    });
  }
});

test('screen-render.mjs emits actionableAdvice on conflict failure while preserving report schema', async () => {
  const dir = await mkdtemp(join(tmpdir(), '995-screen-advice-'));
  try {
    const model = {
      version: 1,
      type: 'flowchart',
      title: '冲突宽度预算测试',
      question: '验证预算冲突时的结构化建议输出',
      scope: '测试范围',
      sources: { s: { text: '开始→校验→结束', location: 'unit-test' } },
      nodes: [
        { id: 's', label: '开始', kind: 'start', evidence: ['s'] },
        { id: 'p', label: '执行校验与入账操作步骤说明', kind: 'process', evidence: ['s'] },
        { id: 'e', label: '结束', kind: 'end', evidence: ['s'] },
      ],
      edges: [
        { id: 'e1', from: 's', to: 'p', kind: 'flow', label: '提交', evidence: ['s'] },
        { id: 'e2', from: 'p', to: 'e', kind: 'flow', label: '完成', evidence: ['s'] },
      ],
      composition: { canvas: { width: 1920, height: 1080 } },
    };
    const res = await renderScreenDiagram(model, dir, { screenWidth: 800, ratio: 0.8 });
    assert.equal(res.ok, false);
    assert.equal(res.errors[0].code, 'WIDTH_BUDGET');
    assert.ok(Array.isArray(res.actionableAdvice) && res.actionableAdvice.length >= 1);
    assert.equal(res.actionableAdvice[0].code, 'CONFLICT_CONSTRAINT');
    const saved = JSON.parse(await readFile(join(dir, 'report.json'), 'utf8'));
    assert.deepEqual(saved.actionableAdvice, res.actionableAdvice);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('check-visual-gates.mjs passes valid SVGs (incl. inline emphasis & 64px mascot) and rejects all 6 negative gates', () => {
  // Positive SVG: inline emphasis tspan, valid label-line-key gap (5.4px), valid marker (12px),
  // valid decoration (96px, 0.38), small koala mascot (64px must NOT false-positive), valid gantt ticks
  const validSvg = `<svg viewBox="0 0 1200 600">
    <defs><marker id="arrow" markerWidth="12" markerHeight="12"></marker></defs>
    <g data-node="N1"><text x="100" y="50">核心链路 <tspan fill="#C2410C" font-weight="700">API Gateway</tspan> 校验通过后，写入订单。</text></g>
    <g data-edge="E1"><line data-label-line-key="N1" x1="50" y1="100" x2="50" y2="118" stroke-width="2.4"/><text x="56.6" y="112">正常色条净距</text></g>
    <g data-decoration="theme-icon" data-decoration-box="{&quot;x&quot;:10,&quot;y&quot;:10,&quot;width&quot;:96,&quot;height&quot;:96}" opacity="0.38"></g>
    <g data-mascot="koala" data-mascot-size="64" width="64" height="64"></g>
    <g data-node="T1" data-kind="task"><rect x="200" y="200" width="100" height="30"/></g>
    <path d="M300 180V260" opacity=".18"/>
  </svg>`;
  const okAudit = auditVisualGates(validSvg);
  assert.equal(okAudit.ok, true, JSON.stringify(okAudit.violations));

  // Negative 1: leading punctuation
  const neg1 = auditVisualGates('<svg><text><tspan>第一行</tspan><tspan>，第二行</tspan></text></svg>');
  assert.equal(neg1.ok, false);
  assert.ok(neg1.violations.some((v) => v.gate === 'leadingPunct'));

  // Negative 2: trailing open bracket
  const neg2 = auditVisualGates('<svg><text><tspan>触发（</tspan><tspan>审核）</tspan></text></svg>');
  assert.equal(neg2.ok, false);
  assert.ok(neg2.violations.some((v) => v.gate === 'trailingOpen'));

  // Negative 3: labelKeyGap < 5.4px (50 + 1.2 = 51.2, text x=55.2 => gap = 4.0px)
  const neg3 = auditVisualGates('<svg><g data-edge="E1"><line data-label-line-key="K" x1="50" y1="10" x2="50" y2="26" stroke-width="2.4"/><text x="55.2" y="20">过近</text></g></svg>');
  assert.equal(neg3.ok, false);
  assert.ok(neg3.violations.some((v) => v.gate === 'labelKeyGap'));

  // Negative 4: markerWidth < 11px
  const neg4 = auditVisualGates('<svg><defs><marker id="tiny" markerWidth="8.4" markerHeight="8.4"></marker></defs></svg>');
  assert.equal(neg4.ok, false);
  assert.ok(neg4.violations.some((v) => v.gate === 'markerWidth'));

  // Negative 5a & 5b: decoration opacity > 0.40 and size outside 72..104px
  const neg5 = auditVisualGates('<svg><g data-decoration="theme-icon" opacity="0.55" width="160" height="160"></g></svg>');
  assert.equal(neg5.ok, false);
  assert.ok(neg5.violations.some((v) => v.gate === 'decorationOpacity'));
  assert.ok(neg5.violations.some((v) => v.gate === 'decorationSize'));

  // Negative 6: gantt bar exceeds rightmost tick (exclude data-row-guide & data-compartment)
  const neg6 = auditVisualGates(`<svg>
    <g data-node="T1" data-kind="task"><rect x="200" y="50" width="220" height="30"/></g>
    <path d="M350 20V200" opacity=".18"/>
    <path data-row-guide="true" d="M500 20V200" opacity=".18"/>
  </svg>`);
  assert.equal(neg6.ok, false);
  assert.ok(neg6.violations.some((v) => v.gate === 'ganttTickCoverage'));

  // Trailing <defs> at end of SVG & data-caption leading punctuation must still be caught
  const negTrailingDefs = auditVisualGates(`<svg>
    <g data-caption="cap1"><text x="10" y="20">说明第一行</text><text x="10" y="36">，说明第二行</text></g>
    <defs><marker id="arrow" markerWidth="12" markerHeight="12"></marker></defs>
  </svg>`);
  assert.equal(negTrailingDefs.ok, false);
  assert.ok(negTrailingDefs.violations.some((v) => v.gate === 'leadingPunct'));
});

test('build-compare-gallery.mjs supports both compare and single-version modes and fails cleanly on invalid input', async () => {
  const dir = await mkdtemp(join(tmpdir(), '995-gallery-test-'));
  try {
    const evalFile = join(dir, 'eval.json');
    const baseFile = join(dir, 'baseline.json');
    await writeFile(evalFile, JSON.stringify({
      results: [
        { id: 'V-01', type: 'flowchart', level: 'basic', style: 'koala-orange', outline: 'hand-drawn', ok: true, svgPath: join(dir, 'a.svg'), metrics: { width: 1920, height: 600, leadingPunctCount: 0, trailingOpenCount: 0 } },
      ],
    }));
    await writeFile(baseFile, JSON.stringify({
      rows: [
        { type: 'flowchart', level: 'basic', style: 'koala-orange', outline: 'hand-drawn', typeLabel: '流程图', story: '基础', svg: 'b.svg' },
      ],
    }));

    // Compare mode
    const cmp = await buildCompareGallery({ evalPath: evalFile, baselinePath: baseFile, outDir: join(dir, 'out-cmp') });
    assert.equal(cmp.ok, true);
    assert.equal(cmp.mode, 'compare');
    assert.equal(cmp.matchedBefore, 1);
    const cmpHtml = await readFile(cmp.out, 'utf8');
    assert.match(cmpHtml, /前后并排对比/);

    // Single mode (no baseline)
    const single = await buildCompareGallery({ evalPath: evalFile, outDir: join(dir, 'out-single') });
    assert.equal(single.ok, true);
    assert.equal(single.mode, 'single');
    assert.equal(single.matchedBefore, 0);
    const singleHtml = await readFile(single.out, 'utf8');
    assert.match(singleHtml, /单版评测画廊/);

    // Invalid JSON rejects cleanly
    const badFile = join(dir, 'bad.json');
    await writeFile(badFile, '{broken');
    await assert.rejects(() => buildCompareGallery({ evalPath: badFile, outDir: join(dir, 'out-bad') }), /无法读取或解析/);

    // Protocol injection (javascript:) is neutralized and safe relative links use ./ prefix
    const xssEval = join(dir, 'xss-eval.json');
    await writeFile(xssEval, JSON.stringify({
      results: [{ id: 'X-1', type: 'flowchart', level: 'basic', ok: true, svgPath: 'javascript:alert(1)', pngPath: 'a.png' }],
    }));
    const xssRes = await buildCompareGallery({ evalPath: xssEval, outDir: dir });
    const xssHtml = await readFile(xssRes.out, 'utf8');
    assert.ok(!xssHtml.includes('javascript:alert'), 'javascript: URL must be neutralized');
    assert.ok(xssHtml.includes('./a.png'), 'same-dir relative links should carry ./ prefix');

    // Live SVG motion generation for flow types when sibling .model.json exists (and --no-motion opt-out)
    const flowRaw = JSON.parse(await readFile(join(SKILL_ROOT, 'evals/pipeline/cases/flowchart.json'), 'utf8'));
    const flowModel = validateModel(flowRaw).model;
    const { svg: flowSvg } = await renderSvg(flowModel, await layoutModel(flowModel), 'koala-orange');
    const motionSrcDir = join(dir, 'flow-src');
    await mkdir(motionSrcDir, { recursive: true });
    const flowSvgPath = join(motionSrcDir, 'diagram.svg');
    await writeFile(flowSvgPath, flowSvg, 'utf8');
    await writeFile(join(motionSrcDir, 'diagram.model.json'), JSON.stringify(flowModel), 'utf8');
    const motionEval = join(dir, 'motion-eval.json');
    await writeFile(motionEval, JSON.stringify({
      results: [{ id: 'M-01', type: 'flowchart', level: 'basic', style: 'koala-orange', ok: true, svgPath: flowSvgPath }],
    }));
    const withM = await buildCompareGallery({ evalPath: motionEval, outDir: join(dir, 'out-motion'), withMotion: true });
    assert.equal(withM.motionCount, 1);
    const motionFile = await readFile(join(dir, 'out-motion/motion/M-01.motion.svg'), 'utf8');
    assert.match(motionFile, /class="flow-cue"/);
    const noM = await buildCompareGallery({ evalPath: motionEval, outDir: join(dir, 'out-nomotion'), withMotion: false });
    assert.equal(noM.motionCount, 0);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('test-all.mjs --help succeeds and unknown flags fail with non-zero exit', async () => {
  const { stdout } = await execFileAsync(process.execPath, [join(SKILL_ROOT, 'scripts/test-all.mjs'), '--help']);
  assert.match(stdout, /--quick/);
  await assert.rejects(
    () => execFileAsync(process.execPath, [join(SKILL_ROOT, 'scripts/test-all.mjs'), '--nonexistent-flag']),
    (err) => err.code === 1,
  );
});

test('svg.mjs on-demand colored markers work with zero broken/unused refs across er, class, and gantt', async () => {
  for (const rel of ['evals/pipeline/cases/er.json', 'evals/pipeline/cases/class.json', 'evals/pipeline/cases/gantt.json']) {
    const raw = JSON.parse(await readFile(join(SKILL_ROOT, rel), 'utf8'));
    const m = validateModel({ ...raw, composition: { ...raw.composition, nodeSizing: 'compact', fontProfile: 'ppt-readable', maxWidth: 1920, targetWidth: 1920 } }).model;
    const { svg } = await renderSvg(m, await layoutModel(m), 'koala-orange', { outline: 'hand-drawn' });
    const audit = extractMarkerAudit(svg);
    assert.deepEqual(audit.missing, [], `${rel} broken markers: ${JSON.stringify(audit.missing)}`);
    assert.deepEqual(audit.unusedColored, [], `${rel} unused colored markers: ${JSON.stringify(audit.unusedColored)}`);
  }
});

test('SKILL.md slimming, context.mjs panorama contract, and new reference/ignore files match AC-01 & BR-01', async () => {
  const skillText = await readFile(join(SKILL_ROOT, 'SKILL.md'), 'utf8');
  assert.ok(Buffer.byteLength(skillText, 'utf8') <= 9575, 'SKILL.md should be reduced >= 30% from 13679B');
  assert.ok(!skillText.includes('上午已准备的'), 'SKILL.md should not contain colloquial leftover');

  for (const rel of ['references/audit-invariants.md', 'references/mermaid-support.md', 'references/architecture-map.md', '.skillignore', 'references/third-party']) {
    const st = await stat(join(SKILL_ROOT, rel));
    assert.ok(st.isFile() || st.isDirectory(), `missing ${rel}`);
  }

  const ignoreText = await readFile(join(SKILL_ROOT, '.skillignore'), 'utf8');
  assert.match(ignoreText, /assets\/\*-reference\.png/);
  assert.match(ignoreText, /showcase\//);
  assert.ok(!ignoreText.includes('references/third-party'), '.skillignore must not exclude LGPL third-party notices');

  const { stdout } = await execFileAsync(process.execPath, [join(SKILL_ROOT, 'scripts/context.mjs'), 'architecture-panorama']);
  const ctx = JSON.parse(stdout);
  assert.ok(!JSON.stringify(ctx).includes('第一版固定1920×1080'), 'context.mjs must reflect compact panorama height');
  assert.match(ctx.schema.relations, /非空显式不适用/);
});
