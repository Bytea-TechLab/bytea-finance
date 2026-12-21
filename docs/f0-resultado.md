# F0 — Resultado dos Testes de Viabilidade na Hospedagem

> Preencha este formulário após subir a pasta `f0-teste/` para a hospedagem real (InfinityFree) e abrir a página no celular.
> **Não cole senhas, tokens reais ou credenciais de banco neste arquivo.**

---

## Como executar

1. Suba a pasta `f0-teste/` inteira por FTP para uma subpasta do seu domínio (ex.: `/financas/f0-teste/` ou `/f0-teste/`).
2. Para testar a conexão ao banco, crie `f0-teste/secret/config.local.php` **apenas no servidor** (copiando a estrutura de `f0-teste/secret/config.example.php` com as credenciais reais). **Nunca versione `config.local.php`.**
3. Acesse a URL por **HTTPS** no navegador do celular (iPhone Safari e Android Chrome) e, se quiser, também em aba anônima/privada para observar o anti-bot no primeiro acesso.
4. Use o botão **"Copiar resumo"** na tela para facilitar o preenchimento abaixo.
5. Ao terminar todos os testes, **apague a pasta `f0-teste/` do servidor**.

---

## Dados da execução

- **Data:** `____/____/______`
- **URL testada (sem credenciais):** `https://...`
- **Subpasta usada:** `/.../`
- **Aparelhos/navegadores testados:**
  - [ ] iPhone (Safari) — versão iOS: `_____`
  - [ ] Android (Chrome) — versão Android: `_____`
  - [ ] Desktop (navegador: `_____`)

---

## Checklist de resultados

### 1. Versão do PHP e extensões
- **Status:** [ ] OK  [ ] Falha
- **Versão do PHP:** `__________`
- **SAPI:** `__________`
- **Extensões:**
  - `pdo`: [ ] sim  [ ] não
  - `pdo_mysql`: [ ] sim  [ ] não
  - `json`: [ ] sim  [ ] não
  - `mbstring`: [ ] sim  [ ] não
  - `openssl`: [ ] sim  [ ] não
- **Funções:** `password_hash` [ ] sim / `random_bytes` [ ] sim

### 2. Conexão ao banco de dados (PDO + `utf8mb4`)
- **Status:** [ ] OK  [ ] Falha  [ ] Não testado ainda
- **Versão do MySQL/MariaDB retornada:** `__________`
- **Observações / código de erro (se falhou):**

### 3. HTTPS ativo
- **Status:** [ ] OK  [ ] Falha
- **Protocolo no navegador:** `__________`
- **`window.isSecureContext`:** [ ] true  [ ] false
- **HTTPS detectado pelo PHP:** [ ] sim  [ ] não (porta: `____`)

### 4. `fetch` JSON de mesma origem (página e Service Worker)
- **POST JSON pela página:** [ ] OK  [ ] Falha (HTTP `___`, Content-Type: `________`)
- **POST JSON a partir do Service Worker:** [ ] OK  [ ] Falha (HTTP `___`, Content-Type: `________`)
- **Observações:**

### 5. Recebimento do header `X-Auth-Token`
- **Recebido via `fetch` da página:** [ ] sim  [ ] não
- **Recebido via `fetch` do Service Worker:** [ ] sim  [ ] não
- **Informativo — `Authorization` recebido?** [ ] sim  [ ] não (removido pelo servidor)

### 6. `.htaccess` (headers de segurança, MIME e bloqueio `Deny`)
- **Bloqueio de `secret/deny-probe.txt`:** [ ] OK (HTTP 403/bloqueado)  [ ] FALHA (HTTP 200 exposto!)
- **MIME de `manifest.webmanifest`:** `__________________` (HTTP `___`)
- **Headers de segurança presentes em `index.html`:**
  - `X-Content-Type-Options`: [ ] sim  [ ] ausente
  - `Referrer-Policy`: [ ] sim  [ ] ausente
  - `X-Frame-Options`: [ ] sim  [ ] ausente
  - `Permissions-Policy`: [ ] sim  [ ] ausente
  - `Content-Security-Policy`: [ ] sim  [ ] ausente
- **Observações (ex.: algum header ignorado pela hospedagem):**

### 7. Registro de Service Worker na subpasta
- **Status:** [ ] OK  [ ] Falha
- **Escopo registrado (`registration.scope`):** `__________________`
- **Funciona sem afetar o restante do domínio raiz?** [ ] sim  [ ] não

### 8. Instalação como PWA
- **iPhone (Safari):**
  - Compartilhar → Adicionar à Tela de Início funcionou? [ ] sim  [ ] não
  - Ícone apareceu corretamente? [ ] sim  [ ] não
  - Ao abrir pelo ícone, abriu em tela cheia (`standalone`)? [ ] sim  [ ] não
- **Android (Chrome):**
  - Evento `beforeinstallprompt` / botão "Instalar" apareceu? [ ] sim  [ ] não
  - Instalação concluída e abre em modo `standalone`? [ ] sim  [ ] não
- **Observações:**

### 9. Comportamento da verificação anti-bot em chamadas `fetch`
- **No acesso normal (página):** [ ] passou sem bloqueio  [ ] retornou HTML / desafio anti-bot
- **Na chamada feita pelo Service Worker:** [ ] passou sem bloqueio  [ ] retornou HTML / desafio anti-bot
- **Em aba anônima/privada nova (primeiro acesso):** [ ] passou  [ ] exigiu reload / bloqueou
- **Detalhes observados:**

### 10. Limite diário de requisições ("hits")
- **Onde consultar no painel da InfinityFree:** *(ex.: Client Area → Account → Statistics / Hits Usage — confirme o caminho exato no seu painel)*
  - Caminho encontrado: `____________________________________________`
- **Limite diário informado no painel/documentação atual:** `__________________`
- **Observações:**

---

## Resumo colado do botão "Copiar resumo" (opcional)

```text
(cole aqui a saída do botão Copiar resumo, sem incluir senhas ou dados privados)
```

---

## Decisão do Gate (F0 → F1)

- [ ] **Aprovado** — nenhum bloqueador impeditivo; autorizado iniciar **F1**.
- [ ] **Aprovado com ressalvas** — listar ajustes necessários antes de F1:
- [ ] **Bloqueado** — descrever o bloqueio e a decisão do Mateus:

- [ ] Pasta `f0-teste/` removida do servidor após a validação.
