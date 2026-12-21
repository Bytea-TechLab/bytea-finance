// Cliente de sincronizacao offline-first (lote push+pull, LWW, sem polling).
import { apiRequest } from './auth.js';
import {
  ENTITY_STORES,
  getById,
  getDirty,
  getMeta,
  putRecord,
  setMeta,
} from './db.js';
import {
  refreshPendingCount,
  saveClockOffset,
  seedInitialDefaultsIfEmpty,
} from './repo.js';
import { bumpDataVersion, getState, setState } from './store.js';

let syncInFlight = null;
let debounceTimer = null;

function stripLocalFlags(rec) {
  const copy = { ...rec };
  delete copy._dirty;
  return copy;
}

export function scheduleDebouncedSync(delayMs = 2500) {
  const st = getState();
  if (st.mode !== 'auth' || !navigator.onLine) return;
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    syncNow().catch(() => {});
  }, delayMs);
}

export async function syncNow({ isInitialPull = false } = {}) {
  const st = getState();
  if (st.mode !== 'auth' || !st.token) return { ok: false, skipped: true };
  if (!navigator.onLine) {
    setState({ syncStatus: 'offline', syncProgress: null });
    return { ok: false, offline: true };
  }
  if (syncInFlight) {
    return syncInFlight;
  }

  syncInFlight = runSyncCycle({ isInitialPull })
    .finally(() => {
      syncInFlight = null;
    });
  return syncInFlight;
}

async function runSyncCycle({ isInitialPull }) {
  const st = getState();
  setState({
    syncStatus: 'syncing',
    syncProgress: isInitialPull ? 'Sincronizando dados iniciais…' : null,
  });

  try {
    const deviceId = (await getMeta('device_id', '')) || '';
    let cursors = (await getMeta('cursors', null)) || {
      payment_methods: { t: 0, id: '' },
      categories: { t: 0, id: '' },
      budgets: { t: 0, id: '' },
      transactions: { t: 0, id: '' },
    };

    const issuesMap = new Map();
    const existingIssues = (await getMeta('sync_issues', [])) || [];
    for (const iss of existingIssues) {
      issuesMap.set(`${iss.table}:${iss.id}`, iss);
    }

    let cycle = 0;
    let hasMore = false;
    let totalPulled = 0;

    do {
      cycle++;
      const pushPayload = {};
      const pushedVersions = {};

      // Somente envia push no primeiro ciclo (ou se sobraram lotes > 500)
      for (const table of ENTITY_STORES) {
        const dirty = await getDirty(table);
        const batch = dirty.slice(0, 500);
        pushPayload[table] = batch.map(stripLocalFlags);
        pushedVersions[table] = new Map(batch.map((r) => [r.id, r.client_updated_at]));
      }

      const data = await apiRequest('sync', {
        method: 'POST',
        token: getState().token,
        body: {
          device_id: deviceId,
          cursors,
          push: pushPayload,
        },
      });

      if (data.server_time) {
        await saveClockOffset(data.server_time);
      }

      // Processa resultado do push
      const pushResult = data.push_result || {};
      for (const table of ENTITY_STORES) {
        const resTable = pushResult[table] || { applied: [], ignored: [], invalid: [] };
        const sentMap = pushedVersions[table];

        // Limpa _dirty SOMENTE se client_updated_at local ainda for o mesmo que foi enviado
        for (const id of [...(resTable.applied || []), ...(resTable.ignored || [])]) {
          const local = await getById(table, id);
          if (local && local._dirty === 1 && local.client_updated_at === sentMap.get(id)) {
            await putRecord(table, { ...local, _dirty: 0 });
          }
          issuesMap.delete(`${table}:${id}`);
        }

        // Registra invalidos para a tela de Ajustes e nao tenta infinitamente em silencio
        for (const inv of resTable.invalid || []) {
          const local = await getById(table, inv.id);
          if (local && local._dirty === 1 && local.client_updated_at === sentMap.get(inv.id)) {
            await putRecord(table, { ...local, _dirty: 0 });
          }
          issuesMap.set(`${table}:${inv.id}`, {
            table,
            id: inv.id,
            error: inv.error,
            at: Date.now(),
          });
        }
      }

      // Processa pull
      hasMore = false;
      const pull = data.pull || {};
      for (const table of ENTITY_STORES) {
        const pTable = pull[table];
        if (!pTable) continue;

        for (const remote of pTable.records || []) {
          totalPulled++;
          const local = await getById(table, remote.id);
          // Se local esta _dirty e tem client_updated_at MAIOR, mantem o local
          if (local && local._dirty === 1 && local.client_updated_at > remote.client_updated_at) {
            continue;
          }
          await putRecord(table, { ...remote, _dirty: 0 });
        }

        if (pTable.next_cursor) {
          cursors[table] = pTable.next_cursor;
        }
        if (pTable.has_more) {
          hasMore = true;
        }
      }

      await setMeta('cursors', cursors);

      // Se ainda restam dirty (>500), continua
      let stillDirty = false;
      for (const table of ENTITY_STORES) {
        if ((await getDirty(table)).length > 0 && pushedVersions[table].size === 500) {
          stillDirty = true;
        }
      }
      if (stillDirty) hasMore = true;

      if (isInitialPull && hasMore) {
        setState({ syncProgress: `Baixando registros (${totalPulled} recebidos)…` });
      }
    } while (hasMore && cycle < 50);

    await setMeta('sync_issues', Array.from(issuesMap.values()));

    // Semear categorias/metodos padrao SOMENTE apos o primeiro pull bem-sucedido retornar 0 de ambos
    const alreadySeeded = await getMeta('seeded', false);
    if (!alreadySeeded) {
      const created = await seedInitialDefaultsIfEmpty({ markDirty: true });
      await setMeta('seeded', true);
      if (created) {
        // Sobe os seeds recem-criados em seguida
        scheduleDebouncedSync(300);
      }
    }

    const now = Date.now();
    await setMeta('last_sync', now);
    await refreshPendingCount();
    setState({
      syncStatus: 'synced',
      lastSyncAt: now,
      syncProgress: null,
    });
    bumpDataVersion();
    return { ok: true };
  } catch (err) {
    if (err && err.status === 401) {
      // NUNCA apagar dados locais em 401!
      setState({
        syncStatus: 'auth_expired',
        syncProgress: null,
      });
      return { ok: false, authExpired: true };
    }
    if (err && err.status === 429) {
      setState({
        syncStatus: 'error',
        syncProgress: null,
      });
      return { ok: false, rateLimited: true };
    }
    setState({
      syncStatus: navigator.onLine ? 'error' : 'offline',
      syncProgress: null,
    });
    return { ok: false, error: err };
  }
}

export async function getSyncIssues() {
  return (await getMeta('sync_issues', [])) || [];
}

export async function clearSyncIssues() {
  await setMeta('sync_issues', []);
  bumpDataVersion();
}

export function initSyncTriggers() {
  window.addEventListener('online', () => {
    setState({ online: true });
    if (getState().mode === 'auth') {
      syncNow().catch(() => {});
    }
  });

  window.addEventListener('offline', () => {
    setState({ online: false, syncStatus: 'offline' });
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && navigator.onLine && getState().mode === 'auth') {
      syncNow().catch(() => {});
    }
  });
}
