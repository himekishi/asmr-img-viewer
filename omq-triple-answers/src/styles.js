// ROLE: Install scoped layout styles for triple answers and score displays.
export function installStyles() {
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
