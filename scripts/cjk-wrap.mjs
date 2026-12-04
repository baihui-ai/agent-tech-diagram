/**
 * Shared CJK-aware text wrapping with native Intl.Segmenter Chinese word-boundary
 * wrapping, line-start/line-end punctuation rules (避头尾禁则), optional pure-alpha
 * compound hyphenation, and conservative widow-character balancing (防单字孤行).
 * Never alters original characters or drops inter-word whitespace, keeping
 * emphasizedLines substring matching 100% intact.
 */

const NO_LINE_START = /^[，。；：、·,.!?:;》»）”’\]】）}！？…—]+$/u;
const NO_LINE_END = /^[《«（“‘\[【（{]+$/u;
const CJK_SINGLE = /^[\u4e00-\u9fff]$/u;
const CJK_SHORT_WORD = /^[\u4e00-\u9fff]{1,2}$/u;
const CJK_LONG_WORD = /^[\u4e00-\u9fff]{3,}$/u;
const CJK_CHUNK = /^[\u4e00-\u9fff]{2,}$/u;
const ALPHA_COMPOUND = /^[A-Za-z]{2,}(?:-[A-Za-z]{2,})+$/;
const GUILLEMET_WITH_TRAIL = /^(«[^»\s]{2,}»)((?:\s*·|[，。；：、,.!?:;》»）”’\]】）}！？…—])*)$/u;
const TRAIL_PUNCT = /[，。；：、·,.!?:;》»）”’\]】）}！？…—]/gu;
const BASE_TOKEN_RE = /(?:«[^»\s]+»)|[A-Za-z0-9_:/.-]+|\s+|[\u4e00-\u9fff]+|./gu;

const zhSegmenter =
  typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter('zh-CN', { granularity: 'word' })
    : null;

function splitGuillemetHalf(token) {
  const m = token.match(GUILLEMET_WITH_TRAIL);
  if (!m) return null;
  const inner = m[1].slice(1, -1);
  const suffix = m[2] ?? '';
  const mid = Math.ceil(inner.length / 2);
  return ['«' + inner.slice(0, mid), inner.slice(mid) + '»' + suffix];
}

export function tokenizeCjk(text, { wordSegment = true, allowHyphenBreak = false } = {}) {
  const rawMatches = String(text ?? '').match(BASE_TOKEN_RE) ?? [];
  const raw = [];
  for (const seg of rawMatches) {
    if (allowHyphenBreak && ALPHA_COMPOUND.test(seg)) {
      const parts = seg.split('-');
      for (let i = 0; i < parts.length; i++) {
        raw.push(i < parts.length - 1 ? parts[i] + '-' : parts[i]);
      }
    } else if (CJK_CHUNK.test(seg)) {
      if (wordSegment && zhSegmenter) {
        for (const item of zhSegmenter.segment(seg)) {
          if (item.segment) raw.push(item.segment);
        }
      } else {
        for (const ch of seg) raw.push(ch);
      }
    } else {
      raw.push(seg);
    }
  }
  const pass1 = [];
  for (const tok of raw) {
    if ((NO_LINE_START.test(tok) || /^[.,:;!?]/.test(tok)) && pass1.length && !/^\s+$/.test(pass1.at(-1))) {
      pass1[pass1.length - 1] += tok;
    } else if (tok === '·' && pass1.length >= 2 && /^\s+$/.test(pass1.at(-1)) && !/^\s+$/.test(pass1.at(-2))) {
      const sp = pass1.pop();
      pass1[pass1.length - 1] += sp + tok;
    } else {
      pass1.push(tok);
    }
  }
  const pass2 = [];
  let i = 0;
  while (i < pass1.length) {
    let cur = pass1[i];
    while (NO_LINE_END.test(cur) && i + 1 < pass1.length && !/^\s+$/.test(pass1[i + 1])) {
      cur += pass1[++i];
    }
    pass2.push(cur);
    i++;
  }
  return pass2;
}

function splitOverwideParts(token, { allowHyphenBreak = false } = {}) {
  const guillemetParts = splitGuillemetHalf(token);
  if (guillemetParts) return guillemetParts;
  const charLevel = tokenizeCjk(token, { wordSegment: false, allowHyphenBreak });
  return charLevel.length > 1 ? charLevel : [token];
}

function splitOverwideSync(token, width, measure, opts) {
  if (measure(token) <= width + 0.01) return [token];
  return splitOverwideParts(token, opts);
}

async function splitOverwideAsync(token, width, measure, opts) {
  if ((await measure(token)) <= width + 0.01) return [token];
  return splitOverwideParts(token, opts);
}

export function maxTokenWidth(text, measure, { allowHyphenBreak = false, hint = 0 } = {}) {
  const atoms = tokenizeCjk(text, { wordSegment: false, allowHyphenBreak });
  let best = hint;
  for (const tok of atoms) {
    if (/^\s+$/.test(tok)) continue;
    const full = measure(tok);
    if (full <= best) continue;
    const guillemetParts = splitGuillemetHalf(tok);
    if (guillemetParts && full > hint) {
      best = Math.max(best, ...guillemetParts.map((p) => measure(p)));
    } else {
      best = full;
    }
  }
  return best;
}

function computeWidowAdjustment(prev, last, trimMode) {
  if (last.separatedBySpace || !last.tokens.length || !prev.tokens.length) return null;
  if ([...prev.text].length < 4) return null;
  const lastText = last.tokens.join('').trim();
  const core = lastText.replace(TRAIL_PUNCT, '');
  if ([...core].length !== 1 || !CJK_SINGLE.test(core)) return null;
  if (/^\s+$/.test(last.tokens[0] ?? '')) return null;
  const tail = prev.tokens.at(-1);
  if (CJK_SHORT_WORD.test(tail)) {
    const nextPrevRaw = prev.tokens.slice(0, -1).join('');
    const prevTrim = trimMode === 'both' ? nextPrevRaw.trim() : nextPrevRaw.trimEnd();
    if ([...prevTrim].length < 2) return null;
    if (NO_LINE_END.test([...prevTrim].at(-1) ?? '')) return null;
    const nextLastRaw = [tail, ...last.tokens].join('');
    const lastTrim = trimMode === 'both' ? nextLastRaw.trim() : nextLastRaw.trimEnd();
    return { prevTrim, lastTrim };
  }
  if (CJK_LONG_WORD.test(tail)) {
    const chars = [...tail];
    const borrowed = chars.pop();
    const nextPrevRaw = [...prev.tokens.slice(0, -1), chars.join('')].join('');
    const prevTrim = trimMode === 'both' ? nextPrevRaw.trim() : nextPrevRaw.trimEnd();
    if ([...prevTrim].length < 2) return null;
    if (NO_LINE_END.test([...prevTrim].at(-1) ?? '')) return null;
    const nextLastRaw = [borrowed, ...last.tokens].join('');
    const lastTrim = trimMode === 'both' ? nextLastRaw.trim() : nextLastRaw.trimEnd();
    return { prevTrim, lastTrim };
  }
  return null;
}

export function wrapCjkSync(
  text,
  width,
  measure,
  {
    wordSegment = true,
    allowHyphenBreak = false,
    preserveLineCount = false,
    overflowError = 'CAPACITY: 长词超过节点可用宽度，不能裁切',
    trimMode = 'end',
  } = {},
) {
  if (wordSegment && preserveLineCount && zhSegmenter) {
    const wordLines = wrapCjkSync(text, width, measure, {
      wordSegment: true,
      allowHyphenBreak,
      preserveLineCount: false,
      overflowError,
      trimMode,
    });
    if (wordLines.length <= 1) return wordLines;
    const charLines = wrapCjkSync(text, width, measure, {
      wordSegment: false,
      allowHyphenBreak,
      preserveLineCount: false,
      overflowError,
      trimMode,
    });
    return wordLines.length <= charLines.length ? wordLines : charLines;
  }
  const tokOpts = { wordSegment, allowHyphenBreak };
  const merged = tokenizeCjk(text, tokOpts);
  const tokens = [];
  for (const tok of merged) {
    tokens.push(...splitOverwideSync(tok, width, measure, tokOpts));
  }
  const rows = [];
  let curTokens = [];
  let curStr = '';
  let nextSeparated = false;
  for (const tok of tokens) {
    const isSpace = /^\s+$/.test(tok);
    if (!isSpace && measure(tok) > width + 0.01) throw Error(overflowError);
    if (curStr && measure(curStr + tok) > width + 0.01) {
      const trimmed = trimMode === 'both' ? curStr.trim() : curStr.trimEnd();
      const trailingSpace = curTokens.length > 0 && /^\s+$/.test(curTokens.at(-1));
      rows.push({
        tokens: trailingSpace ? curTokens.slice(0, -1) : curTokens,
        text: trimmed,
        separatedBySpace: nextSeparated,
      });
      if (isSpace) {
        curTokens = [];
        curStr = '';
        nextSeparated = true;
        continue;
      }
      curTokens = [tok];
      curStr = tok;
      nextSeparated = trailingSpace;
    } else {
      curTokens.push(tok);
      curStr += tok;
    }
  }
  if (curStr) {
    const trimmed = trimMode === 'both' ? curStr.trim() : curStr.trimEnd();
    if (trimmed) {
      rows.push({ tokens: curTokens, text: trimmed, separatedBySpace: nextSeparated });
    }
  }
  if (rows.length >= 2) {
    const last = rows.at(-1);
    const prev = rows.at(-2);
    const adj = computeWidowAdjustment(prev, last, trimMode);
    if (adj && measure(adj.lastTrim) <= width + 0.01) {
      prev.text = adj.prevTrim;
      last.text = adj.lastTrim;
    }
  }
  return rows.map((r) => r.text);
}

export async function wrapCjkAsync(
  text,
  width,
  measure,
  {
    wordSegment = true,
    allowHyphenBreak = false,
    preserveLineCount = false,
    overflowError = 'PPT_CAPACITY: 单词宽于可读区域',
    trimMode = 'end',
  } = {},
) {
  if (wordSegment && preserveLineCount && zhSegmenter) {
    const wordLines = await wrapCjkAsync(text, width, measure, {
      wordSegment: true,
      allowHyphenBreak,
      preserveLineCount: false,
      overflowError,
      trimMode,
    });
    if (wordLines.length <= 1) return wordLines;
    const charLines = await wrapCjkAsync(text, width, measure, {
      wordSegment: false,
      allowHyphenBreak,
      preserveLineCount: false,
      overflowError,
      trimMode,
    });
    return wordLines.length <= charLines.length ? wordLines : charLines;
  }
  const tokOpts = { wordSegment, allowHyphenBreak };
  const merged = tokenizeCjk(text, tokOpts);
  const tokens = [];
  for (const tok of merged) {
    tokens.push(...(await splitOverwideAsync(tok, width, measure, tokOpts)));
  }
  const rows = [];
  let curTokens = [];
  let curStr = '';
  let nextSeparated = false;
  for (const tok of tokens) {
    const isSpace = /^\s+$/.test(tok);
    if (!isSpace && (await measure(tok)) > width + 0.01) throw Error(overflowError + '：' + tok);
    if (curStr && (await measure(curStr + tok)) > width + 0.01) {
      const trimmed = trimMode === 'both' ? curStr.trim() : curStr.trimEnd();
      const trailingSpace = curTokens.length > 0 && /^\s+$/.test(curTokens.at(-1));
      rows.push({
        tokens: trailingSpace ? curTokens.slice(0, -1) : curTokens,
        text: trimmed,
        separatedBySpace: nextSeparated,
      });
      if (isSpace) {
        curTokens = [];
        curStr = '';
        nextSeparated = true;
        continue;
      }
      curTokens = [tok];
      curStr = tok;
      nextSeparated = trailingSpace;
    } else {
      curTokens.push(tok);
      curStr += tok;
    }
  }
  if (curStr) {
    const trimmed = trimMode === 'both' ? curStr.trim() : curStr.trimEnd();
    if (trimmed) {
      rows.push({ tokens: curTokens, text: trimmed, separatedBySpace: nextSeparated });
    }
  }
  if (rows.length >= 2) {
    const last = rows.at(-1);
    const prev = rows.at(-2);
    const adj = computeWidowAdjustment(prev, last, trimMode);
    if (adj && (await measure(adj.lastTrim)) <= width + 0.01) {
      prev.text = adj.prevTrim;
      last.text = adj.lastTrim;
    }
  }
  return rows.map((r) => r.text);
}
