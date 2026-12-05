import {readdirSync, accessSync} from 'node:fs';
import {dirname, join, extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import * as fontkit from 'fontkit';

const ASSETS_FONTS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'fonts');
const FONT_EXTS = new Set(['.ttf', '.otf', '.ttc']);

const OS_CJK_FONTS = [
  '/System/Library/Fonts/PingFang.ttc',
  '/System/Library/Fonts/Hiragino Sans GB.ttc',
  '/System/Library/Fonts/STHeiti Medium.ttc',
  '/System/Library/Fonts/STHeiti Light.ttc',
  '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',
  '/usr/share/fonts/noto-cjk/NotoSansCJK-Regular.ttc',
  '/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc',
  '/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc',
  '/usr/share/fonts/truetype/wqy/wqy-microhei.ttc',
  'C:\\Windows\\Fonts\\msyh.ttc',
  'C:\\Windows\\Fonts\\simhei.ttf',
];

const OS_LATIN_FONTS = [
  '/System/Library/Fonts/Supplemental/Arial.ttf',
  '/System/Library/Fonts/Supplemental/Arial Bold.ttf',
  '/System/Library/Fonts/Helvetica.ttc',
  '/System/Library/Fonts/SFNS.ttf',
  '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
  '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
  '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf',
  '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
  'C:\\Windows\\Fonts\\segoeui.ttf',
  'C:\\Windows\\Fonts\\segoeuib.ttf',
  'C:\\Windows\\Fonts\\arial.ttf',
  'C:\\Windows\\Fonts\\arialbd.ttf',
];

const SAMPLE_CJK_CP = '订'.codePointAt(0);

function exists(p) {
  try {
    accessSync(p);
    return true;
  } catch {
    return false;
  }
}

function inspectFontFile(path) {
  try {
    const opened = fontkit.openSync(path);
    const faces = opened.fonts?.length ? opened.fonts : [opened];
    const first = faces[0];
    const hasCjk = faces.some((f) => f.hasGlyphForCodePoint(SAMPLE_CJK_CP));
    const isBold = faces.some((f) => /bold|semibold|w6|w7/i.test(f.subfamilyName ?? '')) || /bold|semibold/i.test(path);
    return {path, faces, familyName: first?.familyName ?? '', hasCjk, isBold};
  } catch {
    return null;
  }
}

let cachedResolution = null;
let cachedFaces = null;

/** Discover bundled skill fonts first (AGENT_TECH_DIAGRAM_FONT + assets/fonts/), then OS fonts. */
export function resolveFontFiles() {
  if (cachedResolution) return cachedResolution;
  const bundledPaths = [];
  if (process.env.AGENT_TECH_DIAGRAM_FONT) {
    for (const p of process.env.AGENT_TECH_DIAGRAM_FONT.split(/[,;]/).map((s) => s.trim()).filter(Boolean)) {
      if (exists(p)) bundledPaths.push(p);
    }
  }
  try {
    for (const name of readdirSync(ASSETS_FONTS_DIR).sort()) {
      if (FONT_EXTS.has(extname(name).toLowerCase())) {
        bundledPaths.push(join(ASSETS_FONTS_DIR, name));
      }
    }
  } catch {}

  const bundledMeta = bundledPaths.map(inspectFontFile).filter(Boolean);
  const bundledLatin = bundledMeta.filter((m) => !m.hasCjk);
  const bundledCjk = bundledMeta.filter((m) => m.hasCjk);
  // Order: Latin-specific bundled fonts first (e.g. JetBrains Mono), then CJK bundled fonts (e.g. Noto Sans CJK SC).
  const orderedBundled = [...bundledLatin, ...bundledCjk];
  const bundled = orderedBundled.map((m) => m.path);
  const bundledFamilies = [...new Set(orderedBundled.map((m) => m.familyName).filter(Boolean))];

  const systemCjk = OS_CJK_FONTS.filter(exists).slice(0, 2);
  const systemLatin = OS_LATIN_FONTS.filter(exists).slice(0, 3);
  const files = bundled.length
    ? [...new Set([...bundled, ...systemCjk.slice(0, 1)])]
    : [...new Set([...systemLatin, ...systemCjk])];

  let latinFamily = 'Arial';
  let primaryFamily = 'Noto Sans CJK SC';

  if (bundledFamilies.length) {
    latinFamily = bundledLatin[0]?.familyName || bundledFamilies[0];
    primaryFamily = bundledCjk[0]?.familyName || bundledFamilies[0];
  } else {
    if (systemLatin.length) {
      const m = inspectFontFile(systemLatin[0]);
      if (m?.familyName) latinFamily = m.familyName;
    }
    if (systemCjk.length) {
      const m = inspectFontFile(systemCjk[0]);
      if (m?.familyName) primaryFamily = m.familyName;
    }
  }

  cachedResolution = {
    files,
    bundled,
    bundledFamilies,
    bundledLatinPaths: bundledLatin.map((m) => m.path),
    bundledCjkPaths: bundledCjk.map((m) => m.path),
    systemCjk,
    systemLatin,
    primaryFamily,
    latinFamily,
  };
  return cachedResolution;
}

function loadFaces() {
  if (cachedFaces) return cachedFaces;
  const {bundledLatinPaths, bundledCjkPaths, systemCjk, systemLatin} = resolveFontFiles();

  const openFaces = (paths, boldPrefer) => {
    const out = [];
    const sorted = [...paths].sort((a, b) => {
      const aBold = /bold|semibold/i.test(a) ? 1 : 0;
      const bBold = /bold|semibold/i.test(b) ? 1 : 0;
      return boldPrefer ? bBold - aBold : aBold - bBold;
    });
    for (const p of sorted) {
      try {
        const opened = fontkit.openSync(p);
        if (opened.fonts?.length) {
          const picked = boldPrefer
            ? (opened.fonts.find((f) => /bold|semibold|medium/i.test(f.subfamilyName ?? '')) ?? opened.fonts[0])
            : (opened.fonts.find((f) => /regular|normal|w3|w4/i.test(f.subfamilyName ?? '')) ?? opened.fonts[0]);
          if (picked) out.push(picked);
        } else {
          out.push(opened);
        }
      } catch {}
    }
    return out;
  };

  const hasBundled = bundledLatinPaths.length > 0 || bundledCjkPaths.length > 0;
  const bundledReg = [...openFaces(bundledLatinPaths, false), ...openFaces(bundledCjkPaths, false)];
  const bundledBold = [...openFaces(bundledLatinPaths, true), ...openFaces(bundledCjkPaths, true)];

  const cjkReg = [...openFaces(bundledCjkPaths, false), ...openFaces(systemCjk, false)];
  const cjkBold = [...openFaces(bundledCjkPaths, true), ...openFaces(systemCjk, true)];
  const latinReg = [...openFaces(bundledLatinPaths, false), ...openFaces(systemLatin, false)];
  const latinBold = [...openFaces(bundledLatinPaths, true), ...openFaces(systemLatin, true)];

  cachedFaces = {hasBundled, bundledReg, bundledBold, cjkReg, cjkBold, latinReg, latinBold};
  return cachedFaces;
}

function fallbackCharWidth(c, size) {
  return size * (/[MWmw@%]/.test(c) ? 1.05 : /[ilI1 .,:;!|()\[\]]/.test(c) ? 0.42 : /[A-Z]/.test(c) ? 0.82 : /[\x00-\x7f]/.test(c) ? 0.65 : 1.02);
}

/** Pure-Node exact glyph advance width via fontkit, matching bundled font priority (e.g. JetBrains Mono -> Noto Sans CJK SC). */
export function measureFontWidth(text, size = 14, weight = 400) {
  const s = String(text ?? '');
  if (!s) return 0;
  const {hasBundled, bundledReg, bundledBold, cjkReg, cjkBold, latinReg, latinBold} = loadFaces();
  const bold = weight >= 650;

  let width = 0;
  if (hasBundled) {
    const chain = bold ? [...bundledBold, ...cjkBold, ...latinBold] : [...bundledReg, ...cjkReg, ...latinReg];
    for (const ch of s) {
      const cp = ch.codePointAt(0);
      const face = chain.find((f) => f.hasGlyphForCodePoint(cp));
      if (face && face.unitsPerEm > 0) {
        const g = face.glyphForCodePoint(cp);
        const needSyntheticBold = bold && !/bold|semibold|w6|w7/i.test(face.subfamilyName ?? '');
        width += (g.advanceWidth / face.unitsPerEm) * size * (needSyntheticBold ? 1.05 : 1.015);
      } else {
        width += fallbackCharWidth(ch, size) * (bold ? 1.04 : 1.0);
      }
    }
    return width;
  }

  const latinList = bold && latinBold.length ? latinBold : latinReg;
  const cjkList = bold && cjkBold.length ? cjkBold : cjkReg;
  const latinBoldBoost = bold && latinList.length && !/bold|semibold|w6|w7/i.test(latinList[0].subfamilyName ?? '') ? 1.07 : 1.03;
  const cjkBoldBoost = bold && cjkList.length && !/bold|semibold|w6|w7/i.test(cjkList[0].subfamilyName ?? '') ? 1.04 : 1.02;

  for (const ch of s) {
    const cp = ch.codePointAt(0);
    const isAsciiLike = cp < 0x0080;
    const primary = isAsciiLike ? latinList : cjkList;
    const secondary = isAsciiLike ? cjkList : latinList;
    let face = primary.find((f) => f.hasGlyphForCodePoint(cp));
    let boost = isAsciiLike ? latinBoldBoost : cjkBoldBoost;
    if (!face) {
      face = secondary.find((f) => f.hasGlyphForCodePoint(cp));
      boost = isAsciiLike ? cjkBoldBoost : latinBoldBoost;
    }
    if (face && face.unitsPerEm > 0) {
      const g = face.glyphForCodePoint(cp);
      width += (g.advanceWidth / face.unitsPerEm) * size * boost;
    } else {
      width += fallbackCharWidth(ch, size) * (bold ? 1.04 : 1.0);
    }
  }
  return width;
}

/** Drop-in zero-browser glyph box measurer compatible with template-ppt / panorama renderers. */
export function measureGlyphBox(text, size = 12, weight = 400) {
  const s = String(text ?? '');
  const advance = measureFontWidth(s, size, weight);
  return {
    text: s,
    size,
    weight,
    x: 0,
    y: -size * 0.96,
    width: advance,
    height: size * 1.24,
    advance,
  };
}
