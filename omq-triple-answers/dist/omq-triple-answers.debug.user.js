// ==UserScript==
// @name        OMQ Triple Answers (Debug)
// @version     1.0.0
// @description Add synchronized artist, title, and mapper answers to OMQ.
// @match       https://osumusicquiz.com/*
// @grant       GM_addStyle
// @grant       GM_getValue
// @grant       GM_setValue
// @grant       unsafeWindow
// @run-at      document-idle
// ==/UserScript==
(() => {
  // src/core/elements.js
  var registrations = /* @__PURE__ */ new Map();
  var scheduled = false;
  function scan() {
    scheduled = false;
    for (const [selector, entries] of registrations) {
      for (const element of document.querySelectorAll(selector)) {
        entries.forEach((entry) => {
          if (entry.seen.has(element)) return;
          if (entry.handler(element) !== false) entry.seen.add(element);
        });
      }
    }
  }
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(scan);
  }
  var elements = {
    init() {
      new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
    },
    register(selector, handler) {
      if (!registrations.has(selector)) registrations.set(selector, /* @__PURE__ */ new Set());
      const entry = { handler, seen: /* @__PURE__ */ new WeakSet() };
      registrations.get(selector).add(entry);
      schedule();
      return () => registrations.get(selector)?.delete(entry);
    },
    scan: schedule
  };

  // src/core/settings.js
  var defaults = {
    enabled: true,
    submitAfterAll: true,
    debug: false
  };
  var listeners = /* @__PURE__ */ new Set();
  function read(key) {
    return GM_getValue(`omq-triple-answers.${key}`, defaults[key]);
  }
  var settings = {
    get(key) {
      return read(key);
    },
    set(key, value) {
      GM_setValue(`omq-triple-answers.${key}`, value);
      listeners.forEach((listener) => listener(key, value));
    },
    snapshot() {
      return Object.fromEntries(Object.keys(defaults).map((key) => [key, read(key)]));
    },
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  };

  // src/core/logger.js
  function log(event, details) {
    if (settings.get("debug")) {
      console.debug(`[omq-triple-answers] ${event}`, details ?? "");
    }
  }

  // src/core/router.js
  var listeners2 = /* @__PURE__ */ new Set();
  var currentPath = location.pathname;
  function dispatch() {
    if (location.pathname === currentPath) return;
    currentPath = location.pathname;
    listeners2.forEach((listener) => listener(currentPath));
  }
  var router = {
    init() {
      for (const method of ["pushState", "replaceState"]) {
        const original = history[method].bind(history);
        history[method] = (...args) => {
          original(...args);
          dispatch();
        };
      }
      window.addEventListener("popstate", dispatch);
    },
    onNavigate(listener) {
      listeners2.add(listener);
      listener(currentPath);
      return () => listeners2.delete(listener);
    }
  };

  // src/features/fields.js
  var fields = {
    ARTIST: { label: "Artist", answerKey: "artist", scoreKey: "artist" },
    TITLE: { label: "Title", answerKey: "title", scoreKey: "title" },
    CREATOR: { label: "Mapper", answerKey: "creator", scoreKey: "mapper" }
  };
  var fieldKinds = Object.keys(fields);
  function exactMatch(value, answer2) {
    return String(value).toLocaleLowerCase() === String(answer2).toLocaleLowerCase();
  }

  // src/features/answer-inputs.js
  function filterAnswers(candidates, query) {
    if (!query) return [];
    const lowered = query.toLocaleLowerCase();
    const exact = candidates.find((value) => value.toLocaleLowerCase() === lowered);
    const matches = candidates.filter((value) => value.toLocaleLowerCase().includes(lowered)).sort((a, b) => a.length - b.length);
    return [exact, ...matches.filter((value) => value !== exact)].filter(Boolean).slice(0, 5);
  }
  function moveSelection(index, length, direction) {
    if (!length) return -1;
    if (direction < 0) return index <= 0 ? length - 1 : index - 1;
    return index >= length - 1 ? 0 : index + 1;
  }
  function shouldSubmitOfficial(kind, officialKind, guesses, submitAfterAll) {
    return submitAfterAll ? fieldKinds.every((field) => guesses?.[field]) : kind === officialKind;
  }
  function createAnswerInputs(client2, session2, settings2, log2) {
    const candidates = /* @__PURE__ */ new Map();
    const controls = /* @__PURE__ */ new Map();
    let root = null;
    let nativeHost = null;
    let officialKind = null;
    let generation = 0;
    function close(control) {
      control.options = [];
      control.index = -1;
      control.dropdown.replaceChildren();
      control.dropdown.hidden = true;
    }
    function renderOptions(kind) {
      const control = controls.get(kind);
      control.options = filterAnswers(candidates.get(kind) || [], control.input.value);
      control.index = -1;
      control.dropdown.replaceChildren(...control.options.map((value, index) => {
        const option = document.createElement("div");
        option.className = "autocomplete-option";
        option.textContent = value;
        option.addEventListener("mousedown", (event) => {
          event.preventDefault();
          select(kind, index);
        });
        return option;
      }));
      control.dropdown.hidden = control.options.length === 0;
    }
    function submitOfficial() {
      const value = session2.guesses()?.[officialKind] || "";
      if (value && client2.submitAnswer(value)) log2("official-submitted", { kind: officialKind });
    }
    function commit(kind) {
      const control = controls.get(kind);
      const value = control.input.value;
      session2.setGuess(kind, value);
      close(control);
      if (value) control.input.classList.add("answerSubmitted");
      const guesses = session2.guesses();
      if (shouldSubmitOfficial(kind, officialKind, guesses, settings2.get("submitAfterAll"))) submitOfficial();
      log2("answer-committed", { kind, hasValue: Boolean(value) });
    }
    function select(kind, index) {
      const control = controls.get(kind);
      const value = control.options[index];
      if (value === void 0) return;
      control.input.value = value;
      session2.setGuess(kind, value);
      commit(kind);
    }
    function onKeydown(kind, event) {
      const control = controls.get(kind);
      if (event.key === "ArrowUp" || event.key === "ArrowDown") {
        if (!control.options.length) return;
        event.preventDefault();
        control.index = moveSelection(control.index, control.options.length, event.key === "ArrowUp" ? -1 : 1);
        [...control.dropdown.children].forEach((option, index2) => option.classList.toggle("selected", index2 === control.index));
        return;
      }
      const gameSettings = client2.page()?.settings || {};
      const submits = gameSettings.submitEnter && event.key === "Enter" || gameSettings.submitRightArrow && event.key === "ArrowRight" || gameSettings.submitTab && event.key === "Tab";
      if (!submits) return;
      const index = control.index >= 0 ? control.index : gameSettings.submitAutoSelect ? 0 : -1;
      if (event.key !== "Tab") event.preventDefault();
      if (index >= 0) select(kind, index);
      else commit(kind);
    }
    function createControl(kind) {
      const wrapper = document.createElement("div");
      const input = document.createElement("input");
      const dropdown = document.createElement("div");
      wrapper.className = "game-guess-field input-icon-wrapper";
      wrapper.dataset.omqTripleAnswersField = kind;
      input.className = "answer-input";
      input.type = "text";
      input.placeholder = `Guess the ${fields[kind].label.toLocaleLowerCase()}!`;
      dropdown.className = "autocomplete-dropdown";
      dropdown.hidden = true;
      const control = { wrapper, input, dropdown, options: [], index: -1 };
      controls.set(kind, control);
      input.addEventListener("input", () => {
        session2.setGuess(kind, input.value);
        input.classList.remove("answerSubmitted", "highlight", "highlight-secondary");
        renderOptions(kind);
      });
      input.addEventListener("focus", () => renderOptions(kind));
      input.addEventListener("blur", () => setTimeout(() => close(control), 0));
      input.addEventListener("keydown", (event) => onKeydown(kind, event));
      wrapper.append(input, dropdown);
      return wrapper;
    }
    async function loadCandidates() {
      const mode = client2.page()?.game?.gameMode;
      const requestGeneration = generation;
      if (!mode) return;
      const values = await Promise.all(fieldKinds.map(async (kind) => {
        const response = await fetch(`/api/possibleAnswers?gamemode=${encodeURIComponent(mode)}&guessmode=${kind}`);
        return [kind, response.ok ? await response.json() : []];
      }));
      if (requestGeneration !== generation) return;
      values.forEach(([kind, options2]) => candidates.set(kind, options2));
      log2("candidates-loaded", { mode });
    }
    return {
      mount() {
        if (root?.isConnected) return;
        const page = client2.page();
        nativeHost = document.querySelector(".input-container > .game-guess-field");
        if (!page || !nativeHost) return;
        officialKind = page.game.guessMode;
        generation += 1;
        root = document.createElement("div");
        root.dataset.omqTripleAnswersInputs = "true";
        fieldKinds.forEach((kind) => root.append(createControl(kind)));
        controls.forEach((control) => control.input.readOnly = !page.isGuessing);
        nativeHost.before(root);
        this.setEnabled(settings2.get("enabled"));
        loadCandidates().catch((error) => log2("candidate-error", error));
      },
      setEnabled(enabled) {
        if (!root || !nativeHost) return;
        const page = client2.page();
        if (page?.isGuessing) {
          if (enabled && page.answerInput) {
            controls.get(officialKind).input.value = page.answerInput;
            session2.setGuess(officialKind, page.answerInput);
          }
          if (!enabled) page.answerInput = controls.get(officialKind).input.value;
        }
        root.hidden = !enabled;
        nativeHost.hidden = enabled;
      },
      setPhase(guessing) {
        controls.forEach((control) => {
          control.input.readOnly = !guessing;
          if (!guessing) close(control);
        });
      },
      reset() {
        controls.forEach((control) => {
          control.input.value = "";
          control.input.readOnly = false;
          control.input.classList.remove("answerSubmitted", "highlight", "highlight-secondary");
          close(control);
        });
      },
      reveal(answer2, results2) {
        controls.forEach((control, kind) => {
          control.input.readOnly = true;
          control.input.value = answer2[fields[kind].answerKey];
          control.input.classList.remove("answerSubmitted", "highlight", "highlight-secondary");
          if (results2[kind] === "correct") control.input.classList.add("highlight");
          else if (results2[kind] === "alias") control.input.classList.add("highlight-secondary");
          else if (results2[kind] === "wrong") control.input.classList.add("answerSubmitted");
          close(control);
        });
      },
      submitAtTimeout() {
        submitOfficial();
      },
      destroy() {
        generation += 1;
        root?.remove();
        if (nativeHost) nativeHost.hidden = false;
        root = null;
        nativeHost = null;
        controls.clear();
        candidates.clear();
      }
    };
  }

  // src/features/payload-channel.js
  var prefix = "[omq-triple-answers:v1:";
  var suffix = "]";
  function encodeText(value) {
    const bytes = new TextEncoder().encode(value);
    return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function decodeText(value) {
    const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(base64 + "=".repeat((4 - base64.length % 4) % 4));
    return new TextDecoder().decode(Uint8Array.from(binary, (character) => character.charCodeAt(0)));
  }
  var fieldKinds2 = ["ARTIST", "TITLE", "CREATOR"];
  var scoreKinds = ["artist", "title", "mapper"];
  var results = /* @__PURE__ */ new Set(["empty", "correct", "alias", "wrong"]);
  function encodePayload(payload) {
    return `${prefix}${encodeText(JSON.stringify(payload))}${suffix}`;
  }
  function decodePayload(content) {
    if (typeof content !== "string" || content.length > 5e3 || !content.startsWith(prefix) || !content.endsWith(suffix)) return null;
    try {
      const payload = JSON.parse(decodeText(content.slice(prefix.length, -suffix.length)));
      if (payload.v !== 1 || typeof payload.room !== "string" || !Number.isInteger(payload.round) || payload.round < 0) return null;
      if (!payload.answers || !fieldKinds2.every((key) => typeof payload.answers[key] === "string" && payload.answers[key].length <= 300)) return null;
      if (!payload.results || !fieldKinds2.every((key) => results.has(payload.results[key]))) return null;
      if (!payload.scores || !scoreKinds.every((key) => Number.isInteger(payload.scores[key]) && payload.scores[key] >= 0)) return null;
      return payload;
    } catch {
      return null;
    }
  }
  function createPayloadChannel(client2, session2, settings2, log2) {
    client2.setMessageFilter((message) => {
      const payload = decodePayload(message?.content);
      if (!payload) return true;
      const accepted = session2.receivePayload(message.senderId, message.senderUsername, payload);
      log2(accepted ? "payload-accepted" : "payload-rejected", { senderId: String(message.senderId), round: payload.round });
      return settings2.get("debug");
    });
    return {
      send(payload) {
        client2.sendChat(encodePayload(payload));
        log2("payload-sent", { round: payload.round });
      }
    };
  }

  // src/features/player-display.js
  function createPlayerDisplay(client2, session2, elements2) {
    function playerByName(name) {
      return client2.page()?.players.find((player) => player.username === name);
    }
    function updateCount(element, player) {
      if (!element) return;
      const score = player && session2.score(player.id);
      let split = element.parentElement.querySelector("[data-omq-triple-answers-score]");
      if (!score) {
        element.hidden = false;
        split?.remove();
        return;
      }
      if (!split) {
        split = document.createElement("span");
        split.className = element.className;
        split.dataset.omqTripleAnswersScore = "true";
        element.after(split);
      }
      element.hidden = true;
      split.textContent = `(${score.artist}/${score.title}/${score.mapper})`;
    }
    function renderCard(card) {
      const name = card.querySelector(".player-username, .player-username-compact")?.textContent.trim();
      const player = playerByName(name);
      updateCount(card.querySelector(".player-totalguess"), player);
      card.querySelector("[data-omq-triple-answers-results]")?.remove();
      const payload = player && session2.currentPayload(player.id);
      if (!payload) return;
      const results2 = document.createElement("div");
      results2.dataset.omqTripleAnswersResults = "true";
      fieldKinds.forEach((kind) => {
        const result = document.createElement("div");
        result.dataset.omqTripleAnswersResult = payload.results[kind];
        result.textContent = `${payload.answers[kind] || "-"}`;
        results2.append(result);
      });
      card.append(results2);
    }
    function renderLeaderboard(row) {
      const name = row.querySelector(".leaderboard-player-name")?.textContent.trim();
      updateCount(row.querySelector(".leaderboard-player-totalguess"), playerByName(name));
    }
    elements2.register(".player-box, .player-box-compact", renderCard);
    elements2.register(".leaderboard-player-info", renderLeaderboard);
    return {
      render() {
        document.querySelectorAll(".player-box, .player-box-compact").forEach(renderCard);
        document.querySelectorAll(".leaderboard-player-info").forEach(renderLeaderboard);
      }
    };
  }

  // src/features/session.js
  var emptyScores = () => ({ artist: 0, title: 0, mapper: 0 });
  function resultFor(value, answer2) {
    if (!value) return "empty";
    return exactMatch(value, answer2) ? "correct" : "wrong";
  }
  function createSession() {
    const listeners3 = /* @__PURE__ */ new Set();
    const scores = /* @__PURE__ */ new Map();
    const remoteRounds = /* @__PURE__ */ new Map();
    let game = null;
    let round = null;
    function emit(type, value) {
      listeners3.forEach((listener) => listener(type, value));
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
      emit("payload", { userId: key, payload });
      return true;
    }
    return {
      onChange(listener) {
        listeners3.add(listener);
        return () => listeners3.delete(listener);
      },
      clear() {
        game = null;
        round = null;
        scores.clear();
        remoteRounds.clear();
        emit("cleared", this.snapshot());
      },
      startGame({ gameId, officialKind, me }) {
        game = { gameId, officialKind, me };
        round = null;
        scores.clear();
        remoteRounds.clear();
        ensureScore(me.id);
        emit("game-start", this.snapshot());
      },
      endGame() {
        emit("game-end", this.snapshot());
      },
      seedOfficialScore(userId, totalGuess) {
        if (!game) return;
        ensureScore(userId)[fields[game.officialKind].scoreKey] = Number(totalGuess || 0);
        emit("score-seeded", this.snapshot());
      },
      startRound(number) {
        round = { number, guesses: Object.fromEntries(fieldKinds.map((kind) => [kind, ""])), answer: null, leaderboard: null, playersAnswers: null, pendingPayloads: /* @__PURE__ */ new Map(), finalized: false };
        remoteRounds.clear();
        emit("round-start", this.snapshot());
      },
      setGuess(kind, value) {
        if (round && fieldKinds.includes(kind)) round.guesses[kind] = value;
      },
      setAnswer(answer2) {
        if (round) round.answer = answer2;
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
        const results2 = {};
        for (const kind of fieldKinds) {
          const value = round.guesses[kind];
          if (kind === game.officialKind) {
            results2[kind] = official.aliasCorrect ? "alias" : resultFor(value, round.answer[fields[kind].answerKey]);
          } else {
            results2[kind] = enabled ? resultFor(value, round.answer[fields[kind].answerKey]) : "empty";
            if (results2[kind] === "correct") localScores[fields[kind].scoreKey] += 1;
          }
        }
        const payload = {
          v: 1,
          room: game.gameId,
          round: round.number,
          answers: { ...round.guesses },
          results: results2,
          scores: { ...localScores }
        };
        emit("round-finalized", payload);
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

  // src/features/settings-ui.js
  var options = [
    ["enabled", "Triple Answers"],
    ["submitAfterAll", "Submit only after all three answers"],
    ["debug", "Debug Mode"]
  ];
  function createSettingsUI(elements2, settings2) {
    return elements2.register(".modal-content", (modal) => {
      if (modal.querySelector(".modal-title")?.textContent.trim() !== "Settings") return false;
      if (modal.querySelector("[data-omq-triple-answers-settings]")) return true;
      const section = document.createElement("div");
      const label = document.createElement("label");
      section.dataset.omqTripleAnswersSettings = "true";
      label.className = "category-label";
      label.textContent = "Triple Answers";
      section.append(label);
      options.forEach(([key, text]) => {
        const id = `omq-triple-answers-${key}`;
        const row = document.createElement("div");
        const title = document.createElement("label");
        const input = document.createElement("input");
        row.className = "settings-row";
        title.htmlFor = id;
        title.textContent = text;
        input.id = id;
        input.type = "checkbox";
        input.checked = settings2.get(key);
        input.addEventListener("change", () => settings2.set(key, input.checked));
        row.append(title, input);
        section.append(row);
      });
      modal.append(section);
      return true;
    });
  }

  // src/omq/game-client.js
  var gamePath = /^\/gamepage\/[^/]+\/[^/]+/;
  function gamePageProxy() {
    const root = unsafeWindow.document.querySelector(".game-page");
    let instance = root?.__vueParentComponent;
    while (instance && instance.type?.name !== "GamePage") instance = instance.parent;
    const page = instance?.proxy;
    return page?.$options?.name === "GamePage" && Array.isArray(page.messages) ? page : null;
  }
  function createGameClient() {
    const listeners3 = /* @__PURE__ */ new Map();
    let page = null;
    let stomp = null;
    let subscriptions = [];
    let restoreMessages = null;
    let stopTimeWatch = null;
    let messageFilter = () => true;
    function emit(type, body) {
      log(type, body);
      listeners3.get(type)?.forEach((listener) => listener(body));
    }
    function subscribe(type, destination, parse = JSON.parse) {
      subscriptions.push(stomp.subscribe(`/room/${page.gameId}/${destination}`, (frame) => {
        const body = parse(frame.body);
        queueMicrotask(() => emit(type, body));
      }));
    }
    function patchMessages() {
      const messages = page.messages;
      const descriptor = Object.getOwnPropertyDescriptor(messages, "push");
      const filtered = (...items) => Array.prototype.push.apply(messages, items.filter(messageFilter));
      Object.defineProperty(messages, "push", { configurable: true, writable: true, value: filtered });
      restoreMessages = () => {
        if (messages.push !== filtered) return;
        if (descriptor) Object.defineProperty(messages, "push", descriptor);
        else delete messages.push;
      };
    }
    function bind(candidate) {
      page = candidate;
      stomp = page.webSocketService.stompClient;
      patchMessages();
      subscribe("status", "system/gamestatus", (value) => value);
      subscribe("progress", "system/gameprogress");
      subscribe("leaderboard", "system/gameleaderboard");
      subscribe("answer", "system/answer");
      subscribe("players-answers", "system/playersAnswers");
      stopTimeWatch = page.$watch("timeLeft", (value) => emit("time", value), { flush: "sync" });
      emit("attached", { gameId: page.gameId });
    }
    return {
      on(type, listener) {
        if (!listeners3.has(type)) listeners3.set(type, /* @__PURE__ */ new Set());
        listeners3.get(type).add(listener);
        return () => listeners3.get(type)?.delete(listener);
      },
      attach() {
        if (!gamePath.test(location.pathname)) return false;
        const candidate = gamePageProxy();
        const client2 = candidate?.webSocketService?.stompClient;
        if (!candidate || !client2?.connected) {
          if (page) this.detach();
          return false;
        }
        if (page === candidate && stomp === client2) return true;
        if (candidate.isLoading || !candidate.game) return false;
        this.detach();
        try {
          bind(candidate);
          return true;
        } catch (error) {
          log("attach-failed", error);
          this.detach();
          return false;
        }
      },
      detach() {
        subscriptions.forEach((subscription) => {
          try {
            subscription.unsubscribe();
          } catch {
          }
        });
        subscriptions = [];
        stopTimeWatch?.();
        stopTimeWatch = null;
        restoreMessages?.();
        restoreMessages = null;
        if (page) emit("detached", { gameId: page.gameId });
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

  // src/styles.js
  function installStyles() {
    GM_addStyle(`
    [data-omq-triple-answers-inputs] { display: flex; gap: 8px; flex: 0 0 60%; }
    [data-omq-triple-answers-inputs][hidden] { display: none; }
    [data-omq-triple-answers-field] { position: relative; width: auto !important; min-width: 0; flex: 1 1 0; }
    [data-omq-triple-answers-settings] .category-label { display: block; margin-top: 40px; margin-left: 1em; font-size: 1.5em; }
    [data-omq-triple-answers-settings] .settings-row { display: flex; align-items: center; margin: 10px 0 10px 2.5em; }
    [data-omq-triple-answers-settings] .settings-row label { flex: 1; cursor: pointer; }
    [data-omq-triple-answers-settings] input[type="checkbox"] { width: 20px; height: 20px; margin-left: 10px; cursor: pointer; }
    [data-omq-triple-answers-results] { display: flex; flex-direction: column; gap: 3px; margin-top: 7px; font-size: .78em; }
    [data-omq-triple-answers-result] { min-width: 0; flex: 1 1 0; padding: 3px 6px; border-radius: 4px; background: rgba(255,255,255,.08); overflow-wrap: anywhere; white-space: pre; }
    [data-omq-triple-answers-result="correct"] { background: rgba(46,204,113,.35); }
    [data-omq-triple-answers-result="alias"] { background: rgba(241,196,15,.35); }
    [data-omq-triple-answers-result="wrong"] { background: rgba(239,56,56,.35); }
  `);
  }

  // src/main.js
  var client = createGameClient();
  var session = createSession();
  var inputs = createAnswerInputs(client, session, settings, log);
  var display = createPlayerDisplay(client, session, elements);
  var payloads = createPayloadChannel(client, session, settings, log);
  var answer = null;
  function finalizeRound() {
    const payload = session.finalize(settings.get("enabled"));
    if (!payload) return;
    inputs.reveal(answer, payload.results);
    if (settings.get("enabled")) payloads.send(payload);
    display.render();
  }
  client.on("attached", () => {
    const page = client.page();
    session.clear();
    inputs.mount();
    inputs.setPhase(page.isGuessing);
    if (page.isPlaying || Number(page.game.questionIndex) > 0) {
      session.startGame({ gameId: page.gameId, officialKind: page.game.guessMode, me: page.me });
      const player = page.players.find((value) => String(value.id) === String(page.me.id));
      session.seedOfficialScore(page.me.id, player?.totalGuess);
      session.startRound(page.game.questionIndex);
      if (page.currentBeatmap && !page.isGuessing) {
        answer = page.currentBeatmap;
        session.setAnswer(answer);
      }
    }
  });
  client.on("detached", () => {
    inputs.destroy();
    session.clear();
  });
  client.on("status", (status) => {
    const page = client.page();
    if (status === "gameStart") {
      answer = null;
      session.startGame({ gameId: page.gameId, officialKind: page.game.guessMode, me: page.me });
      session.startRound(page.game.questionIndex);
      inputs.destroy();
      inputs.mount();
      inputs.reset();
    }
    if (status === "gameEnd") {
      session.endGame();
      inputs.setPhase(false);
    }
  });
  client.on("progress", () => {
    answer = null;
    session.startRound(client.page().game.questionIndex);
    inputs.reset();
  });
  client.on("leaderboard", (leaderboard) => {
    inputs.setPhase(false);
    session.setLeaderboard(leaderboard);
    finalizeRound();
  });
  client.on("answer", (value) => {
    answer = value;
    session.setAnswer(value);
    finalizeRound();
  });
  client.on("players-answers", (value) => session.setPlayersAnswers(value));
  client.on("time", (value) => {
    if (value === 0 && settings.get("enabled")) inputs.submitAtTimeout();
  });
  session.onChange(() => {
    display.render();
    elements.scan();
  });
  settings.onChange((key, value) => {
    log("setting-changed", { key, value });
    if (key === "enabled") inputs.setEnabled(value);
  });
  installStyles();
  elements.init();
  createSettingsUI(elements, settings);
  router.init();
  router.onNavigate((path) => {
    if (!path.startsWith("/gamepage/")) {
      client.detach();
      return;
    }
    client.attach();
  });
  setInterval(() => client.attach(), 250);
})();
