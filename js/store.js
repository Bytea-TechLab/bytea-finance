// Store reativo simples (subscribe/emit), sem dependencias externas.

const listeners = new Set();

const state = {
  mode: null, // null | 'auth' | 'demo'
  user: null,
  token: null,
  online: typeof navigator !== 'undefined' ? navigator.onLine : true,
  syncStatus: 'idle', // 'idle' | 'syncing' | 'synced' | 'error' | 'offline' | 'auth_expired'
  lastSyncAt: null,
  pendingCount: 0,
  syncProgress: null,
  theme: 'auto', // 'auto' | 'dark' | 'light'
  currentMonth: null,
  currentYear: null,
  dataVersion: 0,
  swUpdateAvailable: false,
  installPromptEvent: null,
};

export function getState() {
  return state;
}

export function setState(patch) {
  Object.assign(state, patch);
  for (const fn of listeners) {
    try {
      fn(state);
    } catch (err) {
      console.error('Store listener error:', err);
    }
  }
}

export function bumpDataVersion() {
  setState({ dataVersion: state.dataVersion + 1 });
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
