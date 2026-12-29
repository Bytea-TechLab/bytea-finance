// Tela de Login / Cadastro unificada com o site (mesmo backend e identidade).
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useApp } from '../src/context/AppContext';
import { useTheme } from '../src/context/ThemeContext';
import { getConfiguredApiUrl, setConfiguredApiUrl } from '../src/services/api';
import { RADIUS } from '../src/theme/tokens';

export default function LoginScreen() {
  const { login, register } = useApp();
  const { colors } = useTheme();

  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showApiConfig, setShowApiConfig] = useState(false);
  const [apiUrl, setApiUrl] = useState('');

  useEffect(() => {
    getConfiguredApiUrl().then(setApiUrl);
  }, []);

  const handleSubmit = async () => {
    setError(null);
    if (tab === 'register' && !name.trim()) {
      setError('Informe seu nome.');
      return;
    }
    if (!email.trim() || !password) {
      setError('Informe e-mail e senha.');
      return;
    }
    if (tab === 'register' && password.length < 8) {
      setError('A senha deve ter no mínimo 8 caracteres.');
      return;
    }

    setBusy(true);
    try {
      if (showApiConfig && apiUrl.trim()) {
        await setConfiguredApiUrl(apiUrl);
      }
      if (tab === 'login') {
        await login(email, password);
      } else {
        await register(name, email, password);
      }
      router.replace('/(tabs)/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível autenticar.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.brand}>
            <Image
              source={require('../assets/icon.png')}
              style={styles.logoImg}
              accessibilityLabel="Logo Bytea Finance"
            />
            <Text style={[styles.title, { color: colors.text }]}>
              <Text style={styles.titleBold}>BYTEA </Text>
              <Text style={{ color: colors.accent, fontWeight: '600' }}>FINANCE</Text>
            </Text>
            <Text style={[styles.subtitle, { color: colors.muted }]}>
              Mesma conta do site, sincronizada em tempo real
            </Text>
          </View>

          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={[styles.segmented, { backgroundColor: colors.surface2, borderColor: colors.border }]}>
              <Pressable
                style={[styles.segBtn, tab === 'login' && { backgroundColor: colors.ink }]}
                onPress={() => { setTab('login'); setError(null); }}
              >
                <Text style={[styles.segText, { color: tab === 'login' ? colors.inkContrast : colors.muted }]}>
                  Entrar
                </Text>
              </Pressable>
              <Pressable
                style={[styles.segBtn, tab === 'register' && { backgroundColor: colors.ink }]}
                onPress={() => { setTab('register'); setError(null); }}
              >
                <Text style={[styles.segText, { color: tab === 'register' ? colors.inkContrast : colors.muted }]}>
                  Criar conta
                </Text>
              </Pressable>
            </View>

            {error ? (
              <View style={[styles.errorBox, { backgroundColor: colors.dangerSoft }]}>
                <Text style={{ color: colors.danger, fontSize: 13 }}>{error}</Text>
              </View>
            ) : null}

            {tab === 'register' ? (
              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.muted }]}>Nome</Text>
                <TextInput
                  style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.bg }]}
                  value={name}
                  onChangeText={setName}
                  placeholder="Seu nome"
                  placeholderTextColor={colors.mutedSoft}
                  autoCapitalize="words"
                />
              </View>
            ) : null}

            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.muted }]}>E-mail</Text>
              <TextInput
                style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.bg }]}
                value={email}
                onChangeText={setEmail}
                placeholder="voce@exemplo.com"
                placeholderTextColor={colors.mutedSoft}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>

            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.muted }]}>Senha</Text>
              <TextInput
                style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.bg }]}
                value={password}
                onChangeText={setPassword}
                placeholder="Mínimo 8 caracteres"
                placeholderTextColor={colors.mutedSoft}
                secureTextEntry
                autoCapitalize="none"
              />
            </View>

            <Pressable
              style={[styles.primaryBtn, { backgroundColor: colors.ink }, busy && { opacity: 0.6 }]}
              onPress={handleSubmit}
              disabled={busy}
            >
              {busy ? (
                <ActivityIndicator color={colors.inkContrast} />
              ) : (
                <Text style={[styles.primaryBtnText, { color: colors.inkContrast }]}>
                  {tab === 'login' ? 'Entrar' : 'Criar conta'}
                </Text>
              )}
            </Pressable>

            <Pressable style={styles.linkBtn} onPress={() => setShowApiConfig((v) => !v)}>
              <Text style={{ color: colors.muted, fontSize: 13 }}>
                {showApiConfig ? 'Ocultar endereço do servidor' : 'Configurar endereço do servidor (API)'}
              </Text>
            </Pressable>

            {showApiConfig ? (
              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.muted }]}>URL da API PHP</Text>
                <TextInput
                  style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.bg }]}
                  value={apiUrl}
                  onChangeText={setApiUrl}
                  placeholder="https://seudominio/financas/api/index.php"
                  placeholderTextColor={colors.mutedSoft}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>
            ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  brand: { alignItems: 'center', marginBottom: 24, gap: 6 },
  badge: {
    width: 48,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  badgeText: { fontSize: 22, fontWeight: '800' },
  logoImg: {
    width: 72,
    height: 72,
    borderRadius: 18,
    marginBottom: 6,
  },
  titleBold: { fontWeight: '800' },
  title: { fontSize: 24, fontWeight: '700', letterSpacing: 0.8 },
  subtitle: { fontSize: 14, textAlign: 'center' },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 20,
    gap: 14,
  },
  segmented: {
    flexDirection: 'row',
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  segBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segText: { fontSize: 14, fontWeight: '600' },
  errorBox: { padding: 12, borderRadius: RADIUS.sm },
  field: { gap: 6 },
  label: { fontSize: 13, fontWeight: '500' },
  input: {
    minHeight: 48,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 16,
  },
  primaryBtn: {
    minHeight: 48,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  primaryBtnText: { fontSize: 15, fontWeight: '700' },
  linkBtn: { minHeight: 40, alignItems: 'center', justifyContent: 'center' },
});
