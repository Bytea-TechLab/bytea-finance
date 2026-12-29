# Documentação Técnica — Bytea Finance (Ecossistema Web + Mobile)

Este documento descreve a arquitetura real implementada no repositório `Bytea-TechLab/bytea-finance`.

---

## 1. Visão geral da arquitetura

O **Bytea Finance** é um ecossistema integrado composto por duas interfaces oficiais sobre **um único backend PHP e um único banco de dados MariaDB/MySQL**:

1. **Site Web PWA offline-first** (raiz do repositório): HTML5 + CSS com tokens + JavaScript puro (ES modules), IndexedDB próprio (`js/db.js`), Service Worker (`sw.js`) e Chart.js 4.4.7 local (`vendor/chart.umd.min.js`).
2. **Aplicativo Mobile Nativo** (`mobile/`): React Native 0.88 + Expo SDK 58 + TypeScript + Expo Router, armazenamento seguro de token via `expo-secure-store` (Keychain/Keystore), cache offline em `@react-native-async-storage/async-storage`, conectividade via `@react-native-community/netinfo` e gráficos nativos em `react-native-svg` (zero WebView).
3. **Backend unificado** (`api/`): PHP 8.2+ puro + PDO (`utf8mb4`, InnoDB), roteamento via front controller `api/index.php?r=<rota>`, autenticação unificada por token SHA-256, sincronização em lote LWW e endpoints de agregação financeira autoritativa no servidor (`stats/monthly` e `stats/yearly`).

```mermaid
flowchart TB
  Web["Site PWA (ES Modules + IndexedDB + SW)"] --> API["API PHP Unificada (api/index.php)"]
  Mob["App Nativo (Expo + React Native + SecureStore)"] --> API
  API --> Auth["Auth.php (Tokens SHA-256 + RateLimit)"]
  API --> Sync["Sync.php (Push/Pull LWW em Transacao)"]
  API --> Stats["Stats.php (Calculos em Centavos Inteiros)"]
  Auth --> DB[("MariaDB / MySQL (InnoDB utf8mb4)")]
  Sync --> DB
  Stats --> DB
```

---

## 2. Estrutura de diretórios

```text
bytea-finance/
├─ index.html / manifest.webmanifest / sw.js / .htaccess   # Site PWA
├─ css/                                                    # tokens, base, components, screens
├─ js/                                                     # ES modules do PWA (db, repo, sync, stats, csv, ui/)
├─ vendor/                                                 # Chart.js 4.4.7 local + LICENSE
├─ assets/icons/                                           # Icones PWA provisorios
├─ api/                                                    # Backend PHP unificado
│  ├─ index.php / bootstrap.php / .htaccess
│  └─ lib/ (Auth, Db, RateLimit, Response, Sync, Stats, Validator)
├─ config/                                                 # config.example.php + .htaccess Deny
├─ database/                                               # schema.sql + migrations/ + .htaccess Deny
├─ mobile/                                                 # Aplicativo nativo Expo + React Native + TS
│  ├─ app/                                                 # Rotas Expo Router (login, (tabs)/, budgets, edit-transaction)
│  ├─ src/                                                 # components/, context/, services/, theme/, types/, utils/
│  └─ __tests__/                                           # Testes unitarios e de integracao mobile
├─ scripts/build_dist.mjs                                  # Gera dist/ de producao Web + auditoria
├─ tests/                                                  # Testes PHP CLI, precache, JS unit e E2E Chrome
├─ f0-teste/                                               # Pacote gate de validacao na hospedagem
└─ docs/                                                   # Decisoes, design tokens, capturas, progresso, f0-resultado
```

---

## 3. Decisões técnicas principais

- **Integridade financeira:** todos os valores são armazenados e calculados em **centavos inteiros** (`amount_cents BIGINT UNSIGNED`), eliminando erros de ponto flutuante.
- **Cálculos no servidor:** `api/lib/Stats.php` processa resumos mensais, anuais, percentuais e progresso de metas no servidor; o app mobile consome esses endpoints quando online e usa fallback consistente em centavos inteiros quando offline ou com alterações locais pendentes.
- **Datas sem deslocamento de fuso:** `occurred_on` é armazenado como `DATE` (`YYYY-MM-DD`) e manipulado por partes inteiras no site e no mobile, sem `new Date('YYYY-MM-DD')`.
- **Sincronização idempotente e LWW:** push e pull ocorrem em lote na ordem fixa `payment_methods → categories → budgets → transactions`, dentro de transação única no banco, com ajuste de relógio (`clock_offset`) e paginação composta `(updated_at, id)`.
- **Identidade visual Bytea TechLab:** azul principal `#3D7BFF`, fundos escuros `#0D1117` e `#111827`, tipografia `Inter`, tokens compartilhados entre `css/tokens.css` (web) e `mobile/src/theme/tokens.ts` (nativo), com tema claro, escuro e automático.
- **Glass Effect & Sliding Pill:** no mobile (`mobile/src/components/GlassSurface.tsx` e `mobile/app/(tabs)/_layout.tsx`), barra de navegação com o componente oficial `GlassView` de `expo-glass-effect` (`isLiquidGlassAvailable()`) + fallback translúcido coerente fora do iOS Liquid Glass, combinado com indicador deslizante `Animated.spring`. Na Web (`css/base.css` e `js/app.js`), navegação Sliding Pill real tanto na barra inferior mobile (`.nav-sliding-pill`) quanto na barra superior desktop (`.desktop-sliding-pill`), respeitando `prefers-reduced-motion` e CSP `style-src 'self'`.
- **Planejamento financeiro (v2.0.0):** módulo `js/planning.js` e `mobile/src/utils/planning.ts` com **5 Contas da Paz Financeira** personalizáveis (sugestão educativa, nunca bloqueante), **Desafio dos Quadradinhos** configurável (progressivo 1..N ou valor fixo por quadradinho, frequência e histórico de contribuições sem duplicidade) e **Contas Recorrentes** (despesas/receitas com alertas de vencimento e lançamento em 1 toque sem duplicar no mesmo mês).
