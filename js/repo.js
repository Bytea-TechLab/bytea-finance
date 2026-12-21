// Repositorio local (IndexedDB) com marcacao _dirty e soft delete.
import {
  ENTITY_STORES,
  getAll,
  getById,
  getDirty,
  getMeta,
  putMany,
  putRecord,
  setMeta,
} from './db.js';
import { generateUuid } from './util/uuid.js';
import { bumpDataVersion, setState } from './store.js';

let clockOffsetCache = 0;

export async function loadClockOffset() {
  const val = await getMeta('clock_offset', 0);
  clockOffsetCache = typeof val === 'number' && Number.isFinite(val) ? val : 0;
  return clockOffsetCache;
}

export async function saveClockOffset(serverTimeMs) {
  const offset = Math.round(Number(serverTimeMs) - Date.now());
  clockOffsetCache = offset;
  await setMeta('clock_offset', offset);
}

export function correctedNow() {
  return Math.max(0, Math.round(Date.now() + clockOffsetCache));
}

export async function refreshPendingCount() {
  let count = 0;
  for (const store of ENTITY_STORES) {
    const dirty = await getDirty(store);
    count += dirty.length;
  }
  setState({ pendingCount: count });
  return count;
}

export async function hasPendingChanges() {
  return (await refreshPendingCount()) > 0;
}

// --- Listagens (filtrando deleted_at === null) ---

export async function listPaymentMethods({ includeArchived = false } = {}) {
  const rows = await getAll('payment_methods');
  return rows
    .filter((r) => r.deleted_at === null && (includeArchived || !r.archived))
    .sort((a, b) => (a.sort_order - b.sort_order) || a.name.localeCompare(b.name, 'pt-BR'));
}

export async function listCategories({ kind = null, includeArchived = false } = {}) {
  const rows = await getAll('categories');
  return rows
    .filter((r) => r.deleted_at === null && (!kind || r.kind === kind) && (includeArchived || !r.archived))
    .sort((a, b) => (a.sort_order - b.sort_order) || a.name.localeCompare(b.name, 'pt-BR'));
}

export async function listBudgets() {
  const rows = await getAll('budgets');
  return rows.filter((r) => r.deleted_at === null);
}

export async function listTransactions({ month = null, year = null } = {}) {
  const rows = await getAll('transactions');
  return rows
    .filter((r) => {
      if (r.deleted_at !== null) return false;
      if (month && !String(r.occurred_on).startsWith(month)) return false;
      if (year && !String(r.occurred_on).startsWith(String(year))) return false;
      return true;
    })
    .sort((a, b) => {
      if (a.occurred_on !== b.occurred_on) {
        return a.occurred_on < b.occurred_on ? 1 : -1;
      }
      return (b.created_at || 0) - (a.created_at || 0);
    });
}

// --- CRUD generico ---

async function saveEntity(storeName, record, { markDirty = true, notify = true } = {}) {
  const now = correctedNow();
  const isNew = !record.id;
  const full = {
    ...record,
    id: record.id || generateUuid(),
    created_at: record.created_at ?? now,
    updated_at: record.updated_at ?? now,
    client_updated_at: now,
    deleted_at: record.deleted_at ?? null,
    _dirty: markDirty ? 1 : 0,
  };
  await putRecord(storeName, full);
  if (markDirty) {
    await refreshPendingCount();
  }
  if (notify) {
    bumpDataVersion();
  }
  return full;
}

export async function savePaymentMethod(data) {
  const existing = data.id ? await getById('payment_methods', data.id) : null;
  return saveEntity('payment_methods', {
    ...(existing || {}),
    id: data.id || undefined,
    name: String(data.name || '').trim(),
    type: data.type || 'other',
    color: data.color || '#38bdf8',
    sort_order: Number(data.sort_order ?? existing?.sort_order ?? 0),
    archived: data.archived ? 1 : 0,
    deleted_at: null,
  });
}

export async function saveCategory(data) {
  const existing = data.id ? await getById('categories', data.id) : null;
  return saveEntity('categories', {
    ...(existing || {}),
    id: data.id || undefined,
    name: String(data.name || '').trim(),
    kind: data.kind || 'expense',
    parent_id: data.parent_id || null,
    color: data.color || '#38bdf8',
    sort_order: Number(data.sort_order ?? existing?.sort_order ?? 0),
    archived: data.archived ? 1 : 0,
    deleted_at: null,
  });
}

export async function saveBudget(data) {
  const existing = data.id ? await getById('budgets', data.id) : null;
  return saveEntity('budgets', {
    ...(existing || {}),
    id: data.id || undefined,
    category_id: data.category_id,
    month: data.month || null,
    amount_cents: Math.trunc(Number(data.amount_cents || 0)),
    deleted_at: null,
  });
}

export async function saveTransaction(data, options = {}) {
  const existing = data.id ? await getById('transactions', data.id) : null;
  return saveEntity(
    'transactions',
    {
      ...(existing || {}),
      id: data.id || undefined,
      type: data.type,
      amount_cents: Math.trunc(Number(data.amount_cents || 0)),
      occurred_on: data.occurred_on,
      category_id: data.category_id || null,
      payment_method_id: data.payment_method_id || null,
      description: String(data.description || '').trim(),
      notes: data.notes ? String(data.notes).trim() : null,
      deleted_at: null,
    },
    options
  );
}

export async function softDelete(storeName, id) {
  const existing = await getById(storeName, id);
  if (!existing) return null;
  const now = correctedNow();
  const updated = {
    ...existing,
    deleted_at: now,
    client_updated_at: now,
    _dirty: 1,
  };
  await putRecord(storeName, updated);
  await refreshPendingCount();
  bumpDataVersion();
  return updated;
}

export async function restoreSoftDelete(storeName, id) {
  const existing = await getById(storeName, id);
  if (!existing) return null;
  const now = correctedNow();
  const updated = {
    ...existing,
    deleted_at: null,
    client_updated_at: now,
    _dirty: 1,
  };
  await putRecord(storeName, updated);
  await refreshPendingCount();
  bumpDataVersion();
  return updated;
}

// Verifica se categoria ou metodo esta em uso (para impedir exclusao e oferecer arquivar)
export async function isCategoryInUse(categoryId) {
  const [txs, budgets, cats] = await Promise.all([
    getAll('transactions'),
    getAll('budgets'),
    getAll('categories'),
  ]);
  if (txs.some((t) => t.deleted_at === null && t.category_id === categoryId)) return true;
  if (budgets.some((b) => b.deleted_at === null && b.category_id === categoryId)) return true;
  if (cats.some((c) => c.deleted_at === null && c.parent_id === categoryId)) return true;
  return false;
}

export async function isPaymentMethodInUse(pmId) {
  const txs = await getAll('transactions');
  return txs.some((t) => t.deleted_at === null && t.payment_method_id === pmId);
}

// --- Seeds iniciais (secao 17: so apos primeiro pull bem-sucedido retornar 0 categorias e 0 metodos) ---

export const DEFAULT_EXPENSE_CATEGORIES = [
  { name: 'Alimentação', color: '#f97316' },
  { name: 'Transporte', color: '#38bdf8' },
  { name: 'Moradia', color: '#a78bfa' },
  { name: 'Saúde', color: '#ef4444' },
  { name: 'Lazer', color: '#ec4899' },
  { name: 'Educação', color: '#eab308' },
  { name: 'Outros', color: '#94a3b8' },
];

export const DEFAULT_INCOME_CATEGORIES = [
  { name: 'Salário', color: '#22c55e' },
  { name: 'Outros', color: '#14b8a6' },
];

export const DEFAULT_PAYMENT_METHODS = [
  { name: 'Dinheiro', type: 'cash', color: '#22c55e' },
  { name: 'Pix', type: 'pix', color: '#14b8a6' },
  { name: 'Débito', type: 'debit', color: '#38bdf8' },
  { name: 'Crédito', type: 'credit', color: '#a78bfa' },
  { name: 'Vale-alimentação', type: 'voucher', color: '#f97316' },
];

export async function seedInitialDefaultsIfEmpty({ markDirty = true } = {}) {
  const [cats, pms] = await Promise.all([getAll('categories'), getAll('payment_methods')]);
  const activeCats = cats.filter((c) => c.deleted_at === null);
  const activePms = pms.filter((p) => p.deleted_at === null);
  if (activeCats.length > 0 || activePms.length > 0) {
    return false;
  }

  const now = correctedNow();
  const newPms = DEFAULT_PAYMENT_METHODS.map((pm, idx) => ({
    id: generateUuid(),
    name: pm.name,
    type: pm.type,
    color: pm.color,
    sort_order: idx,
    archived: 0,
    created_at: now,
    updated_at: now,
    client_updated_at: now,
    deleted_at: null,
    _dirty: markDirty ? 1 : 0,
  }));

  const newCats = [
    ...DEFAULT_EXPENSE_CATEGORIES.map((c, idx) => ({
      id: generateUuid(),
      name: c.name,
      kind: 'expense',
      parent_id: null,
      color: c.color,
      sort_order: idx,
      archived: 0,
      created_at: now,
      updated_at: now,
      client_updated_at: now,
      deleted_at: null,
      _dirty: markDirty ? 1 : 0,
    })),
    ...DEFAULT_INCOME_CATEGORIES.map((c, idx) => ({
      id: generateUuid(),
      name: c.name,
      kind: 'income',
      parent_id: null,
      color: c.color,
      sort_order: idx,
      archived: 0,
      created_at: now,
      updated_at: now,
      client_updated_at: now,
      deleted_at: null,
      _dirty: markDirty ? 1 : 0,
    })),
  ];

  await putMany('payment_methods', newPms);
  await putMany('categories', newCats);
  await setMeta('seeded', true);
  if (markDirty) {
    await refreshPendingCount();
  }
  bumpDataVersion();
  return true;
}

// Ultimos metodos usados (para ordenar chips na tela Lancar)
export async function getRecentPaymentMethodIds() {
  const txs = await listTransactions();
  const seen = [];
  for (const t of txs) {
    if (t.payment_method_id && !seen.includes(t.payment_method_id)) {
      seen.push(t.payment_method_id);
      if (seen.length >= 10) break;
    }
  }
  return seen;
}
