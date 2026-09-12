// ROLE: Verify deterministic round finalization and score reset boundaries.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createSession } from '../src/features/session.js';

const me = { id: 7, username: 'player' };
const answer = { artist: 'Artist', title: 'Title', creator: 'Mapper' };
const leaderboard = { player: { correct: true, aliasCorrect: false, totalGuess: 5, totalPoints: 125.21 } };

function startedSession() {
  const session = createSession();
  session.startGame({ gameId: 'room', officialKind: 'TITLE', me });
  session.startRound(1);
  session.setGuess('ARTIST', 'artist');
  session.setGuess('TITLE', 'Title');
  session.setGuess('CREATOR', 'wrong');
  return session;
}

test('finalizes identically for reveal event order', () => {
  const orders = [
    ['answer', 'leaderboard', 'players'],
    ['answer', 'players', 'leaderboard'],
    ['leaderboard', 'answer', 'players'],
    ['leaderboard', 'players', 'answer'],
    ['players', 'answer', 'leaderboard'],
    ['players', 'leaderboard', 'answer']
  ];
  for (const order of orders) {
    const session = startedSession();
    let payload = null;
    for (const event of order) {
      if (event === 'answer') session.setAnswer(answer);
      if (event === 'leaderboard') session.setLeaderboard(leaderboard);
      if (event === 'players') session.setPlayersAnswers({ 7: { answer: 'Title', correct: true, aliasCorrect: false } });
      payload ||= session.finalize(true);
    }
    assert.deepEqual(payload.scores, { artist: 1, title: 5, mapper: 0 });
    assert.deepEqual(payload.results, { ARTIST: 'correct', TITLE: 'correct', CREATOR: 'wrong' });
    assert.equal(session.finalize(true), null);
  }
});

test('does not retain a prior local correct verdict', () => {
  const session = createSession();
  session.startGame({ gameId: 'room', officialKind: 'TITLE', me });
  session.startRound(1);
  session.setGuess('TITLE', 'Title');
  session.setAnswer(answer);
  session.setLeaderboard({ player: { correct: true, aliasCorrect: false, totalGuess: 1 } });
  assert.equal(session.finalize(true).results.TITLE, 'correct');
  session.startRound(2);
  session.setGuess('TITLE', 'gibberish');
  session.setAnswer(answer);
  session.setLeaderboard({ player: { correct: false, aliasCorrect: false, totalGuess: 1 } });
  const payload = session.finalize(true);
  assert.equal(payload.results.TITLE, 'wrong');
  assert.equal(payload.scores.title, 1);
});

test('uses server aliases for color and server totals for official score', () => {
  const session = startedSession();
  session.setGuess('TITLE', 'Alias');
  session.setAnswer(answer);
  session.setLeaderboard({ player: { correct: true, aliasCorrect: true, totalGuess: 4 } });
  const payload = session.finalize(true);
  assert.equal(payload.results.TITLE, 'alias');
  assert.equal(payload.scores.title, 4);
});

test('counts official rounds while triple inputs are disabled', () => {
  const session = startedSession();
  session.setAnswer(answer);
  session.setLeaderboard(leaderboard);
  const payload = session.finalize(false);
  assert.deepEqual(payload.scores, { artist: 0, title: 5, mapper: 0 });
});

test('seeds an in-progress official score using normalized player IDs', () => {
  const session = createSession();
  session.startGame({ gameId: 'room', officialKind: 'TITLE', me });
  session.seedOfficialScore('7', 4);
  assert.deepEqual(session.score(7), { artist: 0, title: 4, mapper: 0 });
});

test('preserves scores between rounds and resets them between games', () => {
  const session = startedSession();
  session.setAnswer(answer);
  session.setLeaderboard(leaderboard);
  session.finalize(true);
  session.startRound(2);
  assert.deepEqual(session.score(me.id), { artist: 1, title: 5, mapper: 0 });
  session.startGame({ gameId: 'room', officialKind: 'TITLE', me });
  assert.deepEqual(session.score(me.id), { artist: 0, title: 0, mapper: 0 });
});

test('accepts one payload per player in the current room and round', () => {
  const session = startedSession();
  const remote = {
    v: 1,
    room: 'room',
    round: 1,
    answers: { ARTIST: 'a', TITLE: 't', CREATOR: 'm' },
    results: { ARTIST: 'wrong', TITLE: 'correct', CREATOR: 'wrong' },
    scores: { artist: 0, title: 2, mapper: 0 }
  };
  assert.equal(session.receivePayload(8, 'other', remote), true);
  assert.equal(session.score(8), null);
  session.setAnswer(answer);
  session.setLeaderboard(leaderboard);
  session.finalize(true);
  assert.deepEqual(session.score(8), remote.scores);
  assert.deepEqual(session.currentPayload('8').scores, remote.scores);
  assert.equal(session.receivePayload('8', 'other', remote), false);
});
