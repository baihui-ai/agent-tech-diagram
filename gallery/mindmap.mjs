#!/usr/bin/env node
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { getTheme, themes } from '../scripts/style-kit.mjs';
import { measureFontWidth, resolveFontFiles } from '../scripts/font-metrics.mjs';
import { renderSvgToPngBuffer } from '../scripts/raster-engine.mjs';
import { inspectSvg } from '../scripts/export-image.mjs';
import { isKnownMindMapIcon, loadMindMapIconSpecs } from '../scripts/mindmap-icons.mjs';
import { validateMindMapModel, computeMindMapLayout } from '../scripts/mindmap-layout.mjs';
import { renderMindMapSvg } from '../scripts/mindmap-svg.mjs';
import { buildMindMapHtml } from '../scripts/mindmap-html.mjs';

function buildFontStack(themeFontFamily) {
  const { bundledFamilies, latinFamily, primaryFamily } = resolveFontFiles();
  const preferred = bundledFamilies.length
    ? [...bundledFamilies]
    : [latinFamily, primaryFamily].filter(Boolean);
  const quoted = preferred.map((f) => (/[\s']/.test(f) ? `'${f}'` : f));
  return [...new Set([...quoted, themeFontFamily])].filter(Boolean).join(', ');
}

function stripKnownExt(outPrefix) {
  const ext = extname(outPrefix).toLowerCase();
  if (['.svg', '.png', '.html'].includes(ext)) return outPrefix.slice(0, -ext.length);
  return outPrefix;
}

/**
 * Render a Mind Map into static full-expanded SVG + zero-browser PNG + single-file offline interactive HTML.
 * By default (BR-03), static SVG and PNG ALWAYS expand all nodes regardless of node.collapsed,
 * while diagram.html respects initial node.collapsed states and exports full-expanded PNG on click.
 */
export async function renderMindMap(input, options = {}) {
  const t0 = performance.now();
  const raw = typeof input === 'string' ? JSON.parse(await readFile(input, 'utf8')) : input;
  const model = validateMindMapModel(raw, { isKnownIcon: isKnownMindMapIcon });

  const styleId = options.style ?? model.theme ?? themes.default;
  const outline = options.outline ?? model.outline ?? 'normal';
  const theme = getTheme(styleId, { outline });
  const fontFamily = buildFontStack(theme.fontFamily);
  const iconSpecs = await loadMindMapIconSpecs(model);

  const respectCollapsed = Boolean(options.respectCollapsed);
  const layoutResult = computeMindMapLayout(model, {
    layout: options.layout ?? model.layout ?? 'auto',
    respectCollapsed,
    measureWidth: measureFontWidth,
    showLegend: options.showLegend ?? model.showLegend,
  });

  const svg = renderMindMapSvg(layoutResult, {
    theme,
    outline,
    iconSpecs,
    interactive: false,
    fontFamily,
  });

  // Security & self-containment gate (zero <script>, zero <image>, zero external URLs)
  const inspected = inspectSvg(svg);

  const tSvg = performance.now();
  const wantPng = options.png !== false;
  const wantHtml = options.interactive !== false;
  let pngPath = null;
  let pngWidth = layoutResult.width;
  let pngHeight = layoutResult.height;
  let svgPath = null;
  let htmlPath = null;

  let pngBuffer = null;
  if (wantPng) {
    let targetWidth = options.width;
    let scale = options.scale;
    if (targetWidth !== undefined && (!Number.isInteger(targetWidth) || targetWidth < 1 || targetWidth > 16384)) {
      throw Error('INVALID_WIDTH: width 须为 1–16384 整数');
    }
    if (scale !== undefined && (!Number.isFinite(scale) || scale < 0.25 || scale > 4)) {
      throw Error('INVALID_SCALE: scale 须在 0.25–4 之间');
    }
    if (targetWidth === undefined && scale === undefined) {
      // Natural crisp export (up to 2x HiDPI while staying well under memory limits)
      const maxEdge = Math.max(layoutResult.width, layoutResult.height);
      scale = maxEdge <= 1600 ? 2 : maxEdge <= 2600 ? 1.5 : 1;
    }
    const effScale = scale ?? 1;
    const estW = targetWidth !== undefined ? Math.round(targetWidth * effScale) : Math.round(layoutResult.width * effScale);
    const estH = targetWidth !== undefined
      ? Math.round((targetWidth * layoutResult.height / Math.max(1, layoutResult.width)) * effScale)
      : Math.round(layoutResult.height * effScale);
    if (estW > 16384 || estH > 16384 || estW * estH > 40_000_000) {
      throw Error('EXPORT_TOO_LARGE: 导出尺寸过大，请调小 width 或 scale');
    }
    const rendered = renderSvgToPngBuffer(svg, {
      width: targetWidth,
      scale: effScale,
      background: 'transparent',
    });
    pngBuffer = rendered.buffer;
    pngWidth = rendered.width;
    pngHeight = rendered.height;
  }
  const tPng = performance.now();

  let html = null;
  if (wantHtml) {
    html = await buildMindMapHtml(model, {
      theme: { ...theme, fontFamily },
      outline,
      iconSpecs,
      initialLayout: options.layout ?? model.layout ?? 'auto',
    });
  }
  const tHtml = performance.now();

  if (options.out) {
    const base = resolve(stripKnownExt(options.out));
    await mkdir(dirname(base), { recursive: true });
    svgPath = base + '.svg';
    await writeFile(svgPath, svg, 'utf8');
    if (pngBuffer) {
      pngPath = base + '.png';
      await writeFile(pngPath, pngBuffer);
    }
    if (html !== null) {
      htmlPath = base + '.html';
      await writeFile(htmlPath, html, 'utf8');
    }
  }

  return {
    ok: true,
    type: 'mindmap',
    layout: layoutResult.layout,
    style: theme.id,
    outline,
    respectCollapsed,
    width: layoutResult.width,
    height: layoutResult.height,
    pngWidth,
    pngHeight,
    aspectRatio: layoutResult.stats.aspectRatio,
    totalNodes: layoutResult.stats.totalNodes,
    visibleNodes: layoutResult.stats.visibleNodes,
    embeddedSvgDocuments: inspected.documents.length - 1,
    svg: svgPath ?? undefined,
    png: pngPath ?? undefined,
    html: htmlPath ?? undefined,
    svgContent: options.out ? undefined : svg,
    htmlContent: options.out ? undefined : html,
    timings: {
      svgMs: Math.round(tSvg - t0),
      pngMs: Math.round(tPng - tSvg),
      htmlMs: Math.round(tHtml - tPng),
      totalMs: Math.round(tHtml - t0),
    },
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    const input = args.shift();
    if (!input || input === '--help') {
      console.log(
        'mindmap.mjs INPUT.json --out PREFIX [--style ID] [--outline normal|hand-drawn] [--layout auto|four-way|balanced|tree-right|top-down] [--width PX] [--no-png] [--no-interactive] [--respect-collapsed]\n' +
        '默认零浏览器输出全展开 SVG/PNG + 100% 离线交互式 HTML 查看器。',
      );
      process.exit(0);
    }
    const opts = { png: true, interactive: true };
    while (args.length) {
      const k = args.shift();
      if (k === '--no-png') { opts.png = false; continue; }
      if (k === '--no-interactive') { opts.interactive = false; continue; }
      if (k === '--respect-collapsed') { opts.respectCollapsed = true; continue; }
      if (!['--out', '--style', '--outline', '--layout', '--width', '--scale'].includes(k)) {
        throw Error('未知参数 ' + k);
      }
      const v = args.shift();
      if (v === undefined) throw Error('缺少参数值 ' + k);
      if (k === '--width' || k === '--scale') opts[k.slice(2)] = Number(v);
      else opts[k.slice(2)] = v;
    }
    if (!opts.out) throw Error('缺少 --out PREFIX');
    const result = await renderMindMap(input, opts);
    console.log(JSON.stringify(result, null, 2));
  } catch (err) {
    console.error(JSON.stringify({ ok: false, error: err.message }));
    process.exitCode = 1;
  }
}
