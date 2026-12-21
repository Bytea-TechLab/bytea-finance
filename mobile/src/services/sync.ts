// Motor de sincronizacao em lote (push + pull LWW) identico ao protocolo da API PHP.
import type { SyncCursors, SyncIssue, SyncableBase } from '../types';
import { apiRequest } from './api';
import type { UserLocalSnapshot } from './localStore';
import { generateUuid } from '../utils/uuid';

type TableName = 'payment_methods' | 'categories' | 'budgets' | 'transactions';
const TABLES: TableName[] = ['payment_methods', 'categories', 'budgets', 'transactions'];

interface SyncApiResponse {
  ok: true;
  server_time: number;
  push_result: Record<TableName, {
    applied: string[];
    ignored: string[];
    invalid: Array<{ id: string; error: string }>;
  }>;
  pull: Record<TableName, {
    records: SyncableBase[];
    next_cursor: { t: number; id: string };
    has_more: boolean;
  }>;
}

function stripDirty<T extends SyncableBase>(rec: T): Omit<T, '_dirty'> {
  const copy = { ...rec };
  delete copy._dirty;
  return copy;
}

const DEFAULT_EXPENSE_CATEGORIES = [
  { name: 'Alimentação', color: '#f97316' },
  { name: 'Transporte', color: '#38bdf8' },
  { name: 'Moradia', color: '#a78bfa' },
  { name: 'Saúde', color: '#ef4444' },
  { name: 'Lazer', color: '#ec4899' },
  { name: 'Educação', color: '#eab308' },
  { name: 'Outros', color: '#94a3b8' },
];

const DEFAULT_INCOME_CATEGORIES = [
  { name: 'Salário', color: '#22c55e' },
  { name: 'Outros', color: '#14b8a6' },
];

const DEFAULT_PAYMENT_METHODS = [
  { name: 'Dinheiro', type: 'cash' as const, color: '#22c55e' },
  { name: 'Pix', type: 'pix' as const, color: '#14b8a6' },
  { name: 'Débito', type: 'debit' as const, color: '#38bdf8' },
  { name: 'Crédito', type: 'credit' as const, color: '#a78bfa' },
  { name: 'Vale-alimentação', type: 'voucher' as const, color: '#f97316' },
];

export async function runMobileSync(
  token: string,
  currentSnap: UserLocalSnapshot
): Promise<{ snapshot: UserLocalSnapshot; seededNew: boolean }> {
  const snap: UserLocalSnapshot = {
    ...currentSnap,
    payment_methods: [...currentSnap.payment_methods],
    categories: [...currentSnap.categories],
    budgets: [...currentSnap.budgets],
    transactions: [...currentSnap.transactions],
    cursors: { ...currentSnap.cursors } as SyncCursors,
    sync_issues: [...currentSnap.sync_issues],
  };

  const issuesMap = new Map<string, SyncIssue>(
    snap.sync_issues.map((i) => [`${i.table}:${i.id}`, i])
  );

  let cycle = 0;
  let hasMore = false;

  do {
    cycle++;
    const pushPayload: Record<TableName, unknown[]> = {
      payment_methods: [],
      categories: [],
      budgets: [],
      transactions: [],
    };
    const sentVersions: Record<TableName, Map<string, number>> = {
      payment_methods: new Map(),
      categories: new Map(),
      budgets: new Map(),
      transactions: new Map(),
    };

    for (const table of TABLES) {
      const dirty = (snap[table] as SyncableBase[]).filter((r) => r._dirty === 1).slice(0, 500);
      pushPayload[table] = dirty.map(stripDirty);
      for (const r of dirty) {
        sentVersions[table].set(r.id, r.client_updated_at);
      }
    }

    const res = await apiRequest<SyncApiResponse>('sync', {
      method: 'POST',
      token,
      body: {
        device_id: snap.device_id,
        cursors: snap.cursors,
        push: pushPayload,
      },
    });

    if (res.server_time) {
      snap.clock_offset = Math.round(res.server_time - Date.now());
    }

    // Processa push_result
    for (const table of TABLES) {
      const list = snap[table] as SyncableBase[];
      const mapById = new Map(list.map((r) => [r.id, r]));
      const pr = res.push_result?.[table] || { applied: [], ignored: [], invalid: [] };

      for (const id of [...(pr.applied || []), ...(pr.ignored || [])]) {
        const local = mapById.get(id);
        if (local && local._dirty === 1 && local.client_updated_at === sentVersions[table].get(id)) {
          mapById.set(id, { ...local, _dirty: 0 });
        }
        issuesMap.delete(`${table}:${id}`);
      }

      for (const inv of pr.invalid || []) {
        const local = mapById.get(inv.id);
        if (local && local._dirty === 1 && local.client_updated_at === sentVersions[table].get(inv.id)) {
          mapById.set(inv.id, { ...local, _dirty: 0 });
        }
        issuesMap.set(`${table}:${inv.id}`, {
          table,
          id: inv.id,
          error: inv.error,
          at: Date.now(),
        });
      }

      // Processa pull
      const pullTable = res.pull?.[table];
      if (pullTable) {
        for (const remote of pullTable.records || []) {
          const local = mapById.get(remote.id);
          if (local && local._dirty === 1 && local.client_updated_at > remote.client_updated_at) {
            continue;
          }
          mapById.set(remote.id, { ...remote, _dirty: 0 });
        }
        if (pullTable.next_cursor) {
          snap.cursors[table] = pullTable.next_cursor;
        }
      }

      (snap[table] as SyncableBase[]) = Array.from(mapById.values());
    }

    hasMore = TABLES.some((t) => Boolean(res.pull?.[t]?.has_more));
  } while (hasMore && cycle < 50);

  snap.sync_issues = Array.from(issuesMap.values());

  // Semeia categorias/metodos padrao somente apos primeiro pull vazio
  let seededNew = false;
  if (!snap.seeded) {
    const activeCats = snap.categories.filter((c) => c.deleted_at === null);
    const activePms = snap.payment_methods.filter((p) => p.deleted_at === null);
    if (activeCats.length === 0 && activePms.length === 0) {
      const now = Math.max(0, Math.round(Date.now() + snap.clock_offset));
      snap.payment_methods = DEFAULT_PAYMENT_METHODS.map((pm, idx) => ({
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
        _dirty: 1,
      }));
      snap.categories = [
        ...DEFAULT_EXPENSE_CATEGORIES.map((c, idx) => ({
          id: generateUuid(),
          name: c.name,
          kind: 'expense' as const,
          parent_id: null,
          color: c.color,
          sort_order: idx,
          archived: 0 as const,
          created_at: now,
          updated_at: now,
          client_updated_at: now,
          deleted_at: null,
          _dirty: 1 as const,
        })),
        ...DEFAULT_INCOME_CATEGORIES.map((c, idx) => ({
          id: generateUuid(),
          name: c.name,
          kind: 'income' as const,
          parent_id: null,
          color: c.color,
          sort_order: idx,
          archived: 0 as const,
          created_at: now,
          updated_at: now,
          client_updated_at: now,
          deleted_at: null,
          _dirty: 1 as const,
        })),
      ];
      seededNew = true;
    }
    snap.seeded = true;
  }

  snap.last_sync = Date.now();
  return { snapshot: snap, seededNew };
}
