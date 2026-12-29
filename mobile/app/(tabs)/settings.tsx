// Tela Ajustes — categorias, metodos, tema, exportar CSV/JSON nativo, sync, conta e API URL.
import React, { useEffect, useState } from 'react';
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
import { router } from 'expo-router';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { useApp } from '../../src/context/AppContext';
import { useTheme } from '../../src/context/ThemeContext';
import type { PaymentMethodType, ThemePreference, TransactionType } from '../../src/types';
import { ApiError, getConfiguredApiUrl, setConfiguredApiUrl } from '../../src/services/api';
import { exportBackupJson, exportTransactionsCsv } from '../../src/utils/csv';
import { RADIUS } from '../../src/theme/tokens';

export default function SettingsScreen() {
  const {
    user,
    pendingCount,
    snapshot,
    syncNow,
    logout,
    logoutAll,
    changePassword,
    deleteAccount,
    refreshToken,
    saveCategory,
    deleteCategory,
    savePaymentMethod,
    deletePaymentMethod,
    clearSyncIssues,
  } = useApp();
  const { colors, preference, setPreference } = useTheme();

  const [newCatName, setNewCatName] = useState('');
  const [newCatKind, setNewCatKind] = useState<TransactionType>('expense');
  const [newPmName, setNewPmName] = useState('');
  const [newPmType, setNewPmType] = useState<PaymentMethodType>('pix');
  const [curPass, setCurPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [delPass, setDelPass] = useState('');
  const [apiUrl, setApiUrl] = useState('');

  useEffect(() => {
    getConfiguredApiUrl().then(setApiUrl);
  }, []);

  const categories = snapshot.categories.filter((c) => c.deleted_at === null);
  const methods = snapshot.payment_methods.filter((m) => m.deleted_at === null);

  const handleExport = async (kind: 'csv' | 'json') => {
    try {
      const content =
        kind === 'csv'
          ? exportTransactionsCsv(snapshot.transactions, snapshot.categories, snapshot.payment_methods)
          : exportBackupJson({
              paymentMethods: snapshot.payment_methods,
              categories: snapshot.categories,
              budgets: snapshot.budgets,
              transactions: snapshot.transactions,
            });
      const fileName = kind === 'csv' ? 'bytea-finance-export.csv' : 'bytea-finance-backup.json';
      const path = `${FileSystem.cacheDirectory || ''}${fileName}`;
      await FileSystem.writeAsStringAsync(path, content, { encoding: FileSystem.EncodingType.UTF8 });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(path);
      } else {
        Alert.alert('Exportado', `Arquivo salvo em: ${path}`);
      }
    } catch (err) {
      Alert.alert('Erro', err instanceof Error ? err.message : 'Falha ao exportar.');
    }
  };

  const handleLogoutFlow = async (allDevices: boolean) => {
    try {
      if (allDevices) await logoutAll(false);
      else await logout(false);
      router.replace('/login');
    } catch (err) {
      if (err instanceof ApiError && err.code === 'pending_changes') {
        Alert.alert(
          'Alterações não sincronizadas',
          `Existem ${pendingCount} alteração(ões) pendente(s). Se sair agora, elas serão perdidas.`,
          [
            { text: 'Cancelar', style: 'cancel' },
            {
              text: 'Sair e perder pendentes',
              style: 'destructive',
              onPress: async () => {
                if (allDevices) await logoutAll(true);
                else await logout(true);
                router.replace('/login');
              },
            },
          ]
        );
      } else {
        Alert.alert('Erro', err instanceof Error ? err.message : 'Não foi possível sair.');
      }
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Text style={[styles.pageTitle, { color: colors.text }]}>Ajustes</Text>

        {/* Preferencias e Metas */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.rowBetween}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>Tema e Metas</Text>
            <Pressable
              onPress={() => router.push('/budgets')}
              style={[styles.pillBtn, { backgroundColor: colors.accent }]}
            >
              <Text style={{ color: colors.accentContrast, fontWeight: '700', fontSize: 13 }}>Abrir Metas</Text>
            </Pressable>
          </View>
          <View style={styles.row}>
            {(['light', 'dark', 'auto'] as ThemePreference[]).map((opt) => (
              <Pressable
                key={opt}
                onPress={() => setPreference(opt)}
                style={[
                  styles.pillBtn,
                  {
                    backgroundColor: preference === opt ? colors.ink : colors.surface2,
                    flex: 1,
                  },
                ]}
              >
                <Text
                  style={{
                    color: preference === opt ? colors.inkContrast : colors.text,
                    fontWeight: '600',
                    fontSize: 13,
                  }}
                >
                  {opt === 'light' ? 'Claro' : opt === 'dark' ? 'Escuro' : 'Auto'}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Categorias */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>Categorias ({categories.length})</Text>
          <View style={styles.row}>
            <TextInput
              style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.border, backgroundColor: colors.bg }]}
              value={newCatName}
              onChangeText={setNewCatName}
              placeholder="Nova categoria"
              placeholderTextColor={colors.mutedSoft}
            />
            <Pressable
              onPress={() => setNewCatKind((k) => (k === 'expense' ? 'income' : 'expense'))}
              style={[styles.pillBtn, { backgroundColor: colors.surface2 }]}
            >
              <Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }}>
                {newCatKind === 'expense' ? 'Desp.' : 'Rec.'}
              </Text>
            </Pressable>
            <Pressable
              onPress={async () => {
                if (!newCatName.trim()) return;
                await saveCategory({ name: newCatName, kind: newCatKind, parent_id: null, color: '#6e46ff' });
                setNewCatName('');
              }}
              style={[styles.pillBtn, { backgroundColor: colors.ink }]}
            >
              <Text style={{ color: colors.inkContrast, fontWeight: '700' }}>+</Text>
            </Pressable>
          </View>
          {categories.map((c) => (
            <View key={c.id} style={[styles.listRow, { borderColor: colors.border, backgroundColor: colors.surface2 }]}>
              <Text style={{ color: colors.text, flex: 1, fontSize: 14 }}>
                {c.name} ({c.kind === 'income' ? 'Rec.' : 'Desp.'}){c.archived ? ' [arq.]' : ''}
              </Text>
              <Pressable
                onPress={() =>
                  saveCategory({
                    id: c.id,
                    name: c.name,
                    kind: c.kind,
                    parent_id: c.parent_id,
                    color: c.color || '#6e46ff',
                    archived: c.archived ? 0 : 1,
                  })
                }
                style={styles.miniAction}
              >
                <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '600' }}>
                  {c.archived ? 'Reativar' : 'Arquivar'}
                </Text>
              </Pressable>
              <Pressable
                onPress={async () => {
                  const ok = await deleteCategory(c.id);
                  if (!ok) Alert.alert('Categoria em uso', 'Use Arquivar para preservar o histórico.');
                }}
                style={styles.miniAction}
              >
                <Text style={{ color: colors.danger, fontSize: 12, fontWeight: '600' }}>Excluir</Text>
              </Pressable>
            </View>
          ))}
        </View>

        {/* Metodos de pagamento */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>Métodos de pagamento ({methods.length})</Text>
          <View style={styles.row}>
            <TextInput
              style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.border, backgroundColor: colors.bg }]}
              value={newPmName}
              onChangeText={setNewPmName}
              placeholder="Novo método"
              placeholderTextColor={colors.mutedSoft}
            />
            <Pressable
              onPress={() => {
                const order: PaymentMethodType[] = ['pix', 'debit', 'credit', 'cash', 'voucher', 'other'];
                setNewPmType(order[(order.indexOf(newPmType) + 1) % order.length]);
              }}
              style={[styles.pillBtn, { backgroundColor: colors.surface2 }]}
            >
              <Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }}>{newPmType}</Text>
            </Pressable>
            <Pressable
              onPress={async () => {
                if (!newPmName.trim()) return;
                await savePaymentMethod({ name: newPmName, type: newPmType, color: '#6e46ff' });
                setNewPmName('');
              }}
              style={[styles.pillBtn, { backgroundColor: colors.ink }]}
            >
              <Text style={{ color: colors.inkContrast, fontWeight: '700' }}>+</Text>
            </Pressable>
          </View>
          {methods.map((m) => (
            <View key={m.id} style={[styles.listRow, { borderColor: colors.border, backgroundColor: colors.surface2 }]}>
              <Text style={{ color: colors.text, flex: 1, fontSize: 14 }}>
                {m.name} ({m.type}){m.archived ? ' [arq.]' : ''}
              </Text>
              <Pressable
                onPress={() =>
                  savePaymentMethod({
                    id: m.id,
                    name: m.name,
                    type: m.type,
                    color: m.color || '#6e46ff',
                    archived: m.archived ? 0 : 1,
                  })
                }
                style={styles.miniAction}
              >
                <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '600' }}>
                  {m.archived ? 'Reativar' : 'Arquivar'}
                </Text>
              </Pressable>
              <Pressable
                onPress={async () => {
                  const ok = await deletePaymentMethod(m.id);
                  if (!ok) Alert.alert('Método em uso', 'Use Arquivar para preservar o histórico.');
                }}
                style={styles.miniAction}
              >
                <Text style={{ color: colors.danger, fontSize: 12, fontWeight: '600' }}>Excluir</Text>
              </Pressable>
            </View>
          ))}
        </View>

        {/* Exportar e Sincronizacao */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>Sincronização e Exportação</Text>
          <View style={styles.rowWrap}>
            <Pressable
              onPress={async () => {
                const ok = await syncNow();
                Alert.alert('Sincronização', ok ? 'Concluída com sucesso!' : 'Não foi possível sincronizar agora.');
              }}
              style={[styles.pillBtn, { backgroundColor: colors.ink }]}
            >
              <Text style={{ color: colors.inkContrast, fontWeight: '700', fontSize: 13 }}>
                Sincronizar ({pendingCount} pend.)
              </Text>
            </Pressable>
            <Pressable
              onPress={async () => {
                try {
                  await refreshToken();
                  Alert.alert('Sessão renovada', 'Token rotacionado com segurança.');
                } catch (e) {
                  Alert.alert('Erro', e instanceof Error ? e.message : 'Falha ao renovar token.');
                }
              }}
              style={[styles.pillBtn, { backgroundColor: colors.surface2 }]}
            >
              <Text style={{ color: colors.text, fontWeight: '600', fontSize: 13 }}>Renovar token</Text>
            </Pressable>
            <Pressable onPress={() => handleExport('csv')} style={[styles.pillBtn, { backgroundColor: colors.surface2 }]}>
              <Text style={{ color: colors.text, fontWeight: '600', fontSize: 13 }}>Exportar CSV</Text>
            </Pressable>
            <Pressable onPress={() => handleExport('json')} style={[styles.pillBtn, { backgroundColor: colors.surface2 }]}>
              <Text style={{ color: colors.text, fontWeight: '600', fontSize: 13 }}>Backup JSON</Text>
            </Pressable>
          </View>

          {snapshot.sync_issues.length > 0 ? (
            <View style={{ gap: 6 }}>
              <Text style={{ color: colors.warn, fontWeight: '700', fontSize: 13 }}>
                Problemas de sincronização ({snapshot.sync_issues.length})
              </Text>
              {snapshot.sync_issues.map((iss) => (
                <Text key={`${iss.table}:${iss.id}`} style={{ color: colors.muted, fontSize: 12 }}>
                  • {iss.table}: {iss.error}
                </Text>
              ))}
              <Pressable onPress={clearSyncIssues}>
                <Text style={{ color: colors.accent, fontSize: 12, fontWeight: '600' }}>Limpar avisos</Text>
              </Pressable>
            </View>
          ) : null}
        </View>

        {/* Servidor API */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>Servidor (API PHP)</Text>
          <TextInput
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.bg }]}
            value={apiUrl}
            onChangeText={setApiUrl}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Pressable
            onPress={async () => {
              await setConfiguredApiUrl(apiUrl);
              Alert.alert('Salvo', 'Endereço da API atualizado.');
            }}
            style={[styles.pillBtn, { backgroundColor: colors.surface2, alignSelf: 'flex-start' }]}
          >
            <Text style={{ color: colors.text, fontWeight: '600', fontSize: 13 }}>Salvar URL</Text>
          </Pressable>
        </View>

        {/* Conta e seguranca */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>Conta ({user?.email})</Text>

          <TextInput
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.bg }]}
            value={curPass}
            onChangeText={setCurPass}
            placeholder="Senha atual"
            placeholderTextColor={colors.mutedSoft}
            secureTextEntry
          />
          <TextInput
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.bg }]}
            value={newPass}
            onChangeText={setNewPass}
            placeholder="Nova senha (mín. 8 caracteres)"
            placeholderTextColor={colors.mutedSoft}
            secureTextEntry
          />
          <Pressable
            onPress={async () => {
              try {
                await changePassword(curPass, newPass);
                setCurPass('');
                setNewPass('');
                Alert.alert('Sucesso', 'Senha alterada! Outros aparelhos foram desconectados.');
              } catch (e) {
                Alert.alert('Erro', e instanceof Error ? e.message : 'Falha ao alterar senha.');
              }
            }}
            style={[styles.pillBtn, { backgroundColor: colors.ink }]}
          >
            <Text style={{ color: colors.inkContrast, fontWeight: '700', fontSize: 13 }}>Alterar senha</Text>
          </Pressable>

          <View style={styles.rowWrap}>
            <Pressable
              onPress={() => handleLogoutFlow(false)}
              style={[styles.pillBtn, { backgroundColor: colors.surface2 }]}
            >
              <Text style={{ color: colors.text, fontWeight: '600', fontSize: 13 }}>Sair</Text>
            </Pressable>
            <Pressable
              onPress={() => handleLogoutFlow(true)}
              style={[styles.pillBtn, { backgroundColor: colors.surface2 }]}
            >
              <Text style={{ color: colors.text, fontWeight: '600', fontSize: 13 }}>Sair de todos</Text>
            </Pressable>
          </View>

          <TextInput
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.bg }]}
            value={delPass}
            onChangeText={setDelPass}
            placeholder="Confirme senha para excluir conta"
            placeholderTextColor={colors.mutedSoft}
            secureTextEntry
          />
          <Pressable
            onPress={() => {
              Alert.alert(
                'Excluir conta permanentemente',
                'Todos os seus dados no servidor serão removidos.',
                [
                  { text: 'Cancelar', style: 'cancel' },
                  {
                    text: 'Excluir conta',
                    style: 'destructive',
                    onPress: async () => {
                      try {
                        await deleteAccount(delPass);
                        router.replace('/login');
                      } catch (e) {
                        Alert.alert('Erro', e instanceof Error ? e.message : 'Falha ao excluir conta.');
                      }
                    },
                  },
                ]
              );
            }}
            style={[styles.pillBtn, { backgroundColor: colors.dangerSoft }]}
          >
            <Text style={{ color: colors.danger, fontWeight: '700', fontSize: 13 }}>Excluir minha conta</Text>
          </Pressable>
        </View>

        <Text style={{ color: colors.muted, fontSize: 12, textAlign: 'center' }}>
          Bytea Finance Mobile v1.0.0 — Bytea TechLab
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, gap: 14, paddingBottom: 112 },
  pageTitle: { fontSize: 24, fontWeight: '700', letterSpacing: -0.5 },
  card: { borderRadius: RADIUS.lg, borderWidth: 1, padding: 16, gap: 10 },
  cardTitle: { fontSize: 16, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: { minHeight: 44, borderRadius: RADIUS.sm, borderWidth: 1, paddingHorizontal: 12, fontSize: 16 },
  pillBtn: {
    minHeight: 42,
    paddingHorizontal: 14,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    gap: 8,
  },
  miniAction: { paddingHorizontal: 6, minHeight: 36, justifyContent: 'center' },
});
