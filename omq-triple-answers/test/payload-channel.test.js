// ROLE: Verify payload encoding, validation, and raw-answer preservation.
import assert from 'node:assert/strict';
import test from 'node:test';
import { decodePayload, encodePayload } from '../src/features/payload-channel.js';

const payload = {
  v: 1,
  room: 'room-id',
  round: 2,
  answers: { ARTIST: ' ', TITLE: '花', CREATOR: ' mapper' },
  results: { ARTIST: 'wrong', TITLE: 'correct', CREATOR: 'wrong' },
  scores: { artist: 1, title: 3, mapper: 2 }
};

test('round trips unicode and whitespace', () => {
  assert.deepEqual(decodePayload(encodePayload(payload)), payload);
});

test('rejects malformed and unsupported payloads', () => {
  assert.equal(decodePayload('normal chat'), null);
  assert.equal(decodePayload(encodePayload({ ...payload, v: 2 })), null);
  assert.equal(decodePayload(encodePayload({ ...payload, scores: { artist: 1 } })), null);
});
