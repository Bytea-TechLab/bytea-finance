# Bytea Finance — Ecossistema Web (PWA) + Mobile Nativo (Expo / React Native)

Plataforma integrada de finanças pessoais **offline-first** da **Bytea TechLab**, composta por:

- **Site Web PWA** (HTML + CSS + ES Modules + IndexedDB + Service Worker + Chart.js local)
- **Aplicativo Mobile Nativo** em `mobile/` (**React Native + Expo + TypeScript + Expo Router + SecureStore**, sem WebView)
- **Backend PHP + MariaDB/MySQL Unificado** em `api/` (mesma conta, mesmo banco, sincronização LWW em lote e cálculos financeiros autoritativos no servidor)

---

## Arquitetura integrada

```mermaid
flowchart LR
  Web["Site PWA (IndexedDB + SW)"] --> API["API PHP Unificada (api/index.php)"]
  Mob["App Nativo Expo/RN (SecureStore + AsyncStorage)"] --> API
  API --> DB[("MariaDB / MySQL (InnoDB utf8mb4)")]
```

---

## Documentação completa

- [DOCUMENTACAO_TECNICA.md](DOCUMENTACAO_TECNICA.md) — Arquitetura geral, diretórios, identidade Bytea e decisões técnicas
- [DOCUMENTACAO_PWA.md](DOCUMENTACAO_PWA.md) — Manifest, ícones, Service Worker (`2.0.0`), instalação Android/iOS e offline
- [DOCUMENTACAO_MOBILE.md](DOCUMENTACAO_MOBILE.md) — Configuração Expo, `expo-glass-effect`, Sliding Pill, navegação e builds EAS
- [DOCUMENTACAO_API.md](DOCUMENTACAO_API.md) — Contrato completo dos endpoints (`auth/*`, `sync`, `stats/*`, `account/delete`)
- [DOCUMENTACAO_AUTENTICACAO.md](DOCUMENTACAO_AUTENTICACAO.md) — Login unificado Web + Mobile, tokens, rotação e segurança
- [DOCUMENTACAO_BANCO_DE_DADOS.md](DOCUMENTACAO_BANCO_DE_DADOS.md) — Schema, relacionamentos, integridade e migrações
- [DOCUMENTACAO_TESTES.md](DOCUMENTACAO_TESTES.md) — Suítes automatizadas, cobertura e resultados reais
- [MANUAL_DO_USUARIO.md](MANUAL_DO_USUARIO.md) — Guia de uso do site PWA e do aplicativo nativo
- [RELATORIO_FINAL.md](RELATORIO_FINAL.md) — Auditoria final completa do projeto (v2.0.0)

---

## Instalação e execução local

### 1. Backend + Site PWA (XAMPP no Windows)
1. Clone o repositório em `C:\xampp\htdocs\bytea-finance`.
2. Inicie **Apache** e **MySQL/MariaDB** no XAMPP.
3. Crie o banco `bytea_finance` (`utf8mb4_unicode_ci`) e importe `database/schema.sql`.
4. Copie `config/config.example.php` para `config/config.local.php` e ajuste as credenciais locais.
5. Acesse `http://localhost/bytea-finance/`.

### 2. Aplicativo Mobile Nativo (Expo / React Native)
```bash
cd mobile
npm install
cp .env.example .env
npm run typecheck
npm test
npm start
```

### 3. Executar todos os testes
```powershell
C:\xampp\php\php.exe tests\php\run_tests.php
node tests\check_precache.mjs
node tests\js\unit_tests.mjs
node tests\js\stats_csv_tests.mjs
node tests\e2e\run_e2e.mjs
cd mobile; npm run typecheck; npm test
```

### 4. Pacote de produção Web (`dist/`)
```powershell
node scripts\build_dist.mjs
```
Gera `dist/` contendo somente arquivos de produção (sem `tests/`, `docs/`, `f0-teste/`, `mobile/`, `scripts/`, `config/config.local.php` ou logs) com auditoria automática de segurança.
