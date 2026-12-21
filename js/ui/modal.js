// Modal acessivel simples (sem innerHTML).
import { el } from '../util/dom.js';

export function openModal({ title, contentNode, onClose = null }) {
  const close = () => {
    if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
    document.removeEventListener('keydown', onKey);
    if (typeof onClose === 'function') onClose();
  };

  const onKey = (e) => {
    if (e.key === 'Escape') close();
  };

  const backdrop = el(
    'div',
    {
      className: 'modal-backdrop',
      role: 'dialog',
      'aria-modal': 'true',
      onClick: (e) => {
        if (e.target === backdrop) close();
      },
    },
    [
      el('div', { className: 'modal-box stack' }, [
        el('div', { className: 'row-between' }, [
          el('h2', { className: 'card-title m-0', text: title }),
          el('button', {
            type: 'button',
            className: 'btn btn-ghost btn-sm',
            'aria-label': 'Fechar',
            text: 'Fechar',
            onClick: close,
          }),
        ]),
        contentNode,
      ]),
    ]
  );

  document.addEventListener('keydown', onKey);
  document.body.appendChild(backdrop);
  return { close };
}
