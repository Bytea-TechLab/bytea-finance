// Tela Lancar nativa — teclado numerico 3x4 integrado (sem chance de letras).
import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { useApp } from '../../src/context/AppContext';
import { useTheme } from '../../src/context/ThemeContext';
import type { TransactionType } from '../../src/types';
import { MAX_AMOUNT_CENTS, parseMoneyToCents, sanitizeMoneyInput } from '../../src/utils/money';
import { formatDateBr, isValidDateStr, todayLocal } from '../../src/utils/date';
import { NumericKeypad } from '../../src/components/NumericKeypad';
import { RADIUS } from '../../src/theme/tokens';

export default function AddTransactionScreen() {
  const params = useLocalSearchParams<{ type?: string }>();
  const { snapshot, saveTransaction } = useApp();
  const { colors } = useTheme();

  const [type, setType] = useState<TransactionType>(params.type === 'income' ? 'income' : 'expense');
  const [amountStr, setAmountStr] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [methodId, setMethodId] = useState<string | null>(null);
  const [dateStr, setDateStr] = useState(todayLocal());
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [showNotes, setShowNotes] = useState(false);

  useEffect(() => {
    if (params.type === 'income' || params.type === 'expense') {
      setType(params.type);
    }
  }, [params.type]);

  const categories = useMemo(
    () =>
      snapshot.categories
        .filter((c) => c.deleted_at === null && !c.archived && c.kind === type)
        .sort((a, b) => a.sort_order - b.sort_order),
    [snapshot.categories, type]
  );

  const methods = useMemo(
    () =>
      snapshot.payment_methods
        .filter((m) => m.deleted_at === null && !m.archived)
        .sort((a, b) => a.sort_order - b.sort_order),
    [snapshot.payment_methods]
  );

  useEffect(() => {
    if (type === 'expense' && !methodId && methods.length > 0) {
      setMethodId(methods[0].id);
    }
    if (categoryId && !categories.some((c) => c.id === categoryId)) {
      setCategoryId(null);
    }
  }, [type, methods, categories, methodId, categoryId]);

  const handleKey = (key: string) => {
    if (key === 'BACK') {
      setAmountStr((prev) => prev.slice(0, -1));
      return;
    }
    if (key === ',' && amountStr === '') {
      setAmountStr('0,');
      return;
    }
    setAmountStr((prev) => sanitizeMoneyInput(prev + key));
  };

  const handleSave = async (addAnother: boolean) => {
    const cents = parseMoneyToCents(amountStr);
    if (cents === null || cents <= 0 || cents > MAX_AMOUNT_CENTS) {
      Alert.alert('Valor inválido', 'Informe um valor maior que zero.');
      return;
    }
    if (!isValidDateStr(dateStr)) {
      Alert.alert('Data inválida', 'Use o formato AAAA-MM-DD (ex.: 2026-12-21).');
      return;
    }
    if (type === 'expense' && !methodId) {
      Alert.alert('Método obrigatório', 'Selecione um método de pagamento para despesas.');
      return;
    }

    await saveTransaction({
      type,
      amount_cents: cents,
      occurred_on: dateStr,
      category_id: categoryId,
      payment_method_id: methodId,
      description,
      notes: notes.trim() || null,
    });

    if (addAnother) {
      setAmountStr('');
      setDescription('');
      setNotes('');
      Alert.alert('Salvo!', 'Lançamento registrado. Pode lançar o próximo.');
    } else {
      setAmountStr('');
      setDescription('');
      setNotes('');
      router.push('/(tabs)/transactions');
    }
  };

  const selectedCatName = categories.find((c) => c.id === categoryId)?.name || 'Sem categoria';
  const selectedPmName = methods.find((m) => m.id === methodId)?.name || 'Sem método';

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {/* Segmentado Despesa / Receita */}
          <View style={[styles.segmented, { backgroundColor: colors.surface2, borderColor: colors.border }]}>
            <Pressable
              style={[styles.segBtn, type === 'expense' && { backgroundColor: colors.ink }]}
              onPress={() => setType('expense')}
            >
              <Text style={[styles.segText, { color: type === 'expense' ? colors.inkContrast : colors.muted }]}>
                Despesa
              </Text>
            </Pressable>
            <Pressable
              style={[styles.segBtn, type === 'income' && { backgroundColor: colors.accent }]}
              onPress={() => setType('income')}
            >
              <Text style={[styles.segText, { color: type === 'income' ? colors.accentContrast : colors.muted }]}>
                Receita
              </Text>
            </Pressable>
          </View>

          {/* Display gigante do valor */}
          <View style={styles.amountHero}>
            <View style={styles.amountRow}>
              <Text style={[styles.prefix, { color: colors.mutedSoft }]}>R$</Text>
              <Text style={[styles.amountDisplay, { color: amountStr ? colors.text : colors.mutedSoft }]}>
                {amountStr || '0,00'}
              </Text>
            </View>
            <Text style={{ fontSize: 12, color: colors.muted }}>
              {selectedCatName} • {selectedPmName} • {formatDateBr(dateStr)}
            </Text>
          </View>

          {/* Categorias em faixa horizontal unica */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {categories.map((c) => {
              const active = categoryId === c.id;
              return (
                <Pressable
                  key={c.id}
                  onPress={() => setCategoryId(active ? null : c.id)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.ink : colors.surface2,
                      borderColor: active ? colors.ink : colors.border,
                    },
                  ]}
                >
                  <View style={[styles.dot, { backgroundColor: c.color || colors.accent }]} />
                  <Text style={{ color: active ? colors.inkContrast : colors.text, fontSize: 13, fontWeight: '600' }}>
                    {c.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Metodos em faixa horizontal unica */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {methods.map((m) => {
              const active = methodId === m.id;
              return (
                <Pressable
                  key={m.id}
                  onPress={() => setMethodId(type === 'income' && active ? null : m.id)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.ink : colors.surface2,
                      borderColor: active ? colors.ink : colors.border,
                    },
                  ]}
                >
                  <View style={[styles.dot, { backgroundColor: m.color || colors.accent }]} />
                  <Text style={{ color: active ? colors.inkContrast : colors.text, fontSize: 13, fontWeight: '600' }}>
                    {m.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Data + Descricao */}
          <View style={styles.metaRow}>
            <TextInput
              style={[styles.input, { flex: 0.9, color: colors.text, borderColor: colors.border, backgroundColor: colors.bg }]}
              value={dateStr}
              onChangeText={setDateStr}
              placeholder="AAAA-MM-DD"
              placeholderTextColor={colors.mutedSoft}
            />
            <TextInput
              style={[styles.input, { flex: 1.3, color: colors.text, borderColor: colors.border, backgroundColor: colors.bg }]}
              value={description}
              onChangeText={setDescription}
              placeholder="Descrição (opcional)"
              placeholderTextColor={colors.mutedSoft}
              maxLength={255}
            />
          </View>

          {showNotes ? (
            <TextInput
              style={[styles.input, { minHeight: 68, color: colors.text, borderColor: colors.border, backgroundColor: colors.bg }]}
              value={notes}
              onChangeText={setNotes}
              placeholder="Notas (opcional)"
              placeholderTextColor={colors.mutedSoft}
              multiline
            />
          ) : null}

          {/* Teclado numerico integrado */}
          <NumericKeypad onKey={handleKey} />

          <Pressable
            style={[styles.primaryBtn, { backgroundColor: colors.ink }]}
            onPress={() => handleSave(false)}
          >
            <Text style={{ color: colors.inkContrast, fontWeight: '700', fontSize: 15 }}>Salvar lançamento</Text>
          </Pressable>

          <View style={styles.footerRow}>
            <Pressable onPress={() => setShowNotes((v) => !v)} style={styles.ghostBtn}>
              <Text style={{ color: colors.muted, fontSize: 13, fontWeight: '600' }}>
                {showNotes ? 'Ocultar nota' : '+ Nota'}
              </Text>
            </Pressable>
            <Pressable onPress={() => handleSave(true)} style={styles.ghostBtn}>
              <Text style={{ color: colors.accent, fontSize: 13, fontWeight: '600' }}>
                Salvar e lançar outro
              </Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, paddingBottom: 28 },
  card: { borderRadius: RADIUS.lg, borderWidth: 1, padding: 16, gap: 12 },
  segmented: { flexDirection: 'row', borderRadius: RADIUS.pill, borderWidth: 1, padding: 4, gap: 4 },
  segBtn: { flex: 1, minHeight: 40, borderRadius: RADIUS.pill, alignItems: 'center', justifyContent: 'center' },
  segText: { fontSize: 14, fontWeight: '600' },
  amountHero: { alignItems: 'center', paddingVertical: 8, gap: 4 },
  amountRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  prefix: { fontSize: 20, fontWeight: '600' },
  amountDisplay: { fontSize: 40, fontWeight: '700', letterSpacing: -1, fontVariant: ['tabular-nums'] },
  chipRow: { gap: 8, paddingVertical: 2 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  metaRow: { flexDirection: 'row', gap: 8 },
  input: {
    minHeight: 44,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 16,
  },
  primaryBtn: { minHeight: 48, borderRadius: RADIUS.pill, alignItems: 'center', justifyContent: 'center' },
  footerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  ghostBtn: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 8 },
});
