// Tela Resumos (Mensal e Anual) — etapa F7.
import {
  listBudgets,
  listCategories,
  listPaymentMethods,
  listTransactions,
} from '../../repo.js';
import { computeMonthlyDashboard, computeYearlySummary } from '../../stats.js';
import { getState, setState } from '../../store.js';
import { clear, colorDot, el, svgIcon } from '../../util/dom.js';
import { formatCents } from '../../util/money.js';
import {
  currentMonthKey,
  formatDateBr,
  monthLabel,
  monthShortLabel,
  shiftMonth,
} from '../../util/date.js';
import { createHtmlLegend, destroyAllCharts, mountChart } from '../charts.js';

export async function renderSummariesScreen(container) {
  destroyAllCharts();
  clear(container);

  const st = getState();
  let tab = 'monthly'; // 'monthly' | 'yearly'
  let month = st.currentMonth || currentMonthKey();
  let year = st.currentYear || Number(month.slice(0, 4));

  const btnMonthly = el('button', { type: 'button', className: 'active', text: 'Resumo mensal' });
  const btnYearly = el('button', { type: 'button', text: 'Resumo anual' });
  const host = el('div', { className: 'stack' });

  async function renderTab() {
    destroyAllCharts();
    clear(host);
    btnMonthly.classList.toggle('active', tab === 'monthly');
    btnYearly.classList.toggle('active', tab === 'yearly');

    const [allTxs, categories, paymentMethods, budgets] = await Promise.all([
      listTransactions(),
      listCategories({ includeArchived: true }),
      listPaymentMethods({ includeArchived: true }),
      listBudgets(),
    ]);

    if (tab === 'monthly') {
      renderMonthlyView(host, { allTxs, categories, paymentMethods, budgets });
    } else {
      renderYearlyView(host, { allTxs, categories });
    }
  }

  function renderMonthlyView(target, { allTxs, categories, paymentMethods, budgets }) {
    const stats = computeMonthlyDashboard({
      transactions: allTxs,
      categories,
      paymentMethods,
      budgets,
      month,
    });

    target.appendChild(
      el('div', { className: 'month-bar' }, [
        el('button', {
          type: 'button',
          className: 'btn btn-sm',
          'aria-label': 'Mês anterior',
          onClick: () => {
            month = shiftMonth(month, -1);
            setState({ currentMonth: month });
            renderTab();
          },
        }, [svgIcon('chevLeft')]),
        el('span', { className: 'month-bar-label', text: monthLabel(month) }),
        el('button', {
          type: 'button',
          className: 'btn btn-sm',
          'aria-label': 'Próximo mês',
          onClick: () => {
            month = shiftMonth(month, 1);
            setState({ currentMonth: month });
            renderTab();
          },
        }, [svgIcon('chevRight')]),
      ])
    );

    target.appendChild(
      el('div', { className: 'grid-4' }, [
        el('div', { className: 'kpi-card' }, [
          el('div', { className: 'kpi-label', text: 'Receitas' }),
          el('div', { className: 'kpi-value text-ok', text: formatCents(stats.incomeCents) }),
        ]),
        el('div', { className: 'kpi-card' }, [
          el('div', { className: 'kpi-label', text: 'Despesas' }),
          el('div', { className: 'kpi-value text-danger', text: formatCents(stats.expenseCents) }),
        ]),
        el('div', { className: 'kpi-card' }, [
          el('div', { className: 'kpi-label', text: 'Saldo' }),
          el('div', {
            className: `kpi-value ${stats.balanceCents >= 0 ? 'text-ok' : 'text-danger'}`,
            text: formatCents(stats.balanceCents),
          }),
        ]),
        el('div', { className: 'kpi-card' }, [
          el('div', { className: 'kpi-label', text: 'Maior despesa' }),
          el('div', {
            className: 'kpi-value',
            text: stats.largestExpense ? formatCents(stats.largestExpense.amount_cents) : '—',
          }),
          el('div', {
            className: 'kpi-sub',
            text: stats.largestExpense ? (stats.largestExpense.description || formatDateBr(stats.largestExpense.occurred_on)) : `${stats.transactionCount} lançamentos`,
          }),
        ]),
      ])
    );

    if (stats.transactionCount === 0) {
      target.appendChild(el('div', { className: 'card empty-state', text: 'Nenhum lançamento neste mês.' }));
      return;
    }

    target.appendChild(
      el('section', { className: 'card' }, [
        el('h2', { className: 'card-title', text: 'Despesas por categoria' }),
        el('table', { className: 'data-table' }, [
          el('thead', {}, [
            el('tr', {}, [
              el('th', { text: 'Categoria' }),
              el('th', { className: 'num', text: 'Qtd' }),
              el('th', { className: 'num', text: '%' }),
              el('th', { className: 'num', text: 'Total' }),
            ]),
          ]),
          el(
            'tbody',
            {},
            stats.byCategory.map((c) =>
              el('tr', {}, [
                el('td', { text: c.name }),
                el('td', { className: 'num', text: String(c.count) }),
                el('td', { className: 'num', text: `${c.percent.toFixed(1)}%` }),
                el('td', { className: 'num', text: formatCents(c.amount_cents) }),
              ])
            )
          ),
        ]),
      ])
    );

    target.appendChild(
      el('section', { className: 'card' }, [
        el('h2', { className: 'card-title', text: 'Despesas por método de pagamento' }),
        el('table', { className: 'data-table' }, [
          el('thead', {}, [
            el('tr', {}, [
              el('th', { text: 'Método' }),
              el('th', { className: 'num', text: 'Qtd' }),
              el('th', { className: 'num', text: '%' }),
              el('th', { className: 'num', text: 'Total' }),
            ]),
          ]),
          el(
            'tbody',
            {},
            stats.byMethod.map((m) =>
              el('tr', {}, [
                el('td', { text: m.name }),
                el('td', { className: 'num', text: String(m.count) }),
                el('td', { className: 'num', text: `${m.percent.toFixed(1)}%` }),
                el('td', { className: 'num', text: formatCents(m.amount_cents) }),
              ])
            )
          ),
        ]),
      ])
    );

    const monthTxs = allTxs.filter((t) => String(t.occurred_on).startsWith(month));
    target.appendChild(
      el('section', { className: 'card' }, [
        el('h2', { className: 'card-title', text: `Lançamentos do mês (${monthTxs.length})` }),
        el('table', { className: 'data-table' }, [
          el('thead', {}, [
            el('tr', {}, [
              el('th', { text: 'Data' }),
              el('th', { text: 'Descrição' }),
              el('th', { className: 'num', text: 'Valor' }),
            ]),
          ]),
          el(
            'tbody',
            {},
            monthTxs.map((t) =>
              el('tr', {}, [
                el('td', { text: formatDateBr(t.occurred_on) }),
                el('td', { text: t.description || (t.type === 'income' ? 'Receita' : 'Despesa') }),
                el('td', {
                  className: `num ${t.type === 'income' ? 'text-ok' : 'text-danger'}`,
                  text: `${t.type === 'income' ? '+' : '-'}${formatCents(t.amount_cents)}`,
                }),
              ])
            )
          ),
        ]),
      ])
    );
  }

  function renderYearlyView(target, { allTxs, categories }) {
    const yearly = computeYearlySummary({ transactions: allTxs, categories, year });

    target.appendChild(
      el('div', { className: 'month-bar' }, [
        el('button', {
          type: 'button',
          className: 'btn btn-sm',
          'aria-label': 'Ano anterior',
          onClick: () => {
            year -= 1;
            setState({ currentYear: year });
            renderTab();
          },
        }, [svgIcon('chevLeft')]),
        el('span', { className: 'month-bar-label', text: `Ano ${year}` }),
        el('button', {
          type: 'button',
          className: 'btn btn-sm',
          'aria-label': 'Próximo ano',
          onClick: () => {
            year += 1;
            setState({ currentYear: year });
            renderTab();
          },
        }, [svgIcon('chevRight')]),
      ])
    );

    target.appendChild(
      el('div', { className: 'grid-4' }, [
        el('div', { className: 'kpi-card' }, [
          el('div', { className: 'kpi-label', text: 'Receitas no ano' }),
          el('div', { className: 'kpi-value text-ok', text: formatCents(yearly.totalIncomeCents) }),
        ]),
        el('div', { className: 'kpi-card' }, [
          el('div', { className: 'kpi-label', text: 'Despesas no ano' }),
          el('div', { className: 'kpi-value text-danger', text: formatCents(yearly.totalExpenseCents) }),
          el('div', { className: 'kpi-sub', text: `Média/mês: ${formatCents(yearly.avgMonthlyExpenseCents)}` }),
        ]),
        el('div', { className: 'kpi-card' }, [
          el('div', { className: 'kpi-label', text: 'Mês de maior gasto' }),
          el('div', {
            className: 'kpi-value',
            text: yearly.peakExpenseMonth ? monthShortLabel(yearly.peakExpenseMonth.monthNumber) : '—',
          }),
          el('div', {
            className: 'kpi-sub',
            text: yearly.peakExpenseMonth ? formatCents(yearly.peakExpenseMonth.expenseCents) : 'Sem gastos',
          }),
        ]),
        el('div', { className: 'kpi-card' }, [
          el('div', { className: 'kpi-label', text: 'Categoria líder' }),
          el('div', { className: 'kpi-value', text: yearly.topCategory ? yearly.topCategory.name : '—' }),
          el('div', {
            className: 'kpi-sub',
            text: yearly.topCategory ? formatCents(yearly.topCategory.amount_cents) : 'Sem gastos',
          }),
        ]),
      ])
    );

    // Grafico barras mensais receita x despesa (renderiza mesmo em anos com meses vazios)
    const barCanvas = el('canvas', { 'aria-label': 'Receitas e despesas por mês no ano' });
    target.appendChild(
      el('section', { className: 'card' }, [
        el('h2', { className: 'card-title', text: 'Receitas × Despesas por mês' }),
        el('div', { className: 'chart-box' }, [barCanvas]),
        createHtmlLegend([
          { label: 'Receitas', color: '#34d399' },
          { label: 'Despesas', color: '#f87171' },
        ]),
        el('table', { className: 'data-table' }, [
          el('thead', {}, [
            el('tr', {}, [
              el('th', { text: 'Mês' }),
              el('th', { className: 'num', text: 'Receitas' }),
              el('th', { className: 'num', text: 'Despesas' }),
              el('th', { className: 'num', text: 'Saldo' }),
            ]),
          ]),
          el(
            'tbody',
            {},
            yearly.months.map((m) =>
              el('tr', {}, [
                el('td', { text: monthShortLabel(m.monthNumber) }),
                el('td', { className: 'num text-ok', text: formatCents(m.incomeCents) }),
                el('td', { className: 'num text-danger', text: formatCents(m.expenseCents) }),
                el('td', { className: 'num', text: formatCents(m.balanceCents) }),
              ])
            )
          ),
        ]),
      ])
    );

    mountChart(barCanvas, {
      type: 'bar',
      data: {
        labels: yearly.months.map((m) => monthShortLabel(m.monthNumber)),
        datasets: [
          {
            label: 'Receitas',
            data: yearly.months.map((m) => m.incomeCents / 100),
            backgroundColor: '#34d399',
            borderRadius: 8,
            borderSkipped: false,
            maxBarThickness: 22,
          },
          {
            label: 'Despesas',
            data: yearly.months.map((m) => m.expenseCents / 100),
            backgroundColor: '#f87171',
            borderRadius: 8,
            borderSkipped: false,
            maxBarThickness: 22,
          },
        ],
      },
      options: {
        scales: { y: { beginAtZero: true } },
      },
    });

    // Ranking anual por categoria
    if (yearly.byCategory.length > 0) {
      target.appendChild(
        el('section', { className: 'card' }, [
          el('h2', { className: 'card-title', text: 'Ranking anual de despesas por categoria' }),
          el('table', { className: 'data-table' }, [
            el('thead', {}, [
              el('tr', {}, [
                el('th', { text: 'Categoria' }),
                el('th', { className: 'num', text: '%' }),
                el('th', { className: 'num', text: 'Total no ano' }),
              ]),
            ]),
            el(
              'tbody',
              {},
              yearly.byCategory.map((c) =>
                el('tr', {}, [
                  el('td', {}, [
                    el('span', { className: 'row' }, [
                      colorDot(c.color),
                      c.name,
                    ]),
                  ]),
                  el('td', { className: 'num', text: `${c.percent.toFixed(1)}%` }),
                  el('td', { className: 'num', text: formatCents(c.amount_cents) }),
                ])
              )
            ),
          ]),
        ])
      );
    }
  }

  btnMonthly.addEventListener('click', () => {
    tab = 'monthly';
    renderTab();
  });
  btnYearly.addEventListener('click', () => {
    tab = 'yearly';
    renderTab();
  });

  container.appendChild(el('div', { className: 'segmented mb-4' }, [btnMonthly, btnYearly]));
  container.appendChild(host);
  await renderTab();
}
