# Arquitetura Real do Projeto

Este documento descreve a arquitetura efetivamente implementada no repositório.

---

## 1. Visão geral

O aplicativo é um **PWA offline-first** em **JavaScript puro (ES modules)** no front-end e **PHP puro + MariaDB/MySQL (PDO)** no back-end, sem frameworks, sem Composer e sem etapa obrigatória de build.

- **Front-end:** `index.html`, `css/{tokens,base,components,screens}.css`, `js/` (módulos ES), `vendor/chart.umd.min.js` (Chart.js 4.4.7 local), `manifest.webmanifest` e `sw.js`.
- **Back-end:** `api/index.php` (front controller roteado via `?r=`), `api/bootstrap.php` e `api/lib/{Auth,Db,RateLimit,Response,Sync,Validator}.php`.
- **Banco de dados:** `database/schema.sql` (7 tabelas InnoDB `utf8mb4`: `users`, `api_tokens`, `payment_methods`, `categories`, `transactions`, `budgets`, `rate_limits`).

---

## 2. Armazenamento local (IndexedDB)

Implementado em `js/db.js` (wrapper próprio, sem bibliotecas):

- **`financas-session-v1`** (store `kv`): guarda a sessão ativa (`mode`, `userId`, `user`), preferência de tema e estado de avisos dispensáveis. Nenhum dado usa `localStorage`.
- **`financas-v1-u<userId>`**: banco isolado por conta autenticada, com stores `payment_methods`, `categories`, `budgets`, `transactions` (índices `_dirty`, `updated_at`; em `transactions` também `occurred_on`, `category_id`, `payment_method_id`) e `meta` (`token`, `cursors`, `device_id`, `clock_offset`, `last_sync`, `user`, `sync_issues`, `seeded`).
- **`financas-demo`**: banco isolado para o modo demonstração local (`js/demo.js`), sem chamadas de rede.

---

## 3. Sincronização (Push + Pull em lote)

Implementada em `js/sync.js` (cliente) e `api/lib/Sync.php` (servidor):

1. Alterações locais (`js/repo.js`) gravam imediatamente no IndexedDB com `_dirty = 1` e `client_updated_at = Date.now() + clock_offset`. Exclusões aplicam *soft delete* (`deleted_at = agora`).
2. O cliente envia `POST api/index.php?r=sync` com header `X-Auth-Token`, contendo `cursors` por tabela e até 500 registros `_dirty` por tabela.
3. O servidor abre **uma única transação PDO** e aplica o push na ordem fixa `payment_methods → categories → budgets → transactions`:
   - Valida todos os campos (`Validator.php`) e confirma propriedade (`user_id` do token) de chaves e referências.
   - Rejeita forja de UUID pertencente a outro usuário.
   - Aplica resolução de conflito **LWW** por `client_updated_at` (`>=` aplica; `<` ignora).
   - Registros inválidos vão para `push_result[tabela].invalid` sem abortar o lote.
4. Em seguida, o servidor retorna o **pull paginado** por cursor composto `(updated_at, id)` com limite de 500 registros e flag `has_more`.
5. O cliente limpa `_dirty` **apenas se** o `client_updated_at` local ainda coincidir com o enviado (evitando perder edições feitas durante o sync), mescla o pull respeitando edições locais mais recentes, ajusta `clock_offset` com `server_time` e repete enquanto houver `has_more`.
6. Em resposta `401`, o cliente **não apaga dados locais**: marca `syncStatus = 'auth_expired'` e oferece reautenticação.

---

## 4. Cálculos, dinheiro e datas

- **Dinheiro (`js/util/money.js`):** sempre armazenado e somado em **centavos inteiros** (`amount_cents BIGINT UNSIGNED`). Formatação BRL com `Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })`.
- **Datas (`js/util/date.js`):** `occurred_on` é string `YYYY-MM-DD` local. Toda manipulação e exibição usa decomposição direta de string/números, sem `new Date('YYYY-MM-DD')`.
- **Agregações (`js/stats.js`):** dashboard, resumo mensal, resumo anual e progresso de metas (meta do mês específico vence a padrão; entre duplicadas vence maior `client_updated_at`) rodam 100% no cliente sobre o IndexedDB.

---

## 5. PWA e Service Worker

- `sw.js` mantém cache versionado `financas-static-1.0.0` com lista explícita `PRECACHE_URLS` (validada por `tests/check_precache.mjs`).
- Requisições para `/api/*` nunca são cacheadas.
- Estáticos seguem *cache-first*; navegações fazem fallback para `./index.html` quando offline.
- Atualizações aguardam ação explícita do usuário no banner *"Nova versão disponível — Atualizar"* antes de enviar `SKIP_WAITING`.

---

## 6. Segurança aplicada

- Autenticação por `X-Auth-Token` (hash SHA-256 no banco, validade deslizante de 90 dias, teto de 10 tokens ativos por usuário).
- Senhas com `password_hash(..., PASSWORD_DEFAULT)` / `password_verify`.
- Rate limiting em banco (`rate_limits`): login 5/15min por `(email+IP)`, cadastro 5/h por IP, sync 60/min por usuário.
- Prepared statements PDO com `ATTR_EMULATE_PREPARES => false`.
- Proteção contra XSS via `textContent` / `createElement` (zero `innerHTML` com dados de usuário).
- CSP `script-src 'self'` em `.htaccess` (sem scripts inline ou handlers `on*=`).
- Proteção contra injeção de fórmula em exportação CSV (`js/csv.js`).
- Bloqueio `.htaccess` (`Require all denied` + `Deny from all`) em `config/`, `database/`, `logs/`, `docs/` e `tests/`.
