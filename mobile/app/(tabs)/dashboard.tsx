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
import { router } from 'expo-router';
import { useApp } from '../../src/context/AppContext';
import { useTheme } from '../../src/context/ThemeContext';
import type { MonthlyStatsResponse } from '../../src/types';
import { currentMonthKey, formatDateBr, formatTimeHm, monthLabel, shiftMonth } from '../../src/utils/date';
import { formatCents } from '../../src/utils/money';
import { MoneySplit } from '../../src/components/MoneySplit';
import { CumulativeLineChart, DonutChart, HorizontalBarList } from '../../src/components/Charts';
import { AnimatedEntry } from '../../src/components/AnimatedEntry';
import { RADIUS } from '../../src/theme/tokens';

export default function DashboardScreen() {
  const {
    user,
    online,
    syncStatus,
    pendingCount,
    lastSyncAt,
    snapshot,
    syncNow,
    fetchMonthlyStats,
  } = useApp();
  const { colors } = useTheme();

  const [month, setMonth] = useState(currentMonthKey());
  const [stats, setStats] = useState<MonthlyStatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [hideValues, setHideValues] = useState(false);

  const loadStats = useCallback(async () => {
    const data = await fetchMonthlyStats(month);
    setStats(data);
    setLoading(false);
  }, [fetchMonthlyStats, month]);

  useEffect(() => {
    loadStats();
  }, [loadStats, snapshot.transactions.length, snapshot.budgets.length, lastSyncAt]);

  const onRefresh = async () => {
    setRefreshing(true);
    await syncNow();
    await loadStats();
    setRefreshing(false);
  };

  const syncLabel = (() => {
    if (syncStatus === 'auth_expired') return 'Sessão expirada';
    if (syncStatus === 'syncing') return 'Sincronizando…';
    if (!online || syncStatus === 'offline') return pendingCount > 0 ? `Offline • ${pendingCount}` : 'Offline';
    if (syncStatus === 'error') return 'Erro de sync';
    if (pendingCount > 0) return `${pendingCount} pendente(s)`;
    if (lastSyncAt) return `Sync ${formatTimeHm(lastSyncAt)}`;
    return 'Online';
  })();

  const firstName = (user?.name || '').split(' ')[0];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />}
      >
        {/* Cabecalho */}
        <AnimatedEntry delay={0} offsetY={10}>
        <View style={styles.headerRow}>
          <Text style={[styles.greeting, { color: colors.text }]}>
            {firstName ? `Olá, ${firstName}` : 'Visão geral'}
          </Text>
          <Pressable
            onPress={() => (syncStatus === 'auth_expired' ? router.push('/login') : syncNow())}
            style={[
              styles.syncPill,
              {
                backgroundColor:
                  syncStatus === 'auth_expired' || syncStatus === 'error'
                    ? colors.dangerSoft
                    : !online || pendingCount > 0
                      ? colors.warnSoft
                      : colors.okSoft,
              },
            ]}
          >
            <Text
              style={{
                fontSize: 12,
                fontWeight: '700',
                color:
                  syncStatus === 'auth_expired' || syncStatus === 'error'
                    ? colors.danger
                    : !online || pendingCount > 0
                      ? colors.warn
                      : colors.ok,
              }}
            >
              {syncLabel}
            </Text>
          </Pressable>
        </View>
        </AnimatedEntry>

        {syncStatus === 'auth_expired' ? (
          <Pressable
            onPress={() => router.push('/login')}
            style={[styles.alertBanner, { backgroundColor: colors.dangerSoft }]}
          >
            <Text style={{ color: colors.danger, fontSize: 13, fontWeight: '600' }}>
              Sessão expirada. Toque aqui para entrar de novo — seus dados locais continuam salvos.
            </Text>
          </Pressable>
        ) : null}

        {loading || !stats ? (
          <ActivityIndicator style={{ marginTop: 40 }} color={colors.accent} />
        ) : (
          <>
            {/* Card 1: Wallet Hero (Saldo + ocultar + seletor de mes + 4 acoes circulares) */}
            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={styles.rowBetween}>
                <Text style={[styles.cardMutedLabel, { color: colors.muted }]}>Saldo do mês</Text>
                <View style={styles.row}>
                  <View style={[styles.countPill, { backgroundColor: colors.surface2 }]}>
                    <Text style={{ fontSize: 12, fontWeight: '600', color: colors.muted }}>
                      {stats.transaction_count} lanç.
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => setHideValues((v) => !v)}
                    accessibilityLabel={hideValues ? 'Mostrar valores' : 'Ocultar valores'}
                    style={styles.iconTouch}
                  >
                    <Ionicons
                      name={hideValues ? 'eye-off-outline' : 'eye-outline'}
                      size={20}
                      color={colors.muted}
                    />
                  </Pressable>
                </View>
              </View>

              <MoneySplit
                cents={stats.balance_cents}
                masked={hideValues}
                mainColor={colors.text}
                centsColor={colors.mutedSoft}
                fontSize={34}
              />

              <Text style={{ fontSize: 13, color: stats.balance_cents >= 0 ? colors.ok : colors.danger }}>
                Receitas: {hideValues ? 'R$ •••••' : formatCents(stats.income_cents)} • Média/dia:{' '}
                {hideValues ? 'R$ •••••' : formatCents(stats.daily_avg_expense_cents)}
              </Text>

              <View style={[styles.monthPill, { backgroundColor: colors.surface2, borderColor: colors.border }]}>
                <Pressable
                  onPress={() => setMonth((m) => shiftMonth(m, -1))}
                  accessibilityLabel="Mês anterior"
                  style={styles.iconTouch}
                >
                  <Ionicons name="chevron-back" size={20} color={colors.text} />
                </Pressable>
                <Text style={[styles.monthText, { color: colors.text }]}>{monthLabel(month)}</Text>
                <Pressable
                  onPress={() => setMonth((m) => shiftMonth(m, 1))}
                  accessibilityLabel="Próximo mês"
                  style={styles.iconTouch}
                >
                  <Ionicons name="chevron-forward" size={20} color={colors.text} />
                </Pressable>
              </View>

              <View style={styles.quickRow}>
                {[
                  { label: 'Despesa', icon: 'arrow-up' as const, bg: colors.accent, onPress: () => router.push('/(tabs)/add?type=expense') },
                  { label: 'Receita', icon: 'arrow-down' as const, bg: colors.accent, onPress: () => router.push('/(tabs)/add?type=income') },
                  { label: 'Metas', icon: 'flag-outline' as const, bg: colors.ink, onPress: () => router.push('/budgets') },
                  { label: 'Resumos', icon: 'bar-chart-outline' as const, bg: colors.ink, onPress: () => router.push('/(tabs)/summaries') },
                ].map((act) => (
                  <Pressable key={act.label} style={styles.quickItem} onPress={act.onPress}>
                    <View style={[styles.quickCircle, { backgroundColor: act.bg }]}>
                      <Ionicons
                        name={act.icon}
                        size={20}
                        color={act.bg === colors.ink ? colors.inkContrast : colors.accentContrast}
                      />
                    </View>
                    <Text style={{ fontSize: 12, fontWeight: '500', color: colors.muted }}>{act.label}</Text>
                  </Pressable>
                ))}
              </View>
            </View>

            {/* Card 2: Obsidian Despesas */}
            <View style={[styles.card, { backgroundColor: colors.obsidianBg, borderColor: colors.obsidianBorder }]}>
              <View style={styles.rowBetween}>
                <Text style={{ fontSize: 15, fontWeight: '600', color: '#ffffff' }}>Despesas do mês</Text>
                <Pressable
                  onPress={() => router.push('/(tabs)/summaries')}
                  style={[styles.countPill, { backgroundColor: 'rgba(255,255,255,0.16)' }]}
                >
                  <Text style={{ fontSize: 12, fontWeight: '600', color: '#ffffff' }}>Ver resumo</Text>
                </Pressable>
              </View>

              <MoneySplit
                cents={stats.expense_cents}
                masked={hideValues}
                mainColor="#ffffff"
                centsColor="rgba(255,255,255,0.55)"
                fontSize={32}
              />

              <Text style={{ fontSize: 13, color: 'rgba(255,255,255,0.75)' }}>
                {stats.prev_expense_cents > 0
                  ? `${stats.delta_expense_cents >= 0 ? '+' : '-'}${formatCents(Math.abs(stats.delta_expense_cents))} (${stats.delta_expense_cents >= 0 ? '+' : ''}${stats.delta_expense_percent?.toFixed(1)}%) vs mês anterior`
                  : 'Sem despesas no mês anterior'}
              </Text>
            </View>

            {stats.transaction_count === 0 ? (
              <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, alignItems: 'center' }]}>
                <Text style={{ color: colors.muted, fontSize: 14 }}>Nenhum lançamento neste mês.</Text>
                <Pressable
                  onPress={() => router.push('/(tabs)/add')}
                  style={[styles.ctaPill, { backgroundColor: colors.ink }]}
                >
                  <Text style={{ color: colors.inkContrast, fontWeight: '700' }}>+ Novo lançamento</Text>
                </Pressable>
              </View>
            ) : (
              <>
                {/* Metas */}
                {stats.budget_progress.length > 0 ? (
                  <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                    <View style={styles.rowBetween}>
                      <Text style={[styles.cardTitle, { color: colors.text }]}>Metas do mês</Text>
                      <Pressable onPress={() => router.push('/budgets')}>
                        <Text style={{ color: colors.accent, fontWeight: '600', fontSize: 13 }}>Gerenciar</Text>
                      </Pressable>
                    </View>
                    {stats.budget_progress.map((b) => (
                      <View key={b.id} style={{ gap: 6 }}>
                        <View style={styles.rowBetween}>
                          <Text style={{ color: colors.text, fontWeight: '500', fontSize: 14 }}>{b.category_name}</Text>
                          <Text
                            style={{
                              fontSize: 13,
                              fontWeight: '600',
                              color: b.status === 'danger' ? colors.danger : b.status === 'warn' ? colors.warn : colors.muted,
                            }}
                          >
                            {formatCents(b.spent_cents)} / {formatCents(b.limit_cents)} ({b.percent.toFixed(0)}%)
                          </Text>
                        </View>
                        <View style={[styles.progressTrack, { backgroundColor: colors.surface2 }]}>
                          <View
                            style={[
                              styles.progressFill,
                              {
                                width: `${Math.min(100, Math.max(0, b.percent))}%`,
                                backgroundColor:
                                  b.status === 'danger' ? colors.coral : b.status === 'warn' ? colors.amber : colors.accent,
                              },
                            ]}
                          />
                        </View>
                      </View>
                    ))}
                  </View>
                ) : null}

                {/* Gastos por categoria */}
                {stats.by_category.length > 0 ? (
                  <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                    <Text style={[styles.cardTitle, { color: colors.text }]}>Gastos por categoria</Text>
                    <DonutChart items={stats.by_category} totalCents={stats.expense_cents} />
                  </View>
                ) : null}

                {/* Metodos de pagamento */}
                {stats.by_method.length > 0 ? (
                  <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                    <Text style={[styles.cardTitle, { color: colors.text }]}>Gastos por método</Text>
                    <HorizontalBarList items={stats.by_method} />
                  </View>
                ) : null}

                {/* Ultimas movimentacoes */}
                {(() => {
                  const recent = snapshot.transactions
                    .filter((t) => t.deleted_at === null && t.occurred_on.startsWith(month))
                    .sort((a, b) => (a.occurred_on < b.occurred_on ? 1 : a.occurred_on > b.occurred_on ? -1 : b.created_at - a.created_at))
                    .slice(0, 5);
                  if (recent.length === 0) return null;
                  const cMap = new Map(snapshot.categories.map((c) => [c.id, c]));
                  return (
                    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                      <View style={styles.rowBetween}>
                        <Text style={[styles.cardTitle, { color: colors.text }]}>Últimas movimentações</Text>
                        <Pressable onPress={() => router.push('/(tabs)/transactions')}>
                          <Text style={{ color: colors.accent, fontWeight: '600', fontSize: 13 }}>Ver todos</Text>
                        </Pressable>
                      </View>
                      {recent.map((tx) => {
                        const cat = tx.category_id ? cMap.get(tx.category_id) : null;
                        return (
                          <Pressable
                            key={tx.id}
                            onPress={() => router.push(`/edit-transaction?id=${encodeURIComponent(tx.id)}`)}
                            style={styles.rowBetween}
                          >
                            <View style={{ flex: 1 }}>
                              <Text style={{ color: colors.text, fontWeight: '600', fontSize: 14 }} numberOfLines={1}>
                                {tx.description || cat?.name || (tx.type === 'income' ? 'Receita' : 'Despesa')}
                              </Text>
                              <Text style={{ color: colors.muted, fontSize: 12 }}>
                                {formatDateBr(tx.occurred_on)}{cat ? ` • ${cat.name}` : ''}
                              </Text>
                            </View>
                            <Text style={{ color: tx.type === 'income' ? colors.ok : colors.danger, fontWeight: '700', fontSize: 14 }}>
                              {hideValues ? 'R$ •••••' : `${tx.type === 'income' ? '+' : '-'}${formatCents(tx.amount_cents)}`}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  );
                })()}

                {/* Evolucao diaria */}
                <AnimatedEntry delay={120} offsetY={14}>
                <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <Text style={[styles.cardTitle, { color: colors.text }]}>Evolução diária acumulada</Text>
                  <CumulativeLineChart current={stats.cumulative_current} previous={stats.cumulative_prev} />
                  <View style={styles.rowBetween}>
                    <Text style={{ fontSize: 12, color: colors.accent, fontWeight: '600' }}>
                      ● {monthLabel(stats.month)}: {formatCents(stats.expense_cents)}
                    </Text>
                    <Text style={{ fontSize: 12, color: colors.muted }}>
                      -- Anterior: {formatCents(stats.prev_expense_cents)}
                    </Text>
                  </View>
                </View>
                </AnimatedEntry>
              </>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, gap: 14, paddingBottom: 112 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  greeting: { fontSize: 24, fontWeight: '700', letterSpacing: -0.5 },
  syncPill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: RADIUS.pill },
  alertBanner: { padding: 12, borderRadius: RADIUS.sm },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  cardTitle: { fontSize: 16, fontWeight: '700' },
  cardMutedLabel: { fontSize: 13, fontWeight: '500' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  countPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.pill },
  iconTouch: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  monthPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    paddingHorizontal: 4,
  },
  monthText: { fontSize: 14, fontWeight: '600' },
  quickRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  quickItem: { alignItems: 'center', gap: 6, flex: 1 },
  quickCircle: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  ctaPill: { paddingHorizontal: 18, paddingVertical: 12, borderRadius: RADIUS.pill, marginTop: 6 },
  progressTrack: { height: 10, borderRadius: RADIUS.pill, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: RADIUS.pill },
});
