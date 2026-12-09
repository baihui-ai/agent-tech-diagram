import { wrapCjkSync, maxTokenWidth } from './cjk-wrap.mjs';

/**
 * Pure, zero-Node-dependency Mind Map validator & 4-mode layout engine:
 *   - four-way  (adaptive 4-side space-filling: Left/Right horizontal trees + Top/Bottom guttered compact columns)
 *   - balanced  (Root centered, Left & Right height-balanced wings)
 *   - tree-right (classic left-to-right tree)
 *   - top-down  (Root at top, compact horizontal L1 columns flowing downward)
 *
 * Shared single source of truth between static SVG/PNG rendering and offline interactive HTML.
 */

const VALID_LAYOUTS = new Set(['auto', 'four-way', 'balanced', 'tree-right', 'top-down']);
const VALID_SIDES = new Set(['auto', 'top', 'right', 'bottom', 'left']);
const VALID_DIRECTION_ORDERS = new Set(['clockwise', 'weight']);
const VALID_OUTLINES = new Set(['normal', 'hand-drawn']);
const VALID_BADGE_TONES = new Set(['danger', 'warning', 'info', 'success', 'neutral', 'purple']);
const PRESET_COLOR_NAMES = ['blue', 'orange', 'green', 'purple', 'teal', 'rose'];
const PRESET_COLOR_SET = new Set(PRESET_COLOR_NAMES);
const HEX6_RE = /^#[0-9a-fA-F]{6}$/;
const LEADING_FORBIDDEN_PUNCT = /^[，。；：、·,.!?:;》»）”’\]】）}！？…—\-\s]+/u;

const MAX_DEPTH = 10;
const MAX_NODES = 400;

export function fallbackMeasureWidth(text, size = 14, weight = 400) {
  const s = String(text ?? '');
  const boldBoost = weight >= 650 ? 1.05 : 1.0;
  let w = 0;
  for (const ch of s) {
    if (/[MWmw@%]/.test(ch)) w += size * 1.0;
    else if (/[ilI1 .,:;!|()\[\]]/.test(ch)) w += size * 0.42;
    else if (/[A-Z]/.test(ch)) w += size * 0.74;
    else if (/[\x00-\x7f]/.test(ch)) w += size * 0.6;
    else w += size * 1.02;
  }
  return w * boldBoost;
}

export function inferBadgeTone(text) {
  const key = String(text ?? '').trim().toLowerCase();
  if (/^(p0|s0|critical|blocker|risk|error|fail|high)$/.test(key)) return 'danger';
  if (/^(p1|s1|warn|warning|wip|beta|medium)$/.test(key)) return 'warning';
  if (/^(p2|p3|low|todo|later|optional)$/.test(key)) return 'neutral';
  if (/^(done|ok|pass|passed|ready|ga|stable)$/.test(key)) return 'success';
  if (/^(new|ai|llm|core|key|hot)$/.test(key)) return 'purple';
  return 'info';
}

export function normalizeBadge(node) {
  const raw = node.badge ?? node.priority;
  if (raw === undefined || raw === null || raw === '') return null;
  if (typeof raw === 'string') {
    const text = raw.trim();
    if (!text) return null;
    return { text, tone: inferBadgeTone(text) };
  }
  if (typeof raw === 'object') {
    const text = typeof raw.text === 'string' ? raw.text.trim() : '';
    if (!text) throw Error(`BADGE_INVALID: 节点 "${node.id}" 的 badge.text 必须为非空字符串`);
    const tone = raw.tone === undefined ? inferBadgeTone(text) : String(raw.tone).trim();
    if (!VALID_BADGE_TONES.has(tone)) {
      throw Error(`BADGE_TONE_INVALID: 节点 "${node.id}" 的 badge.tone "${tone}" 不合法`);
    }
    return { text, tone };
  }
  throw Error(`BADGE_INVALID: 节点 "${node.id}" 的 badge 必须为字符串或对象`);
}

function cleanSubtitle(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const stripped = trimmed.replace(LEADING_FORBIDDEN_PUNCT, '').trim();
  return stripped || trimmed;
}

export function validateMindMapModel(input, { isKnownIcon } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw Error('INVALID_MODEL: mindmap 输入必须为非空对象');
  }
  if (!input.root || typeof input.root !== 'object' || Array.isArray(input.root)) {
    throw Error('MISSING_ROOT: mindmap 缺少有效的 root 节点');
  }

  const layout = input.layout === undefined ? 'auto' : String(input.layout);
  if (!VALID_LAYOUTS.has(layout)) {
    throw Error(`INVALID_LAYOUT: 不支持的布局模式 "${layout}"，可选 ${[...VALID_LAYOUTS].join(', ')}`);
  }

  const directionOrder = input.directionOrder === undefined ? 'clockwise' : String(input.directionOrder);
  if (!VALID_DIRECTION_ORDERS.has(directionOrder)) {
    throw Error(`INVALID_DIRECTION_ORDER: 不支持的分配策略 "${directionOrder}"`);
  }

  const outline = input.outline === undefined ? 'normal' : String(input.outline);
  if (!VALID_OUTLINES.has(outline)) {
    throw Error(`INVALID_OUTLINE: 不支持的线条模式 "${outline}"`);
  }

  const seenIds = new Set();
  const ancestors = new WeakSet();
  let totalNodes = 0;

  function cloneAndValidate(raw, depth, l1Index, inheritedColor) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw Error(`INVALID_NODE: depth=${depth} 存在非法子节点（必须为非空对象）`);
    }
    if (ancestors.has(raw)) {
      throw Error('CIRCULAR_REFERENCE: mindmap 节点树存在循环引用');
    }
    if (depth > MAX_DEPTH) {
      throw Error(`MAX_DEPTH: 思维导图最大深度不能超过 ${MAX_DEPTH} 层`);
    }
    totalNodes += 1;
    if (totalNodes > MAX_NODES) {
      throw Error(`MAX_NODES: 思维导图节点总数不能超过 ${MAX_NODES} 个`);
    }

    if (typeof raw.id !== 'string' || !raw.id.trim()) {
      throw Error(`MISSING_ID: depth=${depth} 节点缺少非空 id`);
    }
    const id = raw.id.trim();
    if (seenIds.has(id)) {
      throw Error(`DUPLICATE_ID: 节点 id "${id}" 重复`);
    }
    seenIds.add(id);

    if (typeof raw.label !== 'string' || !raw.label.trim()) {
      throw Error(`MISSING_LABEL: 节点 "${id}" 缺少非空 label`);
    }
    const label = raw.label.trim();
    const subtitle = cleanSubtitle(raw.subtitle);

    let icon = null;
    if (raw.icon !== undefined && raw.icon !== null && raw.icon !== '') {
      if (typeof raw.icon !== 'string' || !raw.icon.trim()) {
        throw Error(`INVALID_ICON: 节点 "${id}" 的 icon 必须为非空字符串`);
      }
      icon = raw.icon.trim();
      if (typeof isKnownIcon === 'function' && !isKnownIcon(icon)) {
        throw Error(`UNKNOWN_ICON: 节点 "${id}" 使用了未支持的图标 "${icon}"`);
      }
    }

    let color = inheritedColor;
    if (raw.color !== undefined && raw.color !== null && raw.color !== '') {
      const c = String(raw.color).trim();
      const lower = c.toLowerCase();
      if (PRESET_COLOR_SET.has(lower)) color = lower;
      else if (HEX6_RE.test(c)) color = c;
      else throw Error(`INVALID_COLOR: 节点 "${id}" 的 color "${c}" 必须为预设色名或 6 位 Hex (#RRGGBB)`);
    } else if (depth === 1) {
      color = PRESET_COLOR_NAMES[l1Index % PRESET_COLOR_NAMES.length];
    }

    let side = 'auto';
    if (raw.side !== undefined && raw.side !== null && raw.side !== '') {
      side = String(raw.side).trim();
      if (!VALID_SIDES.has(side)) {
        throw Error(`INVALID_SIDE: 节点 "${id}" 的 side "${side}" 不合法`);
      }
      if (depth !== 1 && side !== 'auto') {
        throw Error(`INVALID_SIDE_DEPTH: 仅一级分支允许指定非 auto 的 side（节点 "${id}" 位于 depth=${depth}）`);
      }
    }

    const badge = normalizeBadge(raw);
    const collapsed = Boolean(raw.collapsed);

    if (raw.children !== undefined && !Array.isArray(raw.children)) {
      throw Error(`INVALID_CHILDREN: 节点 "${id}" 的 children 必须为数组`);
    }

    ancestors.add(raw);
    const rawChildren = raw.children ?? [];
    const children = rawChildren.map((ch, idx) =>
      cloneAndValidate(ch, depth + 1, depth === 0 ? idx : l1Index, depth === 0 ? null : color),
    );
    ancestors.delete(raw);

    let descendantCount = 0;
    let leafCount = children.length === 0 ? 1 : 0;
    for (const ch of children) {
      descendantCount += 1 + ch.descendantCount;
      leafCount += ch.leafCount;
    }

    return {
      id,
      label,
      subtitle,
      icon,
      badge,
      color: color ?? 'blue',
      side,
      collapsed,
      depth,
      l1Index: depth === 0 ? -1 : l1Index,
      descendantCount,
      leafCount,
      children,
    };
  }

  const root = cloneAndValidate(input.root, 0, -1, null);
  const title = typeof input.title === 'string' && input.title.trim() ? input.title.trim() : '';
  const subtitle = cleanSubtitle(input.subtitle);

  return {
    type: 'mindmap',
    title,
    subtitle,
    layout,
    directionOrder,
    theme: typeof input.theme === 'string' && input.theme.trim() ? input.theme.trim() : null,
    outline,
    showLegend: input.showLegend !== false,
    totalNodes,
    root,
  };
}

export function resolveEffectiveLayout(model, overrideLayout) {
  const requested = overrideLayout ?? model.layout ?? 'auto';
  if (!VALID_LAYOUTS.has(requested)) {
    throw Error(`INVALID_LAYOUT: 不支持的布局模式 "${requested}"`);
  }
  const l1Count = model.root.children.length;
  if (l1Count === 0) return requested === 'auto' ? 'tree-right' : requested;
  if (requested !== 'auto') return requested;
  if (l1Count >= 4 || (l1Count === 3 && model.totalNodes >= 18)) return 'four-way';
  if (l1Count >= 2 && model.totalNodes >= 9) return 'balanced';
  return 'tree-right';
}

function safeWrapLines(text, maxW, fontSize, weight, measureFn) {
  const s = String(text ?? '').trim();
  if (!s) return [];
  const measure = (t) => measureFn(t, fontSize, weight);
  if (measure(s) <= maxW) return [s];

  let targetW = maxW;
  const maxTok = maxTokenWidth(s, measure, { wordSegment: true, allowHyphenBreak: true });
  if (maxTok > targetW && maxTok <= 360) {
    targetW = Math.ceil(maxTok) + 6;
  }

  try {
    return wrapCjkSync(s, targetW, measure, {
      wordSegment: true,
      allowHyphenBreak: true,
      preserveLineCount: true,
      trimMode: 'both',
    });
  } catch {
    // Extreme unbreakable string (e.g., long URL) fallback: safe character-level slicing
    const cap = Math.min(Math.max(targetW, maxW), 360);
    const out = [];
    let cur = '';
    for (const ch of s) {
      if (cur && measure(cur + ch) > cap) {
        out.push(cur);
        cur = ch;
      } else {
        cur += ch;
      }
    }
    if (cur) out.push(cur);
    return out;
  }
}

function styleMetricsForDepth(depth) {
  if (depth === 0) {
    return {
      fontSize: 18, fontWeight: 700, lineHeight: 24,
      subSize: 12, subLineHeight: 17,
      iconSize: 20, padX: 20, padY: 13, radius: 16, maxTextW: 260,
      minW: 130, minH: 48,
    };
  }
  if (depth === 1) {
    return {
      fontSize: 15, fontWeight: 700, lineHeight: 21,
      subSize: 11.5, subLineHeight: 16,
      iconSize: 18, padX: 15, padY: 10, radius: 12, maxTextW: 260,
      minW: 110, minH: 40,
    };
  }
  if (depth === 2) {
    return {
      fontSize: 13.5, fontWeight: 600, lineHeight: 19,
      subSize: 11, subLineHeight: 15,
      iconSize: 16, padX: 12, padY: 7, radius: 8, maxTextW: 200,
      minW: 72, minH: 32,
    };
  }
  return {
    fontSize: 12.5, fontWeight: 400, lineHeight: 17.5,
    subSize: 10.5, subLineHeight: 14,
    iconSize: 14, padX: 10, padY: 6, radius: 6, maxTextW: 210,
    minW: 48, minH: 28,
  };
}

function measureNodeBox(node, measureFn) {
  const m = styleMetricsForDepth(node.depth);
  const labelLines = safeWrapLines(node.label, m.maxTextW, m.fontSize, m.fontWeight, measureFn);
  const subLines = node.subtitle && node.depth <= 2
    ? safeWrapLines(node.subtitle, m.maxTextW, m.subSize, 400, measureFn)
    : [];

  let textW = 0;
  for (const line of labelLines) {
    textW = Math.max(textW, measureFn(line, m.fontSize, m.fontWeight));
  }
  for (const line of subLines) {
    textW = Math.max(textW, measureFn(line, m.subSize, 400));
  }
  textW = Math.ceil(textW);

  const hasIcon = Boolean(node.icon);
  const iconBlockW = hasIcon ? m.iconSize + 7 : 0;
  // Optical alignment (better-ui): 2px less padding on the leading icon side
  const padLeft = hasIcon ? Math.max(8, m.padX - 2) : m.padX;
  const padRight = m.padX;

  let badgeW = 0;
  let badgeH = 0;
  if (node.badge) {
    const bTextW = Math.ceil(measureFn(node.badge.text, 10.5, 600));
    badgeW = Math.max(24, bTextW + 10);
    badgeH = 18;
  }
  const badgeBlockW = node.badge ? badgeW + 12 : 0;

  const contentH =
    labelLines.length * m.lineHeight +
    (subLines.length > 0 ? 3 + subLines.length * m.subLineHeight : 0);

  const l1BarExtra = node.depth === 1 ? 4 : 0;
  // Enforce >= 44x28 so sketchOutline (requires >= 24x24) never throws
  const width = Math.max(44, m.minW, Math.ceil(padLeft + l1BarExtra + iconBlockW + textW + badgeBlockW + padRight + 2));
  const height = Math.max(28, m.minH, Math.ceil(contentH + m.padY * 2));

  return {
    node,
    m,
    width,
    height,
    padLeft,
    padRight,
    iconSize: hasIcon ? m.iconSize : 0,
    labelLines,
    subLines,
    badgeW,
    badgeH,
    textW,
  };
}

function visibleChildren(node, respectCollapsed) {
  if (!node.children || node.children.length === 0) return [];
  if (respectCollapsed && node.collapsed && node.depth > 0) return [];
  return node.children;
}

/**
 * Horizontal tree subtree (dir = +1 right, dir = -1 left).
 * Returns relative positions anchored at subtree's top-left (0, 0).
 */
function layoutHorizontalSubtree(node, dir, respectCollapsed, boxMap) {
  const b = boxMap.get(node.id);
  const kids = visibleChildren(node, respectCollapsed);
  if (kids.length === 0) {
    const item = {
      node, b, x: 0, y: 0, w: b.width, h: b.height,
      wing: dir > 0 ? 'right' : 'left',
      anchorMode: 'horizontal',
    };
    return {
      nodes: [item],
      edges: [],
      rootItem: item,
      width: b.width,
      height: b.height,
    };
  }

  const hGap = node.depth === 0 ? 58 : node.depth === 1 ? 44 : 34;
  const vGap = node.depth >= 2 ? 8 : 16;

  const childLayouts = kids.map((ch) => layoutHorizontalSubtree(ch, dir, respectCollapsed, boxMap));
  const childrenTotalH =
    childLayouts.reduce((sum, cl) => sum + cl.height, 0) + vGap * (childLayouts.length - 1);
  const maxChildW = Math.max(...childLayouts.map((cl) => cl.width));

  const totalH = Math.max(b.height, childrenTotalH);
  const totalW = b.width + hGap + maxChildW;

  const selfY = (totalH - b.height) / 2;
  const selfX = dir > 0 ? 0 : totalW - b.width;
  const rootItem = {
    node, b, x: selfX, y: selfY, w: b.width, h: b.height,
    wing: dir > 0 ? 'right' : 'left',
    anchorMode: 'horizontal',
  };

  const nodes = [rootItem];
  const edges = [];

  let curY = (totalH - childrenTotalH) / 2;
  for (const cl of childLayouts) {
    const offsetX = dir > 0 ? b.width + hGap : totalW - b.width - hGap - cl.width;
    const offsetY = curY;

    for (const n of cl.nodes) {
      nodes.push({ ...n, x: n.x + offsetX, y: n.y + offsetY });
    }
    for (const e of cl.edges) {
      edges.push(shiftEdge(e, offsetX, offsetY));
    }

    const childRootX = cl.rootItem.x + offsetX;
    const childRootY = cl.rootItem.y + offsetY;
    const x1 = dir > 0 ? selfX + b.width : selfX;
    const y1 = selfY + b.height / 2;
    const x2 = dir > 0 ? childRootX : childRootX + cl.rootItem.w;
    const y2 = childRootY + cl.rootItem.h / 2;

    edges.push({
      kind: 'bezier',
      fromId: node.id,
      toId: cl.rootItem.node.id,
      color: cl.rootItem.node.color,
      depth: node.depth,
      x1, y1, x2, y2,
      cx1: x1 + (x2 - x1) * 0.5,
      cy1: y1,
      cx2: x1 + (x2 - x1) * 0.5,
      cy2: y2,
    });

    curY += cl.height + vGap;
  }

  return { nodes, edges, rootItem, width: totalW, height: totalH };
}

/**
 * Compact vertical column for an L2 group (used in top/bottom wings and top-down mode).
 * L2 sits at top; L3..L10 stack top-to-bottom indented along L2's inner left rail (capped indent).
 */
function layoutCompactColumn(l2Node, wingName, respectCollapsed, boxMap) {
  const b2 = boxMap.get(l2Node.id);
  const nodes = [];
  const edges = [];

  const rootItem = {
    node: l2Node,
    b: b2,
    x: 0,
    y: 0,
    w: b2.width,
    h: b2.height,
    wing: wingName,
    anchorMode: 'column',
  };
  nodes.push(rootItem);

  let curY = b2.height;
  let maxW = b2.width;
  const vGap = 8;

  function placeDescendants(parentItem, parentNode) {
    const kids = visibleChildren(parentNode, respectCollapsed);
    if (kids.length === 0) return;

    const indentStep = parentNode.depth < 6 ? 16 : 0; // cap indent for depth >= 6 (P1-5)
    const childX = parentItem.x + indentStep;
    const isCapped = indentStep === 0;
    // When indentStep === 0 (depth >= 6), route along outer left rail (parentItem.x - 4)
    // instead of inner spineX (parentItem.x + 8) so connectors NEVER cross child cards (P0-1).
    const spineX = isCapped ? parentItem.x - 4 : parentItem.x + 8;

    for (const ch of kids) {
      curY += vGap;
      const bc = boxMap.get(ch.id);
      const childItem = {
        node: ch,
        b: bc,
        x: childX,
        y: curY,
        w: bc.width,
        h: bc.height,
        wing: wingName,
        anchorMode: 'column-leaf',
      };
      nodes.push(childItem);
      maxW = Math.max(maxW, childX + bc.width);

      edges.push(
        isCapped
          ? {
              kind: 'outer-elbow',
              fromId: parentNode.id,
              toId: ch.id,
              color: ch.color,
              depth: parentNode.depth,
              x1: parentItem.x,
              y1: parentItem.y + parentItem.h - 5,
              x2: childX,
              y2: curY + bc.height / 2,
              spineX,
            }
          : {
              kind: 'elbow',
              fromId: parentNode.id,
              toId: ch.id,
              color: ch.color,
              depth: parentNode.depth,
              x1: spineX,
              y1: parentItem.y + parentItem.h,
              x2: childX,
              y2: curY + bc.height / 2,
              spineX,
            },
      );

      curY += bc.height;
      placeDescendants(childItem, ch);
    }
  }

  placeDescendants(rootItem, l2Node);
  return { nodes, edges, rootItem, width: maxW, height: curY };
}

/**
 * Hybrid compact vertical wing subtree for an L1 branch (dir = -1 top, dir = +1 bottom).
 *
 * Zero-crossing guarantee (P0-1):
 * - bottom (dir = +1): L1 sits at top centered over L2 columns; horizontal bus runs cleanly
 *   at y = l1.bottom + 14 into each L2 top center (l2.cx, l2.top).
 * - top (dir = -1): L1 sits at bottom closest to Root; each L2 column reserves a dedicated
 *   empty left gutter (gutterW = 14px inside colGap = 24px). Horizontal bus runs below all
 *   columns at y = l1.top - 16, travels to gutterX = l2.x - 10, rises cleanly through empty
 *   space to l2.cy, and turns right into (l2.x, l2.cy) — 0 node crossings & natural top-down reading!
 */
function layoutVerticalHybridSubtree(l1Node, dir, respectCollapsed, boxMap) {
  const b1 = boxMap.get(l1Node.id);
  const wingName = dir < 0 ? 'top' : 'bottom';
  const kids = visibleChildren(l1Node, respectCollapsed);

  if (kids.length === 0) {
    const rootItem = {
      node: l1Node, b: b1, x: 0, y: 0, w: b1.width, h: b1.height,
      wing: wingName, anchorMode: 'vertical',
    };
    return { nodes: [rootItem], edges: [], rootItem, width: b1.width, height: b1.height };
  }

  // If L1 only has direct leaves (no grandchildren) and >= 5 leaves, split into 2 compact columns
  const allDirectLeaves = kids.every((ch) => visibleChildren(ch, respectCollapsed).length === 0);
  if (allDirectLeaves && kids.length >= 5) {
    const mid = Math.ceil(kids.length / 2);
    const groups = [kids.slice(0, mid), kids.slice(mid)];
    return layoutDirectLeafColumns(l1Node, b1, groups, dir, wingName, boxMap);
  }

  const gutterLeft = dir < 0 ? 16 : 0;
  const colGap = dir < 0 ? 18 : 22;
  const busGap = dir < 0 ? 32 : 28;

  const colLayouts = kids.map((ch) => layoutCompactColumn(ch, wingName, respectCollapsed, boxMap));
  const colsTotalW =
    colLayouts.reduce((sum, cl) => sum + gutterLeft + cl.width, 0) +
    colGap * (colLayouts.length - 1);
  const maxColH = Math.max(...colLayouts.map((cl) => cl.height));

  const totalW = Math.max(b1.width, colsTotalW);
  const totalH = b1.height + busGap + maxColH;

  const l1X = (totalW - b1.width) / 2;
  const l1Y = dir < 0 ? maxColH + busGap : 0;
  const rootItem = {
    node: l1Node, b: b1, x: l1X, y: l1Y, w: b1.width, h: b1.height,
    wing: wingName, anchorMode: 'vertical',
  };

  const nodes = [rootItem];
  const edges = [];

  let curX = (totalW - colsTotalW) / 2;
  const busY = dir < 0 ? l1Y - 16 : l1Y + b1.height + 14;

  for (const cl of colLayouts) {
    const colX = curX + gutterLeft;
    // Align all L2 column headers cleanly on one shared horizontal rail (better-layout)
    const colY = dir < 0 ? 0 : b1.height + busGap;

    for (const n of cl.nodes) {
      nodes.push({ ...n, x: n.x + colX, y: n.y + colY });
    }
    for (const e of cl.edges) {
      edges.push(shiftEdge(e, colX, colY));
    }

    const l2X = cl.rootItem.x + colX;
    const l2Y = cl.rootItem.y + colY;
    const l2W = cl.rootItem.w;
    const l2H = cl.rootItem.h;

    if (dir < 0) {
      // Top wing: clean left-gutter bus route — guaranteed 0 crossings with L3 leaves!
      const gutterX = l2X - 10;
      edges.push({
        kind: 'top-gutter-bus',
        fromId: l1Node.id,
        toId: cl.rootItem.node.id,
        color: l1Node.color,
        depth: 1,
        x1: l1X + b1.width / 2,
        y1: l1Y,
        busY,
        gutterX,
        x2: l2X,
        y2: l2Y + l2H / 2,
      });
    } else {
      // Bottom wing: top bus straight into L2 top center
      edges.push({
        kind: 'bottom-bus',
        fromId: l1Node.id,
        toId: cl.rootItem.node.id,
        color: l1Node.color,
        depth: 1,
        x1: l1X + b1.width / 2,
        y1: l1Y + b1.height,
        busY,
        x2: l2X + l2W / 2,
        y2: l2Y,
      });
    }

    curX += gutterLeft + cl.width + colGap;
  }

  return { nodes, edges, rootItem, width: totalW, height: totalH };
}

function layoutDirectLeafColumns(l1Node, b1, groups, dir, wingName, boxMap) {
  const gutterLeft = 16;
  const colGap = 20;
  const busGap = 30;
  const vGap = 8;

  const cols = groups.map((items) => {
    let y = 0;
    let w = 0;
    const placed = [];
    for (const ch of items) {
      const bc = boxMap.get(ch.id);
      placed.push({ node: ch, b: bc, x: 0, y, w: bc.width, h: bc.height, wing: wingName, anchorMode: 'column-leaf' });
      w = Math.max(w, bc.width);
      y += bc.height + vGap;
    }
    return { placed, width: w, height: Math.max(0, y - vGap) };
  });

  const colsTotalW = cols.reduce((s, c) => s + gutterLeft + c.width, 0) + colGap * (cols.length - 1);
  const maxColH = Math.max(...cols.map((c) => c.height));
  const totalW = Math.max(b1.width, colsTotalW);
  const totalH = b1.height + busGap + maxColH;

  const l1X = (totalW - b1.width) / 2;
  const l1Y = dir < 0 ? maxColH + busGap : 0;
  const rootItem = { node: l1Node, b: b1, x: l1X, y: l1Y, w: b1.width, h: b1.height, wing: wingName, anchorMode: 'vertical' };

  const nodes = [rootItem];
  const edges = [];
  const busY = dir < 0 ? l1Y - 15 : l1Y + b1.height + 15;

  let curX = (totalW - colsTotalW) / 2;
  for (const col of cols) {
    const colX = curX + gutterLeft;
    const colY = dir < 0 ? maxColH - col.height : b1.height + busGap;
    const gutterX = colX - 10;

    for (const item of col.placed) {
      const nx = item.x + colX;
      const ny = item.y + colY;
      nodes.push({ ...item, x: nx, y: ny });
      edges.push({
        kind: 'top-gutter-bus',
        fromId: l1Node.id,
        toId: item.node.id,
        color: l1Node.color,
        depth: 1,
        x1: l1X + b1.width / 2,
        y1: dir < 0 ? l1Y : l1Y + b1.height,
        busY,
        gutterX,
        x2: nx,
        y2: ny + item.h / 2,
      });
    }
    curX += gutterLeft + col.width + colGap;
  }

  return { nodes, edges, rootItem, width: totalW, height: totalH };
}

function shiftEdge(e, dx, dy) {
  const out = { ...e };
  if (out.x1 !== undefined) out.x1 += dx;
  if (out.y1 !== undefined) out.y1 += dy;
  if (out.x2 !== undefined) out.x2 += dx;
  if (out.y2 !== undefined) out.y2 += dy;
  if (out.cx1 !== undefined) out.cx1 += dx;
  if (out.cy1 !== undefined) out.cy1 += dy;
  if (out.cx2 !== undefined) out.cx2 += dx;
  if (out.cy2 !== undefined) out.cy2 += dy;
  if (out.busY !== undefined) out.busY += dy;
  if (out.gutterX !== undefined) out.gutterX += dx;
  if (out.spineX !== undefined) out.spineX += dx;
  return out;
}

function shiftNodes(nodes, dx, dy) {
  for (const n of nodes) {
    n.x += dx;
    n.y += dy;
  }
}

function shiftEdges(edges, dx, dy) {
  for (let i = 0; i < edges.length; i++) {
    edges[i] = shiftEdge(edges[i], dx, dy);
  }
}

function boxesOverlap(a, b, pad) {
  return (
    a.x - pad < b.x + b.w &&
    a.x + a.w + pad > b.x &&
    a.y - pad < b.y + b.h &&
    a.y + a.h + pad > b.y
  );
}

function assignFourWaySides(branches, directionOrder, metricsById) {
  const fixed = { top: [], right: [], bottom: [], left: [] };
  const auto = [];
  for (const br of branches) {
    if (br.side && br.side !== 'auto') fixed[br.side].push(br);
    else auto.push(br);
  }
  if (auto.length === 0) return fixed;

  const hasFixed = Object.values(fixed).some((arr) => arr.length > 0);

  if (!hasFixed && auto.length < 4) {
    if (auto.length === 1) return { top: [], right: [auto[0]], bottom: [], left: [] };
    if (auto.length === 2) return { top: [], right: [auto[0]], bottom: [], left: [auto[1]] };
    return { top: [], right: [auto[0]], bottom: [auto[1]], left: [auto[2]] };
  }

  if (!hasFixed && directionOrder === 'clockwise') {
    if (auto.length === 4) {
      return { top: [auto[0]], right: [auto[1]], bottom: [auto[2]], left: [auto[3]] };
    }
    if (auto.length > 4) {
      let best = null;
      const n = auto.length;
      for (let i = 1; i <= n - 3; i++) {
        for (let j = i + 1; j <= n - 2; j++) {
          for (let k = j + 1; k <= n - 1; k++) {
            const cand = {
              top: auto.slice(0, i),
              right: auto.slice(i, j),
              bottom: auto.slice(j, k),
              left: auto.slice(k),
            };
            const score = scoreFourWayCandidate(cand, metricsById);
            if (!best || score < best.score) best = { cand, score };
          }
        }
      }
      return best.cand;
    }
  }

  // Greedy weight / aspect balance (handles fixed overrides & directionOrder='weight')
  const order = [...auto].sort((a, b) => (b.leafCount + b.descendantCount) - (a.leafCount + a.descendantCount));
  const sides = ['top', 'right', 'bottom', 'left'];
  for (const br of order) {
    let bestSide = 'right';
    let bestScore = Infinity;
    for (const s of sides) {
      const cand = {
        top: [...fixed.top],
        right: [...fixed.right],
        bottom: [...fixed.bottom],
        left: [...fixed.left],
      };
      cand[s].push(br);
      const sc = scoreFourWayCandidate(cand, metricsById);
      if (sc < bestScore) {
        bestScore = sc;
        bestSide = s;
      }
    }
    fixed[bestSide].push(br);
  }
  return fixed;
}

function scoreFourWayCandidate(cand, metricsById) {
  const sumW = (arr) => arr.reduce((s, b) => s + metricsById.get(b.id).vW, 0) + Math.max(0, arr.length - 1) * 32;
  const maxH = (arr) => arr.reduce((m, b) => Math.max(m, metricsById.get(b.id).vH), 0);
  const sumH = (arr) => arr.reduce((s, b) => s + metricsById.get(b.id).hH, 0) + Math.max(0, arr.length - 1) * 28;
  const maxW = (arr) => arr.reduce((m, b) => Math.max(m, metricsById.get(b.id).hW), 0);

  const topW = sumW(cand.top), topH = maxH(cand.top);
  const botW = sumW(cand.bottom), botH = maxH(cand.bottom);
  const leftW = maxW(cand.left), leftH = sumH(cand.left);
  const rightW = maxW(cand.right), rightH = sumH(cand.right);

  const estW = Math.max(topW, botW, leftW + rightW + 320);
  const estH = Math.max(leftH, rightH, topH + botH + 180);
  const aspect = estW / Math.max(1, estH);
  const aspectPenalty = Math.abs(aspect - 1.72) * 140;
  const lrDiff = Math.abs(leftH - rightH) * 0.18;
  const tbDiff = Math.abs(topW - botW) * 0.12;
  return aspectPenalty + lrDiff + tbDiff + (estW * estH) / 18000;
}

function packVerticalWing(branches, dir, respectCollapsed, boxMap, rootBox) {
  if (branches.length === 0) return { nodes: [], edges: [], l1Items: [] };
  const branchGap = 32;
  const rootGap = 58;
  const subs = branches.map((br) => layoutVerticalHybridSubtree(br, dir, respectCollapsed, boxMap));
  const totalW = subs.reduce((s, sub) => s + sub.width, 0) + branchGap * (subs.length - 1);
  const maxH = Math.max(...subs.map((sub) => sub.height));

  const nodes = [];
  const edges = [];
  const l1Items = [];

  let curX = -totalW / 2;
  for (const sub of subs) {
    // Top wing: bottom-aligned closest to Root; Bottom wing: top-aligned closest to Root (P0-1)
    const offsetX = curX;
    const offsetY = dir < 0
      ? -rootBox.height / 2 - rootGap - sub.height
      : rootBox.height / 2 + rootGap;

    for (const n of sub.nodes) {
      nodes.push({ ...n, x: n.x + offsetX, y: n.y + offsetY });
    }
    for (const e of sub.edges) {
      edges.push(shiftEdge(e, offsetX, offsetY));
    }
    l1Items.push({
      node: sub.rootItem.node,
      x: sub.rootItem.x + offsetX,
      y: sub.rootItem.y + offsetY,
      w: sub.rootItem.w,
      h: sub.rootItem.h,
    });
    curX += sub.width + branchGap;
  }
  return { nodes, edges, l1Items, maxH, totalW };
}

function packHorizontalWing(branches, dir, respectCollapsed, boxMap, rootBox) {
  if (branches.length === 0) return { nodes: [], edges: [], l1Items: [] };
  const branchGap = 28;
  const rootGap = 64;
  const subs = branches.map((br) => layoutHorizontalSubtree(br, dir, respectCollapsed, boxMap));
  const totalH = subs.reduce((s, sub) => s + sub.height, 0) + branchGap * (subs.length - 1);

  const nodes = [];
  const edges = [];
  const l1Items = [];

  let curY = -totalH / 2;
  for (const sub of subs) {
    const offsetX = dir > 0
      ? rootBox.width / 2 + rootGap
      : -rootBox.width / 2 - rootGap - sub.width;
    const offsetY = curY;

    for (const n of sub.nodes) {
      nodes.push({ ...n, x: n.x + offsetX, y: n.y + offsetY });
    }
    for (const e of sub.edges) {
      edges.push(shiftEdge(e, offsetX, offsetY));
    }
    l1Items.push({
      node: sub.rootItem.node,
      x: sub.rootItem.x + offsetX,
      y: sub.rootItem.y + offsetY,
      w: sub.rootItem.w,
      h: sub.rootItem.h,
    });
    curY += sub.height + branchGap;
  }
  return { nodes, edges, l1Items };
}

/**
 * Node-level exact 4-sided AABB corner clearance (P0-1 & P0-2).
 * - Includes lightweight virtual guard boxes for top-wing vertical gutter channels & bus bar so
 *   left/right wing nodes can never intrude into a shorter column's gutter path.
 * - Computes full single-step separation (fullNeedX / fullNeedY) across all Y-overlapping /
 *   X-overlapping pairs so even heavily skewed 400-node trees converge cleanly in 1-2 steps.
 */
function buildWingCollisionBoxes(wing, sideName, rootItem) {
  const boxes = wing.nodes.map((n) => ({ x: n.x, y: n.y, w: n.w, h: n.h }));
  if (sideName === 'top' || sideName === 'bottom') {
    for (const e of wing.edges) {
      if (e.kind === 'top-gutter-bus') {
        const yTop = Math.min(e.y2, e.busY);
        const yBot = Math.max(e.y2, e.busY);
        boxes.push({ x: e.gutterX - 4, y: yTop, w: 12, h: Math.max(4, yBot - yTop) });
        const xLo = Math.min(e.x1, e.gutterX);
        const xHi = Math.max(e.x1, e.gutterX);
        boxes.push({ x: xLo, y: e.busY - 4, w: Math.max(4, xHi - xLo), h: 8 });
      }
    }
    // Protect multi-L1 horizontal Root->L1 trunk bus from grazing left/right wings
    if (rootItem && wing.l1Items.length >= 2) {
      const busY = sideName === 'top'
        ? Math.max(...wing.l1Items.map((l) => l.y + l.h)) + 20
        : Math.min(...wing.l1Items.map((l) => l.y)) - 20;
      const xMin = Math.min(rootItem.x + rootItem.w / 2, ...wing.l1Items.map((l) => l.x + l.w / 2));
      const xMax = Math.max(rootItem.x + rootItem.w / 2, ...wing.l1Items.map((l) => l.x + l.w / 2));
      boxes.push({ x: xMin, y: busY - 6, w: Math.max(8, xMax - xMin), h: 12 });
    }
  }
  return boxes;
}

function resolveCornerClearance(wings, rootItem, clearance = 24) {
  const pairs = [
    ['top', 'left', -1, -1],
    ['top', 'right', +1, -1],
    ['bottom', 'left', -1, +1],
    ['bottom', 'right', +1, +1],
  ];

  const allBoxes = () => [
    rootItem,
    ...wings.top.nodes,
    ...wings.bottom.nodes,
    ...wings.left.nodes,
    ...wings.right.nodes,
  ];

  const currentBounds = () => {
    const all = allBoxes();
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const n of all) {
      if (n.x < minX) minX = n.x;
      if (n.y < minY) minY = n.y;
      if (n.x + n.w > maxX) maxX = n.x + n.w;
      if (n.y + n.h > maxY) maxY = n.y + n.h;
    }
    return { w: maxX - minX, h: maxY - minY };
  };

  for (let iter = 0; iter < 12; iter++) {
    let movedAny = false;
    for (const [vKey, hKey, hDir, vDir] of pairs) {
      const vWing = wings[vKey];
      const hWing = wings[hKey];
      if (!vWing.nodes.length || !hWing.nodes.length) continue;

      const vBoxes = buildWingCollisionBoxes(vWing, vKey, rootItem);
      const hBoxes = buildWingCollisionBoxes(hWing, hKey, rootItem);

      let hasCollision = false;
      for (const vn of vBoxes) {
        for (const hn of hBoxes) {
          if (boxesOverlap(vn, hn, clearance)) {
            hasCollision = true;
            break;
          }
        }
        if (hasCollision) break;
      }
      if (!hasCollision) continue;

      // Full single-step separation along X (all Y-overlapping pairs) or Y (all X-overlapping pairs)
      let fullNeedX = 0;
      let fullNeedY = 0;
      for (const vn of vBoxes) {
        for (const hn of hBoxes) {
          const overlapY = vn.y - clearance < hn.y + hn.h && vn.y + vn.h + clearance > hn.y;
          if (overlapY) {
            const needX = hDir > 0
              ? (vn.x + vn.w + clearance) - hn.x
              : (hn.x + hn.w + clearance) - vn.x;
            if (needX > fullNeedX) fullNeedX = needX;
          }
          const overlapX = vn.x - clearance < hn.x + hn.w && vn.x + vn.w + clearance > hn.x;
          if (overlapX) {
            const needY = vDir < 0
              ? (vn.y + vn.h + clearance) - hn.y
              : (hn.y + hn.h + clearance) - vn.y;
            if (needY > fullNeedY) fullNeedY = needY;
          }
        }
      }

      if (fullNeedX > 0 || fullNeedY > 0) {
        const cur = currentBounds();
        const scoreX = fullNeedX > 0
          ? Math.abs((cur.w + fullNeedX) / Math.max(1, cur.h) - 1.72) * 200 + fullNeedX * 0.4
          : Infinity;
        const scoreY = fullNeedY > 0
          ? Math.abs(cur.w / Math.max(1, cur.h + fullNeedY) - 1.72) * 200 + fullNeedY * 0.4
          : Infinity;

        if (scoreX <= scoreY) {
          const dx = hDir * Math.ceil(fullNeedX);
          shiftNodes(hWing.nodes, dx, 0);
          shiftEdges(hWing.edges, dx, 0);
          for (const item of hWing.l1Items) item.x += dx;
        } else {
          const dy = vDir * Math.ceil(fullNeedY);
          shiftNodes(vWing.nodes, 0, dy);
          shiftEdges(vWing.edges, 0, dy);
          for (const item of vWing.l1Items) item.y += dy;
        }
        movedAny = true;
      }
    }
    if (!movedAny) break;
  }
}

export function computeMindMapLayout(model, options = {}) {
  const measureFn = options.measureWidth ?? fallbackMeasureWidth;
  const respectCollapsed = Boolean(options.respectCollapsed);
  const showLegend = options.showLegend !== undefined ? options.showLegend : model.showLegend;
  const effectiveLayout = resolveEffectiveLayout(model, options.layout);

  // Measure every node in the tree
  const boxMap = new Map();
  const walkMeasure = (n) => {
    boxMap.set(n.id, measureNodeBox(n, measureFn));
    for (const ch of n.children) walkMeasure(ch);
  };
  walkMeasure(model.root);

  const rootBox = boxMap.get(model.root.id);
  const rootItem = {
    node: model.root,
    b: rootBox,
    x: -rootBox.width / 2,
    y: -rootBox.height / 2,
    w: rootBox.width,
    h: rootBox.height,
    wing: 'center',
    anchorMode: 'root',
  };

  const allNodes = [rootItem];
  const allEdges = [];
  const l1Branches = model.root.children;

  if (l1Branches.length > 0) {
    if (effectiveLayout === 'tree-right') {
      const rightWing = packHorizontalWing(l1Branches, +1, respectCollapsed, boxMap, rootBox);
      allNodes.push(...rightWing.nodes);
      allEdges.push(...rightWing.edges);
      for (const l1 of rightWing.l1Items) {
        allEdges.push(makeRootEdge(rootItem, l1, 'right'));
      }
    } else if (effectiveLayout === 'top-down') {
      const bottomWing = packVerticalWing(l1Branches, +1, respectCollapsed, boxMap, rootBox);
      allNodes.push(...bottomWing.nodes);
      allEdges.push(...bottomWing.edges);
      for (const l1 of bottomWing.l1Items) {
        allEdges.push(makeRootEdge(rootItem, l1, 'bottom'));
      }
    } else if (effectiveLayout === 'balanced') {
      const leftBranches = [];
      const rightBranches = [];
      const autoBranches = [];
      for (const br of l1Branches) {
        if (br.side === 'left') leftBranches.push(br);
        else if (br.side === 'right') rightBranches.push(br);
        else autoBranches.push(br);
      }
      const heightOf = (br) => layoutHorizontalSubtree(br, +1, respectCollapsed, boxMap).height;
      let leftH = leftBranches.reduce((s, b) => s + heightOf(b) + 28, 0);
      let rightH = rightBranches.reduce((s, b) => s + heightOf(b) + 28, 0);
      const indexed = autoBranches.map((br, idx) => ({ br, idx, h: heightOf(br) }));
      indexed.sort((a, b) => b.h - a.h);
      const pickedLeft = [];
      const pickedRight = [];
      for (const item of indexed) {
        if (rightH <= leftH) {
          pickedRight.push(item);
          rightH += item.h + 28;
        } else {
          pickedLeft.push(item);
          leftH += item.h + 28;
        }
      }
      pickedLeft.sort((a, b) => a.idx - b.idx);
      pickedRight.sort((a, b) => a.idx - b.idx);
      leftBranches.push(...pickedLeft.map((i) => i.br));
      rightBranches.push(...pickedRight.map((i) => i.br));

      const leftWing = packHorizontalWing(leftBranches, -1, respectCollapsed, boxMap, rootBox);
      const rightWing = packHorizontalWing(rightBranches, +1, respectCollapsed, boxMap, rootBox);
      allNodes.push(...leftWing.nodes, ...rightWing.nodes);
      allEdges.push(...leftWing.edges, ...rightWing.edges);
      for (const l1 of leftWing.l1Items) allEdges.push(makeRootEdge(rootItem, l1, 'left'));
      for (const l1 of rightWing.l1Items) allEdges.push(makeRootEdge(rootItem, l1, 'right'));
    } else {
      // four-way adaptive layout
      const metricsById = new Map();
      for (const br of l1Branches) {
        const hSub = layoutHorizontalSubtree(br, +1, respectCollapsed, boxMap);
        const vSub = layoutVerticalHybridSubtree(br, +1, respectCollapsed, boxMap);
        metricsById.set(br.id, { hW: hSub.width, hH: hSub.height, vW: vSub.width, vH: vSub.height });
      }
      const assigned = assignFourWaySides(l1Branches, model.directionOrder, metricsById);
      const wings = {
        top: packVerticalWing(assigned.top, -1, respectCollapsed, boxMap, rootBox),
        bottom: packVerticalWing(assigned.bottom, +1, respectCollapsed, boxMap, rootBox),
        left: packHorizontalWing(assigned.left, -1, respectCollapsed, boxMap, rootBox),
        right: packHorizontalWing(assigned.right, +1, respectCollapsed, boxMap, rootBox),
      };

      resolveCornerClearance(wings, rootItem, 24);

      for (const sideName of ['top', 'right', 'bottom', 'left']) {
        const w = wings[sideName];
        allNodes.push(...w.nodes);
        allEdges.push(...w.edges);
        const useBus = (sideName === 'top' || sideName === 'bottom') && w.l1Items.length >= 2;
        for (const l1 of w.l1Items) {
          allEdges.push(makeRootEdge(rootItem, l1, sideName, useBus));
        }
      }
    }
  }

  // Compute Legend items (only when >= 2 L1 branches)
  const legend = showLegend && l1Branches.length >= 2
    ? l1Branches.map((br) => ({
        id: br.id,
        label: br.label,
        color: br.color,
        width: Math.ceil(measureFn(br.label, 12, 600)) + 22,
      }))
    : [];

  // Normalize coordinates + dedicated top Header / Legend zone (P1-5)
  const padX = 48;
  const padY = 40;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const n of allNodes) {
    if (n.x < minX) minX = n.x;
    if (n.y < minY) minY = n.y;
    if (n.x + n.w > maxX) maxX = n.x + n.w;
    if (n.y + n.h > maxY) maxY = n.y + n.h;
  }
  for (const e of allEdges) {
    const xs = [e.x1, e.x2, e.cx1, e.cx2, e.gutterX, e.spineX].filter(Number.isFinite);
    const ys = [e.y1, e.y2, e.cy1, e.cy2, e.busY].filter(Number.isFinite);
    for (const x of xs) { if (x < minX) minX = x; if (x > maxX) maxX = x; }
    for (const y of ys) { if (y < minY) minY = y; if (y > maxY) maxY = y; }
  }

  const treeW = maxX - minX;
  const treeH = maxY - minY;
  const titleText = model.title && model.title !== model.root.label ? model.title : '';
  const hasTitle = Boolean(titleText);
  const hasSub = Boolean(model.subtitle);

  // Measure title, subtitle, and widest legend item so narrow trees never clip header text (P1-2)
  const titleW = hasTitle ? Math.ceil(measureFn(titleText, 20, 700)) : 0;
  const subW = hasSub ? Math.ceil(measureFn(model.subtitle, 12.5, 400)) : 0;
  const maxLegendItemW = legend.length > 0 ? Math.max(...legend.map((item) => item.width)) : 0;
  const minCanvasW = Math.max(
    treeW + padX * 2,
    titleW + padX * 2,
    subW + padX * 2,
    maxLegendItemW + padX * 2,
    560,
  );
  const legendRows = [];
  if (legend.length > 0) {
    const maxRowW = minCanvasW - padX * 2;
    let row = [];
    let rowW = 0;
    for (const item of legend) {
      if (row.length > 0 && rowW + 16 + item.width > maxRowW) {
        legendRows.push({ items: row, width: rowW });
        row = [item];
        rowW = item.width;
      } else {
        row.push(item);
        rowW += (row.length > 1 ? 16 : 0) + item.width;
      }
    }
    if (row.length > 0) legendRows.push({ items: row, width: rowW });
  }

  let headerH = 0;
  if (hasTitle) headerH += 28;
  if (hasSub) headerH += 18;
  if (legendRows.length > 0) headerH += (headerH > 0 ? 10 : 0) + legendRows.length * 24;
  const headerGap = headerH > 0 ? 26 : 0;

  const canvasW = Math.ceil(minCanvasW);
  const treeOffsetX = Math.round((canvasW - treeW) / 2 - minX);
  const treeOffsetY = Math.round(padY + headerH + headerGap - minY);
  const canvasH = Math.ceil(padY + headerH + headerGap + treeH + padY);

  shiftNodes(allNodes, treeOffsetX, treeOffsetY);
  shiftEdges(allEdges, treeOffsetX, treeOffsetY);

  // Build fold toggle metadata for every node with children
  const toggles = [];
  for (const n of allNodes) {
    if (n.node.depth > 0 && n.node.children.length > 0) {
      const isCollapsed = respectCollapsed && n.node.collapsed;
      const pos = computeToggleAnchor(n, isCollapsed);
      toggles.push({
        id: n.node.id,
        color: n.node.color,
        collapsed: isCollapsed,
        descendantCount: n.node.descendantCount,
        x: pos.x,
        y: pos.y,
        wing: n.wing,
      });
    }
  }

  return {
    layout: effectiveLayout,
    width: canvasW,
    height: canvasH,
    header: {
      title: titleText,
      subtitle: model.subtitle,
      height: headerH,
      padY,
      legendRows,
    },
    nodes: allNodes,
    edges: allEdges,
    toggles,
    stats: {
      totalNodes: model.totalNodes,
      visibleNodes: allNodes.length,
      aspectRatio: +(canvasW / Math.max(1, canvasH)).toFixed(3),
    },
  };
}

function makeRootEdge(rootItem, l1, sideName, useVerticalBus = false) {
  let x1, y1, x2, y2, cx1, cy1, cx2, cy2;
  if (sideName === 'right') {
    x1 = rootItem.x + rootItem.w;
    y1 = rootItem.y + rootItem.h / 2;
    x2 = l1.x;
    y2 = l1.y + l1.h / 2;
    cx1 = x1 + (x2 - x1) * 0.55; cy1 = y1;
    cx2 = x1 + (x2 - x1) * 0.45; cy2 = y2;
  } else if (sideName === 'left') {
    x1 = rootItem.x;
    y1 = rootItem.y + rootItem.h / 2;
    x2 = l1.x + l1.w;
    y2 = l1.y + l1.h / 2;
    cx1 = x1 + (x2 - x1) * 0.55; cy1 = y1;
    cx2 = x1 + (x2 - x1) * 0.45; cy2 = y2;
  } else if (sideName === 'top') {
    x1 = rootItem.x + rootItem.w / 2;
    y1 = rootItem.y;
    x2 = l1.x + l1.w / 2;
    y2 = l1.y + l1.h;
    if (useVerticalBus) {
      return {
        kind: 'bottom-bus',
        fromId: rootItem.node.id,
        toId: l1.node.id,
        color: l1.node.color,
        depth: 0,
        x1, y1, x2, y2,
        busY: y2 + 20,
      };
    }
    cx1 = x1; cy1 = y1 + (y2 - y1) * 0.55;
    cx2 = x2; cy2 = y1 + (y2 - y1) * 0.45;
  } else {
    x1 = rootItem.x + rootItem.w / 2;
    y1 = rootItem.y + rootItem.h;
    x2 = l1.x + l1.w / 2;
    y2 = l1.y;
    if (useVerticalBus) {
      return {
        kind: 'bottom-bus',
        fromId: rootItem.node.id,
        toId: l1.node.id,
        color: l1.node.color,
        depth: 0,
        x1, y1, x2, y2,
        busY: y2 - 20,
      };
    }
    cx1 = x1; cy1 = y1 + (y2 - y1) * 0.55;
    cx2 = x2; cy2 = y1 + (y2 - y1) * 0.45;
  }
  return {
    kind: 'bezier',
    fromId: rootItem.node.id,
    toId: l1.node.id,
    color: l1.node.color,
    depth: 0,
    x1, y1, x2, y2, cx1, cy1, cx2, cy2,
  };
}

function computeToggleAnchor(item, isCollapsed) {
  if (item.anchorMode === 'horizontal') {
    return {
      x: item.wing === 'left' ? item.x - 10 : item.x + item.w + 10,
      y: item.y + item.h / 2,
    };
  }
  if (item.anchorMode === 'vertical') {
    return {
      x: item.x + item.w / 2,
      y: item.wing === 'top' ? item.y - 10 : item.y + item.h + 10,
    };
  }
  // column L2 / nested column parent: collapsed pill sits cleanly below; expanded handle sits on bottom-right rim
  if (isCollapsed) {
    return {
      x: item.x + item.w / 2,
      y: item.y + item.h + 10,
    };
  }
  return {
    x: item.x + item.w - 10,
    y: item.y + item.h,
  };
}
