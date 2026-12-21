// Tela Lancar — limpa, minimalista, com teclado numerico integrado (sem chance de letras).
import { getById } from '../../db.js';
import {
  getRecentPaymentMethodIds,
  listCategories,
  listPaymentMethods,
  saveTransaction,
  softDelete,
  restoreSoftDelete,
} from '../../repo.js';
import { scheduleDebouncedSync } from '../../sync.js';
import { MAX_AMOUNT_CENTS } from '../../config.js';
import { navigate } from '../../router.js';
import { clear, el, svgIcon } from '../../util/dom.js';
import {
  attachMoneyInputFilter,
  formatCentsInput,
  parseMoneyToCents,
  sanitizeMoneyInput,
} from '../../util/money.js';
import { formatDateBr, isValidDateStr, todayLocal } from '../../util/date.js';
import { showToast } from '../toast.js';

export async function renderAddScreen(container, { params }) {
  clear(container);

  const editId = params.get('id') || null;
  const existing = editId ? await getById('transactions', editId) : null;
  const isEdit = Boolean(existing && existing.deleted_at === null);

  const [allCategories, allMethods, recentPmIds] = await Promise.all([
    listCategories({ includeArchived: isEdit }),
    listPaymentMethods({ includeArchived: isEdit }),
    getRecentPaymentMethodIds(),
  ]);

  const sortedMethods = [...allMethods].sort((a, b) => {
    const ia = recentPmIds.indexOf(a.id);
    const ib = recentPmIds.indexOf(b.id);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.sort_order - b.sort_order;
  });

  const initialType = params.get('type') === 'income' ? 'income' : 'expense';
  let type = isEdit ? existing.type : initialType;
  let selectedCatId = isEdit ? existing.category_id : null;
  let selectedPmId = isEdit ? existing.payment_method_id : (sortedMethods[0]?.id || null);

  const errorBox = el('div', { className: 'error-box hidden', role: 'alert' });

  const btnExp = el('button', { type: 'button', text: 'Despesa' });
  const btnInc = el('button', { type: 'button', text: 'Receita' });

  const amountInput = el('input', {
    className: 'amount-input',
    type: 'text',
    inputmode: 'none',
    pattern: '[0-9.,]*',
    id: 'tx-amount',
    'aria-label': 'Valor em reais',
    placeholder: '0,00',
    value: isEdit ? formatCentsInput(existing.amount_cents) : '',
    autocomplete: 'off',
  });
  attachMoneyInputFilter(amountInput);

  const subtitleNode = el('div', { className: 'amount-subtitle' });

  const catSelect = el('select', {
    className: 'add-meta-select',
    id: 'tx-category',
    'aria-label': 'Categoria',
    onChange: (e) => {
      selectedCatId = e.target.value || null;
      updateSubtitle();
    },
  });

  const pmSelect = el('select', {
    className: 'add-meta-select',
    id: 'tx-method',
    'aria-label': 'Método de pagamento',
    onChange: (e) => {
      selectedPmId = e.target.value || null;
      updateSubtitle();
    },
  });

  const dateInput = el('input', {
    className: 'input',
    type: 'date',
    id: 'tx-date',
    'aria-label': 'Data',
    value: isEdit ? existing.occurred_on : todayLocal(),
    required: true,
    onChange: () => updateSubtitle(),
  });

  const descInput = el('input', {
    className: 'input',
    type: 'text',
    id: 'tx-desc',
    'aria-label': 'Descrição',
    maxlength: '255',
    placeholder: 'Descrição (opcional)',
    value: isEdit ? existing.description : '',
  });

  const notesInput = el('textarea', {
    className: 'textarea',
    id: 'tx-notes',
    placeholder: 'Observações (opcional)',
  });
  notesInput.value = isEdit && existing.notes ? existing.notes : '';

  const notesField = el('div', { className: `field${isEdit && existing.notes ? '' : ' hidden'}` }, [
    notesInput,
  ]);

  const toggleNotesBtn = el('button', {
    type: 'button',
    className: `btn btn-ghost btn-sm${isEdit && existing.notes ? ' hidden' : ''}`,
    text: '+ Nota',
    onClick: () => {
      notesField.classList.remove('hidden');
      toggleNotesBtn.classList.add('hidden');
      notesInput.focus();
    },
  });

  function setError(msg) {
    if (!msg) {
      errorBox.classList.add('hidden');
      errorBox.textContent = '';
    } else {
      errorBox.textContent = msg;
      errorBox.classList.remove('hidden');
    }
  }

  function updateSubtitle() {
    const catName = allCategories.find((c) => c.id === selectedCatId)?.name || 'Sem categoria';
    const pmName = sortedMethods.find((m) => m.id === selectedPmId)?.name || (type === 'income' ? 'Sem método' : 'Escolha método');
    subtitleNode.textContent = `${catName} • ${pmName} • ${formatDateBr(dateInput.value)}`;
  }

  function populateSelectors() {
    btnExp.className = type === 'expense' ? 'active-expense' : '';
    btnInc.className = type === 'income' ? 'active-income' : '';

    clear(catSelect);
    const catsForKind = allCategories.filter((c) => c.kind === type && (!c.archived || c.id === selectedCatId));
    if (selectedCatId && !catsForKind.some((c) => c.id === selectedCatId)) {
      selectedCatId = null;
    }
    catSelect.appendChild(el('option', { value: '', text: 'Categoria (opcional)' }));
    for (const c of catsForKind) {
      catSelect.appendChild(el('option', { value: c.id, text: c.name, selected: selectedCatId === c.id }));
    }

    clear(pmSelect);
    const pmsVisible = sortedMethods.filter((pm) => !pm.archived || pm.id === selectedPmId);
    if (type === 'income') {
      pmSelect.appendChild(el('option', { value: '', text: 'Método (opcional)' }));
    } else if (!selectedPmId && pmsVisible.length > 0) {
      selectedPmId = pmsVisible[0].id;
    }
    for (const pm of pmsVisible) {
      pmSelect.appendChild(el('option', { value: pm.id, text: pm.name, selected: selectedPmId === pm.id }));
    }
    updateSubtitle();
  }

  btnExp.addEventListener('click', () => {
    type = 'expense';
    populateSelectors();
  });

  btnInc.addEventListener('click', () => {
    type = 'income';
    populateSelectors();
  });

  function pressKeypad(key) {
    setError('');
    if (key === 'BACK') {
      amountInput.value = amountInput.value.slice(0, -1);
      return;
    }
    if (key === ',' && amountInput.value === '') {
      amountInput.value = '0,';
      return;
    }
    amountInput.value = sanitizeMoneyInput(amountInput.value + key);
  }

  const keypadKeys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'BACK'];
  const keypad = el(
    'div',
    { className: 'keypad', role: 'group', 'aria-label': 'Teclado numérico' },
    keypadKeys.map((k) =>
      el(
        'button',
        {
          type: 'button',
          className: 'keypad-key',
          'aria-label': k === 'BACK' ? 'Apagar' : k === ',' ? 'Vírgula' : k,
          onClick: () => pressKeypad(k),
        },
        k === 'BACK' ? [svgIcon('backspace')] : [k]
      )
    )
  );

  async function handleSave({ addAnother = false } = {}) {
    setError('');
    const cents = parseMoneyToCents(amountInput.value);
    if (cents === null || cents <= 0 || cents > MAX_AMOUNT_CENTS) {
      setError('Informe um valor válido maior que zero.');
      return;
    }

    const occurredOn = dateInput.value;
    if (!isValidDateStr(occurredOn)) {
      setError('Informe uma data válida.');
      return;
    }

    if (type === 'expense' && !selectedPmId) {
      setError('Selecione um método de pagamento para despesas.');
      return;
    }

    await saveTransaction({
      id: isEdit ? existing.id : undefined,
      type,
      amount_cents: cents,
      occurred_on: occurredOn,
      category_id: selectedCatId,
      payment_method_id: selectedPmId,
      description: descInput.value,
      notes: notesInput.value,
    });

    scheduleDebouncedSync();

    if (addAnother) {
      amountInput.value = '';
      descInput.value = '';
      notesInput.value = '';
      showToast('Lançamento salvo!');
    } else {
      showToast(isEdit ? 'Lançamento atualizado!' : 'Lançamento salvo!');
      navigate('/lancamentos');
    }
  }

  const secondaryRow = el('div', { className: 'row-between' }, [toggleNotesBtn]);
  if (!isEdit) {
    secondaryRow.appendChild(
      el('button', {
        type: 'button',
        className: 'btn btn-ghost btn-sm',
        id: 'btn-save-another',
        text: 'Salvar e lançar outro',
        onClick: () => handleSave({ addAnother: true }),
      })
    );
  } else {
    secondaryRow.appendChild(
      el('button', {
        type: 'button',
        className: 'btn btn-danger btn-sm',
        id: 'btn-delete-tx',
        text: 'Excluir lançamento',
        onClick: async () => {
          await softDelete('transactions', existing.id);
          scheduleDebouncedSync();
          showToast('Lançamento excluído.', {
            actionLabel: 'Desfazer',
            durationMs: 6000,
            onAction: async () => {
              await restoreSoftDelete('transactions', existing.id);
              scheduleDebouncedSync();
              showToast('Exclusão desfeita.');
            },
          });
          navigate('/lancamentos');
        },
      })
    );
  }

  const form = el(
    'form',
    {
      className: 'card add-card stack',
      onSubmit: (e) => {
        e.preventDefault();
        handleSave({ addAnother: false });
      },
    },
    [
      el('div', { className: 'segmented' }, [btnExp, btnInc]),
      el('div', { className: 'amount-hero' }, [
        el('div', { className: 'amount-hero-row' }, [
          el('span', { className: 'amount-prefix', text: 'R$' }),
          amountInput,
        ]),
        subtitleNode,
      ]),
      errorBox,
      el('div', { className: 'add-meta-grid' }, [catSelect, pmSelect]),
      el('div', { className: 'add-details-row' }, [dateInput, descInput]),
      notesField,
      keypad,
      el('button', {
        type: 'submit',
        className: 'btn btn-primary btn-block',
        id: 'btn-save-tx',
        text: isEdit ? 'Salvar alterações' : 'Salvar lançamento',
      }),
      secondaryRow,
    ]
  );

  populateSelectors();
  container.appendChild(form);
}
