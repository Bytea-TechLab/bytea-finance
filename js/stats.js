// Agregacoes financeiras puras no cliente (100% offline, calculos em centavos inteiros).
import { daysInMonth, monthKey, pad2, shiftMonth, todayLocal } from './util/date.js';

/**
 * Resolve metas efetivas para um mes (YYYY-MM).
 * Regra: meta especifica do mes vence a padrao (month === null).
 * Entre duplicadas no mesmo escopo, vence a de maior client_updated_at.
 */
export function resolveEffectiveBudgets(budgets, month) {
  const byCatSpecific = new Map();
  const byCatDefault = new Map();

  for (const b of budgets || []) {
    if (b.deleted_at !== null) continue;
    if (b.month === month) {
      const prev = byCatSpecific.get(b.category_id);
      if (!prev || (b.client_updated_at || 0) >= (prev.client_updated_at || 0)) {
        byCatSpecific.set(b.category_id, b);
      }
    } else if (b.month === null || b.month === '') {
      const prev = byCatDefault.get(b.category_id);
      if (!prev || (b.client_updated_at || 0) >= (prev.client_updated_at || 0)) {
        byCatDefault.set(b.category_id, b);
      }
    }
  }

  const effective = new Map();
  for (const [catId, b] of byCatDefault.entries()) {
    effective.set(catId, b);
  }
  for (const [catId, b] of byCatSpecific.entries()) {
    effective.set(catId, b);
  }
  return effective;
}

export function computeMonthlyDashboard({
  transactions = [],
  categories = [],
  paymentMethods = [],
  budgets = [],
  month,
  todayStr = todayLocal(),
}) {
  const prevMonth = shiftMonth(month, -1);
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const pmMap = new Map(paymentMethods.map((m) => [m.id, m]));

  let incomeCents = 0;
  let expenseCents = 0;
  let prevExpenseCents = 0;
  let prevIncomeCents = 0;
  let transactionCount = 0;
  let largestExpense = null;

  const byCategoryMap = new Map();
  const byMethodMap = new Map();

  const daysCur = daysInMonth(month);
  const daysPrev = daysInMonth(prevMonth);
  const dailyExpense = new Array(daysCur).fill(0);
  const prevDailyExpense = new Array(daysPrev).fill(0);

  for (const tx of transactions) {
    if (tx.deleted_at !== null) continue;
    const m = monthKey(tx.occurred_on);
    const amount = Math.trunc(Number(tx.amount_cents || 0));

    if (m === month) {
      transactionCount++;
      if (tx.type === 'income') {
        incomeCents += amount;
      } else {
        expenseCents += amount;
        if (!largestExpense || amount > largestExpense.amount_cents) {
          largestExpense = tx;
        }

        const dayNum = Number(String(tx.occurred_on).slice(8, 10));
        if (dayNum >= 1 && dayNum <= daysCur) {
          dailyExpense[dayNum - 1] += amount;
        }

        const catKey = tx.category_id || '__uncategorized__';
        const cat = tx.category_id ? catMap.get(tx.category_id) : null;
        if (!byCategoryMap.has(catKey)) {
          byCategoryMap.set(catKey, {
            id: tx.category_id || null,
            name: cat ? cat.name : 'Sem categoria',
            color: cat?.color || '#94a3b8',
            amount_cents: 0,
            count: 0,
          });
        }
        const cEntry = byCategoryMap.get(catKey);
        cEntry.amount_cents += amount;
        cEntry.count += 1;

        const pmKey = tx.payment_method_id || '__none__';
        const pm = tx.payment_method_id ? pmMap.get(tx.payment_method_id) : null;
        if (!byMethodMap.has(pmKey)) {
          byMethodMap.set(pmKey, {
            id: tx.payment_method_id || null,
            name: pm ? pm.name : 'Sem método',
            color: pm?.color || '#38bdf8',
            amount_cents: 0,
            count: 0,
          });
        }
        const mEntry = byMethodMap.get(pmKey);
        mEntry.amount_cents += amount;
        mEntry.count += 1;
      }
    } else if (m === prevMonth) {
      if (tx.type === 'income') {
        prevIncomeCents += amount;
      } else {
        prevExpenseCents += amount;
        const dayNum = Number(String(tx.occurred_on).slice(8, 10));
        if (dayNum >= 1 && dayNum <= daysPrev) {
          prevDailyExpense[dayNum - 1] += amount;
        }
      }
    }
  }

  const balanceCents = incomeCents - expenseCents;

  // Media diaria: no mes atual usa dias corridos ate hoje; em meses fechados usa total de dias do mes
  const todayMonth = monthKey(todayStr);
  let divisorDays = daysCur;
  if (month === todayMonth) {
    divisorDays = Math.max(1, Math.min(daysCur, Number(todayStr.slice(8, 10)) || 1));
  }
  const dailyAvgExpenseCents = Math.round(expenseCents / divisorDays);

  // Acumulado diario
  const maxDays = Math.max(daysCur, daysPrev);
  const cumulativeCurrent = [];
  const cumulativePrev = [];
  let accCur = 0;
  let accPrev = 0;
  for (let i = 0; i < maxDays; i++) {
    if (i < daysCur) {
      accCur += dailyExpense[i];
      cumulativeCurrent.push(accCur);
    } else {
      cumulativeCurrent.push(null);
    }
    if (i < daysPrev) {
      accPrev += prevDailyExpense[i];
      cumulativePrev.push(accPrev);
    } else {
      cumulativePrev.push(null);
    }
  }

  const byCategory = Array.from(byCategoryMap.values())
    .sort((a, b) => b.amount_cents - a.amount_cents)
    .map((item) => ({
      ...item,
      percent: expenseCents > 0 ? (item.amount_cents / expenseCents) * 100 : 0,
    }));

  const byMethod = Array.from(byMethodMap.values())
    .sort((a, b) => b.amount_cents - a.amount_cents)
    .map((item) => ({
      ...item,
      percent: expenseCents > 0 ? (item.amount_cents / expenseCents) * 100 : 0,
    }));

  const deltaExpenseCents = expenseCents - prevExpenseCents;
  const deltaExpensePercent =
    prevExpenseCents > 0 ? (deltaExpenseCents / prevExpenseCents) * 100 : null;

  // Progresso de metas
  const effectiveBudgets = resolveEffectiveBudgets(budgets, month);
  const budgetProgress = [];
  for (const [catId, budget] of effectiveBudgets.entries()) {
    const cat = catMap.get(catId);
    const spent = byCategoryMap.get(catId)?.amount_cents || 0;
    const limit = Math.trunc(Number(budget.amount_cents || 0));
    const percent = limit > 0 ? (spent / limit) * 100 : 0;
    budgetProgress.push({
      id: budget.id,
      category_id: catId,
      category_name: cat ? cat.name : 'Categoria',
      color: cat?.color || '#38bdf8',
      month: budget.month,
      limit_cents: limit,
      spent_cents: spent,
      percent,
      status: percent >= 100 ? 'danger' : percent >= 80 ? 'warn' : 'ok',
    });
  }
  budgetProgress.sort((a, b) => b.percent - a.percent);

  return {
    month,
    prevMonth,
    incomeCents,
    expenseCents,
    balanceCents,
    dailyAvgExpenseCents,
    transactionCount,
    largestExpense,
    prevIncomeCents,
    prevExpenseCents,
    deltaExpenseCents,
    deltaExpensePercent,
    byCategory,
    byMethod,
    dailyLabels: Array.from({ length: maxDays }, (_, i) => String(i + 1)),
    cumulativeCurrent,
    cumulativePrev,
    budgetProgress,
  };
}

export function computeYearlySummary({
  transactions = [],
  categories = [],
  year,
}) {
  const yearStr = String(year);
  const catMap = new Map(categories.map((c) => [c.id, c]));

  const months = Array.from({ length: 12 }, (_, idx) => ({
    month: `${yearStr}-${pad2(idx + 1)}`,
    monthNumber: idx + 1,
    incomeCents: 0,
    expenseCents: 0,
    balanceCents: 0,
    count: 0,
  }));

  const byCategoryMap = new Map();
  let totalIncomeCents = 0;
  let totalExpenseCents = 0;
  let totalCount = 0;

  for (const tx of transactions) {
    if (tx.deleted_at !== null) continue;
    if (!String(tx.occurred_on).startsWith(`${yearStr}-`)) continue;

    const mIdx = Number(String(tx.occurred_on).slice(5, 7)) - 1;
    if (mIdx < 0 || mIdx > 11) continue;

    const amount = Math.trunc(Number(tx.amount_cents || 0));
    months[mIdx].count += 1;
    totalCount += 1;

    if (tx.type === 'income') {
      months[mIdx].incomeCents += amount;
      totalIncomeCents += amount;
    } else {
      months[mIdx].expenseCents += amount;
      totalExpenseCents += amount;

      const catKey = tx.category_id || '__uncategorized__';
      const cat = tx.category_id ? catMap.get(tx.category_id) : null;
      if (!byCategoryMap.has(catKey)) {
        byCategoryMap.set(catKey, {
          id: tx.category_id || null,
          name: cat ? cat.name : 'Sem categoria',
          color: cat?.color || '#94a3b8',
          amount_cents: 0,
          count: 0,
        });
      }
      const entry = byCategoryMap.get(catKey);
      entry.amount_cents += amount;
      entry.count += 1;
    }
  }

  let peakExpenseMonth = null;
  for (const m of months) {
    m.balanceCents = m.incomeCents - m.expenseCents;
    if (m.expenseCents > 0 && (!peakExpenseMonth || m.expenseCents > peakExpenseMonth.expenseCents)) {
      peakExpenseMonth = m;
    }
  }

  const byCategory = Array.from(byCategoryMap.values())
    .sort((a, b) => b.amount_cents - a.amount_cents)
    .map((item) => ({
      ...item,
      percent: totalExpenseCents > 0 ? (item.amount_cents / totalExpenseCents) * 100 : 0,
    }));

  const activeMonthsCount = months.filter((m) => m.expenseCents > 0).length;

  return {
    year: Number(yearStr),
    months,
    totalIncomeCents,
    totalExpenseCents,
    totalBalanceCents: totalIncomeCents - totalExpenseCents,
    totalCount,
    avgMonthlyExpenseCents: Math.round(totalExpenseCents / 12),
    avgActiveMonthExpenseCents: activeMonthsCount > 0 ? Math.round(totalExpenseCents / activeMonthsCount) : 0,
    peakExpenseMonth,
    topCategory: byCategory[0] || null,
    byCategory,
  };
}
