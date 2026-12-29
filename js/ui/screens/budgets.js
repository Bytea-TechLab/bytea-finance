// Tela Metas e Planejamento — 4 abas: Metas | 5 Contas | Desafio | Recorrentes.
import { getMeta, setMeta } from '../../db.js';
import {
  listBudgets,
  listCategories,
  listPaymentMethods,
  listTransactions,
  saveBudget,
  saveTransaction,
  softDelete,
} from '../../repo.js';
import { computeMonthlyDashboard } from '../../stats.js';
import {
  computeChallengeProgress,
  computeFiveRules,
  evaluateRecurringStatus,
  pickSuggestedNumber,
  squareAmountCents,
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
import { currentMonthKey, formatDateBr, monthLabel, pad2, shiftMonth, todayLocal } from '../../util/date.js';
import { generateUuid } from '../../util/uuid.js';
import { showToast } from '../toast.js';

export async function renderBudgetsScreen(container) {
  clear(container);

  const st = getState();
  let month = st.currentMonth || currentMonthKey();
  let activeTab = 'budgets'; // 'budgets' | 'rules' | 'challenge' | 'recurring'
  let challengeFilter = 'all';
  let highlightedSquare = null;

  const btnTabBudgets = el('button', { type: 'button', text: 'Metas' });
  const btnTabRules = el('button', { type: 'button', text: '5 Contas' });
  const btnTabChallenge = el('button', { type: 'button', text: 'Desafio' });
  const btnTabRecurring = el('button', { type: 'button', text: 'Recorrentes' });
  const host = el('div', { className: 'stack' });

  function updateTabs() {
    btnTabBudgets.className = activeTab === 'budgets' ? 'active' : '';
    btnTabRules.className = activeTab === 'rules' ? 'active' : '';
    btnTabChallenge.className = activeTab === 'challenge' ? 'active' : '';
    btnTabRecurring.className = activeTab === 'recurring' ? 'active' : '';
  }

  async function renderTab() {
    updateTabs();
    clear(host);

    if (activeTab === 'budgets') await renderMonthlyBudgetsTab(host);
    else if (activeTab === 'rules') await renderFiveRulesTab(host);
    else if (activeTab === 'challenge') await renderChallengeTab(host);
    else await renderRecurringTab(host);
  }

  // --- ABA 1: METAS DO MES ---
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

  // --- ABA 2: AS 5 CONTAS DA PAZ FINANCEIRA (personalizaveis, sugestao educativa) ---
  async function renderFiveRulesTab(target) {
    let savedSalary = await getMeta('planning_salary_cents', null);
    if (savedSalary === null) {
      const txs = await listTransactions({ month });
      const monthIncome = txs.filter((t) => t.type === 'income').reduce((acc, t) => acc + t.amount_cents, 0);
      savedSalary = monthIncome > 0 ? monthIncome : 500000;
    }

    const savedCustom = (await getMeta('planning_rules_custom', null)) || {
      fixedPct: 50,
      leisurePct: 30,
      investPct: 20,
      emergencyMonths: 6,
      independenceMult: 93,
    };

    const salaryInput = el('input', {
      className: 'input',
      type: 'text',
      inputmode: 'decimal',
      id: 'planning-salary',
      value: formatCentsInput(savedSalary),
      autocomplete: 'off',
    });
    attachMoneyInputFilter(salaryInput);

    const fixedInput = el('input', { className: 'input', type: 'number', min: '0', max: '100', value: String(savedCustom.fixedPct) });
    const leisureInput = el('input', { className: 'input', type: 'number', min: '0', max: '100', value: String(savedCustom.leisurePct) });
    const investInput = el('input', { className: 'input', type: 'number', min: '0', max: '100', value: String(savedCustom.investPct) });
    const monthsInput = el('input', { className: 'input', type: 'number', min: '1', max: '36', value: String(savedCustom.emergencyMonths) });

    const resultsHost = el('div', { className: 'stack' });

    function readCustom() {
      return {
        fixedPct: Number(fixedInput.value) || 0,
        leisurePct: Number(leisureInput.value) || 0,
        investPct: Number(investInput.value) || 0,
        emergencyMonths: Number(monthsInput.value) || 6,
        independenceMult: 93,
      };
    }

    function renderRulesCards() {
      clear(resultsHost);
      const cents = parseMoneyToCents(salaryInput.value) ?? 0;
      const custom = readCustom();
      const r = computeFiveRules(cents, custom);

      const items = [
        {
          title: '1. Despesas fixas (referência)',
          formula: `${r.fixedPct}% da renda`,
          value: formatCents(r.fixedCents),
          desc: 'Aluguel, contas, internet e mercado.',
        },
        {
          title: '2. Lazer sem culpa',
          formula: `${r.leisurePct}% da renda`,
          value: formatCents(r.leisureCents),
          desc: 'Restaurantes, viagens e saídas.',
        },
        {
          title: '3. Investimentos mensais',
          formula: `${r.investPct}% da renda`,
          value: formatCents(r.investCents),
          desc: 'Separe antes de gastar com o resto.',
        },
        {
          title: '4. Reserva de emergência',
          formula: `${r.emergencyMonths} meses de renda`,
          value: formatCents(r.emergencyCents),
          desc: 'Segurança para imprevistos.',
          cta: r.emergencyCents > 0
            ? {
                label: `Criar Desafio da Reserva (${targetNForGoalCents(r.emergencyCents)} quadradinhos) →`,
                onClick: async () => {
                  const n = targetNForGoalCents(r.emergencyCents);
                  await setMeta('challenge_state', {
                    title: 'Minha Reserva de Emergência',
                    targetN: n,
                    unitCents: null,
                    frequency: 'Diária / livre',
                    checked: [],
                    history: [],
                  });
                  activeTab = 'challenge';
                  showToast(`Desafio da reserva configurado (1 até ${n})!`);
                  await renderTab();
                },
              }
            : null,
        },
        {
          title: '5. Independência financeira',
          formula: `Renda × ${r.independenceMult} (regra dos 4%/ano)`,
          value: formatCents(r.independenceCents),
          desc: 'Patrimônio de referência para viver de renda.',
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
            el('button', { type: 'button', className: 'btn btn-sm mt-3', text: item.cta.label, onClick: item.cta.onClick })
          );
        }
        resultsHost.appendChild(card);
      }
    }

    const persistRules = async () => {
      const cents = parseMoneyToCents(salaryInput.value) ?? 0;
      await setMeta('planning_salary_cents', cents);
      await setMeta('planning_rules_custom', readCustom());
      renderRulesCards();
    };

    salaryInput.addEventListener('input', persistRules);
    fixedInput.addEventListener('input', persistRules);
    leisureInput.addEventListener('input', persistRules);
    investInput.addEventListener('input', persistRules);
    monthsInput.addEventListener('input', persistRules);

    target.appendChild(
      el('section', { className: 'card stack' }, [
        el('h2', { className: 'card-title m-0', text: 'As 5 contas da paz financeira' }),
        el('p', {
          className: 'muted text-sm',
          text: 'Referência educativa personalizável (sugestão inicial 50/30/20 + 6 meses). Estes valores são apenas sugestões e nunca bloqueiam nenhum lançamento.',
        }),
        el('div', { className: 'field' }, [
          el('label', { for: 'planning-salary', text: 'Sua renda mensal (R$)' }),
          salaryInput,
        ]),
        el('div', { className: 'grid-4' }, [
          el('div', { className: 'field' }, [el('label', { text: 'Fixas (%)' }), fixedInput]),
          el('div', { className: 'field' }, [el('label', { text: 'Lazer (%)' }), leisureInput]),
          el('div', { className: 'field' }, [el('label', { text: 'Investir (%)' }), investInput]),
          el('div', { className: 'field' }, [el('label', { text: 'Reserva (meses)' }), monthsInput]),
        ]),
        resultsHost,
      ])
    );

    renderRulesCards();
  }

  // --- ABA 3: DESAFIO DOS QUADRADINHOS (personalizavel + historico sem duplicidade) ---
  async function renderChallengeTab(target) {
    const savedSalary = (await getMeta('planning_salary_cents', 500000)) || 500000;
    const raw = (await getMeta('challenge_state', null)) || {};
    const state = {
      title: raw.title || 'Desafio R$ 40.186',
      targetN: raw.targetN || 283,
      unitCents: raw.unitCents || null,
      frequency: raw.frequency || 'Livre / diária',
      checked: Array.isArray(raw.checked) ? raw.checked : [],
      history: Array.isArray(raw.history) ? raw.history : [],
    };
    const prog = computeChallengeProgress(state.targetN, state.checked, state.unitCents);
    const reserveN = targetNForGoalCents(computeFiveRules(savedSalary).emergencyCents);

    const saveChallenge = async (nextState) => {
      await setMeta('challenge_state', nextState);
      await renderTab();
    };

    // Form para personalizar desafio
    const customCountInput = el('input', { className: 'input', type: 'number', min: '5', max: '500', value: String(state.targetN) });
    const customUnitInput = el('input', {
      className: 'input',
      type: 'text',
      inputmode: 'decimal',
      placeholder: 'Vazio = 1..N progressivo',
      value: state.unitCents ? formatCentsInput(state.unitCents) : '',
    });
    attachMoneyInputFilter(customUnitInput);
    const customFreqSelect = el('select', { className: 'select' }, [
      el('option', { value: 'Livre / diária', text: 'Frequência: Livre / diária', selected: state.frequency === 'Livre / diária' }),
      el('option', { value: 'Semanal', text: 'Frequência: Semanal', selected: state.frequency === 'Semanal' }),
      el('option', { value: 'Mensal', text: 'Frequência: Mensal', selected: state.frequency === 'Mensal' }),
    ]);

    target.appendChild(
      el('section', { className: 'card stack' }, [
        el('div', { className: 'row-between' }, [
          el('h2', { className: 'card-title m-0', text: state.title }),
          el('span', { className: 'pill', text: `${prog.checkedCount}/${prog.targetN}` }),
        ]),
        el('p', {
          className: 'muted text-sm',
          text: 'Selecione qualquer quadradinho fora de ordem. Cada quadradinho só é contabilizado uma vez.',
        }),
        el('div', { className: 'row-wrap' }, [
          el('button', {
            type: 'button',
            className: `btn btn-sm${prog.targetN === 283 && !prog.unitCents ? ' btn-primary' : ''}`,
            text: 'Referência R$ 40.186 (1–283)',
            onClick: () => saveChallenge({ title: 'Desafio R$ 40.186', targetN: 283, unitCents: null, frequency: 'Livre / diária', checked: state.checked.filter((v) => v <= 283), history: state.history }),
          }),
          el('button', {
            type: 'button',
            className: `btn btn-sm${prog.targetN === reserveN && !prog.unitCents && reserveN !== 283 ? ' btn-primary' : ''}`,
            text: `Minha Reserva (1–${reserveN})`,
            onClick: () => saveChallenge({ title: 'Minha Reserva de Emergência', targetN: reserveN, unitCents: null, frequency: 'Livre / diária', checked: state.checked.filter((v) => v <= reserveN), history: state.history }),
          }),
          el('button', {
            type: 'button',
            className: `btn btn-sm${prog.targetN === 100 && !prog.unitCents ? ' btn-primary' : ''}`,
            text: 'Rápido R$ 5.050 (1–100)',
            onClick: () => saveChallenge({ title: 'Desafio R$ 5.050', targetN: 100, unitCents: null, frequency: 'Livre / diária', checked: state.checked.filter((v) => v <= 100), history: state.history }),
          }),
        ]),
        el('div', { className: 'grid-2' }, [
          el('div', { className: 'field' }, [el('label', { text: 'Qtd. de quadradinhos (5–500)' }), customCountInput]),
          el('div', { className: 'field' }, [el('label', { text: 'Valor fixo (opcional)' }), customUnitInput]),
        ]),
        el('div', { className: 'row-wrap' }, [
          customFreqSelect,
          el('button', {
            type: 'button',
            className: 'btn btn-sm',
            text: 'Aplicar configuração',
            onClick: () => {
              const n = Math.max(5, Math.min(500, Number(customCountInput.value) || 283));
              const u = customUnitInput.value.trim() ? parseMoneyToCents(customUnitInput.value) : null;
              saveChallenge({
                title: u ? `Desafio Personalizado (${n}× ${formatCents(u)})` : `Desafio Personalizado (1–${n})`,
                targetN: n,
                unitCents: u && u > 0 ? u : null,
                frequency: customFreqSelect.value,
                checked: state.checked.filter((v) => v <= n),
                history: state.history,
              });
              showToast('Desafio personalizado aplicado!');
            },
          }),
        ]),
        el('div', { className: 'card-soft stack' }, [
          el('div', { className: 'row-between' }, [
            el('strong', { className: 'num', text: `${formatCents(prog.savedCents)} acumulado` }),
            el('span', { className: 'muted num text-sm', text: `${prog.percent.toFixed(1)}%` }),
          ]),
          el('progress', {
            className: 'budget-progress',
            value: String(Math.min(100, Math.round(prog.percent))),
            max: '100',
          }),
          el('div', { className: 'row-between text-sm muted' }, [
            el('span', { text: `Meta: ${formatCents(prog.totalCents)}` }),
            el('span', { text: `Restante: ${formatCents(prog.remainingCents)}` }),
          ]),
          el('div', { className: 'text-sm muted', text: `Frequência: ${state.frequency} • Média: ${formatCents(prog.avgPerDepositCents)}` }),
        ]),
        el('div', { className: 'row-wrap' }, [
          el('button', {
            type: 'button',
            className: 'btn btn-sm',
            text: 'Sugerir: Apertado',
            onClick: () => {
              const s = pickSuggestedNumber(prog.targetN, prog.checkedSet, 'small');
              highlightedSquare = s;
              showToast(s ? `Sugestão leve: #${s} (${formatCents(squareAmountCents(s, prog.unitCents))})` : 'Concluído!');
              renderTab();
            },
          }),
          el('button', {
            type: 'button',
            className: 'btn btn-sm',
            text: 'Médio',
            onClick: () => {
              const s = pickSuggestedNumber(prog.targetN, prog.checkedSet, 'medium');
              highlightedSquare = s;
              showToast(s ? `Sugestão média: #${s} (${formatCents(squareAmountCents(s, prog.unitCents))})` : 'Concluído!');
              renderTab();
            },
          }),
          el('button', {
            type: 'button',
            className: 'btn btn-sm',
            text: 'Folgado',
            onClick: () => {
              const s = pickSuggestedNumber(prog.targetN, prog.checkedSet, 'large');
              highlightedSquare = s;
              showToast(s ? `Sugestão grande: #${s} (${formatCents(squareAmountCents(s, prog.unitCents))})` : 'Concluído!');
              renderTab();
            },
          }),
        ]),
      ])
    );

    // Grade interativa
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
        text: `Disponíveis (${prog.remainingCount})`,
        onClick: () => { challengeFilter = 'remaining'; renderTab(); },
      }),
      el('button', {
        type: 'button',
        className: `btn btn-sm${challengeFilter === 'checked' ? ' btn-primary' : ''}`,
        text: `Concluídos (${prog.checkedCount})`,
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
            let nextHistory = [...state.history];
            const valCents = squareAmountCents(i, prog.unitCents);
            if (nextSet.has(i)) {
              nextSet.delete(i);
              nextHistory = nextHistory.filter((h) => h.num !== i);
              showToast(`Quadradinho #${i} desmarcado.`);
            } else {
              nextSet.add(i);
              nextHistory = [{ num: i, amount_cents: valCents, at: todayLocal() }, ...nextHistory.filter((h) => h.num !== i)].slice(0, 50);
              if (highlightedSquare === i) highlightedSquare = null;
              showToast(`${formatCents(valCents)} registrado no desafio!`);
            }
            await saveChallenge({ ...state, checked: Array.from(nextSet), history: nextHistory });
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
                onClick: () => saveChallenge({ ...state, checked: [], history: [] }),
              })
            : null,
        ]),
        grid,
      ])
    );

    // Historico de contribuicoes
    if (state.history.length > 0) {
      target.appendChild(
        el('section', { className: 'card stack' }, [
          el('h2', { className: 'card-title m-0', text: 'Histórico recente de contribuições' }),
          el('table', { className: 'data-table' }, [
            el('thead', {}, [
              el('tr', {}, [
                el('th', { text: 'Data' }),
                el('th', { text: 'Quadradinho' }),
                el('th', { className: 'num', text: 'Valor' }),
              ]),
            ]),
            el(
              'tbody',
              {},
              state.history.slice(0, 10).map((h) =>
                el('tr', {}, [
                  el('td', { text: formatDateBr(h.at) }),
                  el('td', { text: `#${h.num}` }),
                  el('td', { className: 'num text-ok', text: formatCents(h.amount_cents) }),
                ])
              )
            ),
          ]),
        ])
      );
    }
  }

  // --- ABA 4: CONTAS RECORRENTES (despesas e receitas com alerta de vencimento e 1 toque para lancar) ---
  async function renderRecurringTab(target) {
    const [categories, methods] = await Promise.all([
      listCategories(),
      listPaymentMethods(),
    ]);
    const list = (await getMeta('recurring_items', [])) || [];
    const curMonth = currentMonthKey();
    const todayDay = new Date().getDate();

    const nameInput = el('input', { className: 'input', type: 'text', maxlength: '80', placeholder: 'Ex.: Aluguel, Internet, Salário…' });
    const typeSelect = el('select', { className: 'select' }, [
      el('option', { value: 'expense', text: 'Despesa recorrente' }),
      el('option', { value: 'income', text: 'Receita recorrente' }),
    ]);
    const amountInput = el('input', { className: 'input', type: 'text', inputmode: 'decimal', placeholder: 'Valor (ex.: 150,00)' });
    attachMoneyInputFilter(amountInput);
    const dueInput = el('input', { className: 'input', type: 'number', min: '1', max: '28', value: '5' });
    const freqSelect = el('select', { className: 'select' }, [
      el('option', { value: 'Mensal', text: 'Mensal' }),
      el('option', { value: 'Semanal', text: 'Semanal' }),
      el('option', { value: 'Anual', text: 'Anual' }),
    ]);
    const pmSelect = el(
      'select',
      { className: 'select' },
      methods.map((m) => el('option', { value: m.id, text: m.name }))
    );

    target.appendChild(
      el(
        'form',
        {
          className: 'card stack',
          onSubmit: async (e) => {
            e.preventDefault();
            const cents = parseMoneyToCents(amountInput.value);
            if (!nameInput.value.trim() || cents === null || cents <= 0) {
              showToast('Informe nome e valor válidos.');
              return;
            }
            const next = [
              ...list,
              {
                id: generateUuid(),
                name: nameInput.value.trim(),
                type: typeSelect.value,
                amount_cents: cents,
                dueDay: Math.max(1, Math.min(28, Number(dueInput.value) || 5)),
                frequency: freqSelect.value,
                payment_method_id: pmSelect.value || null,
                category_id: categories.find((c) => c.kind === typeSelect.value)?.id || null,
                launchedMonths: [],
              },
            ];
            await setMeta('recurring_items', next);
            showToast('Conta recorrente salva!');
            await renderTab();
          },
        },
        [
          el('h2', { className: 'card-title m-0', text: 'Nova conta recorrente' }),
          el('div', { className: 'grid-2' }, [
            el('div', { className: 'field' }, [el('label', { text: 'Descrição' }), nameInput]),
            el('div', { className: 'field' }, [el('label', { text: 'Tipo' }), typeSelect]),
          ]),
          el('div', { className: 'grid-4' }, [
            el('div', { className: 'field' }, [el('label', { text: 'Valor (R$)' }), amountInput]),
            el('div', { className: 'field' }, [el('label', { text: 'Dia venc.' }), dueInput]),
            el('div', { className: 'field' }, [el('label', { text: 'Frequência' }), freqSelect]),
            el('div', { className: 'field' }, [el('label', { text: 'Método' }), pmSelect]),
          ]),
          el('button', { type: 'submit', className: 'btn btn-primary', text: 'Adicionar recorrente' }),
        ]
      )
    );

    const card = el('section', { className: 'card stack' }, [
      el('h2', { className: 'card-title m-0', text: `Recorrentes (${list.length})` }),
    ]);

    if (list.length === 0) {
      card.appendChild(el('p', { className: 'muted text-sm', text: 'Nenhuma conta recorrente cadastrada ainda.' }));
    } else {
      for (const item of list) {
        const stInfo = evaluateRecurringStatus(item, curMonth, todayDay);
        const badgeCls =
          stInfo.status === 'launched'
            ? 'pill pill-ok'
            : stInfo.status === 'overdue'
              ? 'pill pill-danger'
              : stInfo.status === 'due_soon'
                ? 'pill pill-warn'
                : 'pill';

        card.appendChild(
          el('div', { className: 'card-soft stack' }, [
            el('div', { className: 'row-between' }, [
              el('div', {}, [
                el('strong', { text: item.name }),
                el('div', { className: 'muted text-sm', text: `${item.frequency} • ${item.type === 'income' ? 'Receita' : 'Despesa'}` }),
              ]),
              el('strong', {
                className: `num ${item.type === 'income' ? 'text-ok' : 'text-danger'}`,
                text: formatCents(item.amount_cents),
              }),
            ]),
            el('div', { className: 'row-between' }, [
              el('span', { className: badgeCls, text: stInfo.label }),
              el('div', { className: 'row' }, [
                stInfo.status !== 'launched'
                  ? el('button', {
                      type: 'button',
                      className: 'btn btn-primary btn-sm',
                      text: 'Lançar este mês',
                      onClick: async () => {
                        const occ = `${curMonth}-${pad2(item.dueDay)}`;
                        await saveTransaction({
                          type: item.type,
                          amount_cents: item.amount_cents,
                          occurred_on: occ,
                          category_id: item.category_id,
                          payment_method_id: item.type === 'expense' ? (item.payment_method_id || methods[0]?.id || null) : null,
                          description: item.name,
                          notes: `Lançado via Recorrentes (${item.frequency})`,
                        });
                        const updated = list.map((x) =>
                          x.id === item.id
                            ? { ...x, launchedMonths: [...(x.launchedMonths || []), curMonth] }
                            : x
                        );
                        await setMeta('recurring_items', updated);
                        scheduleDebouncedSync();
                        showToast(`${item.name} lançada em ${monthLabel(curMonth)}!`);
                        await renderTab();
                      },
                    })
                  : null,
                el('button', {
                  type: 'button',
                  className: 'btn btn-ghost btn-sm text-danger',
                  text: 'Remover',
                  onClick: async () => {
                    await setMeta('recurring_items', list.filter((x) => x.id !== item.id));
                    showToast('Recorrente removida.');
                    await renderTab();
                  },
                }),
              ]),
            ]),
          ])
        );
      }
    }

    target.appendChild(card);
  }

  btnTabBudgets.addEventListener('click', () => { activeTab = 'budgets'; renderTab(); });
  btnTabRules.addEventListener('click', () => { activeTab = 'rules'; renderTab(); });
  btnTabChallenge.addEventListener('click', () => { activeTab = 'challenge'; renderTab(); });
  btnTabRecurring.addEventListener('click', () => { activeTab = 'recurring'; renderTab(); });

  container.appendChild(
    el('div', { className: 'segmented mb-4' }, [btnTabBudgets, btnTabRules, btnTabChallenge, btnTabRecurring])
  );
  container.appendChild(host);
  await renderTab();
}
