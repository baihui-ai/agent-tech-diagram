import test from 'node:test';
import assert from 'node:assert/strict';
import { getTheme } from '../style-kit.mjs';
import { dependencyInk, contrastRatio, PPT_MARKER_SIZE, LABEL_KEY_WIDTH } from '../dependency-ink.mjs';
import { eventColors } from '../event-colors.mjs';
import { c4RouteSignature } from '../c4-route-signature.mjs';
import { ganttRoutePaintPlan } from '../gantt-route-paint-policy.mjs';
import { defaultRoutePaintPlan, defaultRouteColor } from '../default-route-paint-policy.mjs';
import { selectDecorationIcon } from '../semantic-icons.mjs';
import { placeMascot, DECORATION_MIN_SIZE, DECORATION_MAX_SIZE } from '../visual-parts.mjs';
import { renderSvg } from '../svg.mjs';

const ALL_STYLES = [
  'koala-orange',
  'koala',
  'tech',
  'modern-cards',
  'pastel',
  'sticky',
  'claude',
  'cloud',
  'whiteboard',
  'sketch-orange',
  'minimal',
  'animated',
];

test('all 12 themes dependencyInk meets opacity >= 0.90 and WCAG contrast >= 4.5 (>= 5.0 on dark tech)', () => {
  assert.equal(ALL_STYLES.length, 12);
  for (const style of ALL_STYLES) {
    const theme = getTheme(style);
    const isDark = style === 'tech';
    for (const cross of [false, true]) {
      const ink = dependencyInk(theme, cross);
      assert.ok(ink.opacity >= 0.9, `${style} cross=${cross} opacity=${ink.opacity}`);
      for (const surface of [theme.background, theme.nodeFill, theme.regularFill].filter(Boolean)) {
        const ratio = contrastRatio(ink.color, ink.opacity, surface);
        assert.ok(
          ratio >= (isDark ? 5.0 : 4.5) - 0.01,
          `${style} cross=${cross} surface=${surface} contrast=${ratio.toFixed(2)}`,
        );
      }
    }
  }
});

test('all 12 themes × 8 domain indices eventColors accent achieves >= 4.5:1 (>= 5.0:1 on dark tech)', () => {
  for (const style of ALL_STYLES) {
    const theme = getTheme(style);
    const isDark = style === 'tech';
    for (let idx = 0; idx < 8; idx++) {
      const c = eventColors(theme, idx, 'query');
      for (const surface of [theme.background, theme.nodeFill, theme.regularFill].filter(Boolean)) {
        const ratio = contrastRatio(c.accent, 1, surface);
        assert.ok(
          ratio >= (isDark ? 5.0 : 4.5) - 0.01,
          `${style} idx=${idx} accent=${c.accent} surface=${surface} contrast=${ratio.toFixed(2)}`,
        );
      }
    }
  }
});

test('marker size and label key geometry constants match 996 specification', () => {
  assert.ok(PPT_MARKER_SIZE >= 11 && PPT_MARKER_SIZE <= 13);
  assert.ok(LABEL_KEY_WIDTH >= 2.0);
  assert.equal(DECORATION_MIN_SIZE, 72);
  assert.equal(DECORATION_MAX_SIZE, 104);
});

test('c4RouteSignature uses >= 1.8px width, >= 0.90 opacity, and target-group colors when edges >= 12', () => {
  const nodes = Array.from({ length: 14 }, (_, i) => ({
    id: `n${i}`,
    label: `Node ${i}`,
    kind: i === 0 ? 'person' : 'container',
    group: i < 5 ? 'g1' : i < 10 ? 'g2' : 'g3',
  }));
  const edges = Array.from({ length: 14 }, (_, i) => ({
    id: `e${i}`,
    from: `n${i % 5}`,
    to: `n${5 + (i % 9)}`,
    kind: 'uses',
    label: `call ${i}`,
  }));
  const model = {
    type: 'c4',
    composition: { fontProfile: 'ppt-readable', focus: ['n0'], crossings: 'bridge' },
    groups: [
      { id: 'g1', label: 'Group 1' },
      { id: 'g2', label: 'Group 2' },
      { id: 'g3', label: 'Group 3' },
    ],
    nodes,
    edges,
  };
  for (const style of ['koala-orange', 'modern-cards', 'tech']) {
    const theme = getTheme(style);
    const sigs = edges.map((e) => c4RouteSignature(model, e, theme));
    for (const s of sigs) {
      assert.ok(s.width >= 1.8, `${style} width=${s.width}`);
      assert.ok(s.opacity >= 0.9, `${style} opacity=${s.opacity}`);
      assert.equal(s.markerOpacity, 1);
    }
    const distinctColors = new Set(sigs.map((s) => s.color));
    assert.ok(distinctColors.size >= 2, `${style} expected >=2 distinct colors, got ${distinctColors.size}`);
  }
});

test('defaultRoutePaintPlan colors dense (>= 12 edges) cross-group graphs and keeps sparse graphs clean', () => {
  const theme = getTheme('koala-orange');
  const makeModel = (edgeCount) => ({
    type: 'class',
    composition: { fontProfile: 'ppt-readable', crossings: 'bridge' },
    groups: [
      { id: 'g1', label: 'A' },
      { id: 'g2', label: 'B' },
      { id: 'g3', label: 'C' },
    ],
    nodes: [
      { id: 'a1', label: 'A1', kind: 'class', group: 'g1' },
      { id: 'b1', label: 'B1', kind: 'class', group: 'g2' },
      { id: 'c1', label: 'C1', kind: 'class', group: 'g3' },
    ],
    edges: Array.from({ length: edgeCount }, (_, i) => ({
      id: `e${i}`,
      from: i % 2 === 0 ? 'a1' : 'b1',
      to: i % 3 === 0 ? 'b1' : 'c1',
      kind: 'association',
      label: `r${i}`,
    })),
  });
  const sparse = defaultRoutePaintPlan(makeModel(6), theme);
  assert.ok(sparse.rows.every((r) => r.color === theme.ink && !r.colored));

  const dense = defaultRoutePaintPlan(makeModel(14), theme);
  assert.ok(dense.rows.some((r) => r.colored && r.color !== theme.ink));
  for (const row of dense.rows) {
    assert.equal(row.opacity, 1);
    assert.ok(contrastRatio(row.color, 1, theme.background) >= 4.5);
  }
  // Determinism check
  const m = makeModel(14);
  assert.deepEqual(
    m.edges.map((e) => defaultRouteColor(m, e, theme)),
    m.edges.map((e) => defaultRouteColor(m, e, theme)),
  );
});

test('ganttRoutePaintPlan uses >= 1.6px intra-panel and >= 1.8px cross-panel widths with matching markerColor', () => {
  const theme = getTheme('koala-orange');
  const model = {
    type: 'gantt',
    composition: { fontProfile: 'ppt-readable', crossings: 'bridge' },
    groups: [
      { id: 'g1', label: 'P1' },
      { id: 'g2', label: 'P2' },
    ],
    nodes: [
      { id: 't1', label: 'T1', kind: 'task', group: 'g1' },
      { id: 't2', label: 'T2', kind: 'task', group: 'g1' },
      { id: 't3', label: 'T3', kind: 'task', group: 'g2' },
    ],
    edges: [
      { id: 'e1', from: 't1', to: 't2', kind: 'dependency', label: 'FS' },
      { id: 'e2', from: 't2', to: 't3', kind: 'dependency', label: 'FS' },
    ],
  };
  const plan = ganttRoutePaintPlan(model, theme);
  assert.equal(plan.rows[0].width, 1.6);
  assert.equal(plan.rows[1].width, 1.8);
  assert.equal(plan.rows[0].markerColor, plan.rows[0].color);
  assert.equal(plan.rows[1].markerColor, plan.rows[1].color);
  assert.ok(plan.rows[0].opacity >= 0.9);
  assert.ok(plan.rows[1].opacity >= 0.9);
});

test('selectDecorationIcon does not falsely trigger clipboard from scope text', () => {
  const model = {
    title: '网络拓扑边界',
    question: '外部流量如何经防火墙到达业务服务？',
    scope: '人工核对清单与安全基线范围',
    nodes: [],
  };
  const choice = selectDecorationIcon(model);
  assert.notEqual(choice?.icon, 'clipboard');
});

test('placeMascot scales down proportionally on small focus diagrams (<= 88px)', () => {
  const pos = placeMascot({
    width: 1920,
    height: 360,
    obstacles: [{ x: 400, y: 120, width: 1120, height: 180 }],
    whitespaceBounds: { x: 24, y: 120, width: 1872, height: 200 },
    focus: { x: 400, y: 120, width: 1120, height: 180 },
  });
  assert.equal(pos.placed, true);
  assert.ok(pos.width <= 88, `expected <= 88px mascot for 180px tall subject, got ${pos.width}`);
});

test('renderSvg keeps >= 5.4px net gap between [data-label-line-key] and label text', async () => {
  const model = {
    type: 'c4',
    title: 'Label Key Gap Test',
    question: 'Does label key clear text?',
    style: 'koala-orange',
    outline: 'normal',
    composition: { fontProfile: 'ppt-readable', targetWidth: 1920, focus: ['n1'], crossings: 'bridge', showMascot: false },
    groups: [{ id: 'g1', label: 'Core' }],
    nodes: [
      { id: 'n1', label: 'Web', kind: 'container', group: 'g1' },
      { id: 'n2', label: 'API', kind: 'container', group: 'g1' },
    ],
    edges: [{ id: 'e1', from: 'n1', to: 'n2', kind: 'uses', label: 'HTTPS' }],
  };
  const layout = {
    kind: 'graph',
    width: 600,
    height: 200,
    groups: [{ id: 'g1', x: 10, y: 20, width: 540, height: 140 }],
    nodes: [
      { id: 'n1', x: 20, y: 50, width: 120, height: 60, contentWidth: 120, contentHeight: 60, lines: [{ text: 'Web', size: 16, bold: true }] },
      { id: 'n2', x: 340, y: 50, width: 120, height: 60, contentWidth: 120, contentHeight: 60, lines: [{ text: 'API', size: 16, bold: true }] },
    ],
    edges: [
      {
        id: 'e1',
        points: [{ x: 140, y: 80 }, { x: 340, y: 80 }],
        labels: [{ x: 200, y: 66, width: 80, height: 24, size: 12, text: 'HTTPS' }],
      },
    ],
    bridges: [],
  };
  const { svg } = await renderSvg(model, layout, 'koala-orange', { outline: 'normal', showMascot: false });
  const keyMatch = svg.match(/<line[^>]*data-label-line-key[^>]*x1="([\d.-]+)"[^>]*stroke-width="([\d.-]+)"/);
  const textMatch = svg.match(/<line[^>]*data-label-line-key[^>]*\/>[\s\S]*?<text x="([\d.-]+)"/);
  assert.ok(keyMatch && textMatch, 'expected label line key and adjacent text in SVG');
  const rightEdge = parseFloat(keyMatch[1]) + parseFloat(keyMatch[2]) / 2;
  const textX = parseFloat(textMatch[1]);
  assert.ok(textX - rightEdge >= 5.4, `expected gap >= 5.4px, got ${(textX - rightEdge).toFixed(2)}px`);
});

test('renderSvg emits gantt row guides for right-side sideGanttHeader and sharedCalendarTask left table', async () => {
  const model = {
    type: 'gantt',
    title: 'Gantt Row Guide Test',
    question: 'Do right-side header groups get guides?',
    style: 'claude',
    outline: 'normal',
    composition: { fontProfile: 'ppt-readable', targetWidth: 1920, focus: [], crossings: 'bridge', showMascot: false },
    groups: [{ id: 'g1', label: 'QA' }],
    nodes: [
      { id: 't1', label: 'Task 1', kind: 'task', group: 'g1', start: '2026-01-01', end: '2026-01-05' },
      { id: 't2', label: 'Task 2', kind: 'task', group: 'g1', start: '2026-01-06', end: '2026-01-10' },
    ],
    edges: [],
  };
  const layout = {
    kind: 'gantt',
    width: 1200,
    height: 200,
    groups: [{ id: 'g1', x: 420, y: 40, width: 700, height: 110, sideGanttHeader: { x: 640, y: 10, width: 50, height: 80, lines: ['Q', 'A'] } }],
    nodes: [
      { id: 't1', x: 440, y: 50, width: 120, height: 30, sharedCalendarTask: true, textBox: { x: 16, y: 50, width: 380, height: 28 }, lines: [{ text: 'Task 1', size: 12 }] },
      { id: 't2', x: 580, y: 90, width: 120, height: 30, sharedCalendarTask: true, textBox: { x: 16, y: 80, width: 380, height: 28 }, lines: [{ text: 'Task 2', size: 12 }] },
    ],
    edges: [],
    ticks: [],
  };
  const { svg } = await renderSvg(model, layout, 'claude', { outline: 'normal', showMascot: false });
  const guides = [...svg.matchAll(/<rect data-row-guide="true"[^>]*x="([\d.-]+)"[^>]*width="([\d.-]+)"/g)];
  assert.ok(guides.length >= 2, `expected both group band and left-table band, got ${guides.length}`);
  assert.ok(guides.some((m) => parseFloat(m[1]) < 100), 'expected left task table row guide');
  assert.ok(guides.some((m) => parseFloat(m[1]) > 400 && parseFloat(m[2]) > 500), 'expected right-side header group row guide');
});
