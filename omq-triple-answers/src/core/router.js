// ROLE: Notify subscribers when OMQ changes SPA routes.
const listeners = new Set();
let currentPath = location.pathname;

function dispatch() {
  if (location.pathname === currentPath) return;
  currentPath = location.pathname;
  listeners.forEach(listener => listener(currentPath));
}

export const router = {
  init() {
    for (const method of ['pushState', 'replaceState']) {
      const original = history[method].bind(history);
      history[method] = (...args) => {
        original(...args);
        dispatch();
      };
    }
    window.addEventListener('popstate', dispatch);
  },

  onNavigate(listener) {
    listeners.add(listener);
    listener(currentPath);
    return () => listeners.delete(listener);
  }
};
