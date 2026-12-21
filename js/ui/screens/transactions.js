// Tela Lancamentos — lista do mes agrupada por dia, busca, filtros e edicao/exclusao.
import {
  listCategories,
  listPaymentMethods,
  listTransactions,
} from '../../repo.js';
import { getState, setState } from '../../store.js';
import { navigate } from '../../router.js';
import { clear, colorDot, el, svgIcon } from '../../util/dom.js';
import { formatCents } from '../../util/money.js';
import {
  currentMonthKey,
  formatDayHeader,
  monthLabel,
  shiftMonth,
} from '../../util/date.js';

export async function renderTransactionsScreen(container) {
  clear(container);

  const st = getState();
  let month = st.currentMonth || currentMonthKey();
  let search = '';
  let filterCat = '';
  let filterPm = '';

  const [allCategories, allMethods] = await Promise.all([
    listCategories({ includeArchived: true }),
    listPaymentMethods({ includeArchived: true }),
  ]);

  const catMap = new Map(allCategories.map((c) => [c.id, c]));
  const pmMap = new Map(allMethods.map((m) => [m.id, m]));

  const monthTitle = el('span', { className: 'month-bar-label', text: monthLabel(month) });
  const listHost = el('div', { className: 'stack', id: 'tx-list' });

  const searchInput = el('input', {
    className: 'input',
    type: 'search',
    placeholder: 'Buscar por descrição…',
    onInput: (e) => {
      search = e.target.value.trim().toLowerCase();
      renderList();
    },
  });

  const catSelect = el(
    'select',
    {
      className: 'select',
      'aria-label': 'Filtrar por categoria',
      onChange: (e) => {
        filterCat = e.target.value;
        renderList();
      },
    },
    [
      el('option', { value: '', text: 'Todas as categorias' }),
      ...allCategories.map((c) => el('option', { value: c.id, text: `${c.name}${c.archived ? ' (arq.)' : ''}` })),
    ]
  );

  const pmSelect = el(
    'select',
    {
      className: 'select',
      'aria-label': 'Filtrar por método',
      onChange: (e) => {
        filterPm = e.target.value;
        renderList();
      },
    },
    [
      el('option', { value: '', text: 'Todos os métodos' }),
      ...allMethods.map((m) => el('option', { value: m.id, text: `${m.name}${m.archived ? ' (arq.)' : ''}` })),
    ]
  );

  async function renderList() {
    clear(listHost);
    monthTitle.textContent = monthLabel(month);

    const txs = await listTransactions({ month });
    const filtered = txs.filter((t) => {
      if (filterCat && t.category_id !== filterCat) return false;
      if (filterPm && t.payment_method_id !== filterPm) return false;
      if (search) {
        const desc = (t.description || '').toLowerCase();
        const catName = (catMap.get(t.category_id)?.name || '').toLowerCase();
        if (!desc.includes(search) && !catName.includes(search)) return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      listHost.appendChild(
        el('div', { className: 'card empty-state' }, [
          el('p', { text: 'Nenhum lançamento encontrado neste mês.' }),
          el('button', {
            type: 'button',
            className: 'btn btn-primary btn-sm mt-3',
            text: 'Lançar agora',
            onClick: () => navigate('/lancar'),
          }),
        ])
      );
      return;
    }

    // Agrupa por dia (occurred_on)
    const groups = new Map();
    for (const tx of filtered) {
      if (!groups.has(tx.occurred_on)) {
        groups.set(tx.occurred_on, []);
      }
      groups.get(tx.occurred_on).push(tx);
    }

    for (const [day, items] of groups.entries()) {
      let dayNet = 0;
      for (const tx of items) {
        dayNet += tx.type === 'income' ? tx.amount_cents : -tx.amount_cents;
      }

      const groupNode = el('section', { className: 'day-group' }, [
        el('div', { className: 'day-header' }, [
          el('span', { text: formatDayHeader(day) }),
          el('span', {
            className: `num ${dayNet >= 0 ? 'text-ok' : 'text-danger'}`,
            text: `${dayNet >= 0 ? '+' : '-'}${formatCents(Math.abs(dayNet))}`,
          }),
        ]),
      ]);

      for (const tx of items) {
        const cat = catMap.get(tx.category_id);
        const pm = pmMap.get(tx.payment_method_id);
        const title = tx.description || (cat ? cat.name : (tx.type === 'income' ? 'Receita' : 'Despesa'));
        const metaParts = [];
        if (cat) metaParts.push(cat.name);
        if (pm) metaParts.push(pm.name);

        const rowBtn = el(
          'button',
          {
            type: 'button',
            className: 'tx-item',
            onClick: () => navigate(`/lancar?id=${encodeURIComponent(tx.id)}`),
          },
          [
            el('div', { className: 'row' }, [
              colorDot(cat?.color || (tx.type === 'income' ? '#16a34a' : '#f0442c')),
              el('div', {}, [
                el('div', { text: title }),
                el('div', { className: 'tx-meta', text: metaParts.join(' • ') || (tx.type === 'income' ? 'Receita' : 'Despesa') }),
              ]),
            ]),
            el('span', {
              className: `tx-amount ${tx.type === 'income' ? 'text-ok' : 'text-danger'}`,
              text: `${tx.type === 'income' ? '+' : '-'}${formatCents(tx.amount_cents)}`,
            }),
          ]
        );
        groupNode.appendChild(rowBtn);
      }

      listHost.appendChild(groupNode);
    }
  }

  const monthBar = el('div', { className: 'month-bar' }, [
    el(
      'button',
      {
        type: 'button',
        className: 'btn btn-sm',
        'aria-label': 'Mês anterior',
        onClick: () => {
          month = shiftMonth(month, -1);
          setState({ currentMonth: month });
          renderList();
        },
      },
      [svgIcon('chevLeft')]
    ),
    monthTitle,
    el(
      'button',
      {
        type: 'button',
        className: 'btn btn-sm',
        'aria-label': 'Próximo mês',
        onClick: () => {
          month = shiftMonth(month, 1);
          setState({ currentMonth: month });
          renderList();
        },
      },
      [svgIcon('chevRight')]
    ),
  ]);

  const filtersCard = el('div', { className: 'card stack' }, [
    searchInput,
    el('div', { className: 'grid-2' }, [catSelect, pmSelect]),
  ]);

  container.appendChild(monthBar);
  container.appendChild(filtersCard);
  container.appendChild(listHost);
  await renderList();
}
