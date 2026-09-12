// ROLE: Render current triple answers and split counts on OMQ player views.
import { fieldKinds, fields } from './fields.js';

export function createPlayerDisplay(client, session, elements) {
  function playerByName(name) {
    return client.page()?.players.find(player => player.username === name);
  }

  function updateCount(element, player) {
    if (!element) return;
    const score = player && session.score(player.id);
    let split = element.parentElement.querySelector('[data-omq-triple-answers-score]');
    if (!score) {
      element.hidden = false;
      split?.remove();
      return;
    }
    if (!split) {
      split = document.createElement('span');
      split.className = element.className;
      split.dataset.omqTripleAnswersScore = 'true';
      element.after(split);
    }
    element.hidden = true;
    split.textContent = `(${score.artist}/${score.title}/${score.mapper})`;
  }

  function renderCard(card) {
    const name = card.querySelector('.player-username, .player-username-compact')?.textContent.trim();
    const player = playerByName(name);
    updateCount(card.querySelector('.player-totalguess'), player);
    card.querySelector('[data-omq-triple-answers-results]')?.remove();
    const payload = player && session.currentPayload(player.id);
    if (!payload) return;
    const results = document.createElement('div');
    results.dataset.omqTripleAnswersResults = 'true';
    fieldKinds.forEach(kind => {
      const result = document.createElement('div');
      result.dataset.omqTripleAnswersResult = payload.results[kind];
      // result.textContent = `${fields[kind].label}: ${payload.answers[kind] || '—'}`;
      result.textContent = `${payload.answers[kind] || '-'}`;
      results.append(result);
    });
    card.append(results);
  }

  function renderLeaderboard(row) {
    const name = row.querySelector('.leaderboard-player-name')?.textContent.trim();
    updateCount(row.querySelector('.leaderboard-player-totalguess'), playerByName(name));
  }

  elements.register('.player-box, .player-box-compact', renderCard);
  elements.register('.leaderboard-player-info', renderLeaderboard);

  return {
    render() {
      document.querySelectorAll('.player-box, .player-box-compact').forEach(renderCard);
      document.querySelectorAll('.leaderboard-player-info').forEach(renderLeaderboard);
    }
  };
}
