// Calculos puros de planejamento financeiro (sempre em centavos inteiros):
// 1) As 5 contas da paz financeira
// 2) Desafio dos quadradinhos (1 + 2 + ... + N)

export interface FiveRulesResult {
  salaryCents: number;
  fixedCents: number;
  leisureCents: number;
  investCents: number;
  emergencyCents: number;
  independenceCents: number;
}

export function computeFiveRules(salaryCents: number): FiveRulesResult {
  const s = Math.max(0, Math.trunc(Number(salaryCents) || 0));
  return {
    salaryCents: s,
    fixedCents: Math.round(s / 2),
    leisureCents: Math.round((s * 30) / 100),
    investCents: Math.round((s * 20) / 100),
    emergencyCents: s * 6,
    independenceCents: s * 93,
  };
}

export function challengeTotalCents(targetN: number): number {
  const n = Math.max(1, Math.min(500, Math.trunc(Number(targetN) || 283)));
  return ((n * (n + 1)) / 2) * 100;
}

export function targetNForGoalCents(goalCents: number): number {
  const goalReais = Math.max(1, Math.ceil((Number(goalCents) || 0) / 100));
  const n = Math.ceil((-1 + Math.sqrt(1 + 8 * goalReais)) / 2);
  return Math.max(1, Math.min(500, n));
}

export interface ChallengeProgress {
  targetN: number;
  totalCents: number;
  savedCents: number;
  remainingCents: number;
  checkedCount: number;
  remainingCount: number;
  percent: number;
  avgPerDepositCents: number;
  checkedSet: Set<number>;
}

export function computeChallengeProgress(targetN: number, checkedNumbers: number[] = []): ChallengeProgress {
  const n = Math.max(1, Math.min(500, Math.trunc(Number(targetN) || 283)));
  const validSet = new Set<number>();
  for (const num of checkedNumbers) {
    const v = Math.trunc(Number(num));
    if (v >= 1 && v <= n) validSet.add(v);
  }

  let savedReais = 0;
  for (const v of validSet) savedReais += v;

  const totalCents = challengeTotalCents(n);
  const savedCents = savedReais * 100;
  const remainingCents = Math.max(0, totalCents - savedCents);
  const checkedCount = validSet.size;
  const remainingCount = n - checkedCount;
  const percent = totalCents > 0 ? (savedCents / totalCents) * 100 : 0;

  return {
    targetN: n,
    totalCents,
    savedCents,
    remainingCents,
    checkedCount,
    remainingCount,
    percent,
    avgPerDepositCents: Math.round(totalCents / n),
    checkedSet: validSet,
  };
}

export function pickSuggestedNumber(targetN: number, checkedSet: Set<number>, tier: 'small' | 'medium' | 'large'): number | null {
  const remaining: number[] = [];
  for (let i = 1; i <= targetN; i++) {
    if (!checkedSet.has(i)) remaining.push(i);
  }
  if (remaining.length === 0) return null;
  if (tier === 'small') return remaining[0];
  if (tier === 'large') return remaining[remaining.length - 1];
  return remaining[Math.floor(remaining.length / 2)];
}
