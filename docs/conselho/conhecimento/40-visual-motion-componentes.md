# 40 — Visual, motion e componentes

> Manual de referência para agentes do Conselho. Escrito em 02/12/2026 a partir do **código** em `src/` (o código manda) e dos docs `PLANO_VIDA_E_ANIMACAO.md`, `AUDITORIA_VISUAL_ALLACCESS.md`, `RELATORIO_VIDA_APP.md`, `AGENT_LOG.md`, `IDEIAS_PENDENTES.md`, `CLAUDE.md`, `AGENTS.md` e a ata `docs/conselho/2026-11-30-reuniao-01.md`.
> Contagens feitas com `grep` em `src/` nesta data. Linhas de `EventDetailModal.jsx` e `ExpenseForm.jsx` podem andar ±2: outros agentes estavam editando esses arquivos (lote de segurança) durante a escrita. "(a confirmar)" = dedução, não testado no aparelho.
> **A ata da reunião 1 não está nesta cópia de trabalho**: existe só no commit `cb25e3b` (`git show cb25e3b:docs/conselho/2026-11-30-reuniao-01.md`). O mesmo vale para `.claude/CONSELHO.md`.

---

## 1. Resumo em 12 linhas

1. Visual "All Access": fundo preto `#0a0a0a`, cartão `#161616`, amarelo de credencial `#ffd400`, rosa de alerta/a receber `#ff2e88`. Fontes Anton (cartaz), Space Mono (etiqueta), Archivo (texto).
2. As cores estão **soltas no código**: 3.585 hex em JS/JSX, 137 cores diferentes, 165 arquivos. Os tokens `aa.*` do Tailwind existem e têm **zero** uso.
3. Motion = `framer-motion` 12 (74 arquivos, 190 `<motion.*>`), mais CSS (`tailwindcss-animate`, keyframes próprios em `index.css`). Sem `LazyMotion`.
4. Regra de economia: `src/lib/liteMotion.js` (`LITE_MOTION`, `LOOP`, `loopAnim`) — loop decorativo não roda em celular, aparelho fraco, economia de dados ou "reduzir movimento".
5. Feedback central: `appToast.success("…salvo…")` → `saveFeedback()` → ✓ amarelo desenhado no centro (`FeedbackLayer`) + vibração. `confetti()` em momentos de dinheiro.
6. Números sobem em 0,6 s (`AnimatedStatValue`; cópia `CountUp` em `FinanceMonthHero`).
7. Deslizar linha: `SwipeRow` (Pendências = "Recebi ✓"; Despesas = "Excluir").
8. `MotionConfig reducedMotion="user"` só no `AppLayout` → login, cadastro, onboarding e `/fechamento` ficam fora.
9. Bugs de motion conhecidos: ✓ fora do centro, gaveta do trabalho entra de cima e some sem animar, puxador arrasta só ele.
10. Muitas barras animam `width`/`height` (custa layout); alguns loops infinitos escapam do `liteMotion`.
11. A "credencial" (furo do cordão, picote, faixa) está copiada à mão em 4+ lugares; não há componente `PassCard`.
12. Plano do conselho: `motionTokens.js`, `PassCard`, `layoutId` Início → trabalho, gaveta nova, indicador deslizante de aba. Nada disso existe ainda.

---

## 2. Ferramentas instaladas (e o que é usado de verdade)

| Pacote | Versão (`package.json`) | Usado? | Onde |
|---|---|---|---|
| `framer-motion` | ^12.4.7 | Sim, base de tudo | 74 arquivos; chunk próprio `vendor-motion` (`vite.config.js:90`), ~44 KB gz e carrega já no login (ata) |
| `tailwindcss-animate` | ^1.0.7 | Sim | classes `animate-in/out`, `fade-*`, `zoom-*`, `slide-*` dos componentes shadcn (dialog, sheet, popover, select, dropdown, tooltip) |
| `vaul` (gaveta) | ^1.1.2 | **Não** | instalado, nenhum import em `src/` |
| `embla-carousel-react` | ^8.5.2 | **Não** (nenhum import encontrado) | — |
| `driver.js` | ^1.3.1 | Sim | tour (`components/tour/AppTour.jsx` + `appTour.css`) |
| `recharts` | ^2.15.1 | **Não, na prática** | só em gráficos de `components/reports/` que nenhuma tela importa (ver §4.5). Os gráficos vivos (Dinheiro, Metas, Despesas) são `div`s com framer-motion/CSS |
| `sonner` | ^2.0.1 | Sim | `App.jsx:34` (`SonnerToaster` top-center, `unstyled`), cartões desenhados em `lib/appToast.jsx` |
| `lucide-react` | ^0.475 | Sim | ícones; `animate-spin` em `Loader2` aparece 80 vezes |
| `@fontsource/archivo`, `@fontsource/jetbrains-mono` | instalados | **Não** | fontes vêm do Google (`index.html:12`) |

Sem `canvas-confetti`, `auto-animate`, `use-gesture`, Lottie ou Rive. O confete é canvas próprio (`FeedbackLayer.jsx:8`).

---

## 3. Padrões visuais realmente usados

### 3.1 Cores

**Tokens declarados e não usados**
- `tailwind.config.js` → `colors.aa = { black #0a0a0a, card #161616, line #2a2a2a, yellow #ffd400, pink #ff2e88, muted #a8a8a8 }`. Busca por `bg-aa-*`, `text-aa-*`, `border-aa-*`: **0 usos**.
- Variáveis shadcn (`index.css:79-148`) ainda são as **cinzas padrão do shadcn** (light em `:root`, dark em `.dark`). `<html class="dark">` está fixo em `index.html:2`. Elas pintam `bg-card`, `bg-popover`, `ring`, `border` etc. — não apontam para o All Access.
- Variáveis próprias: `--bp-primary #ffd400`, `--bp-accent #ff2e88`, `--bp-person #8b5cf6` (`index.css:318-323`); `AppLayout.jsx:112-117` regrava `--bp-primary/--bp-accent/--bp-glow/--bp-muted` a partir de `getCategoryConfig()`.
- `lib/categoryConfig.js:190-203`: **toda** categoria (luz, som, vídeo…) recebe `primaryHex #ffd400` e `accentHex #ff2e88`. A cor antiga da área continua em `categoryHex` / `categoryAccentHex` (serve para a "faixa com a cor da área" decidida pelo Guih).

**O que o código usa de fato (hex mais frequentes em JS/JSX)**

| Hex | Vezes | Papel real |
|---|---|---|
| `#ffd400` | 713 | amarelo credencial (ativo, destaque, botão principal) |
| `#a8a8a8` | 418 | texto secundário |
| `#ff2e88` | 284 | rosa: a receber, alerta, saída, excluir |
| `#0a0a0a` | 280 | fundo / texto sobre amarelo |
| `#2a2a2a` | 275 | borda |
| `#888888` | 264 | texto terciário |
| `#161616` | 202 | cartão |
| `#222222` | 133 | borda de cartão (`NeonGlass`) / fundo de botão |
| `#c8c8c8` | 123 | texto claro |
| `#333333` | 110 | borda de campo / tracejado |
| `#1f1f1f` | 107 | fundo de bloco |
| `#666666` | 103 | texto apagado (**contraste ruim**) |
| `#1a1a1a`, `#262626`, `#121212` | 40/35/11 | variações de fundo (skeleton, gavetas) |
| restos do visual antigo | ~150 | `#f59e0b`, `#10b981`, `#34d399`, `#60a5fa`, `#1e293b`, `#a64aff`, `#00d9ff`, `#39ff14`, `#eab308`… |

- Quase-pretos convivendo: `#050609` (body, `index.css:168`, e tela de abertura), `#030712` (tela "configuração faltando" em `App.jsx:11`), `#0a0a0a`, `#0f0f0f` (Roadie), `#121212` (dialog/gaveta), `#161616`, `#1a1a1a`, `#1c1c1c` (botões do "Mais")… a ata contou 10.
- Constantes locais de cor: poucas (`Y`/`PINK` em `ProximoShow.jsx:21`, `AA_YELLOW`/`AA_MUTED` em `AppLayout.jsx:21`, `DEFAULT_PRIMARY` em `StepIndicator.jsx:1`). A maior parte é **hex direto na classe** (`text-[#a8a8a8]`) ou no `style`. (A ata fala em "cada tela tem sua constante"; no código atual o padrão dominante é hex inline.)
- **Gambiarra de contraste** (`index.css:301-315`): seletor por `style*="background: rgb(255, 212, 0)"` força texto preto sobre amarelo. Só funciona se o amarelo vier por `style` inline.
- Cartões de toast usam `#EAB308` no botão de ação (`appToast.jsx:139`) — amarelo antigo, não o `#ffd400`.

**Classes de tema prontas (`index.css`)**: `.bp-chip-active`, `.bp-chip-badge-active`, `.bp-view-active` (amarelo cheio + texto preto), `.bp-today-surface(-soft)`, `.bp-text-primary`, `.bp-hover-primary`, `.bp-surface-primary`, `.bp-focus-input`, `.bp-focus-ring`, `.bp-focus-scope`, família `.bp-person-*` (roxo de "Pessoa" nos clientes), `.bp-modal-scroll`, `.pb-safe/.pt-safe/.mb-safe`.

### 3.2 Fontes

- Carregadas do Google em `index.html:12`: **Anton**, **Space Mono** 400/700, **Archivo** 400/600/700/800, **JetBrains Mono** 400/500/600/700 (4 famílias, 11 pesos, bloqueiam o desenho segundo a ata).
- Tailwind: `font-poster` = Anton (127 usos), `font-tag` = Space Mono (254 usos). Body = Archivo (`index.css:167`).
- `.font-mono` foi redefinida para **JetBrains Mono** (`index.css:176`) — 14 usos restantes. A auditoria de 21/10 diz "font-mono → Space Mono", mas a regra CSS ainda aponta JetBrains (divergência).
- `components/reports/financeExplorer.css` (aba Dinheiro) usa `Impact` como fonte de título e uma família `Jet` que **não existe** (cai no monospace do sistema). Ou seja, o Dinheiro não usa Anton/Space Mono de verdade (a confirmar visualmente).
- Pesos: `font-extrabold` 139, `font-black` 26 (resto do visual antigo).
- `.font-poster.truncate` ganha `line-height: 1.2` para não cortar acento (`index.css:415`).

### 3.3 Cantos

| Classe | Usos | Equivale |
|---|---|---|
| `rounded-full` | 319 | pílulas, botões, chips, bolinhas |
| `rounded-lg` | 197 | 8 px (via `--radius 0.5rem`) — legado |
| `rounded-xl` | 138 | 12 px |
| `rounded-2xl` | 97 | 16 px (`NeonGlass`, credencial do Início) |
| `rounded-[12px]` / `[14px]` / `[10px]` / `[18px]` / `[24px]` | 43 / 27 / 20 / 7 / 3 | campos (12), selects e toasts (14), credencial de Metas e Perfil (18), dialog/gaveta (24) |
| `rounded-md` / `rounded-sm` / `rounded-3xl` | 21 / 29 / 4 | — |

Decisão do conselho: **18 (passe) / 12 (cartão) / pílula**. Hoje convivem 8, 10, 12, 14, 16, 18, 20, 24, 26, 28 px.

### 3.4 Tamanho de texto e contraste medido

- `text-[9px]`/`text-[10px]`: **274**; `text-[11px]`: 218; `text-xs`: 464. Etiquetas Space Mono de 10–11 px com `tracking` largo são o padrão da "credencial".
- Contraste (calculado nesta data, WCAG):

| Texto | sobre `#0a0a0a` | sobre `#161616` |
|---|---|---|
| `#444` | 2,0 | 1,9 |
| `#555` | 2,7 | 2,4 |
| `#666` | 3,4 | 3,2 |
| `#888` | 5,6 | 5,1 |
| `#a8a8a8` | 8,3 | 7,6 |

- Preto sobre amarelo 13,8 ✓; preto sobre rosa 5,7 ✓; **branco sobre rosa 3,5 ✗** (11 lugares com `text-white` + `#ff2e88`, entre eles o rótulo "Excluir" do `SwipeRow` e o número de urgentes do `RoadieDock`).
- 115 textos em `#444/#555/#666` (ata).

### 3.5 Superfícies e bordas

- Cartão padrão: `bg-[#161616] border border-[#222] rounded-2xl` (`NeonGlass`). Variante tracejada para vazio: `border-2 border-dashed border-[#333] bg-[#121212]`.
- Dialog shadcn: `bg-[#121212] border-[#2a2a2a] border-t-2 border-t-[#ffd400] rounded-t-[24px] sm:rounded-[24px]` (`ui/dialog.jsx:45`).
- Gavetas (Mais, Roadie, ações): borda de cima amarela 2–3 px, `rounded-t-3xl`/`[24px]`.
- Sombras quase só em elementos amarelos (`0 6px 18px rgba(255,212,0,.25)` no ➕; `0 10px 40px` no ✓).
- `transition-all`: 56 usos (anima tudo, inclusive propriedades caras).

---

## 4. Inventário de componentes reutilizáveis

Formato das contagens: **instâncias JSX / arquivos que usam** (fora de `components/ui/`). Dead = nenhum import em `src/`.

### 4.1 Base shadcn (`src/components/ui/`) — já pintada de All Access

| Componente | Usos | Visual / animação | z-index |
|---|---|---|---|
| `Button` (`button.jsx`) | 132 / 31 | pílula, `font-extrabold`; variantes: default amarelo+preto, destructive rosa+preto, outline `#444`, secondary `#222`, ghost, link amarelo; `active:scale-[0.98]`, foco `ring-[#ffd400]` | — |
| `Input` | 60 / 17 | `h-12 rounded-[12px] border-[#333] bg-[#0a0a0a]` | — |
| `Label` | 63 / 11 | — | — |
| `Skeleton` | 155 / 19 | degradê `#1a1a1a→#262626`, `animate-shimmer` 2,2 s infinito | — |
| `Dialog` / `DialogContent` | 16 / 15 | fade + zoom 95 + slide 48 %, 200 ms (`tailwindcss-animate`); **não respeita "menos movimento"** | 100 / 101 |
| `AlertDialog` | 2 | igual ao Dialog | 100 / 101 |
| `Sheet` | 2 | slide 500 ms abrir / 300 ms fechar; `bottom` com borda amarela | 100 / 101 |
| `ScrollArea` (prop `fill`) | 12 / 12 | `fill` = `flex-1` para rolar dentro de modal flex | — |
| `Card` | 34 / 10 | ainda usa `bg-card` (cinza shadcn) | — |
| `Badge` | 10 / 6 | ainda shadcn cru (`rounded-md`, `bg-primary`) | — |
| `Tabs` | 3 | `TabsTrigger` recebe classe de pílula amarela por fora (ex.: `EventDetailModal.jsx:1256`) | — |
| `Select` / `Popover` | 5 / 2 | `rounded-[14px] bg-[#161616]` | 110 |
| `DropdownMenu` | 4 | fade+zoom | 150 |
| `Tooltip` | 0 (morto) | — | 200 |
| `Switch` | 1 | trilho amarelo, foco amarelo | — |
| `Avatar`, `Separator`, `Textarea`, `Command`, `ColorGridPicker`, `overflowText` (`Ellipsis` 12, `ClampedText` 4) | — | — | — |
| Mortos: `checkbox`, `progress`, `radio-group`, `slider`, `sonner` (wrapper), `table`, `tooltip` | 0 | — | — |

### 4.2 Componentes próprios de layout e feedback (vivos)

| Componente | Arquivo | O que faz | Usos |
|---|---|---|---|
| `AppLayout` | `layout/AppLayout.jsx` | casca do app: `MotionConfig`, `main[data-app-scroll]`, barra de baixo (Início · Agenda · ➕ · Dinheiro · Mais), gaveta "Mais" | rota `/` |
| `AppTopBar` | `layout/AppTopBar.jsx` | barra fixa do topo (busca, sino, perfil) com `whileTap 0.9` | 1 |
| `FeedbackLayer` | `layout/FeedbackLayer.jsx` | ✓ animado + confete em canvas; escuta o evento `bp:feedback` | 1 (AppLayout) |
| `PullToRefreshIndicator` | `layout/PullToRefreshIndicator.jsx` | anel de progresso ao puxar | 8 telas (Início, Agenda, Dinheiro, Metas, Clientes, Despesas, Perfil, Admin) |
| `SwipeRow` | `layout/SwipeRow.jsx` | linha que desliza; limiar 90 px; mola de volta 500/40; arrastar desligado com "reduzir movimento" | 2 (Pendências, Despesas) |
| `EmptyState` | `layout/EmptyState.jsx` | tela vazia com **crachá que cai** (fita rosa + "ALL ACCESS" + código de barras) | 6 / 5 (Agenda, Clientes, ficha, Despesas, Dinheiro) |
| `ConfirmDialog` | `layout/ConfirmDialog.jsx` | confirmação padrão (AlertDialog) | 14 / 12 |
| `LoadErrorBanner` | `layout/LoadErrorBanner.jsx` | "não carregou, tentar de novo" | 3 (Início, Metas, Mapa) |
| `OfflineBanner`, `SlowLoadingHint`, `IconUpdateNotice`, `RouteSkeleton`, `LoadingSpinner`, `GlobalSearch` | `layout/` | avisos e carregamento | 1–2 cada |
| `EventHeading` | `events/EventHeading.jsx` | título empresa + evento (regra `getEventDisplay`) | 18 / 14 (vários em arquivos mortos) |
| `CompanyAvatar` | `clients/CompanyAvatar.jsx` | logo/inicial da empresa | 5 / 2 |
| `RoadieAvatar` | `roadie/RoadieAvatar.jsx` | rosto do Roadie (SVG credencial com "R") | 5 / 4 |
| `RoadieDock` | `roadie/RoadieDock.jsx` | botão flutuante + gaveta de cartões | 1 (AppLayout) |
| `FloatingTimer` | `timer/FloatingTimer.jsx` | pílula do cronômetro ao vivo | 1 |
| `AnimatedStatValue` | `home/AnimatedStatValue.jsx` | número que sobe em 0,6 s | vivo só em `EventForm` ("Vai render"); o outro uso é `QuickStats` (morto) |
| `StatValuePulse` | `home/StatValuePulse.jsx` | pulso de escala + brilho quando o valor muda | vivo só em Metas |
| `DayChoicePicker`, `PontoFields` | `hours/` | escolha de regime (cheia/meia/dobra) e entrada/saída | 2 cada |
| `NeonGlass` | `design/NeonGlass.jsx` | cartão `#161616` | vivo em `CalendarTodayStrip` e `AppHelp` (outros 3 usos em arquivos mortos) |
| `NeonPageShell` | `design/NeonPageShell.jsx` | fundo preto da página | 3 (Ajuda, Admin×2) |
| `AllAccessAuth` (`AuthScreen`, feixe, letreiro) | `auth/AllAccessAuth.jsx` | moldura de login/cadastro | 3 |

### 4.3 A "credencial" — onde aparece (sem componente único)

| Onde | Arquivo:linha | Elementos |
|---|---|---|
| Início › Próximo show | `home/ProximoShow.jsx:159-191` | cartão amarelo `rounded-2xl`, furo do cordão (`:169`), etiqueta Space Mono, título Anton 34 px, picote tracejado (`:184`), serrilha `repeating-linear-gradient` (`:190`) |
| Gaveta do trabalho (cabeçalho) | `calendar/EventDetailModal.jsx:~1198-1213` | faixa amarela, Anton 30 px, selos pretos, serrilha amarela/preta |
| Metas › tier atual | `pages/Goals.jsx:525-531` | cartão amarelo `rounded-[18px]`, furo |
| Perfil › crew pass | `pages/ProfileSimple.jsx:366-368` | cartão amarelo `rounded-[18px]`, furo, foto |
| Tela vazia | `layout/EmptyState.jsx:31-41` | fita rosa + crachá claro + faixa ALL ACCESS + código de barras fixo |
| Fechamento público | `pages/PublicClosingPage.jsx:285` | serrilha amarela/preta |
| Roadie | `roadie/RoadieAvatar.jsx` | crachá em SVG |
| Abertura | `index.html` `#bp-boot` | logo "credencial horizontal" balançando |

Faltam (planejados pelo conselho): componente `PassCard` (hero / stub / fullscreen), código de barras gerado pelo id, selo que brilha ao toque, faixa de função com cor da área, tela "Mostrar credencial" (fundo branco, foto, zoom, Wake Lock). Nada disso existe no código hoje (busca por `credential_path`, `wakeLock`: 0).

### 4.4 Bibliotecas de motion e feedback (`src/lib/`)

| Arquivo | O que exporta | Regra |
|---|---|---|
| `liteMotion.js` | `LITE_MOTION` (true se reduzir movimento, tela ≤ 767 px, `saveData` ou ≤ 4 núcleos), `LOOP` (0 ou Infinity), `loopAnim(anim)` (undefined no modo leve) | **Toda animação decorativa em loop passa por aqui.** Atenção: tela ≤ 767 px já liga o modo leve → no celular nenhum loop decorativo roda |
| `haptics.js` | `haptics.light/medium/success/error/confirm` via `navigator.vibrate` | iPhone (Safari) não tem a API de vibração → só Android vibra (limite da plataforma) |
| `celebrate.js` | `saveFeedback()`, `confetti()` (vibra `success` + evento), `isSaveMessage(title)` (regex de palavras "salv/registrad/criad/…") | quem desenha é `FeedbackLayer` |
| `appToast.jsx` | `appToast.success/error/info/warning/loading/action/promise` | `success` vibra e, se a frase for de gravação, mostra o ✓; `error` vibra 3 pulsos; cartão `bp-toast-in` 220 ms |
| `useAppScrollLock.js` | trava o `main` com contador em `body[data-scroll-lock]` | para overlays próprios |
| `usePullToRefresh.js` | puxar para atualizar | vibra `light` no limiar e `success` ao terminar |
| `useStatusToggle.js` | confirmar trabalho | vibra `confirm` |

Uso de vibração: `haptics.*` em 6 arquivos vivos (AppLayout, usePullToRefresh, useStatusToggle, celebrate, appToast, Pendências) + `navigator.vibrate(15)` direto no `SwipeRow`. `confetti()` em 3 lugares: `PaymentConfirmModal.jsx:88` (confirmar recebimento), `RoadieActionCard.jsx:48` (baixa pelo Roadie), `Pendencias.jsx:111` (baixa / tudo resolvido).

### 4.5 Código morto visual (não aparece no app)

Sem nenhum import (busca ampla, inclui `import()` lazy):
- `design/`: `NeonSectionFrame`, `NeonLevelBars` (cortado pelo conselho), `LightingBeams`.
- `auth/`: `SpotlightRays`, `StageBackdrop`, `FloatingEquipment`. `brand/BackstageLogo`.
- `home/`: `AReceber`, `AlertasBastidao`, `FloatingActions`, `ForecastWidget`, `QuickStats`.
- `calendar/BackstageCalendarGrid`, `clients/ClientDetailModal`, `ClientInsightsModal`, `ClientInteractionLog`, `mobile/ClientActionSheet`, `ai/QuickActions`, `hooks/useMediaQuery`.
- `reports/` (19): ActivityHeatmap, CacheEvolutionChart, CashflowForecast, CategoryBreakdown, ClientDetailedTable, ExpenseAnalysis, ExportManager, FinancialSummary, HoursOriginChart, MonthlyTrend, ReceivablesAging, ReportEventList, ReportsChart, SeasonalityChart, SmartInsights, TopClients, WeekdayBreakdown, WorkAnalytics, YearOverYear.
- `BrazilVisitedMap` **é vivo** (lazy em `Mapa.jsx:15`).

Antes de apagar qualquer um, repetir a busca: `grep -rlE "['\"][^'\"]*/NOME(\.jsx)?['\"]" src`.

Consequência para motion: boa parte dos "190 motion.*" e dos loops (`AReceber`, `FloatingActions`, `QuickStats`, `LightingBeams`, `SpotlightRays`) **não roda**. Ao medir ou refatorar, ignore esses arquivos.

---

## 5. Animações existentes, tela por tela

Legenda: **Lib** FM = framer-motion, CSS = keyframes/Tailwind, TA = tailwindcss-animate. **Reduz?** = respeita "reduzir movimento" (✓ sim / ✗ não / ~ parcial: o `MotionConfig reducedMotion="user"` do AppLayout corta transform/layout do FM dentro do app, mas mantém opacidade e cor).

### 5.1 Global (vale em todas as telas)

| Elemento | O que mexe | Lib | Duração / mola | Reduz? |
|---|---|---|---|---|
| Abertura (`index.html #bp-boot`) | logo-credencial balança ±5° + barra de carregamento correndo | CSS | 2,4 s e 1,1 s, infinito até o React montar | ✓ (`@media reduce`) |
| `MotionConfig` (`AppLayout.jsx:129`) | padrão de toda animação FM sem `transition` própria | FM | 0,22 s easeOut | define o "~" |
| Barra de baixo | ícone `active:scale-90`; traço amarelo 3 px aparece/some (sem deslizar); vibração leve ao trocar | CSS | instantâneo | ✓ (sem movimento real) |
| Botão ➕ | `active:scale-90` | CSS | `transition-transform` padrão (150 ms) | ✓ |
| Gaveta "Mais" (`AppLayout.jsx:208-262`) | fundo escurece (opacidade) + painel sobe `y 100%→0` | FM | mola 340/32 | ~ |
| ✓ de salvar (`FeedbackLayer.jsx:81-103`) | círculo amarelo 80 px: `scale .6→1`, mola 420/22; traço do ✓ desenha (`pathLength`) 350 ms com 80 ms de atraso; some em 950 ms | FM | ~1 s total | ✓ (só opacidade) |
| Confete (`FeedbackLayer.jsx:8-50`) | 70 retângulos amarelo/rosa/branco, gravidade, canvas | rAF próprio | 1,3 s | ✓ (não dispara) |
| Toasts (`appToast.jsx`) | entra de cima `y -12, scale .96` | CSS `bp-toast-in` | 220 ms, curva com leve ultrapasse | ✓ |
| Ícone de carregando do toast | `animate-spin` | CSS | infinito | ✓ |
| `RoadieDock` botão | entra `scale 0→1`; toque `0.92` | FM | padrão 0,22 s | ~ |
| `RoadieDock` gaveta | sobe `y 100%→0`; arrastar para baixo > 100 px fecha | FM | mola 320/32 | ~ |
| `FloatingTimer` | pílula sobe `y 80→0`; bolinha rosa pulsando | FM + CSS | mola 300/20; pulse só fora do modo leve | ~ |
| `OfflineBanner` | desce `y -8→0` | FM | 0,22 s | ~ |
| `PullToRefreshIndicator` | aparece `y -16, scale .85` (mola 380/28); seta gira até 180° (mola 280/18); anel desenha em loop enquanto atualiza | FM | anel 0,8 s infinito | ~ (loop não usa `LOOP`) |
| `GlobalSearch` | fundo 150 ms; painel desce `y -20` (mola 400/30); resultados fade 50 ms depois | FM | — | ~ |
| `Skeleton` | brilho correndo | CSS `animate-shimmer` | 2,2 s infinito | **✗** (não está na lista do `@media reduce`) |
| Dialogs/Sheets shadcn | fade + zoom 95 + slide | TA | 200 ms (sheet 500/300) | **✗** |
| Tour (`driver.js`) | destaque do passo | CSS do driver | — | (a confirmar) |

**Troca de página: sem animação de propósito.** O `AnimatePresence` entre rotas foi removido (AGENT_LOG "Perf mobile") e o conselho mantém "não animar troca de página".

### 5.2 Login, cadastro, recuperar senha (fora do `AppLayout`)

| Elemento | Arquivo | O que mexe | Lib | Duração | Reduz? |
|---|---|---|---|---|---|
| Feixe de luz | `auth/AllAccessAuth.jsx:28` | gira −18°↔18° | CSS `aa-beam-sweep` | 5 s infinito | ✓ + só fora do modo leve |
| Letreiro amarelo | `AllAccessAuth.jsx:54` | texto correndo | CSS `aa-marquee` | 24 s infinito | ✓ + só fora do modo leve |
| Botões sociais | `SocialLoginButtons.jsx:57` | fade `y 8` | FM | 0,3 s (padrão FM) | ✗ (sem `MotionConfig`) |
| Spinner de espera | `LoginNew.jsx:77`, `SignupNew.jsx:46` | `animate-spin` | CSS | — | ✓ |

### 5.3 Onboarding (`pages/Onboarding.jsx`, fora do `AppLayout`)

- Herói entra `y 30→0` em **0,8 s** (`:132`) — acima do teto de 400 ms do plano.
- Passos trocam com `x 20→0 / 0→−20` (`AnimatePresence`, `:175`, `:244`, `:275`).
- Ícone flutuando `y 0→−10→0` 2 s em loop com `loopAnim`/`LOOP` (`:426`).
- Sem `MotionConfig` → transforms não respeitam "reduzir movimento" (o loop sim, via `liteMotion`).

### 5.4 Início (`pages/Home.jsx` + `components/home/`)

| Elemento | Arquivo:linha | O que mexe | Lib | Duração | Reduz? |
|---|---|---|---|---|---|
| Relógio ao vivo | `LiveClockBar.jsx:9` | fade; ponto amarelo `animate-pulse` quando ao vivo | FM + CSS | 0,22 s; pulse infinito | ~ / ✓ |
| Escala do dia (Roadie) | `EscalaDoDia.jsx:22` | fade `y 8` | FM | 0,22 s | ~ |
| Faixa rosa de pendências | `PendenciasBanner.jsx:25-30` | fade `y −6`; **anel `animate-ping` infinito** atrás do número | FM + CSS | ping 1 s infinito | **✗** (`animate-ping` não está no `@media reduce`) |
| Credencial do próximo show | `ProximoShow.jsx:159` | fade `y 16`; toque `active:scale-[.99]`; ponto rosa `animate-pulse` se ao vivo | FM + CSS | 0,22 s | ~ |
| CHEGUEI / BATER SAÍDA | `ModoPalcoActions.jsx:153-182` | toque `whileTap .97`; troca seca de botão; contador "em cena" atualiza a cada segundo | FM | — | ~ |
| Pipeline do dinheiro | `PipelineFinanceiro.jsx` | só `active:scale-95` | CSS | — | ✓ |
| Barra da meta do mês | `MetaMensalBar.jsx:16-18` | **anima `width` 0→%** | FM | 0,8 s | ~ (width não é transform; FM reduz? a confirmar) |
| Troféu da meta batida | `MetaMensalBar.jsx:95` | balança ±10° a cada 3 s, só fora do modo leve | FM | 0,6 s, `LOOP` | ✓ |
| Próximos eventos (lista) | `ProximosEventos.jsx:178-181` | cada item `x −20→0`, atraso `min(i,10)*0.04` | FM | 0,22 s | ~ |
| ~~Resumo do mês~~ | `HomeMonthSummary.jsx` (removido em 06/12/2026) | — | — | — | — |

Não existe hoje: credencial "puxada do cordão", `layoutId` da credencial para a gaveta, número subindo no Início (o `AnimatedStatValue` do Início ficou no `QuickStats` morto).

### 5.5 Agenda (`pages/Calendar.jsx` 1.884 linhas + `components/calendar/`)

| Elemento | Arquivo:linha | O que mexe | Lib | Duração | Reduz? |
|---|---|---|---|---|---|
| Página | `Calendar.jsx:950` | fade | FM | 0,22 s | ✓ |
| Grade do mês (vista `grid`, `AllAccessCalendar`) | — | **troca de mês sem animação** | — | — | — |
| Deslizar o dedo na grade/semana | `Calendar.jsx:393-416` | muda mês/semana se `|dx| ≥ 50 px` e horizontal; **sem acompanhar o dedo** | eventos de toque | — | — |
| Painel do dia selecionado | `AllAccessCalendar.jsx:240-246` | `x 24→0`, sai `x −24` (`popLayout`); sempre da direita, mesmo voltando no tempo | FM | 0,22 s | ✓ (`useReducedMotion` → só opacidade) |
| Faixa "Hoje" | `CalendarTodayStrip.jsx:43,64` | fade `y 8` | FM | 0,22 s | ~ |
| Barra de evento contínuo | `ContinuousEventBar.jsx:77-87` | `scaleX .9→1`; toque `.97` | FM | 0,22 s | ~ |
| Ações rápidas do dia | `DayQuickActions.jsx:62` | `y 10→0`, sai `y −10` | FM | 0,2 s | ~ |
| Alertas (local GPS) | `AlertsPanel.jsx:349` | **altura 0→auto** + `y −10` | FM | 0,3 s | ~ |
| Vista "Próximos" | `Calendar.jsx:1314-1365` | vazio com fade `y 8`; itens `y 6`, atraso `min(i,10)*0.04`, toque `.985` | FM | 0,22 s | ~ |
| Vista Kanban | `Calendar.jsx:1424` | fade `y 8` | FM | — | ~ |
| Janela "vários eventos no dia" | `Calendar.jsx:1718-1726` | fundo fade + caixa `scale .9→1` | FM | 0,22 s | ~ |
| Checklist de palco | `EventChecklist.jsx:141-273` | abre/fecha por **altura**; itens `x −8/+8` | FM | 0,2 s | ~ |
| Modelos de trabalho | `EventTemplatesManager.jsx:108,134` | itens com atraso `i*0.04` (sem teto) | FM | 0,2 s | ~ |

Vistas: `grid`, `week`, `list`, `upcoming`, `kanban` (salvas em `localStorage['backstage:calendar-view-mode']`). O plano do Conselho #4 quer reduzir para 3.

### 5.6 Gaveta do trabalho (`calendar/EventDetailModal.jsx`, 2.067 linhas)

- É um `Dialog` shadcn com `open={true}` sempre; o pai (Agenda, Início, Dinheiro…) monta/desmonta.
- Celular: classes `max-sm:top-auto max-sm:bottom-0 … max-sm:data-[state=open]:slide-in-from-top-[100%]` (`:1177`) → painel ancorado embaixo mas **entra vindo de cima** (bug da ata).
- Ao fechar, o pai remove o componente; como a raiz não é `motion`, o `AnimatePresence` da Agenda não consegue segurar a saída → **some sem animar**.
- Puxador (`:1178-1188`, `data-testid="gaveta-puxador"`): `motion.div drag="y"` com `dragConstraints {top:0,bottom:0}` e elástico 0,6; fecha se arrastar > 90 px ou velocidade > 600. Só o puxador (24 px de altura) se mexe, o painel fica parado.
- Abas Resumo / Horas / Dinheiro: pílula amarela troca seco (sem indicador deslizante); conteúdo `data-[state=inactive]:hidden` (sem crossfade).
- `LifecycleBar` (agendado → horas → realizado → pago): sem animação própria (a confirmar).
- Rolagem interna: `ScrollArea fill`.

### 5.7 Dinheiro (`pages/Reports.jsx` + `reports/AllAccessDinheiro.jsx` + `financeExplorer.css`)

| Elemento | Arquivo:linha | O que mexe | Lib | Duração | Reduz? |
|---|---|---|---|---|---|
| Página | `Reports.jsx:222` | fade `y 10` | FM | 0,3 s | ~ |
| Ingresso amarelo do mês | `FinanceMonthHero.jsx:42-44` | fade `y 12`, toque `.985` | FM | 0,22 s | ~ |
| Número "Entrou no mês" | `FinanceMonthHero.jsx:6-20` (`CountUp`) | sobe até o valor | FM `animate()` | 0,6 s, curva `[.16,1,.3,1]` | ✓ |
| Barras dos últimos 6 meses | `FinanceMonthHero.jsx:64-66` | **altura 0→%**, atraso `.15 + i*.05` | FM | 0,5 s | ~ |
| Cartões A receber / Faturamento / Despesas | `FinanceMonthHero.jsx:90-93` | fade `y 10`, atraso `.08 + i*.06`, toque `.97` | FM | 0,22 s | ~ |
| Comparações (duelo) | `financeExplorer.css:65-73` | barra cresce `scaleY 0→1` | CSS `fmGrow` | 0,7 s | ✓ |
| Barras por empresa / `.fm-grow-x` | `financeExplorer.css:77,87` | `transition: width` | CSS | 0,6–0,7 s | ✓ (`transition:none` no `@media reduce`) |
| Anel do MEI (Fiscal) | `.fm-ring-fill` | `stroke-dashoffset` | CSS | 1 s | ✓ |
| Botões | `.finance-explorer button` | `transform/background` 150 ms; cartão sobe 1 px no hover | CSS | — | ✓ |
| Confirmar recebimento | `PaymentConfirmModal.jsx:88` | **confete** + vibração + ✓ | canvas | 1,3 s | ✓ |

### 5.8 Pendências (`pages/Pendencias.jsx`)

- Total some com "pop" `scale 1.3→1` a cada mudança (`:142`).
- Barra "X de Y resolvidos" anima **width** com mola 120 (`:151`).
- Tudo resolvido: ícone `scale 0→1` mola 260/14 (`:194`).
- Itens: `layout` + entram `y 8`; ao resolver **saem para a direita** `x 60` em 0,25 s (`:208-209`).
- `SwipeRow` para a direita = "Recebi ✓" (só na aba A receber, com valores visíveis).
- Botão fixo "Dar baixa (N) · R$ X" sobe `y 100→0` mola 320/30 (`:274`), `z-[35]`.
- Baixa: `haptics.success()` + `confetti()` (aba receber ou tudo resolvido).
- Carregando: 3 blocos `animate-pulse`.

### 5.9 Metas (`pages/Goals.jsx`, 1.316 linhas, 21 `motion.*` — a tela mais animada)

| Elemento | Linha | O que mexe | Duração | Reduz? |
|---|---|---|---|---|
| Conquista desbloqueada (`BadgeCelebration`) | 64-130 | fundo + selo `scale .4→1, rotate −12→0` mola 260/18; 12 partículas radiais (1,2 s); ícone pulsa `LOOP`; fecha sozinho em 4 s | — | ~ / loop ✓ |
| Anel de progresso | 159-161 | `strokeDashoffset` | 1,2 s | ~ |
| Cartão de conquista | 186-188, 214-216 | fade/scale .9; barra **width** 1 s | — | ~ |
| Credencial do tier | 525-551 | fade `y 20`; barra de nível **width** 1 s | — | ~ |
| Troca de abas | 593-600 | `x 20→0 / 0→−20` | 0,22 s | ~ |
| Blocos que abrem | 627-629 | **altura** 0→auto | 0,22 s | ~ |
| Histórico | 883-886 | itens `x −10`, atraso `i*0.05` **sem teto** | — | ~ |
| Gráfico 12 meses | 1049-1051 | barras **altura**, atraso `i*0.03` | 0,6 s | ~ |
| Valor que muda | `StatValuePulse` | `scale 1→1.04→1` + brilho no texto | 0,45–0,6 s | ~ |
| MEI (`MeiDashboard.jsx:170,210`) | — | anel 1,2 s; barra width 1 s | — | ~ |

### 5.10 Despesas (`pages/Expenses.jsx` + `expenses/AllAccessDespesas.jsx`)

- Barras de 6 meses: **altura** 0→%, atraso `i*0.04`, 0,5 s (`AllAccessDespesas.jsx:257`).
- Linha de despesa: `SwipeRow` para a esquerda = "Excluir" (rosa, texto branco 3,5:1) (`:370`).
- O antigo `MonthGroup` recolhível não existe mais no código.
- Excluir também existe fora do gesto: botão "Excluir despesa" dentro do formulário (`ExpenseForm.jsx:552-558`) com `ConfirmDialog` em `Expenses.jsx:66-73`.
- Formulário (`ExpenseForm`): Dialog shadcn, sem motion próprio.

### 5.11 Clientes, ficha do cliente

- `Clients.jsx:290`: só fade da página. (O RELATORIO fala em "stagger nos cards de Clientes" — não existe mais no código; divergência.)
- `ClientDetail.jsx`: nenhuma animação.
- `ClientForm` (4 `motion`) e `CompanySearchInput` (9 `motion`, 3 abas Pesquisar / CNPJ / NF-e): entradas e trocas com `AnimatePresence` (fade/altura).

### 5.12 Perfil (`pages/ProfileSimple.jsx`)

- Seções recolhíveis: **altura** 0→auto + opacidade, 0,22 s (`:60-62`).
- Crew pass amarelo sem animação.
- `InstallPwaCard`: entra e sai com `AnimatePresence`, botões `whileTap .92`.

### 5.13 Mapa (`pages/Mapa.jsx` + `reports/BrazilVisitedMap.jsx`, lazy)

- Pino da cidade mais recente/focada: anel pulsando animando o **atributo `r`** do SVG, `repeat: Infinity` (`:532`) — **não passa pelo `liteMotion`**.
- Pino ativo cresce `r × 1.4` mola 400/20 (`:550`); `drop-shadow` em todos os pinos (filtro caro).
- Painel de informação: fade 0,15–0,2 s.

### 5.14 Roadie (`pages/AI_Mentor.jsx` em `/roadie`)

- "Digitando": 3 pontos `opacity .25→1` + `scale .85→1.1`, `repeat: Infinity`, atraso 0,2 s entre eles (`:60`) — só enquanto espera a resposta.
- Mensagens entram `y 8` 0,2 s (`:438`); cabeçalho `y −8`; sugestões `y 20`.
- Microfone: `animate-pulse` enquanto escuta.
- `RoadieActionCard`: abre por **altura**; "Confirmar" com spinner; baixa dispara confete.

### 5.15 Ajuda, Admin, Privacidade, Termos, `/fechamento`

- Ajuda: acordeão com seta girando 180° e altura 0→auto (0,2–0,22 s).
- Privacidade / Termos / Admin: só fade de entrada.
- `/fechamento` (página que o **cliente** abre): nenhuma animação, serrilha amarela estática. Fora do `MotionConfig`.

---

## 6. Scroll e z-index

### 6.1 Regras oficiais (CLAUDE.md, AGENTS.md, RELATORIO_VIDA_APP.md)

- Quem rola é o `<main data-app-scroll>` do `AppLayout` (`AppLayout.jsx:139-148`), **não o body** (`body` e `#root` têm `overflow: hidden`, `index.css:165-174`).
- Modal Radix aberto (`[role=dialog][data-state=open]` ou `alertdialog`) **ou** `body[data-scroll-lock]` → o `main` trava por CSS (`index.css:222-228`).
- Overlay próprio (gaveta em framer-motion) → `useAppScrollLock(isOpen)`.
- Corpo rolável dentro de modal flex → `.bp-modal-scroll` ou `<ScrollArea fill>`. `DialogContent` precisa de **altura explícita** (`h-[95dvh]`), senão o `flex-1` não rola (bug repetido: EventForm sessão 21, ExpenseForm 24/11).
- Ao trocar de rota: `main.scrollTop = 0`, fecha o "Mais" e remove `data-scroll-lock` à força (`AppLayout.jsx:98-110`). Na primeira abertura **não** rola (custava ~0,6 s).
- `useUnstickBody()` destrava a tela se uma janela fechar e deixar o app sem toque.
- `[data-app-scroll]` tem `overflow-x: clip`; `main` tem `overscroll-contain touch-pan-y`.
- Páginas fora do AppLayout (login, cadastro, termos, privacidade) usam rolagem normal do documento (`min-h-screen`).

### 6.2 Camadas oficiais × o que o código tem

| Camada (oficial) | z | Encontrado no código |
|---|---|---|
| nav inferior | 30 | `AppLayout.jsx:159` ✓ |
| — | 35 | botão fixo "Dar baixa" das Pendências |
| — | 38 | botão do `RoadieDock` |
| notificações / FAB / topo | 40 | `AppTopBar`, `PullToRefreshIndicator` |
| — | **50** | `OfflineBanner.jsx:27` — **viola** a regra "nunca z-50" |
| — | 85 | `FloatingTimer` |
| gaveta "Mais" | 89 / 90 | fundo 89, painel 90 |
| gavetas móveis | 90 / 95 | `EventActionSheet`, `EventHoursSheet`, `NotesSheet`, `RoadieDock`, (`ClientActionSheet` morto) |
| Dialog / Sheet Radix | 100 / 101 | `ui/dialog`, `ui/sheet`, `ui/alert-dialog`; e overlays próprios em 100: conquista de Metas, folha de selo em Metas, "vários eventos" na Agenda, `FeedbackModal`, `LoadingSpinner` tela cheia |
| — | 106 | `ClientQuickCreateDialog` (dialog sobre dialog) |
| popover/select/local | 110 | `ui/popover`, `ui/select`, `LocationAutocomplete`; **`GlobalSearch` também 110** |
| dropdown | 150 | `ui/dropdown-menu` |
| tooltip | 200 | `ui/tooltip` (morto) |
| ✓ e confete | 210 | `FeedbackLayer` (acima de tudo, `pointer-events-none`) |
| toasts | "100+" | Sonner usa o z-index padrão dele (muito alto) (a confirmar) |

Regras práticas para qualquer animação nova:
- Gaveta nova → `z-[90]` fundo / `z-[95]` painel + `useAppScrollLock(open)` + `role="dialog"` + `aria-modal` + fechar com Esc.
- A gaveta "Mais" tem `role="dialog"` mas **não** usa `useAppScrollLock` nem `data-state="open"` → o fundo pode rolar com ela aberta (a confirmar no aparelho).
- Efeito por cima de tudo (✓, confete) → `pointer-events-none` e `aria-hidden`.

---

## 7. Acessibilidade atual (o que existe e o que falta)

**Movimento**
- `@media (prefers-reduced-motion: reduce)` em `index.css:230-242` desliga só `.animate-pulse`, `.animate-spin`, `.animate-bounce` e o `scroll-behavior`. **Não** desliga `animate-ping` (faixa de Pendências), `animate-shimmer` (todos os Skeletons) nem as animações `animate-in` dos dialogs.
- `bp-fade-in`, `bp-toast-in`, `aa-beam-sweep`, `aa-marquee`, abertura do `index.html` e `financeExplorer.css` têm o seu próprio `@media reduce` ✓.
- `useReducedMotion()` explícito em 5 componentes vivos: `AllAccessCalendar`, `AnimatedStatValue`, `FeedbackLayer`, `SwipeRow` (desliga o arrastar), `FinanceMonthHero` (+ `HoursOriginChart`, morto).
- `MotionConfig reducedMotion="user"` só no AppLayout. Fora dele: login, cadastro, onboarding, `/fechamento`, reset de senha.
- Loops infinitos que **não** passam por `liteMotion`: anel do Mapa, pontos "digitando" do Roadie, anel do pull-to-refresh (estes dois só enquanto carrega), `animate-ping` das Pendências, `animate-pulse` dos pontos "ao vivo".

**Foco**
- Global `* { outline-ring/50 }` (`index.css:155`) → contorno cinza a 50 %: quase invisível (ata).
- Foco amarelo existe onde foi colocado à mão: `Button`, `Switch`, botão fechar do Dialog (`focus-visible:ring-[#ffd400]`), `.bp-focus-ring` (13 usos), `.bp-focus-scope` (12 usos, ex.: gaveta do trabalho), `financeExplorer.css`.
- `Badge` e `Tabs` ainda usam `ring-ring` do shadcn.

**Nomes e papéis**
- `aria-label`: 167; `sr-only`: 11; `aria-hidden`: 42; `role="status"`: 13; `aria-live`: 2; `aria-modal`: 1.
- Overlays próprios com `role="dialog"`: 3 (Mais, Roadie, +1); Esc foi adicionado em 5 overlays em junho (S134).
- Ata: 11 botões só com ícone e sem nome.
- Barra de baixo tem `aria-label`, `aria-current="page"` e `aria-expanded` no "Mais" ✓.
- `SwipeRow`: a ação de deslizar **não tem alternativa por teclado/leitor** dentro do componente; depende de a tela oferecer botão equivalente (Pendências tem "Dar baixa"; Despesas tem "Excluir despesa" no formulário).

**Toque**
- Regra global `@media (pointer: coarse)`: todo `button`, `[role=button]`, `[role=tab]` ganha área de toque mínima de 44 px via `::before` invisível (`index.css:422-434`). Efeito colateral: força `position: relative` em botões que não são `.absolute/.fixed/.sticky`.
- Campos com fonte < 16 px viram 16 px no celular (evita zoom do iPhone, `index.css:396-402`).
- `touch-action: manipulation` e sem destaque azul no toque.

**Texto pequeno e contraste**: ver §3.4 (274 textos de 9–10 px; `#666` a 3,4:1; branco sobre rosa 3,5:1).

**Vibração**: só Android. No iPhone o feedback é só visual — toda celebração precisa funcionar **sem** a vibração.

---

## 8. Desempenho do motion

- Orçamento do plano (`PLANO_VIDA_E_ANIMACAO.md §3`): só `transform`/`opacity`; entradas 150–300 ms, nada acima de 400 ms; sem loop fora do logo e do carregamento; lista longa anima só os 8 primeiros; medir com `e2e/perf/startup.spec.js`; biblioteca nova só lazy e < 10 KB; tudo respeita "reduzir movimento".
- Orçamento do conselho (ata): JS inicial da "/" ≤ 300 KB gz (medido 356), LCP 4G ruim ≤ 3,0 s (medido 4,0 s na "/" e 5,2 s na Agenda), nenhuma tarefa > 200 ms, fontes ≤ 100 KB servidas pelo app.
- `vendor-motion` (~44 KB gz) entra já no login; sem `LazyMotion` + `m.*`. Trocar para `LazyMotion features={domAnimation}` é a maior economia disponível (feature `drag` e `layout` exigem `domMax`, carregado depois).
- **Animam propriedades de layout** (custam reflow; trocar por `scaleX/scaleY` com `transform-origin`):
  - `width`: `MetaMensalBar.jsx:16`, `Goals.jsx:214, 549`, `MeiDashboard.jsx:210`, `Pendencias.jsx:151`, `financeExplorer.css:77, 87`.
  - `height`: `FinanceMonthHero.jsx:64`, `AllAccessDespesas.jsx:257`, `Goals.jsx:1049`.
  - `height: auto` (acordeões): Perfil, Ajuda, Metas, `AlertsPanel`, `EventChecklist`, `RoadieActionCard`, `CompanySearchInput`.
  - atributo `r` de SVG + `drop-shadow`: Mapa.
- Atrasos sem teto (lista longa demora a aparecer): `Goals.jsx:885` (`i*0.05`), `Goals.jsx:1051` (`i*0.03`), `EventTemplatesManager.jsx:134` (`i*0.04`). Com teto (bom): `ProximosEventos`, Agenda "Próximos" (`min(i,10)*0.04`).
- Durações acima do teto de 400 ms fora de celebração: Onboarding 0,8 s; barras 0,5–1 s; anéis 1–1,2 s; `MetaMensalBar` 0,8 s.
- 24 classes `transition-*` brigando com motion no mesmo elemento (ata). Ex.: `ProximoShow.jsx:165` (`motion.button` + `transition-transform`).

---

## 9. O que já foi decidido (não rediscutir sem o Guih)

**Vocabulário de motion do conselho** (ata, futuro `src/lib/motionTokens.js`):
1. Credencial puxada do cordão: `y −24→0`, `rotate −3→0`, mola 260/20 — **1 vez por dia** ao abrir o Início (decisão do Guih).
2. Passe cresce do Início até o trabalho (`layoutId`) — "o" momento marcante.
3. CHEGUEI: toque com mola 500/30 + vibração; depois vira o contador. **Sem pulso em loop** (cortado).
4. Aba e filtro: indicador amarelo deslizando (`layoutId`) + crossfade 120 ms.
5. Salvou: ✓ desenhado em 350 ms (corrigir o centro).
6. Gaveta: entra por baixo (mola 340/32), sai em 180 ms, fecha ao arrastar > 90 px.
7. Lista: só na primeira vez, atraso `min(i,6)*0.03`.

**Onde não animar**: credencial na portaria ("Mostrar credencial"); troca de página; valores ocultos (`•••••`); listas longas ao rolar; loops no celular; telas de carregando/offline.

**Cortado pelo advogado do diabo**: selo holográfico com sensor de inclinação; pulso do CHEGUEI em loop; Apple Wallet; `NeonLevelBars`; promessa de brilho máximo (web não controla brilho); fonte nova; Lottie/Rive.

**Outras decisões do Guih ligadas ao visual**: All Access em todo o app com **mais** animação/interação; fundo branco ao mostrar a credencial; faixa com a cor da área (luz roxo, som verde) só na faixa; fontes servidas pelo app e JetBrains Mono sai; "portaria" rejeitado → "Mostrar credencial"; princípio "prefiro feio e instantâneo a neon lindo que demora".

---

## 10. Catálogo de OPORTUNIDADES de animação e interação

Custo: **B** baixo (só transform/opacity, sem lib nova) · **M** médio (layout/medidas, `layoutId`, gesto) · **A** alto (canvas, filtro, lib nova). "Menos movimento" = o que acontece com `prefers-reduced-motion` (✓ = troca por fade ou nada; ⚠ = precisa cuidado).
Prioridade: ★★★ = alto valor no momento crítico (madrugada, uma mão, escuro) ou já decidido; ★ = enfeite.

### 10.0 Consertos antes de qualquer motion novo (pré-requisito)

| # | O quê | Onde | Custo | Menos movimento |
|---|---|---|---|---|
| F1 | ✓ centralizado: tirar `-translate-x-1/2` da classe e usar `style={{ x: '-50%' }}` (como o `FloatingTimer` já faz) | `FeedbackLayer.jsx:84` | B | ✓ |
| F2 | Gaveta do trabalho entrar **de baixo** (`slide-in-from-bottom`) e ter saída animada (estado `open` controlado + `onAnimationEnd`, ou gaveta própria FM) | `EventDetailModal.jsx:~1176-1177` + pais | M | ✓ (fade) |
| F3 | Puxador arrastar a gaveta inteira (`useDragControls` no painel, `dragListener=false`, `onPointerDown` no puxador) | `EventDetailModal.jsx:~1178` | M | ✓ (sem arrastar, botão fechar) |
| F4 | `MotionConfig reducedMotion="user"` na raiz (em `App.jsx`/`routes.jsx`) + `LazyMotion` | raiz | B | ✓ |
| F5 | Incluir `animate-ping`, `animate-shimmer`, `animate-in/out` no `@media reduce` | `index.css:230` | B | ✓ |
| F6 | Barras de `width/height` → `scaleX/scaleY` com origem na base | lista em §8 | B | ✓ |
| F7 | Teto nos atrasos de lista (`min(i,6)*0.03`) | `Goals.jsx:885, 1051`, `EventTemplatesManager.jsx:134` | B | ✓ |
| F8 | Mapa: anel do pino via `loopAnim` + `transform: scale` em vez de `r` | `BrazilVisitedMap.jsx:532` | B | ✓ |
| F9 | `OfflineBanner` sair do `z-50` | `OfflineBanner.jsx:27` | B | — |

### 10.1 Global / casca do app

| # | Momento do usuário | Efeito | Custo | Menos movimento | Prior. |
|---|---|---|---|---|---|
| G1 | Troca de aba na barra de baixo | traço amarelo **desliza** entre abas (`layoutId="nav-ind"`), ícone dá "pop" `scale .9→1` | B | ✓ traço aparece sem deslizar | ★★★ (decidido, item 4) |
| G2 | Toca no ➕ | ➕ gira 45° enquanto a tela de Novo trabalho abre; mola 500/30 | B | ✓ sem giro | ★★ |
| G3 | Abre o "Mais" | ícones entram em cascata `y 8`, `min(i,6)*0.03` (só na 1ª abertura da sessão) | B | ✓ | ★ |
| G4 | Qualquer "Salvar" | ✓ já existe; somar **"carimbo"**: botão que salvou faz `scale .96→1` e a cor pisca amarelo 120 ms | B | ✓ | ★★ |
| G5 | Erro ao salvar | campo ou botão "treme" `x [0,-6,6,-4,4,0]` 300 ms + vibração de erro | B | ✓ só borda rosa | ★★★ (ajuda no escuro) |
| G6 | Volta a internet | faixa "Conexão restaurada" sobe e some; ponto verde→amarelo | B | ✓ | ★ |
| G7 | Pull-to-refresh | ao soltar, a **credencial balança** uma vez (±4°, 400 ms) no lugar do anel genérico | B | ✓ só anel parado | ★★ |
| G8 | Skeleton → conteúdo | crossfade 150 ms do esqueleto para o conteúdo (sem "piscar") | B | ✓ | ★★ |
| G9 | Toast | ícone do sucesso desenha (mesmo traço do ✓) em vez de aparecer pronto | B | ✓ | ★ |
| G10 | Abertura do app | logo-credencial "cai" e balança 1× e assenta (no lugar do balanço infinito) — combina com F4 | B (CSS no `index.html`) | ✓ já tratado | ★★ |

### 10.2 Início

| # | Momento do usuário | Efeito | Custo | Menos movimento | Prior. |
|---|---|---|---|---|---|
| H1 | Primeira abertura do dia | **credencial puxada do cordão**: `y −24→0`, `rotate −3→0`, mola 260/20; fita (furo) acompanha; 1×/dia via `localStorage` | B | ✓ aparece parada | ★★★ (decidido) |
| H2 | Toca na credencial | **passe cresce** até virar o cabeçalho da gaveta (`layoutId={"pass-"+id}` no `ProximoShow` e no `DialogHeader`) | M (exige gaveta própria, ver F2) | ✓ crossfade | ★★★ (decidido, "o" momento) |
| H3 | Toca CHEGUEI (madrugada, uma mão) | botão afunda mola 500/30, vibração `confirm`, texto vira o contador "0 min em cena" com **morph** (mesmo `layoutId`) e o botão rosa BATER SAÍDA sobe | B | ✓ troca seca + vibração | ★★★ |
| H4 | Toca BATER SAÍDA | ✓ + mini recibo "SAÍDA 04:12 · 14h · R$ X" desce da credencial como **canhoto picotado** (y −12→0) | B | ✓ sem descida | ★★★ (momento mágico 1) |
| H5 | Dia de show, credencial na mão | botão "Credencial" (decisão: em destaque no dia) com brilho que **passa 1 vez** ao abrir | B | ✓ sem brilho | ★★ |
| H6 | Resumo do mês | números (recebido, a receber, shows) sobem em 0,6 s com `AnimatedStatValue`; **não** sobe se valores ocultos | B | ✓ já trata | ★★ (momento mágico 2) |
| H7 | Barra da meta | enche com `scaleX`; ao cruzar 100 % troféu dá 1 giro + confete pequeno 1×/mês | B | ✓ | ★★ |
| H8 | Faixa rosa de pendências | trocar `animate-ping` infinito por 1 "pulso" ao aparecer (2 ciclos) e número que conta | B | ✓ | ★★ |
| H9 | Lista "Agenda" do Início | cartões com cascata só na 1ª vez (`min(i,6)*0.03`), "TAMBÉM HOJE" empilha atrás da credencial principal como **crachás em leque** (rotate −2/2) | B | ✓ | ★ |
| H10 | Relógio ao vivo | dois-pontos piscam 1 Hz só quando "AO VIVO" e fora do modo leve | B | ✓ parado | ★ |

### 10.3 Agenda

| # | Momento do usuário | Efeito | Custo | Menos movimento | Prior. |
|---|---|---|---|---|---|
| A1 | Desliza o dedo para trocar de mês/semana | grade **acompanha o dedo** (`drag="x"` com `dragDirectionLock`) e assenta com mola; direção certa (vem da direita se avança) | M | ✓ troca com fade | ★★★ |
| A2 | Seleciona um dia | painel do dia entra **na direção** do dia (esquerda/direita), não sempre da direita | B | ✓ já fade | ★★ |
| A3 | Troca de vista (grade/lista/próximos) | pílula amarela desliza (`layoutId`), conteúdo crossfade 120 ms | B | ✓ | ★★★ (decidido, item 4) |
| A4 | Cria trabalho novo | ao voltar, a barrinha do dia "acende" (flash amarelo 300 ms) e o dia pulsa 1× | B | ✓ só cor | ★★ |
| A5 | Lista de trabalhos | `SwipeRow` na lista: direita "Recebi" (amarelo), esquerda "Cobrar" (rosa, abre WhatsApp) | M | ⚠ precisa botão equivalente | ★★ (já no plano, item 8) |
| A6 | Marca horas no dia | pontinho rosa "falta hora" some com `scale 1→0` e vira ✓ amarelo | B | ✓ | ★★ |
| A7 | Calculadora de cachê | valor "Vai render" sobe (já existe no form) — usar também na calculadora | B | ✓ | ★ |

### 10.4 Gaveta do trabalho

| # | Momento do usuário | Efeito | Custo | Menos movimento | Prior. |
|---|---|---|---|---|---|
| D1 | Abre/fecha | F2 + F3: entra de baixo (mola 340/32), sai em 180 ms, arrastar > 90 px fecha, painel inteiro segue o dedo | M | ✓ fade | ★★★ |
| D2 | Troca Resumo/Horas/Dinheiro | indicador amarelo desliza + crossfade 120 ms; arrastar para o lado troca de aba (opcional) | B / M | ✓ | ★★ |
| D3 | Avança no ciclo (agendado → horas → realizado → pago) | etapa enche com `scaleX`, ícone faz "carimbo" (`scale 1.3→1`, rotate −8→0) | B | ✓ | ★★★ |
| D4 | Marca como pago | **selo "PAGO" carimbado** na credencial (rotate −12, scale 1.4→1, mola) + confete já existente | B | ✓ selo parado | ★★★ |
| D5 | Copia PIX / link | botão vira "COPIADO ✓" com morph de largura via `layout` e volta em 1,5 s | B | ✓ | ★★ |
| D6 | Lança horas | os 3 cartões Horas/Extras/Cachê contam até o valor | B | ✓ | ★★ |
| D7 | Credencial com foto (V1) | foto entra "pendurada" (rotate −3→0); "Mostrar credencial" abre em **tela branca sem animação** | B | ✓ | ★★ (decidido: não animar a portaria) |

### 10.5 Dinheiro

| # | Momento do usuário | Efeito | Custo | Menos movimento | Prior. |
|---|---|---|---|---|---|
| M1 | Abre o mês | já tem número que sobe; somar **seta** ↑/↓ que entra com mola e delta colorido | B | ✓ | ★★ |
| M2 | Troca de mês (‹ ›) | ingresso desliza para o lado (direção do mês) e números recontam do valor anterior | B | ✓ fade | ★★ |
| M3 | Barras dos 6 meses | F6 (`scaleY`); tocar numa barra levanta ela 4 px e mostra o valor em balão | B | ✓ | ★★ |
| M4 | Abas Mês/Comparações/Fiscal/Análise | indicador amarelo deslizando no `.tabs` | B | ✓ | ★★ |
| M5 | Cobrar cliente (dia seguinte ao vencimento) | cartão rosa "balança" 1× ao abrir e o botão WhatsApp tem brilho que passa 1× | B | ✓ | ★★★ (momento mágico 3) |
| M6 | Confirma recebimento | confete existe; somar **o valor "voando"** do rosa (a receber) para o amarelo (recebido) com `layoutId` | M | ✓ sem voo | ★★ |

### 10.6 Pendências

| # | Momento do usuário | Efeito | Custo | Menos movimento | Prior. |
|---|---|---|---|---|---|
| P1 | Resolve item | já sai para a direita; somar ✓ desenhado na linha antes de sair (200 ms) | B | ✓ | ★★ |
| P2 | Zera tudo | confete existe; somar a credencial "ALL CLEAR" caindo do cordão (reusa H1) | B | ✓ | ★★ |
| P3 | Barra X de Y | F6 + número "faltam N" que conta para baixo | B | ✓ | ★ |
| P4 | Dica de deslizar (1ª vez) | a primeira linha faz um "puxãozinho" de 24 px para a direita e volta, 1× na vida | B | ✓ não faz | ★★ |

### 10.7 Metas

| # | Momento do usuário | Efeito | Custo | Menos movimento | Prior. |
|---|---|---|---|---|---|
| T1 | Sobe de tier (Staff → Backstage → All Access → Headliner → Lenda) | **troca de credencial**: a velha sai pela fita (y −40, rotate 6) e a nova desce do cordão; confete | M | ✓ troca seca + toast | ★★★ |
| T2 | Conquista | já existe; trocar 12 partículas FM pelo confete do `FeedbackLayer` (1 sistema só) e tirar o loop do ícone | B | ✓ | ★★ |
| T3 | Anéis e barras | F6 + durações ≤ 600 ms; ao tocar o anel, valor aparece no centro contando | B | ✓ | ★ |
| T4 | Gráfico de 12 meses | barra do mês atual "respira" **1×** ao abrir (não em loop) | B | ✓ | ★ |

### 10.8 Despesas, Clientes, Perfil, Mapa, Roadie, entrada

| # | Tela · momento | Efeito | Custo | Menos movimento | Prior. |
|---|---|---|---|---|---|
| X1 | Despesas · lê recibo com IA | recibo "passa pelo scanner": faixa amarela varre a foto 1× enquanto lê (CSS translateY) | B | ✓ faixa parada + texto | ★★ |
| X2 | Despesas · exclui por deslizar | linha encolhe (`layout`) e o total do mês reconta; "Desfazer" no toast (`appToast.action`) | B | ✓ | ★★★ (segurança contra erro) |
| X3 | Despesas · quem paga (3 opções) | pílula amarela desliza entre "eu pago / cliente reembolsa / cliente pagou" | B | ✓ | ★ |
| X4 | Clientes · lista | volta a cascata leve só na 1ª vez; cor da empresa "acende" a borda ao tocar | B | ✓ | ★ |
| X5 | Ficha do cliente · "falta R$" | barra do ano enche com `scaleX`; valor conta | B | ✓ | ★ |
| X6 | Perfil · crew pass | foto nova entra com "flash" de câmera (branco 120 ms, opacidade) | B | ✓ sem flash | ★ |
| X7 | Perfil · seções | trocar altura por `layout` do FM (ou só fade + seta girando) | B | ✓ | ★ |
| X8 | Mapa "Minha estrada" · escolhe ano | pinos novos "acendem" em cascata (`scale 0→1`, `min(i,12)*0.03`); estado novo pisca 1× (plano item 10) | B | ✓ aparece aceso | ★★ |
| X9 | Mapa · toca no pino | lista de shows sobe da base (gaveta) — sem `drop-shadow` animado | B | ✓ | ★★ |
| X10 | Roadie · resposta | texto em fluxo (streaming) já que a IA responde em partes; cartão de ação desliza de baixo | B | ✓ | ★★ |
| X11 | Roadie · botão flutuante | quando há urgente, o crachá dá **1 balanço** ao entrar na tela (não loop) | B | ✓ | ★ |
| X12 | Onboarding · primeiro dia guiado | cada passo cumprido "carimba" um selo num passe que vai sendo preenchido; durações ≤ 300 ms | B | ✓ | ★★★ (retenção é o problema nº 1) |
| X13 | Login · entrar | credencial "aprovada": faixa ALL ACCESS passa da esquerda para a direita 1× ao logar | B | ✓ | ★ |
| X14 | `/fechamento` (cliente vê) | nada de motion além de fade; botão PIX "COPIADO ✓" (D5) | B | ✓ | ★ |

### 10.9 Interação (não só animação)

- Gestos já prontos para reaproveitar: `SwipeRow` (horizontal), arrastar gaveta (Roadie), puxar para atualizar.
- Pressão longa (long-press 400 ms) num trabalho da Agenda → menu rápido (Recebi, Cobrar, Horas 12 h) com vibração `medium`. Custo M. Precisa de alternativa por toque simples.
- Vibração por significado (Android): `light` navegar, `confirm` CHEGUEI/SAÍDA, `success` dinheiro, `error` falha. Já existe a tabela em `haptics.js`; falta usar no CHEGUEI/SAÍDA e no `SwipeRow` (hoje `vibrate(15)` cru).

---

## 11. Receitas para quem for implementar

```jsx
// Centralizar elemento animado: NUNCA classe -translate-x-1/2 junto com motion (o FM sobrescreve transform)
<motion.div style={{ x: '-50%' }} className="absolute left-1/2" animate={{ scale: 1 }} />

// Barra que enche sem custo de layout
<motion.div className="h-full origin-left bg-[#ffd400]" initial={{ scaleX: 0 }} animate={{ scaleX: pct / 100 }} />

// Loop decorativo sempre via liteMotion
import { LOOP, loopAnim } from '@/lib/liteMotion';
<motion.div animate={loopAnim({ rotate: [0, -10, 10, 0] })} transition={{ duration: 0.6, repeat: LOOP, repeatDelay: 3 }} />

// Respeitar menos movimento quando o efeito é de posição
const reduce = useReducedMotion();
initial={reduce ? { opacity: 0 } : { opacity: 0, y: -24, rotate: -3 }}

// "1 vez por dia" (cordão)
const key = `bp:cordao:${todayLocalISO()}`; // gravar em localStorage depois de animar

// Lista: só a primeira vez e com teto
transition={{ delay: Math.min(i, 6) * 0.03 }}
```

- Celebração de dinheiro: chame `confetti()` de `lib/celebrate.js` (vibra + canvas). Não crie outro sistema de partículas.
- Sucesso de gravação: use `appToast.success('… salvo')` — a palavra certa já liga o ✓ e a vibração. Para forçar o ✓ sem toast: `saveFeedback()`.
- Gaveta nova: copie o padrão do `RoadieDock.jsx:99-118` (fundo z-90, painel z-95, mola 320/32, `drag="y"` no painel, `useAppScrollLock(open)`), e acrescente Esc + `aria-modal`.

---

## 12. Armadilhas conhecidas

1. **`AnimatePresence mode="wait"` + mudança de URL = tela preta.** `replaceState` do router disparava nova location durante a entrada; o `motion.div` ficava em `opacity:0` (S157/S158, Agenda). Não envolver rotas nem conteúdo que reage à URL em `mode="wait"`. As rotas não têm mais transição de propósito.
2. **Lazy routes travadas em "Carregando"** (HOTFIX-LAZY-ROUTES): hoje as rotas usam `wrapPage` + `withChunkReload`; não trocar por `React.lazy` cru nem tirar o `ErrorBoundary`. Regra do CLAUDE.md: não repetir esse bug.
3. **Framer sobrescreve `transform` das classes Tailwind** (`-translate-x-1/2`, `translate-y-*`, `scale-*`) → causa do ✓ fora do centro. Use `style={{ x: '-50%' }}`.
4. **Gaveta do trabalho**: `Dialog open={true}` + desmontagem pelo pai = sem saída animada; `slide-in-from-top` no celular = entra de cima; puxador só arrasta ele mesmo.
5. **`DialogContent` sem altura explícita** não rola (EventForm, ExpenseForm). Use `h-[95dvh] max-h-[95dvh]` + `ScrollArea fill`.
6. **Overlay próprio sem `useAppScrollLock`** deixa o fundo rolar. A gaveta "Mais" está nessa situação (a confirmar).
7. **`z-50` é proibido** em cards/sheets (conflita com dialogs e nav). Exceção existente a corrigir: `OfflineBanner`. Popover/select dentro de dialog precisam `z-[110]`; dropdown `z-[150]`.
8. **`SlowLoadingHint` procura `.animate-shimmer`** dentro do `main` (`SlowLoadingHint.jsx:20`) para saber se está carregando. Trocar a classe do `Skeleton` quebra o aviso de lentidão.
9. **`LITE_MOTION` liga em qualquer tela ≤ 767 px** → no celular (o público real) nenhum loop decorativo roda. Quem testa no PC vê animações que o usuário nunca verá. Testar sempre em 390 px.
10. **`@media reduce` incompleto**: não cobre `animate-ping`, `animate-shimmer` nem `animate-in` dos dialogs.
11. **`MotionConfig` só no AppLayout**: telas fora dele (login, cadastro, onboarding, `/fechamento`) ignoram "reduzir movimento" no framer.
12. **Gambiarra do amarelo** (`index.css:301-315`) só pega cor inline em `rgb(255, 212, 0)`. Amarelo por classe (`bg-[#ffd400]`) com `text-white` fica ilegível sem aviso.
13. **Valores ocultos**: `AnimatedStatValue`/`CountUp` com `•••••` não devem animar; o Calendar já passa `numericValue=null` para evitar (AGENT_LOG). Contagem com número quebrado: usar `Math.round` no `format` (bug do `QuickStats`, S155).
14. **`isSaveMessage` decide o ✓ por regex de texto** (`celebrate.js:9`). Mudar a frase do toast ("Pronto!" em vez de "Salvo") desliga o ✓ sem ninguém perceber.
15. **Muitos arquivos com motion estão mortos** (§4.5). Mexer neles não muda nada no app; métricas que os incluem (ex.: "190 motion.*") superestimam.
16. **Dinheiro usa CSS próprio** (`financeExplorer.css`, minificado numa linha) com `Impact` e fonte `Jet` inexistente: mudanças de token no Tailwind **não** chegam lá.
17. **Vibração não existe no iPhone**: nenhuma confirmação pode depender só dela.
18. **Painel do dia na Agenda** sempre entra da direita, mesmo indo para trás — parece "voltar para frente".
19. **Docs desatualizados**: `IDEIAS_PENDENTES.md` #119 diz que faltam "salvar com check, números que sobem…" — isso foi feito em 08/11 (design lote 1). O RELATORIO cita "stagger nos cards de Clientes" que não existe mais. A auditoria diz `font-mono` → Space Mono, mas o CSS aponta JetBrains Mono.
20. **Arquivo `vite.config.js` é protegido** (AGENTS.md): `LazyMotion`/chunks devem ser feitos no código, não mexendo nos `manualChunks` sem necessidade.

---

## 13. Perguntas em aberto

1. **Gaveta do trabalho**: reescrever como gaveta própria em framer-motion (permite `layoutId` Início → gaveta e saída animada) ou manter o `Dialog` Radix e só corrigir classes? O `layoutId` (H2, "o" momento marcante) praticamente exige a primeira opção.
2. **`vaul` está instalado e sem uso**: adotar para as gavetas (arrastar nativo, acessível) ou remover do `package.json`? Decisão do conselho cita mola própria 340/32.
3. **Tokens `aa.*`**: vai haver codemod das 3.585 cores pasta por pasta (Fase 4 da ata)? Enquanto isso, o `financeExplorer.css` fica fora.
4. **`LITE_MOTION` por largura de tela** é intencional para sempre? Hoje "celular" = sem loop nenhum, mesmo em aparelho bom. O Guih quer "MUITO mais vida" — vale trocar o critério para só "reduzir movimento + saveData + ≤ 4 núcleos" e manter loops curtos (com `repeatDelay`) em celular bom? Precisa medir com `e2e/perf/startup.spec.js`.
5. **Fonte do Dinheiro**: o `financeExplorer.css` deve passar a usar Anton/Space Mono (como o resto) quando as fontes forem servidas pelo app?
6. **Cor da área na faixa** (decidida): de onde vem a cor — `categoryHex` do `categoryConfig` (do perfil) ou da função do trabalho (`roleRates`/várias funções)? Quem tem duas funções ganha qual faixa?
7. **Alternativa acessível aos gestos**: Pendências e Despesas têm botão equivalente; qualquer gesto novo (A5, long-press) precisa do mesmo. Falta decidir se o `SwipeRow` ganha botão próprio para leitor de tela.
8. **Selo "PAGO" carimbado / troca de tier / cordão 1×/dia**: o Guih aprova esse nível de teatralidade no dia a dia ou só nos 3 momentos mágicos?
9. **Medição**: qual tela é a referência para "não piorar" com motion novo — só `/` (LCP) ou também INP ao tocar CHEGUEI? A ata fixa LCP e tarefas longas, não fala de INP.
10. **Sonner z-index**: os toasts ficam acima ou abaixo do ✓ (`z-[210]`) e das gavetas? Não foi conferido no aparelho.
