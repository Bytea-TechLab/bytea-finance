// Tela Metas e Planejamento (Metas do mes | 5 Contas da Paz Financeira | Desafio dos Quadradinhos).
import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../src/context/AppContext';
import { useTheme } from '../src/context/ThemeContext';
import type { MonthlyStatsResponse } from '../src/types';
import { currentMonthKey, monthLabel, shiftMonth } from '../src/utils/date';
import { formatCents, formatCentsInput, parseMoneyToCents, sanitizeMoneyInput } from '../src/utils/money';
import {
  computeChallengeProgress,
  computeFiveRules,
  pickSuggestedNumber,
  targetNForGoalCents,
} from '../src/utils/planning';
import { RADIUS } from '../src/theme/tokens';

type PlanningTab = 'budgets' | 'rules' | 'challenge';

export default function BudgetsScreen() {
  const { user, snapshot, saveBudget, deleteBudget, fetchMonthlyStats } = useApp();
  const { colors } = useTheme();

  const [activeTab, setActiveTab] = useState<PlanningTab>('budgets');
  const [month, setMonth] = useState(currentMonthKey());
  const [catId, setCatId] = useState<string>('');
  const [scope, setScope] = useState<'default' | 'specific'>('default');
  const [amountStr, setAmountStr] = useState('');
  const [stats, setStats] = useState<MonthlyStatsResponse | null>(null);

  // Estado local das 5 Contas e Desafio (isolado por usuario em AsyncStorage)
  const [salaryStr, setSalaryStr] = useState('5000,00');
  const [targetN, setTargetN] = useState(283);
  const [checkedNums, setCheckedNums] = useState<number[]>([]);
  const [challengeFilter, setChallengeFilter] = useState<'all' | 'remaining' | 'checked'>('all');
  const [suggestedNum, setSuggestedNum] = useState<number | null>(null);

  const storagePrefix = `bytea_planning_u${user?.id ?? 0}`;
  const expenseCategories = snapshot.categories.filter((c) => c.deleted_at === null && !c.archived && c.kind === 'expense');

  useEffect(() => {
    if (!catId && expenseCategories.length > 0) {
      setCatId(expenseCategories[0].id);
    }
  }, [catId, expenseCategories]);

  useEffect(() => {
    (async () => {
      const [rawSalary, rawChallenge] = await Promise.all([
        AsyncStorage.getItem(`${storagePrefix}_salary`),
        AsyncStorage.getItem(`${storagePrefix}_challenge`),
      ]);
      if (rawSalary) setSalaryStr(formatCentsInput(Number(rawSalary) || 500000));
      if (rawChallenge) {
        try {
          const parsed = JSON.parse(rawChallenge) as { targetN?: number; checked?: number[] };
          if (parsed.targetN) setTargetN(parsed.targetN);
          if (Array.isArray(parsed.checked)) setCheckedNums(parsed.checked);
        } catch {
          // ignora cache corrompido
        }
      }
    })();
  }, [storagePrefix]);

  const load = useCallback(async () => {
    setStats(await fetchMonthlyStats(month));
  }, [fetchMonthlyStats, month]);

  useEffect(() => {
    load();
  }, [load, snapshot.budgets.length]);

  const handleSaveBudget = async () => {
    if (!catId) {
      Alert.alert('Categoria necessária', 'Crie uma categoria de despesa em Ajustes.');
      return;
    }
    const cents = parseMoneyToCents(amountStr);
    if (cents === null || cents <= 0) {
      Alert.alert('Valor inválido', 'Informe um limite maior que zero.');
      return;
    }
    await saveBudget({
      category_id: catId,
      month: scope === 'default' ? null : month,
      amount_cents: cents,
    });
    setAmountStr('');
    await load();
  };

  const persistChallenge = async (nextN: number, nextChecked: number[]) => {
    setTargetN(nextN);
    setCheckedNums(nextChecked);
    await AsyncStorage.setItem(
      `${storagePrefix}_challenge`,
      JSON.stringify({ targetN: nextN, checked: nextChecked })
    );
  };

  const salaryCents = parseMoneyToCents(salaryStr) ?? 0;
  const rules = computeFiveRules(salaryCents);
  const reserveN = targetNForGoalCents(rules.emergencyCents || 3000000);
  const prog = computeChallengeProgress(targetN, checkedNums);

  return (
    <ScrollView contentContainerStyle={[styles.scroll, { backgroundColor: colors.bg }]} keyboardShouldPersistTaps="handled">
      {/* Abas superiores: Metas | 5 Contas | Desafio */}
      <View style={[styles.segmented, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        {[
          { id: 'budgets' as const, label: 'Metas' },
          { id: 'rules' as const, label: '5 Contas' },
          { id: 'challenge' as const, label: 'Desafio' },
        ].map((t) => (
          <Pressable
            key={t.id}
            onPress={() => setActiveTab(t.id)}
            style={[styles.segBtn, activeTab === t.id && { backgroundColor: colors.ink }]}
          >
            <Text style={{ color: activeTab === t.id ? colors.inkContrast : colors.muted, fontWeight: '600', fontSize: 13 }}>
              {t.label}
            </Text>
          </Pressable>
        ))}
      </View>

      {activeTab === 'budgets' ? (
        <>
          <View style={[styles.navBar, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Pressable onPress={() => setMonth((m) => shiftMonth(m, -1))} style={styles.iconTouch}>
              <Ionicons name="chevron-back" size={20} color={colors.text} />
            </Pressable>
            <Text style={[styles.navTitle, { color: colors.text }]}>{monthLabel(month)}</Text>
            <Pressable onPress={() => setMonth((m) => shiftMonth(m, 1))} style={styles.iconTouch}>
              <Ionicons name="chevron-forward" size={20} color={colors.text} />
            </Pressable>
          </View>

          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>Definir meta mensal</Text>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {expenseCategories.map((c) => (
                <Pressable
                  key={c.id}
                  onPress={() => setCatId(c.id)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: catId === c.id ? colors.ink : colors.surface2,
                      borderColor: catId === c.id ? colors.ink : colors.border,
                    },
                  ]}
                >
                  <Text style={{ color: catId === c.id ? colors.inkContrast : colors.text, fontSize: 13, fontWeight: '600' }}>
                    {c.name}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>

            <View style={styles.row}>
              <Pressable
                onPress={() => setScope('default')}
                style={[styles.pillBtn, { flex: 1, backgroundColor: scope === 'default' ? colors.ink : colors.surface2 }]}
              >
                <Text style={{ color: scope === 'default' ? colors.inkContrast : colors.text, fontSize: 13, fontWeight: '600' }}>
                  Todos os meses
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setScope('specific')}
                style={[styles.pillBtn, { flex: 1, backgroundColor: scope === 'specific' ? colors.ink : colors.surface2 }]}
              >
                <Text style={{ color: scope === 'specific' ? colors.inkContrast : colors.text, fontSize: 13, fontWeight: '600' }}>
                  Apenas este mês
                </Text>
              </Pressable>
            </View>

            <TextInput
              style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.bg }]}
              value={amountStr}
              onChangeText={(t) => setAmountStr(sanitizeMoneyInput(t))}
              placeholder="Limite em R$ (ex.: 800,00)"
              placeholderTextColor={colors.mutedSoft}
              keyboardType="decimal-pad"
            />

            <Pressable onPress={handleSaveBudget} style={[styles.pillBtn, { backgroundColor: colors.ink }]}>
              <Text style={{ color: colors.inkContrast, fontWeight: '700' }}>Salvar meta</Text>
            </Pressable>
          </View>

          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>Acompanhamento</Text>
            {!stats || stats.budget_progress.length === 0 ? (
              <Text style={{ color: colors.muted }}>Nenhuma meta definida ainda.</Text>
            ) : (
              stats.budget_progress.map((b) => (
                <View key={b.id} style={[styles.budgetBox, { backgroundColor: colors.surface2 }]}>
                  <View style={styles.rowBetween}>
                    <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>
                      {b.category_name} {b.month ? '(mês)' : '(padrão)'}
                    </Text>
                    <Pressable onPress={async () => { await deleteBudget(b.id); await load(); }}>
                      <Text style={{ color: colors.danger, fontSize: 13, fontWeight: '600' }}>Remover</Text>
                    </Pressable>
                  </View>
                  <Text style={{ color: b.status === 'danger' ? colors.danger : b.status === 'warn' ? colors.warn : colors.muted, fontSize: 13 }}>
                    {formatCents(b.spent_cents)} / {formatCents(b.limit_cents)} ({b.percent.toFixed(0)}%)
                  </Text>
                  <View style={[styles.progressTrack, { backgroundColor: colors.surface }]}>
                    <View
                      style={[
                        styles.progressFill,
                        {
                          width: `${Math.min(100, Math.max(0, b.percent))}%`,
                          backgroundColor: b.status === 'danger' ? colors.coral : b.status === 'warn' ? colors.amber : colors.accent,
                        },
                      ]}
                    />
                  </View>
                </View>
              ))
            )}
          </View>
        </>
      ) : activeTab === 'rules' ? (
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>As 5 contas da paz financeira</Text>
          <Text style={{ color: colors.muted, fontSize: 13 }}>
            Informe seu salário mensal para calcular rapidamente seus tetos de gasto, reserva e investimento.
          </Text>
          <TextInput
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.bg }]}
            value={salaryStr}
            onChangeText={async (t) => {
              const clean = sanitizeMoneyInput(t);
              setSalaryStr(clean);
              const cents = parseMoneyToCents(clean) ?? 0;
              await AsyncStorage.setItem(`${storagePrefix}_salary`, String(cents));
            }}
            placeholder="Salário mensal (ex.: 5000,00)"
            placeholderTextColor={colors.mutedSoft}
            keyboardType="decimal-pad"
          />

          {[
            { title: '1. Despesas fixas (teto)', formula: 'Salário ÷ 2 (50%)', val: rules.fixedCents, desc: 'Aluguel, contas, internet e mercado.' },
            { title: '2. Lazer sem culpa', formula: 'Salário × 0,3 (30%)', val: rules.leisureCents, desc: 'Restaurantes, viagens e saídas.' },
            { title: '3. Investir todo mês', formula: 'Salário × 0,2 (20%)', val: rules.investCents, desc: 'Separe antes de gastar com o resto.' },
            { title: '4. Reserva de emergência', formula: 'Salário × 6 meses', val: rules.emergencyCents, desc: '6 meses guardados para imprevistos.', linkReserve: true },
            { title: '5. Independência financeira', formula: 'Salário × 93 (4%/ano)', val: rules.independenceCents, desc: 'Referência de patrimônio para viver de renda.' },
          ].map((item) => (
            <View key={item.title} style={[styles.budgetBox, { backgroundColor: colors.surface2 }]}>
              <View style={styles.rowBetween}>
                <Text style={{ color: colors.text, fontWeight: '700', fontSize: 14, flex: 1 }}>{item.title}</Text>
                <Text style={{ color: colors.text, fontWeight: '700', fontSize: 16, fontVariant: ['tabular-nums'] }}>
                  {formatCents(item.val)}
                </Text>
              </View>
              <Text style={{ color: colors.accent, fontSize: 12, fontWeight: '600' }}>{item.formula}</Text>
              <Text style={{ color: colors.muted, fontSize: 12 }}>{item.desc}</Text>
              {item.linkReserve && rules.emergencyCents > 0 ? (
                <Pressable
                  onPress={async () => {
                    await persistChallenge(reserveN, checkedNums.filter((v) => v <= reserveN));
                    setActiveTab('challenge');
                  }}
                  style={[styles.pillBtn, { backgroundColor: colors.ink, marginTop: 6 }]}
                >
                  <Text style={{ color: colors.inkContrast, fontWeight: '600', fontSize: 12 }}>
                    Usar no Desafio (1 até {reserveN}) →
                  </Text>
                </Pressable>
              ) : null}
            </View>
          ))}
        </View>
      ) : (
        <>
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.rowBetween}>
              <Text style={[styles.cardTitle, { color: colors.text }]}>Desafio dos quadradinhos</Text>
              <Text style={{ color: colors.accent, fontWeight: '700' }}>
                {prog.checkedCount}/{prog.targetN}
              </Text>
            </View>
            <Text style={{ color: colors.muted, fontSize: 13 }}>
              Cada número riscado é o valor em reais guardado. Dia com folga, risque um número grande; dia apertado, risque um pequeno.
            </Text>

            <View style={styles.rowWrap}>
              {[
                { n: 283, label: 'R$ 40.186 (1–283)' },
                { n: reserveN, label: `Reserva (1–${reserveN})` },
                { n: 100, label: 'R$ 5.050 (1–100)' },
              ].map((p) => (
                <Pressable
                  key={`${p.label}-${p.n}`}
                  onPress={() => persistChallenge(p.n, checkedNums.filter((v) => v <= p.n))}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: prog.targetN === p.n ? colors.ink : colors.surface2,
                      borderColor: prog.targetN === p.n ? colors.ink : colors.border,
                    },
                  ]}
                >
                  <Text style={{ color: prog.targetN === p.n ? colors.inkContrast : colors.text, fontSize: 12, fontWeight: '600' }}>
                    {p.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <View style={[styles.budgetBox, { backgroundColor: colors.surface2 }]}>
              <View style={styles.rowBetween}>
                <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>
                  {formatCents(prog.savedCents)} guardado
                </Text>
                <Text style={{ color: colors.muted, fontSize: 13 }}>{prog.percent.toFixed(1)}%</Text>
              </View>
              <View style={[styles.progressTrack, { backgroundColor: colors.surface }]}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${Math.min(100, Math.round(prog.percent))}%`, backgroundColor: colors.accent },
                  ]}
                />
              </View>
              <Text style={{ color: colors.muted, fontSize: 12 }}>
                Meta: {formatCents(prog.totalCents)} • Falta: {formatCents(prog.remainingCents)} • Média: {formatCents(prog.avgPerDepositCents)}
              </Text>
            </View>

            <View style={styles.rowWrap}>
              {[
                { tier: 'small' as const, label: 'Sugerir: Apertado' },
                { tier: 'medium' as const, label: 'Médio' },
                { tier: 'large' as const, label: 'Folgado' },
              ].map((s) => (
                <Pressable
                  key={s.tier}
                  onPress={() => {
                    const pick = pickSuggestedNumber(prog.targetN, prog.checkedSet, s.tier);
                    setSuggestedNum(pick);
                    Alert.alert('Sugestão de depósito', pick ? `Risque o número ${pick} (R$ ${pick},00)!` : 'Desafio concluído!');
                  }}
                  style={[styles.chip, { backgroundColor: colors.surface2, borderColor: colors.border }]}
                >
                  <Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }}>{s.label}</Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.rowBetween}>
              <View style={styles.rowWrap}>
                {(['all', 'remaining', 'checked'] as const).map((f) => (
                  <Pressable
                    key={f}
                    onPress={() => setChallengeFilter(f)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: challengeFilter === f ? colors.ink : colors.surface2,
                        borderColor: challengeFilter === f ? colors.ink : colors.border,
                      },
                    ]}
                  >
                    <Text style={{ color: challengeFilter === f ? colors.inkContrast : colors.text, fontSize: 12, fontWeight: '600' }}>
                      {f === 'all' ? 'Todos' : f === 'remaining' ? `Faltam (${prog.remainingCount})` : `Riscados (${prog.checkedCount})`}
                    </Text>
                  </Pressable>
                ))}
              </View>
              {prog.checkedCount > 0 ? (
                <Pressable onPress={() => persistChallenge(prog.targetN, [])}>
                  <Text style={{ color: colors.danger, fontSize: 12, fontWeight: '600' }}>Zerar</Text>
                </Pressable>
              ) : null}
            </View>

            <View style={styles.squareGrid}>
              {Array.from({ length: prog.targetN }, (_, idx) => idx + 1)
                .filter((n) => {
                  const isC = prog.checkedSet.has(n);
                  if (challengeFilter === 'remaining') return !isC;
                  if (challengeFilter === 'checked') return isC;
                  return true;
                })
                .map((n) => {
                  const isChecked = prog.checkedSet.has(n);
                  const isSuggested = suggestedNum === n && !isChecked;
                  return (
                    <Pressable
                      key={n}
                      onPress={() => {
                        const next = new Set(prog.checkedSet);
                        if (next.has(n)) next.delete(n);
                        else {
                          next.add(n);
                          if (suggestedNum === n) setSuggestedNum(null);
                        }
                        persistChallenge(prog.targetN, Array.from(next));
                      }}
                      style={[
                        styles.squareBtn,
                        {
                          backgroundColor: isChecked ? colors.accent : colors.surface2,
                          borderColor: isSuggested ? colors.amber : isChecked ? colors.accent : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: isChecked ? colors.accentContrast : colors.text,
                          fontSize: 13,
                          fontWeight: '700',
                          textDecorationLine: isChecked ? 'line-through' : 'none',
                        }}
                      >
                        {n}
                      </Text>
                    </Pressable>
                  );
                })}
            </View>
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, gap: 14, flexGrow: 1, paddingBottom: 32 },
  segmented: { flexDirection: 'row', borderRadius: RADIUS.pill, borderWidth: 1, padding: 4, gap: 4 },
  segBtn: { flex: 1, minHeight: 40, borderRadius: RADIUS.pill, alignItems: 'center', justifyContent: 'center' },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    paddingHorizontal: 6,
  },
  navTitle: { fontSize: 15, fontWeight: '700' },
  iconTouch: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: RADIUS.lg, borderWidth: 1, padding: 16, gap: 12 },
  cardTitle: { fontSize: 16, fontWeight: '700' },
  chipRow: { gap: 8 },
  chip: { minHeight: 38, paddingHorizontal: 12, borderRadius: RADIUS.pill, borderWidth: 1, justifyContent: 'center' },
  row: { flexDirection: 'row', gap: 8 },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  input: { minHeight: 44, borderRadius: RADIUS.sm, borderWidth: 1, paddingHorizontal: 12, fontSize: 16 },
  pillBtn: { minHeight: 44, paddingHorizontal: 14, borderRadius: RADIUS.pill, alignItems: 'center', justifyContent: 'center' },
  budgetBox: { padding: 12, borderRadius: RADIUS.md, gap: 6 },
  progressTrack: { height: 10, borderRadius: RADIUS.pill, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: RADIUS.pill },
  squareGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  squareBtn: {
    width: '18.2%',
    minHeight: 42,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
