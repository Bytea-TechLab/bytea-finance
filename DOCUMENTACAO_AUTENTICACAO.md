# Documentação de Autenticação Unificada — Bytea Finance

---

## 1. Identidade única entre Site e Aplicativo

O site PWA e o aplicativo mobile nativo compartilham **exatamente a mesma tabela `users`** e a **mesma tabela `api_tokens`** no banco MariaDB/MySQL.

- Uma conta criada no site entra imediatamente no aplicativo mobile com as mesmas credenciais, e vice-versa.
- Alterações feitas em uma plataforma aparecem na outra após a sincronização.
- Um usuário pode manter até **10 dispositivos conectados simultaneamente** (web + Android + iOS); ao exceder 10, o token mais antigo é revogado automaticamente.

---

## 2. Senhas e proteção contra força bruta

- **Requisitos:** 8 a 128 caracteres; suporta acentos, espaços, símbolos, Unicode e emojis.
- **Armazenamento:** `password_hash($password, PASSWORD_DEFAULT)` e verificação com `password_verify`. Senhas nunca são gravadas em texto puro nem em logs.
- **Mensagem genérica:** erro de login retorna sempre `"E-mail ou senha incorretos."` (HTTP `401`), sem revelar se o e-mail existe.
- **Rate limit em banco (`rate_limits`):**
  - Login: 5 tentativas a cada 15 minutos por `(email + IP)` → HTTP `429`.
  - Cadastro: 5 tentativas por hora por `IP` → HTTP `429`.
  - Sync: 60 requisições por minuto por `user_id` → HTTP `429`.

---

## 3. Tokens, armazenamento, renovação, expiração e revogação

- **Geração:** `bin2hex(random_bytes(32))` (256 bits de entropia). Apenas o hash `sha256` é persistido em `api_tokens.token_hash`.
- **Transporte:** header `X-Auth-Token` (web e mobile) e fallback `Authorization: Bearer` (mobile). Como não usa cookies de sessão, requisições da API não ficam vulneráveis a CSRF; o servidor ainda valida `Content-Type: application/json`.
- **Armazenamento no cliente:**
  - **Site PWA:** IndexedDB (`financas-v1-u<id>`, store `meta`). Nunca usa `localStorage`.
  - **App Mobile:** `expo-secure-store` (Keychain no iOS / Keystore no Android, opção `WHEN_UNLOCKED_THIS_DEVICE_ONLY`).
- **Expiração e renovação:** validade deslizante de **90 dias** renovada a cada uso autenticado, além do endpoint explícito `POST auth/refresh` que emite um novo token e revoga o anterior em transação atômica.
- **Revogação:**
  - `POST auth/logout`: revoga o token atual.
  - `POST auth/logout_all`: revoga todos os tokens ativos do usuário.
  - `POST auth/change_password`: altera a senha e revoga todos os **outros** tokens ativos.
  - Em resposta `401`, tanto o site quanto o aplicativo **preservam os dados locais intactos** e exibem aviso para reautenticação.

---

## 4. Recuperação de senha

**Limitação conhecida:** não há recuperação de senha por e-mail, pois a hospedagem gratuita alvo (InfinityFree) pode restringir `mail()`. Usuários autenticados podem alterar a senha em **Ajustes → Alterar senha**.
