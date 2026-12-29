# Documentação Mobile — Bytea Finance (React Native + Expo)

---

## 1. Stack e dependências principais (`mobile/package.json`)

- **Expo SDK:** `~58.1.4`
- **React Native:** `0.88.2` / **React:** `19.3.0` / **TypeScript:** `~6.0.3` (`strict: true`)
- **Navegação:** `expo-router` (`~58.1.1`) com `react-native-screens` e `react-native-safe-area-context`
- **Segurança de credenciais:** `expo-secure-store` (Keychain no iOS, Keystore no Android)
- **Persistência offline:** `@react-native-async-storage/async-storage` (cache isolado por `user_id` + fila `_dirty` + preferências de tema)
- **Conectividade:** `@react-native-community/netinfo`
- **Glass Effect oficial:** `expo-glass-effect` (`~58.0.6`) encapsulado em `mobile/src/components/GlassSurface.tsx` (`GlassView` + `isLiquidGlassAvailable()` no iOS 26+ com fallback translúcido coerente no Android/Web)
- **Navegação Sliding Pill:** `SlidingPillTabBar` em `mobile/app/(tabs)/_layout.tsx` com indicador deslizante `Animated.spring` sincronizado com a aba ativa e superfície `GlassSurface`
- **Gráficos e ícones nativos:** `react-native-svg` + `@expo/vector-icons` (Ionicons) — **sem WebView**
- **Exportação nativa:** `expo-file-system` + `expo-sharing`

---

## 2. Estrutura de navegação (`mobile/app/`)

| Rota | Arquivo | Tipo | Função |
|---|---|---|---|
| `/` | `app/index.tsx` | Gate | Redireciona para `/login` ou `/(tabs)/dashboard` |
| `/login` | `app/login.tsx` | Stack | Login / Cadastro unificado + configuração de URL da API |
| `/(tabs)/dashboard` | `app/(tabs)/dashboard.tsx` | Tab | Saldo (com ocultar/mostrar), 4 ações rápidas, Despesas, Anel de categorias, Metas, Evolução diária |
| `/(tabs)/transactions` | `app/(tabs)/transactions.tsx` | Tab | Lista mensal agrupada por dia, busca, filtro por categoria, pull-to-refresh |
| `/(tabs)/add` | `app/(tabs)/add.tsx` | Tab | Novo lançamento com teclado numérico 3×4 nativo (impede letras) |
| `/(tabs)/summaries` | `app/(tabs)/summaries.tsx` | Tab | Resumo Mensal e Resumo Anual (consumindo `stats/monthly` e `stats/yearly`) |
| `/(tabs)/settings` | `app/(tabs)/settings.tsx` | Tab | Tema, Categorias, Métodos, Sync/Renovar token, Exportar CSV/JSON, URL da API, Conta |
| `/budgets` | `app/budgets.tsx` | Stack | Metas mensais (padrão ou mês específico, alertas 80% / 100%) |
| `/edit-transaction` | `app/edit-transaction.tsx` | Modal | Edição e exclusão (com desfazer) de lançamento |

---

## 3. Configuração e execução local

```bash
cd mobile
npm install
cp .env.example .env
# Ajuste EXPO_PUBLIC_API_URL conforme seu ambiente:
# - Emulador Android + XAMPP local: http://10.0.2.2/bytea-finance/api/index.php
# - Celular físico na mesma Wi-Fi:  http://<IP-DO-PC>/bytea-finance/api/index.php
# - Produção:                       https://seudominio.com/financas/api/index.php

npm run typecheck   # Verificação TypeScript estrita
npm test            # Testes unitários + integração contra a API PHP local
npm start           # Abre Metro / Expo Go
```

Também é possível alterar a URL da API diretamente na tela de **Login** ou em **Ajustes → Servidor (API PHP)** sem precisar recompilar o app.

---

## 4. Builds e publicação (EAS)

O arquivo `mobile/eas.json` já está configurado com os perfis `development`, `preview` (APK Android) e `production` (AAB Android / IPA iOS), com identificadores `com.byteatechlab.finance` em `mobile/app.json`:

```bash
cd mobile
npx eas login
npx eas build --platform android --profile preview
npx eas build --platform android --profile production
npx eas build --platform ios --profile production
```
