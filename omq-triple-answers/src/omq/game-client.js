// ROLE: Bridge the userscript to OMQ's live GamePage and STOMP lifecycle.
import { log } from '../core/logger.js';

const gamePath = /^\/gamepage\/[^/]+\/[^/]+/;

function gamePageProxy() {
  const root = unsafeWindow.document.querySelector('.game-page');
  let instance = root?.__vueParentComponent;
  while (instance && instance.type?.name !== 'GamePage') instance = instance.parent;
  const page = instance?.proxy;
  return page?.$options?.name === 'GamePage' && Array.isArray(page.messages) ? page : null;
}

export function createGameClient() {
  const listeners = new Map();
  let page = null;
  let stomp = null;
  let subscriptions = [];
  let restoreMessages = null;
  let stopTimeWatch = null;
  let messageFilter = () => true;

  function emit(type, body) {
    log(type, body);
    listeners.get(type)?.forEach(listener => listener(body));
  }

  function subscribe(type, destination, parse = JSON.parse) {
    subscriptions.push(stomp.subscribe(`/room/${page.gameId}/${destination}`, frame => {
      const body = parse(frame.body);
      queueMicrotask(() => emit(type, body));
    }));
  }

  function patchMessages() {
    const messages = page.messages;
    const descriptor = Object.getOwnPropertyDescriptor(messages, 'push');
    const filtered = (...items) => Array.prototype.push.apply(messages, items.filter(messageFilter));
    Object.defineProperty(messages, 'push', { configurable: true, writable: true, value: filtered });
    restoreMessages = () => {
      if (messages.push !== filtered) return;
      if (descriptor) Object.defineProperty(messages, 'push', descriptor);
      else delete messages.push;
    };
  }

  function bind(candidate) {
    page = candidate;
    stomp = page.webSocketService.stompClient;
    patchMessages();
    subscribe('status', 'system/gamestatus', value => value);
    subscribe('progress', 'system/gameprogress');
    subscribe('leaderboard', 'system/gameleaderboard');
    subscribe('answer', 'system/answer');
    subscribe('players-answers', 'system/playersAnswers');
    stopTimeWatch = page.$watch('timeLeft', value => emit('time', value), { flush: 'sync' });
    emit('attached', { gameId: page.gameId });
  }

  return {
    on(type, listener) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(listener);
      return () => listeners.get(type)?.delete(listener);
    },

    attach() {
      if (!gamePath.test(location.pathname)) return false;
      const candidate = gamePageProxy();
      const client = candidate?.webSocketService?.stompClient;
      if (!candidate || !client?.connected) {
        if (page) this.detach();
        return false;
      }
      if (page === candidate && stomp === client) return true;
      if (candidate.isLoading || !candidate.game) return false;
      this.detach();
      try {
        bind(candidate);
        return true;
      } catch (error) {
        log('attach-failed', error);
        this.detach();
        return false;
      }
    },

    detach() {
      subscriptions.forEach(subscription => {
        try { subscription.unsubscribe(); } catch {}
      });
      subscriptions = [];
      stopTimeWatch?.();
      stopTimeWatch = null;
      restoreMessages?.();
      restoreMessages = null;
      if (page) emit('detached', { gameId: page.gameId });
      page = null;
      stomp = null;
    },

    setMessageFilter(filter) {
      messageFilter = filter;
    },

    sendChat(content) {
      page?.sendChatMessage(content);
    },

    submitAnswer(value) {
      if (!page?.isGuessing || !value) return false;
      page.answerInput = value;
      page.autocompleteOptions = [];
      page.selectedOptionIndex = -1;
      page.submitAnswer();
      return true;
    },

    page() {
      return page;
    }
  };
}
