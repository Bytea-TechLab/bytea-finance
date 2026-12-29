# Documentação PWA — Bytea Finance (v2.0.0)

Este documento descreve a implementação real da Progressive Web App (PWA) do **Bytea Finance**, permitindo uso direto no navegador e instalação em celulares e desktops sem loja de aplicativos.

---

## 1. Web App Manifest (`manifest.webmanifest`)

| Campo | Valor real |
|---|---|
| `name` | `Bytea Finance` |
| `short_name` | `Bytea Finance` |
| `start_url` | `./index.html` (relativo à subpasta `BASE_PATH`) |
| `scope` | `./` |
| `display` | `standalone` |
| `orientation` | `portrait-primary` |
| `background_color` | `#0D1117` (Bytea Dark) |
| `theme_color` | `#3D7BFF` (Bytea Blue) |
| `icons` | `icon-192.png` (`any`), `icon-512.png` (`any`), `icon-maskable-512.png` (`maskable`) |

No `index.html`, estão configuradas as tags exigidas pelo Safari/iOS e navegadores modernos:
- `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`
- `<meta name="theme-color" content="#3D7BFF">`
- `<meta name="apple-mobile-web-app-capable" content="yes">`
- `<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">`
- `<meta name="apple-mobile-web-app-title" content="Bytea Finance">`
- `<link rel="apple-touch-icon" sizes="180x180" href="./assets/icons/apple-touch-icon-180.png">`

---

## 2. Service Worker e Estratégia de Cache (`sw.js`)

- **Cache versionado:** `CACHE_NAME = 'financas-static-2.0.0'`.
- **Precache:** 39 arquivos estáticos essenciais (`index.html`, `manifest.webmanifest`, CSS, módulos JS em `js/`, Chart.js local em `vendor/chart.umd.min.js` e ícones em `assets/icons/`), validados automaticamente por `node tests/check_precache.mjs`.
- **Limpeza na ativação:** caches de versões anteriores são removidos automaticamente no evento `activate`.
- **Rotas da API (`/api/`):** **sempre rede (`network-only`), nunca armazenadas em cache** do Service Worker. Nenhum token, senha ou dado financeiro sensível vai para Cache Storage.
- **Estáticos e navegação:** estratégia *cache-first* com fallback de navegação para `./index.html` quando offline.
- **Atualização segura:** ao detectar uma nova versão do Service Worker, o app exibe a barra `"Nova versão disponível — Atualizar"` e só executa `SKIP_WAITING` + recarregamento quando o usuário clica, evitando interromper lançamentos em andamento.

---

## 3. Fluxos de Instalação

- **Android / Chrome / Edge (Desktop e Mobile):** captura o evento `beforeinstallprompt` em `js/app.js`, exibe banner/botão `"Instalar"` funcional e dispara `prompt()` nativo quando clicado. Nunca exibe botão de instalação sem ação.
- **iPhone / iPad (Safari):** como o Safari iOS não emite `beforeinstallprompt`, o app detecta Safari fora do modo `standalone` e exibe instruções dispensáveis passo a passo (`Compartilhar → Adicionar à Tela de Início`).
- **Modo standalone:** respeita `env(safe-area-inset-top)` e `env(safe-area-inset-bottom)` no cabeçalho, barra inferior flutuante (glass + Sliding Pill) e telas com rolagem.

---

## 4. Funcionamento Offline e Sincronização Responsável

- **Armazenamento local:** IndexedDB isolado por usuário (`financas-v1-u<user_id>`) ou modo demo isolado (`financas-demo`), solicitando `navigator.storage.persist()` ao iniciar.
- **Operações offline:** lançamentos, edições, exclusões (soft delete `deleted_at`) e metas são gravados localmente com `_dirty = 1` e `client_updated_at` corrigido pelo `clock_offset`.
- **Recuperação de conexão:** ao voltar online (`online`), focar a aba (`visibilitychange`), após debounce de edição ou no clique do indicador de sync, o cliente envia o lote para `POST api/index.php?r=sync`.
- **Validação autoritativa no servidor:** o servidor valida cada item em transação única (LWW idempotente, isolamento por `user_id`, prevenção de duplicidade). Itens rejeitados vão para **Ajustes → Problemas de sincronização**.
- **Sessão expirada (401):** nunca apaga dados locais pendentes; apenas avisa para entrar novamente e sincronizar.

---

## 5. Requisitos de Produção (HTTPS)

- Service Worker e instalação PWA exigem **HTTPS (SSL ativo)** em produção (localhost é exceção apenas em desenvolvimento).
- Cabeçalhos de segurança configurados em `.htaccess` (`Content-Security-Policy` com `script-src 'self'` e `style-src 'self'`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`).
- Antes de publicar na hospedagem real (InfinityFree), executar o pacote gate `f0-teste/` e registrar o resultado em `docs/f0-resultado.md`.
