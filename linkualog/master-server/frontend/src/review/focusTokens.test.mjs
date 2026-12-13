import assert from 'node:assert/strict';
import { test } from 'node:test';

import { tokenizeNonSpace } from './focusTokens.js';

test('tokenizeNonSpace keeps CJK note text as a single token for focusPositions', () => {
  const text = 'while keeping the rabbits (野兔) at bay.';

  assert.deepEqual(tokenizeNonSpace(text), [
    'while',
    'keeping',
    'the',
    'rabbits',
    '(',
    '野兔',
    ')',
    'at',
    'bay',
    '.',
  ]);
});

test('tokenizeNonSpace matches keep-sth-at-bay focusPositions after a CJK note', () => {
  const text = 'Mira’s hand-built garden gate has a “quiet” latch, so visitors can walk in and out of the orchard all day long every single weekend while keeping the rabbits (野兔) at bay.';
  const tokens = tokenizeNonSpace(text);

  assert.equal(tokens.length, 41);
  assert.equal(tokens[32], 'keeping');
  assert.equal(tokens[38], 'at');
  assert.equal(tokens[39], 'bay');
});
