// Autenticacao, sessao offline e chamadas auth/* da API.
import { API_URL } from './config.js';
import {
  closeUserDatabase,
  deleteDatabaseByName,
  getMeta,
  getSessionValue,
  openUserDatabase,
  removeSessionValue,
  setMeta,
  setSessionValue,
} from './db.js';
import { generateUuid } from './util/uuid.js';
import { loadClockOffset, refreshPendingCount, saveClockOffset } from './repo.js';
import { getState, setState } from './store.js';

export function userDbName(userId) {
  return `financas-v1-u${userId}`;
}

export async function apiRequest(route, { method = 'POST', body = null, token = null } = {}) {
  const headers = {};
  if (token) {
    headers['X-Auth-Token'] = token;
  }
  const init = { method, headers, cache: 'no-store' };
  if (method === 'POST') {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body ?? {});
  }

  const res = await fetch(`${API_URL}?r=${encodeURIComponent(route)}`, init);
  let data = null;
  try {
    data = await res.json();
  } catch {
    throw new Error(`Resposta inesperada do servidor (HTTP ${res.status}).`);
  }

  if (!res.ok || !data?.ok) {
    const err = new Error(data?.message || `Erro HTTP ${res.status}`);
    err.status = res.status;
    err.code = data?.error || 'api_error';
    throw err;
  }

  return data;
}

async function openAuthenticatedSession(user, token, serverTimeMs = null) {
  await openUserDatabase(userDbName(user.id));
  await setMeta('token', token);
  await setMeta('user', user);

  let deviceId = await getMeta('device_id', null);
  if (!deviceId) {
    deviceId = generateUuid();
    await setMeta('device_id', deviceId);
  }

  if (serverTimeMs) {
    await saveClockOffset(serverTimeMs);
  } else {
    await loadClockOffset();
  }

  await setSessionValue('active_session', {
    mode: 'auth',
    userId: user.id,
    user,
  });

  const lastSync = await getMeta('last_sync', null);
  setState({
    mode: 'auth',
    user,
    token,
    lastSyncAt: lastSync,
    syncStatus: navigator.onLine ? 'idle' : 'offline',
  });
  await refreshPendingCount();
}

export async function register({ name, email, password }) {
  const deviceLabel = navigator.userAgent ? navigator.userAgent.slice(0, 60) : 'Web';
  const data = await apiRequest('auth/register', {
    method: 'POST',
    body: { name, email, password, device_label: deviceLabel },
  });
  await openAuthenticatedSession(data.user, data.token, data.server_time);
  return data.user;
}

export async function login({ email, password }) {
  const deviceLabel = navigator.userAgent ? navigator.userAgent.slice(0, 60) : 'Web';
  const data = await apiRequest('auth/login', {
    method: 'POST',
    body: { email, password, device_label: deviceLabel },
  });
  await openAuthenticatedSession(data.user, data.token, data.server_time);
  return data.user;
}

export async function restoreSessionOffline() {
  const saved = await getSessionValue('active_session', null);
  if (!saved) return null;

  if (saved.mode === 'demo') {
    await openUserDatabase('financas-demo');
    await loadClockOffset();
    setState({
      mode: 'demo',
      user: { id: 0, name: 'Visitante (Demo)', email: 'demo@local' },
      token: null,
      syncStatus: 'idle',
      pendingCount: 0,
    });
    return 'demo';
  }

  if (saved.mode === 'auth' && saved.userId) {
    await openUserDatabase(userDbName(saved.userId));
    const token = await getMeta('token', null);
    const user = (await getMeta('user', null)) || saved.user;
    if (!token || !user) {
      closeUserDatabase();
      await removeSessionValue('active_session');
      return null;
    }
    await loadClockOffset();
    const lastSync = await getMeta('last_sync', null);
    setState({
      mode: 'auth',
      user,
      token,
      lastSyncAt: lastSync,
      syncStatus: navigator.onLine ? 'idle' : 'offline',
    });
    await refreshPendingCount();
    return 'auth';
  }

  return null;
}

export async function logout({ forceWithPending = false } = {}) {
  const st = getState();
  if (st.mode === 'auth' && st.pendingCount > 0 && !forceWithPending) {
    const err = new Error('Existem alterações pendentes não sincronizadas.');
    err.code = 'pending_changes';
    throw err;
  }

  if (st.mode === 'auth' && st.token && navigator.onLine) {
    try {
      await apiRequest('auth/logout', { method: 'POST', token: st.token });
    } catch {
      // Continua logout local mesmo se o servidor estiver inacessivel
    }
  }

  const dbToDelete = st.mode === 'auth' && st.user ? userDbName(st.user.id) : null;
  closeUserDatabase();
  if (dbToDelete) {
    await deleteDatabaseByName(dbToDelete);
  }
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

export async function logoutAll({ forceWithPending = false } = {}) {
  const st = getState();
  if (st.pendingCount > 0 && !forceWithPending) {
    const err = new Error('Existem alterações pendentes não sincronizadas.');
    err.code = 'pending_changes';
    throw err;
  }
  if (st.token) {
    await apiRequest('auth/logout_all', { method: 'POST', token: st.token });
  }
  await logout({ forceWithPending: true });
}

export async function changePassword({ currentPassword, newPassword }) {
  const st = getState();
  return apiRequest('auth/change_password', {
    method: 'POST',
    token: st.token,
    body: { current_password: currentPassword, new_password: newPassword },
  });
}

export async function deleteAccount({ password }) {
  const st = getState();
  await apiRequest('account/delete', {
    method: 'POST',
    token: st.token,
    body: { password },
  });
  await logout({ forceWithPending: true });
}
