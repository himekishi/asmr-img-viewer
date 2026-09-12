// ROLE: Add Triple Answers controls to OMQ's existing settings modal.
const options = [
  ['enabled', 'Triple Answers'],
  ['submitAfterAll', 'Submit only after all three answers'],
  ['debug', 'Debug Mode']
];

export function createSettingsUI(elements, settings) {
  return elements.register('.modal-content', modal => {
    if (modal.querySelector('.modal-title')?.textContent.trim() !== 'Settings') return false;
    if (modal.querySelector('[data-omq-triple-answers-settings]')) return true;
    const section = document.createElement('div');
    const label = document.createElement('label');
    section.dataset.omqTripleAnswersSettings = 'true';
    label.className = 'category-label';
    label.textContent = 'Triple Answers';
    section.append(label);
    options.forEach(([key, text]) => {
      const id = `omq-triple-answers-${key}`;
      const row = document.createElement('div');
      const title = document.createElement('label');
      const input = document.createElement('input');
      row.className = 'settings-row';
      title.htmlFor = id;
      title.textContent = text;
      input.id = id;
      input.type = 'checkbox';
      input.checked = settings.get(key);
      input.addEventListener('change', () => settings.set(key, input.checked));
      row.append(title, input);
      section.append(row);
    });
    modal.append(section);
    return true;
  });
}
