// Cliente HTTP unificado para a API PHP do Bytea Finance.
// Nunca registra tokens, senhas ou dados financeiros em logs.
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import type { MonthlyStatsResponse, User, YearlyStatsResponse } from '../types';

const API_URL_STORAGE_KEY = 'bytea_finance_api_url';

function detectExpoHostIp(): string | null {
  const hostUri =
    Constants.expoConfig?.hostUri ||
    (Constants as unknown as { manifest2?: { extra?: { expoClient?: { hostUri?: string } } } })
      .manifest2?.extra?.expoClient?.hostUri ||
    (Constants as unknown as { manifest?: { debuggerHost?: string } }).manifest?.debuggerHost ||
    null;

  if (!hostUri || typeof hostUri !== 'string') return null;
  const host = hostUri.split(':')[0]?.trim();
  if (!host || host === 'localhost' || host === '127.0.0.1') return null;
  return host;
}

export function getDefaultApiUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv && fromEnv.trim()) {
    return fromEnv.trim();
  }
  const lanIp = detectExpoHostIp();
  if (lanIp) {
    return `http://${lanIp}/bytea-finance/api/index.php`;
  }
  if (Platform.OS === 'android') {
    return 'http://10.0.2.2/bytea-finance/api/index.php';
  }
  return 'http://localhost/bytea-finance/api/index.php';
}

export async function getConfiguredApiUrl(): Promise<string> {
  const saved = await AsyncStorage.getItem(API_URL_STORAGE_KEY);
  return saved && saved.trim() ? saved.trim() : getDefaultApiUrl();
}

export async function setConfiguredApiUrl(url: string): Promise<void> {
  const cleaned = url.trim();
  if (!cleaned) {
    await AsyncStorage.removeItem(API_URL_STORAGE_KEY);
  } else {
    await AsyncStorage.setItem(API_URL_STORAGE_KEY, cleaned);
  }
}

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST';
  body?: unknown;
  token?: string | null;
  query?: Record<string, string>;
  timeoutMs?: number;
  apiUrlOverride?: string;
}

export async function apiRequest<T>(route: string, options: RequestOptions = {}): Promise<T> {
  const {
    method = 'POST',
    body = null,
    token = null,
    query = {},
    timeoutMs = 15000,
    apiUrlOverride,
  } = options;

  const baseUrl = apiUrlOverride || (await getConfiguredApiUrl());
  const params = new URLSearchParams({ r: route, ...query });
  const separator = baseUrl.includes('?') ? '&' : '?';
  const url = `${baseUrl}${separator}${params.toString()}`;

  const headers: Record<string, string> = {};
  if (token) {
    headers['X-Auth-Token'] = token;
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (method === 'POST') {
    headers['Content-Type'] = 'application/json';
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      method,
      headers,
      body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined,
      signal: controller.signal,
    });

    let data: { ok?: boolean; error?: string; message?: string } | null = null;
    try {
      data = await res.json();
    } catch {
      throw new ApiError(`Resposta inválida do servidor (HTTP ${res.status}).`, res.status, 'invalid_response');
    }

    if (!res.ok || !data?.ok) {
      throw new ApiError(
        data?.message || `Erro HTTP ${res.status}`,
        res.status,
        data?.error || 'api_error'
      );
    }

    return data as unknown as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ApiError('Tempo limite esgotado ao conectar ao servidor.', 0, 'timeout');
    }
    throw new ApiError('Não foi possível conectar ao servidor. Verifique sua internet ou a URL da API.', 0, 'network_error');
  } finally {
    clearTimeout(timer);
  }
}

export interface AuthResponse {
  ok: true;
  token: string;
  user: User;
  server_time: number;
}

export const authApi = {
  register: (payload: { name: string; email: string; password: string; device_label: string }) =>
    apiRequest<AuthResponse>('auth/register', { method: 'POST', body: payload }),

  login: (payload: { email: string; password: string; device_label: string }) =>
    apiRequest<AuthResponse>('auth/login', { method: 'POST', body: payload }),

  me: (token: string) =>
    apiRequest<{ ok: true; user: User; server_time: number }>('auth/me', { method: 'GET', token }),

  refresh: (token: string, deviceLabel: string) =>
    apiRequest<AuthResponse>('auth/refresh', { method: 'POST', token, body: { device_label: deviceLabel } }),

  logout: (token: string) =>
    apiRequest<{ ok: true; server_time: number }>('auth/logout', { method: 'POST', token }),

  logoutAll: (token: string) =>
    apiRequest<{ ok: true; server_time: number }>('auth/logout_all', { method: 'POST', token }),

  changePassword: (token: string, current_password: string, new_password: string) =>
    apiRequest<{ ok: true; server_time: number }>('auth/change_password', {
      method: 'POST',
      token,
      body: { current_password, new_password },
    }),

  deleteAccount: (token: string, password: string) =>
    apiRequest<{ ok: true; deleted: boolean; server_time: number }>('account/delete', {
      method: 'POST',
      token,
      body: { password },
    }),
};

export const statsApi = {
  monthly: (token: string, month: string) =>
    apiRequest<MonthlyStatsResponse & { ok: true; server_time: number }>('stats/monthly', {
      method: 'GET',
      token,
      query: { month },
    }),

  yearly: (token: string, year: number) =>
    apiRequest<YearlyStatsResponse & { ok: true; server_time: number }>('stats/yearly', {
      method: 'GET',
      token,
      query: { year: String(year) },
    }),
};
