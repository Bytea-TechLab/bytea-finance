// Armazenamento local offline por usuario em AsyncStorage (espelhando IndexedDB do site).
import AsyncStorage from '@react-native-async-storage/async-storage';
import type {
  Budget,
  Category,
  MonthlyStatsResponse,
  PaymentMethod,
  SyncCursors,
  SyncIssue,
  Transaction,
  User,
  YearlyStatsResponse,
} from '../types';
import { daysInMonth, pad2, shiftMonth, todayLocal } from '../utils/date';
import { generateUuid } from '../utils/uuid';

const ACTIVE_USER_KEY = 'bytea_finance_active_user';

export interface UserLocalSnapshot {
  payment_methods: PaymentMethod[];
  categories: Category[];
  budgets: Budget[];
  transactions: Transaction[];
  cursors: SyncCursors;
  device_id: string;
  clock_offset: number;
  last_sync: number | null;
  sync_issues: SyncIssue[];
  seeded: boolean;
}

export function emptySnapshot(): UserLocalSnapshot {
  return {
    payment_methods: [],
    categories: [],
    budgets: [],
    transactions: [],
    cursors: {
      payment_methods: { t: 0, id: '' },
      categories: { t: 0, id: '' },
      budgets: { t: 0, id: '' },
      transactions: { t: 0, id: '' },
    },
    device_id: generateUuid(),
    clock_offset: 0,
    last_sync: null,
    sync_issues: [],
    seeded: false,
  };
}

function userDataKey(userId: number): string {
  return `bytea_finance_data_u${userId}`;
}

export async function saveActiveUser(user: User): Promise<void> {
  await AsyncStorage.setItem(ACTIVE_USER_KEY, JSON.stringify(user));
}

export async function loadActiveUser(): Promise<User | null> {
  const raw = await AsyncStorage.getItem(ACTIVE_USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
}

export async function clearActiveUser(): Promise<void> {
  await AsyncStorage.removeItem(ACTIVE_USER_KEY);
}

export async function loadUserSnapshot(userId: number): Promise<UserLocalSnapshot> {
  const raw = await AsyncStorage.getItem(userDataKey(userId));
  if (!raw) return emptySnapshot();
  try {
    const parsed = JSON.parse(raw) as Partial<UserLocalSnapshot>;
    return { ...emptySnapshot(), ...parsed };
  } catch {
    return emptySnapshot();
  }
}

export async function saveUserSnapshot(userId: number, snapshot: UserLocalSnapshot): Promise<void> {
  await AsyncStorage.setItem(userDataKey(userId), JSON.stringify(snapshot));
}

export async function clearUserSnapshot(userId: number): Promise<void> {
  await AsyncStorage.removeItem(userDataKey(userId));
}

export function countPendingDirty(snap: UserLocalSnapshot): number {
  return (
    snap.payment_methods.filter((r) => r._dirty === 1).length +
    snap.categories.filter((r) => r._dirty === 1).length +
    snap.budgets.filter((r) => r._dirty === 1).length +
    snap.transactions.filter((r) => r._dirty === 1).length
  );
}

// Fallback offline de calculos caso o celular esteja sem internet
// (online o app consome GET stats/monthly e GET stats/yearly diretamente do servidor).
export function computeMonthlyFallback(snap: UserLocalSnapshot, month: string): MonthlyStatsResponse {
  const prevMonth = shiftMonth(month, -1);
  const catMap = new Map(snap.categories.filter((c) => c.deleted_at === null).map((c) => [c.id, c]));
  const pmMap = new Map(snap.payment_methods.filter((m) => m.deleted_at === null).map((m) => [m.id, m]));

  let incomeCents = 0;
  let expenseCents = 0;
  let prevIncomeCents = 0;
  let prevExpenseCents = 0;
  let txCount = 0;
  let largest: MonthlyStatsResponse['largest_expense'] = null;

  const daysCur = daysInMonth(month);
  const daysPrev = daysInMonth(prevMonth);
  const dailyCur = new Array<number>(daysCur).fill(0);
  const dailyPrev = new Array<number>(daysPrev).fill(0);
  const byCatMap = new Map<string, { id: string | null; name: string; color: string; amount_cents: number; count: number }>();
  const byPmMap = new Map<string, { id: string | null; name: string; color: string; amount_cents: number; count: number }>();

  for (const tx of snap.transactions) {
    if (tx.deleted_at !== null) continue;
    const m = tx.occurred_on.slice(0, 7);
    const amount = Math.trunc(tx.amount_cents);
    const day = Number(tx.occurred_on.slice(8, 10));

    if (m === month) {
      txCount++;
      if (tx.type === 'income') {
        incomeCents += amount;
      } else {
        expenseCents += amount;
        if (!largest || amount > largest.amount_cents) {
          largest = { id: tx.id, amount_cents: amount, occurred_on: tx.occurred_on, description: tx.description };
        }
        if (day >= 1 && day <= daysCur) dailyCur[day - 1] += amount;

        const ck = tx.category_id || '__uncat__';
        const cat = tx.category_id ? catMap.get(tx.category_id) : null;
        if (!byCatMap.has(ck)) {
          byCatMap.set(ck, { id: tx.category_id, name: cat?.name || 'Sem categoria', color: cat?.color || '#94a3b8', amount_cents: 0, count: 0 });
        }
        const ce = byCatMap.get(ck)!;
        ce.amount_cents += amount;
        ce.count++;

        const pk = tx.payment_method_id || '__none__';
        const pm = tx.payment_method_id ? pmMap.get(tx.payment_method_id) : null;
        if (!byPmMap.has(pk)) {
          byPmMap.set(pk, { id: tx.payment_method_id, name: pm?.name || 'Sem método', color: pm?.color || '#6e46ff', amount_cents: 0, count: 0 });
        }
        const pe = byPmMap.get(pk)!;
        pe.amount_cents += amount;
        pe.count++;
      }
    } else if (m === prevMonth) {
      if (tx.type === 'income') prevIncomeCents += amount;
      else {
        prevExpenseCents += amount;
        if (day >= 1 && day <= daysPrev) dailyPrev[day - 1] += amount;
      }
    }
  }

  const maxDays = Math.max(daysCur, daysPrev);
  const cumCur: Array<number | null> = [];
  const cumPrev: Array<number | null> = [];
  let accC = 0;
  let accP = 0;
  for (let i = 0; i < maxDays; i++) {
    if (i < daysCur) { accC += dailyCur[i]; cumCur.push(accC); } else cumCur.push(null);
    if (i < daysPrev) { accP += dailyPrev[i]; cumPrev.push(accP); } else cumPrev.push(null);
  }

  const by_category = Array.from(byCatMap.values())
    .sort((a, b) => b.amount_cents - a.amount_cents)
    .map((x) => ({ ...x, percent: expenseCents > 0 ? Math.round((x.amount_cents / expenseCents) * 10000) / 100 : 0 }));

  const by_method = Array.from(byPmMap.values())
    .sort((a, b) => b.amount_cents - a.amount_cents)
    .map((x) => ({ ...x, percent: expenseCents > 0 ? Math.round((x.amount_cents / expenseCents) * 10000) / 100 : 0 }));

  // Metas efetivas
  const defB = new Map<string, Budget>();
  const specB = new Map<string, Budget>();
  for (const b of snap.budgets) {
    if (b.deleted_at !== null) continue;
    if (b.month === month) {
      const prev = specB.get(b.category_id);
      if (!prev || b.client_updated_at >= prev.client_updated_at) specB.set(b.category_id, b);
    } else if (!b.month) {
      const prev = defB.get(b.category_id);
      if (!prev || b.client_updated_at >= prev.client_updated_at) defB.set(b.category_id, b);
    }
  }
  const effB = new Map([...defB, ...specB]);
  const budget_progress = Array.from(effB.entries()).map(([cid, b]) => {
    const spent = byCatMap.get(cid)?.amount_cents || 0;
    const pct = b.amount_cents > 0 ? Math.round((spent / b.amount_cents) * 10000) / 100 : 0;
    const cat = catMap.get(cid);
    return {
      id: b.id,
      category_id: cid,
      category_name: cat?.name || 'Categoria',
      color: cat?.color || '#6e46ff',
      month: b.month,
      limit_cents: b.amount_cents,
      spent_cents: spent,
      percent: pct,
      status: (pct >= 100 ? 'danger' : pct >= 80 ? 'warn' : 'ok') as 'ok' | 'warn' | 'danger',
    };
  }).sort((a, b) => b.percent - a.percent);

  const today = todayLocal();
  const divisor = month === today.slice(0, 7) ? Math.max(1, Math.min(daysCur, Number(today.slice(8, 10)))) : daysCur;
  const deltaExp = expenseCents - prevExpenseCents;

  return {
    month,
    prev_month: prevMonth,
    income_cents: incomeCents,
    expense_cents: expenseCents,
    balance_cents: incomeCents - expenseCents,
    daily_avg_expense_cents: Math.round(expenseCents / divisor),
    transaction_count: txCount,
    largest_expense: largest,
    prev_income_cents: prevIncomeCents,
    prev_expense_cents: prevExpenseCents,
    delta_expense_cents: deltaExp,
    delta_expense_percent: prevExpenseCents > 0 ? Math.round((deltaExp / prevExpenseCents) * 10000) / 100 : null,
    by_category,
    by_method,
    daily_labels: Array.from({ length: maxDays }, (_, i) => String(i + 1)),
    cumulative_current: cumCur,
    cumulative_prev: cumPrev,
    budget_progress,
  };
}

export function computeYearlyFallback(snap: UserLocalSnapshot, year: number): YearlyStatsResponse {
  const yStr = String(year);
  const catMap = new Map(snap.categories.filter((c) => c.deleted_at === null).map((c) => [c.id, c]));
  const months = Array.from({ length: 12 }, (_, i) => ({
    month: `${yStr}-${pad2(i + 1)}`,
    month_number: i + 1,
    income_cents: 0,
    expense_cents: 0,
    balance_cents: 0,
    count: 0,
  }));

  let totalInc = 0;
  let totalExp = 0;
  let totalCount = 0;
  const byCatMap = new Map<string, { id: string | null; name: string; color: string; amount_cents: number; count: number }>();

  for (const tx of snap.transactions) {
    if (tx.deleted_at !== null || !tx.occurred_on.startsWith(`${yStr}-`)) continue;
    const idx = Number(tx.occurred_on.slice(5, 7)) - 1;
    if (idx < 0 || idx > 11) continue;
    const amount = Math.trunc(tx.amount_cents);
    months[idx].count++;
    totalCount++;
    if (tx.type === 'income') {
      months[idx].income_cents += amount;
      totalInc += amount;
    } else {
      months[idx].expense_cents += amount;
      totalExp += amount;
      const ck = tx.category_id || '__uncat__';
      const cat = tx.category_id ? catMap.get(tx.category_id) : null;
      if (!byCatMap.has(ck)) {
        byCatMap.set(ck, { id: tx.category_id, name: cat?.name || 'Sem categoria', color: cat?.color || '#94a3b8', amount_cents: 0, count: 0 });
      }
      const ce = byCatMap.get(ck)!;
      ce.amount_cents += amount;
      ce.count++;
    }
  }

  let peak: YearlyStatsResponse['peak_expense_month'] = null;
  for (const m of months) {
    m.balance_cents = m.income_cents - m.expense_cents;
    if (m.expense_cents > 0 && (!peak || m.expense_cents > peak.expense_cents)) peak = m;
  }

  const by_category = Array.from(byCatMap.values())
    .sort((a, b) => b.amount_cents - a.amount_cents)
    .map((x) => ({ ...x, percent: totalExp > 0 ? Math.round((x.amount_cents / totalExp) * 10000) / 100 : 0 }));

  return {
    year,
    months,
    total_income_cents: totalInc,
    total_expense_cents: totalExp,
    total_balance_cents: totalInc - totalExp,
    total_count: totalCount,
    avg_monthly_expense_cents: Math.round(totalExp / 12),
    peak_expense_month: peak,
    top_category: by_category[0] || null,
    by_category,
  };
}
