import { escapeXml } from './xml-text.mjs';
import { sketchOutline } from './sketch-outline.mjs';

/**
 * Pure, zero-Node-dependency Mind Map SVG renderer.
 * - Zero <image>, zero <marker>, zero <script> (100% inspectSvg & Safari Canvas safe)
 * - Supports all 12 themes + normal/hand-drawn outlines + light/dark contrast
 * - Safe text escaping & search highlight (segment raw string first, escape each slice)
 */

const LIGHT_BRANCHES = {
  blue:   { stroke: '#2563EB', soft: '#EFF6FF', border: '#93C5FD', text: '#1E40AF', leafSoft: '#FFFFFF', leafBorder: '#BFDBFE' },
  orange: { stroke: '#EA580C', soft: '#FFF7ED', border: '#FDBA74', text: '#9A3412', leafSoft: '#FFFFFF', leafBorder: '#FED7AA' },
  green:  { stroke: '#16A34A', soft: '#F0FDF4', border: '#86EFAC', text: '#166534', leafSoft: '#FFFFFF', leafBorder: '#BBF7D0' },
  purple: { stroke: '#7C3AED', soft: '#F5F3FF', border: '#C4B5FD', text: '#5B21B6', leafSoft: '#FFFFFF', leafBorder: '#DDD6FE' },
  teal:   { stroke: '#0D9488', soft: '#F0FDFA', border: '#5EEAD4', text: '#115E59', leafSoft: '#FFFFFF', leafBorder: '#99F6E4' },
  rose:   { stroke: '#E11D48', soft: '#FFF1F2', border: '#FDA4AF', text: '#9F1239', leafSoft: '#FFFFFF', leafBorder: '#FECDD3' },
};

const DARK_BRANCHES = {
  blue:   { stroke: '#38BDF8', soft: '#0F2537', border: '#0284C7', text: '#7DD3FC', leafSoft: '#161B22', leafBorder: '#1E3A5F' },
  orange: { stroke: '#FB923C', soft: '#2C1B10', border: '#C2410C', text: '#FDBA74', leafSoft: '#161B22', leafBorder: '#5C3118' },
  green:  { stroke: '#4ADE80', soft: '#0F291E', border: '#15803D', text: '#86EFAC', leafSoft: '#161B22', leafBorder: '#1E4631' },
  purple: { stroke: '#C084FC', soft: '#241638', border: '#7E22CE', text: '#D8B4FE', leafSoft: '#161B22', leafBorder: '#432766' },
  teal:   { stroke: '#2DD4BF', soft: '#0D2929', border: '#0F766E', text: '#5EEAD4', leafSoft: '#161B22', leafBorder: '#1B4949' },
  rose:   { stroke: '#FB7185', soft: '#2E131D', border: '#BE123C', text: '#FDA4AF', leafSoft: '#161B22', leafBorder: '#592336' },
};

const LIGHT_BADGES = {
  danger:  { fill: '#FEF2F2', border: '#FCA5A5', text: '#B91C1C' },
  warning: { fill: '#FFFBEB', border: '#FCD34D', text: '#B45309' },
  info:    { fill: '#EFF6FF', border: '#93C5FD', text: '#1D4ED8' },
  success: { fill: '#F0FDF4', border: '#86EFAC', text: '#15803D' },
  neutral: { fill: '#F1F5F9', border: '#CBD5E1', text: '#475569' },
  purple:  { fill: '#F5F3FF', border: '#C4B5FD', text: '#6D28D9' },
};

const DARK_BADGES = {
  danger:  { fill: '#3B1219', border: '#F87171', text: '#FCA5A5' },
  warning: { fill: '#36260B', border: '#FBBF24', text: '#FDE68A' },
  info:    { fill: '#102A43', border: '#38BDF8', text: '#7DD3FC' },
  success: { fill: '#0E2E1D', border: '#4ADE80', text: '#86EFAC' },
  neutral: { fill: '#21262D', border: '#484F58', text: '#C9D1D9' },
  purple:  { fill: '#291742', border: '#C084FC', text: '#D8B4FE' },
};

function parseHexRgb(hex) {
  const m = /^#([0-9a-fA-F]{6})$/.exec(String(hex ?? '').trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function relLuminance(hex) {
  const rgb = parseHexRgb(hex);
  if (!rgb) return 1;
  const [r, g, b] = rgb.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function mixHex(hexA, hexB, ratio) {
  const a = parseHexRgb(hexA);
  const b = parseHexRgb(hexB);
  if (!a || !b) return hexA;
  const c = a.map((v, i) => Math.round(v * (1 - ratio) + b[i] * ratio));
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
}

export function isDarkTheme(theme) {
  return relLuminance(theme?.background ?? '#FFFFFF') < 0.35;
}

export function resolveBranchPalette(color, dark) {
  const map = dark ? DARK_BRANCHES : LIGHT_BRANCHES;
  if (Object.hasOwn(map, color)) return map[color];
  if (parseHexRgb(color)) {
    return dark
      ? {
          stroke: color,
          soft: mixHex(color, '#0D1117', 0.8),
          border: color,
          text: mixHex(color, '#FFFFFF', 0.45),
          leafSoft: '#161B22',
          leafBorder: mixHex(color, '#161B22', 0.55),
        }
      : {
          stroke: color,
          soft: mixHex(color, '#FFFFFF', 0.9),
          border: mixHex(color, '#FFFFFF', 0.45),
          text: mixHex(color, '#0F172A', 0.25),
          leafSoft: '#FFFFFF',
          leafBorder: mixHex(color, '#FFFFFF', 0.65),
        };
  }
  return map.blue;
}

function fmt(n) {
  return Number.isInteger(n) ? String(n) : Number(n.toFixed(1));
}

function buildEdgePath(e) {
  if (e.kind === 'bezier') {
    return `M${fmt(e.x1)} ${fmt(e.y1)}C${fmt(e.cx1)} ${fmt(e.cy1)} ${fmt(e.cx2)} ${fmt(e.cy2)} ${fmt(e.x2)} ${fmt(e.y2)}`;
  }
  if (e.kind === 'bottom-bus') {
    const r = 10;
    const dx = e.x2 - e.x1;
    if (Math.abs(dx) < 2) {
      return `M${fmt(e.x1)} ${fmt(e.y1)}V${fmt(e.y2)}`;
    }
    const s = dx > 0 ? 1 : -1;
    const dirY1 = e.busY >= e.y1 ? 1 : -1;
    const dirY2 = e.y2 >= e.busY ? 1 : -1;
    const rr = Math.min(r, Math.abs(dx) / 2, Math.abs(e.busY - e.y1), Math.abs(e.y2 - e.busY));
    return `M${fmt(e.x1)} ${fmt(e.y1)}V${fmt(e.busY - dirY1 * rr)}Q${fmt(e.x1)} ${fmt(e.busY)} ${fmt(e.x1 + s * rr)} ${fmt(e.busY)}H${fmt(e.x2 - s * rr)}Q${fmt(e.x2)} ${fmt(e.busY)} ${fmt(e.x2)} ${fmt(e.busY + dirY2 * rr)}V${fmt(e.y2)}`;
  }
  if (e.kind === 'top-gutter-bus') {
    const r = 7;
    const dx1 = e.gutterX - e.x1;
    const s1 = dx1 >= 0 ? 1 : -1;
    const dirY1 = e.busY < e.y1 ? -1 : 1;
    const r1 = Math.min(r, Math.abs(dx1) / 2, Math.abs(e.busY - e.y1) / 2);
    const dirY2 = e.y2 < e.busY ? -1 : 1;
    const r2 = Math.min(r, Math.abs(dx1) / 2, Math.abs(e.y2 - e.busY) / 2);
    const r3 = Math.min(r, Math.abs(e.x2 - e.gutterX), Math.abs(e.y2 - e.busY) / 2);

    const seg1 = Math.abs(dx1) < 2
      ? `M${fmt(e.x1)} ${fmt(e.y1)}V${fmt(e.y2 - dirY2 * r3)}`
      : `M${fmt(e.x1)} ${fmt(e.y1)}V${fmt(e.busY - dirY1 * r1)}Q${fmt(e.x1)} ${fmt(e.busY)} ${fmt(e.x1 + s1 * r1)} ${fmt(e.busY)}H${fmt(e.gutterX - s1 * r2)}Q${fmt(e.gutterX)} ${fmt(e.busY)} ${fmt(e.gutterX)} ${fmt(e.busY + dirY2 * r2)}V${fmt(e.y2 - dirY2 * r3)}`;
    return `${seg1}Q${fmt(e.gutterX)} ${fmt(e.y2)} ${fmt(e.gutterX + r3)} ${fmt(e.y2)}H${fmt(e.x2)}`;
  }
  if (e.kind === 'elbow') {
    const r = Math.min(6, Math.max(0, e.x2 - e.spineX), Math.max(0, e.y2 - e.y1));
    return `M${fmt(e.spineX)} ${fmt(e.y1)}V${fmt(e.y2 - r)}Q${fmt(e.spineX)} ${fmt(e.y2)} ${fmt(e.spineX + r)} ${fmt(e.y2)}H${fmt(e.x2)}`;
  }
  if (e.kind === 'outer-elbow') {
    // Depth >= 6 capped-indent connector along outer left rail (spineX < x1 === x2), zero card crossing (P0-1)
    const r = Math.min(3, Math.abs(e.x1 - e.spineX), Math.max(0, (e.y2 - e.y1) / 2));
    return `M${fmt(e.x1)} ${fmt(e.y1)}H${fmt(e.spineX + r)}Q${fmt(e.spineX)} ${fmt(e.y1)} ${fmt(e.spineX)} ${fmt(e.y1 + r)}V${fmt(e.y2 - r)}Q${fmt(e.spineX)} ${fmt(e.y2)} ${fmt(e.spineX + r)} ${fmt(e.y2)}H${fmt(e.x2)}`;
  }
  return `M${fmt(e.x1)} ${fmt(e.y1)}L${fmt(e.x2)} ${fmt(e.y2)}`;
}

/**
 * Segment raw unescaped text by case-insensitive search query FIRST,
 * then XML-escape every slice (prevents entity corruption & DOM XSS — P0-2).
 */
export function renderHighlightedText(rawText, searchQuery, hitFill = '#B45309') {
  const s = String(rawText ?? '');
  const q = typeof searchQuery === 'string' ? searchQuery.trim() : '';
  if (!q) return escapeXml(s);
  const lowerS = s.toLowerCase();
  const lowerQ = q.toLowerCase();
  let pos = 0;
  const parts = [];
  while (pos < s.length) {
    const idx = lowerS.indexOf(lowerQ, pos);
    if (idx === -1) {
      parts.push(escapeXml(s.slice(pos)));
      break;
    }
    if (idx > pos) parts.push(escapeXml(s.slice(pos, idx)));
    parts.push(`<tspan class="mm-hit" fill="${escapeXml(hitFill)}" font-weight="700">${escapeXml(s.slice(idx, idx + q.length))}</tspan>`);
    pos = idx + q.length;
  }
  return parts.join('');
}

function renderIconMarkup(spec, { x, y, size, ink, accent, paper, fontWeight }) {
  if (!spec) return '';
  if (spec.kind === 'extra') {
    const baseStroke = fontWeight >= 650 ? 2.1 : 1.75;
    const sw = +(baseStroke * (24 / size)).toFixed(2);
    const scale = +(size / 24).toFixed(4);
    const body = spec.body.replaceAll('PAPER', paper);
    return `<g data-mm-icon="${escapeXml(spec.id)}" transform="translate(${fmt(x)} ${fmt(y)}) scale(${scale})" fill="none" stroke="${escapeXml(accent)}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${body}</g>`;
  }
  if (spec.kind === 'family') {
    // Compensate stroke width for 14-20px icons so strokes match text weight (P1-1)
    const targetStroke = fontWeight >= 650 ? 1.85 : 1.5;
    const sw = +(targetStroke * (48 / size)).toFixed(2);
    const scale = +(size / 52).toFixed(4);
    const body = spec.body.replaceAll('ACCENT', accent).replaceAll('PAPER', paper);
    return `<g data-mm-icon="${escapeXml(spec.id)}" transform="translate(${fmt(x)} ${fmt(y)}) scale(${scale}) translate(2 2)" fill="none" stroke="${escapeXml(ink)}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${body}</g>`;
  }
  if (spec.kind === 'tech') {
    const vbMax = Math.max(spec.vbW || 128, spec.vbH || 128);
    const scale = +(size / vbMax).toFixed(4);
    // Provide high-contrast inherited fill/color so monochrome currentColor logos stay readable on dark themes (P1-3)
    return `<g data-mm-tech-icon="${escapeXml(spec.id)}" fill="${escapeXml(ink)}" color="${escapeXml(ink)}" transform="translate(${fmt(x)} ${fmt(y)}) scale(${scale})"><use href="#${escapeXml(spec.symbolId)}"/></g>`;
  }
  return '';
}

export function renderMindMapSvg(layoutResult, options = {}) {
  const theme = options.theme ?? {
    id: 'minimal',
    background: '#FFFFFF',
    ink: '#1F2328',
    accent: '#2563EB',
    nodeFill: '#EFF6FF',
    outline: '#1F2328',
    fontFamily: "'JetBrains Mono', 'Noto Sans CJK SC', system-ui, -apple-system, sans-serif",
  };
  const outline = options.outline ?? 'normal';
  const handDrawn = outline === 'hand-drawn';
  const iconSpecs = options.iconSpecs ?? {};
  const interactive = Boolean(options.interactive);
  const searchQuery = options.searchQuery ?? '';
  const matchedIds = options.matchedIds instanceof Set ? options.matchedIds : null;
  const selectedId = options.selectedId ?? null;
  const fontFamily = options.fontFamily ?? theme.fontFamily;
  const monoFamily = options.monoFamily ?? "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace";

  const dark = isDarkTheme(theme);
  const badgeMap = dark ? DARK_BADGES : LIGHT_BADGES;
  const { width, height, header, nodes, edges, toggles } = layoutResult;

  // Collect unique tech icon definitions (0 <image> elements — P0-3)
  const techDefsMap = new Map();
  for (const n of nodes) {
    const spec = n.node.icon ? iconSpecs[n.node.icon] : null;
    if (spec && spec.kind === 'tech' && !techDefsMap.has(spec.symbolId)) {
      techDefsMap.set(spec.symbolId, spec);
    }
  }

  const out = [];
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXml(header.title || layoutResult.nodes[0]?.node.label || '思维导图')}" font-family="${escapeXml(fontFamily)}">`,
  );
  out.push(`<title>${escapeXml(header.title || layoutResult.nodes[0]?.node.label || '思维导图')}</title>`);

  if (techDefsMap.size > 0) {
    out.push('<defs>');
    for (const [symbolId, spec] of techDefsMap.entries()) {
      let inner = spec.innerSvg;
      // Brighten dark-monochrome brand marks (e.g. apachekafka #231F20) on dark themes for crisp contrast
      if (dark) {
        const fills = [...inner.matchAll(/\bfill\s*=\s*["']([^"']+)["']/gi)].map((m) => m[1].trim().toLowerCase());
        const isDarkMono = fills.length > 0 && fills.every((f) => f === 'none' || /^#(?:000|000000|111|111111|181717|222|222222|231f20|333|333333)$/.test(f));
        if (isDarkMono) {
          inner = inner.replace(/\bfill\s*=\s*["']#(?:000|000000|111|111111|181717|222|222222|231f20|333|333333)["']/gi, 'fill="#E6EDF3"');
        }
      }
      out.push(`<g id="${escapeXml(symbolId)}">${inner}</g>`);
    }
    out.push('</defs>');
  }

  // Canvas background + subtle dot grid on clean white/light themes
  out.push(`<rect width="${width}" height="${height}" fill="${escapeXml(theme.background)}"/>`);

  // Header & Legend band (independent top zone — P1-5)
  if (header.height > 0) {
    out.push('<g data-mindmap-header="true">');
    let hy = header.padY;
    if (header.title) {
      hy += 20;
      out.push(
        `<text x="${fmt(width / 2)}" y="${fmt(hy)}" text-anchor="middle" font-size="20" font-weight="700" fill="${escapeXml(theme.ink)}">${escapeXml(header.title)}</text>`,
      );
      hy += 8;
    }
    if (header.subtitle) {
      hy += 14;
      out.push(
        `<text x="${fmt(width / 2)}" y="${fmt(hy)}" text-anchor="middle" font-size="12.5" font-weight="400" fill="${escapeXml(dark ? '#8B949E' : '#64748B')}">${escapeXml(header.subtitle)}</text>`,
      );
      hy += 4;
    }
    if (header.legendRows.length > 0) {
      if (header.title || header.subtitle) hy += 10;
      for (const row of header.legendRows) {
        let lx = (width - row.width) / 2;
        const cy = hy + 11;
        for (const item of row.items) {
          const pal = resolveBranchPalette(item.color, dark);
          out.push(`<circle cx="${fmt(lx + 5)}" cy="${fmt(cy)}" r="5" fill="${escapeXml(pal.stroke)}"/>`);
          out.push(
            `<text x="${fmt(lx + 15)}" y="${fmt(cy + 4)}" font-size="12" font-weight="600" fill="${escapeXml(theme.ink)}">${escapeXml(item.label)}</text>`,
          );
          lx += item.width + 16;
        }
        hy += 24;
      }
    }
    out.push('</g>');
  }

  // Edges layer
  out.push('<g data-mindmap-edges="true" fill="none" stroke-linecap="round" stroke-linejoin="round">');
  for (const e of edges) {
    const pal = resolveBranchPalette(e.color, dark);
    const sw = e.depth === 0 ? 2.4 : e.depth === 1 ? 1.7 : 1.25;
    const dimmed = matchedIds && matchedIds.size > 0 && !matchedIds.has(e.toId);
    const op = dimmed ? ' opacity="0.22"' : e.depth >= 2 ? ' opacity="0.72"' : '';
    out.push(`<path data-edge="${escapeXml(e.fromId)}->${escapeXml(e.toId)}" d="${buildEdgePath(e)}" stroke="${escapeXml(pal.stroke)}" stroke-width="${sw}"${op}/>`);
  }
  out.push('</g>');

  // Nodes layer
  out.push('<g data-mindmap-nodes="true">');
  const rootBg = theme.accent || '#2563EB';
  const rootOnAccent = relLuminance(rootBg) < 0.42 ? '#FFFFFF' : '#111827';
  const rootSubColor = relLuminance(rootBg) < 0.42 ? 'rgba(255,255,255,0.85)' : 'rgba(17,24,39,0.75)';
  const mutedInk = dark ? '#8B949E' : '#64748B';
  const hitColor = dark ? '#FDE047' : '#B45309';

  for (const item of nodes) {
    const { node, b, x, y, w, h } = item;
    const pal = resolveBranchPalette(node.color, dark);
    const isMatched = matchedIds && matchedIds.has(node.id);
    const isDimmed = matchedIds && matchedIds.size > 0 && !isMatched;
    const isSelected = selectedId === node.id;

    let fill, stroke, strokeW, textFill, subFill, iconInk, iconAccent;
    if (node.depth === 0) {
      fill = rootBg;
      stroke = dark ? '#E6EDF3' : rootBg;
      strokeW = handDrawn ? 2.2 : 1.6;
      textFill = rootOnAccent;
      subFill = rootSubColor;
      iconInk = rootOnAccent;
      iconAccent = rootOnAccent;
    } else if (node.depth === 1) {
      fill = pal.soft;
      stroke = pal.stroke;
      strokeW = handDrawn ? 2.0 : 1.75;
      textFill = dark ? theme.ink : pal.text;
      subFill = mutedInk;
      iconInk = textFill;
      iconAccent = pal.stroke;
    } else if (node.depth === 2) {
      fill = dark ? '#161B22' : '#FFFFFF';
      stroke = pal.border;
      strokeW = handDrawn ? 1.5 : 1.3;
      textFill = theme.ink;
      subFill = mutedInk;
      iconInk = theme.ink;
      iconAccent = pal.stroke;
    } else {
      fill = pal.leafSoft;
      stroke = pal.leafBorder;
      strokeW = 1.05;
      textFill = theme.ink;
      subFill = mutedInk;
      iconInk = theme.ink;
      iconAccent = pal.stroke;
    }

    const attrs = [
      `data-node="${escapeXml(node.id)}"`,
      `data-depth="${node.depth}"`,
      interactive ? `class="mm-node${isSelected ? ' is-selected' : ''}${isMatched ? ' is-matched' : ''}"` : '',
      interactive && node.children.length > 0 ? 'data-expandable="true"' : '',
      isDimmed ? 'opacity="0.25"' : '',
    ].filter(Boolean).join(' ');

    out.push(`<g ${attrs}>`);

    // Subtle elevation shadow for Root & L1 in normal light mode (zero SVG filter bugs in resvg)
    if (!handDrawn && !dark && node.depth <= 1) {
      out.push(
        `<rect x="${fmt(x)}" y="${fmt(y + (node.depth === 0 ? 3 : 2))}" width="${fmt(w)}" height="${fmt(h)}" rx="${b.m.radius}" fill="#0F172A" opacity="${node.depth === 0 ? '0.12' : '0.05'}"/>`,
      );
    }

    if (handDrawn) {
      out.push(
        sketchOutline({
          x, y, width: w, height: h,
          stroke: isSelected ? theme.accent : stroke,
          fill,
          strokeWidth: strokeW,
          roughness: node.depth <= 1 ? 0.9 : 0.65,
          radius: b.m.radius,
        }),
      );
    } else {
      out.push(
        `<rect class="mm-card" x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}" rx="${b.m.radius}" fill="${escapeXml(fill)}" stroke="${escapeXml(isMatched ? (dark ? '#FACC15' : '#F59E0B') : isSelected ? theme.accent : stroke)}" stroke-width="${isMatched || isSelected ? Math.max(2, strokeW + 0.6) : strokeW}"/>`,
      );
      // Clean leading color accent bar on L1 cards (better-ui structure)
      if (node.depth === 1) {
        out.push(
          `<rect x="${fmt(x + 3)}" y="${fmt(y + 6)}" width="3.5" height="${fmt(Math.max(12, h - 12))}" rx="1.75" fill="${escapeXml(pal.stroke)}"/>`,
        );
      }
    }

    // Content vertical centering
    const contentH =
      b.labelLines.length * b.m.lineHeight +
      (b.subLines.length > 0 ? 3 + b.subLines.length * b.m.subLineHeight : 0);
    const topY = y + (h - contentH) / 2;

    let cursorX = x + b.padLeft + (node.depth === 1 && !handDrawn ? 4 : 0);
    if (node.icon && iconSpecs[node.icon]) {
      // Optical alignment: vertically center icon with first line cap-height
      const iconY = topY + (b.m.lineHeight - b.iconSize) / 2;
      out.push(
        renderIconMarkup(iconSpecs[node.icon], {
          x: cursorX,
          y: iconY,
          size: b.iconSize,
          ink: iconInk,
          accent: iconAccent,
          paper: fill,
          fontWeight: b.m.fontWeight,
        }),
      );
      cursorX += b.iconSize + 7;
    }

    // Label lines
    for (let i = 0; i < b.labelLines.length; i++) {
      const ly = topY + i * b.m.lineHeight + b.m.fontSize * 0.85;
      out.push(
        `<text x="${fmt(cursorX)}" y="${fmt(ly)}" font-size="${b.m.fontSize}" font-weight="${b.m.fontWeight}" fill="${escapeXml(textFill)}">${renderHighlightedText(b.labelLines[i], searchQuery, hitColor)}</text>`,
      );
    }

    // Subtitle lines
    if (b.subLines.length > 0) {
      const subStartY = topY + b.labelLines.length * b.m.lineHeight + 3;
      for (let i = 0; i < b.subLines.length; i++) {
        const sy = subStartY + i * b.m.subLineHeight + b.m.subSize * 0.85;
        out.push(
          `<text x="${fmt(cursorX)}" y="${fmt(sy)}" font-size="${b.m.subSize}" font-weight="400" fill="${escapeXml(subFill)}">${renderHighlightedText(b.subLines[i], searchQuery, hitColor)}</text>`,
        );
      }
    }

    // Semantic Priority / Status Badge (always crisp <rect rx="4">, never sketchOutline — P2-3)
    if (node.badge) {
      const bt = badgeMap[node.badge.tone] ?? badgeMap.info;
      const bx = x + w - b.padRight - b.badgeW;
      const by = y + (h - b.badgeH) / 2;
      out.push(
        `<rect x="${fmt(bx)}" y="${fmt(by)}" width="${fmt(b.badgeW)}" height="${fmt(b.badgeH)}" rx="4" fill="${escapeXml(bt.fill)}" stroke="${escapeXml(bt.border)}" stroke-width="1"/>`,
      );
      out.push(
        `<text x="${fmt(bx + b.badgeW / 2)}" y="${fmt(by + 12.5)}" text-anchor="middle" font-family="${escapeXml(monoFamily)}" font-size="10.5" font-weight="600" fill="${escapeXml(bt.text)}">${escapeXml(node.badge.text)}</text>`,
      );
    }

    out.push('</g>');
  }
  out.push('</g>');

  // Toggle pills layer:
  // - In interactive HTML: every branch parent gets a toggle control (- on hover when expanded, +N pill always visible when collapsed)
  // - In static SVG: only actually collapsed nodes (--respect-collapsed) show +N count pills
  const visibleToggles = interactive ? toggles : toggles.filter((t) => t.collapsed);
  if (visibleToggles.length > 0) {
    out.push('<g data-mindmap-toggles="true">');
    for (const t of visibleToggles) {
      const pal = resolveBranchPalette(t.color, dark);
      const cls = interactive ? ` class="mm-toggle${t.collapsed ? ' is-collapsed' : ' is-expanded'}"` : '';
      out.push(`<g${cls} data-toggle-id="${escapeXml(t.id)}" data-collapsed="${t.collapsed ? 'true' : 'false'}">`);
      if (interactive) {
        // Accessible >=28x28 transparent hit area (better-layout)
        out.push(`<circle cx="${fmt(t.x)}" cy="${fmt(t.y)}" r="14" fill="transparent"/>`);
      }
      if (t.collapsed) {
        const label = `+${t.descendantCount}`;
        const pw = Math.max(24, label.length * 7 + 10);
        const ph = 18;
        out.push(
          `<rect x="${fmt(t.x - pw / 2)}" y="${fmt(t.y - ph / 2)}" width="${pw}" height="${ph}" rx="9" fill="${escapeXml(pal.stroke)}" stroke="${escapeXml(theme.background)}" stroke-width="1.5"/>`,
        );
        out.push(
          `<text x="${fmt(t.x)}" y="${fmt(t.y + 3.6)}" text-anchor="middle" font-family="${escapeXml(monoFamily)}" font-size="10" font-weight="700" fill="#FFFFFF">${escapeXml(label)}</text>`,
        );
      } else if (interactive) {
        out.push(
          `<circle class="mm-toggle-dot" cx="${fmt(t.x)}" cy="${fmt(t.y)}" r="8" fill="${escapeXml(theme.background)}" stroke="${escapeXml(pal.stroke)}" stroke-width="1.5"/>`,
        );
        out.push(
          `<path class="mm-toggle-glyph" d="M${fmt(t.x - 3.5)} ${fmt(t.y)}H${fmt(t.x + 3.5)}" stroke="${escapeXml(pal.stroke)}" stroke-width="1.6" stroke-linecap="round"/>`,
        );
      }
      out.push('</g>');
    }
    out.push('</g>');
  }

  out.push('</svg>');
  return out.join('');
}
