const MAX_SCAN = 500;
const PREVIEW_MAX_CHARS = 48;

function truncatePreview(text) {
  const chars = [...text];
  return chars.length > PREVIEW_MAX_CHARS ? chars.slice(0, PREVIEW_MAX_CHARS).join('') + '…' : text;
}

function collectStrings(value, parts) {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed) parts.push(trimmed);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value.slice(0, 40)) {
      if (typeof item === 'string') {
        const trimmed = item.trim();
        if (trimmed) parts.push(trimmed);
      } else if (item && typeof item === 'object') {
        for (const k of ['label', 'name', 'title', 'text', 'description']) {
          if (typeof item[k] === 'string' && item[k].trim()) parts.push(item[k].trim());
        }
      }
    }
  }
}

function extractSuspects(model) {
  if (!model || typeof model !== 'object' || Array.isArray(model)) {
    return { suspects: [], maxGroup: null };
  }
  const candidates = [];
  const groupCounts = new Map();

  const nodes = Array.isArray(model.nodes) ? model.nodes.slice(0, MAX_SCAN) : [];
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (!n || typeof n !== 'object') continue;
    const gKey = typeof n.group === 'string' ? n.group : (typeof n.parent === 'string' ? n.parent : null);
    if (gKey) groupCounts.set(gKey, (groupCounts.get(gKey) ?? 0) + 1);
    const parts = [];
    for (const field of ['label', 'title', 'name', 'description', 'technology', 'status', 'details', 'attributes', 'methods', 'fields', 'columns', 'items']) {
      collectStrings(n[field], parts);
    }
    const joined = parts.join(' · ');
    const chars = [...joined].length;
    if (chars > 0) {
      const id = String(n.id ?? n.name ?? n.label ?? `node-${i + 1}`);
      candidates.push({ kind: 'node', id, chars, preview: truncatePreview(joined) });
    }
  }

  const edges = Array.isArray(model.edges) ? model.edges.slice(0, MAX_SCAN) : [];
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i];
    if (!e || typeof e !== 'object') continue;
    const parts = [];
    for (const field of ['label', 'text', 'condition', 'guard', 'action', 'pattern', 'protocol']) {
      collectStrings(e[field], parts);
    }
    const joined = parts.join(' · ');
    const chars = [...joined].length;
    if (chars > 0) {
      const from = e.from ?? e.source ?? '?';
      const to = e.to ?? e.target ?? '?';
      const id = String(e.id ?? `${from}->${to}`);
      candidates.push({ kind: 'edge', id, chars, preview: truncatePreview(joined) });
    }
  }

  let maxGroup = null;
  const groups = Array.isArray(model.groups) ? model.groups.slice(0, MAX_SCAN) : [];
  for (const g of groups) {
    if (!g || typeof g !== 'object') continue;
    const id = String(g.id ?? g.label ?? g.title ?? 'group');
    const nested = Array.isArray(g.nodes) ? g.nodes.length : 0;
    const count = Math.max(nested, groupCounts.get(id) ?? 0);
    if (count > (maxGroup?.count ?? 0)) {
      maxGroup = { id, label: typeof g.label === 'string' && g.label.trim() ? g.label.trim() : id, count };
    }
  }
  if (!maxGroup) {
    for (const [id, count] of groupCounts.entries()) {
      if (count > (maxGroup?.count ?? 0)) maxGroup = { id, label: id, count };
    }
  }

  candidates.sort((a, b) => b.chars - a.chars || a.id.localeCompare(b.id));
  return { suspects: candidates.slice(0, 3), maxGroup };
}

function collectCodes(list, target) {
  if (!Array.isArray(list)) return;
  for (const err of list.slice(0, MAX_SCAN)) {
    if (err && typeof err === 'object' && typeof err.code === 'string' && err.code.trim()) {
      target.add(err.code.trim());
    }
  }
}

/**
 * Pure, fault-tolerant diagnostic builder for screen-render / ppt-render failures.
 * Never throws; returns [] when no actionable layout/budget advice applies.
 */
export function buildActionableAdvice(model, budget, attempts, errors) {
  try {
    const safeModel = model && typeof model === 'object' && !Array.isArray(model) ? model : null;
    const safeBudget = budget && typeof budget === 'object' && !Array.isArray(budget) ? budget : {};
    const safeAttempts = Array.isArray(attempts) ? attempts.slice(0, MAX_SCAN) : [];
    const safeErrors = Array.isArray(errors) ? errors.slice(0, MAX_SCAN) : [];

    const topCodes = new Set();
    const attemptCodes = new Set();
    collectCodes(safeErrors, topCodes);
    for (const a of safeAttempts) {
      if (a && typeof a === 'object') collectCodes(a.errors, attemptCodes);
    }
    const allCodes = new Set([...topCodes, ...attemptCodes]);

    const { suspects, maxGroup } = extractSuspects(safeModel);
    const advice = [];

    // 1. Pre-flight explicit constraint conflicts (no candidate attempts ran)
    const conflictCodes = [...topCodes].filter((c) => c === 'WIDTH_BUDGET' || c === 'HEIGHT_BUDGET' || c === 'CROSSINGS_POLICY');
    if (safeAttempts.length === 0 && conflictCodes.length > 0) {
      const suggestions = [];
      if (topCodes.has('CROSSINGS_POLICY')) {
        suggestions.push('移除模型中的 composition.crossings 显式字段，或将命令行 --crossings 与原模型保持一致。');
      }
      if (topCodes.has('WIDTH_BUDGET') || topCodes.has('HEIGHT_BUDGET')) {
        suggestions.push('移除输入模型中与目标页面冲突的 composition.maxWidth / targetWidth / canvas 显式约束。');
        suggestions.push('若确需非标准固定画布尺寸，请改用 scripts/diagram.mjs 直接渲染。');
      }
      advice.push({
        code: 'CONFLICT_CONSTRAINT',
        summary: `输入显式约束与当前渲染预算冲突（${conflictCodes.join('、')}），未进入候选排版阶段。`,
        suspects,
        suggestions,
      });
      return advice;
    }

    // 2. Height overflow
    const maxHeight = Number.isFinite(safeBudget.maxHeight) ? safeBudget.maxHeight : null;
    const overHeights = [];
    if (maxHeight !== null) {
      for (const a of safeAttempts) {
        if (!a || typeof a !== 'object') continue;
        const h = Number.isFinite(a.height) ? Math.ceil(a.height) : null;
        const ph = Number.isFinite(a.pngHeight) ? Math.ceil(a.pngHeight) : null;
        const worst = h !== null && ph !== null ? Math.max(h, ph) : (h ?? ph);
        if (worst !== null && worst > maxHeight) overHeights.push(worst);
      }
    }
    const hasHeightOverflow = overHeights.length > 0 || topCodes.has('HEIGHT_BUDGET');
    if (hasHeightOverflow) {
      const minActualHeight = overHeights.length ? Math.min(...overHeights) : null;
      const overflowPx = minActualHeight !== null && maxHeight !== null ? Math.max(1, minActualHeight - Math.floor(maxHeight)) : null;
      const summary = overflowPx !== null
        ? `最小候选高度 ${minActualHeight}px 超出高度预算 ${Math.floor(maxHeight)}px（超出 ${overflowPx}px）。`
        : `候选排版高度超出当前预算${maxHeight !== null ? `（上限 ${Math.floor(maxHeight)}px）` : ''}。`;
      const suggestions = [];
      if (maxGroup && maxGroup.count >= 6) {
        suggestions.push(`最大分组「${maxGroup.label}」含 ${maxGroup.count} 个节点，建议按子域/阶段拆分为多张图或精简每组节点数。`);
      } else {
        suggestions.push('当前单页纵向内容过多，建议按业务阶段或子系统拆分为两张聚焦图示。');
      }
      if (suspects.length > 0) {
        suggestions.push(`优先精简最长文本元素（如 ${suspects[0].kind === 'node' ? '节点' : '连线'} ${suspects[0].id}，${suspects[0].chars} 字符）以减少纵向折行高度。`);
      }
      suggestions.push('若非单页 PPT 16:9 约束场景，可改用 scripts/diagram.mjs 或提高显式 pageHeight / 画布高度。');
      advice.push({
        code: 'HEIGHT_OVERFLOW',
        ...(overflowPx !== null ? { overflowPx, maxHeight: Math.floor(maxHeight), minActualHeight } : {}),
        ...(maxGroup ? { maxGroup } : {}),
        summary,
        suspects,
        suggestions,
      });
    }

    // 3. Width overflow
    const maxWidth = Number.isFinite(safeBudget.maxWidth) ? safeBudget.maxWidth : null;
    const overWidths = [];
    if (maxWidth !== null) {
      for (const a of safeAttempts) {
        if (!a || typeof a !== 'object') continue;
        const w = Number.isFinite(a.width) ? Math.ceil(a.width) : null;
        const pw = Number.isFinite(a.pngWidth) ? Math.ceil(a.pngWidth) : null;
        const worst = w !== null && pw !== null ? Math.max(w, pw) : (w ?? pw);
        if (worst !== null && worst > maxWidth) overWidths.push(worst);
      }
    }
    const denseMatched = [...allCodes].filter((c) => ['CAPACITY', 'PPT_CAPACITY', 'ROUTE_CROSSING', 'ROUTING', 'LAYOUT', 'COLLISION', 'VISUAL'].includes(c));
    const hasWidthOverflow = overWidths.length > 0 || (topCodes.has('WIDTH_BUDGET') && !hasHeightOverflow && denseMatched.length === 0);
    if (hasWidthOverflow) {
      const minActualWidth = overWidths.length ? Math.min(...overWidths) : null;
      const overflowPx = minActualWidth !== null && maxWidth !== null ? Math.max(1, minActualWidth - Math.floor(maxWidth)) : null;
      const summary = overflowPx !== null
        ? `最小候选宽度 ${minActualWidth}px 超出宽度预算 ${Math.floor(maxWidth)}px（超出 ${overflowPx}px）。`
        : `候选排版宽度超出当前预算${maxWidth !== null ? `（上限 ${Math.floor(maxWidth)}px）` : ''}。`;
      const suggestions = [
        '缩短过长节点标题、英文不可拆标识符或边标签，减小单列最小占位宽度。',
        '若链路较长且允许纵向展开，可尝试将 composition.direction 设为 "DOWN" 或拆分为多张图。',
        '若需更宽展示区域，可提高 --screen-width 预算或改用 scripts/diagram.mjs。',
      ];
      advice.push({
        code: 'WIDTH_OVERFLOW',
        ...(overflowPx !== null ? { overflowPx, maxWidth: Math.floor(maxWidth), minActualWidth } : {}),
        summary,
        suspects,
        suggestions,
      });
    }

    // 4. Dense capacity / routing / crossing failures
    if (denseMatched.length > 0) {
      const hasCrossing = allCodes.has('ROUTE_CROSSING');
      const alreadyBridge = safeModel?.composition?.crossings === 'bridge';
      const suggestions = [];
      if (hasCrossing && !alreadyBridge) {
        suggestions.push('存在不可避免的连线交叉，建议开启 --crossings bridge（或设置 composition.crossings: "bridge"）以启用安全拱桥隔离。');
      }
      if (maxGroup && maxGroup.count >= 6) {
        suggestions.push(`最大分组「${maxGroup.label}」含 ${maxGroup.count} 个节点，建议拆分大分组以释放通道与路由空间。`);
      }
      suggestions.push('减少单图并发节点与连线数量，或移除过紧的 composition.canvas 固定画布限制。');
      if (suspects.length > 0) {
        suggestions.push(`精简超长标签/说明（重点关注 ${suspects.map((s) => s.id).join('、')}）以降低文字槽碰撞概率。`);
      }
      advice.push({
        code: 'DENSE_CAPACITY',
        ...(maxGroup ? { maxGroup } : {}),
        summary: `候选排版触发容量、碰撞或路由约束（${denseMatched.join('、')}），图元或连线密度超出当前画布承载能力。`,
        suspects,
        suggestions,
      });
    }

    // 5. Long labels diagnostic
    if (suspects.length > 0 && suspects[0].chars >= 24 && (advice.length > 0 || topCodes.has('WIDTH_BUDGET') || topCodes.has('HEIGHT_BUDGET') || denseMatched.length > 0)) {
      const groupNote = maxGroup && maxGroup.count >= 6 ? `；最大分组「${maxGroup.label}」含 ${maxGroup.count} 个节点` : '';
      advice.push({
        code: 'LONG_LABELS',
        summary: `检测到较长节点说明或边标签（最长 ${suspects[0].chars} 字符：${suspects[0].id}${groupNote}），易放大节点/通道占位并触发预算或容量失败。`,
        suspects,
        suggestions: [
          '将节点说明压缩为 1–2 条高信息密度短语，边标签提炼为核心动作/条件词。',
          '若需保留全部长细节说明，建议将总览图与局部细化图分离绘制。',
        ],
      });
    }

    return advice;
  } catch {
    return [];
  }
}
