// ROLE: Verify GamePage binding, message filtering, STOMP events, submission, and cleanup.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createGameClient } from '../src/omq/game-client.js';

function reactiveMessages() {
  const raw = [];
  return new Proxy(raw, {
    get(target, key, receiver) {
      if (key === 'push' && !Object.hasOwn(target, key)) return (...items) => target.push(...items);
      return Reflect.get(target, key, receiver);
    }
  });
}

function fixture() {
  const callbacks = new Map();
  const stopped = [];
  const stomp = {
    connected: true,
    subscribe(destination, callback) {
      callbacks.set(destination, callback);
      return { unsubscribe: () => stopped.push(destination) };
    }
  };
  const page = {
    $options: { name: 'GamePage' },
    $watch(source) {
      return () => stopped.push(source);
    },
    gameId: 'room',
    game: { guessMode: 'TITLE', questionIndex: 1 },
    messages: reactiveMessages(),
    isGuessing: true,
    answerInput: '',
    autocompleteOptions: ['old'],
    selectedOptionIndex: 2,
    webSocketService: { stompClient: stomp },
    sendChatMessage() {},
    submitAnswer() {
      this.submissions = (this.submissions || 0) + 1;
    }
  };
  globalThis.location = { pathname: '/gamepage/room/false' };
  globalThis.unsafeWindow = {
    document: {
      querySelector: () => ({ __vueParentComponent: { type: { name: 'GamePage' }, proxy: page } })
    },
    console
  };
  return { callbacks, page, stomp, stopped };
}

test('binds once and filters reactive messages without recursion', () => {
  const { page, stopped } = fixture();
  const client = createGameClient();
  client.setMessageFilter(message => message.content !== 'payload');
  assert.equal(client.attach(), true);
  assert.equal(client.attach(), true);
  page.messages.push({ content: 'payload' }, { content: 'hello' });
  assert.equal(page.messages.length, 1);
  assert.equal(page.messages[0].content, 'hello');
  client.detach();
  assert.equal(stopped.length, 6);
  assert.equal(Object.hasOwn(page.messages, 'push'), false);
});

test('waits until OMQ finishes loading before binding', () => {
  const { page } = fixture();
  const client = createGameClient();
  page.isLoading = true;
  assert.equal(client.attach(), false);
  assert.equal(Object.hasOwn(page.messages, 'push'), false);
  page.isLoading = false;
  assert.equal(client.attach(), true);
});

test('emits current STOMP leaderboard frames', async () => {
  const { callbacks } = fixture();
  const client = createGameClient();
  const leaderboards = [];
  client.on('leaderboard', value => leaderboards.push(value));
  client.attach();
  callbacks.get('/room/room/system/gameleaderboard')({ body: JSON.stringify({ player: { correct: false, totalGuess: 1 } }) });
  await new Promise(resolve => queueMicrotask(resolve));
  assert.equal(leaderboards[0].player.correct, false);
});

test('submits through GamePage and clears native autocomplete state', () => {
  const { page } = fixture();
  const client = createGameClient();
  client.attach();
  assert.equal(client.submitAnswer(' '), true);
  assert.equal(page.answerInput, ' ');
  assert.deepEqual(page.autocompleteOptions, []);
  assert.equal(page.selectedOptionIndex, -1);
  assert.equal(page.submissions, 1);
});

test('detaches stale integration after a disconnect', () => {
  const { page, stomp, stopped } = fixture();
  const client = createGameClient();
  client.attach();
  stomp.connected = false;
  assert.equal(client.attach(), false);
  assert.equal(stopped.length, 6);
  assert.equal(Object.hasOwn(page.messages, 'push'), false);
});
