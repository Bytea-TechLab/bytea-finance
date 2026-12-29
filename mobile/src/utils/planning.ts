// Calculos puros de planejamento financeiro (sempre em centavos inteiros):
// 1) As 5 contas da paz financeira (sugestoes personalizaveis)
// 2) Desafio dos quadradinhos (progressivo 1..N ou valor fixo + historico)
// 3) Contas recorrentes (status de vencimento)

export interface FiveRulesCustom {
  fixedPct?: number;
  leisurePct?: number;
  investPct?: number;
  emergencyMonths?: number;
  independenceMult?: number;
}

export interface FiveRulesResult {
  salaryCents: number;
  fixedPct: number;
  leisurePct: number;
  investPct: number;
  emergencyMonths: number;
  independenceMult: number;
  fixedCents: number;
  leisureCents: number;
  investCents: number;
  emergencyCents: number;
  independenceCents: number;
}

function clampNum(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, Math.round(v)));
}

export function computeFiveRules(salaryCents: number, custom: FiveRulesCustom = {}): FiveRulesResult {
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

export function challengeTotalCents(targetN: number, unitCents: number | null = null): number {
  const n = Math.max(1, Math.min(500, Math.trunc(Number(targetN) || 283)));
  if (unitCents && unitCents > 0) return n * Math.trunc(unitCents);
  return ((n * (n + 1)) / 2) * 100;
}

export function squareAmountCents(squareNum: number, unitCents: number | null = null): number {
  return unitCents && unitCents > 0 ? Math.trunc(unitCents) : Math.trunc(squareNum) * 100;
}

export function targetNForGoalCents(goalCents: number): number {
  const goalReais = Math.max(1, Math.ceil((Number(goalCents) || 0) / 100));
  const n = Math.ceil((-1 + Math.sqrt(1 + 8 * goalReais)) / 2);
  return Math.max(1, Math.min(500, n));
}

export interface ChallengeProgress {
  targetN: number;
  unitCents: number | null;
  totalCents: number;
  savedCents: number;
  remainingCents: number;
  checkedCount: number;
  remainingCount: number;
  percent: number;
  avgPerDepositCents: number;
  checkedSet: Set<number>;
}

export function computeChallengeProgress(
  targetN: number,
  checkedNumbers: number[] = [],
  unitCents: number | null = null
): ChallengeProgress {
  const n = Math.max(1, Math.min(500, Math.trunc(Number(targetN) || 283)));
  const validSet = new Set<number>();
  for (const num of checkedNumbers) {
    const v = Math.trunc(Number(num));
    if (v >= 1 && v <= n) validSet.add(v);
  }

  let savedCents = 0;
  for (const v of validSet) savedCents += squareAmountCents(v, unitCents);

  const totalCents = challengeTotalCents(n, unitCents);
  const remainingCents = Math.max(0, totalCents - savedCents);
  const checkedCount = validSet.size;
  const remainingCount = n - checkedCount;
  const percent = totalCents > 0 ? (savedCents / totalCents) * 100 : 0;

  return {
    targetN: n,
    unitCents: unitCents && unitCents > 0 ? Math.trunc(unitCents) : null,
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
