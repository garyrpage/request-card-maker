// @ts-check
// One aria-live=polite toast area. A new message replaces the current one (never stacks), auto-hides
// after 4s, can be dismissed with the button or Esc.

const DURATION_MS = 4000;

/**
 * @param {HTMLElement} host the aria-live container
 */
export function createToaster(host) {
  /** @type {ReturnType<typeof setTimeout> | null} */
  let timer = null;

  function clear() {
    if (timer) clearTimeout(timer);
    timer = null;
    host.replaceChildren();
  }

  /**
   * @param {string} message
   * @param {'info'|'error'} [kind]
   */
  function show(message, kind = 'info') {
    clear();
    const toast = document.createElement('div');
    toast.className = `toast toast-${kind}`;
    const text = document.createElement('span');
    text.className = 'toast-text';
    text.textContent = message;
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'toast-close';
    close.setAttribute('aria-label', 'Dismiss message');
    close.textContent = '×';
    close.addEventListener('click', clear);
    toast.append(text, close);
    host.append(toast);
    timer = setTimeout(clear, DURATION_MS);
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && host.firstChild) clear();
  });

  return { show, clear };
}
