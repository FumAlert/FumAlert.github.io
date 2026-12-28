// The visitor's choice about the street map, whose images come from OpenStreetMap.
// Until there is a choice, and after a refusal, the browser never contacts its servers.
const KEY = 'streetMap';
let choice = null; // true, false, or null while the visitor has not chosen
try { choice = { yes: true, no: false }[localStorage.getItem(KEY)] ?? null; } catch { /* storage is blocked: ask on every visit */ }

export const streetMapChoice = () => choice;

function render() {
  document.getElementById('consent').hidden = choice !== null;
  document.querySelectorAll('.choices [data-choice]').forEach((button) => {
    button.setAttribute('aria-pressed', String(choice === (button.dataset.choice === 'yes')));
  });
}

export function saveChoice(value) {
  choice = value;
  try { localStorage.setItem(KEY, value ? 'yes' : 'no'); } catch { /* kept until the page closes */ }
  render();
}

/** Connect the prompt and the buttons on the privacy page. `apply(value)` shows or removes the map. */
export function initConsent(apply) {
  document.querySelectorAll('[data-choice]').forEach((button) => button.addEventListener('click', () => {
    saveChoice(button.dataset.choice === 'yes');
    apply(choice);
  }));
  render();
}
