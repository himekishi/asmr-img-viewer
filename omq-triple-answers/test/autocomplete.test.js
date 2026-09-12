// ROLE: Lock autocomplete filtering and navigation regressions.
import assert from 'node:assert/strict';
import test from 'node:test';
import { filterAnswers, moveSelection, shouldSubmitOfficial } from '../src/features/answer-inputs.js';

test('preserves raw leading whitespace in searches', () => {
  assert.deepEqual(filterAnswers(['a', 'alpha', '  alpha'], '  a'), ['  alpha']);
});

test('promotes exact matches and limits results', () => {
  assert.deepEqual(filterAnswers(['alphabet', 'Alpha', 'al', 'alpine', 'alto', 'alter', 'always'], 'alpha'), ['Alpha', 'alphabet']);
});

test('wraps upward to the final option', () => {
  assert.equal(moveSelection(-1, 5, -1), 4);
  assert.equal(moveSelection(0, 5, -1), 4);
});

test('wraps downward to the first option', () => {
  assert.equal(moveSelection(4, 5, 1), 0);
  assert.equal(moveSelection(-1, 5, 1), 0);
});

test('counts spaces as entered answers for submit-after-all', () => {
  const guesses = { ARTIST: ' ', TITLE: 'Title', CREATOR: ' ' };
  assert.equal(shouldSubmitOfficial('CREATOR', 'TITLE', guesses, true), true);
  assert.equal(shouldSubmitOfficial('CREATOR', 'TITLE', guesses, false), false);
  assert.equal(shouldSubmitOfficial('TITLE', 'TITLE', guesses, false), true);
});
