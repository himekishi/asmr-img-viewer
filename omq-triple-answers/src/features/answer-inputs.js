// ROLE: Render and control three identical OMQ answer inputs.
import { fieldKinds, fields } from './fields.js';

export function filterAnswers(candidates, query) {
  if (!query) return [];
  const lowered = query.toLocaleLowerCase();
  const exact = candidates.find(value => value.toLocaleLowerCase() === lowered);
  const matches = candidates.filter(value => value.toLocaleLowerCase().includes(lowered)).sort((a, b) => a.length - b.length);
  return [exact, ...matches.filter(value => value !== exact)].filter(Boolean).slice(0, 5);
}

export function moveSelection(index, length, direction) {
  if (!length) return -1;
  if (direction < 0) return index <= 0 ? length - 1 : index - 1;
  return index >= length - 1 ? 0 : index + 1;
}

export function shouldSubmitOfficial(kind, officialKind, guesses, submitAfterAll) {
  return submitAfterAll ? fieldKinds.every(field => guesses?.[field]) : kind === officialKind;
}

export function createAnswerInputs(client, session, settings, log) {
  const candidates = new Map();
  const controls = new Map();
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
      const option = document.createElement('div');
      option.className = 'autocomplete-option';
      option.textContent = value;
      option.addEventListener('mousedown', event => {
        event.preventDefault();
        select(kind, index);
      });
      return option;
    }));
    control.dropdown.hidden = control.options.length === 0;
  }

  function submitOfficial() {
    const value = session.guesses()?.[officialKind] || '';
    if (value && client.submitAnswer(value)) log('official-submitted', { kind: officialKind });
  }

  function commit(kind) {
    const control = controls.get(kind);
    const value = control.input.value;
    session.setGuess(kind, value);
    close(control);
    if (value) control.input.classList.add('answerSubmitted');
    const guesses = session.guesses();
    if (shouldSubmitOfficial(kind, officialKind, guesses, settings.get('submitAfterAll'))) submitOfficial();
    log('answer-committed', { kind, hasValue: Boolean(value) });
  }

  function select(kind, index) {
    const control = controls.get(kind);
    const value = control.options[index];
    if (value === undefined) return;
    control.input.value = value;
    session.setGuess(kind, value);
    commit(kind);
  }

  function onKeydown(kind, event) {
    const control = controls.get(kind);
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      if (!control.options.length) return;
      event.preventDefault();
      control.index = moveSelection(control.index, control.options.length, event.key === 'ArrowUp' ? -1 : 1);
      [...control.dropdown.children].forEach((option, index) => option.classList.toggle('selected', index === control.index));
      return;
    }
    const gameSettings = client.page()?.settings || {};
    const submits = gameSettings.submitEnter && event.key === 'Enter'
      || gameSettings.submitRightArrow && event.key === 'ArrowRight'
      || gameSettings.submitTab && event.key === 'Tab';
    if (!submits) return;
    const index = control.index >= 0 ? control.index : gameSettings.submitAutoSelect ? 0 : -1;
    if (event.key !== 'Tab') event.preventDefault();
    if (index >= 0) select(kind, index);
    else commit(kind);
  }

  function createControl(kind) {
    const wrapper = document.createElement('div');
    const input = document.createElement('input');
    const dropdown = document.createElement('div');
    wrapper.className = 'game-guess-field input-icon-wrapper';
    wrapper.dataset.omqTripleAnswersField = kind;
    input.className = 'answer-input';
    input.type = 'text';
    input.placeholder = `Guess the ${fields[kind].label.toLocaleLowerCase()}!`;
    dropdown.className = 'autocomplete-dropdown';
    dropdown.hidden = true;
    const control = { wrapper, input, dropdown, options: [], index: -1 };
    controls.set(kind, control);
    input.addEventListener('input', () => {
      session.setGuess(kind, input.value);
      input.classList.remove('answerSubmitted', 'highlight', 'highlight-secondary');
      renderOptions(kind);
    });
    input.addEventListener('focus', () => renderOptions(kind));
    input.addEventListener('blur', () => setTimeout(() => close(control), 0));
    input.addEventListener('keydown', event => onKeydown(kind, event));
    wrapper.append(input, dropdown);
    return wrapper;
  }

  async function loadCandidates() {
    const mode = client.page()?.game?.gameMode;
    const requestGeneration = generation;
    if (!mode) return;
    const values = await Promise.all(fieldKinds.map(async kind => {
      const response = await fetch(`/api/possibleAnswers?gamemode=${encodeURIComponent(mode)}&guessmode=${kind}`);
      return [kind, response.ok ? await response.json() : []];
    }));
    if (requestGeneration !== generation) return;
    values.forEach(([kind, options]) => candidates.set(kind, options));
    log('candidates-loaded', { mode });
  }

  return {
    mount() {
      if (root?.isConnected) return;
      const page = client.page();
      nativeHost = document.querySelector('.input-container > .game-guess-field');
      if (!page || !nativeHost) return;
      officialKind = page.game.guessMode;
      generation += 1;
      root = document.createElement('div');
      root.dataset.omqTripleAnswersInputs = 'true';
      fieldKinds.forEach(kind => root.append(createControl(kind)));
      controls.forEach(control => control.input.readOnly = !page.isGuessing);
      nativeHost.before(root);
      this.setEnabled(settings.get('enabled'));
      loadCandidates().catch(error => log('candidate-error', error));
    },

    setEnabled(enabled) {
      if (!root || !nativeHost) return;
      const page = client.page();
      if (page?.isGuessing) {
        if (enabled && page.answerInput) {
          controls.get(officialKind).input.value = page.answerInput;
          session.setGuess(officialKind, page.answerInput);
        }
        if (!enabled) page.answerInput = controls.get(officialKind).input.value;
      }
      root.hidden = !enabled;
      nativeHost.hidden = enabled;
    },

    setPhase(guessing) {
      controls.forEach(control => {
        control.input.readOnly = !guessing;
        if (!guessing) close(control);
      });
    },

    reset() {
      controls.forEach(control => {
        control.input.value = '';
        control.input.readOnly = false;
        control.input.classList.remove('answerSubmitted', 'highlight', 'highlight-secondary');
        close(control);
      });
    },

    reveal(answer, results) {
      controls.forEach((control, kind) => {
        control.input.readOnly = true;
        control.input.value = answer[fields[kind].answerKey];
        control.input.classList.remove('answerSubmitted', 'highlight', 'highlight-secondary');
        if (results[kind] === 'correct') control.input.classList.add('highlight');
        else if (results[kind] === 'alias') control.input.classList.add('highlight-secondary');
        else if (results[kind] === 'wrong') control.input.classList.add('answerSubmitted');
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
