// Modo demonstracao local (portfolio).
// Usa IndexedDB proprio ('financas-demo'), dados claramente ficticios, zero chamadas ao servidor.

import {
  clearAllStores,
  closeUserDatabase,
  deleteDatabaseByName,
  openUserDatabase,
  putMany,
  removeSessionValue,
  setMeta,
  setSessionValue,
} from './db.js';
import { generateUuid } from './util/uuid.js';
import { currentMonthKey, pad2, shiftMonth } from './util/date.js';
import { bumpDataVersion, setState } from './store.js';

const DEMO_DB_NAME = 'financas-demo';

async function populateFictionalData() {
  const now = Date.now();
  const base = {
    created_at: now,
    updated_at: now,
    client_updated_at: now,
    deleted_at: null,
    _dirty: 0,
  };

  const pms = [
    { ...base, id: generateUuid(), name: 'Pix (Demo)', type: 'pix', color: '#14b8a6', sort_order: 0, archived: 0 },
    { ...base, id: generateUuid(), name: 'Cartão Crédito (Demo)', type: 'credit', color: '#a78bfa', sort_order: 1, archived: 0 },
    { ...base, id: generateUuid(), name: 'Débito (Demo)', type: 'debit', color: '#38bdf8', sort_order: 2, archived: 0 },
    { ...base, id: generateUuid(), name: 'Vale-alimentação (Demo)', type: 'voucher', color: '#f97316', sort_order: 3, archived: 0 },
    { ...base, id: generateUuid(), name: 'Dinheiro (Demo)', type: 'cash', color: '#22c55e', sort_order: 4, archived: 0 },
  ];

  const cats = [
    { ...base, id: generateUuid(), name: 'Alimentação', kind: 'expense', parent_id: null, color: '#f97316', sort_order: 0, archived: 0 },
    { ...base, id: generateUuid(), name: 'Moradia', kind: 'expense', parent_id: null, color: '#a78bfa', sort_order: 1, archived: 0 },
    { ...base, id: generateUuid(), name: 'Transporte', kind: 'expense', parent_id: null, color: '#38bdf8', sort_order: 2, archived: 0 },
    { ...base, id: generateUuid(), name: 'Saúde', kind: 'expense', parent_id: null, color: '#ef4444', sort_order: 3, archived: 0 },
    { ...base, id: generateUuid(), name: 'Lazer', kind: 'expense', parent_id: null, color: '#ec4899', sort_order: 4, archived: 0 },
    { ...base, id: generateUuid(), name: 'Educação', kind: 'expense', parent_id: null, color: '#eab308', sort_order: 5, archived: 0 },
    { ...base, id: generateUuid(), name: 'Salário (Fictício)', kind: 'income', parent_id: null, color: '#22c55e', sort_order: 0, archived: 0 },
    { ...base, id: generateUuid(), name: 'Freelance (Fictício)', kind: 'income', parent_id: null, color: '#14b8a6', sort_order: 1, archived: 0 },
  ];

  const [cAlim, cMor, cTransp, cSaude, cLazer, cEdu, cSal, cFreela] = cats;
  const [pmPix, pmCred, pmDeb, pmVale, pmDin] = pms;

  const budgets = [
    { ...base, id: generateUuid(), category_id: cAlim.id, month: null, amount_cents: 120000 },
    { ...base, id: generateUuid(), category_id: cTransp.id, month: null, amount_cents: 45000 },
    { ...base, id: generateUuid(), category_id: cLazer.id, month: null, amount_cents: 35000 },
  ];

  const thisMonth = currentMonthKey();
  const months = [shiftMonth(thisMonth, -2), shiftMonth(thisMonth, -1), thisMonth];
  const txs = [];

  months.forEach((ym, idx) => {
    const factor = 1 + idx * 0.04;
    const mk = (day, type, cents, cat, pm, desc) => ({
      ...base,
      id: generateUuid(),
      type,
      amount_cents: Math.round(cents * factor),
      occurred_on: `${ym}-${pad2(day)}`,
      category_id: cat.id,
      payment_method_id: pm ? pm.id : null,
      description: desc,
      notes: 'Registro fictício do modo demonstração',
    });

    txs.push(
      mk(1, 'income', 520000, cSal, null, 'Salário mensal fictício'),
      mk(5, 'expense', 145000, cMor, pmPix, 'Aluguel fictício'),
      mk(6, 'expense', 32000, cAlim, pmVale, 'Supermercado exemplo'),
      mk(8, 'expense', 16500, cTransp, pmDeb, 'Combustível / transporte'),
      mk(10, 'expense', 8900, cEdu, pmCred, 'Curso online exemplo'),
      mk(12, 'expense', 14200, cLazer, pmCred, 'Cinema e jantar fictício'),
      mk(14, 'expense', 28500, cAlim, pmVale, 'Feira e padaria'),
      mk(15, 'income', 85000, cFreela, null, 'Projeto freelance fictício'),
      mk(18, 'expense', 19000, cSaude, pmPix, 'Farmácia exemplo'),
      mk(20, 'expense', 24000, cAlim, pmDeb, 'Restaurante exemplo'),
      mk(22, 'expense', 11000, cTransp, pmPix, 'Aplicativo de corrida'),
      mk(25, 'expense', 19500, cLazer, pmDin, 'Passeio fim de semana')
    );
  });

  await putMany('payment_methods', pms);
  await putMany('categories', cats);
  await putMany('budgets', budgets);
  await putMany('transactions', txs);
  await setMeta('demo_populated', true);
}

export async function enterDemoMode({ reset = false } = {}) {
  await openUserDatabase(DEMO_DB_NAME);
  if (reset) {
    await clearAllStores();
  }
  const existing = await new Promise((resolve) => {
    import('./db.js').then(({ getMeta }) => getMeta('demo_populated', false).then(resolve));
  });
  if (!existing || reset) {
    await populateFictionalData();
  }

  await setSessionValue('active_session', { mode: 'demo' });
  setState({
    mode: 'demo',
    user: { id: 0, name: 'Visitante (Demo)', email: 'demo@local' },
    token: null,
    pendingCount: 0,
    lastSyncAt: null,
    syncStatus: 'idle',
  });
  bumpDataVersion();
}

export async function exitDemoMode() {
  closeUserDatabase();
  await deleteDatabaseByName(DEMO_DB_NAME);
  await removeSessionValue('active_session');
  setState({
    mode: null,
    user: null,
    token: null,
    pendingCount: 0,
    lastSyncAt: null,
    syncStatus: 'idle',
  });
}
