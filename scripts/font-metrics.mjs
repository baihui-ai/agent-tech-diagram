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

function exists(p) {
  try {
    accessSync(p);
    return true;
  } catch {
    return false;
  }
}

let cachedResolution = null;
let cachedFaces = null;

/** Discover bundled skill fonts first (assets/fonts/ + AGENT_TECH_DIAGRAM_FONT), then OS fonts. */
export function resolveFontFiles() {
  if (cachedResolution) return cachedResolution;
  const bundled = [];
  if (process.env.AGENT_TECH_DIAGRAM_FONT) {
    for (const p of process.env.AGENT_TECH_DIAGRAM_FONT.split(/[,;]/).map((s) => s.trim()).filter(Boolean)) {
      if (exists(p)) bundled.push(p);
    }
  }
  try {
    for (const name of readdirSync(ASSETS_FONTS_DIR).sort()) {
      if (FONT_EXTS.has(extname(name).toLowerCase())) {
        bundled.push(join(ASSETS_FONTS_DIR, name));
      }
    }
  } catch {}

  const systemCjk = OS_CJK_FONTS.filter(exists).slice(0, 2);
  const systemLatin = OS_LATIN_FONTS.filter(exists).slice(0, 3);
  const files = [...new Set([...bundled, ...systemLatin, ...systemCjk])];

  let primaryFamily = 'Arial';
  let latinFamily = 'Arial';
  if (bundled.length) {
    try {
      const opened = fontkit.openSync(bundled[0]);
      const face = opened.fonts ? opened.fonts[0] : opened;
      if (face?.familyName) {
        primaryFamily = face.familyName;
        latinFamily = face.familyName;
      }
    } catch {}
  } else {
    if (systemLatin.length) {
      try {
        const opened = fontkit.openSync(systemLatin[0]);
        const face = opened.fonts ? opened.fonts[0] : opened;
        if (face?.familyName) latinFamily = face.familyName;
      } catch {}
    }
    if (systemCjk.length) {
      try {
        const opened = fontkit.openSync(systemCjk[0]);
        const face = opened.fonts ? opened.fonts[0] : opened;
        if (face?.familyName) primaryFamily = face.familyName;
      } catch {}
    }
  }

  cachedResolution = {files, bundled, systemCjk, systemLatin, primaryFamily, latinFamily};
  return cachedResolution;
}

function loadFaces() {
  if (cachedFaces) return cachedFaces;
  const {bundled, systemCjk, systemLatin} = resolveFontFiles();
  const openFace = (path, boldPrefer = false) => {
    try {
      const opened = fontkit.openSync(path);
      if (opened.fonts?.length) {
        if (boldPrefer) {
          return opened.fonts.find((f) => /bold|semibold|medium/i.test(f.subfamilyName ?? '')) ?? opened.fonts[0];
        }
        return opened.fonts.find((f) => /regular|normal|w3|w4/i.test(f.subfamilyName ?? '')) ?? opened.fonts[0];
      }
      return opened;
    } catch {
      return null;
    }
  };

  const bundledReg = bundled.map((p) => openFace(p, false)).filter(Boolean);
  const bundledBold = bundled.map((p) => openFace(p, true)).filter(Boolean);
  const cjkReg = [...bundledReg, ...systemCjk.map((p) => openFace(p, false)).filter(Boolean)];
  const cjkBold = [...bundledBold, ...systemCjk.map((p) => openFace(p, true)).filter(Boolean)];
  const latinReg = [...bundledReg, ...systemLatin.map((p) => openFace(p, false)).filter(Boolean)];
  const latinBold = [...bundledBold, ...systemLatin.map((p) => openFace(p, true)).filter(Boolean)];

  cachedFaces = {cjkReg, cjkBold, latinReg, latinBold};
  return cachedFaces;
}

function fallbackCharWidth(c, size) {
  return size * (/[MWmw@%]/.test(c) ? 1.05 : /[ilI1 .,:;!|()\[\]]/.test(c) ? 0.42 : /[A-Z]/.test(c) ? 0.82 : /[\x00-\x7f]/.test(c) ? 0.65 : 1.02);
}

/** Pure-Node exact glyph advance width via fontkit (with calibrated fallback if no system font exists). */
export function measureFontWidth(text, size = 14, weight = 400) {
  const s = String(text ?? '');
  if (!s) return 0;
  const {cjkReg, cjkBold, latinReg, latinBold} = loadFaces();
  const bold = weight >= 650;
  const latinList = bold && latinBold.length ? latinBold : latinReg;
  const cjkList = bold && cjkBold.length ? cjkBold : cjkReg;

  // Apply subtle safety factor for synthetic bold when only a regular face is present.
  const latinBoldBoost = bold && latinList.length && !/bold|semibold|w6|w7/i.test(latinList[0].subfamilyName ?? '') ? 1.07 : 1.03;
  const cjkBoldBoost = bold && cjkList.length && !/bold|semibold|w6|w7/i.test(cjkList[0].subfamilyName ?? '') ? 1.04 : 1.02;

  let width = 0;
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
    y: -size * 0.84,
    width: advance,
    height: size * 1.15,
    advance,
  };
}
