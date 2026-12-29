# Documentação de Testes — Bytea Finance

---

## 1. Estratégia de testes

O projeto possui 6 suítes automatizadas independentes (sem necessidade de Composer no PHP e sem dependências frágeis):

| Suíte | Comando | Plataforma | Resultado real |
|---|---|---|---|
| **API PHP + Banco (CLI)** | `C:\xampp\php\php.exe tests\php\run_tests.php` | Backend PHP 8.2 + MariaDB 10.4 | **38/38 PASS** |
| **Mobile TypeScript** | `cd mobile && npm run typecheck` | Mobile Expo / React Native TS | **0 erros** |
| **Mobile Unit + Integração HTTP** | `cd mobile && npm test` | Mobile TS + API PHP HTTP real | **6/6 PASS** |
| **PWA Precache** | `node tests\check_precache.mjs` | Web PWA (`sw.js` v2.0.0) | **39/39 PASS** |
| **Web Unitários (`money`, `date`)** | `node tests\js\unit_tests.mjs` | Web Front-end | **10/10 PASS** |
| **Web Unitários (`stats`, `csv`, metas, 5 contas, desafio, recorrentes)** | `node tests\js\stats_csv_tests.mjs` | Web Front-end | **10/10 PASS** |
| **Web E2E Real (Chrome headless)** | `node tests\e2e\run_e2e.mjs` | Web + Apache + PHP + MariaDB | **10/10 PASS (0 erros JS)** |
| **Build + Auditoria `dist/`** | `node scripts\build_dist.mjs` | Pacote produção Web | **57 arquivos, 0 problemas** |

---

## 2. Cobertura dos 14 cenários obrigatórios de autenticação

| # | Cenário | Onde foi testado | Status |
|---|---|---|---|
| 1 | Cadastro pelo site e login no app | `tests/php/run_tests.php` (9.2) e `mobile/__tests__/mobile.test.ts` | PASS |
| 2 | Cadastro pelo app e login no site | Mesmo endpoint `auth/register` / `auth/login` unificado | PASS |
| 3 | Alteração de dados em ambas as plataformas | `tests/e2e/run_e2e.mjs` (A ↔ B) e `mobile.test.ts` | PASS |
| 4 | Alteração de senha (revoga demais tokens) | `tests/php/run_tests.php` (1.6–1.8) | PASS |
| 5 | Logout | `tests/php/run_tests.php` (1.3–1.4) | PASS |
| 6 | Expiração de sessão (> 90 dias) | `tests/php/run_tests.php` (9.8) | PASS |
| 7 | Renovação de autenticação (`auth/refresh`) | `tests/php/run_tests.php` (9.5–9.7) e `mobile.test.ts` | PASS |
| 8 | Revogação de credenciais (`logout`, `logout_all`, `refresh`) | `tests/php/run_tests.php` (1.4, 1.7, 9.6) e `run_e2e.mjs` | PASS |
| 9 | Acesso sem autenticação | `tests/php/run_tests.php` (1.4, 10.1) | PASS |
| 10 | Acesso a recurso de outro usuário (forja UUID / ref cruzada) | `tests/php/run_tests.php` (2.3) | PASS |
| 11 | Login simultâneo em múltiplos dispositivos | `tests/php/run_tests.php` (9.4) e `run_e2e.mjs` | PASS |
| 12 | Caracteres especiais nas senhas | `tests/php/run_tests.php` (9.1–9.2) | PASS |
| 13 | Acentos, espaços, Unicode e emojis | `tests/php/run_tests.php` (9.1–9.2) e `mobile.test.ts` | PASS |
| 14 | Recuperação de senha | Não existente no produto (limitação documentada sem `mail()`) | N/A |

---

## 3. O que não foi testado automaticamente (requer ambiente externo)

- Execução do app React Native em dispositivo físico Android/iOS (Expo Go / build EAS).
- Teste da pasta `f0-teste/` na hospedagem real InfinityFree (anti-bot, limite diário de hits, SSL real).
- Instalação PWA em iPhone real (Safari) e Android real (Chrome).
