// Tela Dashboard — Bento Grid inspirado no modelo de referencia (claro/escuro, 360px e desktop).
import {
  listBudgets,
  listCategories,
  listPaymentMethods,
  listTransactions,
} from '../../repo.js';
import { computeMonthlyDashboard } from '../../stats.js';
import { getState, setState } from '../../store.js';
import { navigate } from '../../router.js';
import { clear, colorDot, el, moneySplitNode, svgIcon } from '../../util/dom.js';
import { formatCents } from '../../util/money.js';
import { currentMonthKey, formatDateBr, monthLabel, shiftMonth } from '../../util/date.js';
import { createHtmlLegend, destroyAllCharts, makeVerticalGradient, mountChart } from '../charts.js';

export async function renderDashboardScreen(container) {
  destroyAllCharts();
  clear(container);

  const st = getState();
  let month = st.currentMonth || currentMonthKey();
  let hideValues = false;

  const monthTitle = el('span', { className: 'month-bar-label', text: monthLabel(month) });
  const contentHost = el('div', { className: 'stack' });

  async function renderMonth() {
    destroyAllCharts();
    clear(contentHost);
    monthTitle.textContent = monthLabel(month);

    const [allTxs, categories, paymentMethods, budgets] = await Promise.all([
      listTransactions(),
      listCategories({ includeArchived: true }),
      listPaymentMethods({ includeArchived: true }),
      listBudgets(),
    ]);

    const stats = computeMonthlyDashboard({
      transactions: allTxs,
      categories,
      paymentMethods,
      budgets,
      month,
    });

    // Comparativo com mes anterior
    let compBadgeText = 'Sem base no mês ant.';
    let compBadgeCls = 'pill';
    if (stats.prevExpenseCents > 0) {
      const sign = stats.deltaExpenseCents >= 0 ? '+' : '-';
      const pct = stats.deltaExpensePercent !== null ? `${Math.abs(stats.deltaExpensePercent).toFixed(1)}%` : '';
      compBadgeText = `${sign}${formatCents(Math.abs(stats.deltaExpenseCents))} (${sign}${pct})`;
      compBadgeCls = stats.deltaExpenseCents <= 0 ? 'pill pill-ok' : 'pill pill-danger';
    }

    // 1. Bento superior:
    // - Card 1 (Wallet Hero branco): Saldo com centavos suavizados + seletor de mes inline + 4 acoes circulares rapidas
    // - Card 2 (Obsidian radial spotlight): Despesas do mes + comparativo + receitas
    // - Card 3 (Anel categoria): Rosca arredondada com total centralizado
    const quickAction = (label, iconName, targetPath, secondary = false) =>
      el(
        'button',
        {
          type: 'button',
          className: 'quick-action-btn',
          onClick: () => navigate(targetPath),
        },
        [
          el('span', { className: `quick-action-circle${secondary ? ' secondary' : ''}` }, [svgIcon(iconName)]),
          el('span', { text: label }),
        ]
      );

    const maskVal = (cents) => (hideValues ? 'R$ •••••' : formatCents(cents));

    const balanceCard = el('section', { className: 'card stack card-between' }, [
      el('div', { className: 'row-between' }, [
        el('span', { className: 'kpi-label', text: 'Saldo do mês' }),
        el('div', { className: 'row' }, [
          el('span', {
            className: 'pill',
            text: `${stats.transactionCount} lanç.`,
          }),
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-ghost btn-sm',
              'aria-label': hideValues ? 'Mostrar valores' : 'Ocultar valores',
              onClick: () => {
                hideValues = !hideValues;
                renderMonth();
              },
            },
            [svgIcon(hideValues ? 'eyeOff' : 'eye')]
          ),
        ]),
      ]),
      el('div', {}, [
        hideValues
          ? el('div', { className: 'kpi-value-xl', text: 'R$ •••••' })
          : moneySplitNode(formatCents(stats.balanceCents), 'kpi-value-xl'),
        el('div', {
          className: `kpi-sub ${stats.balanceCents >= 0 ? 'text-ok' : 'text-danger'}`,
          text: `Receitas: ${maskVal(stats.incomeCents)} • Média/dia: ${maskVal(stats.dailyAvgExpenseCents)}`,
        }),
      ]),
      el('div', { className: 'month-bar-inline' }, [
        el('button', {
          type: 'button',
          className: 'btn btn-ghost btn-sm',
          'aria-label': 'Mês anterior',
          onClick: () => {
            month = shiftMonth(month, -1);
            setState({ currentMonth: month });
            renderMonth();
          },
        }, [svgIcon('chevLeft')]),
        el('span', { className: 'month-bar-label', text: monthLabel(month) }),
        el('button', {
          type: 'button',
          className: 'btn btn-ghost btn-sm',
          'aria-label': 'Próximo mês',
          onClick: () => {
            month = shiftMonth(month, 1);
            setState({ currentMonth: month });
            renderMonth();
          },
        }, [svgIcon('chevRight')]),
      ]),
      el('div', { className: 'quick-actions' }, [
        quickAction('Despesa', 'arrowUp', '/lancar?type=expense', false),
        quickAction('Receita', 'arrowDown', '/lancar?type=income', false),
        quickAction('Metas', 'target', '/metas', true),
        quickAction('Resumos', 'chart', '/resumos', true),
      ]),
    ]);

    const spendingCard = el('section', { className: 'card-obsidian stack card-between' }, [
      el('div', { className: 'row-between' }, [
        el('h2', { className: 'card-title', text: 'Despesas do mês' }),
        el('button', {
          type: 'button',
          className: 'pill pill-on-accent',
          text: 'Ver resumo',
          onClick: () => navigate('/resumos'),
        }),
      ]),
      el('div', { className: 'stack' }, [
        moneySplitNode(formatCents(stats.expenseCents), 'kpi-value-xl'),
        el('div', { className: 'row-wrap' }, [
          el('span', { className: compBadgeCls, text: compBadgeText }),
          el('span', { className: 'muted', text: 'vs mês anterior' }),
        ]),
      ]),
      el('div', { className: 'row-between accent-footer' }, [
        el('span', { className: 'muted', text: 'Receitas do período' }),
        el('strong', { className: 'num', text: formatCents(stats.incomeCents) }),
      ]),
    ]);

    const bentoTop = el('div', { className: 'bento-top' }, [balanceCard, spendingCard]);

    if (stats.transactionCount === 0) {
      bentoTop.appendChild(
        el('section', { className: 'card empty-state' }, [
          el('p', { text: 'Nenhum lançamento neste mês.' }),
          el('button', {
            type: 'button',
            className: 'btn btn-primary btn-sm mt-3',
            text: '+ Novo lançamento',
            onClick: () => navigate('/lancar'),
          }),
        ])
      );
      contentHost.appendChild(bentoTop);
      return;
    }

    // 3o card do Bento Top: Anel de gastos por categoria com total centralizado
    const catCanvas = el('canvas', { 'aria-label': 'Gráfico de despesas por categoria' });
    const ringCard = el('section', { className: 'card' }, [
      el('h2', { className: 'card-title', text: 'Gastos por categoria' }),
      el('div', { className: 'ring-wrap' }, [
        catCanvas,
        el('div', { className: 'ring-center' }, [
          el('div', { className: 'ring-center-value', text: formatCents(stats.expenseCents) }),
          el('div', { className: 'ring-center-label', text: 'Total gasto' }),
        ]),
      ]),
      createHtmlLegend(stats.byCategory.slice(0, 5).map((c) => ({ label: c.name, color: c.color }))),
    ]);
    bentoTop.appendChild(ringCard);
    contentHost.appendChild(bentoTop);

    if (stats.byCategory.length > 0) {
      mountChart(catCanvas, {
        type: 'doughnut',
        data: {
          labels: stats.byCategory.map((c) => c.name),
          datasets: [{
            data: stats.byCategory.map((c) => c.amount_cents / 100),
            backgroundColor: stats.byCategory.map((c) => c.color),
            borderWidth: 3,
            borderColor: 'transparent',
            borderRadius: 10,
            hoverOffset: 8,
          }],
        },
        options: {
          cutout: '73%',
          interaction: { mode: 'nearest', intersect: true },
        },
      });
    }

    // 2. Metas do mes (se existirem)
    if (stats.budgetProgress.length > 0) {
      const budgetCard = el('section', { className: 'card stack' }, [
        el('div', { className: 'row-between' }, [
          el('h2', { className: 'card-title m-0', text: 'Metas do mês' }),
          el('button', {
            type: 'button',
            className: 'btn btn-ghost btn-sm',
            text: 'Gerenciar metas',
            onClick: () => navigate('/metas'),
          }),
        ]),
      ]);

      for (const b of stats.budgetProgress) {
        const pctClamped = Math.min(100, Math.max(0, Math.round(b.percent)));
        budgetCard.appendChild(
          el('div', { className: 'stack' }, [
            el('div', { className: 'row-between' }, [
              el('span', { className: 'row' }, [
                colorDot(b.color),
                b.category_name,
              ]),
              el('span', {
                className: `num ${b.status === 'danger' ? 'text-danger' : b.status === 'warn' ? 'text-warn' : ''}`,
                text: `${formatCents(b.spent_cents)} / ${formatCents(b.limit_cents)} (${b.percent.toFixed(0)}%)`,
              }),
            ]),
            el('progress', {
              className: `budget-progress${b.status !== 'ok' ? ` ${b.status}` : ''}`,
              value: String(pctClamped),
              max: '100',
            }),
          ])
        );
      }
      contentHost.appendChild(budgetCard);
    }

    // 3. Grade de graficos detalhados (Evolucao diaria + Metodos de pagamento + Tabela por categoria)
    const chartsGrid = el('div', { className: 'bento-charts' });

    // Evolucao diaria acumulada (curva suave violeta vs mes anterior tracejado)
    const lineCanvas = el('canvas', { 'aria-label': 'Evolução diária acumulada das despesas' });
    chartsGrid.appendChild(
      el('section', { className: 'card' }, [
        el('h2', { className: 'card-title', text: 'Evolução diária acumulada' }),
        el('div', { className: 'chart-box' }, [lineCanvas]),
        createHtmlLegend([
          { label: monthLabel(stats.month), color: '#3d7bff' },
          { label: monthLabel(stats.prevMonth), color: '#94a3b8' },
        ]),
        el('table', { className: 'data-table' }, [
          el('thead', {}, [
            el('tr', {}, [
              el('th', { text: 'Período' }),
              el('th', { className: 'num', text: 'Total acumulado' }),
            ]),
          ]),
          el('tbody', {}, [
            el('tr', {}, [
              el('td', { text: monthLabel(stats.month) }),
              el('td', { className: 'num', text: formatCents(stats.expenseCents) }),
            ]),
            el('tr', {}, [
              el('td', { text: monthLabel(stats.prevMonth) }),
              el('td', { className: 'num', text: formatCents(stats.prevExpenseCents) }),
            ]),
          ]),
        ]),
      ])
    );

    // Metodos de pagamento (barras arredondadas + tabela)
    if (stats.byMethod.length > 0) {
      const pmCanvas = el('canvas', { 'aria-label': 'Gráfico de despesas por método de pagamento' });
      chartsGrid.appendChild(
        el('section', { className: 'card' }, [
          el('h2', { className: 'card-title', text: 'Gastos por método de pagamento' }),
          el('div', { className: 'chart-box' }, [pmCanvas]),
          createHtmlLegend(stats.byMethod.map((m) => ({ label: m.name, color: m.color }))),
          el('table', { className: 'data-table' }, [
            el('thead', {}, [
              el('tr', {}, [
                el('th', { text: 'Método' }),
                el('th', { className: 'num', text: '%' }),
                el('th', { className: 'num', text: 'Valor' }),
              ]),
            ]),
            el(
              'tbody',
              {},
              stats.byMethod.map((m) =>
                el('tr', {}, [
                  el('td', {}, [
                    el('span', { className: 'row' }, [
                      colorDot(m.color),
                      m.name,
                    ]),
                  ]),
                  el('td', { className: 'num', text: `${m.percent.toFixed(1)}%` }),
                  el('td', { className: 'num', text: formatCents(m.amount_cents) }),
                ])
              )
            ),
          ]),
        ])
      );

      mountChart(pmCanvas, {
        type: 'bar',
        data: {
          labels: stats.byMethod.map((m) => m.name),
          datasets: [{
            label: 'Despesas',
            data: stats.byMethod.map((m) => m.amount_cents / 100),
            backgroundColor: stats.byMethod.map((m, idx) => (idx === 0 ? '#3d7bff' : idx === 1 ? '#0d1117' : m.color)),
            borderRadius: 12,
            borderSkipped: false,
            maxBarThickness: 44,
          }],
        },
        options: {
          scales: {
            y: { beginAtZero: true },
          },
        },
      });
    }

    contentHost.appendChild(chartsGrid);

    mountChart(lineCanvas, {
      type: 'line',
      data: {
        labels: stats.dailyLabels,
        datasets: [
          {
            label: monthLabel(stats.month),
            data: stats.cumulativeCurrent.map((v) => (v === null ? null : v / 100)),
            borderColor: '#3d7bff',
            backgroundColor: makeVerticalGradient(lineCanvas, 'rgba(61, 123, 255, 0.28)', 'rgba(61, 123, 255, 0.0)'),
            borderWidth: 3,
            tension: 0.4,
            fill: true,
            pointRadius: 0,
            pointHoverRadius: 6,
            pointHoverBackgroundColor: '#3d7bff',
            pointHoverBorderColor: '#ffffff',
            pointHoverBorderWidth: 2,
          },
          {
            label: monthLabel(stats.prevMonth),
            data: stats.cumulativePrev.map((v) => (v === null ? null : v / 100)),
            borderColor: '#94a3b8',
            borderWidth: 2,
            borderDash: [5, 4],
            tension: 0.4,
            fill: false,
            pointRadius: 0,
            pointHoverRadius: 4,
          },
        ],
      },
      options: {
        scales: {
          y: { beginAtZero: true },
        },
      },
    });

    // 4. Ultimas movimentacoes do mes (atalho rapido no Dashboard)
    const catMapAll = new Map(categories.map((c) => [c.id, c]));
    const recentMonthTxs = allTxs.filter((t) => String(t.occurred_on).startsWith(month)).slice(0, 5);
    if (recentMonthTxs.length > 0) {
      contentHost.appendChild(
        el('section', { className: 'card stack' }, [
          el('div', { className: 'row-between' }, [
            el('h2', { className: 'card-title m-0', text: 'Últimas movimentações' }),
            el('button', {
              type: 'button',
              className: 'btn btn-ghost btn-sm',
              text: 'Ver todos →',
              onClick: () => navigate('/lancamentos'),
            }),
          ]),
          el('div', { className: 'stack' }, recentMonthTxs.map((tx) => {
            const cat = catMapAll.get(tx.category_id);
            const title = tx.description || (cat ? cat.name : (tx.type === 'income' ? 'Receita' : 'Despesa'));
            return el(
              'button',
              {
                type: 'button',
                className: 'tx-item',
                onClick: () => navigate(`/lancar?id=${encodeURIComponent(tx.id)}`),
              },
              [
                el('div', { className: 'row' }, [
                  colorDot(cat?.color || (tx.type === 'income' ? '#16a34a' : '#ef4444')),
                  el('div', {}, [
                    el('div', { text: title }),
                    el('div', { className: 'tx-meta', text: `${formatDateBr(tx.occurred_on)}${cat ? ` • ${cat.name}` : ''}` }),
                  ]),
                ]),
                el('span', {
                  className: `tx-amount ${tx.type === 'income' ? 'text-ok' : 'text-danger'}`,
                  text: hideValues
                    ? 'R$ •••••'
                    : `${tx.type === 'income' ? '+' : '-'}${formatCents(tx.amount_cents)}`,
                }),
              ]
            );
          })),
        ])
      );
    }

    // 5. Tabela ordenada por categoria (acessibilidade e leitura rapida)
    if (stats.byCategory.length > 0) {
      contentHost.appendChild(
        el('section', { className: 'card' }, [
          el('h2', { className: 'card-title', text: 'Detalhamento por categoria' }),
          el('table', { className: 'data-table' }, [
            el('thead', {}, [
              el('tr', {}, [
                el('th', { text: 'Categoria' }),
                el('th', { className: 'num', text: '%' }),
                el('th', { className: 'num', text: 'Valor' }),
              ]),
            ]),
            el(
              'tbody',
              {},
              stats.byCategory.map((c) =>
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

  const firstName = (st.user?.name || '').split(' ')[0];
  const hero = el('div', { className: 'page-hero' }, [
    el('h1', { text: firstName && st.mode === 'auth' ? `Olá, ${firstName}` : 'Visão geral' }),
    el('button', {
      type: 'button',
      className: 'btn btn-primary',
      text: '+ Novo lançamento',
      onClick: () => navigate('/lancar'),
    }),
  ]);

  container.appendChild(hero);
  container.appendChild(contentHost);
  await renderMonth();
}
