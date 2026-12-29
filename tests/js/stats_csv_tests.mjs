// Testes unitarios de F6 (stats.js), F7 (resumos mensal/anual) e F8 (metas + CSV export/import).
import assert from 'node:assert/strict';
import { computeMonthlyDashboard, computeYearlySummary, resolveEffectiveBudgets } from '../../js/stats.js';
import { exportTransactionsCsv, parseCsvText, previewCsvImport, sanitizeCsvCell } from '../../js/csv.js';
import {
  challengeTotalCents,
  computeChallengeProgress,
  computeFiveRules,
  evaluateRecurringStatus,
  pickSuggestedNumber,
  targetNForGoalCents,
} from '../../js/planning.js';

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`[PASS] ${name}`);
}

const categories = [
  { id: 'c1', name: 'Alimentação', kind: 'expense', color: '#f97316', deleted_at: null },
  { id: 'c2', name: 'Transporte', kind: 'expense', color: '#38bdf8', deleted_at: null },
  { id: 'c3', name: 'Salário', kind: 'income', color: '#22c55e', deleted_at: null },
];
const paymentMethods = [
  { id: 'pm1', name: 'Pix', type: 'pix', color: '#14b8a6', deleted_at: null },
  { id: 'pm2', name: 'Crédito', type: 'credit', color: '#a78bfa', deleted_at: null },
];

const sampleTxs = [
  // Mes atual: 2026-10
  { id: 't1', type: 'income', amount_cents: 500000, occurred_on: '2026-10-01', category_id: 'c3', payment_method_id: null, description: 'Salário', deleted_at: null },
  { id: 't2', type: 'expense', amount_cents: 80000, occurred_on: '2026-10-05', category_id: 'c1', payment_method_id: 'pm1', description: 'Mercado', deleted_at: null },
  { id: 't3', type: 'expense', amount_cents: 20000, occurred_on: '2026-10-10', category_id: 'c2', payment_method_id: 'pm2', description: 'Uber', deleted_at: null },
  // Soft deleted nao deve contar
  { id: 't4', type: 'expense', amount_cents: 99999, occurred_on: '2026-10-12', category_id: 'c1', payment_method_id: 'pm1', description: 'Excluido', deleted_at: 1760000000000 },
  // Mes anterior: 2026-09
  { id: 't5', type: 'expense', amount_cents: 80000, occurred_on: '2026-09-08', category_id: 'c1', payment_method_id: 'pm1', description: 'Mercado set', deleted_at: null },
];

// --- F6: stats.js ---
test('F6: somas, saldo, percentuais e comparativo com mes anterior', () => {
  const s = computeMonthlyDashboard({
    transactions: sampleTxs,
    categories,
    paymentMethods,
    budgets: [],
    month: '2026-10',
    todayStr: '2026-10-20',
  });
  assert.equal(s.incomeCents, 500000);
  assert.equal(s.expenseCents, 100000);
  assert.equal(s.balanceCents, 400000);
  assert.equal(s.dailyAvgExpenseCents, 5000); // 100000 / 20 dias
  assert.equal(s.prevExpenseCents, 80000);
  assert.equal(s.deltaExpenseCents, 20000);
  assert.equal(Math.round(s.deltaExpensePercent), 25);
  assert.equal(s.byCategory[0].id, 'c1');
  assert.equal(Math.round(s.byCategory[0].percent), 80);
  assert.equal(Math.round(s.byCategory[1].percent), 20);
  assert.equal(s.largestExpense.id, 't2');
});

test('F6: mes sem dados nao gera NaN nem erro', () => {
  const s = computeMonthlyDashboard({
    transactions: sampleTxs,
    categories,
    paymentMethods,
    budgets: [],
    month: '2026-01',
    todayStr: '2026-10-20',
  });
  assert.equal(s.incomeCents, 0);
  assert.equal(s.expenseCents, 0);
  assert.equal(s.balanceCents, 0);
  assert.equal(s.byCategory.length, 0);
  assert.equal(s.deltaExpensePercent, null);
});

// --- F7: resumo anual e consistencia mensal ---
test('F7: resumo anual com meses vazios bate com totais do dashboard', () => {
  const y = computeYearlySummary({ transactions: sampleTxs, categories, year: 2026 });
  assert.equal(y.months.length, 12);
  assert.equal(y.totalIncomeCents, 500000);
  assert.equal(y.totalExpenseCents, 180000); // 100000 (out) + 80000 (set)
  assert.equal(y.totalBalanceCents, 320000);
  assert.equal(y.peakExpenseMonth.month, '2026-10');
  assert.equal(y.topCategory.id, 'c1');

  // Mes vazio (janeiro) zerado sem erro
  assert.equal(y.months[0].incomeCents, 0);
  assert.equal(y.months[0].expenseCents, 0);

  // Totais de outubro no anual == totais no dashboard mensal
  const dashOct = computeMonthlyDashboard({ transactions: sampleTxs, categories, paymentMethods, budgets: [], month: '2026-10' });
  assert.equal(y.months[9].incomeCents, dashOct.incomeCents);
  assert.equal(y.months[9].expenseCents, dashOct.expenseCents);
  assert.equal(y.months[9].balanceCents, dashOct.balanceCents);
});

// --- F8: metas (padrao vs especifico, duplicadas, alertas 80%/100%) ---
test('F8: meta especifica do mes vence a padrao e alertas 80%/100%', () => {
  const budgets = [
    { id: 'b1', category_id: 'c1', month: null, amount_cents: 100000, client_updated_at: 100, deleted_at: null },
    { id: 'b2', category_id: 'c1', month: '2026-10', amount_cents: 75000, client_updated_at: 200, deleted_at: null }, // 80000/75000 -> >100% danger
    { id: 'b3', category_id: 'c2', month: null, amount_cents: 24000, client_updated_at: 100, deleted_at: null }, // 20000/24000 -> 83.3% warn
  ];

  const eff = resolveEffectiveBudgets(budgets, '2026-10');
  assert.equal(eff.get('c1').id, 'b2');
  assert.equal(eff.get('c2').id, 'b3');

  const dash = computeMonthlyDashboard({
    transactions: sampleTxs,
    categories,
    paymentMethods,
    budgets,
    month: '2026-10',
  });
  const progC1 = dash.budgetProgress.find((p) => p.category_id === 'c1');
  const progC2 = dash.budgetProgress.find((p) => p.category_id === 'c2');
  assert.equal(progC1.status, 'danger');
  assert.equal(progC2.status, 'warn');
});

// --- F8: CSV export -> import roundtrip, protecao contra injecao e CSV malformado ---
test('F8: protecao contra injecao de formula em CSV', () => {
  assert.equal(sanitizeCsvCell('=CMD()'), "'=CMD()");
  assert.equal(sanitizeCsvCell('+1+1'), "'+1+1");
  assert.equal(sanitizeCsvCell('-100'), "'-100");
  assert.equal(sanitizeCsvCell('@SUM(A1)'), "'@SUM(A1)");
  assert.equal(sanitizeCsvCell('Mercado normal'), 'Mercado normal');
});

test('F8: exportar -> importar em conta vazia reproduz os mesmos totais', () => {
  const activeTxs = sampleTxs.filter((t) => t.deleted_at === null);
  const csv = exportTransactionsCsv({ transactions: activeTxs, categories, paymentMethods });
  assert.ok(csv.startsWith('\uFEFF'), 'CSV deve iniciar com UTF-8 BOM');

  const parsed = parseCsvText(csv);
  assert.equal(parsed.delimiter, ';');
  assert.equal(parsed.dataRows.length, activeTxs.length);

  const preview = previewCsvImport({
    dataRows: parsed.dataRows,
    mapping: { date: 0, type: 1, amount: 2, category: 3, method: 4, description: 5 },
    existingTransactions: [],
    categories: [],
    paymentMethods: [],
  });
  assert.equal(preview.invalid.length, 0);
  assert.equal(preview.valid.length, activeTxs.length);

  const origSum = activeTxs.reduce((acc, t) => acc + (t.type === 'income' ? t.amount_cents : -t.amount_cents), 0);
  const impSum = preview.valid.reduce((acc, t) => acc + (t.type === 'income' ? t.amount_cents : -t.amount_cents), 0);
  assert.equal(impSum, origSum);
});

test('F8: CSV malformado nao quebra e relata linhas invalidas', () => {
  const malformed = 'Data;Valor;Descricao\n99/99/2026;10,00;Data ruim\n10/10/2026;abc;Valor ruim\n10/10/2026;25,50;Valido\n';
  const parsed = parseCsvText(malformed);
  const preview = previewCsvImport({
    dataRows: parsed.dataRows,
    mapping: { date: 0, amount: 1, description: 2, category: -1, method: -1, type: -1 },
    existingTransactions: [],
    categories,
    paymentMethods,
  });
  assert.equal(preview.valid.length, 1);
  assert.equal(preview.invalid.length, 2);
});

test('Planejamento: 5 contas da paz financeira (salario R$ 5.000)', () => {
  const r = computeFiveRules(500000);
  assert.equal(r.fixedCents, 250000);         // R$ 2.500
  assert.equal(r.leisureCents, 150000);       // R$ 1.500
  assert.equal(r.investCents, 100000);        // R$ 1.000
  assert.equal(r.emergencyCents, 3000000);    // R$ 30.000
  assert.equal(r.independenceCents, 46500000);// R$ 465.000
});

test('Planejamento: desafio 1..283 soma R$ 40.186 e calcula N para meta', () => {
  assert.equal(challengeTotalCents(283), 4018600);
  assert.equal(targetNForGoalCents(4000000), 283);
  assert.equal(targetNForGoalCents(3000000), 245); // 245*246/2 = R$ 30.135

  const prog = computeChallengeProgress(283, [1, 2, 50, 283]);
  assert.equal(prog.savedCents, 33600); // 1+2+50+283 = R$ 336
  assert.equal(prog.checkedCount, 4);
  assert.equal(prog.remainingCount, 279);
  assert.equal(pickSuggestedNumber(283, prog.checkedSet, 'small'), 3);
  assert.equal(pickSuggestedNumber(283, prog.checkedSet, 'large'), 282);
});

test('Planejamento: 5 contas personalizaveis + desafio valor fixo + recorrentes', () => {
  const custom = computeFiveRules(600000, { fixedPct: 45, leisurePct: 25, investPct: 30, emergencyMonths: 12 });
  assert.equal(custom.fixedCents, 270000);
  assert.equal(custom.investCents, 180000);
  assert.equal(custom.emergencyCents, 7200000);

  // Desafio com valor fixo de R$ 100 por quadradinho (20 quadradinhos = R$ 2.000)
  const fixedProg = computeChallengeProgress(20, [1, 1, 5], 10000);
  assert.equal(fixedProg.totalCents, 200000);
  assert.equal(fixedProg.checkedCount, 2); // sem duplicar o quadradinho 1
  assert.equal(fixedProg.savedCents, 20000);

  assert.equal(evaluateRecurringStatus({ dueDay: 10, launchedMonths: ['2026-12'] }, '2026-12', 12).status, 'launched');
  assert.equal(evaluateRecurringStatus({ dueDay: 10, launchedMonths: [] }, '2026-12', 12).status, 'overdue');
  assert.equal(evaluateRecurringStatus({ dueDay: 15, launchedMonths: [] }, '2026-12', 12).status, 'due_soon');
});

console.log(`\nResumo F6/F7/F8 unitarios: ${passed} passaram.`);
