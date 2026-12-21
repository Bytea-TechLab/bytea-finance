// Helpers seguros de DOM (nunca usar innerHTML com dados do usuario).

export function clear(node) {
  while (node.firstChild) {
    node.removeChild(node.firstChild);
  }
}

export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'className') {
      node.className = v;
    } else if (k === 'text') {
      node.textContent = String(v);
    } else if (k === 'dataset' && typeof v === 'object') {
      for (const [dk, dv] of Object.entries(v)) {
        node.dataset[dk] = String(dv);
      }
    } else if (k.startsWith('on') && typeof v === 'function') {
      node.addEventListener(k.slice(2).toLowerCase(), v);
    } else if (v === true) {
      node.setAttribute(k, '');
    } else {
      node.setAttribute(k, String(v));
    }
  }

  const list = Array.isArray(children) ? children : [children];
  for (const child of list) {
    if (child === null || child === undefined || child === false) continue;
    if (typeof child === 'string' || typeof child === 'number') {
      node.appendChild(document.createTextNode(String(child)));
    } else if (child instanceof Node) {
      node.appendChild(child);
    }
  }
  return node;
}

const SVG_PATHS = {
  home: 'M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-9.5z',
  list: 'M4 6h16M4 12h16M4 18h10',
  plus: 'M12 5v14M5 12h14',
  chart: 'M4 19h16M7 16V9m5 7V5m5 11v-4',
  settings: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm8.5 4a8.5 8.5 0 0 0-.2-1.8l2-1.5-2-3.4-2.3.9a8.4 8.4 0 0 0-3-1.8L14.5 2h-5l-.5 2.4a8.4 8.4 0 0 0-3 1.8l-2.3-.9-2 3.4 2 1.5a8.5 8.5 0 0 0 0 3.6l-2 1.5 2 3.4 2.3-.9a8.4 8.4 0 0 0 3 1.8L9.5 22h5l.5-2.4a8.4 8.4 0 0 0 3-1.8l2.3.9 2-3.4-2-1.5c.1-.6.2-1.2.2-1.8z',
  chevLeft: 'M15 18l-6-6 6-6',
  chevRight: 'M9 18l6-6-6-6',
  arrowUp: 'M12 19V5m0 0l-5 5m5-5l5 5',
  arrowDown: 'M12 5v14m0 0l-5-5m5 5l5-5',
  target: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 5a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm0 4a1 1 0 1 0 0 2 1 1 0 0 0 0-2z',
  eye: 'M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12zm11 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  eyeOff: 'M17.94 17.94A10.94 10.94 0 0 1 12 19c-7 0-11-7-11-7a21.77 21.77 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 7 11 7a21.8 21.8 0 0 1-3.17 4.35M1 1l22 22',
  backspace: 'M21 4H8l-7 8 7 8h13a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm-9 5l6 6m0-6l-6 6',
};

export function svgIcon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', SVG_PATHS[name] || SVG_PATHS.home);
  svg.appendChild(path);
  return svg;
}

/**
 * Ponto colorido via SVG (funciona sob CSP estrito style-src 'self' sem inline style).
 */
export function colorDot(hexColor) {
  const safeHex = /^#[0-9a-fA-F]{6}$/.test(String(hexColor || '')) ? hexColor : '#6e46ff';
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 10 10');
  svg.setAttribute('class', 'dot-svg');
  svg.setAttribute('aria-hidden', 'true');
  const circle = document.createElementNS(ns, 'circle');
  circle.setAttribute('cx', '5');
  circle.setAttribute('cy', '5');
  circle.setAttribute('r', '5');
  circle.setAttribute('fill', safeHex);
  svg.appendChild(circle);
  return svg;
}

/**
 * Exibe valor formatado BRL separando parte inteira (forte) dos centavos (suavizados),
 * inspirado no modelo mobile Wallet Dashboard.
 */
export function moneySplitNode(formattedBrl, className = 'kpi-value-xl') {
  const str = String(formattedBrl || '');
  const idx = str.lastIndexOf(',');
  if (idx === -1) {
    return el('div', { className, text: str });
  }
  return el('div', { className }, [
    el('span', { text: str.slice(0, idx) }),
    el('span', { className: 'cents-muted', text: str.slice(idx) }),
  ]);
}
