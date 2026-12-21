// Tela Metas mensais (stack screen).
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
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../src/context/AppContext';
import { useTheme } from '../src/context/ThemeContext';
import type { MonthlyStatsResponse } from '../src/types';
import { currentMonthKey, monthLabel, shiftMonth } from '../src/utils/date';
import { formatCents, parseMoneyToCents, sanitizeMoneyInput } from '../src/utils/money';
import { RADIUS } from '../src/theme/tokens';

export default function BudgetsScreen() {
  const { snapshot, saveBudget, deleteBudget, fetchMonthlyStats } = useApp();
  const { colors } = useTheme();

  const [month, setMonth] = useState(currentMonthKey());
  const [catId, setCatId] = useState<string>('');
  const [scope, setScope] = useState<'default' | 'specific'>('default');
  const [amountStr, setAmountStr] = useState('');
  const [stats, setStats] = useState<MonthlyStatsResponse | null>(null);

  const expenseCategories = snapshot.categories.filter((c) => c.deleted_at === null && !c.archived && c.kind === 'expense');

  useEffect(() => {
    if (!catId && expenseCategories.length > 0) {
      setCatId(expenseCategories[0].id);
    }
  }, [catId, expenseCategories]);

  const load = useCallback(async () => {
    setStats(await fetchMonthlyStats(month));
  }, [fetchMonthlyStats, month]);

  useEffect(() => {
    load();
  }, [load, snapshot.budgets.length]);

  const handleSave = async () => {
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

  return (
    <ScrollView contentContainerStyle={[styles.scroll, { backgroundColor: colors.bg }]} keyboardShouldPersistTaps="handled">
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

        <Pressable onPress={handleSave} style={[styles.pillBtn, { backgroundColor: colors.ink }]}>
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
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, gap: 14, flexGrow: 1 },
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
  chip: { minHeight: 38, paddingHorizontal: 14, borderRadius: RADIUS.pill, borderWidth: 1, justifyContent: 'center' },
  row: { flexDirection: 'row', gap: 8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  input: { minHeight: 44, borderRadius: RADIUS.sm, borderWidth: 1, paddingHorizontal: 12, fontSize: 16 },
  pillBtn: { minHeight: 44, paddingHorizontal: 14, borderRadius: RADIUS.pill, alignItems: 'center', justifyContent: 'center' },
  budgetBox: { padding: 12, borderRadius: RADIUS.md, gap: 6 },
  progressTrack: { height: 10, borderRadius: RADIUS.pill, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: RADIUS.pill },
});
