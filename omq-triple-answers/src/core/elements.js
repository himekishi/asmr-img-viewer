// ROLE: Attach idempotent handlers to newly rendered OMQ elements.
const registrations = new Map();
let scheduled = false;

function scan() {
  scheduled = false;
  for (const [selector, entries] of registrations) {
    for (const element of document.querySelectorAll(selector)) {
      entries.forEach(entry => {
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

export const elements = {
  init() {
    new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
  },

  register(selector, handler) {
    if (!registrations.has(selector)) registrations.set(selector, new Set());
    const entry = { handler, seen: new WeakSet() };
    registrations.get(selector).add(entry);
    schedule();
    return () => registrations.get(selector)?.delete(entry);
  },

  scan: schedule
};
