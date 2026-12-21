// Modal de edicao e exclusao (com desfazer) de lancamento existente.
import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useApp } from '../src/context/AppContext';
import { useTheme } from '../src/context/ThemeContext';
import { formatCentsInput, MAX_AMOUNT_CENTS, parseMoneyToCents, sanitizeMoneyInput } from '../src/utils/money';
import { isValidDateStr } from '../src/utils/date';
import { NumericKeypad } from '../src/components/NumericKeypad';
import { RADIUS } from '../src/theme/tokens';

export default function EditTransactionModal() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { snapshot, saveTransaction, deleteTransaction, restoreTransaction } = useApp();
  const { colors } = useTheme();

  const existing = snapshot.transactions.find((t) => t.id === id && t.deleted_at === null);

  const [type, setType] = useState<'expense' | 'income'>(existing?.type || 'expense');
  const [amountStr, setAmountStr] = useState(existing ? formatCentsInput(existing.amount_cents) : '');
  const [categoryId, setCategoryId] = useState<string | null>(existing?.category_id || null);
  const [methodId, setMethodId] = useState<string | null>(existing?.payment_method_id || null);
  const [dateStr, setDateStr] = useState(existing?.occurred_on || '');
  const [description, setDescription] = useState(existing?.description || '');
  const [notes, setNotes] = useState(existing?.notes || '');

  const categories = useMemo(
    () => snapshot.categories.filter((c) => c.deleted_at === null && c.kind === type),
    [snapshot.categories, type]
  );
  const methods = useMemo(
    () => snapshot.payment_methods.filter((m) => m.deleted_at === null),
    [snapshot.payment_methods]
  );

  if (!existing) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
        <Text style={{ color: colors.muted }}>Lançamento não encontrado.</Text>
      </View>
    );
  }

  const handleKey = (key: string) => {
    if (key === 'BACK') setAmountStr((p) => p.slice(0, -1));
    else setAmountStr((p) => sanitizeMoneyInput(p + key));
  };

  const handleSave = async () => {
    const cents = parseMoneyToCents(amountStr);
    if (cents === null || cents <= 0 || cents > MAX_AMOUNT_CENTS) {
      Alert.alert('Valor inválido', 'Informe um valor maior que zero.');
      return;
    }
    if (!isValidDateStr(dateStr)) {
      Alert.alert('Data inválida', 'Use AAAA-MM-DD.');
      return;
    }
    if (type === 'expense' && !methodId) {
      Alert.alert('Método obrigatório', 'Selecione um método de pagamento.');
      return;
    }

    await saveTransaction({
      id: existing.id,
      type,
      amount_cents: cents,
      occurred_on: dateStr,
      category_id: categoryId,
      payment_method_id: methodId,
      description,
      notes: notes.trim() || null,
    });
    router.back();
  };

  const handleDelete = async () => {
    await deleteTransaction(existing.id);
    Alert.alert('Lançamento excluído', 'Deseja desfazer a exclusão?', [
      { text: 'Desfazer', onPress: () => restoreTransaction(existing.id) },
      { text: 'OK', style: 'default', onPress: () => router.back() },
    ]);
  };

  return (
    <ScrollView contentContainerStyle={[styles.scroll, { backgroundColor: colors.bg }]} keyboardShouldPersistTaps="handled">
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={[styles.segmented, { backgroundColor: colors.surface2 }]}>
          <Pressable
            style={[styles.segBtn, type === 'expense' && { backgroundColor: colors.ink }]}
            onPress={() => setType('expense')}
          >
            <Text style={{ color: type === 'expense' ? colors.inkContrast : colors.muted, fontWeight: '600' }}>Despesa</Text>
          </Pressable>
          <Pressable
            style={[styles.segBtn, type === 'income' && { backgroundColor: colors.accent }]}
            onPress={() => setType('income')}
          >
            <Text style={{ color: type === 'income' ? colors.accentContrast : colors.muted, fontWeight: '600' }}>Receita</Text>
          </Pressable>
        </View>

        <Text style={[styles.amountDisplay, { color: colors.text }]}>R$ {amountStr || '0,00'}</Text>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {categories.map((c) => (
            <Pressable
              key={c.id}
              onPress={() => setCategoryId(categoryId === c.id ? null : c.id)}
              style={[
                styles.chip,
                {
                  backgroundColor: categoryId === c.id ? colors.ink : colors.surface2,
                  borderColor: categoryId === c.id ? colors.ink : colors.border,
                },
              ]}
            >
              <Text style={{ color: categoryId === c.id ? colors.inkContrast : colors.text, fontSize: 13 }}>{c.name}</Text>
            </Pressable>
          ))}
        </ScrollView>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {methods.map((m) => (
            <Pressable
              key={m.id}
              onPress={() => setMethodId(m.id)}
              style={[
                styles.chip,
                {
                  backgroundColor: methodId === m.id ? colors.ink : colors.surface2,
                  borderColor: methodId === m.id ? colors.ink : colors.border,
                },
              ]}
            >
              <Text style={{ color: methodId === m.id ? colors.inkContrast : colors.text, fontSize: 13 }}>{m.name}</Text>
            </Pressable>
          ))}
        </ScrollView>

        <TextInput
          style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.bg }]}
          value={dateStr}
          onChangeText={setDateStr}
          placeholder="AAAA-MM-DD"
        />
        <TextInput
          style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.bg }]}
          value={description}
          onChangeText={setDescription}
          placeholder="Descrição"
        />
        <TextInput
          style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.bg }]}
          value={notes}
          onChangeText={setNotes}
          placeholder="Notas"
        />

        <NumericKeypad onKey={handleKey} />

        <Pressable onPress={handleSave} style={[styles.primaryBtn, { backgroundColor: colors.ink }]}>
          <Text style={{ color: colors.inkContrast, fontWeight: '700' }}>Salvar alterações</Text>
        </Pressable>
        <Pressable onPress={handleDelete} style={[styles.primaryBtn, { backgroundColor: colors.dangerSoft }]}>
          <Text style={{ color: colors.danger, fontWeight: '700' }}>Excluir lançamento</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, flexGrow: 1 },
  card: { borderRadius: RADIUS.lg, borderWidth: 1, padding: 16, gap: 12 },
  segmented: { flexDirection: 'row', borderRadius: RADIUS.pill, padding: 4, gap: 4 },
  segBtn: { flex: 1, minHeight: 40, borderRadius: RADIUS.pill, alignItems: 'center', justifyContent: 'center' },
  amountDisplay: { fontSize: 36, fontWeight: '700', textAlign: 'center', fontVariant: ['tabular-nums'] },
  chipRow: { gap: 8 },
  chip: { minHeight: 38, paddingHorizontal: 14, borderRadius: RADIUS.pill, borderWidth: 1, justifyContent: 'center' },
  input: { minHeight: 44, borderRadius: RADIUS.sm, borderWidth: 1, paddingHorizontal: 12, fontSize: 16 },
  primaryBtn: { minHeight: 48, borderRadius: RADIUS.pill, alignItems: 'center', justifyContent: 'center' },
});
