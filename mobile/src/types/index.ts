// Tipos TypeScript alinhados exatamente ao contrato da API PHP e banco MariaDB.

export type TransactionType = 'expense' | 'income';
export type PaymentMethodType = 'credit' | 'debit' | 'pix' | 'voucher' | 'cash' | 'other';
export type ThemePreference = 'light' | 'dark' | 'auto';
export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error' | 'auth_expired';

export interface User {
  id: number;
  email: string;
  name: string;
  created_at: number;
}

export interface SyncableBase {
  id: string;
  created_at: number;
  updated_at: number;
  client_updated_at: number;
  deleted_at: number | null;
  _dirty?: 0 | 1;
}

export interface PaymentMethod extends SyncableBase {
  name: string;
  type: PaymentMethodType;
  color: string | null;
  sort_order: number;
  archived: 0 | 1;
}

export interface Category extends SyncableBase {
  name: string;
  kind: TransactionType;
  parent_id: string | null;
  color: string | null;
  sort_order: number;
  archived: 0 | 1;
}

export interface Budget extends SyncableBase {
  category_id: string;
  month: string | null; // YYYY-MM ou null (padrao)
  amount_cents: number;
}

export interface Transaction extends SyncableBase {
  type: TransactionType;
  amount_cents: number;
  occurred_on: string; // YYYY-MM-DD local
  category_id: string | null;
  payment_method_id: string | null;
  description: string;
  notes: string | null;
}

export interface SyncCursor {
  t: number;
  id: string;
}

export interface SyncCursors {
  payment_methods: SyncCursor;
  categories: SyncCursor;
  budgets: SyncCursor;
  transactions: SyncCursor;
}

export interface SyncIssue {
  table: string;
  id: string;
  error: string;
  at: number;
}

export interface BreakdownItem {
  id: string | null;
  name: string;
  color: string;
  amount_cents: number;
  count: number;
  percent: number;
}

export interface BudgetProgressItem {
  id: string;
  category_id: string;
  category_name: string;
  color: string;
  month: string | null;
  limit_cents: number;
  spent_cents: number;
  percent: number;
  status: 'ok' | 'warn' | 'danger';
}

export interface MonthlyStatsResponse {
  month: string;
  prev_month: string;
  income_cents: number;
  expense_cents: number;
  balance_cents: number;
  daily_avg_expense_cents: number;
  transaction_count: number;
  largest_expense: {
    id: string;
    amount_cents: number;
    occurred_on: string;
    description: string;
  } | null;
  prev_income_cents: number;
  prev_expense_cents: number;
  delta_expense_cents: number;
  delta_expense_percent: number | null;
  by_category: BreakdownItem[];
  by_method: BreakdownItem[];
  daily_labels: string[];
  cumulative_current: Array<number | null>;
  cumulative_prev: Array<number | null>;
  budget_progress: BudgetProgressItem[];
}

export interface YearlyMonthRow {
  month: string;
  month_number: number;
  income_cents: number;
  expense_cents: number;
  balance_cents: number;
  count: number;
}

export interface YearlyStatsResponse {
  year: number;
  months: YearlyMonthRow[];
  total_income_cents: number;
  total_expense_cents: number;
  total_balance_cents: number;
  total_count: number;
  avg_monthly_expense_cents: number;
  peak_expense_month: YearlyMonthRow | null;
  top_category: BreakdownItem | null;
  by_category: BreakdownItem[];
}
