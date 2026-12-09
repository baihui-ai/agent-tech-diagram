import { readFile } from 'node:fs/promises';
import { isDarkTheme } from './mindmap-svg.mjs';

/**
 * Single-file 100% offline interactive Mind Map HTML viewer builder.
 * - Zero external scripts, stylesheets, or font URLs
 * - Single-source-of-truth inlining of xml-text, sketch-outline, cjk-wrap, mindmap-layout, mindmap-svg (P1-4)
 * - Safe JSON escaping preventing </script> breakout (P0-2)
 * - UI craft per better-layout + better-ui: floating toolbar, single primary CTA (Export Full-Expanded PNG),
 *   @media (hover: hover) toggle reveal, keyboard shortcuts guarded from input focus, 16MP Canvas clamp
 */

export function safeJsonForScript(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function stripModuleSyntax(source) {
  return source
    .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"]\s*;?\s*$/gm, '')
    .replace(/^\s*export\s+(?=(?:async\s+)?(?:function|const|let|var|class)\b)/gm, '');
}

let cachedBundle = null;
async function loadSharedPureBundle() {
  if (cachedBundle) return cachedBundle;
  const files = [
    './xml-text.mjs',
    './sketch-outline.mjs',
    './cjk-wrap.mjs',
    './mindmap-layout.mjs',
    './mindmap-svg.mjs',
  ];
  const chunks = [];
  for (const rel of files) {
    const src = await readFile(new URL(rel, import.meta.url), 'utf8');
    chunks.push(`/* === ${rel} === */\n${stripModuleSyntax(src)}`);
  }
  cachedBundle = chunks.join('\n\n');
  return cachedBundle;
}

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function buildMindMapHtml(model, { theme, outline = 'normal', iconSpecs = {}, initialLayout } = {}) {
  const sharedCode = await loadSharedPureBundle();
  const dark = isDarkTheme(theme);
  const title = model.title || model.root.label || '思维导图';
  const payload = {
    model,
    theme: {
      id: theme.id,
      name: theme.name,
      background: theme.background,
      ink: theme.ink,
      accent: theme.accent,
      nodeFill: theme.nodeFill,
      outline: theme.outline,
      fontFamily: theme.fontFamily,
    },
    outline,
    iconSpecs,
    initialLayout: initialLayout ?? model.layout ?? 'auto',
  };

  const bg = theme.background || '#FFFFFF';
  const ink = theme.ink || '#1F2328';
  const accent = theme.accent || '#2563EB';
  const barBg = dark ? 'rgba(22, 27, 34, 0.88)' : 'rgba(255, 255, 255, 0.90)';
  const barBorder = dark ? 'rgba(240, 246, 252, 0.14)' : 'rgba(15, 23, 42, 0.10)';
  const chipBg = dark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(15, 23, 42, 0.05)';
  const chipHover = dark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(15, 23, 42, 0.09)';
  const muted = dark ? '#8B949E' : '#64748B';

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${escapeHtml(title)} — 交互式思维导图</title>
<style>
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:${bg};color:${ink};font-family:${theme.fontFamily};-webkit-font-smoothing:antialiased}
#stage{position:fixed;inset:0;overflow:hidden;cursor:grab;user-select:none;-webkit-tap-highlight-color:transparent}
#stage.is-panning{cursor:grabbing}
#viewport{position:absolute;top:0;left:0;transform-origin:0 0;will-change:transform}
#viewport svg{display:block;overflow:visible}

/* Floating HUD toolbar (better-layout: Content bleeds, controls float) */
.hud{position:fixed;top:max(14px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:20;display:flex;align-items:center;gap:10px;padding:6px 10px;border-radius:14px;background:${barBg};backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);border:1px solid ${barBorder};box-shadow:0 1px 2px rgba(0,0,0,.06),0 8px 24px rgba(0,0,0,${dark ? '.38' : '.08'});max-width:calc(100vw - 24px);overflow-x:auto;overscroll-behavior:contain}
.hud-group{display:flex;align-items:center;gap:4px;flex-shrink:0}
.hud-sep{width:1px;height:20px;background:${barBorder};flex-shrink:0}
.seg{display:inline-flex;padding:2px;border-radius:10px;background:${chipBg};gap:2px}
.seg button,.btn{appearance:none;border:1px solid transparent;background:transparent;color:${ink};font:500 12.5px/1 inherit;padding:7px 10px;border-radius:8px;cursor:pointer;white-space:nowrap;transition:background .15s ease,color .15s ease,transform .12s ease}
.seg button.is-active{background:${dark ? '#30363D' : '#FFFFFF'};color:${accent};font-weight:600;box-shadow:0 1px 2px rgba(0,0,0,.08);border-color:${barBorder}}
.btn{background:${chipBg}}
.btn-primary{background:${accent};color:#FFFFFF;font-weight:600;padding:8px 13px;border-radius:9px;box-shadow:0 1px 3px rgba(0,0,0,.15)}
.btn-primary:disabled{opacity:.65;cursor:wait}
.search-wrap{display:flex;align-items:center;gap:6px;background:${chipBg};border:1px solid ${barBorder};border-radius:9px;padding:0 8px;height:30px;flex-shrink:0}
.search-wrap input{border:none;outline:none;background:transparent;color:${ink};font:400 12.5px/1 inherit;width:132px}
.search-wrap input::placeholder{color:${muted}}
.search-count{font-size:11px;font-variant-numeric:tabular-nums;color:${muted};min-width:34px;text-align:right}
.zoom-pill{font-size:11.5px;font-variant-numeric:tabular-nums;color:${muted};min-width:40px;text-align:center}

/* Interactive SVG states */
.mm-node{cursor:pointer}
.mm-node.is-selected .mm-card{stroke:${accent};stroke-width:2.4}
.mm-toggle{cursor:pointer}
.mm-toggle.is-expanded .mm-toggle-dot,.mm-toggle.is-expanded .mm-toggle-glyph{opacity:.55;transition:opacity .14s ease,transform .14s ease}

@media (hover: hover){
  .seg button:not(.is-active):hover,.btn:not(.btn-primary):hover{background:${chipHover}}
  .btn-primary:hover{filter:brightness(1.06)}
  .mm-toggle.is-expanded:hover .mm-toggle-dot,.mm-toggle.is-expanded:hover .mm-toggle-glyph{opacity:1}
  .mm-node:hover .mm-card{filter:brightness(${dark ? '1.12' : '0.985'})}
}

.hud-footer{position:fixed;bottom:max(12px,env(safe-area-inset-bottom));right:14px;z-index:15;display:flex;align-items:center;gap:8px;padding:5px 10px;border-radius:10px;background:${barBg};border:1px solid ${barBorder};font-size:11.5px;color:${muted};backdrop-filter:blur(8px)}
.hud-footer kbd{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:10.5px;padding:1px 5px;border-radius:4px;background:${chipBg};border:1px solid ${barBorder};color:${ink}}
.toast{position:fixed;bottom:52px;right:14px;z-index:30;padding:8px 14px;border-radius:10px;background:${dark ? '#21262D' : '#0F172A'};color:#FFFFFF;font-size:12.5px;box-shadow:0 8px 20px rgba(0,0,0,.22);opacity:0;transform:translateY(6px);pointer-events:none;transition:opacity .18s ease,transform .18s ease}
.toast.is-show{opacity:1;transform:translateY(0)}
@media (prefers-reduced-motion: reduce){
  *{transition:none!important;animation:none!important}
}
</style>
</head>
<body>
<div class="hud" role="toolbar" aria-label="思维导图控制栏">
  <div class="seg" role="radiogroup" aria-label="布局模式" id="layoutSeg">
    <button type="button" data-layout="four-way" title="四周自适应发散（空间利用率最高）">四周</button>
    <button type="button" data-layout="balanced" title="左右双翼平衡">左右</button>
    <button type="button" data-layout="tree-right" title="经典向右树">右向树</button>
    <button type="button" data-layout="top-down" title="上下组织树">上下</button>
  </div>
  <div class="hud-sep"></div>
  <div class="hud-group">
    <button type="button" class="btn" id="btnExpandAll" title="展开全部节点 (E)">全部展开</button>
    <button type="button" class="btn" id="btnFoldL1" title="收起到一级分支 (1)">收起L1</button>
    <button type="button" class="btn" id="btnFoldL2" title="收起到二级分支 (2)">收起L2</button>
  </div>
  <div class="hud-sep"></div>
  <div class="search-wrap">
    <input id="searchInput" type="search" placeholder="搜索节点 (/)" aria-label="搜索节点" autocomplete="off">
    <span class="search-count" id="searchCount"></span>
  </div>
  <div class="hud-group">
    <button type="button" class="btn" id="btnZoomOut" title="缩小">−</button>
    <span class="zoom-pill" id="zoomLabel">100%</span>
    <button type="button" class="btn" id="btnZoomIn" title="放大">+</button>
    <button type="button" class="btn" id="btnFit" title="适应画布 (F)">适应</button>
  </div>
  <div class="hud-sep"></div>
  <button type="button" class="btn btn-primary" id="btnExportPng" title="无论当前是否折叠，导出全部展开的高清 PNG">导出全展开 PNG</button>
</div>

<div id="stage"><div id="viewport"></div></div>

<div class="hud-footer" aria-hidden="true">
  <span>点击 <kbd>−/+N</kbd> 或双击分支折叠/展开</span>
  <span>·</span>
  <span><kbd>E</kbd> 全展开</span>
  <span><kbd>1</kbd><kbd>2</kbd><kbd>3</kbd> 按层</span>
  <span><kbd>F</kbd> 适应</span>
  <span><kbd>/</kbd> 搜索</span>
</div>
<div class="toast" id="toast" role="status" aria-live="polite"></div>

<script>
(function(){
'use strict';
${sharedCode}

const DATA = ${safeJsonForScript(payload)};
const model = DATA.model;
const theme = DATA.theme;
const outline = DATA.outline;
const iconSpecs = DATA.iconSpecs;

let currentLayout = resolveEffectiveLayout(model, DATA.initialLayout);
let selectedId = null;
let searchQuery = '';
let matchedIds = new Set();
let lastLayoutResult = null;

// Canvas 2D font width measurer matching SVG font-family (+4% safety margin for OS font fallback)
const measureCanvas = document.createElement('canvas');
const measureCtx = measureCanvas.getContext('2d');
function browserMeasureWidth(text, size, weight) {
  if (!measureCtx) return fallbackMeasureWidth(text, size, weight);
  measureCtx.font = (weight >= 650 ? '700 ' : weight >= 550 ? '600 ' : '400 ') + size + 'px ' + theme.fontFamily;
  return measureCtx.measureText(String(text || '')).width * 1.04;
}

const stage = document.getElementById('stage');
const viewport = document.getElementById('viewport');
const zoomLabel = document.getElementById('zoomLabel');
const searchInput = document.getElementById('searchInput');
const searchCount = document.getElementById('searchCount');
const toastEl = document.getElementById('toast');
let toastTimer = null;

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('is-show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('is-show'), 2400);
}

// Transform state
let tx = 0, ty = 0, scale = 1;
function applyTransform() {
  viewport.style.transform = 'translate(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px) scale(' + scale.toFixed(4) + ')';
  zoomLabel.textContent = Math.round(scale * 100) + '%';
}

function fitToScreen() {
  if (!lastLayoutResult) return;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const topSafe = 76;
  const pad = 28;
  const availW = Math.max(200, vw - pad * 2);
  const availH = Math.max(200, vh - topSafe - pad);
  scale = Math.min(1.15, availW / lastLayoutResult.width, availH / lastLayoutResult.height);
  tx = (vw - lastLayoutResult.width * scale) / 2;
  ty = topSafe + (availH - lastLayoutResult.height * scale) / 2;
  applyTransform();
}

function findNodeById(node, id) {
  if (node.id === id) return node;
  for (const ch of node.children) {
    const hit = findNodeById(ch, id);
    if (hit) return hit;
  }
  return null;
}

function setCollapseToDepth(node, maxOpenDepth) {
  if (node.depth > 0 && node.children.length > 0) {
    node.collapsed = node.depth >= maxOpenDepth;
  }
  for (const ch of node.children) setCollapseToDepth(ch, maxOpenDepth);
}

function applySearch(query) {
  searchQuery = query.trim();
  matchedIds = new Set();
  if (!searchQuery) {
    searchCount.textContent = '';
    return;
  }
  const q = searchQuery.toLowerCase();
  function walk(node, ancestors) {
    const hit =
      node.label.toLowerCase().includes(q) ||
      (node.depth <= 2 && node.subtitle && node.subtitle.toLowerCase().includes(q)) ||
      (node.badge && node.badge.text.toLowerCase().includes(q));
    if (hit) {
      matchedIds.add(node.id);
      // Auto-expand collapsed ancestors so matched hidden nodes become visible
      for (const anc of ancestors) {
        if (anc.depth > 0) anc.collapsed = false;
      }
    }
    const nextAnc = ancestors.concat([node]);
    for (const ch of node.children) walk(ch, nextAnc);
  }
  walk(model.root, []);
  searchCount.textContent = matchedIds.size ? matchedIds.size + ' 命中' : '0 匹配';
}

function syncLayoutButtons() {
  for (const btn of document.querySelectorAll('#layoutSeg button')) {
    btn.classList.toggle('is-active', btn.dataset.layout === currentLayout);
  }
}

function render(shouldFit) {
  lastLayoutResult = computeMindMapLayout(model, {
    layout: currentLayout,
    respectCollapsed: true,
    measureWidth: browserMeasureWidth,
    showLegend: model.showLegend,
  });
  const svg = renderMindMapSvg(lastLayoutResult, {
    theme,
    outline,
    iconSpecs,
    interactive: true,
    searchQuery,
    matchedIds: searchQuery ? matchedIds : null,
    selectedId,
  });
  viewport.innerHTML = svg;
  syncLayoutButtons();
  if (shouldFit) fitToScreen();
}

function updateSelectedDom() {
  for (const el of viewport.querySelectorAll('.mm-node.is-selected')) {
    el.classList.remove('is-selected');
  }
  if (selectedId) {
    const target = Array.from(viewport.querySelectorAll('.mm-node')).find(
      (el) => el.getAttribute('data-node') === selectedId,
    );
    if (target) target.classList.add('is-selected');
  }
}

// Event delegation for toggle click & node click/double-click (P1-1: do NOT destroy DOM on single-click; ignore drag-end)
let didDrag = false;
viewport.addEventListener('click', (e) => {
  if (didDrag) {
    didDrag = false;
    return;
  }
  const toggleEl = e.target.closest('[data-toggle-id]');
  if (toggleEl) {
    e.stopPropagation();
    const n = findNodeById(model.root, toggleEl.getAttribute('data-toggle-id'));
    if (n && n.children.length > 0) {
      n.collapsed = !n.collapsed;
      selectedId = n.id;
      render(false);
    }
    return;
  }
  const nodeEl = e.target.closest('[data-node]');
  if (nodeEl) {
    selectedId = nodeEl.getAttribute('data-node');
    updateSelectedDom();
  }
});

viewport.addEventListener('dblclick', (e) => {
  const nodeEl = e.target.closest('[data-node]');
  if (!nodeEl) return;
  const n = findNodeById(model.root, nodeEl.getAttribute('data-node'));
  if (n && n.depth > 0 && n.children.length > 0) {
    n.collapsed = !n.collapsed;
    selectedId = n.id;
    render(false);
  }
});

// Pan & Zoom
let dragging = false, startX = 0, startY = 0, origTx = 0, origTy = 0;
stage.addEventListener('pointerdown', (e) => {
  if (e.target.closest('[data-toggle-id]')) return;
  dragging = true;
  didDrag = false;
  startX = e.clientX; startY = e.clientY;
  origTx = tx; origTy = ty;
  stage.classList.add('is-panning');
});
window.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  if (Math.hypot(e.clientX - startX, e.clientY - startY) > 4) didDrag = true;
  tx = origTx + (e.clientX - startX);
  ty = origTy + (e.clientY - startY);
  applyTransform();
});
window.addEventListener('pointerup', () => {
  dragging = false;
  stage.classList.remove('is-panning');
});
stage.addEventListener('wheel', (e) => {
  e.preventDefault();
  const factor = e.deltaY < 0 ? 1.1 : 0.91;
  const nextScale = Math.min(3.0, Math.max(0.2, scale * factor));
  const mx = e.clientX, my = e.clientY;
  tx = mx - (mx - tx) * (nextScale / scale);
  ty = my - (my - ty) * (nextScale / scale);
  scale = nextScale;
  applyTransform();
}, { passive: false });

// Toolbar actions
document.getElementById('layoutSeg').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-layout]');
  if (!btn) return;
  currentLayout = btn.dataset.layout;
  render(true);
});
document.getElementById('btnExpandAll').addEventListener('click', () => {
  setCollapseToDepth(model.root, 99);
  render(true);
});
document.getElementById('btnFoldL1').addEventListener('click', () => {
  setCollapseToDepth(model.root, 1);
  render(true);
});
document.getElementById('btnFoldL2').addEventListener('click', () => {
  setCollapseToDepth(model.root, 2);
  render(true);
});
document.getElementById('btnFit').addEventListener('click', fitToScreen);
document.getElementById('btnZoomIn').addEventListener('click', () => {
  const next = Math.min(3.0, scale * 1.18);
  const cx = window.innerWidth / 2, cy = window.innerHeight / 2;
  tx = cx - (cx - tx) * (next / scale); ty = cy - (cy - ty) * (next / scale);
  scale = next; applyTransform();
});
document.getElementById('btnZoomOut').addEventListener('click', () => {
  const next = Math.max(0.2, scale / 1.18);
  const cx = window.innerWidth / 2, cy = window.innerHeight / 2;
  tx = cx - (cx - tx) * (next / scale); ty = cy - (cy - ty) * (next / scale);
  scale = next; applyTransform();
});

searchInput.addEventListener('input', () => {
  applySearch(searchInput.value);
  render(false);
});

// Primary CTA: Export Full-Expanded PNG (always forces respectCollapsed: false, 16MP Safari clamp)
const btnExport = document.getElementById('btnExportPng');
btnExport.addEventListener('click', async () => {
  btnExport.disabled = true;
  const oldLabel = btnExport.textContent;
  btnExport.textContent = '正在导出...';
  try {
    const fullLayout = computeMindMapLayout(model, {
      layout: currentLayout,
      respectCollapsed: false,
      measureWidth: browserMeasureWidth,
      showLegend: model.showLegend,
    });
    const fullSvg = renderMindMapSvg(fullLayout, {
      theme,
      outline,
      iconSpecs,
      interactive: false,
    });
    const w = fullLayout.width, h = fullLayout.height;
    const exportScale = Math.min(
      2,
      Math.sqrt(16_000_000 / Math.max(1, w * h)),
      16384 / Math.max(1, w),
      16384 / Math.max(1, h),
    );
    const blob = new Blob([fullSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    try {
      const img = await new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error('SVG 光栅化解码失败'));
        image.src = url;
      });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(w * exportScale);
      canvas.height = Math.round(h * exportScale);
      const ctx = canvas.getContext('2d');
      ctx.scale(exportScale, exportScale);
      ctx.drawImage(img, 0, 0, w, h);
      const pngBlob = await new Promise((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG 编码失败'))), 'image/png'),
      );
      const a = document.createElement('a');
      const dlUrl = URL.createObjectURL(pngBlob);
      const safeName = String(model.root.id || 'mindmap').replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'mindmap';
      a.href = dlUrl;
      a.download = safeName + '-full-expanded.png';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(dlUrl), 1500);
      showToast('已导出全展开高清 PNG (' + canvas.width + '×' + canvas.height + ')');
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch (err) {
    showToast('导出失败：' + (err && err.message ? err.message : String(err)));
  } finally {
    btnExport.disabled = false;
    btnExport.textContent = oldLabel;
  }
});

// Keyboard shortcuts guarded against input focus (P2-1)
window.addEventListener('keydown', (e) => {
  const inInput = e.target && e.target.closest && e.target.closest('input, textarea, [contenteditable]');
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    searchInput.focus();
    searchInput.select();
    return;
  }
  if (e.key === 'Escape') {
    if (searchQuery || inInput) {
      searchInput.value = '';
      applySearch('');
      searchInput.blur();
      render(false);
    }
    return;
  }
  if (inInput) return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === '/') {
    e.preventDefault();
    searchInput.focus();
  } else if (e.key === 'f' || e.key === 'F') {
    e.preventDefault();
    fitToScreen();
  } else if (e.key === 'e' || e.key === 'E') {
    e.preventDefault();
    setCollapseToDepth(model.root, 99);
    render(true);
  } else if (e.key === '1' || e.key === '2' || e.key === '3') {
    e.preventDefault();
    setCollapseToDepth(model.root, Number(e.key));
    render(true);
  } else if (e.key === ' ' && selectedId) {
    const n = findNodeById(model.root, selectedId);
    if (n && n.depth > 0 && n.children.length > 0) {
      e.preventDefault();
      n.collapsed = !n.collapsed;
      render(false);
    }
  }
});

window.addEventListener('resize', () => fitToScreen());
render(true);
})();
</script>
</body>
</html>
`;
}
