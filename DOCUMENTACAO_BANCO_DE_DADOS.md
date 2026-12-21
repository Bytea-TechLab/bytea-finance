# Documentação do Banco de Dados — Bytea Finance

Engine: **InnoDB** | Charset: **`utf8mb4`** | Collation: **`utf8mb4_unicode_ci`**.
Script de instalação limpa: `database/schema.sql`. Migrações numeradas em `database/migrations/`.

---

## 1. Diagrama de entidades e relacionamentos

```mermaid
erDiagram
  users ||--o{ api_tokens : "possui (CASCADE)"
  users ||--o{ payment_methods : "possui (CASCADE)"
  users ||--o{ categories : "possui (CASCADE)"
  users ||--o{ budgets : "possui (CASCADE)"
  users ||--o{ transactions : "possui (CASCADE)"
```

---

## 2. Tabelas

| Tabela | Chave Primária | Papel | Índices críticos |
|---|---|---|---|
| `users` | `id INT UNSIGNED AUTO_INCREMENT` | Identidade única web + mobile (`email` UNIQUE, `password_hash`) | `UNIQUE(email)` |
| `api_tokens` | `id INT UNSIGNED AUTO_INCREMENT` | Tokens SHA-256 ativos/revogados com `expires_at` e `device_label` | `UNIQUE(token_hash)`, `idx_user(user_id)` |
| `payment_methods` | `id CHAR(36)` (UUID v4) | Métodos de pagamento (`credit`, `debit`, `pix`, `voucher`, `cash`, `other`) | `idx_sync(user_id, updated_at, id)` |
| `categories` | `id CHAR(36)` (UUID v4) | Categorias (`expense`/`income`), `parent_id` (1 nível) | `idx_sync(user_id, updated_at, id)` |
| `transactions` | `id CHAR(36)` (UUID v4) | Lançamentos (`amount_cents BIGINT UNSIGNED`, `occurred_on DATE`) | `idx_sync(user_id, updated_at, id)`, `idx_date(user_id, occurred_on)` |
| `budgets` | `id CHAR(36)` (UUID v4) | Metas mensais (`month CHAR(7)` ou `NULL` para padrão) | `idx_sync(user_id, updated_at, id)` |
| `rate_limits` | `(key_hash, window_start)` | Controle de força bruta e limite de sync | PK composta |

---

## 3. Regras de integridade e operações críticas

1. **FK apenas para `users` (`ON DELETE CASCADE`):** referências entre tabelas sincronizadas (`category_id`, `payment_method_id`, `parent_id`) são validadas na camada de aplicação (`api/lib/Sync.php`) verificando existência e pertencimento ao mesmo `user_id`, porque registros offline podem chegar em lotes fora de ordem.
2. **Isolamento de UUID:** se o usuário A tentar enviar um registro com `id` já pertencente ao usuário B, o servidor rejeita o registro em `invalid` (`id_indisponivel`) sem alterar nem expor dados de B.
3. **Soft delete (`deleted_at`):** registros excluídos recebem timestamp em milissegundos para propagar a exclusão a todos os aparelhos via LWW.
4. **Centavos inteiros:** `amount_cents` é `BIGINT UNSIGNED` (sempre positivo; o sinal vem de `type`).
5. **Transação única no sync:** todo ciclo de push + pull executa em uma única transação PDO (`beginTransaction` / `commit` / `rollBack`).
6. **Exclusão de conta (`account/delete`):** `DELETE FROM users WHERE id = ?` remove em cascata todos os tokens, métodos, categorias, metas e transações do usuário.
