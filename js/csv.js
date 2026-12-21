// Exportar (CSV com ';' + UTF-8 BOM + protecao de injecao; JSON completo) e Importar CSV.
import { formatDateBr, parseFlexibleDate } from './util/date.js';
import { formatCentsInput, parseMoneyToCents } from './util/money.js';

/**
 * Protecao contra injecao de formula em CSV (secao 8):
 * celulas de texto que comecam com =, +, - ou @ recebem apostrofo no inicio.
 */
export function sanitizeCsvCell(value) {
  let str = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  if (/[;"\r\n]/.test(str)) {
    str = `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportTransactionsCsv({ transactions = [], categories = [], paymentMethods = [] }) {
  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const pmMap = new Map(paymentMethods.map((m) => [m.id, m.name]));

  const headers = ['Data', 'Tipo', 'Valor', 'Categoria', 'Metodo', 'Descricao', 'Notas'];
  const lines = [headers.join(';')];

  for (const tx of transactions) {
    if (tx.deleted_at !== null) continue;
    const row = [
      formatDateBr(tx.occurred_on),
      tx.type === 'income' ? 'Receita' : 'Despesa',
      formatCentsInput(tx.amount_cents),
      sanitizeCsvCell(tx.category_id ? (catMap.get(tx.category_id) || '') : ''),
      sanitizeCsvCell(tx.payment_method_id ? (pmMap.get(tx.payment_method_id) || '') : ''),
      sanitizeCsvCell(tx.description || ''),
      sanitizeCsvCell(tx.notes || ''),
    ];
    lines.push(row.join(';'));
  }

  return '\uFEFF' + lines.join('\r\n');
}

export function exportBackupJson({ paymentMethods = [], categories = [], budgets = [], transactions = [] }) {
  return JSON.stringify(
    {
      exported_at: new Date().toISOString(),
      schema_version: 1,
      payment_methods: paymentMethods.filter((r) => r.deleted_at === null),
      categories: categories.filter((r) => r.deleted_at === null),
      budgets: budgets.filter((r) => r.deleted_at === null),
      transactions: transactions.filter((r) => r.deleted_at === null),
    },
    null,
    2
  );
}

/**
 * Parser CSV tolerante (detecta delimitador ';' ou ',', suporta aspas e quebras CRLF/LF).
 */
export function parseCsvText(rawText) {
  const text = String(rawText || '').replace(/^\uFEFF/, '');
  const firstLine = text.split(/\r?\n/, 1)[0] || '';
  const semiCount = (firstLine.match(/;/g) || []).length;
  const commaCount = (firstLine.match(/,/g) || []).length;
  const delimiter = semiCount >= commaCount ? ';' : ',';

  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r') {
      continue;
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some((cell) => cell !== '')) {
        rows.push(row);
      }
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell !== '')) {
      rows.push(row);
    }
  }

  if (rows.length === 0) {
    return { delimiter, headers: [], dataRows: [] };
  }

  return {
    delimiter,
    headers: rows[0],
    dataRows: rows.slice(1),
  };
}

function normalizeText(s) {
  return String(s || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function stripLeadingCsvGuard(s) {
  const str = String(s || '').trim();
  return /^'[=+\-@]/.test(str) ? str.slice(1) : str;
}

export function previewCsvImport({
  dataRows = [],
  mapping = {},
  existingTransactions = [],
  categories = [],
  paymentMethods = [],
}) {
  const dupSet = new Set(
    existingTransactions
      .filter((t) => t.deleted_at === null)
      .map((t) => `${t.occurred_on}|${t.amount_cents}|${normalizeText(t.description)}`)
  );

  const catByName = new Map(
    categories.filter((c) => c.deleted_at === null).map((c) => [`${c.kind}:${normalizeText(c.name)}`, c])
  );
  const pmByName = new Map(
    paymentMethods.filter((m) => m.deleted_at === null).map((m) => [normalizeText(m.name), m])
  );

  const valid = [];
  const duplicates = [];
  const invalid = [];
  const missingCategories = new Map();
  const missingMethods = new Map();

  dataRows.forEach((cols, idx) => {
    const lineNum = idx + 2;
    const rawDate = mapping.date >= 0 ? (cols[mapping.date] ?? '') : '';
    const rawAmount = mapping.amount >= 0 ? (cols[mapping.amount] ?? '') : '';
    const rawDesc = mapping.description >= 0 ? stripLeadingCsvGuard(cols[mapping.description] ?? '') : '';
    const rawCat = mapping.category >= 0 ? stripLeadingCsvGuard(cols[mapping.category] ?? '') : '';
    const rawPm = mapping.method >= 0 ? stripLeadingCsvGuard(cols[mapping.method] ?? '') : '';
    const rawType = mapping.type >= 0 ? (cols[mapping.type] ?? '') : '';

    const occurredOn = parseFlexibleDate(rawDate);
    if (!occurredOn) {
      invalid.push({ line: lineNum, reason: `Data inválida: "${rawDate}"` });
      return;
    }

    // Valor pode vir negativo indicando despesa
    let amountStr = String(rawAmount || '').trim();
    let inferredType = 'expense';
    if (amountStr.startsWith('-')) {
      inferredType = 'expense';
      amountStr = amountStr.slice(1).trim();
    }
    const amountCents = parseMoneyToCents(amountStr);
    if (amountCents === null || amountCents <= 0) {
      invalid.push({ line: lineNum, reason: `Valor inválido: "${rawAmount}"` });
      return;
    }

    const normType = normalizeText(rawType);
    let type = inferredType;
    if (normType.includes('receit') || normType === 'income' || normType === 'entrada' || normType === 'credito') {
      type = 'income';
    } else if (normType.includes('despes') || normType === 'expense' || normType === 'saida') {
      type = 'expense';
    }

    const catKey = rawCat ? `${type}:${normalizeText(rawCat)}` : null;
    const matchedCat = catKey ? catByName.get(catKey) || null : null;
    if (rawCat && !matchedCat) {
      missingCategories.set(catKey, { name: rawCat.slice(0, 60), kind: type });
    }

    const pmKey = rawPm ? normalizeText(rawPm) : null;
    const matchedPm = pmKey ? pmByName.get(pmKey) || null : null;
    if (rawPm && !matchedPm) {
      missingMethods.set(pmKey, { name: rawPm.slice(0, 60) });
    }

    const item = {
      line: lineNum,
      type,
      amount_cents: amountCents,
      occurred_on: occurredOn,
      description: rawDesc.slice(0, 255),
      category_id: matchedCat ? matchedCat.id : null,
      category_name: rawCat || null,
      payment_method_id: matchedPm ? matchedPm.id : null,
      payment_method_name: rawPm || null,
    };

    const dupKey = `${occurredOn}|${amountCents}|${normalizeText(item.description)}`;
    if (dupSet.has(dupKey)) {
      duplicates.push(item);
    } else {
      valid.push(item);
      dupSet.add(dupKey);
    }
  });

  return {
    valid,
    duplicates,
    invalid,
    missingCategories: Array.from(missingCategories.values()),
    missingMethods: Array.from(missingMethods.values()),
  };
}
