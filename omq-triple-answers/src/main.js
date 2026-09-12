// ROLE: Compose OMQ integration, session state, inputs, payloads, settings, and displays.
import { elements } from './core/elements.js';
import { log } from './core/logger.js';
import { router } from './core/router.js';
import { settings } from './core/settings.js';
import { createAnswerInputs } from './features/answer-inputs.js';
import { createPayloadChannel } from './features/payload-channel.js';
import { createPlayerDisplay } from './features/player-display.js';
import { createSession } from './features/session.js';
import { createSettingsUI } from './features/settings-ui.js';
import { createGameClient } from './omq/game-client.js';
import { installStyles } from './styles.js';

const client = createGameClient();
const session = createSession();
const inputs = createAnswerInputs(client, session, settings, log);
const display = createPlayerDisplay(client, session, elements);
const payloads = createPayloadChannel(client, session, settings, log);
let answer = null;

function finalizeRound() {
  const payload = session.finalize(settings.get('enabled'));
  if (!payload) return;
  inputs.reveal(answer, payload.results);
  if (settings.get('enabled')) payloads.send(payload);
  display.render();
}

client.on('attached', () => {
  const page = client.page();
  session.clear();
  inputs.mount();
  inputs.setPhase(page.isGuessing);
  if (page.isPlaying || Number(page.game.questionIndex) > 0) {
    session.startGame({ gameId: page.gameId, officialKind: page.game.guessMode, me: page.me });
    const player = page.players.find(value => String(value.id) === String(page.me.id));
    session.seedOfficialScore(page.me.id, player?.totalGuess);
    session.startRound(page.game.questionIndex);
    if (page.currentBeatmap && !page.isGuessing) {
      answer = page.currentBeatmap;
      session.setAnswer(answer);
    }
  }
});
client.on('detached', () => {
  inputs.destroy();
  session.clear();
});
client.on('status', status => {
  const page = client.page();
  if (status === 'gameStart') {
    answer = null;
    session.startGame({ gameId: page.gameId, officialKind: page.game.guessMode, me: page.me });
    session.startRound(page.game.questionIndex);
    inputs.destroy();
    inputs.mount();
    inputs.reset();
  }
  if (status === 'gameEnd') {
    session.endGame();
    inputs.setPhase(false);
  }
});
client.on('progress', () => {
  answer = null;
  session.startRound(client.page().game.questionIndex);
  inputs.reset();
});
client.on('leaderboard', leaderboard => {
  inputs.setPhase(false);
  session.setLeaderboard(leaderboard);
  finalizeRound();
});
client.on('answer', value => {
  answer = value;
  session.setAnswer(value);
  finalizeRound();
});
client.on('players-answers', value => session.setPlayersAnswers(value));
client.on('time', value => {
  if (value === 0 && settings.get('enabled')) inputs.submitAtTimeout();
});
session.onChange(() => {
  display.render();
  elements.scan();
});
settings.onChange((key, value) => {
  log('setting-changed', { key, value });
  if (key === 'enabled') inputs.setEnabled(value);
});

installStyles();
elements.init();
createSettingsUI(elements, settings);
router.init();
router.onNavigate(path => {
  if (!path.startsWith('/gamepage/')) {
    client.detach();
    return;
  }
  client.attach();
});
setInterval(() => client.attach(), 250);
