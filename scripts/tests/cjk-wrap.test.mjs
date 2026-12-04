import test from 'node:test';
import assert from 'node:assert/strict';
import { tokenizeCjk, wrapCjkSync, wrapCjkAsync, maxTokenWidth } from '../cjk-wrap.mjs';
import { emphasizedLines } from '../visual-parts.mjs';

const approxMeasure = (size = 12) => (s) =>
  [...String(s)].reduce((sum, c) => sum + (/[\x00-\x7f]/.test(c) ? 0.55 : 1), 0) * size;

test('leading CJK punctuation never starts a wrapped line', () => {
  const measure = approxMeasure(12);
  const samples = [
    '系统在完成校验后，立即写入账本；并通知下游服务。',
    '包含多个步骤（审核、签章、归档），最终进入完成态。',
    '注意：请确认「订单号」与「客户号」一致！',
    '规则如下：A、B、C、D，均需通过校验。',
  ];
  for (const text of samples) {
    for (const width of [60, 72, 84, 96, 108, 120]) {
      const lines = wrapCjkSync(text, width, measure);
      assert.ok(lines.length >= 1);
      for (const line of lines) {
        assert.doesNotMatch(line, /^[，。；：、·,.!?:;》»）”’\]】）}！？…—]/u, `leading punctuation in "${line}"`);
      }
      assert.equal(lines.join('').replace(/\s+/g, ''), text.replace(/\s+/g, ''));
    }
  }
});

test('opening CJK brackets never dangle alone at line end', () => {
  const measure = approxMeasure(12);
  const text = '校验失败时触发（人工复核）并记录《异常日志》';
  for (const width of [72, 84, 96, 108]) {
    const lines = wrapCjkSync(text, width, measure);
    for (let i = 0; i < lines.length - 1; i++) {
      assert.doesNotMatch(lines[i], /[《«（“‘\[【（{]$/u, `trailing open bracket in "${lines[i]}"`);
    }
  }
});

test('consecutive opening brackets stay attached to the following word', () => {
  const tokens = tokenizeCjk('进入（《规范》）检查');
  assert.ok(tokens.some((t) => t.startsWith('（《规')), `expected merged opening brackets, got ${JSON.stringify(tokens)}`);
});

test('widow-character balancing avoids dangling single CJK character without breaking width', () => {
  const measure = approxMeasure(12);
  // 8 chars at 12px = 96px; width 84px fits 7 chars on line 1 + 1 widow char on line 2
  const text = '订单提交后完成审核';
  const lines = wrapCjkSync(text, 96, measure);
  assert.equal(lines.length, 2);
  assert.ok([...lines[1]].length >= 2, `expected balanced second line, got ${JSON.stringify(lines)}`);
  for (const line of lines) {
    assert.ok(measure(line) <= 96.01, `line "${line}" exceeds width`);
  }
  assert.equal(lines.join(''), text);
});

test('emphasizedLines stays 100% compatible with wrapped text containing spaces', () => {
  const measure = approxMeasure(12);
  const text = '核心链路 API Gateway 校验通过后，写入订单主表并触发风控。';
  const lines = wrapCjkSync(text, 120, measure);
  const rendered = emphasizedLines(text, lines, ['API Gateway', '风控'], '#FF6B00');
  assert.equal(rendered.length, lines.length);
  const plain = rendered.join('').replace(/<[^>]+>/g, '');
  assert.equal(plain.replace(/\s+/g, ''), text.replace(/\s+/g, ''));
  assert.ok(rendered.join('').includes('#FF6B00'));
});

test('wrapCjkAsync matches wrapCjkSync for identical width metrics', async () => {
  const syncMeasure = approxMeasure(12);
  const asyncMeasure = async (s) => syncMeasure(s);
  const text = '完成资金核对后，自动触发（清算与对账）流程。';
  const a = wrapCjkSync(text, 96, syncMeasure);
  const b = await wrapCjkAsync(text, 96, asyncMeasure);
  assert.deepEqual(b, a);
});

test('overwide composite token falls back safely without throwing if individual parts fit', () => {
  const measure = approxMeasure(12);
  const text = '短词（测试）';
  const lines = wrapCjkSync(text, 48, measure);
  assert.equal(lines.join(''), text);
});

test('space-preceded middle dot stays attached to preceding token', () => {
  const measure = approxMeasure(12);
  const text = '订单记录读写 · PostgreSQL/TLS · 5432';
  const tokens = tokenizeCjk(text);
  assert.ok(tokens.includes('PostgreSQL/TLS ·'), `expected middle dot merged, got ${JSON.stringify(tokens)}`);
  const limit = Math.max(80, ...tokens.map(measure));
  const lines = wrapCjkSync(text, limit, measure);
  for (const line of lines) {
    assert.doesNotMatch(line, /^·/u, `middle dot started line: "${line}"`);
  }
});

test('guillemet stereotype stays intact when width allows and never strands « or »', () => {
  const measure = approxMeasure(12);
  const text = '交付必须完成双方交接 · «include»';
  const normal = wrapCjkSync(text, 80, measure);
  assert.ok(normal.some((l) => l.includes('«include»')), `expected intact «include» in ${JSON.stringify(normal)}`);
  // Tight corridor narrower than «include» (70.2px) splits internally without dangling « or »
  const tight = wrapCjkSync(text, 56, measure);
  for (let i = 0; i < tight.length; i++) {
    assert.doesNotMatch(tight[i], /^[·»]/u, `closing guillemet or dot stranded at line start: "${tight[i]}"`);
    if (i < tight.length - 1) {
      assert.doesNotMatch(tight[i], /[《«（“‘\[【（{]$/u, `opening guillemet stranded at line end: "${tight[i]}"`);
    }
  }
  assert.equal(tight.join('').replace(/\s+/g, ''), text.replace(/\s+/g, ''));
});

test('leading-dot ASCII domain suffix stays attached to preceding CJK character', () => {
  const measure = approxMeasure(12);
  const text = '所有.example.test地址均为示例，不得视作真实域名。';
  for (const width of [120, 140, 160, 180]) {
    const lines = wrapCjkSync(text, width, measure);
    for (let i = 1; i < lines.length; i++) {
      assert.doesNotMatch(lines[i], /^[.,:;!?]/u, `leading dot at width=${width}: "${lines[i]}"`);
    }
    assert.equal(lines.join('').replace(/\s+/g, ''), text.replace(/\s+/g, ''));
  }
});

test('empty and whitespace-only strings wrap safely and identically in sync and async', async () => {
  const measure = approxMeasure(12);
  const asyncMeasure = async (s) => measure(s);
  assert.deepEqual(wrapCjkSync('', 80, measure), []);
  assert.deepEqual(await wrapCjkAsync('', 80, asyncMeasure), []);
  assert.deepEqual(wrapCjkSync('   ', 80, measure), []);
  assert.deepEqual(await wrapCjkAsync('   ', 80, asyncMeasure), []);
  assert.deepEqual(wrapCjkSync('   ', 80, measure, { trimMode: 'both' }), []);
  assert.deepEqual(await wrapCjkAsync('   ', 80, asyncMeasure, { trimMode: 'both' }), []);
});

test('Chinese word-boundary wrapping avoids splitting common 2-char words', async () => {
  const measure = approxMeasure(12);
  const asyncMeasure = async (s) => measure(s);

  const a = wrapCjkSync('交付必须完成双方交接', 60, measure);
  assert.deepEqual(a, ['交付必须', '完成双方', '交接']);
  assert.deepEqual(await wrapCjkAsync('交付必须完成双方交接', 60, asyncMeasure), a);

  const b = wrapCjkSync('目标实体正在由其他任务处理，一分钟后重试', 108, measure);
  assert.ok(b.every((line) => !/^[，。；：、]/.test(line)));
  assert.ok(b.some((line) => line.includes('重试')), `expected intact 重试 in ${JSON.stringify(b)}`);
  assert.ok(!b.some((line) => line.endsWith('处')), `unexpected split of 处理 in ${JSON.stringify(b)}`);
  assert.deepEqual(await wrapCjkAsync('目标实体正在由其他任务处理，一分钟后重试', 108, asyncMeasure), b);

  // Explicit wordSegment: false remains supported
  const charMode = wrapCjkSync('交付必须完成双方交接', 60, measure, { wordSegment: false });
  assert.equal(charMode.join(''), '交付必须完成双方交接');
});

test('overwide Chinese word falls back to char-level safely and maxTokenWidth does not bloat narrow slots', () => {
  const measure = approxMeasure(12);
  const text = '不可抗力因素，需人工复核';
  // maxTokenWidth uses char-level atoms, so a 4-char CJK word does not force >= 48px
  const minW = maxTokenWidth(text, measure);
  assert.ok(minW <= 36.1, `expected atom width <= 36px, got ${minW}`);
  const lines = wrapCjkSync(text, 36, measure);
  assert.equal(lines.join(''), text);
  for (let i = 1; i < lines.length; i++) {
    assert.doesNotMatch(lines[i], /^[，。；：、]/u);
  }
  // Truly indivisible overwide ASCII word still throws CAPACITY
  assert.throws(
    () => wrapCjkSync('SupercalifragilisticexpialidociousIdentifier', 60, measure),
    /CAPACITY/,
  );
});

test('allowHyphenBreak splits pure-alpha compound terms and preserves verbatim "word- word" spaces', async () => {
  const measure = approxMeasure(12);
  const asyncMeasure = async (s) => measure(s);

  // Default (allowHyphenBreak: false) keeps hyphenated word intact
  assert.deepEqual(tokenizeCjk('Published-Language'), ['Published-Language']);

  // allowHyphenBreak: true splits pure-alpha compounds
  assert.deepEqual(tokenizeCjk('Published-Language', { allowHyphenBreak: true }), ['Published-', 'Language']);
  assert.deepEqual(tokenizeCjk('Open-Host-Service', { allowHyphenBreak: true }), ['Open-', 'Host-', 'Service']);
  const wrapped = wrapCjkSync('Published-Language', 80, measure, { allowHyphenBreak: true });
  assert.deepEqual(wrapped, ['Published-', 'Language']);
  assert.deepEqual(await wrapCjkAsync('Published-Language', 80, asyncMeasure, { allowHyphenBreak: true }), wrapped);

  // Source text containing "word- word" preserves original space verbatim
  const spaced = wrapCjkSync('word- word', 120, measure, { allowHyphenBreak: true });
  assert.deepEqual(spaced, ['word- word']);
  const spacedWrap = wrapCjkSync('anti- corruption layer', 100, measure, { allowHyphenBreak: true });
  assert.equal(spacedWrap.join(' '), 'anti- corruption layer');

  // Guarded identifiers are NOT broken by allowHyphenBreak
  for (const guarded of ['V-22', 'UTF-8', 'HTTP-2', 'ISO-8601', 'api-gw.example.test', 'order-svc/v1', 'foo--bar', '-flag', 'prefix-']) {
    assert.deepEqual(tokenizeCjk(guarded, { allowHyphenBreak: true }), [guarded], `should not split ${guarded}`);
  }
});

test('preserveLineCount keeps word boundaries when line count is unchanged and prevents tight-box line inflation', async () => {
  const measure = approxMeasure(12);
  const asyncMeasure = async (s) => measure(s);

  // Same line count (3 lines): word boundaries win (no mid-word split of 任务/重试)
  const sameCount = wrapCjkSync('目标实体正在由其他任务处理，一分钟后重试', 108, measure, { preserveLineCount: true });
  assert.ok(sameCount.some((l) => l.includes('重试')));
  assert.ok(!sameCount.some((l) => l.endsWith('处')));
  assert.deepEqual(await wrapCjkAsync('目标实体正在由其他任务处理，一分钟后重试', 108, asyncMeasure, { preserveLineCount: true }), sameCount);

  // Tight box (60px): word-mode would inflate 2 lines -> 3 lines; preserveLineCount holds 2 lines safely
  const tightWord = wrapCjkSync('交付必须完成双方交接', 60, measure, { preserveLineCount: false });
  const tightFit = wrapCjkSync('交付必须完成双方交接', 60, measure, { preserveLineCount: true });
  assert.equal(tightWord.length, 3);
  assert.equal(tightFit.length, 2);
  assert.equal(tightFit.join(''), '交付必须完成双方交接');
  assert.deepEqual(await wrapCjkAsync('交付必须完成双方交接', 60, asyncMeasure, { preserveLineCount: true }), tightFit);
});

test('indivisible composite punctuation atoms throw CAPACITY rather than bypassing NO_LINE_START/NO_LINE_END', () => {
  const measure = approxMeasure(12);
  // Each token is a single indivisible protected atom after pass1/pass2; narrower widths must throw instead of breaking brackets/dots
  assert.throws(() => wrapCjkSync('（测）', 24, measure), /CAPACITY/);
  assert.throws(() => wrapCjkSync('PostgreSQL/TLS ·', 96, measure), /CAPACITY/);
  assert.throws(() => wrapCjkSync('有.example.test', 80, measure), /CAPACITY/);
});
