import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {FAMILY_ICONS} from './icon-family.mjs';
import {icons as techManifest, resolveIcon as resolveTechIcon} from './style-kit.mjs';

const ROOT = new URL('../', import.meta.url);

/**
 * 12 extra mind-map / engineering semantic icons (24x24 viewBox, stroke="currentColor").
 * Stored independently from FAMILY_ICONS so assets/prepared-assets.json remains 100% untouched.
 */
export const MINDMAP_EXTRA_ICONS = Object.freeze({
  zap: {
    label: '性能与触发',
    body: '<path d="M13 2L4 14h7l-1 8 9-12h-7l1-8Z"/>',
  },
  layers: {
    label: '分层架构',
    body: '<path d="M12 3L2 8l10 5 10-5-10-5Z M2 13l10 5 10-5 M2 18l10 5 10-5"/>',
  },
  filter: {
    label: '过滤与路由',
    body: '<path d="M3 4h18l-7 8v6l-4 2v-8L3 4Z"/>',
  },
  gauge: {
    label: '限流与指标',
    body: '<path d="M4 18a9 9 0 1 1 16 0 M12 14l4-5"/><circle cx="12" cy="14" r="1.5"/>',
  },
  'git-branch': {
    label: '分支与版本',
    body: '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="8" r="2.5"/><circle cx="6" cy="18" r="2.5"/><path d="M6 8.5v7 M18 10.5c0 4-4 5-12 5"/>',
  },
  activity: {
    label: '监控与观测',
    body: '<path d="M2 12h4l3-7 5 14 3-7h5"/>',
  },
  key: {
    label: '鉴权与密钥',
    body: '<circle cx="8" cy="12" r="4"/><path d="M12 12h10 M18 12v3 M21 12v2"/>',
  },
  code: {
    label: '契约与代码',
    body: '<path d="M8 7l-5 5 5 5 M16 7l5 5-5 5 M14 4l-4 16"/>',
  },
  sparkles: {
    label: '智能与模型',
    body: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z M19 16l.9 2.1L22 19l-2.1.9L19 22l-.9-2.1L16 19l2.1-.9L19 16Z"/>',
  },
  flame: {
    label: '高优热点',
    body: '<path d="M12 2c2 3 6 6 6 11a6 6 0 1 1-12 0c0-2.5 1.3-4.5 2.7-6 .2 1.8 1.2 2.8 2.3 3.2-.4-2.8.4-5.7 1-8.2Z"/>',
  },
  compass: {
    label: '选路与导航',
    body: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2.2 5.2-5.3 2.3 2.2-5.2 5.3-2.3Z"/>',
  },
  sliders: {
    label: '策略与调优',
    body: '<path d="M4 7h16 M4 12h16 M4 17h16"/><circle cx="9" cy="7" r="2" fill="PAPER"/><circle cx="15" cy="12" r="2" fill="PAPER"/><circle cx="10" cy="17" r="2" fill="PAPER"/>',
  },
});

export const EXTRA_ICON_ALIASES = Object.freeze({
  bolt: 'zap',
  lightning: 'zap',
  stack: 'layers',
  funnel: 'filter',
  speed: 'gauge',
  meter: 'gauge',
  branch: 'git-branch',
  pulse: 'activity',
  telemetry: 'activity',
  trace: 'activity',
  auth: 'key',
  ai: 'sparkles',
  llm: 'sparkles',
  hot: 'flame',
  route: 'compass',
  tuning: 'sliders',
});

export const PRESET_BRANCH_COLORS = Object.freeze(['blue', 'orange', 'green', 'purple', 'teal', 'rose']);

export const BRANCH_PALETTES = Object.freeze({
  light: Object.freeze({
    blue:   { stroke: '#2563EB', soft: '#EFF6FF', border: '#93C5FD', text: '#1D4ED8', leafSoft: '#F8FAFC', leafBorder: '#CBD5E1' },
    orange: { stroke: '#EA580C', soft: '#FFF7ED', border: '#FDBA74', text: '#C2410C', leafSoft: '#FFFDFB', leafBorder: '#FED7AA' },
    green:  { stroke: '#16A34A', soft: '#F0FDF4', border: '#86EFAC', text: '#15803D', leafSoft: '#FAFFFC', leafBorder: '#BBF7D0' },
    purple: { stroke: '#7C3AED', soft: '#F5F3FF', border: '#C4B5FD', text: '#6D28D9', leafSoft: '#FCFAFF', leafBorder: '#DDD6FE' },
    teal:   { stroke: '#0D9488', soft: '#F0FDFA', border: '#5EEAD4', text: '#0F766E', leafSoft: '#FAFFFE', leafBorder: '#99F6E4' },
    rose:   { stroke: '#E11D48', soft: '#FFF1F2', border: '#FDA4AF', text: '#BE123C', leafSoft: '#FFFCFD', leafBorder: '#FECDD3' },
  }),
  dark: Object.freeze({
    blue:   { stroke: '#38BDF8', soft: '#0F2537', border: '#0284C7', text: '#7DD3FC', leafSoft: '#161B22', leafBorder: '#1E3A5F' },
    orange: { stroke: '#FB923C', soft: '#2C1B10', border: '#C2410C', text: '#FDBA74', leafSoft: '#161B22', leafBorder: '#5C3118' },
    green:  { stroke: '#4ADE80', soft: '#0F291E', border: '#15803D', text: '#86EFAC', leafSoft: '#161B22', leafBorder: '#1E4631' },
    purple: { stroke: '#C084FC', soft: '#241638', border: '#7E22CE', text: '#D8B4FE', leafSoft: '#161B22', leafBorder: '#432766' },
    teal:   { stroke: '#2DD4BF', soft: '#0D2929', border: '#0F766E', text: '#5EEAD4', leafSoft: '#161B22', leafBorder: '#1B4949' },
    rose:   { stroke: '#FB7185', soft: '#2E131D', border: '#BE123C', text: '#FDA4AF', leafSoft: '#161B22', leafBorder: '#592336' },
  }),
});

export function resolveMindMapIconId(name) {
  if (typeof name !== 'string' || !name.trim()) return null;
  const raw = name.trim();
  const lower = raw.toLowerCase();
  if (Object.hasOwn(MINDMAP_EXTRA_ICONS, lower)) return { kind: 'extra', id: lower };
  if (Object.hasOwn(EXTRA_ICON_ALIASES, lower)) return { kind: 'extra', id: EXTRA_ICON_ALIASES[lower] };
  if (Object.hasOwn(FAMILY_ICONS, lower)) return { kind: 'family', id: lower };
  const techId = resolveTechIcon(raw);
  if (techId) return { kind: 'tech', id: techId };
  return null;
}

export function isKnownMindMapIcon(name) {
  return resolveMindMapIconId(name) !== null;
}

export function listMindMapIcons() {
  return {
    extra: Object.keys(MINDMAP_EXTRA_ICONS),
    family: Object.keys(FAMILY_ICONS),
    tech: Object.keys(techManifest.icons),
  };
}

function unwrapTechSvg(rawSvg, techId) {
  const cleaned = rawSvg
    .replace(/^\s*<\?xml[^>]*>\s*/i, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .trim();
  if (
    /<!DOCTYPE|<!ENTITY|<\s*(script|iframe|object|embed|image|foreignObject)\b/i.test(cleaned) ||
    /\son[a-z]+\s*=/i.test(cleaned) ||
    /@import\b/i.test(cleaned)
  ) {
    throw Error(`技术图标包含不允许的元素或外部引用：${techId}`);
  }
  const openMatch = cleaned.match(/^<svg\b([^>]*)>([\s\S]*)<\/svg>\s*$/i);
  if (!openMatch) throw Error(`技术图标 SVG 格式非法：${techId}`);
  const attrs = openMatch[1];
  let inner = openMatch[2].replace(/<title>[\s\S]*?<\/title>/gi, '').trim();
  if (
    /(?:\bxlink:href|\bhref|\bsrc)\s*=\s*['"]\s*(?!#)/i.test(inner) ||
    /url\(\s*['"]?\s*(?!#)/i.test(inner)
  ) {
    throw Error(`技术图标包含不允许的外部资源引用：${techId}`);
  }
  const vbMatch = attrs.match(/\bviewBox\s*=\s*["']([^"']+)["']/i);
  const viewBox = vbMatch ? vbMatch[1].trim() : '0 0 128 128';
  const vbParts = viewBox.split(/[\s,]+/).map(Number);
  const vbW = vbParts.length === 4 && vbParts[2] > 0 ? vbParts[2] : 128;
  const vbH = vbParts.length === 4 && vbParts[3] > 0 ? vbParts[3] : 128;

  // Scope internal IDs & references to prevent collisions across icons/diagrams
  const prefix = `mm-t-${techId}-`;
  const foundIds = new Set();
  for (const m of inner.matchAll(/\bid\s*=\s*["']([^"']+)["']/g)) {
    foundIds.add(m[1]);
  }
  if (foundIds.size > 0) {
    for (const oldId of foundIds) {
      const escaped = oldId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const newId = prefix + oldId;
      inner = inner
        .replace(new RegExp(`\\bid=(["'])${escaped}\\1`, 'g'), `id="${newId}"`)
        .replace(new RegExp(`url\\(\\s*["']?#${escaped}["']?\\s*\\)`, 'g'), `url(#${newId})`)
        .replace(new RegExp(`\\b(xlink:)?href=(["'])#${escaped}\\2`, 'g'), `$1href="#${newId}"`);
    }
  }

  return {
    kind: 'tech',
    id: techId,
    symbolId: `mm-tech-${techId}`,
    viewBox,
    vbW,
    vbH,
    innerSvg: inner,
  };
}

/**
 * Collect and resolve every icon referenced in a validated MindMapModel into
 * pure vector descriptors (0 <image> elements) usable by both static SVG and offline HTML.
 */
export async function loadMindMapIconSpecs(model) {
  const needed = new Map();
  const walk = (node) => {
    if (node.icon) {
      const resolved = resolveMindMapIconId(node.icon);
      if (!resolved) throw Error(`UNKNOWN_ICON: 未知图标 "${node.icon}"`);
      needed.set(node.icon, resolved);
    }
    if (Array.isArray(node.children)) {
      for (const ch of node.children) walk(ch);
    }
  };
  walk(model.root);

  const specs = {};
  const techCache = new Map();

  for (const [rawKey, resolved] of needed.entries()) {
    if (resolved.kind === 'extra') {
      const def = MINDMAP_EXTRA_ICONS[resolved.id];
      specs[rawKey] = {
        kind: 'extra',
        id: resolved.id,
        label: def.label,
        body: def.body,
        viewBox: '0 0 24 24',
      };
    } else if (resolved.kind === 'family') {
      const def = FAMILY_ICONS[resolved.id];
      specs[rawKey] = {
        kind: 'family',
        id: resolved.id,
        label: def.label,
        body: def.body,
        viewBox: '-2 -2 52 52',
      };
    } else if (resolved.kind === 'tech') {
      if (!techCache.has(resolved.id)) {
        const entry = techManifest.icons[resolved.id];
        const fileUrl = new URL(`assets/icons/${entry.file}`, ROOT);
        const buf = await readFile(fileUrl);
        const actualSha = createHash('sha256').update(buf).digest('hex');
        if (actualSha !== entry.sha256) {
          throw Error(`预制技术图标完整性不匹配：${resolved.id}`);
        }
        techCache.set(resolved.id, unwrapTechSvg(buf.toString('utf8'), resolved.id));
      }
      specs[rawKey] = techCache.get(resolved.id);
    }
  }
  return specs;
}
