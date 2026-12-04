// Domain/role is an explicit visual option; it never changes pairing or invents events.
import { contrastRatio } from './dependency-ink.mjs';

const hues = ['#C2410C', '#0F766E', '#4338CA', '#9F1239', '#4D7C0F', '#7E22CE', '#9A6700', '#0369A1'];
const rgb = (h) => {
  const s = h.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16));
};
const mix = (a, b, t) => {
  const x = rgb(a),
    y = rgb(b);
  return (
    '#' +
    x
      .map((n, i) => Math.round(n * (1 - t) + y[i] * t).toString(16).padStart(2, '0'))
      .join('')
  );
};

function ensureReadableAccent(baseAccent, theme, dark) {
  const surfaces = [...new Set([theme.background, theme.regularFill ?? theme.nodeFill, theme.nodeFill].filter((c) => /^#[0-9a-f]{6}$/i.test(c ?? '')))];
  const target = dark ? 5.2 : 4.6;
  const toward = dark ? '#FFFFFF' : theme.ink;
  let color = dark ? mix(baseAccent, '#FFFFFF', 0.52) : baseAccent;
  if (!surfaces.length) return color;
  if (surfaces.every((bg) => contrastRatio(color, 1, bg) >= target)) return color;
  for (let step = 1; step <= 16; step++) {
    const candidate = mix(color, toward, step / 16);
    if (surfaces.every((bg) => contrastRatio(candidate, 1, bg) >= target)) return candidate;
  }
  return theme.ink;
}

export function eventColors(theme, index, kind) {
  const raw = hues[((index % hues.length) + hues.length) % hues.length];
  const dark = rgb(theme.background).reduce((a, n) => a + n, 0) < 340;
  const accent = ensureReadableAccent(raw, theme, dark);
  return {
    accent,
    fill: mix(theme.background, accent, kind === 'event' ? (dark ? 0.28 : 0.19) : kind === 'command' ? (dark ? 0.12 : 0.07) : dark ? 0.05 : 0.025),
    ink: theme.ink,
    role: { command: '命令', event: '已发生事件', query: '查询（不改变业务状态）' }[kind],
  };
}
