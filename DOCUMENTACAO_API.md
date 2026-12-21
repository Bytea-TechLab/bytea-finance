# Documentação da API — Bytea Finance

Front controller único: `api/index.php?r=<rota>`.
Formato: JSON UTF-8 (`Content-Type: application/json; charset=utf-8`).
Autenticação: header `X-Auth-Token: <token>` (primário, compatível com InfinityFree) ou `Authorization: Bearer <token>` (suportado para clientes mobile).

Todas as respostas seguem o envelope:
- Sucesso: `{ "ok": true, ... }`
- Erro: `{ "ok": false, "error": "codigo_curto", "message": "Mensagem em pt-BR" }`

---

## 1. Endpoints de Autenticação e Conta

| Rota | Método | Auth | Corpo / Parâmetros | Resposta (200/201) |
|---|---|---|---|---|
| `auth/register` | POST | Não | `{ name, email, password, device_label? }` | `{ ok, token, user, server_time }` (201) |
| `auth/login` | POST | Não | `{ email, password, device_label? }` | `{ ok, token, user, server_time }` |
| `auth/me` | GET | Sim | — | `{ ok, user, server_time }` |
| `auth/refresh` | POST | Sim | `{ device_label? }` | `{ ok, token, user, server_time }` (revoga o token anterior) |
| `auth/logout` | POST | Sim | `{}` | `{ ok, server_time }` |
| `auth/logout_all` | POST | Sim | `{}` | `{ ok, server_time }` |
| `auth/change_password` | POST | Sim | `{ current_password, new_password }` | `{ ok, server_time }` (revoga demais tokens) |
| `account/delete` | POST | Sim | `{ password }` | `{ ok, deleted: true, server_time }` (CASCADE) |

---

## 2. Sincronização em Lote

### `POST api/index.php?r=sync` (Auth obrigatória)
- Limite: máximo **500 registros por tabela** no push e corpo total **≤ 1 MB** (excedeu → HTTP `413`).
- Ordem de aplicação em transação única: `payment_methods → categories → budgets → transactions`.
- Corpo:
```json
{
  "device_id": "uuid-v4",
  "cursors": {
    "payment_methods": { "t": 0, "id": "" },
    "categories": { "t": 0, "id": "" },
    "budgets": { "t": 0, "id": "" },
    "transactions": { "t": 0, "id": "" }
  },
  "push": {
    "payment_methods": [],
    "categories": [],
    "budgets": [],
    "transactions": []
  }
}
```
- Resposta: `{ ok, server_time, push_result: { [tabela]: { applied, ignored, invalid } }, pull: { [tabela]: { records, next_cursor, has_more } } }`.

---

## 3. Agregações Financeiras no Servidor

### `GET api/index.php?r=stats/monthly&month=YYYY-MM` (Auth obrigatória)
Retorna totais do mês em centavos inteiros (`income_cents`, `expense_cents`, `balance_cents`, `daily_avg_expense_cents`, `transaction_count`, `largest_expense`), comparativo com o mês anterior (`prev_expense_cents`, `delta_expense_cents`, `delta_expense_percent`), quebras `by_category` e `by_method`, evolução `cumulative_current`/`cumulative_prev` e `budget_progress` com status `ok` / `warn` (≥ 80%) / `danger` (≥ 100%).

### `GET api/index.php?r=stats/yearly&year=YYYY` (Auth obrigatória)
Retorna os 12 meses (`months`), `total_income_cents`, `total_expense_cents`, `total_balance_cents`, `avg_monthly_expense_cents`, `peak_expense_month`, `top_category` e ranking `by_category`.

---

## 4. Códigos de erro HTTP

| Status | Códigos comuns | Significado |
|---|---|---|
| `400` | `invalid_json`, `invalid_content_type`, `invalid_email`, `invalid_month`, `invalid_year` | Entrada malformada |
| `401` | `unauthorized`, `invalid_credentials` | Token ausente/inválido/expirado ou credenciais incorretas |
| `403` | `registration_closed`, `wrong_password` | Cadastro fechado ou senha atual incorreta |
| `404` | `not_found` | Rota inexistente |
| `409` | `email_exists` | E-mail já cadastrado |
| `413` | `payload_too_large`, `batch_too_large` | Corpo > 1 MB ou lote > 500 registros |
| `429` | `rate_limited` | Limite de requisições excedido |
| `500` | `internal_error`, `config_missing` | Erro interno (registrado em `logs/app.log` sem segredos) |
