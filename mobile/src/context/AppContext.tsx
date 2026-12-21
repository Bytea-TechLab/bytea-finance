// Contexto central do aplicativo mobile: autenticacao unificada, NetInfo, sync e dados.
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import type {
  Budget,
  Category,
  MonthlyStatsResponse,
  PaymentMethod,
  PaymentMethodType,
  SyncStatus,
  Transaction,
  TransactionType,
  User,
  YearlyStatsResponse,
} from '../types';
import { ApiError, authApi, statsApi } from '../services/api';
import { deleteAuthToken, getAuthToken, saveAuthToken } from '../services/secureStorage';
import {
  clearActiveUser,
  clearUserSnapshot,
  computeMonthlyFallback,
  computeYearlyFallback,
  countPendingDirty,
  emptySnapshot,
  loadActiveUser,
  loadUserSnapshot,
  saveActiveUser,
  saveUserSnapshot,
  type UserLocalSnapshot,
} from '../services/localStore';
import { runMobileSync } from '../services/sync';
import { generateUuid } from '../utils/uuid';

interface AppContextValue {
  ready: boolean;
  user: User | null;
  online: boolean;
  syncStatus: SyncStatus;
  pendingCount: number;
  lastSyncAt: number | null;
  snapshot: UserLocalSnapshot;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: (forceWithPending?: boolean) => Promise<void>;
  logoutAll: (forceWithPending?: boolean) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  deleteAccount: (password: string) => Promise<void>;
  refreshToken: () => Promise<void>;
  syncNow: () => Promise<boolean>;
  fetchMonthlyStats: (month: string) => Promise<MonthlyStatsResponse>;
  fetchYearlyStats: (year: number) => Promise<YearlyStatsResponse>;
  saveTransaction: (input: {
    id?: string;
    type: TransactionType;
    amount_cents: number;
    occurred_on: string;
    category_id: string | null;
    payment_method_id: string | null;
    description: string;
    notes: string | null;
  }) => Promise<Transaction>;
  deleteTransaction: (id: string) => Promise<void>;
  restoreTransaction: (id: string) => Promise<void>;
  saveCategory: (input: {
    id?: string;
    name: string;
    kind: TransactionType;
    parent_id: string | null;
    color: string;
    archived?: 0 | 1;
  }) => Promise<void>;
  deleteCategory: (id: string) => Promise<boolean>;
  savePaymentMethod: (input: {
    id?: string;
    name: string;
    type: PaymentMethodType;
    color: string;
    archived?: 0 | 1;
  }) => Promise<void>;
  deletePaymentMethod: (id: string) => Promise<boolean>;
  saveBudget: (input: {
    id?: string;
    category_id: string;
    month: string | null;
    amount_cents: number;
  }) => Promise<void>;
  deleteBudget: (id: string) => Promise<void>;
  clearSyncIssues: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

function deviceLabel(): string {
  return `Bytea Finance Mobile (${Platform.OS})`;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [online, setOnline] = useState(true);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [snapshot, setSnapshot] = useState<UserLocalSnapshot>(emptySnapshot());

  const snapRef = useRef(snapshot);
  snapRef.current = snapshot;
  const tokenRef = useRef(token);
  tokenRef.current = token;
  const userRef = useRef(user);
  userRef.current = user;
  const onlineRef = useRef(online);
  onlineRef.current = online;
  const syncingRef = useRef(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const persistSnapshot = useCallback(async (uId: number, next: UserLocalSnapshot) => {
    snapRef.current = next;
    setSnapshot(next);
    await saveUserSnapshot(uId, next);
  }, []);

  const syncNow = useCallback(async (): Promise<boolean> => {
    const activeToken = tokenRef.current;
    const activeUser = userRef.current;
    if (!activeToken || !activeUser) return false;
    if (!onlineRef.current) {
      setSyncStatus('offline');
      return false;
    }
    if (syncingRef.current) return false;

    syncingRef.current = true;
    setSyncStatus('syncing');
    try {
      const { snapshot: updated, seededNew } = await runMobileSync(activeToken, snapRef.current);
      await persistSnapshot(activeUser.id, updated);
      setSyncStatus('synced');
      if (seededNew) {
        // Sobe seeds iniciais imediatamente
        syncingRef.current = false;
        const { snapshot: afterSeeds } = await runMobileSync(activeToken, snapRef.current);
        await persistSnapshot(activeUser.id, afterSeeds);
      }
      return true;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        // Nunca apaga dados locais em 401
        setSyncStatus('auth_expired');
      } else {
        setSyncStatus(onlineRef.current ? 'error' : 'offline');
      }
      return false;
    } finally {
      syncingRef.current = false;
    }
  }, [persistSnapshot]);

  const scheduleSync = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      syncNow().catch(() => {});
    }, 2000);
  }, [syncNow]);

  // Restauracao offline ao abrir o app
  useEffect(() => {
    (async () => {
      try {
        const [savedUser, savedToken] = await Promise.all([loadActiveUser(), getAuthToken()]);
        if (savedUser && savedToken) {
          const snap = await loadUserSnapshot(savedUser.id);
          setUser(savedUser);
          setToken(savedToken);
          userRef.current = savedUser;
          tokenRef.current = savedToken;
          snapRef.current = snap;
          setSnapshot(snap);
        }
      } finally {
        setReady(true);
      }
    })();
  }, []);

  // Monitoramento de conectividade (NetInfo) e retorno do app ao primeiro plano
  useEffect(() => {
    const unsubNet = NetInfo.addEventListener((state) => {
      const isConnected = Boolean(state.isConnected && state.isInternetReachable !== false);
      setOnline(isConnected);
      onlineRef.current = isConnected;
      if (isConnected && tokenRef.current) {
        syncNow().catch(() => {});
      } else if (!isConnected) {
        setSyncStatus('offline');
      }
    });

    const subApp = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && tokenRef.current && onlineRef.current) {
        syncNow().catch(() => {});
      }
    });

    return () => {
      unsubNet();
      subApp.remove();
    };
  }, [syncNow]);

  // Sincroniza assim que fica pronto e autenticado
  useEffect(() => {
    if (ready && user && token && online) {
      syncNow().catch(() => {});
    }
  }, [ready, user?.id]);

  const finishAuth = async (res: { token: string; user: User; server_time: number }) => {
    await saveAuthToken(res.token);
    await saveActiveUser(res.user);
    const snap = await loadUserSnapshot(res.user.id);
    snap.clock_offset = Math.round(res.server_time - Date.now());
    await saveUserSnapshot(res.user.id, snap);

    tokenRef.current = res.token;
    userRef.current = res.user;
    snapRef.current = snap;
    setToken(res.token);
    setUser(res.user);
    setSnapshot(snap);
    await syncNow();
  };

  const login = async (email: string, password: string) => {
    const res = await authApi.login({ email: email.trim(), password, device_label: deviceLabel() });
    await finishAuth(res);
  };

  const register = async (name: string, email: string, password: string) => {
    const res = await authApi.register({
      name: name.trim(),
      email: email.trim(),
      password,
      device_label: deviceLabel(),
    });
    await finishAuth(res);
  };

  const logout = async (forceWithPending = false) => {
    const pending = countPendingDirty(snapRef.current);
    if (pending > 0 && !forceWithPending) {
      throw new ApiError(`Existem ${pending} alterações pendentes não sincronizadas.`, 409, 'pending_changes');
    }
    if (tokenRef.current && onlineRef.current) {
      try {
        await authApi.logout(tokenRef.current);
      } catch {
        // segue logout local
      }
    }
    const uid = userRef.current?.id;
    await deleteAuthToken();
    await clearActiveUser();
    if (uid) await clearUserSnapshot(uid);

    tokenRef.current = null;
    userRef.current = null;
    const blank = emptySnapshot();
    snapRef.current = blank;
    setToken(null);
    setUser(null);
    setSnapshot(blank);
    setSyncStatus('idle');
  };

  const logoutAll = async (forceWithPending = false) => {
    const pending = countPendingDirty(snapRef.current);
    if (pending > 0 && !forceWithPending) {
      throw new ApiError(`Existem ${pending} alterações pendentes não sincronizadas.`, 409, 'pending_changes');
    }
    if (tokenRef.current) {
      await authApi.logoutAll(tokenRef.current);
    }
    await logout(true);
  };

  const changePassword = async (currentPassword: string, newPassword: string) => {
    if (!tokenRef.current) throw new ApiError('Não autenticado.', 401, 'unauthorized');
    await authApi.changePassword(tokenRef.current, currentPassword, newPassword);
  };

  const deleteAccount = async (password: string) => {
    if (!tokenRef.current) throw new ApiError('Não autenticado.', 401, 'unauthorized');
    await authApi.deleteAccount(tokenRef.current, password);
    await logout(true);
  };

  const refreshToken = async () => {
    if (!tokenRef.current) return;
    const res = await authApi.refresh(tokenRef.current, deviceLabel());
    await saveAuthToken(res.token);
    tokenRef.current = res.token;
    setToken(res.token);
  };

  // Online: usa o calculo autoritativo do servidor (GET stats/monthly e GET stats/yearly)
  // Offline ou com pendencias locais: usa fallback consistente em centavos inteiros
  const fetchMonthlyStats = useCallback(async (month: string): Promise<MonthlyStatsResponse> => {
    if (tokenRef.current && onlineRef.current && countPendingDirty(snapRef.current) === 0) {
      try {
        return await statsApi.monthly(tokenRef.current, month);
      } catch {
        // fallback offline transparente
      }
    }
    return computeMonthlyFallback(snapRef.current, month);
  }, []);

  const fetchYearlyStats = useCallback(async (year: number): Promise<YearlyStatsResponse> => {
    if (tokenRef.current && onlineRef.current && countPendingDirty(snapRef.current) === 0) {
      try {
        return await statsApi.yearly(tokenRef.current, year);
      } catch {
        // fallback offline transparente
      }
    }
    return computeYearlyFallback(snapRef.current, year);
  }, []);

  const nowCorrected = () => Math.max(0, Math.round(Date.now() + snapRef.current.clock_offset));

  const saveTransaction: AppContextValue['saveTransaction'] = async (input) => {
    const uid = userRef.current?.id;
    if (!uid) throw new Error('Sessão não encontrada.');
    const now = nowCorrected();
    const prev = input.id ? snapRef.current.transactions.find((t) => t.id === input.id) : undefined;
    const record: Transaction = {
      id: prev?.id || input.id || generateUuid(),
      type: input.type,
      amount_cents: Math.trunc(input.amount_cents),
      occurred_on: input.occurred_on,
      category_id: input.category_id,
      payment_method_id: input.payment_method_id,
      description: input.description.trim(),
      notes: input.notes && input.notes.trim() ? input.notes.trim() : null,
      created_at: prev?.created_at ?? now,
      updated_at: now,
      client_updated_at: now,
      deleted_at: null,
      _dirty: 1,
    };
    const nextList = [
      ...snapRef.current.transactions.filter((t) => t.id !== record.id),
      record,
    ];
    await persistSnapshot(uid, { ...snapRef.current, transactions: nextList });
    scheduleSync();
    return record;
  };

  const deleteTransaction = async (id: string) => {
    const uid = userRef.current?.id;
    if (!uid) return;
    const now = nowCorrected();
    const nextList = snapRef.current.transactions.map((t) =>
      t.id === id ? { ...t, deleted_at: now, client_updated_at: now, _dirty: 1 as const } : t
    );
    await persistSnapshot(uid, { ...snapRef.current, transactions: nextList });
    scheduleSync();
  };

  const restoreTransaction = async (id: string) => {
    const uid = userRef.current?.id;
    if (!uid) return;
    const now = nowCorrected();
    const nextList = snapRef.current.transactions.map((t) =>
      t.id === id ? { ...t, deleted_at: null, client_updated_at: now, _dirty: 1 as const } : t
    );
    await persistSnapshot(uid, { ...snapRef.current, transactions: nextList });
    scheduleSync();
  };

  const saveCategory: AppContextValue['saveCategory'] = async (input) => {
    const uid = userRef.current?.id;
    if (!uid) return;
    const now = nowCorrected();
    const prev = input.id ? snapRef.current.categories.find((c) => c.id === input.id) : undefined;
    const record: Category = {
      id: prev?.id || input.id || generateUuid(),
      name: input.name.trim(),
      kind: input.kind,
      parent_id: input.parent_id,
      color: input.color || '#6e46ff',
      sort_order: prev?.sort_order ?? snapRef.current.categories.length,
      archived: input.archived ?? prev?.archived ?? 0,
      created_at: prev?.created_at ?? now,
      updated_at: now,
      client_updated_at: now,
      deleted_at: null,
      _dirty: 1,
    };
    const nextList = [...snapRef.current.categories.filter((c) => c.id !== record.id), record];
    await persistSnapshot(uid, { ...snapRef.current, categories: nextList });
    scheduleSync();
  };

  const deleteCategory = async (id: string): Promise<boolean> => {
    const uid = userRef.current?.id;
    if (!uid) return false;
    const inUse =
      snapRef.current.transactions.some((t) => t.deleted_at === null && t.category_id === id) ||
      snapRef.current.budgets.some((b) => b.deleted_at === null && b.category_id === id) ||
      snapRef.current.categories.some((c) => c.deleted_at === null && c.parent_id === id);
    if (inUse) return false;

    const now = nowCorrected();
    const nextList = snapRef.current.categories.map((c) =>
      c.id === id ? { ...c, deleted_at: now, client_updated_at: now, _dirty: 1 as const } : c
    );
    await persistSnapshot(uid, { ...snapRef.current, categories: nextList });
    scheduleSync();
    return true;
  };

  const savePaymentMethod: AppContextValue['savePaymentMethod'] = async (input) => {
    const uid = userRef.current?.id;
    if (!uid) return;
    const now = nowCorrected();
    const prev = input.id ? snapRef.current.payment_methods.find((p) => p.id === input.id) : undefined;
    const record: PaymentMethod = {
      id: prev?.id || input.id || generateUuid(),
      name: input.name.trim(),
      type: input.type,
      color: input.color || '#6e46ff',
      sort_order: prev?.sort_order ?? snapRef.current.payment_methods.length,
      archived: input.archived ?? prev?.archived ?? 0,
      created_at: prev?.created_at ?? now,
      updated_at: now,
      client_updated_at: now,
      deleted_at: null,
      _dirty: 1,
    };
    const nextList = [...snapRef.current.payment_methods.filter((p) => p.id !== record.id), record];
    await persistSnapshot(uid, { ...snapRef.current, payment_methods: nextList });
    scheduleSync();
  };

  const deletePaymentMethod = async (id: string): Promise<boolean> => {
    const uid = userRef.current?.id;
    if (!uid) return false;
    const inUse = snapRef.current.transactions.some((t) => t.deleted_at === null && t.payment_method_id === id);
    if (inUse) return false;

    const now = nowCorrected();
    const nextList = snapRef.current.payment_methods.map((p) =>
      p.id === id ? { ...p, deleted_at: now, client_updated_at: now, _dirty: 1 as const } : p
    );
    await persistSnapshot(uid, { ...snapRef.current, payment_methods: nextList });
    scheduleSync();
    return true;
  };

  const saveBudget: AppContextValue['saveBudget'] = async (input) => {
    const uid = userRef.current?.id;
    if (!uid) return;
    const now = nowCorrected();
    const prev = input.id
      ? snapRef.current.budgets.find((b) => b.id === input.id)
      : snapRef.current.budgets.find(
          (b) => b.deleted_at === null && b.category_id === input.category_id && (b.month || null) === (input.month || null)
        );
    const record: Budget = {
      id: prev?.id || generateUuid(),
      category_id: input.category_id,
      month: input.month || null,
      amount_cents: Math.trunc(input.amount_cents),
      created_at: prev?.created_at ?? now,
      updated_at: now,
      client_updated_at: now,
      deleted_at: null,
      _dirty: 1,
    };
    const nextList = [...snapRef.current.budgets.filter((b) => b.id !== record.id), record];
    await persistSnapshot(uid, { ...snapRef.current, budgets: nextList });
    scheduleSync();
  };

  const deleteBudget = async (id: string) => {
    const uid = userRef.current?.id;
    if (!uid) return;
    const now = nowCorrected();
    const nextList = snapRef.current.budgets.map((b) =>
      b.id === id ? { ...b, deleted_at: now, client_updated_at: now, _dirty: 1 as const } : b
    );
    await persistSnapshot(uid, { ...snapRef.current, budgets: nextList });
    scheduleSync();
  };

  const clearSyncIssues = async () => {
    const uid = userRef.current?.id;
    if (!uid) return;
    await persistSnapshot(uid, { ...snapRef.current, sync_issues: [] });
  };

  return (
    <AppContext.Provider
      value={{
        ready,
        user,
        online,
        syncStatus,
        pendingCount: countPendingDirty(snapshot),
        lastSyncAt: snapshot.last_sync,
        snapshot,
        login,
        register,
        logout,
        logoutAll,
        changePassword,
        deleteAccount,
        refreshToken,
        syncNow,
        fetchMonthlyStats,
        fetchYearlyStats,
        saveTransaction,
        deleteTransaction,
        restoreTransaction,
        saveCategory,
        deleteCategory,
        savePaymentMethod,
        deletePaymentMethod,
        saveBudget,
        deleteBudget,
        clearSyncIssues,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp deve ser usado dentro de AppProvider');
  return ctx;
}
