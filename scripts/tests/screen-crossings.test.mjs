import assert from 'node:assert/strict';
import test from 'node:test';
import { screenCandidates } from '../screen-render.mjs';

test('explicit crossing policy applies to every candidate and preserves the source', () => {
  const source = { type: 'er', composition: {} };
  for (const policy of ['bridge', 'reject']) {
    const candidates = screenCandidates(source, 1920, { crossings: policy });
    assert.ok(candidates.length > 0);
    assert.ok(candidates.every(candidate => candidate.composition.crossings === policy));
    assert.deepEqual(source.composition, {});
  }
  assert.ok(screenCandidates(source, 1920).every(candidate => candidate.composition.crossings === undefined));
});

test('a drawing request must agree with any crossing policy the author supplied', () => {
  for (const policy of ['reject', 'bridge']) {
    const source = { type: 'er', composition: { crossings: policy } };
    const conflict = policy === 'reject' ? 'bridge' : 'reject';
    assert.throws(() => screenCandidates(source, 1920, { crossings: conflict }), /CROSSINGS_POLICY/);
    assert.ok(screenCandidates(source, 1920, { crossings: policy }).every(candidate => candidate.composition.crossings === policy));
  }
  assert.throws(() => screenCandidates({ type: 'er' }, 1920, { crossings: 'auto' }), /CROSSINGS_POLICY/);
});
