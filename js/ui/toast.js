// Toast simples com suporte a botao de acao (ex.: Desfazer).
import { el } from '../util/dom.js';

let container = null;

function ensureContainer() {
  if (!container) {
    container = el('div', { className: 'toast-container', role: 'status', 'aria-live': 'polite' });
    document.body.appendChild(container);
  }
  return container;
}

export function showToast(message, { actionLabel = null, onAction = null, durationMs = 4000 } = {}) {
  const host = ensureContainer();
  let timer = null;

  const node = el('div', { className: 'toast' }, [
    el('span', { text: message }),
  ]);

  const dismiss = () => {
    if (timer) clearTimeout(timer);
    if (node.parentNode) node.parentNode.removeChild(node);
  };

  if (actionLabel && typeof onAction === 'function') {
    node.appendChild(
      el('button', {
        type: 'button',
        className: 'toast-action',
        text: actionLabel,
        onClick: () => {
          dismiss();
          onAction();
        },
      })
    );
  }

  host.appendChild(node);
  timer = setTimeout(dismiss, durationMs);
  return dismiss;
}
