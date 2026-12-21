// Wrapper de Chart.js local (maintainAspectRatio: false, legenda em HTML fora do canvas).
import { colorDot, el } from '../util/dom.js';
import { formatCents } from '../util/money.js';

const activeCharts = new Set();

export function destroyAllCharts() {
  for (const ch of activeCharts) {
    try {
      ch.destroy();
    } catch {
      // ignora erro de destroy
    }
  }
  activeCharts.clear();
}

function getCssVar(name, fallback) {
  const val = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return val || fallback;
}

export function createHtmlLegend(items) {
  const wrap = el('div', { className: 'chart-legend' });
  for (const item of items) {
    wrap.appendChild(
      el('span', { className: 'legend-item' }, [
        colorDot(item.color),
        el('span', { text: item.label }),
      ])
    );
  }
  return wrap;
}

export function mountChart(canvas, config) {
  if (typeof window.Chart !== 'function') {
    return null;
  }
  const muted = getCssVar('--muted', '#94a3b8');
  const border = getCssVar('--border', '#263244');

  const merged = {
    ...config,
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx) => {
              const raw = typeof ctx.parsed === 'number'
                ? ctx.parsed
                : (ctx.parsed?.y ?? ctx.parsed?.x ?? 0);
              const label = ctx.dataset?.label || ctx.label || '';
              return `${label}: ${formatCents(Math.round(raw * 100))}`;
            },
          },
        },
        ...(config.options?.plugins || {}),
      },
      ...(config.options || {}),
    },
  };

  if (merged.options.scales) {
    for (const axis of Object.values(merged.options.scales)) {
      axis.ticks = { color: muted, ...(axis.ticks || {}) };
      axis.grid = { color: border, ...(axis.grid || {}) };
    }
  }

  const instance = new window.Chart(canvas.getContext('2d'), merged);
  activeCharts.add(instance);
  return instance;
}
