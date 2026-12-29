// Tela Resumos (Mensal e Anual) — consome GET stats/monthly e GET stats/yearly do servidor.
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../../src/context/AppContext';
import { useTheme } from '../../src/context/ThemeContext';
import type { MonthlyStatsResponse, YearlyStatsResponse } from '../../src/types';
import { currentMonthKey, monthLabel, monthShortLabel, shiftMonth } from '../../src/utils/date';
import { formatCents } from '../../src/utils/money';
import { HorizontalBarList, YearlyBarChart } from '../../src/components/Charts';
import { RADIUS } from '../../src/theme/tokens';

export default function SummariesScreen() {
  const { fetchMonthlyStats, fetchYearlyStats, syncNow, lastSyncAt } = useApp();
  const { colors } = useTheme();

  const [tab, setTab] = useState<'monthly' | 'yearly'>('monthly');
  const [month, setMonth] = useState(currentMonthKey());
  const [year, setYear] = useState(new Date().getFullYear());
  const [monthly, setMonthly] = useState<MonthlyStatsResponse | null>(null);
  const [yearly, setYearly] = useState<YearlyStatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    if (tab === 'monthly') {
      setMonthly(await fetchMonthlyStats(month));
    } else {
      setYearly(await fetchYearlyStats(year));
    }
    setLoading(false);
  }, [tab, month, year, fetchMonthlyStats, fetchYearlyStats]);

  useEffect(() => {
    loadData();
  }, [loadData, lastSyncAt]);

  const onRefresh = async () => {
    setRefreshing(true);
    await syncNow();
    await loadData();
    setRefreshing(false);
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />}
      >
        <View style={[styles.segmented, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Pressable
            style={[styles.segBtn, tab === 'monthly' && { backgroundColor: colors.ink }]}
            onPress={() => setTab('monthly')}
          >
            <Text style={{ color: tab === 'monthly' ? colors.inkContrast : colors.muted, fontWeight: '600' }}>
              Mensal
            </Text>
          </Pressable>
          <Pressable
            style={[styles.segBtn, tab === 'yearly' && { backgroundColor: colors.ink }]}
            onPress={() => setTab('yearly')}
          >
            <Text style={{ color: tab === 'yearly' ? colors.inkContrast : colors.muted, fontWeight: '600' }}>
              Anual
            </Text>
          </Pressable>
        </View>

        {tab === 'monthly' ? (
          <View style={[styles.navBar, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Pressable onPress={() => setMonth((m) => shiftMonth(m, -1))} style={styles.iconTouch}>
              <Ionicons name="chevron-back" size={20} color={colors.text} />
            </Pressable>
            <Text style={[styles.navTitle, { color: colors.text }]}>{monthLabel(month)}</Text>
            <Pressable onPress={() => setMonth((m) => shiftMonth(m, 1))} style={styles.iconTouch}>
              <Ionicons name="chevron-forward" size={20} color={colors.text} />
            </Pressable>
          </View>
        ) : (
          <View style={[styles.navBar, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Pressable onPress={() => setYear((y) => y - 1)} style={styles.iconTouch}>
              <Ionicons name="chevron-back" size={20} color={colors.text} />
            </Pressable>
            <Text style={[styles.navTitle, { color: colors.text }]}>Ano {year}</Text>
            <Pressable onPress={() => setYear((y) => y + 1)} style={styles.iconTouch}>
              <Ionicons name="chevron-forward" size={20} color={colors.text} />
            </Pressable>
          </View>
        )}

        {loading ? (
          <ActivityIndicator style={{ marginTop: 40 }} color={colors.accent} />
        ) : tab === 'monthly' && monthly ? (
          <>
            <View style={styles.kpiGrid}>
              <View style={[styles.kpiCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Text style={{ color: colors.muted, fontSize: 12 }}>Receitas</Text>
                <Text style={{ color: colors.ok, fontSize: 18, fontWeight: '700' }}>{formatCents(monthly.income_cents)}</Text>
              </View>
              <View style={[styles.kpiCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Text style={{ color: colors.muted, fontSize: 12 }}>Despesas</Text>
                <Text style={{ color: colors.danger, fontSize: 18, fontWeight: '700' }}>{formatCents(monthly.expense_cents)}</Text>
              </View>
              <View style={[styles.kpiCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Text style={{ color: colors.muted, fontSize: 12 }}>Saldo</Text>
                <Text style={{ color: monthly.balance_cents >= 0 ? colors.ok : colors.danger, fontSize: 18, fontWeight: '700' }}>
                  {formatCents(monthly.balance_cents)}
                </Text>
              </View>
              <View style={[styles.kpiCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Text style={{ color: colors.muted, fontSize: 12 }}>Maior despesa</Text>
                <Text style={{ color: colors.text, fontSize: 18, fontWeight: '700' }}>
                  {monthly.largest_expense ? formatCents(monthly.largest_expense.amount_cents) : '—'}
                </Text>
              </View>
            </View>

            {monthly.by_category.length > 0 ? (
              <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Text style={[styles.cardTitle, { color: colors.text }]}>Por categoria</Text>
                <HorizontalBarList items={monthly.by_category} />
              </View>
            ) : null}

            {monthly.by_method.length > 0 ? (
              <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Text style={[styles.cardTitle, { color: colors.text }]}>Por método de pagamento</Text>
                <HorizontalBarList items={monthly.by_method} />
              </View>
            ) : null}
          </>
        ) : tab === 'yearly' && yearly ? (
          <>
            <View style={styles.kpiGrid}>
              <View style={[styles.kpiCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Text style={{ color: colors.muted, fontSize: 12 }}>Receitas ({year})</Text>
                <Text style={{ color: colors.ok, fontSize: 17, fontWeight: '700' }}>{formatCents(yearly.total_income_cents)}</Text>
              </View>
              <View style={[styles.kpiCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Text style={{ color: colors.muted, fontSize: 12 }}>Despesas ({year})</Text>
                <Text style={{ color: colors.danger, fontSize: 17, fontWeight: '700' }}>{formatCents(yearly.total_expense_cents)}</Text>
              </View>
              <View style={[styles.kpiCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Text style={{ color: colors.muted, fontSize: 12 }}>Mês maior gasto</Text>
                <Text style={{ color: colors.text, fontSize: 17, fontWeight: '700' }}>
                  {yearly.peak_expense_month ? monthShortLabel(yearly.peak_expense_month.month_number) : '—'}
                </Text>
              </View>
              <View style={[styles.kpiCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Text style={{ color: colors.muted, fontSize: 12 }}>Categoria líder</Text>
                <Text style={{ color: colors.text, fontSize: 16, fontWeight: '700' }} numberOfLines={1}>
                  {yearly.top_category ? yearly.top_category.name : '—'}
                </Text>
              </View>
            </View>

            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[styles.cardTitle, { color: colors.text }]}>Receitas × Despesas por mês</Text>
              <YearlyBarChart months={yearly.months} />
              <View style={{ gap: 6, marginTop: 8 }}>
                {yearly.months.map((m) => (
                  <View key={m.month} style={[styles.tableRow, { borderBottomColor: colors.border }]}>
                    <Text style={{ color: colors.text, fontWeight: '600', width: 42 }}>
                      {monthShortLabel(m.month_number)}
                    </Text>
                    <Text style={{ color: colors.ok, flex: 1, textAlign: 'right', fontSize: 13 }}>
                      {formatCents(m.income_cents)}
                    </Text>
                    <Text style={{ color: colors.danger, flex: 1, textAlign: 'right', fontSize: 13 }}>
                      {formatCents(m.expense_cents)}
                    </Text>
                  </View>
                ))}
              </View>
            </View>

            {yearly.by_category.length > 0 ? (
              <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Text style={[styles.cardTitle, { color: colors.text }]}>Ranking anual por categoria</Text>
                <HorizontalBarList items={yearly.by_category} />
              </View>
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, gap: 14, paddingBottom: 112 },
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
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  kpiCard: { width: '48.5%', borderRadius: RADIUS.md, borderWidth: 1, padding: 14, gap: 4 },
  card: { borderRadius: RADIUS.lg, borderWidth: 1, padding: 16, gap: 12 },
  cardTitle: { fontSize: 16, fontWeight: '700' },
  tableRow: { flexDirection: 'row', paddingVertical: 8, borderBottomWidth: 1, alignItems: 'center' },
});
