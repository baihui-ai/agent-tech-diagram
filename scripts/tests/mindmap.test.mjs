import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import vm from 'node:vm';

import { getTheme } from '../style-kit.mjs';
import { measureFontWidth } from '../font-metrics.mjs';
import { inspectSvg } from '../export-image.mjs';
import { lintModelContent } from '../content-lint.mjs';
import {
  MINDMAP_EXTRA_ICONS,
  isKnownMindMapIcon,
  listMindMapIcons,
  loadMindMapIconSpecs,
} from '../mindmap-icons.mjs';
import {
  validateMindMapModel,
  resolveEffectiveLayout,
  computeMindMapLayout,
} from '../mindmap-layout.mjs';
import { renderMindMapSvg, renderHighlightedText } from '../mindmap-svg.mjs';
import { buildMindMapHtml, safeJsonForScript } from '../mindmap-html.mjs';
import { renderMindMap } from '../../gallery/mindmap.mjs';
import { renderPptDiagram } from '../ppt-render.mjs';

const execFileAsync = promisify(execFile);
const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));

/**
 * Real-world 70-node LLM Runtime (L2) mind map matching the user's reference topology:
 * 1 root + 4 L1 branches + 14 L2 sub-branches + 51 L3 leaves with P0/P1/P2 badges & local icons.
 */
export function buildLlmRuntime70Model({ withInitialCollapsed = false } = {}) {
  return {
    type: 'mindmap',
    title: 'LLM Runtime (L2) 能力架构全景',
    subtitle: '面向模型编排的高效执行层 · 四周发散自适应布局',
    layout: 'auto',
    outline: 'normal',
    showLegend: true,
    root: {
      id: 'llm-runtime',
      label: 'LLM Runtime (L2)',
      subtitle: '面向模型编排的高效执行层',
      icon: 'cpu',
      children: [
        {
          id: 'pre-call',
          label: '一、调用前 (Pre-Call)',
          subtitle: '准入 · 校验 · 选路',
          icon: 'shield',
          color: 'blue',
          collapsed: withInitialCollapsed,
          children: [
            {
              id: 'pre-contract',
              label: '契约与能力预检',
              icon: 'clipboard',
              children: [
                { id: 'pre-1', label: '统一请求契约归一化', badge: 'P0' },
                { id: 'pre-2', label: '参数合法性预检', badge: 'P0' },
                { id: 'pre-3', label: 'Capability Registry 校验', badge: 'P1' },
                { id: 'pre-4', label: '上下文窗口预检', badge: 'P1' },
              ],
            },
            {
              id: 'pre-sec',
              label: '安全与合规前置',
              icon: 'lock',
              children: [
                { id: 'pre-5', label: 'PII 可逆脱敏', badge: 'P2' },
                { id: 'pre-6', label: '输入安全护栏', badge: 'P2' },
                { id: 'pre-7', label: '白名单与数据驻留', badge: 'P2' },
              ],
            },
            {
              id: 'pre-quota',
              label: '准入隔离与预算',
              icon: 'gauge',
              children: [
                { id: 'pre-8', label: 'RPM / TPM 限流', badge: 'P1' },
                { id: 'pre-9', label: '舱壁并发隔离', badge: 'P1' },
                { id: 'pre-10', label: '调用预算校验', badge: 'P1' },
                { id: 'pre-11', label: '全局 Deadline 初始化', badge: 'P0' },
              ],
            },
            {
              id: 'pre-route',
              label: '智能选路与缓存',
              icon: 'compass',
              children: [
                { id: 'pre-12', label: '语义与规则路由', badge: 'P1' },
                { id: 'pre-13', label: '熔断与健康过滤', badge: 'P0' },
                { id: 'pre-14', label: '兼容降级链编排', badge: 'P1' },
                { id: 'pre-15', label: '缓存与粘性路由', icon: 'redis', badge: 'P2' },
              ],
            },
          ],
        },
        {
          id: 'in-call',
          label: '二、调用时 (In-Call)',
          subtitle: '执行 · 流控 · 容错',
          icon: 'zap',
          color: 'orange',
          children: [
            {
              id: 'in-proto',
              label: '连接与协议适配',
              icon: 'api',
              children: [
                { id: 'in-1', label: 'Provider Adapter 翻译', badge: 'P0' },
                { id: 'in-2', label: 'HTTP/2 长连接复用', badge: 'P0' },
                { id: 'in-3', label: '禁用 SDK 默认重试', badge: 'P0' },
                { id: 'in-4', label: '物理尝试子 Span', badge: 'P0' },
              ],
            },
            {
              id: 'in-timeout',
              label: '四级超时与取消',
              icon: 'clock',
              children: [
                { id: 'in-5', label: '连接超时 (Connect)', badge: 'P0' },
                { id: 'in-6', label: '首字超时 (TTFT)', badge: 'P0' },
                { id: 'in-7', label: '流式空闲超时 (Idle)', badge: 'P0' },
                { id: 'in-8', label: '全链路取消传播', badge: 'P0' },
              ],
            },
            {
              id: 'in-stream',
              label: '流式引擎与安全续传',
              icon: 'layers',
              children: [
                { id: 'in-9', label: '流式事件归一', badge: 'P0' },
                { id: 'in-10', label: '工具分片 JSON 拼装', badge: 'P0' },
                { id: 'in-11', label: '不可回滚点保护', badge: 'P0' },
                { id: 'in-12', label: '高频聚合与背压', badge: 'P1' },
              ],
            },
            {
              id: 'in-resilience',
              label: '动态容错与加速',
              icon: 'sliders',
              children: [
                { id: 'in-13', label: 'Retry-After + 抖动退避', badge: 'P0' },
                { id: 'in-14', label: 'AIMD 自适应限流', badge: 'P2' },
                { id: 'in-15', label: '对冲请求 (Hedged)', badge: 'P2' },
              ],
            },
          ],
        },
        {
          id: 'post-call',
          label: '三、调用后 (Post-Call)',
          subtitle: '校验 · 反馈 · 账本',
          icon: 'check-circle',
          color: 'green',
          collapsed: withInitialCollapsed,
          children: [
            {
              id: 'post-verify',
              label: '交付与格式校验',
              icon: 'code',
              children: [
                { id: 'post-1', label: 'finish_reason 强检', badge: 'P1' },
                { id: 'post-2', label: '推理出容错清洗', badge: 'P1' },
                { id: 'post-3', label: 'Schema 严格校验', badge: 'P1' },
                { id: 'post-4', label: '工具合法性校验', badge: 'P1' },
              ],
            },
            {
              id: 'post-err',
              label: '错误规整与自愈',
              icon: 'warning',
              children: [
                { id: 'post-5', label: '统一错误码映射', badge: 'P0' },
                { id: 'post-6', label: '健康影响隔离标', badge: 'P1' },
                { id: 'post-7', label: '批次级受控自愈', badge: 'P1' },
                { id: 'post-8', label: '输出护栏与 PII 还原', badge: 'P2' },
              ],
            },
            {
              id: 'post-ledger',
              label: '状态反馈与账本',
              icon: 'report',
              children: [
                { id: 'post-9', label: '熔断器与健康分回写', badge: 'P1' },
                { id: 'post-10', label: '真实 Token 成本结算', badge: 'P0' },
                { id: 'post-11', label: '安全缓存回填', badge: 'P2' },
              ],
            },
          ],
        },
        {
          id: 'cross-cutting',
          label: '四、跨层支撑 (Cross-Cutting)',
          subtitle: '观测 · 事件 · 评测闭环',
          icon: 'activity',
          color: 'purple',
          children: [
            {
              id: 'cc-otel',
              label: 'OTel 双轨可观测',
              icon: 'prometheus',
              children: [
                { id: 'cc-1', label: '逻辑/物理双规链路', badge: 'P0' },
                { id: 'cc-2', label: 'Collector 双轨分流', badge: 'P1' },
                { id: 'cc-3', label: '异常尾部全采样', badge: 'P2' },
              ],
            },
            {
              id: 'cc-mq',
              label: '事件驱动异步总线',
              icon: 'queue',
              children: [
                { id: 'cc-4', label: 'Post-Call 旁路解耦', badge: 'P1' },
                { id: 'cc-5', label: '离线异步削峰填谷', badge: 'P1' },
                { id: 'cc-6', label: 'LiteTopic 流式系统透传', badge: 'P2' },
                { id: 'cc-7', label: '异构 HTTP 消费者池', badge: 'P2' },
              ],
            },
            {
              id: 'cc-eval',
              label: '归因与针对性测试',
              icon: 'target',
              children: [
                { id: 'cc-8', label: 'Step 完整输入快照', badge: 'P1' },
                { id: 'cc-9', label: '三层测试金字塔', badge: 'P1' },
                { id: 'cc-10', label: '在线异步评测闭环', badge: 'P2' },
              ],
            },
          ],
        },
      ],
    },
  };
}

function segmentIntersectsBox(x1, y1, x2, y2, box, pad = 1) {
  const bx1 = box.x - pad, by1 = box.y - pad;
  const bx2 = box.x + box.w + pad, by2 = box.y + box.h + pad;
  if (Math.abs(x1 - x2) < 0.01) {
    // Vertical segment
    const lo = Math.min(y1, y2), hi = Math.max(y1, y2);
    return x1 > bx1 && x1 < bx2 && hi > by1 && lo < by2;
  }
  if (Math.abs(y1 - y2) < 0.01) {
    // Horizontal segment
    const lo = Math.min(x1, x2), hi = Math.max(x1, x2);
    return y1 > by1 && y1 < by2 && hi > bx1 && lo < bx2;
  }
  return false;
}

function assertZeroNodeOverlaps(layoutResult, minGap = 4) {
  const nodes = layoutResult.nodes;
  for (let i = 0; i < nodes.length; i++) {
    const a = nodes[i];
    for (let j = i + 1; j < nodes.length; j++) {
      const b = nodes[j];
      const overlapX = a.x - minGap < b.x + b.w && a.x + a.w + minGap > b.x;
      const overlapY = a.y - minGap < b.y + b.h && a.y + a.h + minGap > b.y;
      assert.equal(
        overlapX && overlapY,
        false,
        `节点重叠 (${layoutResult.layout}): "${a.node.id}" [${a.x},${a.y},${a.w}x${a.h}] 与 "${b.node.id}" [${b.x},${b.y},${b.w}x${b.h}]`,
      );
    }
  }
}

test('U-01: validateMindMapModel 严格校验（缺 root、重复/空白 id、环引用、深度/数量、枚举、恶意 color、未知 icon）', () => {
  assert.throws(() => validateMindMapModel(null), /INVALID_MODEL/);
  assert.throws(() => validateMindMapModel({ type: 'mindmap' }), /MISSING_ROOT/);
  assert.throws(
    () => validateMindMapModel({ type: 'mindmap', root: { id: '  ', label: 'A' } }),
    /MISSING_ID/,
  );
  assert.throws(
    () => validateMindMapModel({ type: 'mindmap', root: { id: 'r', label: '   ' } }),
    /MISSING_LABEL/,
  );
  assert.throws(
    () =>
      validateMindMapModel({
        type: 'mindmap',
        root: {
          id: 'r',
          label: 'Root',
          children: [
            { id: 'dup', label: 'A' },
            { id: 'dup', label: 'B' },
          ],
        },
      }),
    /DUPLICATE_ID/,
  );

  // WeakSet circular reference guard
  const cyclic = { id: 'a', label: 'A', children: [] };
  cyclic.children.push(cyclic);
  assert.throws(
    () => validateMindMapModel({ type: 'mindmap', root: cyclic }),
    /CIRCULAR_REFERENCE/,
  );

  // Depth > 10
  let deep = { id: 'd11', label: 'L11' };
  for (let d = 10; d >= 0; d--) deep = { id: `d${d}`, label: `L${d}`, children: [deep] };
  assert.throws(() => validateMindMapModel({ type: 'mindmap', root: deep }), /MAX_DEPTH/);

  // Nodes > 400
  const many = Array.from({ length: 400 }, (_, i) => ({ id: `n${i}`, label: `节点${i}` }));
  assert.throws(
    () => validateMindMapModel({ type: 'mindmap', root: { id: 'r', label: 'Root', children: many } }),
    /MAX_NODES/,
  );

  // Invalid enums & malicious color & non-L1 side & unknown icon
  assert.throws(
    () => validateMindMapModel({ type: 'mindmap', layout: 'radial-invalid', root: { id: 'r', label: 'R' } }),
    /INVALID_LAYOUT/,
  );
  assert.throws(
    () => validateMindMapModel({ type: 'mindmap', directionOrder: 'random', root: { id: 'r', label: 'R' } }),
    /INVALID_DIRECTION_ORDER/,
  );
  assert.throws(
    () =>
      validateMindMapModel({
        type: 'mindmap',
        root: { id: 'r', label: 'R', children: [{ id: 'c', label: 'C', color: 'red;background:url(x)' }] },
      }),
    /INVALID_COLOR/,
  );
  assert.throws(
    () =>
      validateMindMapModel({
        type: 'mindmap',
        root: {
          id: 'r',
          label: 'R',
          children: [{ id: 'l1', label: 'L1', children: [{ id: 'l2', label: 'L2', side: 'left' }] }],
        },
      }),
    /INVALID_SIDE_DEPTH/,
  );
  assert.throws(
    () =>
      validateMindMapModel(
        { type: 'mindmap', root: { id: 'r', label: 'R', icon: 'non-existent-icon-xyz' } },
        { isKnownIcon: isKnownMindMapIcon },
      ),
    /UNKNOWN_ICON/,
  );

  // Valid custom 6-digit hex color passes
  const validHex = validateMindMapModel({
    type: 'mindmap',
    root: { id: 'r', label: 'R', children: [{ id: 'b1', label: 'B1', color: '#1E88E5' }] },
  });
  assert.equal(validHex.root.children[0].color, '#1E88E5');
});

test('U-02: 自适应选型与拓扑边界（0/1/2/3/6 分支、深度 10 缩进封顶、手动 side 覆盖）', () => {
  // 0-child root
  const zeroModel = validateMindMapModel({ type: 'mindmap', root: { id: 'only', label: '单主题中心' } });
  const zeroRes = computeMindMapLayout(zeroModel, { measureWidth: measureFontWidth });
  assert.equal(zeroRes.nodes.length, 1);
  assert.ok(zeroRes.width > 0 && zeroRes.height > 0);

  // 1 branch with 20 leaves -> auto stays tree-right
  const singleBranch = validateMindMapModel({
    type: 'mindmap',
    root: {
      id: 'r',
      label: '单分支',
      children: [
        {
          id: 'b1',
          label: '主干',
          children: Array.from({ length: 20 }, (_, i) => ({ id: `x${i}`, label: `条目 ${i}` })),
        },
      ],
    },
  });
  assert.equal(resolveEffectiveLayout(singleBranch), 'tree-right');

  // 3 branches with >= 18 nodes -> auto selects four-way (right, bottom, left)
  const threeDense = validateMindMapModel({
    type: 'mindmap',
    root: {
      id: 'r',
      label: '三分支',
      children: ['A', 'B', 'C'].map((k, idx) => ({
        id: `b${idx}`,
        label: `分支 ${k}`,
        children: Array.from({ length: 6 }, (_, i) => ({ id: `n${idx}_${i}`, label: `能力 ${k}-${i}` })),
      })),
    },
  });
  assert.equal(resolveEffectiveLayout(threeDense), 'four-way');
  const threeRes = computeMindMapLayout(threeDense, { measureWidth: measureFontWidth });
  assertZeroNodeOverlaps(threeRes);

  // 6 branches -> clockwise 4-split + multi-L1 top/bottom alignment + zero overlap
  const sixBranches = validateMindMapModel({
    type: 'mindmap',
    root: {
      id: 'r',
      label: '六大域全景',
      children: Array.from({ length: 6 }, (_, idx) => ({
        id: `d${idx}`,
        label: `域 ${idx + 1}`,
        children: [
          {
            id: `g${idx}_1`,
            label: `子组 ${idx + 1}-A`,
            children: [
              { id: `l${idx}_1`, label: '原子能力一', badge: 'P0' },
              { id: `l${idx}_2`, label: '原子能力二', badge: 'P1' },
            ],
          },
          {
            id: `g${idx}_2`,
            label: `子组 ${idx + 1}-B`,
            children: [{ id: `l${idx}_3`, label: '原子能力三', badge: 'P2' }],
          },
        ],
      })),
    },
  });
  const sixRes = computeMindMapLayout(sixBranches, { measureWidth: measureFontWidth });
  assert.equal(sixRes.layout, 'four-way');
  assertZeroNodeOverlaps(sixRes);

  // Depth 10 capped indent in top-down mode
  let chain = { id: 'lv10', label: '最深第10层节点' };
  for (let d = 9; d >= 0; d--) chain = { id: `lv${d}`, label: `第${d}层`, children: [chain] };
  const deepModel = validateMindMapModel({ type: 'mindmap', layout: 'top-down', root: chain });
  const deepRes = computeMindMapLayout(deepModel, { measureWidth: measureFontWidth });
  assert.equal(deepRes.nodes.length, 11);
  assertZeroNodeOverlaps(deepRes);
  const lv6 = deepRes.nodes.find((n) => n.node.id === 'lv6');
  const lv10 = deepRes.nodes.find((n) => n.node.id === 'lv10');
  assert.equal(lv10.x, lv6.x, '深度 >= 6 时缩进应封顶不再向右递增');

  // Manual side override
  const manual = validateMindMapModel({
    type: 'mindmap',
    layout: 'four-way',
    root: {
      id: 'r',
      label: '中心',
      children: [
        { id: 'force-left', label: '强制左侧', side: 'left', children: [{ id: 'fl1', label: '子项' }] },
        { id: 'force-top', label: '强制顶部', side: 'top', children: [{ id: 'ft1', label: '子项' }] },
      ],
    },
  });
  const manualRes = computeMindMapLayout(manual, { measureWidth: measureFontWidth });
  const rootN = manualRes.nodes.find((n) => n.node.id === 'r');
  const leftN = manualRes.nodes.find((n) => n.node.id === 'force-left');
  const topN = manualRes.nodes.find((n) => n.node.id === 'force-top');
  assert.ok(leftN.x + leftN.w < rootN.x, 'side=left 应位于根节点左侧');
  assert.ok(topN.y + topN.h < rootN.y, 'side=top 应位于根节点上方');
});

test('U-03: 66 节点 LLM Runtime (L2) 四周发散空间利用率、零碰撞、top 翼左通道零穿线与 Header 零遮挡', () => {
  const model = validateMindMapModel(buildLlmRuntime70Model(), { isKnownIcon: isKnownMindMapIcon });
  assert.equal(model.totalNodes, 70);

  const fourWay = computeMindMapLayout(model, { layout: 'auto', measureWidth: measureFontWidth });
  const rightTree = computeMindMapLayout(model, { layout: 'tree-right', measureWidth: measureFontWidth });
  const balanced = computeMindMapLayout(model, { layout: 'balanced', measureWidth: measureFontWidth });
  const topDown = computeMindMapLayout(model, { layout: 'top-down', measureWidth: measureFontWidth });

  assert.equal(fourWay.layout, 'four-way');
  assert.equal(fourWay.nodes.length, 70);

  // Zero overlaps in ALL 4 layout modes
  assertZeroNodeOverlaps(fourWay, 4);
  assertZeroNodeOverlaps(rightTree, 4);
  assertZeroNodeOverlaps(balanced, 4);
  assertZeroNodeOverlaps(topDown, 4);

  // Space utilization improvement vs traditional tree-right (AC-01)
  const heightReduction = 1 - fourWay.height / rightTree.height;
  assert.ok(
    heightReduction >= 0.4,
    `four-way 高度应相比 tree-right 压缩 >= 40%，实际 ${(heightReduction * 100).toFixed(1)}% (four-way=${fourWay.width}x${fourWay.height}, tree-right=${rightTree.width}x${rightTree.height})`,
  );
  assert.ok(
    fourWay.stats.aspectRatio >= 1.2 && fourWay.stats.aspectRatio <= 2.3,
    `four-way 纵横比应落在 [1.2, 2.3]，实际 ${fourWay.stats.aspectRatio}`,
  );

  // Header & Legend sit strictly above all tree nodes
  const headerBottom = fourWay.header.padY + fourWay.header.height;
  for (const n of fourWay.nodes) {
    assert.ok(n.y >= headerBottom + 10, `节点 "${n.node.id}" (y=${n.y}) 与顶部 Header/图例 (bottom=${headerBottom}) 间距不足`);
  }

  // Top-wing left-gutter bus segments must intersect ZERO unrelated node boxes (P0-1)
  const topBusEdges = fourWay.edges.filter((e) => e.kind === 'top-gutter-bus');
  assert.ok(topBusEdges.length >= 4, '应存在上翼左通道总线');
  for (const e of topBusEdges) {
    const segs = [
      [e.x1, e.y1, e.x1, e.busY],
      [e.x1, e.busY, e.gutterX, e.busY],
      [e.gutterX, e.busY, e.gutterX, e.y2],
      [e.gutterX, e.y2, e.x2, e.y2],
    ];
    for (const [sx1, sy1, sx2, sy2] of segs) {
      for (const n of fourWay.nodes) {
        if (n.node.id === e.fromId || n.node.id === e.toId) continue;
        assert.equal(
          segmentIntersectsBox(sx1, sy1, sx2, sy2, n, 1),
          false,
          `top 翼连线 ${e.fromId}->${e.toId} 穿越了无关节点 "${n.node.id}"`,
        );
      }
    }
  }
});

test('U-04: 断行与视觉门禁兼容（超长 URL 兜底、副标题去前导禁则标点、0 <marker>、最小盒 >=44x28、hand-drawn 兼容）', async () => {
  const edgeCaseModel = validateMindMapModel({
    type: 'mindmap',
    root: {
      id: 'r',
      label: '极端长词与手绘测试',
      subtitle: '— 带前导破折号副标题',
      children: [
        { id: 'short', label: '短', badge: 'P0' },
        {
          id: 'long-url',
          label: 'https://very-long-unbreakable-domain-example.org/api/v2/runtime/capability-registry/validate',
        },
        { id: 'cjk-punct', label: '统一请求契约归一化（支持多模型参数合法性校验、兜底与降级）' },
      ],
    },
  });
  assert.equal(edgeCaseModel.root.subtitle, '带前导破折号副标题');

  const layoutRes = computeMindMapLayout(edgeCaseModel, { measureWidth: measureFontWidth });
  for (const n of layoutRes.nodes) {
    assert.ok(n.w >= 44 && n.h >= 28, `节点 "${n.node.id}" 尺寸过小: ${n.w}x${n.h}`);
  }

  for (const style of ['minimal', 'koala-orange', 'tech']) {
    for (const outline of ['normal', 'hand-drawn']) {
      const svg = renderMindMapSvg(layoutRes, {
        theme: getTheme(style, { outline }),
        outline,
      });
      assert.doesNotMatch(svg, /<marker\b/i, 'mindmap SVG 禁止使用 <marker>');
      assert.doesNotMatch(svg, /<image\b/i, 'mindmap SVG 禁止使用 <image>');
      inspectSvg(svg);
    }
  }
});

test('U-05: 93 本地图标纯矢量解析 + 150 节点技术图标 0 <image> 通过 inspectSvg', async () => {
  const catalog = listMindMapIcons();
  assert.equal(catalog.extra.length, 12);
  assert.ok(catalog.family.length >= 58);
  assert.ok(catalog.tech.length >= 23);
  assert.ok(catalog.extra.length + catalog.family.length + catalog.tech.length >= 93);

  // Build a 150-node mind map referencing all 23 tech icons repeatedly + all 12 extra icons + family icons
  const techList = catalog.tech;
  const extraList = Object.keys(MINDMAP_EXTRA_ICONS);
  const children = Array.from({ length: 6 }, (_, g) => ({
    id: `grp-${g}`,
    label: `技术域 ${g + 1}`,
    icon: extraList[g % extraList.length],
    children: Array.from({ length: 24 }, (_, i) => {
      const idx = g * 24 + i;
      const icon = idx < 150 ? techList[idx % techList.length] : 'shield';
      return { id: `t-${idx}`, label: `节点 ${idx}`, icon, badge: i % 3 === 0 ? 'P0' : 'P1' };
    }),
  }));

  const raw = {
    type: 'mindmap',
    root: { id: 'root', label: '150 技术图标压力测试', icon: 'layers', children },
  };
  const model = validateMindMapModel(raw, { isKnownIcon: isKnownMindMapIcon });
  assert.equal(model.totalNodes, 151);

  const iconSpecs = await loadMindMapIconSpecs(model);
  const layoutRes = computeMindMapLayout(model, { measureWidth: measureFontWidth });
  const svg = renderMindMapSvg(layoutRes, {
    theme: getTheme('minimal', { outline: 'normal' }),
    outline: 'normal',
    iconSpecs,
  });

  // Zero <image> elements -> inspectSvg embedded document count === 0 (total documents === 1)
  assert.doesNotMatch(svg, /<image\b/i);
  assert.match(svg, /<use href="#mm-tech-redis"/);
  const inspected = inspectSvg(svg);
  assert.equal(inspected.documents.length, 1, '纯矢量 <defs>/<use> 应保持 inspectSvg 文档数为 1');
});

test('U-06: XSS 防护（</script>、\u2028/\u2029、<T>& 字符与安全搜索高亮）', async () => {
  const evil = '</script><img src=x onerror=alert(1)> & <T extends Foo>';
  const serialized = safeJsonForScript({ text: evil, ls: '\u2028', ps: '\u2029' });
  assert.equal(serialized.includes('</script>'), false);
  assert.equal(serialized.includes('<img'), false);
  assert.equal(serialized.includes('\u2028'), false);
  assert.equal(serialized.includes('\u2029'), false);

  // Highlighting a substring that matches inside "&amp;" must NOT corrupt XML entities
  const highlighted = renderHighlightedText('A & B <script> amp test', 'amp');
  assert.ok(highlighted.includes('&amp;'), '原始 & 应完整保留为 &amp;');
  assert.ok(highlighted.includes('&lt;script&gt;'), '尖括号应转义');
  assert.ok(highlighted.includes('<tspan class="mm-hit"'), '真实命中词应包裹 tspan');
  assert.equal(highlighted.includes('&<tspan'), false, '绝不可截断 &amp; 实体');

  // Offline HTML builds cleanly with evil label and parses syntactically as valid JS
  const model = validateMindMapModel({
    type: 'mindmap',
    root: { id: 'r', label: evil, children: [{ id: 'c1', label: 'A & B <C>' }] },
  });
  const html = await buildMindMapHtml(model, {
    theme: getTheme('minimal', { outline: 'normal' }),
    outline: 'normal',
    iconSpecs: {},
  });
  assert.equal(html.includes('onerror=alert(1)>'), false, 'HTML 中不得出现未转义恶意标签');
  assert.doesNotMatch(html, /<(?:script|link)\b[^>]+https?:\/\//i, '离线 HTML 不得含任何外部脚本/样式 URL');

  const scriptMatch = html.match(/<script>([\s\S]*)<\/script>/);
  assert.ok(scriptMatch, 'HTML 应包含内联脚本');
  // Verify inline script is 100% valid JS syntax
  new vm.Script(scriptMatch[1]);
});

test('U-07: 默认全展开 PNG vs --respect-collapsed、ppt-render 原子发布与参数互斥、context & content-lint 集成', async () => {
  const tmpDir = await mkdtemp(join(tmpdir(), 'mindmap-test-'));
  try {
    const modelWithCollapsed = buildLlmRuntime70Model({ withInitialCollapsed: true });

    // 1. Default render: static SVG & PNG expand ALL 66 nodes even though pre-call & post-call are collapsed: true
    const fullRes = await renderMindMap(modelWithCollapsed, {
      out: join(tmpDir, 'full'),
      style: 'minimal',
      outline: 'normal',
    });
    assert.equal(fullRes.ok, true);
    assert.equal(fullRes.visibleNodes, 70);
    assert.equal(fullRes.totalNodes, 70);
    assert.equal(fullRes.embeddedSvgDocuments, 0);
    assert.ok(fullRes.timings.totalMs < 2000, `70 节点端到端渲染耗时 ${fullRes.timings.totalMs}ms 应 < 2000ms`);

    const fullSvg = await readFile(fullRes.svg, 'utf8');
    assert.ok(fullSvg.includes('统一请求契约归一化'), '默认全展开 SVG 必须包含 collapsed 分支的后代节点');
    assert.ok(fullSvg.includes('真实 Token 成本结算'), '默认全展开 SVG 必须包含 collapsed 分支的后代节点');

    const pngBuf = await readFile(fullRes.png);
    assert.deepEqual([...pngBuf.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], 'PNG 应有有效文件头');
    assert.ok(pngBuf.length > 20_000, '全展开 66 节点 PNG 应为非空高清图像');

    const htmlText = await readFile(fullRes.html, 'utf8');
    assert.ok(htmlText.includes('"collapsed":true'), '交互 HTML 应保留 JSON 初始 collapsed 状态');
    assert.ok(htmlText.includes('导出全展开 PNG'), '交互 HTML 应包含主按钮「导出全展开 PNG」');

    // 2. Explicit respectCollapsed: true hides collapsed subtrees and draws +N pill
    const foldedRes = await renderMindMap(modelWithCollapsed, {
      out: join(tmpDir, 'folded'),
      style: 'minimal',
      respectCollapsed: true,
      png: false,
      interactive: false,
    });
    assert.ok(foldedRes.visibleNodes < 70, 'respectCollapsed=true 应隐藏折叠子树');
    const foldedSvg = await readFile(foldedRes.svg, 'utf8');
    assert.equal(foldedSvg.includes('统一请求契约归一化'), false);
    assert.ok(foldedSvg.includes('+19'), '折叠的 pre-call（4 L2 + 15 L3 = 19 后代）应显示 +19 计数胶囊');

    // 3. ppt-render atomic publication & full path remapping
    const pptOut = join(tmpDir, 'ppt-pub');
    const pptReport = await renderPptDiagram(modelWithCollapsed, pptOut, { png: true, style: 'minimal' });
    assert.equal(pptReport.ok, true);
    assert.match(pptReport.svg, /generation-.*\/diagram\.svg$/);
    assert.match(pptReport.png, /generation-.*\/diagram\.png$/);
    assert.match(pptReport.html, /generation-.*\/diagram\.html$/);
    await access(pptReport.svg);
    await access(pptReport.png);
    await access(pptReport.html);
    await access(join(pptOut, 'report.json'));

    // 4. Option mutual exclusion
    await assert.rejects(
      () => renderPptDiagram(modelWithCollapsed, join(tmpDir, 'bad1'), { crossings: 'bridge' }),
      /CROSSINGS_POLICY/,
    );
    await assert.rejects(
      () =>
        renderPptDiagram(
          { type: 'flowchart', title: 'F', nodes: [{ id: 'a', label: 'A', kind: 'start' }], edges: [] },
          join(tmpDir, 'bad2'),
          { layout: 'four-way' },
        ),
      /MINDMAP_ONLY_OPTION/,
    );

    // 5. context.mjs mindmap CLI & content-lint compatibility
    const { stdout } = await execFileAsync(process.execPath, [
      join(REPO_ROOT, 'scripts/context.mjs'),
      'mindmap',
    ]);
    const ctxJson = JSON.parse(stdout);
    assert.equal(ctxJson.type, 'mindmap');
    assert.ok(ctxJson.schema.invariants.length >= 3);

    const lintRes = lintModelContent(modelWithCollapsed);
    assert.equal(lintRes.ok, true);

    // 6. JS API explicit width & invalid width/scale rejection (P1-4)
    const widthReport = await renderPptDiagram(modelWithCollapsed, join(tmpDir, 'ppt-w1200'), {
      png: true,
      width: 1200,
      interactive: false,
    });
    assert.equal(widthReport.ok, true);
    assert.equal(widthReport.pngWidth, 1200, 'JS API 显式传入 width=1200 应生效');
    await assert.rejects(() => renderMindMap(modelWithCollapsed, { width: 0 }), /INVALID_WIDTH/);
    await assert.rejects(() => renderMindMap(modelWithCollapsed, { scale: 10 }), /INVALID_SCALE/);
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
});

test('U-08: Code Review 回归（P0-1 深度10外轨零穿卡、P0-2 高偏斜树零重叠/零穿线、P1-2 长标题不裁切、P1-3 暗色单色技术图标、P1-1/P2 交互防误触）', async () => {
  // P0-1: Depth 10 with siblings at depth 7 & 8 -> outer-elbow must NOT cross any node box
  let deepChain = { id: 'lv10', label: '第10层叶' };
  for (let d = 9; d >= 0; d--) {
    const kids = [deepChain];
    if (d === 6 || d === 7) kids.push({ id: `sib-${d}`, label: `第${d + 1}层兄弟节点` });
    deepChain = { id: `lv${d}`, label: `第${d}层节点`, children: kids };
  }
  const deepModel = validateMindMapModel({ type: 'mindmap', layout: 'top-down', root: deepChain });
  const deepRes = computeMindMapLayout(deepModel, { measureWidth: measureFontWidth });
  assertZeroNodeOverlaps(deepRes, 4);
  for (const e of deepRes.edges) {
    if (e.kind !== 'elbow' && e.kind !== 'outer-elbow') continue;
    const segs =
      e.kind === 'outer-elbow'
        ? [
            [e.x1, e.y1, e.spineX, e.y1],
            [e.spineX, e.y1, e.spineX, e.y2],
            [e.spineX, e.y2, e.x2, e.y2],
          ]
        : [
            [e.spineX, e.y1, e.spineX, e.y2],
            [e.spineX, e.y2, e.x2, e.y2],
          ];
    for (const [sx1, sy1, sx2, sy2] of segs) {
      for (const n of deepRes.nodes) {
        if (n.node.id === e.fromId || n.node.id === e.toId) continue;
        assert.equal(
          segmentIntersectsBox(sx1, sy1, sx2, sy2, n, 0.5),
          false,
          `深度 ${e.depth} 边 ${e.fromId}->${e.toId} (${e.kind}) 穿越了节点 "${n.node.id}"`,
        );
      }
    }
  }

  // P0-2: Heavily skewed tree (top wing 4 cols with 8 leaves on col1 & 1 leaf on col4; right wing 30 leaves)
  const skewedModel = validateMindMapModel({
    type: 'mindmap',
    layout: 'four-way',
    root: {
      id: 'root',
      label: '极端偏斜压力测试',
      children: [
        {
          id: 'top-skew',
          label: '顶部偏斜翼',
          side: 'top',
          children: [
            { id: 'tc1', label: '超长首列', children: Array.from({ length: 8 }, (_, i) => ({ id: `tl1_${i}`, label: `首列能力条目 ${i + 1}` })) },
            { id: 'tc2', label: '次列', children: Array.from({ length: 4 }, (_, i) => ({ id: `tl2_${i}`, label: `次列条目 ${i + 1}` })) },
            { id: 'tc3', label: '三列', children: Array.from({ length: 3 }, (_, i) => ({ id: `tl3_${i}`, label: `三列条目 ${i + 1}` })) },
            { id: 'tc4', label: '极短末列', children: [{ id: 'tl4_0', label: '唯一叶子' }] },
          ],
        },
        {
          id: 'right-tall',
          label: '超高右翼',
          side: 'right',
          children: Array.from({ length: 6 }, (_, g) => ({
            id: `rg${g}`,
            label: `右组 ${g + 1}`,
            children: Array.from({ length: 5 }, (_, i) => ({ id: `rl${g}_${i}`, label: `右侧能力项 ${g + 1}-${i + 1}` })),
          })),
        },
        { id: 'bot', label: '底部翼', side: 'bottom', children: [{ id: 'b1', label: '底项' }] },
        { id: 'lft', label: '左侧翼', side: 'left', children: [{ id: 'l1', label: '左项' }] },
      ],
    },
  });
  const skewRes = computeMindMapLayout(skewedModel, { measureWidth: measureFontWidth });
  assertZeroNodeOverlaps(skewRes, 4);
  for (const e of skewRes.edges.filter((ed) => ed.kind === 'top-gutter-bus')) {
    const segs = [
      [e.x1, e.y1, e.x1, e.busY],
      [e.x1, e.busY, e.gutterX, e.busY],
      [e.gutterX, e.busY, e.gutterX, e.y2],
      [e.gutterX, e.y2, e.x2, e.y2],
    ];
    for (const [sx1, sy1, sx2, sy2] of segs) {
      for (const n of skewRes.nodes) {
        if (n.node.id === e.fromId || n.node.id === e.toId) continue;
        assert.equal(
          segmentIntersectsBox(sx1, sy1, sx2, sy2, n, 1),
          false,
          `偏斜树 top-gutter-bus ${e.fromId}->${e.toId} 穿越节点 "${n.node.id}"`,
        );
      }
    }
  }

  // P1-2: Long title & subtitle on narrow 1-node tree must expand canvas width so text never clips
  const longTitle = '这是一个用于验证超长主标题在极窄单节点思维导图场景下绝不发生左右裁切的完整测试标题';
  const narrowModel = validateMindMapModel({
    type: 'mindmap',
    title: longTitle,
    subtitle: '副标题同样需要完整留在可视画布安全边距内',
    root: { id: 'solo', label: '单节点' },
  });
  const narrowRes = computeMindMapLayout(narrowModel, { measureWidth: measureFontWidth });
  assert.ok(
    narrowRes.width >= Math.ceil(measureFontWidth(longTitle, 20, 700)) + 96,
    `画布宽 ${narrowRes.width} 应覆盖长标题与安全边距`,
  );

  // P1-3: Monochrome tech icons (wechatpay/alipay/wechat) + multi-color icons on dark tech theme
  const darkIconModel = {
    type: 'mindmap',
    root: {
      id: 'pay',
      label: '多渠道支付',
      icon: 'wechatpay',
      children: [
        { id: 'ali', label: '支付宝', icon: 'alipay' },
        { id: 'wx', label: '微信生态', icon: 'wechat' },
        { id: 'py', label: 'Python 服务', icon: 'python' },
        { id: 'gr', label: 'Grafana 看板', icon: 'grafana' },
      ],
    },
  };
  const darkRes = await renderMindMap(darkIconModel, { style: 'tech', outline: 'normal', png: true, interactive: true });
  assert.equal(darkRes.ok, true);
  assert.match(darkRes.svgContent, /data-mm-tech-icon="alipay" fill="#E6EDF3" color="#E6EDF3"/);
  assert.ok(darkRes.htmlContent.includes('updateSelectedDom'), 'HTML 应就地切换选中态不破坏 dblclick');
  assert.ok(darkRes.htmlContent.includes('didDrag'), 'HTML 应屏蔽拖拽结束误触 click');
  assert.ok(darkRes.htmlContent.includes('e.metaKey || e.ctrlKey || e.altKey'), 'HTML 应放行浏览器修饰快捷键');
  assert.ok(darkRes.htmlContent.includes('16384 / Math.max(1, w)'), 'HTML 应夹紧单边 16384 像素上限');
});
