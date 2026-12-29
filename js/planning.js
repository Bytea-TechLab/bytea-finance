// Calculos puros de planejamento financeiro (sempre em centavos inteiros):
// 1) As 5 contas da paz financeira (sugestoes personalizaveis, nunca obrigatorias)
// 2) Desafio dos quadradinhos (progressivo 1..N ou valor fixo por quadradinho + historico)
// 3) Contas recorrentes (status de vencimento e prevencao de duplicidade no mes)

export function computeFiveRules(salaryCents, custom = {}) {
  const s = Math.max(0, Math.trunc(Number(salaryCents) || 0));
  const fixedPct = clampNum(custom.fixedPct ?? 50, 0, 100);
  const leisurePct = clampNum(custom.leisurePct ?? 30, 0, 100);
  const investPct = clampNum(custom.investPct ?? 20, 0, 100);
  const emergencyMonths = clampNum(custom.emergencyMonths ?? 6, 1, 36);
  const independenceMult = clampNum(custom.independenceMult ?? 93, 12, 300);

  return {
    salaryCents: s,
    fixedPct,
    leisurePct,
    investPct,
    emergencyMonths,
    independenceMult,
    fixedCents: Math.round((s * fixedPct) / 100),
    leisureCents: Math.round((s * leisurePct) / 100),
    investCents: Math.round((s * investPct) / 100),
    emergencyCents: s * emergencyMonths,
    independenceCents: s * independenceMult,
  };
}

function clampNum(v, min, max) {
  const n = Number(v);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.round(n)));
}

/**
 * Soma dos quadradinhos de 1 ate N em centavos:
 * - modo progressivo (unitCents === null): (N * (N + 1) / 2) * 100
 * - modo valor fixo (unitCents > 0): N * unitCents
 */
export function challengeTotalCents(targetN, unitCents = null) {
  const n = Math.max(1, Math.min(500, Math.trunc(Number(targetN) || 283)));
  if (unitCents && unitCents > 0) {
    return n * Math.trunc(unitCents);
  }
  return ((n * (n + 1)) / 2) * 100;
}

export function squareAmountCents(squareNum, unitCents = null) {
  if (unitCents && unitCents > 0) {
    return Math.trunc(unitCents);
  }
  return Math.trunc(squareNum) * 100;
}

export function targetNForGoalCents(goalCents) {
  const goalReais = Math.max(1, Math.ceil((Number(goalCents) || 0) / 100));
  const n = Math.ceil((-1 + Math.sqrt(1 + 8 * goalReais)) / 2);
  return Math.max(1, Math.min(500, n));
}

export function computeChallengeProgress(targetN, checkedNumbers = [], unitCents = null) {
  const n = Math.max(1, Math.min(500, Math.trunc(Number(targetN) || 283)));
  const validSet = new Set();
  for (const num of checkedNumbers) {
    const v = Math.trunc(Number(num));
    if (v >= 1 && v <= n) validSet.add(v);
  }

  let savedCents = 0;
  for (const v of validSet) {
    savedCents += squareAmountCents(v, unitCents);
  }

  const totalCents = challengeTotalCents(n, unitCents);
  const remainingCents = Math.max(0, totalCents - savedCents);
  const checkedCount = validSet.size;
  const remainingCount = n - checkedCount;
  const percent = totalCents > 0 ? (savedCents / totalCents) * 100 : 0;
  const avgPerDepositCents = Math.round(totalCents / n);

  return {
    targetN: n,
    unitCents: unitCents && unitCents > 0 ? Math.trunc(unitCents) : null,
    totalCents,
    savedCents,
    remainingCents,
    checkedCount,
    remainingCount,
    percent,
    avgPerDepositCents,
    checkedSet: validSet,
  };
}

export function pickSuggestedNumber(targetN, checkedSet, tier = 'medium') {
  const remaining = [];
  for (let i = 1; i <= targetN; i++) {
    if (!checkedSet.has(i)) remaining.push(i);
  }
  if (remaining.length === 0) return null;
  if (tier === 'small') return remaining[0];
  if (tier === 'large') return remaining[remaining.length - 1];
  return remaining[Math.floor(remaining.length / 2)];
}

/**
 * Avalia status de uma conta recorrente no mes atual (evitando duplicidade).
 */
export function evaluateRecurringStatus(item, currentMonth, todayDay) {
  const launched = Array.isArray(item.launchedMonths) && item.launchedMonths.includes(currentMonth);
  if (launched) {
    return { status: 'launched', label: 'Lançada neste mês' };
  }
  const due = Math.max(1, Math.min(28, Number(item.dueDay) || 1));
  const diff = due - todayDay;
  if (diff < 0) {
    return { status: 'overdue', label: `Venceu dia ${due}` };
  }
  if (diff <= 5) {
    return { status: 'due_soon', label: diff === 0 ? 'Vence hoje' : `Vence em ${diff} dia(s)` };
  }
  return { status: 'upcoming', label: `Dia ${due}` };
}
