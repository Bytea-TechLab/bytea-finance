// Tela Metas e Planejamento — 3 abas simples: Metas do mes | 5 Contas | Desafio dos Quadradinhos.
import { getMeta, setMeta } from '../../db.js';
import {
  listBudgets,
  listCategories,
  listTransactions,
  saveBudget,
  softDelete,
} from '../../repo.js';
import { computeMonthlyDashboard } from '../../stats.js';
import {
  challengeTotalCents,
  computeChallengeProgress,
  computeFiveRules,
  pickSuggestedNumber,
  targetNForGoalCents,
} from '../../planning.js';
import { scheduleDebouncedSync } from '../../sync.js';
import { getState, setState } from '../../store.js';
import { clear, colorDot, el, svgIcon } from '../../util/dom.js';
import {
  attachMoneyInputFilter,
  formatCents,
  formatCentsInput,
  parseMoneyToCents,
} from '../../util/money.js';
import { currentMonthKey, monthLabel, shiftMonth } from '../../util/date.js';
import { showToast } from '../toast.js';

export async function renderBudgetsScreen(container) {
  clear(container);

  const st = getState();
  let month = st.currentMonth || currentMonthKey();
  let activeTab = 'budgets'; // 'budgets' | 'rules' | 'challenge'
  let challengeFilter = 'all'; // 'all' | 'remaining' | 'checked'
  let highlightedSquare = null;

  const btnTabBudgets = el('button', { type: 'button', text: 'Metas' });
  const btnTabRules = el('button', { type: 'button', text: '5 Contas' });
  const btnTabChallenge = el('button', { type: 'button', text: 'Desafio' });
  const host = el('div', { className: 'stack' });

  function updateTabs() {
    btnTabBudgets.className = activeTab === 'budgets' ? 'active' : '';
    btnTabRules.className = activeTab === 'rules' ? 'active' : '';
    btnTabChallenge.className = activeTab === 'challenge' ? 'active' : '';
  }

  async function renderTab() {
    updateTabs();
    clear(host);

    if (activeTab === 'budgets') {
      await renderMonthlyBudgetsTab(host);
    } else if (activeTab === 'rules') {
      await renderFiveRulesTab(host);
    } else {
      await renderChallengeTab(host);
    }
  }

  // --- ABA 1: METAS DO MES (original preservada) ---
  async function renderMonthlyBudgetsTab(target) {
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

    target.appendChild(
      el('div', { className: 'month-bar' }, [
        el('button', {
          type: 'button',
          className: 'btn btn-ghost btn-sm',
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
          className: 'btn btn-ghost btn-sm',
          'aria-label': 'Próximo mês',
          onClick: () => {
            month = shiftMonth(month, 1);
            setState({ currentMonth: month });
            renderTab();
          },
        }, [svgIcon('chevRight')]),
      ])
    );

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

    target.appendChild(
      el(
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
            await renderTab();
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
      )
    );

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
                  await renderTab();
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

    target.appendChild(listCard);
  }

  // --- ABA 2: AS 5 CONTAS DA PAZ FINANCEIRA ---
  async function renderFiveRulesTab(target) {
    let savedSalary = await getMeta('planning_salary_cents', null);
    if (savedSalary === null) {
      const txs = await listTransactions({ month });
      const monthIncome = txs
        .filter((t) => t.type === 'income')
        .reduce((acc, t) => acc + t.amount_cents, 0);
      savedSalary = monthIncome > 0 ? monthIncome : 500000;
    }

    const salaryInput = el('input', {
      className: 'input',
      type: 'text',
      inputmode: 'decimal',
      id: 'planning-salary',
      value: formatCentsInput(savedSalary),
      placeholder: 'Ex.: 5000,00',
      autocomplete: 'off',
    });
    attachMoneyInputFilter(salaryInput);

    const resultsHost = el('div', { className: 'stack' });

    function renderRulesCards(salaryCents) {
      clear(resultsHost);
      const r = computeFiveRules(salaryCents);

      const items = [
        {
          title: '1. Despesas fixas (teto)',
          formula: 'Salário ÷ 2 (50%)',
          value: formatCents(r.fixedCents),
          desc: 'Máximo recomendado para aluguel, contas, internet e mercado.',
        },
        {
          title: '2. Lazer sem culpa',
          formula: 'Salário × 0,3 (30%)',
          value: formatCents(r.leisureCents),
          desc: 'Teto mensal para restaurantes, viagens, saídas e compras pessoais.',
        },
        {
          title: '3. Investir todo mês',
          formula: 'Salário × 0,2 (20%)',
          value: formatCents(r.investCents),
          desc: 'Separe antes de gastar com o resto para construir patrimônio.',
        },
        {
          title: '4. Reserva de emergência',
          formula: 'Salário × 6 meses',
          value: formatCents(r.emergencyCents),
          desc: '6 meses do seu salário guardados para imprevistos.',
          cta: r.emergencyCents > 0
            ? {
                label: `Usar no Desafio (${targetNForGoalCents(r.emergencyCents)} quadradinhos) →`,
                onClick: async () => {
                  const n = targetNForGoalCents(r.emergencyCents);
                  const cur = (await getMeta('challenge_state', null)) || { targetN: 283, checked: [] };
                  await setMeta('challenge_state', {
                    targetN: n,
                    checked: (cur.checked || []).filter((v) => v <= n),
                  });
                  activeTab = 'challenge';
                  showToast(`Desafio configurado para sua reserva (${n} depósitos)!`);
                  await renderTab();
                },
              }
            : null,
        },
        {
          title: '5. Independência financeira',
          formula: 'Salário × 93 (regra dos 4%/ano)',
          value: formatCents(r.independenceCents),
          desc: 'Referência de patrimônio investido para gerar o equivalente ao seu salário.',
        },
      ];

      for (const item of items) {
        const card = el('div', { className: 'rule-card' }, [
          el('div', { className: 'rule-head' }, [
            el('strong', { text: item.title }),
            el('span', { className: 'rule-value', text: item.value }),
          ]),
          el('span', { className: 'rule-formula', text: item.formula }),
          el('p', { className: 'muted text-sm', text: item.desc }),
        ]);
        if (item.cta) {
          card.appendChild(
            el('button', {
              type: 'button',
              className: 'btn btn-sm mt-3',
              text: item.cta.label,
              onClick: item.cta.onClick,
            })
          );
        }
        resultsHost.appendChild(card);
      }
    }

    salaryInput.addEventListener('input', async () => {
      const cents = parseMoneyToCents(salaryInput.value) ?? 0;
      await setMeta('planning_salary_cents', cents);
      renderRulesCards(cents);
    });

    target.appendChild(
      el('section', { className: 'card stack' }, [
        el('h2', { className: 'card-title m-0', text: 'As 5 contas da paz financeira' }),
        el('p', {
          className: 'muted text-sm',
          text: 'Informe seu salário mensal e veja 5 referências simples para organizar gastos, reserva e investimentos.',
        }),
        el('div', { className: 'field' }, [
          el('label', { for: 'planning-salary', text: 'Seu salário mensal (R$)' }),
          salaryInput,
        ]),
        resultsHost,
      ])
    );

    renderRulesCards(savedSalary);
  }

  // --- ABA 3: DESAFIO DOS QUADRADINHOS (1..283 = R$ 40.186) ---
  async function renderChallengeTab(target) {
    const savedSalary = (await getMeta('planning_salary_cents', 500000)) || 500000;
    const state = (await getMeta('challenge_state', null)) || { targetN: 283, checked: [] };
    const prog = computeChallengeProgress(state.targetN, state.checked);

    const saveChallenge = async (nextN, nextChecked) => {
      await setMeta('challenge_state', { targetN: nextN, checked: nextChecked });
      await renderTab();
    };

    const reserveN = targetNForGoalCents(computeFiveRules(savedSalary).emergencyCents);

    // Card de resumo e presets
    target.appendChild(
      el('section', { className: 'card stack' }, [
        el('div', { className: 'row-between' }, [
          el('h2', { className: 'card-title m-0', text: 'Desafio dos quadradinhos' }),
          el('span', { className: 'pill', text: `${prog.checkedCount}/${prog.targetN}` }),
        ]),
        el('p', {
          className: 'muted text-sm',
          text: 'Cada número riscado é o valor em reais guardado. Não precisa seguir a ordem: dia com folga, risque um número grande; dia apertado, risque um pequeno.',
        }),
        el('div', { className: 'row-wrap' }, [
          el('button', {
            type: 'button',
            className: `btn btn-sm${prog.targetN === 283 ? ' btn-primary' : ''}`,
            text: `R$ 40.186 (1–283)`,
            onClick: () => saveChallenge(283, state.checked.filter((v) => v <= 283)),
          }),
          el('button', {
            type: 'button',
            className: `btn btn-sm${prog.targetN === reserveN && reserveN !== 283 ? ' btn-primary' : ''}`,
            text: `Minha Reserva (1–${reserveN})`,
            onClick: () => saveChallenge(reserveN, state.checked.filter((v) => v <= reserveN)),
          }),
          el('button', {
            type: 'button',
            className: `btn btn-sm${prog.targetN === 100 ? ' btn-primary' : ''}`,
            text: `R$ 5.050 (1–100)`,
            onClick: () => saveChallenge(100, state.checked.filter((v) => v <= 100)),
          }),
        ]),
        el('div', { className: 'card-soft stack' }, [
          el('div', { className: 'row-between' }, [
            el('strong', { className: 'num', text: `${formatCents(prog.savedCents)} guardado` }),
            el('span', { className: 'muted num text-sm', text: `${prog.percent.toFixed(1)}%` }),
          ]),
          el('progress', {
            className: 'budget-progress',
            value: String(Math.min(100, Math.round(prog.percent))),
            max: '100',
          }),
          el('div', { className: 'row-between text-sm muted' }, [
            el('span', { text: `Meta: ${formatCents(prog.totalCents)}` }),
            el('span', { text: `Falta: ${formatCents(prog.remainingCents)}` }),
          ]),
          el('div', { className: 'text-sm muted', text: `Média por depósito: ${formatCents(prog.avgPerDepositCents)}` }),
        ]),
        el('div', { className: 'row-wrap' }, [
          el('button', {
            type: 'button',
            className: 'btn btn-sm',
            text: 'Sugerir: Dia apertado',
            onClick: () => {
              const s = pickSuggestedNumber(prog.targetN, prog.checkedSet, 'small');
              highlightedSquare = s;
              showToast(s ? `Sugestão leve: R$ ${s},00` : 'Desafio concluído!');
              renderTab();
            },
          }),
          el('button', {
            type: 'button',
            className: 'btn btn-sm',
            text: 'Sugerir: Médio',
            onClick: () => {
              const s = pickSuggestedNumber(prog.targetN, prog.checkedSet, 'medium');
              highlightedSquare = s;
              showToast(s ? `Sugestão média: R$ ${s},00` : 'Desafio concluído!');
              renderTab();
            },
          }),
          el('button', {
            type: 'button',
            className: 'btn btn-sm',
            text: 'Sugerir: Dia folgado',
            onClick: () => {
              const s = pickSuggestedNumber(prog.targetN, prog.checkedSet, 'large');
              highlightedSquare = s;
              showToast(s ? `Sugestão grande: R$ ${s},00` : 'Desafio concluído!');
              renderTab();
            },
          }),
        ]),
      ])
    );

    // Filtros + grade de quadradinhos
    const filterRow = el('div', { className: 'row-wrap' }, [
      el('button', {
        type: 'button',
        className: `btn btn-sm${challengeFilter === 'all' ? ' btn-primary' : ''}`,
        text: `Todos (${prog.targetN})`,
        onClick: () => { challengeFilter = 'all'; renderTab(); },
      }),
      el('button', {
        type: 'button',
        className: `btn btn-sm${challengeFilter === 'remaining' ? ' btn-primary' : ''}`,
        text: `Faltam (${prog.remainingCount})`,
        onClick: () => { challengeFilter = 'remaining'; renderTab(); },
      }),
      el('button', {
        type: 'button',
        className: `btn btn-sm${challengeFilter === 'checked' ? ' btn-primary' : ''}`,
        text: `Riscados (${prog.checkedCount})`,
        onClick: () => { challengeFilter = 'checked'; renderTab(); },
      }),
    ]);

    const grid = el('div', { className: 'challenge-grid' });
    for (let i = 1; i <= prog.targetN; i++) {
      const isChecked = prog.checkedSet.has(i);
      if (challengeFilter === 'remaining' && isChecked) continue;
      if (challengeFilter === 'checked' && !isChecked) continue;

      const isSuggested = highlightedSquare === i && !isChecked;
      grid.appendChild(
        el('button', {
          type: 'button',
          className: `sq-btn${isChecked ? ' checked' : ''}${isSuggested ? ' suggested' : ''}`,
          'aria-pressed': isChecked ? 'true' : 'false',
          text: String(i),
          onClick: async () => {
            const nextSet = new Set(prog.checkedSet);
            if (nextSet.has(i)) {
              nextSet.delete(i);
              showToast(`R$ ${i},00 desmarcado.`);
            } else {
              nextSet.add(i);
              if (highlightedSquare === i) highlightedSquare = null;
              showToast(`R$ ${i},00 riscado no desafio!`);
            }
            await saveChallenge(prog.targetN, Array.from(nextSet));
          },
        })
      );
    }

    target.appendChild(
      el('section', { className: 'card stack' }, [
        el('div', { className: 'row-between' }, [
          filterRow,
          prog.checkedCount > 0
            ? el('button', {
                type: 'button',
                className: 'btn btn-ghost btn-sm text-danger',
                text: 'Zerar',
                onClick: () => saveChallenge(prog.targetN, []),
              })
            : null,
        ]),
        grid,
      ])
    );
  }

  btnTabBudgets.addEventListener('click', () => { activeTab = 'budgets'; renderTab(); });
  btnTabRules.addEventListener('click', () => { activeTab = 'rules'; renderTab(); });
  btnTabChallenge.addEventListener('click', () => { activeTab = 'challenge'; renderTab(); });

  container.appendChild(
    el('div', { className: 'segmented mb-4' }, [btnTabBudgets, btnTabRules, btnTabChallenge])
  );
  container.appendChild(host);
  await renderTab();
}
