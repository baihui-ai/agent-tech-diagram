#!/usr/bin/env node
import { readdir, readFile, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const NO_LINE_START_RE = /^[，。；：、·,.!?:;》»）”’\]】）}！？…—]/u;
const NO_LINE_END_RE = /[《«（“‘\[【（{]$/u;

export function decodeXmlEntities(text) {
  return String(text ?? '')
    .replace(/&#x([0-9a-fA-F]+);/g, (m, hex) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : m;
    })
    .replace(/&#(\d+);/g, (m, dec) => {
      const cp = parseInt(dec, 10);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : m;
    })
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function parseAttrs(tagStr) {
  const attrs = {};
  for (const m of tagStr.matchAll(/([A-Za-z_][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    attrs[m[1]] = decodeXmlEntities(m[2] ?? m[3] ?? '');
  }
  return attrs;
}

function stripTags(html) {
  return decodeXmlEntities(String(html ?? '').replace(/<[^>]+>/g, ''));
}

function extractVisualLinesFromTextElement(innerHtml) {
  if (!/<tspan\b/i.test(innerHtml)) {
    const plain = stripTags(innerHtml);
    return plain ? [plain] : [];
  }

  const tspans = [...innerHtml.matchAll(/<tspan\b([^>]*)>([\s\S]*?)<\/tspan>/gi)].map((m) => ({
    attrs: parseAttrs(m[1]),
    rawAttrs: m[1],
    text: stripTags(m[2]),
    start: m.index,
    end: m.index + m[0].length,
  }));

  const hasPositionedTspan = tspans.some((t) =>
    t.attrs.x !== undefined || t.attrs.y !== undefined || t.attrs.dy !== undefined
  );
  if (hasPositionedTspan) {
    const lines = [];
    let current = '';
    let cursor = 0;
    for (const t of tspans) {
      const before = stripTags(innerHtml.slice(cursor, t.start));
      if (before) current += before;
      const startsNewLine = t.attrs.x !== undefined || t.attrs.y !== undefined || t.attrs.dy !== undefined;
      if (startsNewLine && current.trim()) {
        lines.push(current);
        current = '';
      }
      current += t.text;
      cursor = t.end;
    }
    const tail = stripTags(innerHtml.slice(cursor));
    if (tail) current += tail;
    if (current.trim()) lines.push(current);
    return lines;
  }

  // Inline emphasis spans (e.g. <tspan fill="..." font-weight="700">...</tspan>) stay on one line;
  // bare sibling <tspan>line1</tspan><tspan>line2</tspan> with no outer text or inline styling represent lines.
  let outsideText = '';
  let cursor = 0;
  for (const t of tspans) {
    outsideText += stripTags(innerHtml.slice(cursor, t.start));
    cursor = t.end;
  }
  outsideText += stripTags(innerHtml.slice(cursor));
  const hasInlineStyle = tspans.some((t) =>
    t.attrs.fill !== undefined ||
    t.attrs['font-weight'] !== undefined ||
    t.attrs['font-style'] !== undefined ||
    t.attrs.class !== undefined ||
    t.attrs['data-emphasis'] !== undefined
  );
  if (tspans.length >= 2 && !outsideText.trim() && !hasInlineStyle) {
    return tspans.map((t) => t.text).filter((s) => s.length > 0);
  }

  const combined = stripTags(innerHtml);
  return combined ? [combined] : [];
}

function checkLineGroup(owner, lines, violations) {
  if (lines.length < 2) return;
  for (let i = 0; i < lines.length; i++) {
    if (i > 0) {
      const s = lines[i].trimStart();
      if (NO_LINE_START_RE.test(s) && !/^\[/.test(s) && !/^·\s/.test(s)) {
        violations.push({
          gate: 'leadingPunct',
          owner,
          line: s,
          message: `行首出现禁止标点：${s.slice(0, 24)}`,
        });
      }
    }
    if (i < lines.length - 1) {
      const e = lines[i].trimEnd();
      if (NO_LINE_END_RE.test(e)) {
        violations.push({
          gate: 'trailingOpen',
          owner,
          line: e,
          message: `行尾悬空开括号/引号：${e.slice(-24)}`,
        });
      }
    }
  }
}

function findOwnerRanges(svg, attrName) {
  const ranges = [];
  const openRe = new RegExp(`<g\\b[^>]*\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)')[^>]*>`, 'gi');
  for (const m of svg.matchAll(openRe)) {
    const start = m.index;
    const id = decodeXmlEntities(m[1] ?? m[2] ?? '');
    let depth = 1;
    let pos = start + m[0].length;
    const tagRe = /<\/?g\b[^>]*>/gi;
    tagRe.lastIndex = pos;
    let end = svg.length;
    let tm;
    while ((tm = tagRe.exec(svg)) !== null) {
      const tok = tm[0];
      if (tok.startsWith('</')) {
        depth--;
        if (depth === 0) {
          end = tm.index + tok.length;
          break;
        }
      } else if (!tok.endsWith('/>')) {
        depth++;
      }
    }
    ranges.push({ id, start, end, body: svg.slice(start, end) });
  }
  return ranges;
}

/**
 * Pure static (zero-browser) visual quality gate audit on an SVG string.
 */
export function auditVisualGates(svg, opts = {}) {
  const text = String(svg ?? '');
  const minMarkerWidth = Number.isFinite(opts.minMarkerWidth) ? opts.minMarkerWidth : 11;
  const minLabelKeyGap = Number.isFinite(opts.minLabelKeyGap) ? opts.minLabelKeyGap : 5.4;
  const maxDecorationOpacity = Number.isFinite(opts.maxDecorationOpacity) ? opts.maxDecorationOpacity : 0.4;
  const decorationRange = Array.isArray(opts.decorationRange) && opts.decorationRange.length === 2
    ? opts.decorationRange
    : [72, 104];

  const violations = [];
  const bodyWithoutDefs = text.replace(/<defs\b[^>]*>[\s\S]*?<\/defs>/gi, '');

  // 1 & 2. Leading punctuation & trailing open bracket gates
  const nodeRanges = findOwnerRanges(bodyWithoutDefs, 'data-node');
  const edgeRanges = findOwnerRanges(bodyWithoutDefs, 'data-edge');
  const captionRanges = findOwnerRanges(bodyWithoutDefs, 'data-caption');
  const noteRanges = findOwnerRanges(bodyWithoutDefs, 'data-note');

  const ownerForPos = (pos, attrs) => {
    if (attrs['data-page-text']) return 'r:' + attrs['data-page-text'];
    for (const r of nodeRanges) {
      if (pos >= r.start && pos <= r.end) return 'n:' + r.id;
    }
    for (const r of edgeRanges) {
      if (pos >= r.start && pos <= r.end) return 'e:' + r.id;
    }
    for (const r of captionRanges) {
      if (pos >= r.start && pos <= r.end) return 'c:' + r.id;
    }
    for (const r of noteRanges) {
      if (pos >= r.start && pos <= r.end) return 'note:' + r.id;
    }
    return null;
  };

  const groupedLines = new Map();
  let textIdx = 0;
  for (const m of bodyWithoutDefs.matchAll(/<text\b([^>]*)>([\s\S]*?)<\/text>/gi)) {
    textIdx++;
    const attrs = parseAttrs(m[1]);
    const lines = extractVisualLinesFromTextElement(m[2]);
    if (lines.length === 0) continue;
    if (lines.length >= 2) {
      checkLineGroup(ownerForPos(m.index, attrs) ?? `text#${textIdx}`, lines, violations);
    }
    const owner = ownerForPos(m.index, attrs);
    if (owner) {
      if (!groupedLines.has(owner)) groupedLines.set(owner, []);
      groupedLines.get(owner).push(...lines);
    }
  }
  for (const [owner, lines] of groupedLines.entries()) {
    // Avoid double-reporting if a single <text> with multiple <tspan> was the only text inside owner
    checkLineGroup(owner, lines, violations);
  }
  // Deduplicate identical line violations if both text-level and owner-level checked the same line
  const seenLineKeys = new Set();
  for (let i = violations.length - 1; i >= 0; i--) {
    const v = violations[i];
    if (v.gate === 'leadingPunct' || v.gate === 'trailingOpen') {
      const k = `${v.gate}|${v.owner}|${v.line}`;
      if (seenLineKeys.has(k)) violations.splice(i, 1);
      else seenLineKeys.add(k);
    }
  }

  // 3. Label line key net gap (>= 5.4px)
  let checkedLabelKeys = 0;
  let minObservedLabelKeyGap = null;
  for (const m of bodyWithoutDefs.matchAll(/<line\b([^>]*\bdata-label-line-key\s*=[^>]*)\/?>/gi)) {
    const attrs = parseAttrs(m[1]);
    const x1 = parseFloat(attrs.x1 ?? '');
    const x2 = parseFloat(attrs.x2 ?? attrs.x1 ?? '');
    const sw = parseFloat(attrs['stroke-width'] ?? '0');
    if (!Number.isFinite(x1) || !Number.isFinite(x2)) continue;
    const rightEdge = Math.max(x1, x2) + (Number.isFinite(sw) ? sw / 2 : 0);

    // Inspect following sibling <text> elements until group/next-shape boundary
    const tail = bodyWithoutDefs.slice(m.index + m[0].length);
    const stopIdx = tail.search(/<\/g>|<rect\b|<line\b|<path\b/i);
    const segment = stopIdx >= 0 ? tail.slice(0, stopIdx) : tail;
    for (const tm of segment.matchAll(/<text\b([^>]*)>/gi)) {
      const tAttrs = parseAttrs(tm[1]);
      const tx = parseFloat(tAttrs.x ?? '');
      if (!Number.isFinite(tx)) continue;
      const gap = tx - rightEdge;
      checkedLabelKeys++;
      minObservedLabelKeyGap = minObservedLabelKeyGap === null ? gap : Math.min(minObservedLabelKeyGap, gap);
      if (gap < minLabelKeyGap - 0.01) {
        violations.push({
          gate: 'labelKeyGap',
          key: attrs['data-label-line-key'] ?? '',
          gap: Number(gap.toFixed(2)),
          min: minLabelKeyGap,
          message: `色条文字净距 ${gap.toFixed(2)}px 小于 ${minLabelKeyGap}px`,
        });
      }
    }
  }

  // 4. Marker width (>= 11px by default; skipped when no <marker>)
  let markerCount = 0;
  let minObservedMarkerW = null;
  for (const m of text.matchAll(/<marker\b([^>]*)>/gi)) {
    const attrs = parseAttrs(m[1]);
    const w = parseFloat(attrs.markerWidth ?? '');
    if (!Number.isFinite(w)) continue;
    markerCount++;
    minObservedMarkerW = minObservedMarkerW === null ? w : Math.min(minObservedMarkerW, w);
    if (w < minMarkerWidth - 0.01) {
      violations.push({
        gate: 'markerWidth',
        id: attrs.id ?? '',
        width: w,
        min: minMarkerWidth,
        message: `箭头模板 ${attrs.id ?? '(anonymous)'} markerWidth=${w} 小于 ${minMarkerWidth}px`,
      });
    }
  }

  // 5. Decoration opacity (<= 0.40) and size (72..104px) — strictly [data-decoration], never [data-mascot]
  let decorationCount = 0;
  for (const m of bodyWithoutDefs.matchAll(/<[a-zA-Z][\w:-]*\b([^>]*\bdata-decoration\s*=[^>]*)>/gi)) {
    const attrs = parseAttrs(m[1]);
    if (attrs['data-mascot'] !== undefined) continue;
    decorationCount++;
    const opacity = attrs.opacity !== undefined ? parseFloat(attrs.opacity) : 1;
    if (Number.isFinite(opacity) && opacity > maxDecorationOpacity + 1e-6) {
      violations.push({
        gate: 'decorationOpacity',
        decoration: attrs['data-decoration'] ?? '',
        opacity,
        max: maxDecorationOpacity,
        message: `背景装饰不透明度 ${opacity} 超出上限 ${maxDecorationOpacity}`,
      });
    }
    let width = null;
    let height = null;
    if (attrs['data-decoration-box']) {
      try {
        const box = JSON.parse(attrs['data-decoration-box']);
        if (Number.isFinite(box?.width)) width = box.width;
        if (Number.isFinite(box?.height)) height = box.height;
      } catch {}
    }
    if (width === null && attrs.width !== undefined) {
      const w = parseFloat(attrs.width);
      if (Number.isFinite(w)) width = w;
    }
    if (height === null && attrs.height !== undefined) {
      const h = parseFloat(attrs.height);
      if (Number.isFinite(h)) height = h;
    }
    if (width === null && attrs['data-decoration-scale'] && attrs['data-decoration-native-size']) {
      const scaled = parseFloat(attrs['data-decoration-scale']) * parseFloat(attrs['data-decoration-native-size']);
      if (Number.isFinite(scaled)) {
        width = scaled;
        height = scaled;
      }
    }
    if (
      (width !== null && (width < decorationRange[0] - 0.5 || width > decorationRange[1] + 0.5)) ||
      (height !== null && (height < decorationRange[0] - 0.5 || height > decorationRange[1] + 0.5))
    ) {
      violations.push({
        gate: 'decorationSize',
        decoration: attrs['data-decoration'] ?? '',
        width,
        height,
        range: decorationRange,
        message: `背景装饰尺寸 ${width}×${height} 超出规范区间 ${decorationRange[0]}..${decorationRange[1]}px`,
      });
    }
  }

  // 6. Gantt rightmost tick covers rightmost task bar & milestone (exclude data-row-guide="true" & data-compartment="true")
  const ganttBars = [];
  for (const r of nodeRanges) {
    const openTagEnd = r.body.indexOf('>');
    const openTag = openTagEnd > 0 ? r.body.slice(0, openTagEnd + 1) : '';
    const gAttrs = parseAttrs(openTag);
    if (gAttrs['data-kind'] === 'task') {
      for (const rm of r.body.matchAll(/<rect\b([^>]*)\/?>/gi)) {
        const rAttrs = parseAttrs(rm[1]);
        if (rAttrs['data-row-guide'] === 'true' || rAttrs['data-compartment'] === 'true') continue;
        const x = parseFloat(rAttrs.x ?? '');
        const w = parseFloat(rAttrs.width ?? '');
        if (Number.isFinite(x) && Number.isFinite(w) && w > 0) {
          ganttBars.push({ id: r.id, x, w, right: x + w });
        }
      }
    } else if (gAttrs['data-kind'] === 'milestone') {
      for (const pm of r.body.matchAll(/<path\b([^>]*)\/?>/gi)) {
        const pAttrs = parseAttrs(pm[1]);
        const mm = (pAttrs.d ?? '').match(/^M\s*(-?\d*\.?\d+)\s+(-?\d*\.?\d+)l9-9\s+9\s+9/i);
        if (mm) {
          const x = parseFloat(mm[1]);
          if (Number.isFinite(x)) ganttBars.push({ id: r.id, x, w: 18, right: x + 18 });
        }
      }
    }
  }
  let ganttTickInfo = null;
  if (ganttBars.length > 0) {
    const maxBarRight = Math.max(...ganttBars.map((b) => b.right));
    const tickXs = [];
    for (const pm of bodyWithoutDefs.matchAll(/<path\b([^>]*)\/?>/gi)) {
      const pAttrs = parseAttrs(pm[1]);
      if (pAttrs['data-row-guide'] === 'true' || pAttrs['data-compartment'] === 'true') continue;
      const op = parseFloat(pAttrs.opacity ?? pAttrs['stroke-opacity'] ?? '');
      const isTickOpacity = Number.isFinite(op) && (Math.abs(op - 0.18) < 0.02 || Math.abs(op - 0.24) < 0.02);
      if (!isTickOpacity && pAttrs['data-gantt-tick'] !== 'true') continue;
      const d = pAttrs.d ?? '';
      const vm = d.match(/^M\s*(-?\d*\.?\d+)\s+(-?\d*\.?\d+)\s*V\s*(-?\d*\.?\d+)/i);
      if (vm) {
        const x = parseFloat(vm[1]);
        if (Number.isFinite(x)) tickXs.push(x);
      }
    }
    for (const lm of bodyWithoutDefs.matchAll(/<line\b([^>]*)\/?>/gi)) {
      const lAttrs = parseAttrs(lm[1]);
      if (lAttrs['data-row-guide'] === 'true' || lAttrs['data-compartment'] === 'true') continue;
      const op = parseFloat(lAttrs.opacity ?? lAttrs['stroke-opacity'] ?? '');
      const isTickOpacity = Number.isFinite(op) && (Math.abs(op - 0.18) < 0.02 || Math.abs(op - 0.24) < 0.02);
      if (!isTickOpacity && lAttrs['data-gantt-tick'] !== 'true') continue;
      const x1 = parseFloat(lAttrs.x1 ?? '');
      const x2 = parseFloat(lAttrs.x2 ?? '');
      if (Number.isFinite(x1) && Number.isFinite(x2) && Math.abs(x1 - x2) < 0.1) {
        tickXs.push(x1);
      }
    }
    if (tickXs.length > 0) {
      const maxTickX = Math.max(...tickXs);
      ganttTickInfo = {
        bars: ganttBars.length,
        maxBarRight: Number(maxBarRight.toFixed(1)),
        maxTickX: Number(maxTickX.toFixed(1)),
        tickCoversMaxBar: maxTickX + 0.5 >= maxBarRight,
      };
      if (maxTickX + 0.5 < maxBarRight) {
        violations.push({
          gate: 'ganttTickCoverage',
          maxBarRight: ganttTickInfo.maxBarRight,
          maxTickX: ganttTickInfo.maxTickX,
          message: `甘特图最右任务条末端 ${ganttTickInfo.maxBarRight}px 超出最右刻度线 ${ganttTickInfo.maxTickX}px`,
        });
      }
    }
  }

  return {
    ok: violations.length === 0,
    violations,
    metrics: {
      checkedLabelKeys,
      minLabelKeyGap: minObservedLabelKeyGap === null ? null : Number(minObservedLabelKeyGap.toFixed(2)),
      markerCount,
      minMarkerWidth: minObservedMarkerW === null ? null : Number(minObservedMarkerW.toFixed(2)),
      decorationCount,
      ganttTick: ganttTickInfo,
    },
  };
}

async function collectSvgFiles(targetPath) {
  const st = await stat(targetPath);
  if (st.isFile()) return [targetPath];
  if (!st.isDirectory()) throw Error(`不支持的路径类型：${targetPath}`);
  const out = [];
  async function walk(dir) {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const ent of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      if (ent.name.startsWith('.') || ent.name === 'node_modules') continue;
      const full = join(dir, ent.name);
      if (ent.isDirectory()) await walk(full);
      else if (ent.isFile() && ent.name.toLowerCase().endsWith('.svg')) out.push(full);
    }
  }
  await walk(targetPath);
  return out;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { values, positionals } = parseArgs({
      options: {
        'min-marker': { type: 'string' },
        help: { type: 'boolean', default: false },
      },
      allowPositionals: true,
      strict: true,
    });
    if (values.help || positionals.length === 0) {
      console.log(
        'check-visual-gates.mjs <SVG_FILE_OR_DIR> [--min-marker PX] [--help]\n' +
        '纯静态视觉严门禁批量检查工具（无需浏览器）：\n' +
        '检查行首避头标点、行尾悬空开括号、data-label-line-key 色条净距 >= 5.4px、\n' +
        'markerWidth >= 11px（可通过 --min-marker 调整）、[data-decoration] 不透明度 <= 0.40 且尺寸 72..104px、\n' +
        '以及甘特图末刻度覆盖最右任务条。任意违例以退出码 1 返回。'
      );
      if (!values.help) process.exit(1);
      process.exit(0);
    }

    const opts = {};
    if (values['min-marker'] !== undefined) {
      const mm = Number(values['min-marker']);
      if (!Number.isFinite(mm) || mm <= 0) throw Error(`无效 --min-marker 数值：${values['min-marker']}`);
      opts.minMarkerWidth = mm;
    }

    const files = [];
    for (const p of positionals) {
      const found = await collectSvgFiles(resolve(p));
      files.push(...found);
    }
    if (files.length === 0) throw Error(`未找到可检查的 .svg 文件：${positionals.join(', ')}`);

    const results = [];
    for (const file of files) {
      const svg = await readFile(file, 'utf8');
      const audit = auditVisualGates(svg, opts);
      results.push({ file, ...audit });
    }
    const passed = results.filter((r) => r.ok).length;
    const failed = results.length - passed;
    const summary = {
      ok: failed === 0,
      checked: results.length,
      passed,
      failed,
      failures: results.filter((r) => !r.ok),
    };
    console.log(JSON.stringify(summary, null, 2));
    if (!summary.ok) process.exitCode = 1;
  } catch (error) {
    console.error(JSON.stringify({ ok: false, error: error.message }));
    process.exitCode = 1;
  }
}
