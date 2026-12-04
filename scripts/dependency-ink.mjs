export const PPT_MARKER_FACTOR = 0.85;
export const PPT_MARKER_SIZE = 14 * PPT_MARKER_FACTOR;
export const LABEL_KEY_OFFSET_X = 1.4;
export const LABEL_KEY_WIDTH = 2.4;

const parseHex = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255) : null);
const luminance = (c) =>
  c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);

export function contrastRatio(fgHex, alpha, bgHex) {
  const fg = parseHex(fgHex);
  const bg = parseHex(bgHex);
  if (!fg || !bg) return 0;
  const a = luminance(bg);
  const b = luminance(bg.map((v, i) => v * (1 - alpha) + fg[i] * alpha));
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

export function dependencyInk(theme, crossPanel) {
  const backgrounds = [...new Set([theme.background, theme.regularFill ?? theme.nodeFill, theme.nodeFill].filter(Boolean))]
    .map(parseHex)
    .filter(Boolean);
  const isDark = backgrounds.some((bg) => luminance(bg) < 0.2);
  const minContrast = isDark ? 5.0 : 4.5;
  const base = crossPanel ? 0.94 : 0.9;
  for (const color of [...new Set([crossPanel ? (theme.focusText ?? theme.accent) : theme.ink, theme.ink])]) {
    const foreground = parseHex(color);
    if (!foreground || !backgrounds.length) continue;
    for (let pct = Math.ceil(base * 100); pct <= 100; pct++) {
      const alpha = pct / 100;
      const visible = backgrounds.every((bg) => {
        const a = luminance(bg);
        const b = luminance(bg.map((v, i) => v * (1 - alpha) + foreground[i] * alpha));
        return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= minContrast;
      });
      if (visible) return { color, opacity: Number(alpha.toFixed(2)) };
    }
  }
  return { color: theme.ink, opacity: 1 };
}
