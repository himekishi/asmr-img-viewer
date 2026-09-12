// ROLE: Persist feature settings and notify live subscribers.
const defaults = {
  enabled: true,
  submitAfterAll: true,
  debug: false
};
const listeners = new Set();

function read(key) {
  return GM_getValue(`omq-triple-answers.${key}`, defaults[key]);
}

export const settings = {
  get(key) {
    return read(key);
  },

  set(key, value) {
    GM_setValue(`omq-triple-answers.${key}`, value);
    listeners.forEach(listener => listener(key, value));
  },

  snapshot() {
    return Object.fromEntries(Object.keys(defaults).map(key => [key, read(key)]));
  },

  onChange(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }
};
