#!/usr/bin/env node
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { animatedSvg } from '../gallery/motion.mjs';

const FLOW_TYPES = new Set(['c4', 'sequence', 'flowchart', 'activity', 'state', 'dfd', 'network-topology']);

function usage() {
  console.log(
    'build-compare-gallery.mjs --eval EVAL_SUMMARY.json --out OUT_DIR [--baseline BASELINE_DATA.json] [--workspace ROOT] [--title TEXT] [--no-motion] [--help]\n' +
    '生成离线静态 HTML 评测对比画廊：支持带 --baseline 的前后并排/闪烁对比模式、省略 --baseline 的单版画廊降级模式，以及 7 类执行流图型的实时 SVG 流向动效预览。'
  );
}

const DEFAULT_CATEGORIES = {
  gantt: ['gantt', 'lines'],
  c4: ['lines'],
  flowchart: ['lines', 'typo'],
  'context-map': ['lines', 'typo', 'denoise'],
  er: ['routing', 'lines', 'typo'],
  class: ['routing', 'lines'],
  'network-topology': ['lines', 'typo'],
  'domain-landscape': ['panorama'],
  usecase: ['denoise', 'lines', 'typo'],
  state: ['denoise', 'lines'],
  roadmap: ['denoise', 'typo'],
  sequence: ['denoise', 'lines'],
  dfd: ['lines', 'typo'],
  'architecture-panorama': ['panorama', 'typo'],
  'domain-model': ['lines'],
  activity: ['lines'],
  'enterprise-overview': ['panorama', 'lines'],
  'event-storming': ['typo'],
};

async function resolveAssetPath(rawPath, baseDir, workspaceDir) {
  if (!rawPath || typeof rawPath !== 'string') return null;
  const trimmed = rawPath.trim();
  if (!trimmed || /^[A-Za-z][A-Za-z0-9+.-]*:/.test(trimmed)) return null;
  if (isAbsolute(trimmed)) return trimmed;
  if (baseDir) {
    const candidate = resolve(baseDir, trimmed);
    try {
      await access(candidate);
      return candidate;
    } catch {}
  }
  const wsCandidate = resolve(workspaceDir, trimmed);
  try {
    await access(wsCandidate);
    return wsCandidate;
  } catch {}
  return resolve(baseDir ?? workspaceDir, trimmed);
}

function toRelativeWebPath(outDir, absPath) {
  if (!absPath) return null;
  const rel = relative(outDir, absPath).split('\\').join('/');
  if (!rel || /^[A-Za-z][A-Za-z0-9+.-]*:/.test(rel)) return null;
  return rel.startsWith('.') || rel.startsWith('/') ? rel : './' + rel;
}

function buildMetricsBadges(r) {
  const m = r.metrics ?? {};
  const badges = [];
  if (m.width && m.height) badges.push({ text: `${Math.round(m.width)}×${Math.round(m.height)}`, cls: 'neutral' });
  if (r.baselineCompare) {
    const b = r.baselineCompare;
    if (b.beforeTotalLen > 0) {
      const totPct = Math.round(((b.afterTotalLen - b.beforeTotalLen) / b.beforeTotalLen) * 1000) / 10;
      badges.push({ text: `总长 ${b.beforeTotalLen}→${b.afterTotalLen} (${totPct}%)`, cls: totPct <= 0 ? 'good' : 'warn' });
    }
    if (b.beforeMaxLen > 0) {
      const maxPct = Math.round(((b.afterMaxLen - b.beforeMaxLen) / b.beforeMaxLen) * 1000) / 10;
      badges.push({ text: `最大 ${b.beforeMaxLen}→${b.afterMaxLen} (${maxPct}%)`, cls: maxPct <= 0 ? 'good' : 'warn' });
    }
    if (b.beforeOver1000 !== undefined && b.afterOver1000 !== undefined && b.beforeOver1000 !== b.afterOver1000) {
      badges.push({ text: `超1000px ${b.beforeOver1000}→${b.afterOver1000}`, cls: b.afterOver1000 < b.beforeOver1000 ? 'good' : 'warn' });
    }
  }
  if (m.minContrast) badges.push({ text: `对比度 ≥${m.minContrast}:1`, cls: 'good' });
  if (m.distinctEdgeColors >= 2) badges.push({ text: `${m.distinctEdgeColors} 色追踪`, cls: 'accent' });
  if (m.labelKeyMinGap != null) badges.push({ text: `色条净距 ${m.labelKeyMinGap}px`, cls: 'good' });
  if (m.ganttBarCheck) {
    const g = m.ganttBarCheck;
    if (g.minW) badges.push({ text: `条宽 ≥${Number(g.minW).toFixed(1)}px`, cls: 'good' });
    if (g.tickCoversMaxBar) badges.push({ text: '末刻度全覆盖', cls: 'good' });
    if (g.rowGuides) badges.push({ text: `${g.rowGuides} 条斑马带`, cls: 'accent' });
  }
  if (m.usecaseHeadHits === 0) badges.push({ text: '头部穿线 0', cls: 'good' });
  if (m.seqLabelCutsArrow === 0) badges.push({ text: '标签压线 0', cls: 'good' });
  if (m.seqMinSelfH) badges.push({ text: `自调用高 ${m.seqMinSelfH}px`, cls: 'accent' });
  if (m.landscapeMinCardGap != null) badges.push({ text: `多重性净距 ${m.landscapeMinCardGap}px`, cls: 'good' });
  if (m.leadingPunctCount === 0 && m.trailingOpenCount === 0) badges.push({ text: '禁则 0/0', cls: 'good' });
  if (m.minMarkerW) badges.push({ text: `箭头 ${Number(m.minMarkerW).toFixed(1)}px`, cls: 'neutral' });
  return badges;
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export async function buildCompareGallery({ evalPath, outDir, baselinePath = null, workspaceDir = process.cwd(), title = null, withMotion = true } = {}) {
  if (!evalPath) throw Error('缺少必填参数 --eval');
  if (!outDir) throw Error('缺少必填参数 --out');

  const absEval = resolve(evalPath);
  const absOut = resolve(outDir);
  const absWorkspace = resolve(workspaceDir);
  const absBaseline = baselinePath ? resolve(baselinePath) : null;
  const motionDir = join(absOut, 'motion');

  let evalSummary;
  try {
    evalSummary = JSON.parse(await readFile(absEval, 'utf8'));
  } catch (error) {
    throw Error(`无法读取或解析 --eval JSON（${absEval}）：${error.message}`);
  }
  const rows = Array.isArray(evalSummary?.results)
    ? evalSummary.results
    : (Array.isArray(evalSummary?.rows) ? evalSummary.rows : null);
  if (!rows) {
    throw Error(`--eval JSON 缺少合法的 results 或 rows 数组：${absEval}`);
  }

  let baseline = null;
  let baselineDir = null;
  if (absBaseline) {
    try {
      baseline = JSON.parse(await readFile(absBaseline, 'utf8'));
    } catch (error) {
      throw Error(`无法读取或解析 --baseline JSON（${absBaseline}）：${error.message}`);
    }
    baselineDir = dirname(absBaseline);
  }
  const baselineRows = Array.isArray(baseline?.rows)
    ? baseline.rows
    : (Array.isArray(baseline?.results) ? baseline.results : []);

  const evalDir = dirname(absEval);
  const items = await Promise.all(rows.map(async (r, idx) => {
    const id = String(r.id ?? `ITEM-${idx + 1}`);
    const type = String(r.type ?? 'unknown');
    const level = String(r.level ?? 'standard');
    const style = String(r.style ?? 'koala-orange');
    const outline = String(r.outline ?? 'hand-drawn');
    const bRow = baselineRows.find(
      (x) =>
        x &&
        ((x.id && x.id === id) ||
          (x.type === type && x.level === level && x.style === style && x.outline === outline))
    );

    const beforePngAbs = bRow?.image ? await resolveAssetPath(bRow.image, baselineDir, absWorkspace) : (bRow?.pngPath ? await resolveAssetPath(bRow.pngPath, baselineDir, absWorkspace) : null);
    const beforeSvgAbs = bRow?.svg ? await resolveAssetPath(bRow.svg, baselineDir, absWorkspace) : (bRow?.svgPath ? await resolveAssetPath(bRow.svgPath, baselineDir, absWorkspace) : null);
    const afterPngAbs = r.pngPath ? await resolveAssetPath(r.pngPath, evalDir, absWorkspace) : (r.image ? await resolveAssetPath(r.image, evalDir, absWorkspace) : null);
    const afterSvgAbs = r.svgPath ? await resolveAssetPath(r.svgPath, evalDir, absWorkspace) : (r.svg ? await resolveAssetPath(r.svg, evalDir, absWorkspace) : null);

    let motionSvgAbs = r.motionSvgPath ? await resolveAssetPath(r.motionSvgPath, evalDir, absWorkspace) : null;
    let animatedEdges = r.animatedEdges ?? 0;
    if (withMotion && !motionSvgAbs && afterSvgAbs && FLOW_TYPES.has(type)) {
      const modelPath = afterSvgAbs.replace(/\.svg$/i, '.model.json');
      try {
        const [svgText, modelText] = await Promise.all([readFile(afterSvgAbs, 'utf8'), readFile(modelPath, 'utf8')]);
        const motion = animatedSvg(svgText, JSON.parse(modelText), { style });
        await mkdir(motionDir, { recursive: true });
        const safeName = id.replace(/[^A-Za-z0-9_-]/g, '_') + '.motion.svg';
        motionSvgAbs = join(motionDir, safeName);
        await writeFile(motionSvgAbs, motion.svg, 'utf8');
        animatedEdges = motion.animatedEdges;
      } catch {
        motionSvgAbs = null;
      }
    }

    const categories = Array.isArray(r.categories) && r.categories.length
      ? [...new Set([...r.categories, ...(motionSvgAbs ? ['motion'] : [])])]
      : [...new Set([
          ...(DEFAULT_CATEGORIES[type] ?? ['lines']),
          ...(id.startsWith('B-') ? ['boundary'] : []),
          ...(r.baselineCompare ? ['routing'] : []),
          ...(motionSvgAbs ? ['motion'] : []),
        ])];

    const highlight = typeof r.highlight === 'string' && r.highlight.trim()
      ? r.highlight.trim()
      : `${type} (${level}) · ${style} / ${outline}${r.ok === false ? ' · 存在未通过项' : ' · 严门禁通过'}`;

    const badges = buildMetricsBadges(r);
    if (motionSvgAbs) {
      badges.push({ text: `▶ SVG 动效${animatedEdges ? ` (${animatedEdges} 边)` : ''}`, cls: 'accent' });
    }

    return {
      id,
      type,
      typeLabel: bRow?.typeLabel ?? r.typeLabel ?? type,
      level,
      style,
      outline,
      story: bRow?.story ?? r.story ?? level,
      ok: r.ok !== false,
      categories,
      highlight,
      badges,
      beforePng: toRelativeWebPath(absOut, beforePngAbs),
      beforeSvg: toRelativeWebPath(absOut, beforeSvgAbs),
      afterPng: toRelativeWebPath(absOut, afterPngAbs),
      afterSvg: toRelativeWebPath(absOut, afterSvgAbs),
      motionSvg: toRelativeWebPath(absOut, motionSvgAbs),
      animatedEdges,
    };
  }));

  const hasBaseline = Boolean(absBaseline);
  const matchedBefore = items.filter((x) => x.beforePng || x.beforeSvg).length;
  const motionCount = items.filter((x) => x.motionSvg).length;
  const passedCount = items.filter((x) => x.ok).length;
  const totalCount = items.length;

  const leadSum = rows.reduce((s, r) => s + (r.metrics?.leadingPunctCount ?? 0), 0);
  const trailSum = rows.reduce((s, r) => s + (r.metrics?.trailingOpenCount ?? 0), 0);
  const labelGaps = rows.map((r) => r.metrics?.labelKeyMinGap).filter((v) => Number.isFinite(v));
  const minLabelGap = labelGaps.length ? Math.min(...labelGaps) : null;
  const markerWs = rows.map((r) => r.metrics?.minMarkerW).filter((v) => Number.isFinite(v));
  const minMarkerW = markerWs.length ? Math.min(...markerWs) : null;

  const pageTitle = title ?? (hasBaseline ? 'agent-tech-diagram 评测前后对比画廊' : 'agent-tech-diagram 评测效果画廊');
  const defaultMode = hasBaseline ? 'compare' : 'after-grid';

  await mkdir(absOut, { recursive: true });

  const safeJsonItems = JSON.stringify(items).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
  const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="icon" href="data:,">
<title>${escapeHtml(pageTitle)}</title>
<style>
:root{
  --bg:#f4f5f0;
  --surface:#ffffff;
  --ink:#1b2420;
  --muted:#5a6660;
  --line:#d6dcd4;
  --accent:#c2410c;
  --accent-soft:#fff1eb;
  --good-bg:#ecfdf3;
  --good-ink:#166534;
  --good-bd:#bbf7d0;
  --warn-bg:#fffbeb;
  --warn-ink:#92400e;
  --warn-bd:#fde68a;
  --radius:12px;
}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.55 system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif}
header{background:var(--surface);border-bottom:1px solid var(--line);padding:24px 28px 18px}
.wrap{max-width:1760px;margin:0 auto}
.top-row{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:16px}
.eyebrow{font-size:12px;font-weight:700;letter-spacing:1.6px;color:var(--accent);text-transform:uppercase}
h1{font-size:clamp(22px,2.6vw,32px);line-height:1.2;margin:4px 0 6px;letter-spacing:-0.4px}
.sub{color:var(--muted);margin:0;font-size:14px}
.kpis{display:flex;flex-wrap:wrap;gap:10px}
.kpi{background:var(--bg);border:1px solid var(--line);border-radius:10px;padding:8px 14px;min-width:118px}
.kpi b{display:block;font-size:18px;line-height:1.2;color:var(--ink);font-variant-numeric:tabular-nums}
.kpi span{font-size:12px;color:var(--muted)}
.kpi.ok b{color:var(--good-ink)}
.toolbar{position:sticky;top:0;z-index:20;background:rgba(244,245,240,.94);backdrop-filter:blur(10px);border-bottom:1px solid var(--line);padding:12px 28px}
.toolbar-inner{max-width:1760px;margin:0 auto;display:flex;flex-wrap:wrap;gap:10px 14px;align-items:center;justify-content:space-between}
.pills{display:flex;flex-wrap:wrap;gap:6px}
.pill{border:1px solid var(--line);background:var(--surface);color:var(--ink);border-radius:999px;padding:6px 13px;font-size:13px;font-weight:550;cursor:pointer;transition:.12s}
.pill:hover{border-color:#94a39b;background:#fafbf8}
.pill.active{background:var(--ink);color:#fff;border-color:var(--ink)}
.motion-btn{border:1px solid #fdba74;background:var(--accent-soft);color:var(--accent);border-radius:8px;padding:6px 12px;font-size:13px;font-weight:700;cursor:pointer;transition:.12s}
.motion-btn:hover{filter:brightness(.97)}
.motion-btn.active{background:var(--accent);color:#fff;border-color:var(--accent)}
.controls{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.segmented{display:inline-flex;background:#e6eae3;padding:3px;border-radius:8px;gap:2px}
.segmented button{border:0;background:transparent;color:var(--muted);padding:6px 11px;border-radius:6px;font-size:13px;font-weight:600;cursor:pointer}
.segmented button.active{background:#fff;color:var(--ink);box-shadow:0 1px 2px rgba(0,0,0,.08)}
select,input[type="search"]{font:inherit;font-size:13px;padding:7px 10px;border:1px solid var(--line);border-radius:8px;background:#fff;color:var(--ink)}
input[type="search"]{width:180px}
.count-bar{max-width:1760px;margin:14px auto 0;padding:0 28px;display:flex;justify-content:space-between;align-items:center;font-size:13px;color:var(--muted)}
main{max-width:1760px;margin:12px auto 60px;padding:0 28px}
.grid{display:grid;gap:18px}
.grid.mode-compare{grid-template-columns:1fr}
.grid.mode-after-grid{grid-template-columns:repeat(auto-fill,minmax(min(100%,560px),1fr))}
.grid.mode-after-wide{grid-template-columns:1fr}
.card{background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,.04)}
.card-head{padding:14px 18px 12px;border-bottom:1px solid #ebeee9;display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px 14px;align-items:flex-start}
.card-title{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.id-tag{background:var(--ink);color:#fff;font-size:12px;font-weight:700;padding:2px 8px;border-radius:6px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
.card-title h2{margin:0;font-size:16px;font-weight:700}
.style-tag{font-size:12px;color:var(--muted);background:var(--bg);border:1px solid var(--line);padding:2px 8px;border-radius:6px}
.highlight{width:100%;margin:4px 0 0;font-size:13.5px;color:#2b3630}
.badges{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;width:100%}
.badge{font-size:12px;padding:2px 8px;border-radius:6px;border:1px solid var(--line);background:#f9faf8;color:#334139;font-variant-numeric:tabular-nums}
.badge.good{background:var(--good-bg);color:var(--good-ink);border-color:var(--good-bd);font-weight:600}
.badge.accent{background:var(--accent-soft);color:var(--accent);border-color:#fed7aa;font-weight:600}
.badge.warn{background:var(--warn-bg);color:var(--warn-ink);border-color:var(--warn-bd)}
.stage{display:grid;background:#ecefe9}
.stage.split{grid-template-columns:1fr 1fr;gap:1px;background:var(--line)}
.pane{background:#fff;position:relative;display:flex;flex-direction:column}
.pane-bar{display:flex;justify-content:space-between;align-items:center;padding:7px 12px;font-size:12px;font-weight:700;border-bottom:1px solid #eef1ec;background:#fafbf9}
.pane-bar.before{color:#7c2d12;background:#fff7ed}
.pane-bar.after{color:var(--good-ink);background:#f0fdf4}
.pane-links{display:flex;gap:10px;font-weight:500}
.pane-links a{color:var(--muted);text-decoration:none}
.pane-links a:hover{color:var(--ink);text-decoration:underline}
.img-wrap{padding:10px;background:#f7f8f5;display:flex;align-items:center;justify-content:center;cursor:zoom-in;min-height:220px;flex:1}
.img-wrap img{display:block;max-width:100%;height:auto;border-radius:4px;box-shadow:0 1px 4px rgba(0,0,0,.08)}
.no-before{padding:40px 20px;color:var(--muted);font-size:13px;text-align:center}
.lb{position:fixed;inset:0;z-index:100;background:rgba(15,20,18,.92);display:none;flex-direction:column;color:#fff}
.lb.open{display:flex}
.lb-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding:12px 20px;background:rgba(20,27,24,.95);border-bottom:1px solid rgba(255,255,255,.12)}
.lb-info{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.lb-title{font-weight:700;font-size:15px}
.lb-hint{font-size:12px;color:#9fb0a7}
.lb-btns{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.lb-btn{border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.08);color:#fff;border-radius:7px;padding:6px 12px;font-size:13px;cursor:pointer;text-decoration:none}
.lb-btn:hover{background:rgba(255,255,255,.18)}
.lb-btn.active{background:var(--accent);border-color:var(--accent)}
.lb-body{flex:1;overflow:auto;display:flex;align-items:center;justify-content:center;padding:18px;gap:14px}
.lb-body.zoom-100{align-items:flex-start;justify-content:flex-start}
.lb-body.split{display:grid;grid-template-columns:1fr 1fr;align-items:start}
.lb-frame{display:flex;flex-direction:column;align-items:center;gap:8px;max-width:100%}
.lb-frame img{display:block;max-width:100%;max-height:calc(100vh - 120px);height:auto;background:#fff;border-radius:6px}
.lb-body.zoom-100 .lb-frame img{max-width:none;max-height:none;width:1920px}
.lb-cap{font-size:12px;font-weight:700;padding:3px 10px;border-radius:999px;background:rgba(255,255,255,.14)}
.lb-cap.after{background:#15803d}
.lb-cap.before{background:#9a3412}
@media(max-width:960px){
  .stage.split{grid-template-columns:1fr}
  .lb-body.split{grid-template-columns:1fr}
}
</style>
</head>
<body>
<header>
  <div class="wrap top-row">
    <div>
      <div class="eyebrow">agent-tech-diagram · ${hasBaseline ? '前后对比画廊' : '单版评测画廊'}</div>
      <h1>${escapeHtml(pageTitle)}</h1>
      <p class="sub">共 ${totalCount} 项评测样本${hasBaseline ? `（匹配基线 ${matchedBefore} 项）` : '（未指定基线，单版模式）'}。点击任意图片可全屏放大${hasBaseline ? '并按 <b>B / Space</b> 一键闪烁对比前后版本' : ''}。</p>
    </div>
    <div class="kpis">
      <div class="kpi ${passedCount === totalCount ? 'ok' : ''}"><b>${passedCount} / ${totalCount}</b><span>评测通过</span></div>
      <div class="kpi ${leadSum === 0 && trailSum === 0 ? 'ok' : ''}"><b>${leadSum} / ${trailSum}</b><span>行首标点 / 尾开括号</span></div>
      ${minLabelGap !== null ? `<div class="kpi ${minLabelGap >= 5.4 ? 'ok' : ''}"><b>${minLabelGap}px</b><span>最小色条文字净距</span></div>` : ''}
      ${minMarkerW !== null ? `<div class="kpi ${minMarkerW >= 11 ? 'ok' : ''}"><b>${minMarkerW.toFixed(1)}px</b><span>最小箭头宽度</span></div>` : ''}
      ${hasBaseline ? `<div class="kpi"><b>${matchedBefore} / ${totalCount}</b><span>已匹配基线对比</span></div>` : ''}
      ${motionCount > 0 ? `<div class="kpi ok"><b>${motionCount} 项</b><span>支持 SVG 流向动效</span></div>` : ''}
    </div>
  </div>
</header>

<div class="toolbar">
  <div class="toolbar-inner">
    <div class="pills" id="catPills">
      <button class="pill active" data-cat="all">全部 (${totalCount})</button>
      ${motionCount > 0 ? `<button class="pill" data-cat="motion">▶ SVG 动效 (${motionCount})</button>` : ''}
      <button class="pill" data-cat="lines">线条与对比</button>
      <button class="pill" data-cat="routing">路由优化</button>
      <button class="pill" data-cat="gantt">甘特图</button>
      <button class="pill" data-cat="panorama">全景图</button>
      <button class="pill" data-cat="denoise">用例 / 时序 / 状态</button>
      <button class="pill" data-cat="typo">中文排版与装饰</button>
      <button class="pill" data-cat="boundary">边界专项</button>
    </div>
    <div class="controls">
      ${motionCount > 0 ? `<button class="motion-btn active" id="motionToggle" type="button" title="切换执行流图型的实时 SVG 流向动效预览">▶ SVG 动效：开</button>` : ''}
      <div class="segmented" id="modeSeg">
        ${hasBaseline ? `<button class="${defaultMode === 'compare' ? 'active' : ''}" data-mode="compare">前后并排对比</button>` : ''}
        <button class="${defaultMode === 'after-grid' ? 'active' : ''}" data-mode="after-grid">网格视图</button>
        <button class="${defaultMode === 'after-wide' ? 'active' : ''}" data-mode="after-wide">大图视图</button>
      </div>
      <select id="typeSel"><option value="">全部图型</option></select>
      <select id="styleSel"><option value="">全部风格</option></select>
      <input id="searchBox" type="search" placeholder="搜索 ID / 图型 / 关键词…">
    </div>
  </div>
</div>

<div class="count-bar">
  <span id="countText"></span>
  <span>快捷键：点击看大图 · <b>← / →</b> 翻页${hasBaseline ? ' · <b>B / Space</b> 闪烁切换前后' : ''}${motionCount > 0 ? ' · <b>M</b> 切换 SVG 动效' : ''} · <b>Z</b> 切换 1:1 缩放 · <b>Esc</b> 关闭</span>
</div>

<main>
  <section class="grid mode-${defaultMode}" id="grid"></section>
</main>

<div class="lb" id="lb" aria-hidden="true">
  <div class="lb-bar">
    <div class="lb-info">
      <span class="id-tag" id="lbId"></span>
      <span class="lb-title" id="lbTitle"></span>
      <span class="lb-hint" id="lbHighlight"></span>
    </div>
    <div class="lb-btns">
      <button class="lb-btn" id="lbPrev">← 上一张</button>
      <button class="lb-btn" id="lbNext">下一张 →</button>
      <button class="lb-btn" id="lbShowMotion">▶ SVG 动效</button>
      <button class="lb-btn" id="lbShowAfter">当前版</button>
      <button class="lb-btn" id="lbShowBefore">基线版</button>
      <button class="lb-btn" id="lbShowSplit">左右并排</button>
      <button class="lb-btn" id="lbZoom">1:1 原图</button>
      <a class="lb-btn" id="lbOpenSvg" target="_blank" rel="noopener">打开 SVG</a>
      <button class="lb-btn" id="lbClose">关闭 (Esc)</button>
    </div>
  </div>
  <div class="lb-body" id="lbBody"></div>
</div>

<script>
const HAS_BASELINE = ${JSON.stringify(hasBaseline)};
const HAS_MOTION = ${JSON.stringify(motionCount > 0)};
const ITEMS = ${safeJsonItems};

const state = {
  cat: 'all',
  mode: ${JSON.stringify(defaultMode)},
  motion: ${JSON.stringify(motionCount > 0)},
  type: '',
  style: '',
  q: '',
  filtered: [],
  lbIdx: -1,
  lbView: 'after',
  lbZoom: false,
};

const grid = document.getElementById('grid');
const countText = document.getElementById('countText');
const typeSel = document.getElementById('typeSel');
const styleSel = document.getElementById('styleSel');
const searchBox = document.getElementById('searchBox');

const types = [...new Set(ITEMS.map(x => x.type))].sort();
for (const t of types) {
  const label = ITEMS.find(x => x.type === t)?.typeLabel || t;
  const o = document.createElement('option');
  o.value = t;
  o.textContent = label === t ? t : \`\${t}（\${label}）\`;
  typeSel.appendChild(o);
}
const styles = [...new Set(ITEMS.map(x => x.style))].sort();
for (const s of styles) {
  const o = document.createElement('option');
  o.value = s;
  o.textContent = s;
  styleSel.appendChild(o);
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

function render() {
  const q = state.q.trim().toLowerCase();
  state.filtered = ITEMS.filter(x => {
    if (state.cat !== 'all' && !x.categories.includes(state.cat)) return false;
    if (state.type && x.type !== state.type) return false;
    if (state.style && x.style !== state.style) return false;
    if (q) {
      const hay = \`\${x.id} \${x.type} \${x.typeLabel} \${x.level} \${x.style} \${x.outline} \${x.story} \${x.highlight}\`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  countText.textContent = \`当前展示 \${state.filtered.length} / \${ITEMS.length} 项\`;
  grid.className = 'grid mode-' + state.mode;
  grid.innerHTML = state.filtered.map((item, idx) => {
    const badges = item.badges.map(b => \`<span class="badge \${b.cls}">\${esc(b.text)}</span>\`).join('');
    const beforeImg = item.beforePng || item.beforeSvg;
    const useMotion = state.motion && item.motionSvg;
    const afterImg = useMotion ? item.motionSvg : (item.afterPng || item.afterSvg);
    const afterLabel = useMotion ? '当前版 · ▶ SVG 流向动效' : '当前版';
    const afterLinks = \`\${item.motionSvg ? \`<a href="\${esc(item.motionSvg)}" target="_blank">动效 SVG</a>\` : ''}\${item.afterPng ? \`<a href="\${esc(item.afterPng)}" target="_blank">PNG</a>\` : ''}\${item.afterSvg ? \`<a href="\${esc(item.afterSvg)}" target="_blank">静态 SVG</a>\` : ''}\`;
    const openView = useMotion ? 'motion' : 'after';
    let stageHtml = '';
    if (state.mode === 'compare' && HAS_BASELINE) {
      const beforePane = beforeImg
        ? \`<div class="pane">
            <div class="pane-bar before"><span>基线版</span><span class="pane-links">\${item.beforePng ? \`<a href="\${esc(item.beforePng)}" target="_blank">PNG</a>\` : ''}\${item.beforeSvg ? \`<a href="\${esc(item.beforeSvg)}" target="_blank">SVG</a>\` : ''}</span></div>
            <div class="img-wrap" data-open="\${idx}" data-view="before"><img loading="lazy" src="\${esc(beforeImg)}" alt="基线 \${esc(item.id)}"></div>
          </div>\`
        : \`<div class="pane">
            <div class="pane-bar before"><span>基线版 · 无对照</span></div>
            <div class="no-before">该项为新增用例，未匹配到基线图。</div>
          </div>\`;
      const afterPane = \`<div class="pane">
          <div class="pane-bar after"><span>\${afterLabel}</span><span class="pane-links">\${afterLinks}</span></div>
          <div class="img-wrap" data-open="\${idx}" data-view="\${openView}">\${afterImg ? \`<img loading="lazy" src="\${esc(afterImg)}" alt="当前 \${esc(item.id)}">\` : '<div class="no-before">无图片产物</div>'}</div>
        </div>\`;
      stageHtml = \`<div class="stage split">\${beforePane}\${afterPane}</div>\`;
    } else {
      stageHtml = \`<div class="stage"><div class="pane">
        <div class="pane-bar after"><span>\${afterLabel}</span><span class="pane-links">\${beforeImg ? \`<a href="#" data-open="\${idx}" data-view="split">对比基线</a>\` : ''}\${afterLinks}</span></div>
        <div class="img-wrap" data-open="\${idx}" data-view="\${openView}">\${afterImg ? \`<img loading="lazy" src="\${esc(afterImg)}" alt="\${esc(item.id)}">\` : '<div class="no-before">无图片产物</div>'}</div>
      </div></div>\`;
    }
    return \`<article class="card">
      <div class="card-head">
        <div class="card-title">
          <span class="id-tag">\${esc(item.id)}</span>
          <h2>\${esc(item.typeLabel)} · \${esc(item.story)}</h2>
          <span class="style-tag">\${esc(item.type)} / \${esc(item.level)}</span>
          <span class="style-tag">\${esc(item.style)} / \${esc(item.outline)}</span>
        </div>
        <p class="highlight">\${esc(item.highlight)}</p>
        <div class="badges">\${badges}</div>
      </div>
      \${stageHtml}
    </article>\`;
  }).join('');
}

document.getElementById('catPills').addEventListener('click', e => {
  const btn = e.target.closest('.pill');
  if (!btn) return;
  document.querySelectorAll('.pill').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  state.cat = btn.dataset.cat;
  render();
});

document.getElementById('modeSeg').addEventListener('click', e => {
  const btn = e.target.closest('button');
  if (!btn) return;
  document.querySelectorAll('#modeSeg button').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  state.mode = btn.dataset.mode;
  render();
});

const motionToggle = document.getElementById('motionToggle');
if (motionToggle) {
  motionToggle.addEventListener('click', () => {
    state.motion = !state.motion;
    motionToggle.classList.toggle('active', state.motion);
    motionToggle.textContent = state.motion ? '▶ SVG 动效：开' : '⏸ SVG 动效：关';
    render();
  });
}

typeSel.addEventListener('change', () => { state.type = typeSel.value; render(); });
styleSel.addEventListener('change', () => { state.style = styleSel.value; render(); });
searchBox.addEventListener('input', () => { state.q = searchBox.value; render(); });

const lb = document.getElementById('lb');
const lbBody = document.getElementById('lbBody');
const lbId = document.getElementById('lbId');
const lbTitle = document.getElementById('lbTitle');
const lbHighlight = document.getElementById('lbHighlight');
const lbOpenSvg = document.getElementById('lbOpenSvg');
const lbShowMotion = document.getElementById('lbShowMotion');
const lbShowAfter = document.getElementById('lbShowAfter');
const lbShowBefore = document.getElementById('lbShowBefore');
const lbShowSplit = document.getElementById('lbShowSplit');
const lbZoom = document.getElementById('lbZoom');

function renderLightbox() {
  const item = state.filtered[state.lbIdx];
  if (!item) return;
  const beforeImg = item.beforePng || item.beforeSvg;
  const afterImg = item.afterPng || item.afterSvg;
  const motionImg = item.motionSvg;
  if ((state.lbView === 'before' || state.lbView === 'split') && !beforeImg) state.lbView = motionImg && state.motion ? 'motion' : 'after';
  if (state.lbView === 'motion' && !motionImg) state.lbView = 'after';
  lbId.textContent = \`\${item.id} (\${state.lbIdx + 1}/\${state.filtered.length})\`;
  lbTitle.textContent = \`\${item.typeLabel} · \${item.story} [\${item.style} / \${item.outline}]\`;
  lbHighlight.textContent = item.highlight;
  lbOpenSvg.href = (state.lbView === 'motion' && motionImg) ? motionImg : (item.afterSvg || item.afterPng || '#');
  lbOpenSvg.textContent = (state.lbView === 'motion' && motionImg) ? '打开动效 SVG' : '打开 SVG';
  lbShowMotion.style.display = motionImg ? '' : 'none';
  lbShowBefore.style.display = beforeImg ? '' : 'none';
  lbShowSplit.style.display = beforeImg ? '' : 'none';
  lbShowMotion.classList.toggle('active', state.lbView === 'motion');
  lbShowAfter.classList.toggle('active', state.lbView === 'after');
  lbShowBefore.classList.toggle('active', state.lbView === 'before');
  lbShowSplit.classList.toggle('active', state.lbView === 'split');
  lbZoom.classList.toggle('active', state.lbZoom);

  lbBody.className = 'lb-body' + (state.lbZoom ? ' zoom-100' : '') + (state.lbView === 'split' ? ' split' : '');
  const splitAfter = state.motion && motionImg ? motionImg : afterImg;
  if (state.lbView === 'split' && beforeImg) {
    lbBody.innerHTML = \`
      <div class="lb-frame"><span class="lb-cap before">基线版</span><img src="\${esc(beforeImg)}"></div>
      <div class="lb-frame"><span class="lb-cap after">\${state.motion && motionImg ? '当前版 · ▶ SVG 动效' : '当前版'}</span>\${splitAfter ? \`<img src="\${esc(splitAfter)}">\` : '<div class="no-before">无图片产物</div>'}</div>\`;
  } else if (state.lbView === 'before' && beforeImg) {
    lbBody.innerHTML = \`<div class="lb-frame"><span class="lb-cap before">基线版（按 B / Space 切回当前版）</span><img src="\${esc(beforeImg)}"></div>\`;
  } else if (state.lbView === 'motion' && motionImg) {
    lbBody.innerHTML = \`<div class="lb-frame"><span class="lb-cap after">▶ SVG 实时流向动效（按 M 切回静态 PNG\${beforeImg ? ' · 按 B / Space 对比基线' : ''}）</span><img src="\${esc(motionImg)}"></div>\`;
  } else {
    lbBody.innerHTML = \`<div class="lb-frame"><span class="lb-cap after">当前版\${beforeImg ? '（按 B / Space 切看基线版）' : ''}</span>\${afterImg ? \`<img src="\${esc(afterImg)}">\` : '<div class="no-before">无图片产物</div>'}</div>\`;
  }
}

function openLb(idx, view = 'after') {
  state.lbIdx = idx;
  state.lbView = view;
  lb.classList.add('open');
  lb.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
  renderLightbox();
}
function closeLb() {
  lb.classList.remove('open');
  lb.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
  state.lbIdx = -1;
}

grid.addEventListener('click', e => {
  const trigger = e.target.closest('[data-open]');
  if (!trigger) return;
  if (trigger.tagName === 'A') e.preventDefault();
  openLb(Number(trigger.dataset.open), trigger.dataset.view || 'after');
});

document.getElementById('lbClose').onclick = closeLb;
document.getElementById('lbPrev').onclick = () => { if (state.filtered.length) { state.lbIdx = (state.lbIdx - 1 + state.filtered.length) % state.filtered.length; renderLightbox(); } };
document.getElementById('lbNext').onclick = () => { if (state.filtered.length) { state.lbIdx = (state.lbIdx + 1) % state.filtered.length; renderLightbox(); } };
lbShowMotion.onclick = () => { state.lbView = 'motion'; renderLightbox(); };
lbShowAfter.onclick = () => { state.lbView = 'after'; renderLightbox(); };
lbShowBefore.onclick = () => { state.lbView = 'before'; renderLightbox(); };
lbShowSplit.onclick = () => { state.lbView = 'split'; renderLightbox(); };
lbZoom.onclick = () => { state.lbZoom = !state.lbZoom; renderLightbox(); };
lb.addEventListener('click', e => { if (e.target === lbBody) closeLb(); });

window.addEventListener('keydown', e => {
  if (state.lbIdx < 0) return;
  if (e.key === 'Escape') closeLb();
  else if (e.key === 'ArrowLeft') document.getElementById('lbPrev').click();
  else if (e.key === 'ArrowRight') document.getElementById('lbNext').click();
  else if (e.key === 'z' || e.key === 'Z') lbZoom.click();
  else if (e.key === 'm' || e.key === 'M') {
    const item = state.filtered[state.lbIdx];
    if (item?.motionSvg) {
      state.lbView = state.lbView === 'motion' ? 'after' : 'motion';
      renderLightbox();
    }
  }
  else if (e.key === 'b' || e.key === 'B' || e.key === ' ') {
    e.preventDefault();
    const item = state.filtered[state.lbIdx];
    if (item?.beforePng || item?.beforeSvg) {
      state.lbView = state.lbView === 'before' ? (state.motion && item.motionSvg ? 'motion' : 'after') : 'before';
      renderLightbox();
    }
  }
});

render();
</script>
</body>
</html>
`;

  const outFile = join(absOut, 'index.html');
  await writeFile(outFile, html, 'utf8');
  return {
    ok: true,
    out: outFile,
    mode: hasBaseline ? 'compare' : 'single',
    total: totalCount,
    passed: passedCount,
    matchedBefore,
    motionCount,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { values } = parseArgs({
      options: {
        eval: { type: 'string' },
        out: { type: 'string' },
        baseline: { type: 'string' },
        workspace: { type: 'string' },
        title: { type: 'string' },
        'no-motion': { type: 'boolean', default: false },
        help: { type: 'boolean', default: false },
      },
      allowPositionals: false,
      strict: true,
    });
    if (values.help) {
      usage();
      process.exit(0);
    }
    const result = await buildCompareGallery({
      evalPath: values.eval,
      outDir: values.out,
      baselinePath: values.baseline ?? null,
      workspaceDir: values.workspace ?? process.cwd(),
      title: values.title ?? null,
      withMotion: !values['no-motion'],
    });
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error(JSON.stringify({ ok: false, error: error.message }));
    process.exitCode = 1;
  }
}
