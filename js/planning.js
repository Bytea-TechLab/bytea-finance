// Calculos puros de planejamento financeiro (sempre em centavos inteiros):
// 1) As 5 contas da paz financeira (baseado no salario mensal)
// 2) Desafio dos quadradinhos (1 + 2 + ... + N = N*(N+1)/2 reais)

export function computeFiveRules(salaryCents) {
  const s = Math.max(0, Math.trunc(Number(salaryCents) || 0));
  return {
    salaryCents: s,
    fixedCents: Math.round(s / 2),              // Salario / 2 (50%)
    leisureCents: Math.round((s * 30) / 100),   // Salario x 0,3 (30%)
    investCents: Math.round((s * 20) / 100),    // Salario x 0,2 (20%)
    emergencyCents: s * 6,                      // Salario x 6 (6 meses)
    independenceCents: s * 93,                  // Salario x 93
  };
}

/**
 * Soma dos quadradinhos de 1 ate N em centavos: (N * (N + 1) / 2) * 100.
 * Exemplo: N = 283 -> R$ 40.186,00 (4018600 centavos).
 */
export function challengeTotalCents(targetN) {
  const n = Math.max(1, Math.min(500, Math.trunc(Number(targetN) || 283)));
  return ((n * (n + 1)) / 2) * 100;
}

/**
 * Encontra o menor N (1..500) cuja soma 1+2+...+N em reais atinge targetCents.
 * Ex.: R$ 40.000 -> N = 283 (R$ 40.186); R$ 30.000 -> N = 245 (R$ 30.135).
 */
export function targetNForGoalCents(goalCents) {
  const goalReais = Math.max(1, Math.ceil((Number(goalCents) || 0) / 100));
  // n*(n+1)/2 >= goalReais  =>  n >= (-1 + sqrt(1 + 8*goalReais)) / 2
  const n = Math.ceil((-1 + Math.sqrt(1 + 8 * goalReais)) / 2);
  return Math.max(1, Math.min(500, n));
}

export function computeChallengeProgress(targetN, checkedNumbers = []) {
  const n = Math.max(1, Math.min(500, Math.trunc(Number(targetN) || 283)));
  const validSet = new Set();
  for (const num of checkedNumbers) {
    const v = Math.trunc(Number(num));
    if (v >= 1 && v <= n) validSet.add(v);
  }

  let savedReais = 0;
  for (const v of validSet) {
    savedReais += v;
  }

  const totalCents = challengeTotalCents(n);
  const savedCents = savedReais * 100;
  const remainingCents = Math.max(0, totalCents - savedCents);
  const checkedCount = validSet.size;
  const remainingCount = n - checkedCount;
  const percent = totalCents > 0 ? (savedCents / totalCents) * 100 : 0;
  const avgPerDepositCents = Math.round(totalCents / n);

  return {
    targetN: n,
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
