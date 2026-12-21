# Progresso do Projeto — Etapas F0 a F9

Registro consolidado do que foi implementado, testes executados (`passaram/total`) e o que não pôde ser verificado localmente.

---

## F0 — Viabilidade na hospedagem (gate antes da publicação)
- **O que foi feito:** Criado pacote `f0-teste/` (PHP env/db/echo, `.htaccess` headers/MIME/Deny, `sw.js` com teste de `fetch` + `X-Auth-Token` a partir do SW, `manifest.webmanifest`, ícones provisórios) e formulário `docs/f0-resultado.md`.
- **Testes rodados (local):** `php -l` (2/2), `api.php?action=env` CLI (1/1), JSON do manifest e existência de precache (7/7), higiene CSP/segredos (2/2).
- **Não verificado:** Execução na hospedagem real (InfinityFree), versão real do PHP/extensões, conexão ao banco real, anti-bot, limite diário de hits e instalação PWA em iPhone/Android reais.

## F1 — Banco + API (local, XAMPP)
- **O que foi feito:** `database/schema.sql`, `database/migrations/001_initial_baseline.sql`, `config/config.example.php`, `api/index.php`, `api/bootstrap.php`, `api/lib/{Auth,Db,RateLimit,Response,Sync,Validator}.php` e `.htaccess` de proteção nas pastas sensíveis.
- **Testes rodados:** `tests/php/run_tests.php` — **27/27 passaram** (cadastro/login/logout/change_password, isolamento multiusuário inclusive forja de UUID, sync idempotente, LWW edição/exclusão, paginação pull com 520 registros no mesmo `updated_at`, 413 lote/corpo, referências inválidas + SQLi, rate limit 429, `account/delete` CASCADE).
- **Não verificado:** Execução da API na hospedagem real (InfinityFree).

## F2 — Núcleo do front + Modelo de Design
- **O que foi feito:** `index.html`, tokens extraídos do modelo em `docs/design-tokens.md` e `css/{tokens,base,components,screens}.css`, `js/config.js`, `js/router.js`, `js/store.js`, `js/db.js`, `js/repo.js`, `js/auth.js`, `js/demo.js`, `js/util/{money,date,uuid,dom}.js` (incluindo `colorDot` SVG compatível com CSP `style-src 'self'`) e `js/ui/screens/login.js`.
- **Testes rodados:** `tests/js/unit_tests.mjs` — **9/9 passaram** (`money.js` e `date.js`); login real e demo verificados no E2E.
- **Não verificado:** Renderização em Safari iOS real.

## F3 — PWA
- **O que foi feito:** `manifest.webmanifest`, ícones PNG provisórios em `assets/icons/`, `sw.js` (cache versionado `financas-static-1.0.1`, `/api/*` nunca cacheado, atualização sob confirmação), `.htaccess` raiz com CSP `script-src 'self'` e `style-src 'self'`, avisos de instalação Android/iOS e `tests/check_precache.mjs`.
- **Testes rodados:** `tests/check_precache.mjs` — **38/38 arquivos existem**; abertura 100% offline validada via Chrome headless em `tests/e2e/run_e2e.mjs`.
- **Não verificado:** Instalação como PWA e modo `standalone` em **iPhone real (Safari)** e **Android real (Chrome)**; auditoria Lighthouse em HTTPS de produção.

## F4 — Categorias, métodos e lançamentos (offline)
- **O que foi feito:** Seeds iniciais em `js/repo.js`, tela `js/ui/screens/add.js` (poucos toques, chips ordenados por uso recente, "salvar e lançar outro", desfazer exclusão) e `js/ui/screens/transactions.js` (agrupamento por dia, busca e filtros).
- **Testes rodados:** Criação offline + persistência após recarregar navegador validados em `tests/e2e/run_e2e.mjs`.
- **Não verificado:** Comportamento do teclado numérico e safe areas em iPhone real.

## F5 — Cliente de sincronização
- **O que foi feito:** `js/sync.js` (push+pull paginado, proteção de `_dirty` editado durante sync, `clock_offset`, seeds somente após primeiro pull vazio, lista de problemas em Ajustes, preservação de dados locais em `401`).
- **Testes rodados:** `tests/e2e/run_e2e.mjs` — **10/10 passaram** com 0 erros JS (dois contextos de navegador isolados: criar offline no A → aparece no B; conflito offline em A e B → LWW vence última edição; excluir no A → propaga ao B; `401` preserva dados locais).
- **Não verificado:** Sincronização em rede móvel instável e sob verificação anti-bot da InfinityFree.

## F6 — Dashboard e gráficos
- **O que foi feito:** `js/stats.js`, Chart.js `4.4.7` local (`vendor/chart.umd.min.js` + `vendor/LICENSE`), `js/ui/charts.js` e `js/ui/screens/dashboard.js` no layout Bento Grid do modelo de design (cartão destaque violeta, anel com total centralizado, barras arredondadas, linha acumulada suave, legendas em HTML e tabelas de apoio).
- **Testes rodados:** `tests/js/stats_csv_tests.mjs` (unitários de `stats.js`) e conferência visual em Chrome headless (360px e 1280×800, capturas salvas em `docs/capturas/`, zero overflow horizontal).
- **Não verificado:** Conferência visual em telas reais de iPhone/Android.

## F7 — Resumos mensal e anual
- **O que foi feito:** `js/ui/screens/summaries.js` (abas Mensal e Anual usando `stats.js`, gráfico mensal receita × despesa, ranking anual por categoria, tolerante a anos com meses vazios).
- **Testes rodados:** `tests/js/stats_csv_tests.mjs` validou igualdade exata entre totais do dashboard e resumo anual + meses vazios sem erro; captura desktop salva em `docs/capturas/resumos-desktop.png`.
- **Não verificado:** Conferência visual em iPhone/Android reais.

## F8 — Metas + Exportar/Importar
- **O que foi feito:** `js/ui/screens/budgets.js` (meta padrão vs específica, `<progress>` compatível com CSP, alertas 80%/100%), `js/csv.js` (CSV `;` + UTF-8 BOM + proteção contra injeção de fórmula + JSON backup + importação em 4 passos com detecção de duplicatas) e `js/ui/screens/settings.js`.
- **Testes rodados:** `tests/js/stats_csv_tests.mjs` — **7/7 passaram** (metas padrão vs específica, alertas 80%/100%, injeção CSV, roundtrip exportar → importar, CSV malformado).
- **Não verificado:** Importação de um arquivo real exportado do Notion do Mateus (o fluxo de mapeamento em 4 passos está pronto para qualquer coluna).

## F9 — Endurecimento, documentação e pacote de deploy
- **O que foi feito:** Revisão de segurança (CSP estrito `script-src 'self'` e `style-src 'self'` sem inline styles bloqueados, zero `innerHTML`, zero `localStorage`, zero `new Date('YYYY-MM-DD')`), `README.md` (com diagrama Mermaid e checklist de publicação), `docs/arquitetura.md`, `docs/decisoes.md`, `docs/design-tokens.md`, `docs/progresso.md`, `docs/capturas/` e script `scripts/build_dist.mjs`.
- **Testes rodados:** `scripts/build_dist.mjs` gerou `dist/` (55 arquivos) com auditoria automática limpa (0 credenciais, 0 arquivos proibidos, 0 violações de higiene).
- **Não verificado:** Deploy real por FTP e validação em produção (HTTPS + InfinityFree + celulares reais).
