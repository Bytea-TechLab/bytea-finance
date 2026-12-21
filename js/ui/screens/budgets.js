// Tela Metas — meta mensal por categoria (padrao para todos os meses ou especifica de um mes).
import {
  listBudgets,
  listCategories,
  listTransactions,
  saveBudget,
  softDelete,
} from '../../repo.js';
import { computeMonthlyDashboard } from '../../stats.js';
import { scheduleDebouncedSync } from '../../sync.js';
import { getState, setState } from '../../store.js';
import { clear, colorDot, el, svgIcon } from '../../util/dom.js';
import { attachMoneyInputFilter, formatCents, formatCentsInput, parseMoneyToCents } from '../../util/money.js';
import { currentMonthKey, monthLabel, shiftMonth } from '../../util/date.js';
import { showToast } from '../toast.js';

export async function renderBudgetsScreen(container) {
  clear(container);

  const st = getState();
  let month = st.currentMonth || currentMonthKey();

  const monthTitle = el('span', { className: 'month-bar-label', text: monthLabel(month) });
  const host = el('div', { className: 'stack' });

  async function renderContent() {
    clear(host);
    monthTitle.textContent = monthLabel(month);

    const [categories, budgets, txs] = await Promise.all([
      listCategories({ kind: 'expense' }),
      listBudgets(),
      listTransactions(),
    ]);

    const stats = computeMonthlyDashboard({
      transactions: txs,
      categories,
      paymentMethods: [],
      budgets,
      month,
    });

    // Formulario para criar/atualizar meta
    const catSelect = el(
      'select',
      { className: 'select', id: 'budget-cat' },
      categories.map((c) => el('option', { value: c.id, text: c.name }))
    );

    const scopeSelect = el('select', { className: 'select', id: 'budget-scope' }, [
      el('option', { value: 'default', text: 'Padrão (todos os meses)' }),
      el('option', { value: month, text: `Apenas ${monthLabel(month)}` }),
    ]);

    const amountInput = el('input', {
      className: 'input',
      type: 'text',
      inputmode: 'decimal',
      id: 'budget-amount',
      placeholder: 'Ex.: 800,00',
      autocomplete: 'off',
    });
    attachMoneyInputFilter(amountInput);

    const form = el(
      'form',
      {
        className: 'card stack',
        onSubmit: async (e) => {
          e.preventDefault();
          if (!catSelect.value) {
            showToast('Crie uma categoria de despesa primeiro.');
            return;
          }
          const cents = parseMoneyToCents(amountInput.value);
          if (cents === null || cents <= 0) {
            showToast('Informe um valor válido maior que zero.');
            return;
          }
          const targetMonth = scopeSelect.value === 'default' ? null : scopeSelect.value;
          const existing = budgets.find(
            (b) => b.category_id === catSelect.value && (b.month || null) === targetMonth
          );
          await saveBudget({
            id: existing?.id,
            category_id: catSelect.value,
            month: targetMonth,
            amount_cents: cents,
          });
          scheduleDebouncedSync();
          showToast('Meta salva!');
          await renderContent();
        },
      },
      [
        el('h2', { className: 'card-title', text: 'Definir meta mensal' }),
        el('div', { className: 'grid-2' }, [
          el('div', { className: 'field' }, [el('label', { for: 'budget-cat', text: 'Categoria' }), catSelect]),
          el('div', { className: 'field' }, [el('label', { for: 'budget-scope', text: 'Aplicação' }), scopeSelect]),
        ]),
        el('div', { className: 'field' }, [el('label', { for: 'budget-amount', text: 'Limite (R$)' }), amountInput]),
        el('button', { type: 'submit', className: 'btn btn-primary', text: 'Salvar meta' }),
      ]
    );

    host.appendChild(form);

    // Lista de metas efetivas do mes
    const listCard = el('section', { className: 'card stack' }, [
      el('h2', { className: 'card-title', text: `Acompanhamento em ${monthLabel(month)}` }),
    ]);

    if (stats.budgetProgress.length === 0) {
      listCard.appendChild(el('p', { className: 'muted', text: 'Nenhuma meta definida ainda.' }));
    } else {
      for (const b of stats.budgetProgress) {
        const pctClamped = Math.min(100, Math.max(0, Math.round(b.percent)));
        const alertLabel =
          b.status === 'danger'
            ? 'Limite excedido (100%+)'
            : b.status === 'warn'
              ? 'Atenção: acima de 80%'
              : 'Dentro da meta';

        listCard.appendChild(
          el('div', { className: 'card-soft stack' }, [
            el('div', { className: 'row-between' }, [
              el('div', { className: 'row' }, [
                colorDot(b.color),
                el('strong', { text: b.category_name }),
                el('span', { className: 'pill', text: b.month ? 'Mês específico' : 'Padrão' }),
              ]),
              el('button', {
                type: 'button',
                className: 'btn btn-ghost btn-sm text-danger',
                text: 'Remover',
                onClick: async () => {
                  await softDelete('budgets', b.id);
                  scheduleDebouncedSync();
                  showToast('Meta removida.');
                  await renderContent();
                },
              }),
            ]),
            el('div', { className: 'row-between' }, [
              el('span', {
                className: b.status === 'danger' ? 'text-danger' : b.status === 'warn' ? 'text-warn' : 'muted',
                text: alertLabel,
              }),
              el('span', {
                className: 'num',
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
    }

    host.appendChild(listCard);
  }

  container.appendChild(
    el('div', { className: 'month-bar' }, [
      el('button', {
        type: 'button',
        className: 'btn btn-sm',
        'aria-label': 'Mês anterior',
        onClick: () => {
          month = shiftMonth(month, -1);
          setState({ currentMonth: month });
          renderContent();
        },
      }, [svgIcon('chevLeft')]),
      monthTitle,
      el('button', {
        type: 'button',
        className: 'btn btn-sm',
        'aria-label': 'Próximo mês',
        onClick: () => {
          month = shiftMonth(month, 1);
          setState({ currentMonth: month });
          renderContent();
        },
      }, [svgIcon('chevRight')]),
    ])
  );
  container.appendChild(host);
  await renderContent();
}
