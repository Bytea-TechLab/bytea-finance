# Design Tokens — Extraídos do Modelo de Referência

> Este documento substitui a seção 13 do roteiro, extraindo **estilo e estrutura** (sem replicar textos, marcas, logos ou imagens) do modelo de design fornecido.

---

## 1. Paleta de cores

### Tema claro (padrão do modelo)

| Token CSS | Valor | Papel |
|---|---|---|
| `--bg` | `#f5f6fa` | Fundo principal da aplicação (cinza-azulado muito claro) |
| `--surface` | `#ffffff` | Cartões principais e barra superior/navegação |
| `--surface-2` | `#f3f4f8` | Superfícies aninhadas, botões pill secundários, abas inativas |
| `--border` | `#e8ebf0` | Bordas sutis de cartões, tabelas e divisores |
| `--text` | `#0e1015` | Texto principal, títulos e números em destaque |
| `--muted` | `#6b7280` | Rótulos secundários, legendas e metadados |
| `--muted-soft` | `#9ca3af` | Prefixos sutis e placeholders |
| `--ink` | `#0e1015` | Botão CTA primário (`+ Novo lançamento`) e aba ativa (pill escura) |
| `--ink-contrast` | `#ffffff` | Texto sobre `--ink` |
| `--accent` | `#6e46ff` | Cor de destaque principal (violeta elétrico — cartão destaque, barras ativas, foco, linha) |
| `--accent-2` | `#845bff` | Segundo tom do gradiente do cartão destaque |
| `--accent-contrast` | `#ffffff` | Texto sobre `--accent` |
| `--coral` | `#f0442c` | Despesas / segmento principal do anel de gastos |
| `--amber` | `#f7b928` | Atenção (80% de meta) / segmento secundário de gráfico |
| `--ok` | `#16a34a` | Receitas, saldo positivo e badges de variação positiva |
| `--ok-soft` | `#dcfce7` | Fundo suave de badge positiva |
| `--danger` | `#dc2626` | Despesas em alerta, exclusão e erros |
| `--danger-soft` | `#fee2e2` | Fundo suave de alerta/erro |
| `--warn` | `#d97706` | Avisos (offline, pendentes, 80% de meta) |

### Tema escuro (contraparte derivada dos mesmos tokens)

| Token CSS | Valor | Papel |
|---|---|---|
| `--bg` | `#0b0d12` | Fundo principal |
| `--surface` | `#141720` | Cartões e navegação |
| `--surface-2` | `#1e2230` | Botões secundários e superfícies aninhadas |
| `--border` | `#272c3d` | Bordas sutis |
| `--text` | `#f3f4f6` | Texto principal |
| `--muted` | `#9ca3af` | Texto secundário |
| `--ink` | `#f3f4f6` | Pill ativa invertida no escuro |
| `--ink-contrast` | `#0e1015` | Texto sobre pill ativa no escuro |
| `--accent` | `#7c5cff` | Violeta adaptado para alto contraste em fundo escuro |

---

## 2. Tipografia

- **Família:** `'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif` (sem fontes externas/CDN; usa fonte do sistema com fallback limpo).
- **Hierarquia:**
  - Saudação / Título de tela: `1.6rem` (mobile) a `2rem` (desktop), peso `600`, `letter-spacing: -0.025em`.
  - Números KPI principais: `1.5rem` a `2.1rem`, peso `700`, `font-variant-numeric: tabular-nums`, `letter-spacing: -0.03em`.
  - Títulos de cartão: `1rem`, peso `600`.
  - Rótulos e metadados: `0.82rem`–`0.88rem`, cor `--muted`.
  - Campos de formulário: **mínimo `16px`** (obrigatório para evitar zoom automático no Safari iOS).

---

## 3. Escala de espaçamento, raios e elevação

- **Espaçamento:** `--space-1: 4px`, `--space-2: 8px`, `--space-3: 12px`, `--space-4: 16px`, `--space-5: 20px`, `--space-6: 24px`.
- **Raios:**
  - `--radius-sm: 12px` (inputs, linhas de lista)
  - `--radius-md: 18px` (painéis aninhados, modais)
  - `--radius-lg: 22px` (cartões principais do dashboard e telas)
  - `--radius-pill: 999px` (botões primários/secundários, abas de navegação, chips de filtro, badges)
- **Sombras:**
  - `--shadow-card: 0 2px 12px rgba(14, 16, 21, 0.04), 0 1px 2px rgba(14, 16, 21, 0.03)`
  - `--shadow-float: 0 10px 28px rgba(14, 16, 21, 0.10)`

---

## 4. Estrutura, componentes e gráficos

- **Navegação:**
  - **Desktop (≥ 860px):** cabeçalho superior limpo com marca discreta à esquerda, **barra central de abas em formato pill** (aba ativa em `--ink` `#0E1015` com texto branco; inativas em `--surface-2`), status de sync e botão CTA pill escuro (`+ Novo lançamento`) à direita.
  - **Mobile (< 860px, incluindo 360px):** barra inferior fixa respeitando `env(safe-area-inset-bottom)`, alvos de toque ≥ 44px e destaque em pill para a aba ativa e o botão central `Lançar`.
- **Cartões do Dashboard (Bento Grid):**
  - Grade de 3 colunas no desktop (`repeat(3, minmax(0, 1fr))`), colapsando para 1 coluna em 360px.
  - Cartão destaque em gradiente violeta (`--accent` → `--accent-2`) com tipografia branca de alto contraste.
  - Painel de resumo com fundo interno `--surface-2` (`#F3F4F8`) e cantos arredondados.
- **Gráficos (Chart.js local):**
  - **Rosca / Anel:** espessura limpa (`cutout: '72%'`), bordas arredondadas (`borderRadius: 10`), valor centralizado no meio do anel e legenda em HTML com pontos coloridos abaixo + tabela acessível.
  - **Barras:** cantos superiores arredondados (`borderRadius: 10`), sem linhas de grade pesadas.
  - **Linha (evolução diária):** curva suave (`tension: 0.4`), preenchimento suave em violeta (`--accent`) e linha tracejada para o mês anterior.
- **Ícones e animações:** SVGs próprios minimalistas (`stroke-width: 1.8`). Transições suaves (`160ms ease`) totalmente desativadas quando `prefers-reduced-motion: reduce`.

---

## 5. Refinamentos inspirados no segundo modelo mobile (Wallet Dashboard)

- **Tipografia monetária com centavos suavizados:** valores principais exibem a parte inteira em peso `700` (`--text`) e os centavos (`,00`) em tom suavizado (`--muted-soft`), aumentando a legibilidade em telas 360px.
- **Cartão Hero Mobile com 4 ações circulares:** na tela inicial, o saldo do mês ganha cartão branco elevado (`24px`) com seletor de mês interno em pill e 4 botões circulares de acesso rápido (`48px × 48px`, acima do mínimo de 44px): **Despesa**, **Receita**, **Metas** e **Resumos**.
- **Dock flutuante em pill no mobile:** a barra inferior mobile adota o estilo de cápsula flutuante (`border-radius: 999px`, sombra suave, `env(safe-area-inset-bottom)`), destacando a aba ativa em pill preenchida com ícone + rótulo.
- **Cartão escuro com brilho radial sutil (`--surface-obsidian`):** complemento ao cartão violeta do primeiro modelo para equilibrar contraste entre saldo e resumo de despesas.
- **Tela Lançar com teclado numérico 3×4 (terceiro modelo):** display centralizado de valor (`2.65rem`), seletores compactos em 2 colunas (Categoria/Método e Data/Descrição), teclado numérico integrado (`1–9`, `,`, `0`, `⌫`) que impede digitação de letras, e alternador de privacidade (`eye`/`eyeOff`) no saldo do Dashboard.
