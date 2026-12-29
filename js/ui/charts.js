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

export function makeVerticalGradient(canvas, topColor, bottomColor) {
  const ctx = canvas.getContext('2d');
  const h = canvas.parentElement?.clientHeight || 220;
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, topColor);
  grad.addColorStop(1, bottomColor);
  return grad;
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

function formatCompactAxis(value) {
  const num = Number(value) || 0;
  if (Math.abs(num) >= 1000) {
    return `R$ ${(num / 1000).toFixed(1).replace('.', ',')}k`;
  }
  return `R$ ${Math.round(num)}`;
}

export function mountChart(canvas, config) {
  if (typeof window.Chart !== 'function') {
    return null;
  }
  const muted = getCssVar('--muted', '#94a3b8');
  const border = getCssVar('--border', '#263244');
  const surface = getCssVar('--ink', '#0d1117');
  const contrast = getCssVar('--ink-contrast', '#ffffff');
  const reducedMotion = typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const merged = {
    ...config,
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: reducedMotion ? false : { duration: 640, easing: 'easeOutQuart' },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: surface,
          titleColor: contrast,
          bodyColor: contrast,
          borderColor: border,
          borderWidth: 1,
          cornerRadius: 12,
          padding: 11,
          boxPadding: 5,
          usePointStyle: true,
          callbacks: {
            label: (ctx) => {
              const raw = typeof ctx.parsed === 'number'
                ? ctx.parsed
                : (ctx.parsed?.y ?? ctx.parsed?.x ?? 0);
              const label = ctx.dataset?.label || ctx.label || '';
              if (config.type === 'doughnut') {
                const total = (ctx.dataset?.data || []).reduce((acc, v) => acc + (Number(v) || 0), 0);
                const pct = total > 0 ? ((raw / total) * 100).toFixed(1) : '0.0';
                return ` ${label}: ${formatCents(Math.round(raw * 100))} (${pct}%)`;
              }
              return ` ${label}: ${formatCents(Math.round(raw * 100))}`;
            },
          },
        },
        ...(config.options?.plugins || {}),
      },
      ...(config.options || {}),
    },
  };

  if (merged.options.scales) {
    for (const [key, axis] of Object.entries(merged.options.scales)) {
      const isY = key === 'y';
      axis.border = { display: false, ...(axis.border || {}) };
      axis.ticks = {
        color: muted,
        font: { size: 11, weight: '500' },
        ...(isY ? { callback: (v) => formatCompactAxis(v), maxTicksLimit: 5 } : {}),
        ...(axis.ticks || {}),
      };
      axis.grid = {
        display: isY,
        color: border,
        ...(axis.grid || {}),
      };
    }
  }

  const instance = new window.Chart(canvas.getContext('2d'), merged);
  activeCharts.add(instance);
  return instance;
}
