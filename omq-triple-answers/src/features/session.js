// ROLE: Reduce OMQ lifecycle events into deterministic round answers and split scores.
import { exactMatch, fieldKinds, fields } from './fields.js';

const emptyScores = () => ({ artist: 0, title: 0, mapper: 0 });

function resultFor(value, answer) {
  if (!value) return 'empty';
  return exactMatch(value, answer) ? 'correct' : 'wrong';
}

export function createSession() {
  const listeners = new Set();
  const scores = new Map();
  const remoteRounds = new Map();
  let game = null;
  let round = null;

  function emit(type, value) {
    listeners.forEach(listener => listener(type, value));
  }

  function ensureScore(userId) {
    const key = String(userId);
    if (!scores.has(key)) scores.set(key, emptyScores());
    return scores.get(key);
  }

  function acceptPayload(userId, username, payload) {
    const key = String(userId);
    if (remoteRounds.has(key)) return false;
    remoteRounds.set(key, { username, ...payload });
    scores.set(key, { ...payload.scores });
    emit('payload', { userId: key, payload });
    return true;
  }

  return {
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    clear() {
      game = null;
      round = null;
      scores.clear();
      remoteRounds.clear();
      emit('cleared', this.snapshot());
    },

    startGame({ gameId, officialKind, me }) {
      game = { gameId, officialKind, me };
      round = null;
      scores.clear();
      remoteRounds.clear();
      ensureScore(me.id);
      emit('game-start', this.snapshot());
    },

    endGame() {
      emit('game-end', this.snapshot());
    },

    seedOfficialScore(userId, totalGuess) {
      if (!game) return;
      ensureScore(userId)[fields[game.officialKind].scoreKey] = Number(totalGuess || 0);
      emit('score-seeded', this.snapshot());
    },

    startRound(number) {
      round = { number, guesses: Object.fromEntries(fieldKinds.map(kind => [kind, ''])), answer: null, leaderboard: null, playersAnswers: null, pendingPayloads: new Map(), finalized: false };
      remoteRounds.clear();
      emit('round-start', this.snapshot());
    },

    setGuess(kind, value) {
      if (round && fieldKinds.includes(kind)) round.guesses[kind] = value;
    },

    setAnswer(answer) {
      if (round) round.answer = answer;
    },

    setLeaderboard(leaderboard) {
      if (round) round.leaderboard = leaderboard;
    },

    setPlayersAnswers(playersAnswers) {
      if (round) round.playersAnswers = playersAnswers;
    },

    finalize(enabled) {
      if (!game || !round || round.finalized || !round.answer || !round.leaderboard) return null;
      const official = round.leaderboard[game.me.username];
      if (!official) return null;
      round.finalized = true;
      const localScores = ensureScore(game.me.id);
      localScores[fields[game.officialKind].scoreKey] = official.totalGuess;
      const results = {};
      for (const kind of fieldKinds) {
        const value = round.guesses[kind];
        if (kind === game.officialKind) {
          results[kind] = official.aliasCorrect ? 'alias' : resultFor(value, round.answer[fields[kind].answerKey]);
        } else {
          results[kind] = enabled ? resultFor(value, round.answer[fields[kind].answerKey]) : 'empty';
          if (results[kind] === 'correct') localScores[fields[kind].scoreKey] += 1;
        }
      }
      const payload = {
        v: 1,
        room: game.gameId,
        round: round.number,
        answers: { ...round.guesses },
        results,
        scores: { ...localScores }
      };
      emit('round-finalized', payload);
      round.pendingPayloads.forEach((value, userId) => acceptPayload(userId, value.username, value.payload));
      round.pendingPayloads.clear();
      return payload;
    },

    receivePayload(userId, username, payload) {
      if (!game || payload.room !== game.gameId || payload.round !== round?.number) return false;
      if (!round.finalized) {
        round.pendingPayloads.set(String(userId), { username, payload });
        return true;
      }
      return acceptPayload(userId, username, payload);
    },

    currentPayload(userId) {
      return remoteRounds.get(String(userId)) || null;
    },

    score(userId) {
      const value = scores.get(String(userId));
      return value ? { ...value } : null;
    },

    guesses() {
      return round ? { ...round.guesses } : null;
    },

    snapshot() {
      return {
        game: game ? { ...game } : null,
        round: round ? { number: round.number, finalized: round.finalized } : null,
        scores: new Map([...scores].map(([key, value]) => [key, { ...value }]))
      };
    }
  };
}
