// Plain script for the sidebar page; it must not import anything.
interface Window {
  trifold: {
    select(id: string): void;
    onActive(callback: (id: string) => void): void;
  };
}

const buttons = document.querySelectorAll<HTMLButtonElement>('button[data-service]');

for (const button of buttons) {
  button.addEventListener('click', () => window.trifold.select(button.dataset.service!));
}

window.trifold.onActive((id) => {
  for (const button of buttons) {
    if (button.dataset.service === id) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
});
