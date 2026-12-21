// Tela Ajustes — categorias, metodos, tema, exportar/importar CSV/JSON, sync, conta, versao.
import { APP_NAME, APP_VERSION } from '../../config.js';
import { changePassword, deleteAccount, logout, logoutAll } from '../../auth.js';
import { enterDemoMode, exitDemoMode } from '../../demo.js';
import { setSessionValue } from '../../db.js';
import {
  isCategoryInUse,
  isPaymentMethodInUse,
  listBudgets,
  listCategories,
  listPaymentMethods,
  listTransactions,
  saveCategory,
  savePaymentMethod,
  saveTransaction,
  softDelete,
} from '../../repo.js';
import { clearSyncIssues, getSyncIssues, scheduleDebouncedSync, syncNow } from '../../sync.js';
import { exportBackupJson, exportTransactionsCsv, parseCsvText, previewCsvImport } from '../../csv.js';
import { getState, setState } from '../../store.js';
import { navigate } from '../../router.js';
import { clear, colorDot, el } from '../../util/dom.js';
import { showToast } from '../toast.js';
import { openModal } from '../modal.js';

const PM_TYPE_LABELS = {
  credit: 'Crédito',
  debit: 'Débito',
  pix: 'Pix',
  voucher: 'Vale',
  cash: 'Dinheiro',
  other: 'Outro',
};

function triggerDownload(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function renderSettingsScreen(container, { applyTheme }) {
  clear(container);

  const st = getState();
  const isDemo = st.mode === 'demo';
  const [categories, methods, syncIssues] = await Promise.all([
    listCategories({ includeArchived: true }),
    listPaymentMethods({ includeArchived: true }),
    getSyncIssues(),
  ]);

  let persistedStatus = 'Não suportado';
  if (navigator.storage && navigator.storage.persisted) {
    try {
      persistedStatus = (await navigator.storage.persisted()) ? 'Persistente (ativo)' : 'Padrão do navegador';
    } catch {
      persistedStatus = 'Indisponível';
    }
  }

  const root = el('div', { className: 'stack' });

  // 1. Atalho para Metas + Tema
  const themeSelect = el(
    'select',
    {
      className: 'select',
      id: 'theme-select',
      onChange: async (e) => {
        const val = e.target.value;
        await setSessionValue('theme', val);
        setState({ theme: val });
        applyTheme(val);
      },
    },
    [
      el('option', { value: 'auto', text: 'Automático (sistema)', selected: st.theme === 'auto' }),
      el('option', { value: 'dark', text: 'Escuro', selected: st.theme === 'dark' }),
      el('option', { value: 'light', text: 'Claro', selected: st.theme === 'light' }),
    ]
  );

  root.appendChild(
    el('section', { className: 'card stack' }, [
      el('div', { className: 'row-between' }, [
        el('h2', { className: 'card-title m-0', text: 'Preferências e Metas' }),
        el('button', {
          type: 'button',
          className: 'btn btn-sm',
          text: 'Abrir Metas',
          onClick: () => navigate('/metas'),
        }),
      ]),
      el('div', { className: 'field' }, [
        el('label', { for: 'theme-select', text: 'Tema visual' }),
        themeSelect,
      ]),
    ])
  );

  // 2. Categorias (criar / editar / arquivar / excluir com 1 nivel de subcategoria)
  const catSection = el('section', { className: 'card stack' }, [
    el('div', { className: 'row-between' }, [
      el('h2', { className: 'card-title m-0', text: 'Categorias' }),
      el('button', {
        type: 'button',
        className: 'btn btn-primary btn-sm',
        text: '+ Nova',
        onClick: () => openCategoryModal(null, categories, () => renderSettingsScreen(container, { applyTheme })),
      }),
    ]),
  ]);

  const catList = el('div', { className: 'settings-list' });
  const parentMap = new Map(categories.map((c) => [c.id, c.name]));
  for (const c of categories) {
    const label = c.parent_id ? `${parentMap.get(c.parent_id) || '…'} → ${c.name}` : c.name;
    catList.appendChild(
      el('div', { className: 'settings-row' }, [
        el('div', { className: 'row' }, [
          colorDot(c.color || '#6e46ff'),
          el('span', { text: `${label} (${c.kind === 'income' ? 'Receita' : 'Despesa'})${c.archived ? ' [arquivada]' : ''}` }),
        ]),
        el('div', { className: 'row' }, [
          el('button', {
            type: 'button',
            className: 'btn btn-ghost btn-sm',
            text: 'Editar',
            onClick: () => openCategoryModal(c, categories, () => renderSettingsScreen(container, { applyTheme })),
          }),
          el('button', {
            type: 'button',
            className: 'btn btn-ghost btn-sm',
            text: c.archived ? 'Reativar' : 'Arquivar',
            onClick: async () => {
              await saveCategory({ ...c, archived: c.archived ? 0 : 1 });
              scheduleDebouncedSync();
              showToast(c.archived ? 'Categoria reativada.' : 'Categoria arquivada.');
              renderSettingsScreen(container, { applyTheme });
            },
          }),
          el('button', {
            type: 'button',
            className: 'btn btn-ghost btn-sm text-danger',
            text: 'Excluir',
            onClick: async () => {
              if (await isCategoryInUse(c.id)) {
                showToast('Categoria em uso — use "Arquivar" para preservar o histórico.');
                return;
              }
              await softDelete('categories', c.id);
              scheduleDebouncedSync();
              showToast('Categoria excluída.');
              renderSettingsScreen(container, { applyTheme });
            },
          }),
        ]),
      ])
    );
  }
  catSection.appendChild(catList);
  root.appendChild(catSection);

  // 3. Metodos de pagamento
  const pmSection = el('section', { className: 'card stack' }, [
    el('div', { className: 'row-between' }, [
      el('h2', { className: 'card-title m-0', text: 'Métodos de pagamento' }),
      el('button', {
        type: 'button',
        className: 'btn btn-primary btn-sm',
        text: '+ Novo',
        onClick: () => openMethodModal(null, () => renderSettingsScreen(container, { applyTheme })),
      }),
    ]),
  ]);

  const pmList = el('div', { className: 'settings-list' });
  for (const pm of methods) {
    pmList.appendChild(
      el('div', { className: 'settings-row' }, [
        el('div', { className: 'row' }, [
          colorDot(pm.color || '#6e46ff'),
          el('span', { text: `${pm.name} (${PM_TYPE_LABELS[pm.type] || pm.type})${pm.archived ? ' [arquivado]' : ''}` }),
        ]),
        el('div', { className: 'row' }, [
          el('button', {
            type: 'button',
            className: 'btn btn-ghost btn-sm',
            text: 'Editar',
            onClick: () => openMethodModal(pm, () => renderSettingsScreen(container, { applyTheme })),
          }),
          el('button', {
            type: 'button',
            className: 'btn btn-ghost btn-sm',
            text: pm.archived ? 'Reativar' : 'Arquivar',
            onClick: async () => {
              await savePaymentMethod({ ...pm, archived: pm.archived ? 0 : 1 });
              scheduleDebouncedSync();
              showToast(pm.archived ? 'Método reativado.' : 'Método arquivado.');
              renderSettingsScreen(container, { applyTheme });
            },
          }),
          el('button', {
            type: 'button',
            className: 'btn btn-ghost btn-sm text-danger',
            text: 'Excluir',
            onClick: async () => {
              if (await isPaymentMethodInUse(pm.id)) {
                showToast('Método em uso — use "Arquivar" para preservar o histórico.');
                return;
              }
              await softDelete('payment_methods', pm.id);
              scheduleDebouncedSync();
              showToast('Método excluído.');
              renderSettingsScreen(container, { applyTheme });
            },
          }),
        ]),
      ])
    );
  }
  pmSection.appendChild(pmList);
  root.appendChild(pmSection);

  // 4. Exportar / Importar CSV e JSON
  root.appendChild(
    el('section', { className: 'card stack' }, [
      el('h2', { className: 'card-title', text: 'Exportar e Importar dados' }),
      el('div', { className: 'row-wrap' }, [
        el('button', {
          type: 'button',
          className: 'btn btn-sm',
          text: 'Exportar CSV (Excel BR)',
          onClick: async () => {
            const [txs, cats, pms] = await Promise.all([
              listTransactions(),
              listCategories({ includeArchived: true }),
              listPaymentMethods({ includeArchived: true }),
            ]);
            const csv = exportTransactionsCsv({ transactions: txs, categories: cats, paymentMethods: pms });
            triggerDownload('financas-export.csv', csv, 'text/csv;charset=utf-8');
            showToast('CSV exportado!');
          },
        }),
        el('button', {
          type: 'button',
          className: 'btn btn-sm',
          text: 'Exportar JSON (Backup)',
          onClick: async () => {
            const [txs, cats, pms, budgets] = await Promise.all([
              listTransactions(),
              listCategories({ includeArchived: true }),
              listPaymentMethods({ includeArchived: true }),
              listBudgets(),
            ]);
            const json = exportBackupJson({ paymentMethods: pms, categories: cats, budgets, transactions: txs });
            triggerDownload('financas-backup.json', json, 'application/json;charset=utf-8');
            showToast('Backup JSON exportado!');
          },
        }),
        el('button', {
          type: 'button',
          className: 'btn btn-primary btn-sm',
          text: 'Importar CSV (4 passos)',
          onClick: () => openCsvImportWizard(() => renderSettingsScreen(container, { applyTheme })),
        }),
      ]),
    ])
  );

  // 5. Sincronizacao e Conta (ou controles do modo demo)
  if (!isDemo) {
    const syncCard = el('section', { className: 'card stack' }, [
      el('h2', { className: 'card-title', text: 'Sincronização' }),
      el('div', { className: 'row-wrap' }, [
        el('button', {
          type: 'button',
          className: 'btn btn-primary btn-sm',
          text: 'Sincronizar agora',
          onClick: async () => {
            const res = await syncNow();
            if (res.ok) showToast('Sincronização concluída!');
            else if (res.offline) showToast('Sem conexão com a internet.');
            else if (res.authExpired) showToast('Sessão expirada. Entre novamente para sincronizar.');
            else showToast('Não foi possível sincronizar agora.');
            renderSettingsScreen(container, { applyTheme });
          },
        }),
        el('span', { className: 'muted text-sm', text: `${st.pendingCount} pendente(s)` }),
      ]),
    ]);

    if (syncIssues.length > 0) {
      const issuesList = el(
        'ul',
        { className: 'stack issues-list' },
        syncIssues.map((iss) => el('li', { text: `${iss.table} (${iss.id.slice(0, 8)}…): ${iss.error}` }))
      );
      syncCard.appendChild(el('strong', { className: 'text-warn', text: `Problemas de sincronização (${syncIssues.length})` }));
      syncCard.appendChild(issuesList);
      syncCard.appendChild(
        el('button', {
          type: 'button',
          className: 'btn btn-ghost btn-sm',
          text: 'Limpar lista de avisos',
          onClick: async () => {
            await clearSyncIssues();
            renderSettingsScreen(container, { applyTheme });
          },
        })
      );
    }
    root.appendChild(syncCard);

    root.appendChild(
      el('section', { className: 'card stack' }, [
        el('h2', { className: 'card-title', text: `Conta (${st.user?.email || ''})` }),
        el('div', { className: 'row-wrap' }, [
          el('button', {
            type: 'button',
            className: 'btn btn-sm',
            text: 'Alterar senha',
            onClick: () => openChangePasswordModal(),
          }),
          el('button', {
            type: 'button',
            className: 'btn btn-sm',
            text: 'Sair',
            onClick: () => handleLogoutFlow(false),
          }),
          el('button', {
            type: 'button',
            className: 'btn btn-sm',
            text: 'Sair de todos os aparelhos',
            onClick: () => handleLogoutFlow(true),
          }),
          el('button', {
            type: 'button',
            className: 'btn btn-danger btn-sm',
            text: 'Excluir conta',
            onClick: () => openDeleteAccountModal(),
          }),
        ]),
      ])
    );
  } else {
    root.appendChild(
      el('section', { className: 'card stack' }, [
        el('h2', { className: 'card-title', text: 'Modo demonstração' }),
        el('p', { className: 'muted text-sm', text: 'Os dados abaixo são fictícios e ficam apenas neste navegador.' }),
        el('div', { className: 'row-wrap' }, [
          el('button', {
            type: 'button',
            className: 'btn btn-sm',
            text: 'Resetar dados fictícios',
            onClick: async () => {
              await enterDemoMode({ reset: true });
              showToast('Dados de demonstração restaurados.');
              renderSettingsScreen(container, { applyTheme });
            },
          }),
          el('button', {
            type: 'button',
            className: 'btn btn-danger btn-sm',
            text: 'Sair da demonstração',
            onClick: async () => {
              await exitDemoMode();
              navigate('/login');
            },
          }),
        ]),
      ])
    );
  }

  // 6. Informacoes do app
  root.appendChild(
    el('section', { className: 'card stack' }, [
      el('h2', { className: 'card-title', text: 'Sobre o app' }),
      el('div', { className: 'muted text-sm' }, [
        el('p', { text: `${APP_NAME} — versão ${APP_VERSION}` }),
        el('p', { text: `Armazenamento persistente: ${persistedStatus}` }),
      ]),
    ])
  );

  container.appendChild(root);
}

function handleLogoutFlow(allDevices) {
  const st = getState();
  const doLogout = async (force) => {
    try {
      if (allDevices) {
        await logoutAll({ forceWithPending: force });
      } else {
        await logout({ forceWithPending: force });
      }
      navigate('/login');
    } catch (err) {
      if (err && err.code === 'pending_changes') {
        const modal = openModal({
          title: 'Alterações não sincronizadas',
          contentNode: el('div', { className: 'stack' }, [
            el('p', {
              text: `Você tem ${st.pendingCount} registro(s) pendente(s) que ainda não foram enviados ao servidor. Se sair agora, essas alterações serão perdidas.`,
            }),
            el('div', { className: 'row-wrap' }, [
              el('button', {
                type: 'button',
                className: 'btn btn-primary btn-sm',
                text: 'Cancelar',
                onClick: () => modal.close(),
              }),
              el('button', {
                type: 'button',
                className: 'btn btn-danger btn-sm',
                text: 'Sair e perder pendentes',
                onClick: async () => {
                  modal.close();
                  await doLogout(true);
                },
              }),
            ]),
          ]),
        });
      } else {
        showToast(err instanceof Error ? err.message : 'Erro ao sair.');
      }
    }
  };
  doLogout(false);
}

function openCategoryModal(existing, allCategories, onSaved) {
  const nameInput = el('input', { className: 'input', type: 'text', maxlength: '60', value: existing?.name || '' });
  const kindSelect = el('select', { className: 'select' }, [
    el('option', { value: 'expense', text: 'Despesa', selected: !existing || existing.kind === 'expense' }),
    el('option', { value: 'income', text: 'Receita', selected: existing?.kind === 'income' }),
  ]);
  const colorInput = el('input', { className: 'input', type: 'color', value: existing?.color || '#38bdf8' });

  const parentSelect = el('select', { className: 'select' });
  function populateParents() {
    clear(parentSelect);
    parentSelect.appendChild(el('option', { value: '', text: 'Nenhuma (categoria principal)' }));
    const kind = kindSelect.value;
    for (const c of allCategories) {
      if (c.kind === kind && !c.parent_id && c.id !== existing?.id && !c.archived) {
        parentSelect.appendChild(el('option', { value: c.id, text: c.name, selected: existing?.parent_id === c.id }));
      }
    }
  }
  kindSelect.addEventListener('change', populateParents);
  populateParents();

  const modal = openModal({
    title: existing ? 'Editar categoria' : 'Nova categoria',
    contentNode: el(
      'form',
      {
        className: 'stack',
        onSubmit: async (e) => {
          e.preventDefault();
          const name = nameInput.value.trim();
          if (!name) return;
          await saveCategory({
            id: existing?.id,
            name,
            kind: kindSelect.value,
            parent_id: parentSelect.value || null,
            color: colorInput.value,
            archived: existing?.archived || 0,
          });
          scheduleDebouncedSync();
          modal.close();
          showToast('Categoria salva!');
          onSaved();
        },
      },
      [
        el('div', { className: 'field' }, [el('label', { text: 'Nome' }), nameInput]),
        el('div', { className: 'grid-2' }, [
          el('div', { className: 'field' }, [el('label', { text: 'Tipo' }), kindSelect]),
          el('div', { className: 'field' }, [el('label', { text: 'Cor' }), colorInput]),
        ]),
        el('div', { className: 'field' }, [el('label', { text: 'Categoria pai (opcional, 1 nível)' }), parentSelect]),
        el('button', { type: 'submit', className: 'btn btn-primary', text: 'Salvar' }),
      ]
    ),
  });
}

function openMethodModal(existing, onSaved) {
  const nameInput = el('input', { className: 'input', type: 'text', maxlength: '60', value: existing?.name || '' });
  const typeSelect = el(
    'select',
    { className: 'select' },
    Object.entries(PM_TYPE_LABELS).map(([k, label]) =>
      el('option', { value: k, text: label, selected: (existing?.type || 'pix') === k })
    )
  );
  const colorInput = el('input', { className: 'input', type: 'color', value: existing?.color || '#38bdf8' });

  const modal = openModal({
    title: existing ? 'Editar método' : 'Novo método de pagamento',
    contentNode: el(
      'form',
      {
        className: 'stack',
        onSubmit: async (e) => {
          e.preventDefault();
          const name = nameInput.value.trim();
          if (!name) return;
          await savePaymentMethod({
            id: existing?.id,
            name,
            type: typeSelect.value,
            color: colorInput.value,
            archived: existing?.archived || 0,
          });
          scheduleDebouncedSync();
          modal.close();
          showToast('Método salvo!');
          onSaved();
        },
      },
      [
        el('div', { className: 'field' }, [el('label', { text: 'Nome' }), nameInput]),
        el('div', { className: 'grid-2' }, [
          el('div', { className: 'field' }, [el('label', { text: 'Tipo' }), typeSelect]),
          el('div', { className: 'field' }, [el('label', { text: 'Cor' }), colorInput]),
        ]),
        el('button', { type: 'submit', className: 'btn btn-primary', text: 'Salvar' }),
      ]
    ),
  });
}

function openChangePasswordModal() {
  const curInput = el('input', { className: 'input', type: 'password', required: true });
  const newInput = el('input', { className: 'input', type: 'password', required: true, minlength: '8' });
  const errBox = el('div', { className: 'error-box hidden' });

  const modal = openModal({
    title: 'Alterar senha',
    contentNode: el(
      'form',
      {
        className: 'stack',
        onSubmit: async (e) => {
          e.preventDefault();
          errBox.classList.add('hidden');
          try {
            await changePassword({ currentPassword: curInput.value, newPassword: newInput.value });
            modal.close();
            showToast('Senha alterada! Outros aparelhos foram desconectados.');
          } catch (err) {
            errBox.textContent = err instanceof Error ? err.message : 'Erro ao alterar senha.';
            errBox.classList.remove('hidden');
          }
        },
      },
      [
        errBox,
        el('div', { className: 'field' }, [el('label', { text: 'Senha atual' }), curInput]),
        el('div', { className: 'field' }, [el('label', { text: 'Nova senha (mín. 8 caracteres)' }), newInput]),
        el('button', { type: 'submit', className: 'btn btn-primary', text: 'Alterar senha' }),
      ]
    ),
  });
}

function openDeleteAccountModal() {
  const passInput = el('input', { className: 'input', type: 'password', required: true });
  const errBox = el('div', { className: 'error-box hidden' });

  const modal = openModal({
    title: 'Excluir conta permanentemente',
    contentNode: el(
      'form',
      {
        className: 'stack',
        onSubmit: async (e) => {
          e.preventDefault();
          errBox.classList.add('hidden');
          try {
            await deleteAccount({ password: passInput.value });
            modal.close();
            showToast('Conta excluída.');
            navigate('/login');
          } catch (err) {
            errBox.textContent = err instanceof Error ? err.message : 'Erro ao excluir conta.';
            errBox.classList.remove('hidden');
          }
        },
      },
      [
        el('p', { className: 'text-danger', text: 'Esta ação apaga permanentemente sua conta e todos os seus dados no servidor.' }),
        errBox,
        el('div', { className: 'field' }, [el('label', { text: 'Confirme sua senha' }), passInput]),
        el('button', { type: 'submit', className: 'btn btn-danger', text: 'Excluir minha conta' }),
      ]
    ),
  });
}

// Fluxo em 4 passos de importacao CSV (secao 15)
function openCsvImportWizard(onFinished) {
  const body = el('div', { className: 'stack' });
  const modal = openModal({ title: 'Importar CSV', contentNode: body });

  let parsed = null;
  let mapping = { date: -1, amount: -1, description: -1, category: -1, method: -1, type: -1 };
  let preview = null;
  let createMissing = true;
  let includeDuplicates = false;

  function renderStep1() {
    clear(body);
    const fileInput = el('input', { className: 'input', type: 'file', accept: '.csv,text/csv,text/plain' });
    body.appendChild(el('p', { className: 'muted', text: 'Passo 1 de 4 — Escolha o arquivo CSV. A importação nunca apaga dados existentes.' }));
    body.appendChild(fileInput);
    body.appendChild(
      el('button', {
        type: 'button',
        className: 'btn btn-primary',
        text: 'Continuar',
        onClick: async () => {
          const file = fileInput.files && fileInput.files[0];
          if (!file) {
            showToast('Selecione um arquivo CSV.');
            return;
          }
          const text = await file.text();
          parsed = parseCsvText(text);
          if (!parsed.headers.length || !parsed.dataRows.length) {
            showToast('Arquivo CSV vazio ou sem linhas de dados.');
            return;
          }
          // Auto-mapeamento inicial pelo nome da coluna
          const findIdx = (patterns) =>
            parsed.headers.findIndex((h) => patterns.some((p) => h.toLowerCase().includes(p)));
          mapping = {
            date: findIdx(['data', 'date']),
            amount: findIdx(['valor', 'amount', 'preco', 'preço']),
            description: findIdx(['descri', 'title', 'nome', 'item']),
            category: findIdx(['categ']),
            method: findIdx(['metod', 'métod', 'pagam', 'cartao', 'cartão']),
            type: findIdx(['tipo', 'type']),
          };
          renderStep2();
        },
      })
    );
  }

  function renderStep2() {
    clear(body);
    body.appendChild(el('p', { className: 'muted', text: `Passo 2 de 4 — Mapeie as colunas (${parsed.dataRows.length} linhas detectadas).` }));

    const makeSelect = (key, requiredLabel) => {
      const sel = el(
        'select',
        {
          className: 'select',
          onChange: (e) => {
            mapping[key] = Number(e.target.value);
          },
        },
        [
          el('option', { value: '-1', text: '— Não mapear —', selected: mapping[key] === -1 }),
          ...parsed.headers.map((h, i) => el('option', { value: String(i), text: h || `Coluna ${i + 1}`, selected: mapping[key] === i })),
        ]
      );
      return el('div', { className: 'field' }, [el('label', { text: requiredLabel }), sel]);
    };

    body.appendChild(makeSelect('date', 'Data (obrigatório)'));
    body.appendChild(makeSelect('amount', 'Valor (obrigatório)'));
    body.appendChild(makeSelect('description', 'Descrição'));
    body.appendChild(makeSelect('category', 'Categoria'));
    body.appendChild(makeSelect('method', 'Método de pagamento'));
    body.appendChild(makeSelect('type', 'Tipo (Despesa/Receita)'));

    const chkCreate = el('input', { type: 'checkbox', checked: createMissing });
    chkCreate.addEventListener('change', () => { createMissing = chkCreate.checked; });
    body.appendChild(
      el('label', { className: 'row text-sm' }, [
        chkCreate,
        'Criar automaticamente categorias e métodos que ainda não existem',
      ])
    );

    body.appendChild(
      el('div', { className: 'row-between' }, [
        el('button', { type: 'button', className: 'btn btn-sm', text: 'Voltar', onClick: renderStep1 }),
        el('button', {
          type: 'button',
          className: 'btn btn-primary btn-sm',
          text: 'Ver prévia',
          onClick: async () => {
            if (mapping.date < 0 || mapping.amount < 0) {
              showToast('Mapeie pelo menos as colunas de Data e Valor.');
              return;
            }
            const [existingTransactions, categories, paymentMethods] = await Promise.all([
              listTransactions(),
              listCategories({ includeArchived: true }),
              listPaymentMethods({ includeArchived: true }),
            ]);
            preview = previewCsvImport({
              dataRows: parsed.dataRows,
              mapping,
              existingTransactions,
              categories,
              paymentMethods,
            });
            renderStep3();
          },
        }),
      ])
    );
  }

  function renderStep3() {
    clear(body);
    body.appendChild(el('p', { className: 'muted', text: 'Passo 3 de 4 — Prévia da importação.' }));
    body.appendChild(
      el('div', { className: 'card stack' }, [
        el('div', { text: `Válidos novos: ${preview.valid.length}` }),
        el('div', { className: 'text-warn', text: `Possíveis duplicatas: ${preview.duplicates.length}` }),
        el('div', { className: 'text-danger', text: `Inválidos (serão ignorados): ${preview.invalid.length}` }),
      ])
    );

    if (preview.duplicates.length > 0) {
      const chkDup = el('input', { type: 'checkbox', checked: includeDuplicates });
      chkDup.addEventListener('change', () => { includeDuplicates = chkDup.checked; });
      body.appendChild(
        el('label', { className: 'row text-sm' }, [
          chkDup,
          `Importar também as ${preview.duplicates.length} duplicatas detectadas`,
        ])
      );
    }

    if (preview.invalid.length > 0) {
      body.appendChild(
        el(
          'ul',
          { className: 'issues-list' },
          preview.invalid.slice(0, 20).map((inv) => el('li', { text: `Linha ${inv.line}: ${inv.reason}` }))
        )
      );
    }

    body.appendChild(
      el('div', { className: 'row-between' }, [
        el('button', { type: 'button', className: 'btn btn-sm', text: 'Voltar', onClick: renderStep2 }),
        el('button', {
          type: 'button',
          className: 'btn btn-primary btn-sm',
          text: 'Passo 4: Confirmar importação',
          onClick: renderStep4Import,
        }),
      ])
    );
  }

  async function renderStep4Import() {
    const toImport = includeDuplicates ? [...preview.valid, ...preview.duplicates] : [...preview.valid];
    if (toImport.length === 0) {
      showToast('Nenhum registro para importar.');
      modal.close();
      return;
    }

    const catCache = new Map();
    const pmCache = new Map();
    const existingPms = await listPaymentMethods();
    let fallbackPmId = existingPms[0]?.id || null;

    if (createMissing) {
      for (const mc of preview.missingCategories) {
        const created = await saveCategory({ name: mc.name, kind: mc.kind, color: '#38bdf8' });
        catCache.set(`${mc.kind}:${mc.name.toLowerCase()}`, created.id);
      }
      for (const mm of preview.missingMethods) {
        const created = await savePaymentMethod({ name: mm.name, type: 'other', color: '#38bdf8' });
        pmCache.set(mm.name.toLowerCase(), created.id);
        if (!fallbackPmId) fallbackPmId = created.id;
      }
    }

    if (!fallbackPmId && toImport.some((i) => i.type === 'expense' && !i.payment_method_id)) {
      const created = await savePaymentMethod({ name: 'Importado', type: 'other', color: '#94a3b8' });
      fallbackPmId = created.id;
    }

    for (const item of toImport) {
      let catId = item.category_id;
      if (!catId && item.category_name && createMissing) {
        catId = catCache.get(`${item.type}:${item.category_name.toLowerCase()}`) || null;
      }
      let pmId = item.payment_method_id;
      if (!pmId && item.payment_method_name && createMissing) {
        pmId = pmCache.get(item.payment_method_name.toLowerCase()) || null;
      }
      if (item.type === 'expense' && !pmId) {
        pmId = fallbackPmId;
      }

      await saveTransaction(
        {
          type: item.type,
          amount_cents: item.amount_cents,
          occurred_on: item.occurred_on,
          category_id: catId,
          payment_method_id: pmId,
          description: item.description,
        },
        { notify: false }
      );
    }

    scheduleDebouncedSync(500);
    modal.close();
    showToast(`${toImport.length} lançamento(s) importado(s)!`);
    onFinished();
  }

  renderStep1();
}
