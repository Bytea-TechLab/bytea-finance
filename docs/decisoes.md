# Registro de Decisões e Hipóteses

Todas as decisões e defaults marcados como **[HIPÓTESE]** adotados na implementação real do projeto:

| # | Tema | Decisão / Hipótese adotada no código real | Arquivo(s) |
|---|---|---|---|
| 1 | Nome do app | **[HIPÓTESE]** Constante `APP_NAME = 'Finanças'` centralizada em um único lugar, fácil de alterar. | `js/config.js`, `manifest.webmanifest`, `index.html` |
| 2 | Cadastro aberto ou fechado | **[HIPÓTESE]** Flag `'registration_open' => true` em `config/config.example.php` e `config/config.local.php` (desenvolvimento). Alterar para `false` em produção se quiser uso exclusivo. | `config/config.example.php`, `api/lib/Auth.php` |
| 3 | Recuperação de senha | Sem recuperação por e-mail (hospedagem alvo pode restringir `mail()`). Disponível apenas "Alterar senha" autenticado (`auth/change_password`), que revoga os demais tokens. | `api/lib/Auth.php`, `js/ui/screens/settings.js` |
| 4 | Mês financeiro | **[HIPÓTESE]** Mês calendário (`YYYY-MM`, dia 1 ao último dia). Centralizado em `js/stats.js` e `js/util/date.js`. | `js/stats.js`, `js/util/date.js` |
| 5 | Gráficos | Chart.js `4.4.7` UMD em arquivo local (`vendor/chart.umd.min.js`) com `vendor/LICENSE` (MIT), sem CDN. | `vendor/chart.umd.min.js`, `js/ui/charts.js` |
| 6 | Visual | **Modelo de design fornecido substituiu a seção 13.** Tema claro (`#F5F6FA` / `#FFFFFF` / pill `#0E1015` / acento violeta `#6E46FF`) adotado como padrão, com tema escuro derivado dos mesmos tokens disponível em Ajustes (`auto` respeita `prefers-color-scheme`, padrão inicial `light` para fidelidade ao modelo). Conflitos resolvidos a favor do funcional: navegação em barra inferior no mobile (360px) com safe areas, alvos ≥ 44px, inputs ≥ 16px, tabelas de apoio abaixo dos gráficos e `prefers-reduced-motion`. | `docs/design-tokens.md`, `css/tokens.css`, `css/base.css`, `css/components.css`, `css/screens.css` |
| 7 | Privacidade / Termos | Apenas placeholder `[TEXTO PENDENTE — REVISÃO DO MATEUS]`, sem redação jurídica. | `js/ui/screens/login.js` |
| 8 | Categorias iniciais | **[HIPÓTESE]** Despesa: Alimentação, Transporte, Moradia, Saúde, Lazer, Educação, Outros. Receita: Salário, Outros. Semeadas apenas após o primeiro pull bem-sucedido retornar 0 categorias e 0 métodos. | `js/repo.js`, `js/sync.js` |
| 9 | Métodos iniciais | **[HIPÓTESE]** Dinheiro, Pix, Débito, Crédito, Vale-alimentação. Semeados junto com as categorias iniciais. | `js/repo.js`, `js/sync.js` |
| 10 | Local de publicação | **[HIPÓTESE]** Preparado para rodar em subpasta (ex.: `/financas/` ou `/bytea-finance/`): `BASE_PATH` derivado dinamicamente em `js/config.js` e caminhos relativos `./` em `index.html`, `manifest.webmanifest` e `sw.js`. | `js/config.js`, `manifest.webmanifest`, `sw.js` |
| 11 | Versão do PHP e limites da hospedagem | **BLOQUEANTE-INFORMATIVO:** Nenhum valor de produção foi assumido. Pacote `f0-teste/` e formulário `docs/f0-resultado.md` entregues para validação na hospedagem real (InfinityFree). | `f0-teste/`, `docs/f0-resultado.md` |
| 12 | Logo / ícone | **[HIPÓTESE]** Ícones PNG **provisórios** (`32`, `180`, `192`, `512` e `maskable 512`) gerados em `assets/icons/`. Substituir pelos ícones finais quando o Mateus fornecer o logo. | `assets/icons/` |
| 13 | Armazenamento de sessão | Nenhum dado de sessão, token ou dado financeiro é gravado em `localStorage`. Tudo reside em IndexedDB (`financas-session-v1` para sessão/tema e `financas-v1-u<id>` ou `financas-demo` para dados). | `js/db.js`, `js/auth.js` |
