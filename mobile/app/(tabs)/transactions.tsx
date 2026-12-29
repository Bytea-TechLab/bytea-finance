// Tela Lancamentos — lista mensal agrupada por dia, busca, filtros e pull-to-refresh.
import React, { useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useApp } from '../../src/context/AppContext';
import { useTheme } from '../../src/context/ThemeContext';
import { currentMonthKey, formatDayHeader, monthLabel, shiftMonth } from '../../src/utils/date';
import { formatCents } from '../../src/utils/money';
import { RADIUS } from '../../src/theme/tokens';

export default function TransactionsScreen() {
  const { snapshot, syncNow } = useApp();
  const { colors } = useTheme();

  const [month, setMonth] = useState(currentMonthKey());
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState<string>('');
  const [refreshing, setRefreshing] = useState(false);

  const catMap = useMemo(
    () => new Map(snapshot.categories.filter((c) => c.deleted_at === null).map((c) => [c.id, c])),
    [snapshot.categories]
  );
  const pmMap = useMemo(
    () => new Map(snapshot.payment_methods.filter((m) => m.deleted_at === null).map((m) => [m.id, m])),
    [snapshot.payment_methods]
  );

  const groups = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = snapshot.transactions
      .filter((t) => {
        if (t.deleted_at !== null) return false;
        if (!t.occurred_on.startsWith(month)) return false;
        if (filterCat && t.category_id !== filterCat) return false;
        if (q) {
          const desc = (t.description || '').toLowerCase();
          const catName = (t.category_id ? catMap.get(t.category_id)?.name : '')?.toLowerCase() || '';
          if (!desc.includes(q) && !catName.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (a.occurred_on !== b.occurred_on ? (a.occurred_on < b.occurred_on ? 1 : -1) : b.created_at - a.created_at));

    const map = new Map<string, typeof list>();
    for (const tx of list) {
      const arr = map.get(tx.occurred_on) || [];
      arr.push(tx);
      map.set(tx.occurred_on, arr);
    }
    return Array.from(map.entries());
  }, [snapshot.transactions, month, filterCat, search, catMap]);

  const onRefresh = async () => {
    setRefreshing(true);
    await syncNow();
    setRefreshing(false);
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />}
      >
        {/* Seletor de mes */}
        <View style={[styles.monthBar, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Pressable onPress={() => setMonth((m) => shiftMonth(m, -1))} style={styles.iconTouch}>
            <Ionicons name="chevron-back" size={20} color={colors.text} />
          </Pressable>
          <Text style={[styles.monthText, { color: colors.text }]}>{monthLabel(month)}</Text>
          <Pressable onPress={() => setMonth((m) => shiftMonth(m, 1))} style={styles.iconTouch}>
            <Ionicons name="chevron-forward" size={20} color={colors.text} />
          </Pressable>
        </View>

        {/* Busca + filtro rapido por categoria */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <TextInput
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.bg }]}
            value={search}
            onChangeText={setSearch}
            placeholder="Buscar por descrição ou categoria…"
            placeholderTextColor={colors.mutedSoft}
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            <Pressable
              onPress={() => setFilterCat('')}
              style={[
                styles.chip,
                {
                  backgroundColor: filterCat === '' ? colors.ink : colors.surface2,
                  borderColor: filterCat === '' ? colors.ink : colors.border,
                },
              ]}
            >
              <Text style={{ color: filterCat === '' ? colors.inkContrast : colors.text, fontSize: 12, fontWeight: '600' }}>
                Todas
              </Text>
            </Pressable>
            {Array.from(catMap.values()).map((c) => {
              const active = filterCat === c.id;
              return (
                <Pressable
                  key={c.id}
                  onPress={() => setFilterCat(active ? '' : c.id)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.ink : colors.surface2,
                      borderColor: active ? colors.ink : colors.border,
                    },
                  ]}
                >
                  <View style={[styles.dot, { backgroundColor: c.color || colors.accent }]} />
                  <Text style={{ color: active ? colors.inkContrast : colors.text, fontSize: 12, fontWeight: '600' }}>
                    {c.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {groups.length === 0 ? (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, alignItems: 'center' }]}>
            <Text style={{ color: colors.muted }}>Nenhum lançamento encontrado neste mês.</Text>
            <Pressable
              onPress={() => router.push('/(tabs)/add')}
              style={[styles.ctaPill, { backgroundColor: colors.ink }]}
            >
              <Text style={{ color: colors.inkContrast, fontWeight: '700' }}>Lançar agora</Text>
            </Pressable>
          </View>
        ) : (
          groups.map(([day, items]) => {
            const net = items.reduce((acc, t) => acc + (t.type === 'income' ? t.amount_cents : -t.amount_cents), 0);
            return (
              <View key={day} style={{ gap: 8 }}>
                <View style={styles.dayHeader}>
                  <Text style={{ color: colors.muted, fontSize: 13, fontWeight: '600' }}>{formatDayHeader(day)}</Text>
                  <Text style={{ color: net >= 0 ? colors.ok : colors.danger, fontSize: 13, fontWeight: '700' }}>
                    {net >= 0 ? '+' : '-'}{formatCents(Math.abs(net))}
                  </Text>
                </View>

                {items.map((tx) => {
                  const cat = tx.category_id ? catMap.get(tx.category_id) : null;
                  const pm = tx.payment_method_id ? pmMap.get(tx.payment_method_id) : null;
                  const title = tx.description || cat?.name || (tx.type === 'income' ? 'Receita' : 'Despesa');
                  const meta = [cat?.name, pm?.name].filter(Boolean).join(' • ');

                  return (
                    <Pressable
                      key={tx.id}
                      onPress={() => router.push(`/edit-transaction?id=${encodeURIComponent(tx.id)}`)}
                      style={[styles.txRow, { backgroundColor: colors.surface, borderColor: colors.border }]}
                    >
                      <View style={styles.txLeft}>
                        <View
                          style={[
                            styles.dot,
                            { backgroundColor: cat?.color || (tx.type === 'income' ? colors.ok : colors.coral) },
                          ]}
                        />
                        <View style={{ flex: 1 }}>
                          <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600' }} numberOfLines={1}>
                            {title}
                          </Text>
                          <Text style={{ color: colors.muted, fontSize: 12 }} numberOfLines={1}>
                            {meta || (tx.type === 'income' ? 'Receita' : 'Despesa')}
                          </Text>
                        </View>
                      </View>
                      <Text
                        style={{
                          color: tx.type === 'income' ? colors.ok : colors.danger,
                          fontSize: 15,
                          fontWeight: '700',
                          fontVariant: ['tabular-nums'],
                        }}
                      >
                        {tx.type === 'income' ? '+' : '-'}{formatCents(tx.amount_cents)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, gap: 14, paddingBottom: 112 },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    paddingHorizontal: 6,
  },
  monthText: { fontSize: 15, fontWeight: '700' },
  iconTouch: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: RADIUS.lg, borderWidth: 1, padding: 14, gap: 10 },
  input: { minHeight: 44, borderRadius: RADIUS.sm, borderWidth: 1, paddingHorizontal: 12, fontSize: 16 },
  chipRow: { gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  dot: { width: 9, height: 9, borderRadius: 5 },
  dayHeader: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4 },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    gap: 10,
  },
  txLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  ctaPill: { paddingHorizontal: 18, paddingVertical: 12, borderRadius: RADIUS.pill, marginTop: 6 },
});
