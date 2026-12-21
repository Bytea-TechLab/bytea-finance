// Exportacao CSV (UTF-8 BOM + protecao contra injecao de formula) e JSON.
import type { Budget, Category, PaymentMethod, Transaction } from '../types';
import { formatDateBr } from './date';
import { formatCentsInput } from './money';

export function sanitizeCsvCell(value: string | null | undefined): string {
  let str = value == null ? '' : String(value);
  if (/^[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  if (/[;"\r\n]/.test(str)) {
    str = `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportTransactionsCsv(
  transactions: Transaction[],
  categories: Category[],
  paymentMethods: PaymentMethod[]
): string {
  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const pmMap = new Map(paymentMethods.map((m) => [m.id, m.name]));
  const lines = ['Data;Tipo;Valor;Categoria;Metodo;Descricao;Notas'];

  for (const tx of transactions) {
    if (tx.deleted_at !== null) continue;
    lines.push(
      [
        formatDateBr(tx.occurred_on),
        tx.type === 'income' ? 'Receita' : 'Despesa',
        formatCentsInput(tx.amount_cents),
        sanitizeCsvCell(tx.category_id ? catMap.get(tx.category_id) : ''),
        sanitizeCsvCell(tx.payment_method_id ? pmMap.get(tx.payment_method_id) : ''),
        sanitizeCsvCell(tx.description),
        sanitizeCsvCell(tx.notes),
      ].join(';')
    );
  }
  return '\uFEFF' + lines.join('\r\n');
}

export function exportBackupJson(data: {
  paymentMethods: PaymentMethod[];
  categories: Category[];
  budgets: Budget[];
  transactions: Transaction[];
}): string {
  return JSON.stringify(
    {
      exported_at: new Date().toISOString(),
      schema_version: 1,
      payment_methods: data.paymentMethods.filter((r) => r.deleted_at === null),
      categories: data.categories.filter((r) => r.deleted_at === null),
      budgets: data.budgets.filter((r) => r.deleted_at === null),
      transactions: data.transactions.filter((r) => r.deleted_at === null),
    },
    null,
    2
  );
}
