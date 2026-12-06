# 50 — Segundo estudo do conselho (03/12/2026): achados novos e mapa de motion

Estudo do conselho, 03/12/2026, feito sobre a `main` (o que está em produção). Cinco especialistas leram o código, os docs e o histórico. **Todo conselheiro lê este manual antes de dar parecer.** Quando doc e código discordarem, vale o código.

## Como usar
Complementa os capítulos 00–40 (escritos em 02/12). Aqui ficam só o que o 2º estudo trouxe de novo: os achados que pedem decisão ou conserto, as perguntas abertas, os problemas transversais das telas e o mapa de motion tela a tela com as 15 ideias de "uau". Os estudos completos (cerca de 20 mil palavras) estão no Projeto do claude.ai, em `claude/manual-mestre-estudo-2-2026-12-03.md`.

## O app em 10 linhas
1. É o controle pessoal do freelancer de eventos (luz, som, vídeo, montagem) que ganha **por diária**. Não é para produtoras e não tem equipe.
2. Ciclo central: **marcar o trabalho → CHEGUEI / BATER SAÍDA → horas → fechamento → "Recebi?" → nota/MEI**.
3. A navegação tem 5 lugares: Início · Agenda · ➕ Novo trabalho · Dinheiro · Mais.
4. O visual é **All Access**: o trabalho é uma credencial de backstage, com amarelo `#ffd400`, rosa `#ff2e88` e fundo preto.
5. As regras de dinheiro rodam no navegador, em `src/lib` (`workDay`, `eventFinance`, `financeDashboard`, `eventClosing`, `pendencias`).
6. Por trás: Supabase (Postgres com RLS por usuário, Storage, Edge Functions com Gemini, Google Agenda e push). A Vercel publica a `main`.
7. Funciona sem internet: espelho em IndexedDB e fila de sincronização. O CHEGUEI e as horas gravam offline.
8. **Roadie** é a IA. Ela prepara e o usuário confirma; só o usuário grava.
9. Decisões firmes:
   - pagamento é sempre único;
   - sem "caloteômetro";
   - sem convite de equipe;
   - o Mapa fica e vai melhorar.
10. O repositório é **público**: os detalhes de segurança ficam só no Projeto do claude.ai.

## O que o estudo descobriu (precisa de decisão ou conserto)
1. **"Sobrou no bolso" desconta despesas que o cliente paga ou reembolsa** (`Home.jsx:194-199`). O número principal do Início fica menor do que deveria.
2. **Despesa reembolsável não entra no "A receber"** (`eventFinance.js:111`). Ela só aparece no fechamento, no PDF e no WhatsApp.
3. **"Já paguei" do cliente no link de fechamento** grava `closing_shares.client_notice_at`, mas nenhuma tela mostra isso ao técnico.
4. **ClientDetail mostra 2 números falsos:**
   - "Alimentação R$ 40" é texto fixo;
   - "cachê por diária" é na verdade a média por trabalho.
5. **O mesmo aviso ("faltam horas", "cobrar") aparece em até 7 lugares**, cada um com sua janela de tempo e seu "dispensar".
6. **Ações de dinheiro sem desfazer:** Recebi, Pago/Desmarcar, Realizado e BATER SAÍDA gravam na hora.
7. **Valor aparece mesmo oculto** no aviso da saída ("R$ 500").
8. **Cores que mentem na Agenda:**
   - rosa marca também trabalho só pendente;
   - "CONFIRMADO" aparece em trabalho realizado e não pago;
   - valor zero aparece como "•••••", igual a valor oculto.
9. **Vocabulário misturado:** trabalho, evento, show e job; modelo e template.
10. **Código morto:** cerca de 17 componentes de relatórios, 5 da Home e 2 da IA. O manual do usuário (`docs/MANUAL_USUARIO.md`) e a Ajuda dentro do app estão desatualizados.
11. **Não existe regime de 1,5×** ("meia dobra"), só ½, 1 e 2× (`workDay.js:135-139`). As 12 h automáticas existem no código, mas nada chama.
12. **No iPhone o app não vibra** (o Safari não tem `navigator.vibrate`). Todo retorno ao toque precisa ser visual também.

## Perguntas abertas para o Guih (juntadas das 5 partes)
- Despesa que o cliente reembolsa: deve entrar no "A receber"? Deve sair do "Sobrou no bolso"?
- Quer o regime de 1,5× (meia dobra) como opção?
- Onde o técnico deve ver o "Já paguei" do cliente: no sino, nas Pendências ou no trabalho?
- Qual nome fica para o objeto principal: "trabalho", "show" ou "job"?
- Ações de dinheiro ganham "Desfazer" por alguns segundos?

---

## Problemas transversais das telas (conselheiro de UX)

1. **Avisos em excesso.** "Faltam horas" aparece em:
   - HomeMonthSummary (janela de 3 dias) — **saiu em 06/12 (PR #47)**;
   - PendenciasBanner (45 dias);
   - o cartão do Roadie;
   - o AlertsPanel da Agenda (7 dias) — **virou um cartão só pela regra das Pendências (PR #47)**;
   - o ponto rosa da grade;
   - o NotificationCenter (`notificationRules.js:96`);
   - o push das 8 h.

   As janelas de tempo são diferentes e cada lugar guarda o "dispensar" de um jeito (localStorage por dia, sessionStorage, localStorage com 3 dias). Em dia de show o usuário vê o mesmo trabalho 3 ou 4 vezes no Início.
2. **"Sobrou no bolso" subtrai todas as despesas**, inclusive as de "cliente reembolsa" e "cliente paga na hora" (`Home.jsx:194-199`). A regra de Despesas (`expenseControl.js`) diz que o custo real é só "Eu pago". O número principal do Início fica menor do que deveria.
3. **Cores que mentem:**
   - Na grade, rosa = "a receber" pela legenda (`AllAccessCalendar.jsx:226`), mas pinta também qualquer trabalho futuro só "pendente" (`:132-141`).
   - No cartão do dia, um trabalho realizado e não pago aparece como "CONFIRMADO" (`:263`).
   - Valor zero aparece como "•••••", igual a valor oculto (`:309`).
   - A grade mostra uma barra por dia, sem indicar "+1" quando há dois trabalhos.
4. **Ações de dinheiro e horas sem freio:** BATER SAÍDA, 12h automáticas, "Realizado", **Desmarcar pago/Pago** e o deslizar "Recebi" gravam na hora, sem desfazer. A janela de pagamento avisa quando faltam horas, mas o "Recebi" das Pendências passa por fora dela.
5. **Valor aparece mesmo oculto:** o toast da saída mostra "R$ 500" mesmo com os valores ocultos (`ModoPalcoActions.jsx:113`). E o botão de ocultar valores só existe no Perfil.
6. **Gestos:** o único deslizar de período é na **Semana** (o Mês não desliza). Há um comentário "toque longo / duplo toque" que não está implementado (`Calendar.jsx:900`). O Kanban não arrasta. Os deslizes que existem: linha de despesa (excluir), Pendências (recebi), gaveta do Roadie (fechar) e puxar para atualizar.
7. **Offline desigual:** o CHEGUEI e as duas janelas de horas usam a fila offline; o "Saída agora" das Pendências e o cronômetro não usam.
8. **Vocabulário:**
   - o mesmo objeto se chama trabalho / evento / show / job (o ➕ diz "Novo trabalho", o toast diz "Evento criado", a busca diz "Shows", o dia vazio diz "Marcar evento");
   - "modelo" convive com "Template salvo!" (`EventForm.jsx:433`);
   - "Dinheiro" é a aba e também o nome de uma aba cujo valor interno é `fiscal`;
   - "Horas" é a aba cujo valor interno é `trabalho`.
9. **Código morto:**
   - `home/AReceber`, `AlertasBastidao`, `FloatingActions`, `ForecastWidget`, `QuickStats`;
   - `calendar/BackstageCalendarGrid` e `ContinuousEventBar`;
   - `ai/QuickActions` e `ai/SmartSuggestions`.

   Ninguém importa esses arquivos.
10. **O manual está desatualizado** (`docs/MANUAL_USUARIO.md:29-70`): cita Quick Stats, Alertas Bastidão, Forecast e "Modo Palco", que não existem mais; cita o status `tentative`, quando o código usa `pending`; diz que os eventos do Google são "só leitura", quando hoje eles são importados.
11. **Conflitos com decisões do Guih** (tiradas da memória do projeto):
    - a Agenda exige "cadastre um cliente antes", mas o formulário já cria o cliente na hora;
    - Despesas deveria ser só controle, mas ainda tem os dois botões grandes de lançar;
    - "finalizar só com horas" não é respeitado pelo "Realizado" de um toque.

---


---

## Mapa de motion e interação, tela a tela (conselheiro de Motion)

Conselheiro de motion e interação · 03/12/2026 · base: `/tmp/estudo-wt` (cópia da `main`, em produção)

### 1. Resumo em 5 linhas

1. O app já tem as peças certas: `framer-motion` 12 (≈75 arquivos), `liteMotion.js`, `haptics.js`, `FeedbackLayer` (✓ que se desenha e confete em canvas, sem biblioteca), `SwipeRow` e puxar para atualizar. **Nenhuma ideia abaixo precisa de pacote novo.**
2. O que falta é **coerência e momentos-chave**. A Home não tem nenhum número contando: o `AnimatedStatValue` só aparece em `QuickStats`, que não é usado. O CHEGUEI e o BATER SAÍDA só têm `whileTap` 0.97. A barra de baixo e as abas trocam de cor sem nenhum movimento.
3. Há **9 loops de CSS rodando no celular** (`animate-pulse`/`animate-ping`) que escapam do `LITE_MOTION`, e 6 animações de largura, altura ou filtro. As duas coisas furam o "orçamento" de `docs/PLANO_VIDA_E_ANIMACAO.md` §3.
4. No iPhone a vibração não existe: `navigator.vibrate` não é suportado no Safari do iOS. Lá, o retorno tem que vir do visual.
5. Proposta: um **vocabulário de 7 verbos tirados do palco** (TOCA, ENTRA, GAVETA, BALANÇA, ACENDE, VIRA, CONTA), tokens únicos e 15 momentos "uau" baratos. O carro-chefe é o **crachá pendurado no cordão**, que já é a logo, o splash (`index.html:52`) e o estado vazio.

> Não encontrei a ata `docs/conselho/2026-11-30-reuniao-01.md` nem em `/tmp/estudo-wt` nem em `/home/claude/backstage-pro`. O "vocabulário de motion" abaixo é proposta minha. O caminho da skill indicado (`.claude/skills/motion`) não existe; li a cópia em `/tmp/council-sel/skills/motion/` (SKILL.md + references) e `/tmp/council-sel/skills/frontend-design/SKILL.md`.

---

### 2. Vocabulário e tokens (proposta de `src/lib/motionTokens.js`)

A regra da skill frontend-design: o movimento disparado pela pessoa (abrir, confirmar) é bem-vindo **quando mostra o que mudou**. Fazer tudo entrar com fade-and-slide é o padrão genérico de IA. Por isso cada verbo vem do mundo do técnico de evento.

| Verbo | Quando | Propriedade | Valor | Haptic |
|---|---|---|---|---|
| **TOCA** | todo botão/cartão | `scale` | 0.96, mola `{stiffness: 600, damping: 30}` (~120 ms) | não (só em ações) |
| **ENTRA** | 1ª pintura de bloco | `opacity` + `y` 8→0 | 200 ms, ease `[0.16,1,0.3,1]` (a mesma do `AnimatedStatValue.jsx:28`) | não |
| **GAVETA** | sheets/menus | `y` 100%→0 | mola 340/32 (já em `AppLayout.jsx:226`) | light ao abrir |
| **BALANÇA** | crachá/credencial pendurada | `rotate`, `transform-origin: 50% 0` (o furo) | mola `{stiffness: 140, damping: 7}`, assenta em ~0,9 s | light |
| **ACENDE** | luz de palco em conquista ou dinheiro | `opacity` 0→0.85→0 + `rotate` −18°→18° do feixe | 600–700 ms, uma vez | success |
| **VIRA** | mostrar o verso de um cartão | `rotateY` 0→180, `perspective: 800px`, `backface-visibility: hidden` | mola 260/24 (~450 ms) | confirm |
| **CONTA** | valores em R$, horas | número de 0 (ou do valor anterior) até o atual | 0,6 s (`COUNT_UP_SECONDS`, `AnimatedStatValue.jsx:9`) | não |
| *carimba* | ✓ de salvar | `scale` 1.35→1 + `rotate` −10°→−3° | mola 500/18 | success (já existe) |
| *treme* | erro de campo | `x` [0,−6,6,−4,4,0] | 300 ms | error |
| *estala* | passou do limiar de um gesto | `scale` 0.85→1.1→1 no rótulo | 180 ms | medium |

**Haptics, mapa único:** `light` para selecionar, trocar de aba ou chegar ao limiar do puxar; `medium` para o limiar do deslizar; `success` quando grava; `confirm` (40 ms) no CHEGUEI e na SAÍDA; `error` no erro. Hoje só 5 arquivos chamam `haptics`, e o `SwipeRow.jsx:57,61` chama `navigator.vibrate(15)` direto, fora do mapa.

**Três níveis de movimento** (hoje existem só dois: `LITE_MOTION` e `useReducedMotion`):
- **Completo** (computador): tudo.
- **Leve** (celular ou `LITE_MOTION`): todos os *one-shots* deste mapa, **nenhum loop**, confete com no máximo 70 pedaços (o mesmo de hoje).
- **Menos movimento** (`prefers-reduced-motion`): troca por *cross-fade* de opacidade de ≤150 ms ou estado final instantâneo. Sem `x/y/rotate/scale`, sem confete, mas o ✓ continua, só que parado. Os haptics **continuam**: não são movimento visual.

**Regras do pedido aplicadas a todo o mapa:**
- (a) Nada em loop no celular, exceto indicador de carregamento enquanto se espera.
- (b) Nada se move na tela de mostrar credencial. Não encontrei uma tela dedicada; tratei como tal o **Crew Pass** do Perfil (`ProfileSimple.jsx:351`), e toda credencial "para mostrar" futura fica 100% parada.
- (c) Lista longa anima só na 1ª entrada da sessão e só os 8 primeiros itens, com um hook `useFirstEntry(chave)` em `sessionStorage`.

---

### 3. Problemas no que já existe (corrigir antes de pôr mais)

1. **Loops de CSS no celular, fora do `LITE_MOTION`.** O `liteMotion.js:16-25` só controla framer (`LOOP`/`loopAnim`). O Tailwind `animate-pulse/ping` roda sem parar no celular e só para com "reduzir movimento" (`index.css:230-236`). Ocorrências:
   - `PendenciasBanner.jsx:30` (ping);
   - `Home.jsx:267` (TURNO AO VIVO);
   - `LiveClockBar.jsx:16`;
   - `ProximoShow.jsx:173`;
   - `ProximosEventos.jsx:150`;
   - `Calendar.jsx:1154`;
   - `EventDetailModal.jsx:124` (próximo passo do ciclo);
   - `DailyWorkModal.jsx:240`;
   - `BrazilVisitedMap.jsx:530-532` (`repeat: Infinity` animando o atributo `r`).

   O modelo certo já existe em `FloatingTimer.jsx:122` (`LITE_MOTION ? '' : 'animate-pulse'`). Proposta: uma classe `.bp-live-dot` que pulsa só fora do modo leve; no celular, ponto fixo com halo parado.
2. **Animando propriedades de layout** (o plano proíbe): `MetaMensalBar.jsx:16-17` (`width`), `Pendencias.jsx:151` (`width`), `FinanceMonthHero.jsx:64-65` (`height`), `AllAccessDespesas.jsx:257` (`height`), `StatValuePulse.jsx:65` (`textShadow`), anel de Metas com `drop-shadow` e 1,2 s (`Goals.jsx:154-162`). Correção: `scaleX`/`scaleY` com `transform-origin` (barra) e anel sem filtro, ≤600 ms.
3. **`MotionConfig reducedMotion="user"` só dentro do `AppLayout`** (`AppLayout.jsx:129`). Login, Cadastro, Onboarding, Recuperar senha e a página pública `/fechamento` ficam fora. Ali o padrão do framer é **ignorar** a preferência, e os passos do Onboarding deslizam mesmo assim (`Onboarding.jsx:170-180`). Correção: subir o `MotionConfig` para o `RootShell` (`routes.jsx:74`).
4. **Home sem números contando.** `QuickStats`, `AReceber`, `AlertasBastidao`, `FloatingActions` e `ForecastWidget` não são importados por ninguém (código morto). O "SOBROU NO BOLSO" (`PipelineFinanceiro.jsx:76`) é estático. Isso diverge de `IDEIAS_PENDENTES.md:18`, que dá "AnimatedStatValue na Home" como ✅. Há também um `CountUp` duplicado em `FinanceMonthHero.jsx:6`.
5. **`StatValuePulse.jsx:14-21`:** a `key` vem de um `ref` atualizado num `useEffect`, então o pulso só aparece na renderização seguinte (atrasado ou perdido).
6. **Conflito de Tailwind com framer:** `ProximosEventos.jsx:176-183` é `motion.div` com `transition-all` (a skill de motion, "Issue 3", diz que isso engasga). O mesmo padrão aparece em vários `motion.button` com `transition-transform`.
7. **Stagger repete a cada visita:** `ProximosEventos.jsx:180` e a lista "Próximos" da Agenda (`Calendar.jsx:1362-1364`) animam de novo toda vez que se volta à tela.
8. **Transição de tela: perigo conhecido.** O S158 (`RELATORIO_VIDA_APP.md:101-102`, `Calendar.jsx:331`) mostra que `AnimatePresence mode="wait"` ligado à `location` deixou a Agenda **preta** (presa em `opacity:0`). **Não envolver o `<Outlet>` com `AnimatePresence`.** Se um dia houver transição Início→detalhe, que seja `document.startViewTransition` (CSS) onde o navegador suportar, com teste no iPhone.
9. **Gaveta do detalhe do trabalho no celular entra de cima.** Em `EventDetailModal.jsx:1178` a gaveta está presa embaixo, mas usa `slide-in-from-top-[100%]` (translateY −100%), e a saída herda o `slide-out-to-left-1/2 / top-[48%]` do `dialog.jsx:44`. Conferir no aparelho: o natural é entrar de baixo, já que o puxador fecha para baixo.
10. **Pagamento confirmado dispara o haptic duas vezes e duas camadas juntas.** `appToast.success('Pagamento confirmado…')` gera vibração + ✓ (a palavra "confirmad" casa com `SAVE_WORDS`, `celebrate.js:11`), e `confetti()` gera vibração + confete (`PaymentConfirmModal.jsx:87-88`). Escolher um: no dinheiro, confete; o ✓ fica fora.
11. **Conquista de Metas** (`Goals.jsx:64-136`): não chama `confetti()` nem haptic, o ícone pulsa em loop no computador e só comemora quando a pessoa abre Metas. A meta batida na Home (`MetaMensalBar.jsx:95-106`) não comemora.
12. **Estado vazio da Agenda** (`Calendar.jsx:1313-1330`): ainda no visual antigo (gradiente roxo, círculo com brilho). Não usa o `EmptyState` com crachá.

---

### 4. Mapa tela a tela

Formato: **Hoje** (arquivo:linha) · **Parado** · **Proposta** = gatilho → propriedade → tempo → haptic → *menos movimento*.

#### 4.1 Moldura do app
- **Barra de baixo** (`AppLayout.jsx:49-76, 156-205`).
  - *Hoje:* `active:scale-90` por CSS; o tracinho amarelo (`:63`) aparece e some sem movimento; `haptics.light` ao trocar.
  - *Parado:* o tracinho e o ícone ativo.
  - *Proposta:* o tracinho vira `motion.span layoutId="nav-pill"` e **desliza** entre as abas (mola 500/35); o ícone ativo faz `scale` 1→1.12→1 (180 ms). O ➕ amarelo gira o "+" 90° ao tocar (`rotate`, 200 ms) antes de abrir o Novo trabalho. Haptic light (já existe). *Menos movimento:* o tracinho só troca de lugar.
- **Gaveta "Mais"** (`AppLayout.jsx:207-262`).
  - *Hoje:* backdrop com fade e gaveta com mola.
  - *Parado:* não dá para arrastar para fechar (o detalhe do trabalho e o Roadie dão: `EventDetailModal.jsx:1179-1189`, `RoadieDock.jsx:112-114`).
  - *Proposta:* `drag="y"` com `dragElastic {bottom: 0.5}`; fecha se `offset.y > 90` ou `velocity.y > 600`, igual aos outros. Os 7 botões **não** entram em cascata (genérico). *Menos movimento:* fade.
- **Barra do topo** (`AppTopBar.jsx:84-117`): `whileTap 0.9` nos ícones já basta. O sino de avisos pode dar um único `rotate` [0,−12,10,0] quando chega um aviso novo (300 ms, uma vez, nunca em loop).
- **Toasts** (`appToast.jsx:47-80`, `index.css:385-390`).
  - *Hoje:* `bp-toast-in` (translateY −12 e escala .96, 220 ms), haptics por tipo.
  - *Proposta:* o ícone do toast de sucesso dá um *estala* (scale .6→1, 180 ms). O de erro *treme* o cartão (300 ms). Manter o arrastar para dispensar do Sonner. *Menos movimento:* já está desligado (`index.css:391-392`).
- **Offline** (`OfflineBanner.jsx:22-24`): a entrada está ok. Quando a conexão volta e a fila sobe, a faixa troca de "Sem sinal" para "Enviado ✓" (cross-fade + carimba no ✓) antes de sair. Isso resolve a ansiedade de quem está sem sinal no evento.

#### 4.2 Início
- **Cabeçalho** (`Home.jsx:249-278`).
  - *Hoje:* `LiveClockBar` com fade; ponto TURNO AO VIVO em `animate-pulse` (`:267`, loop no celular).
  - *Proposta:* ponto fixo no celular e *pulse* só no modo completo. A saudação entra por ENTRA uma vez por sessão.
- **Credencial "PRÓXIMO SHOW"** (`ProximoShow.jsx:159-191`).
  - *Hoje:* `y 16→0` e `active:scale-[0.99]`. Ela **tem o furo do cordão** desenhado (`:168-169`).
  - *Parado:* não parece pendurada.
  - *Proposta:* na 1ª entrada do dia, BALANÇA: `rotate` de −4° assentando em 0, com a origem no furo. Ao tocar, gira +2° e volta antes de abrir o detalhe (TOCA). Sem haptic na entrada. *Menos movimento:* sem rotação. **Nunca** balança enquanto `live` (turno rolando): não pode haver distração no palco.
- **CHEGUEI / BATER SAÍDA / Em cena** (`ModoPalcoActions.jsx:153-189`).
  - *Hoje:* `whileTap 0.97`; toast + ✓; o contador "Em cena" atualiza a cada segundo (`:16-41`).
  - *Parado:* a troca de botão é seca, e o TURNO ENCERRADO só aparece.
  - *Proposta:* ver Top 15 nº 2 e 3. O contador **não** anima os dígitos (seria loop de 1 s).
- **Faixa de Pendências** (`PendenciasBanner.jsx:25-38`): trocar o `animate-ping` (loop) por um único *ACENDE* rosa ao montar (opacity .6→0, `scale` 1→1.8, 600 ms) e ponto fixo depois.
- **Escala do dia** (`EscalaDoDia.jsx:21-23`): ENTRA já está ok.
- **Dinheiro: "SOBROU NO BOLSO" e os 3 blocos** (`PipelineFinanceiro.jsx:64-91`).
  - *Hoje:* estático.
  - *Proposta:* CONTA no valor grande e nos 3 blocos (só na 1ª entrada da sessão; ao atualizar, conta a partir do valor anterior). A barra "% DO MÊS JÁ CAIU" enche por `scaleX` 0→p (400 ms, `origin-left`). *Menos movimento:* valor final direto.
- **Meta do mês** (`MetaMensalBar.jsx`).
  - *Hoje:* barra por `width` em 0,8 s, troféu que balança em loop só no computador e selo "META BATIDA" com `scale` 0→1.
  - *Proposta:* barra por `scaleX` em ≤500 ms. **Ao cruzar a meta pela 1ª vez no mês** (chave `meta-batida-AAAA-MM` em `localStorage`), ACENDE + confete (Top 15 nº 5).
- **Agenda da Home** (`ProximosEventos.jsx:97-183`).
  - *Hoje:* stagger `x −20→0` a cada visita; `transition-all` em conflito.
  - *Proposta:* tirar o `transition-all` e animar só na 1ª entrada da sessão (`useFirstEntry('home-agenda')`), com no máximo 8 itens; trocar o `x` por ENTRA (y 8). Os chips Confirmar/Pago ganham carimba quando gravam.
- **Puxar para atualizar** (`PullToRefreshIndicator.jsx`, `usePullToRefresh.js:64-73`): ver Top 15 nº 1.

#### 4.3 Agenda
- **Mês** (`AllAccessCalendar.jsx`, swipe em `Calendar.jsx:393-416`).
  - *Hoje:* o deslizar troca de mês sem nenhum movimento; o painel do dia entra **sempre da direita** (`AllAccessCalendar.jsx:240-246`), mesmo voltando um dia.
  - *Proposta:* ver Top 15 nº 9. O dia tocado dá *estala* no número (scale .9→1, 150 ms). O dia com "falta hora" (ponto rosa) não pisca.
- **Semana** (`Calendar.jsx:1139-1308`): o ponto de "hoje" (`:1154`) sai de `animate-pulse` para fixo no celular. Trocar de semana usa a mesma direção do mês.
- **Lista "Próximos"** (`Calendar.jsx:1310-1410`): stagger só na 1ª entrada. Cada linha ganha `SwipeRow` com **Recebi** (direita, amarelo) e **Cobrar** (esquerda, rosa), o item 8 do plano que ainda não foi feito (Top 15 nº 8). O estado vazio passa a usar `EmptyState` (crachá).
- **Kanban** (`Calendar.jsx:1412-1444`): ao mudar de coluna, `layout` no cartão (FLIP) para ele *viajar*. Só `transform`; se o kanban passar de ~30 cartões, desligar.
- **Troca de visão** (menu em `Calendar.jsx:1034-1060`): é um menu e não precisa de mais. Se virar abas, usa a pílula deslizante (Top 15 nº 7).

#### 4.4 Detalhe do trabalho (`EventDetailModal.jsx`)
- *Hoje:* puxador arrastável (`:1179-1189`), abas Radix sem movimento (`:1251-1272`), próximo passo do ciclo em `animate-pulse` (`:124`).
- *Proposta:*
  - corrigir a direção de entrada no celular (problema 9);
  - pílula amarela deslizante nas abas Resumo/Horas/Dinheiro (Top 15 nº 7);
  - conteúdo da aba com cross-fade de 150 ms, sem `x` (os conteúdos têm alturas diferentes e o `x` faria a página pular);
  - ciclo Agendado→Realizado→Horas→Pago (Top 15 nº 13);
  - o cabeçalho amarelo é uma credencial: ao marcar **Pago**, o selo "PAGO" entra com carimba (`:1207-1211`).

#### 4.5 Formulários (Novo trabalho, Horas, Despesa, Cliente)
- *Hoje:* "Vai render" conta (`EventForm.jsx:992`); mensagens de erro do Cliente entram com `y` (`ClientForm.jsx:449-457`); o botão Salvar só mostra o spinner.
- *Proposta:*
  - erro de validação **treme** o campo + `haptics.error` (Top 15 nº 12);
  - Salvar: o botão TOCA, o spinner aparece no lugar do texto, a gaveta fecha (GAVETA ao contrário) e o ✓ **carimba** (Top 15 nº 11);
  - em "Horas" (`DailyWorkModal.jsx`, `EventHoursSheet.jsx`), quando a pessoa escolhe entrada e saída, o total de horas e o cachê do dia CONTAM;
  - o ícone `Timer` em `animate-pulse` (`DailyWorkModal.jsx:240`) fica parado no celular.

#### 4.6 Dinheiro (`AllAccessDinheiro.jsx`, `FinanceMonthHero.jsx`)
- *Hoje:* ingresso "Entrou em…" e KPIs com CountUp, barras de 6 meses por `height`, abas sem movimento (`AllAccessDinheiro.jsx:345`).
- *Proposta:*
  - barras por `scaleY` (`origin-bottom`) com o mesmo stagger de 50 ms;
  - abas Mês/Empresas/Calendário/Comparar com a pílula deslizante;
  - trocar de mês (‹ ›, `:341`) desliza o ingresso ±24 px na direção da seta (mesma regra da Agenda);
  - **Recebi** (`PaymentConfirmModal.jsx:87-88`) passa a usar ACENDE + confete, sem ✓ duplicado (problema 10);
  - remover o `CountUp` local e usar o `AnimatedStatValue`.

#### 4.7 Pendências (`Pendencias.jsx`), a tela mais viva hoje
- *Hoje:* o contador dá um *estala* a cada mudança (`:142-145`), barra de progresso com mola (por `width`, `:151`), o estado "Em dia" com ✓ que cai em mola (`:192-197`), `SwipeRow` para dar baixa e confete quando zera (`:110-111`).
- *Proposta:* barra por `scaleX`. Quando a lista **zera**, o ✓ de "Em dia" vira um crachá amarelo "EM DIA" que BALANÇA (reaproveita o `EmptyState`). Os itens resolvidos saem com `x: 100%` + `layout` nos de baixo (sobem sem pular).

#### 4.8 Clientes e detalhe do cliente
- *Hoje:* a lista só faz fade (`Clients.jsx:289-290`); o detalhe tem 3 blocos com `y 10` (`ClientDetailModal.jsx:421-587`); a busca de empresa tem 18 usos de motion (`CompanySearchInput.jsx`).
- *Proposta:* o cartão do cliente TOCA; o "falta R$" e o total do ano CONTAM ao abrir o detalhe; a barra de cor da empresa enche por `scaleX`. Lista sem stagger (pode ser longa).

#### 4.9 Metas (`Goals.jsx`)
- *Hoje:* anéis por `strokeDashoffset` em 1,2 s com `drop-shadow`; `BadgeCelebration` com 12 partículas em framer, sem confete nem haptic; abas sem movimento.
- *Proposta:*
  - anel ≤600 ms, sem filtro; o % no centro CONTA junto;
  - conquista: o selo **cai pendurado e VIRA** (Top 15 nº 15);
  - conquista bloqueada: ao tocar, VIRA e mostra no verso "falta X shows";
  - abas com a pílula deslizante;
  - o anel do MEI (`MeiDashboard.jsx`) segue a mesma regra.

#### 4.10 Mapa (`Mapa.jsx` → `BrazilVisitedMap.jsx`)
- *Hoje:* estados mudam `fill/stroke/strokeWidth` em 200 ms (`:475-493`); a cidade ativa pulsa `r` em loop infinito (`:530-532`).
- *Proposta:* trocar o loop por um único anel que expande (`scale` 1→2.2 + `opacity` .7→0, 600 ms, num `<g>` com `transform`). Estados acendem (Top 15 nº 14).

#### 4.11 Perfil (`ProfileSimple.jsx`)
- *Hoje:* seções recolhíveis por `height: auto` (`:59-65`, aceitável para acordeão; manter ≤220 ms) e `animate-in fade-in` na página (`:114`).
- **Crew Pass (`:351`): fica 100% parado**, inclusive os números SHOWS/CIDADES/ANOS (sem CONTA). É a credencial que se mostra.
- *Proposta:* o switch "Ocultar valores" (`:781`) faz os valores da Home/Dinheiro trocarem por cross-fade de 120 ms, e não por um salto seco.

#### 4.12 Roadie (`RoadieDock.jsx`, `AI_Mentor.jsx`, `RoadieActionCard.jsx`)
- *Hoje:* o botão flutuante entra com `scale 0→1`, gaveta arrastável, cartões de ação com `opacity/height`, `TypingDots` em loop enquanto pensa (`AI_Mentor.jsx:58-62`, permitido: é espera), e confete na "baixa" (`RoadieActionCard.jsx:48`).
- *Proposta:* quando o número de urgentes **aumenta**, o selo rosa do botão dá *estala* uma vez (nunca em loop). A resposta aparece em fluxo (item 11 do plano), sem animação por letra. O "Confirmar" de uma ação carimba.

#### 4.13 Estados vazios (`EmptyState.jsx`)
- *Hoje:* o crachá cai com `y −18`, `rotate −6` e mola 160/12 (`:24-28`). É bom, mas assenta rápido.
- *Proposta:* BALANÇA de verdade (Top 15 nº 10).

#### 4.14 Carregando
- `LoadingSpinner.jsx` (Loader2 + `bp-fade-in`) e `RouteSkeleton.jsx`: ok, são loops de espera.
- `bp-load` (`index.css:209-213`) anima `width`/`margin-left`. Trocar por `translateX` numa barra de largura fixa.
- **Esqueleto → conteúdo:** cross-fade de 150 ms (item 9 do plano) só quando o carregamento passou de 300 ms; se veio do cache, aparece direto.
- **Splash** (`index.html:51-55`): o crachá balança em loop durante o carregamento. Está permitido e respeita "reduzir movimento". **Fio condutor:** o crachá do splash é o mesmo do puxar para atualizar e do estado vazio.

#### 4.15 Login, Cadastro e Onboarding
- *Hoje:* feixe e letreiro só no computador (`AllAccessAuth.jsx:28,54` com `LITE_MOTION`); o Cadastro tem "sua credencial vai sendo montada" (`SignupNew.jsx:101-110`) sem movimento; os passos do Onboarding sempre entram da direita (`Onboarding.jsx:173-180`), inclusive ao voltar; no fim, um `Sparkles` flutua em loop no computador (`:426`).
- *Proposta:*
  - no **Cadastro**, cada letra nova do nome na credencial faz *estala* sutil (`scale` 1.04→1, 120 ms) e, ao criar a conta, a credencial é **perfurada**: o furo aparece com `scale` 0→1 e ela BALANÇA (pendurada pela 1ª vez);
  - no **Onboarding**, a direção segue o botão (voltar = da esquerda) e a barra de progresso enche por `scaleX`;
  - no último passo, sai o `Sparkles` e entra o crachá completo com BALANÇA + ACENDE;
  - tudo passa a respeitar o "reduzir movimento" (problema 3).

---

### 5. As 15 melhores ideias "uau" que custam pouco

Ordem = impacto ÷ custo. Todas usam só `framer-motion` + o canvas do `FeedbackLayer`. Custo: **P** (<1 h), **M** (meio dia).

**1. Crachá no cordão ao puxar para atualizar** (M). Em `PullToRefreshIndicator.jsx`, a pílula dá lugar a um mini-crachá (40×52, a mesma arte do `EmptyState`) pendurado por um cordão rosa que sai da barra do topo.
- *Puxando:* o cordão estica (`scaleY` = `pullDistance/threshold`, origem no topo) e o crachá desce.
- *No limiar:* o crachá vira de leve (rotate 8°) e diz "SOLTE"; haptic light (já existe, `usePullToRefresh.js:67-69`).
- *Soltou:* BALANÇA (mola 140/7); enquanto atualiza, uma faixa clara passa pelo código de barras (espera = loop permitido).
- *Pronto:* sobe de volta (`y −60`, 200 ms).
- *Menos movimento:* o crachá aparece parado com "Atualizando…".

**2. CHEGUEI acende a luz** (P). Em `ModoPalcoActions.jsx:153-168`.
- Ao tocar, o botão TOCA, um halo amarelo atrás dele ACENDE (`scale` 1→1.5, `opacity` .5→0, 450 ms) e haptic `confirm`.
- O botão sai com `scale .9 + opacity 0`. O contador "Em cena" entra com `y 12→0`, e o BATER SAÍDA rosa sobe por baixo (`layout`).
- O toast continua, mas **sem** o ✓ central: a própria tela já mostra a mudança.
- *Menos movimento:* troca instantânea + haptic.

**3. BATER SAÍDA vira o crachá** (M). A caixa do turno VIRA (rotateY 180°, mola 260/24) e mostra o verso, que é o recibo do dia: "SAIU 23:40 · 11 h · R$ 650", com CONTA no R$, e por baixo "TURNO ENCERRADO — BOM SHOW!". Tocar no verso desvira. Haptic `confirm`. *Menos movimento:* cross-fade para o verso. Esse é o "cartão virando para mostrar o verso" do pedido, no momento mais emocional do dia de trabalho.

**4. Números contando na Home** (P). `AnimatedStatValue` em `PipelineFinanceiro.jsx:76,88-90`, só na 1ª entrada da sessão; nas atualizações, conta a partir do valor anterior (o componente já faz isso). A barra "% caiu na conta" por `scaleX`. Com "valores ocultos", nada conta (•••••). *Menos movimento:* já tratado no componente.

**5. Luz de palco + confete no Recebi e na meta batida** (P). Novo `kind: 'stage'` no `FeedbackLayer`: dois feixes (o desenho do `aa-beam` de `index.css:405`) cruzam a tela uma vez (`rotate` −18°→18° e `opacity` 0→.8→0, 700 ms), e logo depois vem o confete que já existe.
- *Gatilhos:* `PaymentConfirmModal.jsx:88`, baixa em Pendências, baixa pelo Roadie e a 1ª vez no mês em que `MetaMensalBar` cruza 100%.
- *Haptic:* `success`, uma vez só (corrigir a duplicação).
- *Menos movimento:* nada visual além do toast.

**6. Pílula amarela que desliza na barra de baixo** (P). `layoutId="nav-pill"` no tracinho (`AppLayout.jsx:63,195`) + *estala* no ícone. É o item 6 do plano e o mais "nativo" de todos.

**7. Um componente de abas com pílula deslizante** (M). Um `<PillTabs>` com `layoutId` por grupo, usado no detalhe do trabalho (`EventDetailModal.jsx:1253-1272`), no Dinheiro (`AllAccessDinheiro.jsx:345`), nas Pendências (`Pendencias.jsx:158-171`) e nas Metas. A pílula escorrega (mola 500/38) e o texto troca de cor junto. Haptic light. *Menos movimento:* só a troca de cor.

**8. Deslizar com resposta elástica e "estalo"** (P).
- No `SwipeRow.jsx`, guardar o lado e, ao cruzar `LIMIAR` durante o arraste (`onDrag`), disparar `haptics.medium` **uma vez** e *estala* no rótulo ("RECEBI" cresce para 1.1). Voltar abaixo do limiar desarma.
- Hoje a vibração só vem depois de soltar (`:57`).
- Levar o `SwipeRow` para a lista da Agenda (Recebi/Cobrar).
- *Menos movimento:* o deslizar já é desligado (`:48`). Precisa de botões visíveis como alternativa; hoje a ação some.

**9. A Agenda segue o dedo** (P). Guardar a direção em `goToNextMonth`/`goToPreviousMonth` e envolver a grade em `AnimatePresence mode="popLayout" custom={dir}` com chave por mês: `x: dir*32 → 0` e `opacity`, 200 ms. Aplicar a mesma direção ao painel do dia (`AllAccessCalendar.jsx:243-245`). Haptic light na troca de mês. *Menos movimento:* `opacity`. **Atenção ao S158:** a chave fica no bloco da grade, nunca na `location`.

**10. Estado vazio: o crachá balança, e tocar balança de novo** (P). Em `EmptyState.jsx:24-28`: `transformOrigin: '50% 0'`, entrada `rotate −14 → 0` com mola 120/5 (2 a 3 balanços) e `onTap` dando `rotate` 10°, que assenta sozinho, + haptic light. Aparece em todas as listas vazias, o que dá muito charme por pouco código. *Menos movimento:* parado.

**11. O ✓ de salvar vira carimbo** (P). Em `FeedbackLayer.jsx:81-103`: a entrada passa de `scale .6→1` para `scale 1.35→1` + `rotate −10→−3` (mola 500/18), como um carimbo "OK" na credencial, e o traço do ✓ se desenha em seguida (já existe). *Menos movimento:* já tratado (`:85, 98`).

**12. Campo com erro treme** (P). Um helper `shake(ref)` com `animate(el, { x: [0,-6,6,-4,4,0] }, { duration: .3 })` + `haptics.error`, chamado no `validate` de Novo trabalho, Horas, Despesa e Onboarding (`Onboarding.jsx:78-95`). É o retorno de erro mais claro no iPhone, onde não há vibração. *Menos movimento:* só a borda rosa.

**13. Ciclo do trabalho: a linha enche e a bolinha estala** (P). No `LifecycleBar` (`EventDetailModal.jsx:100-140`):
- quando um passo passa a `done`, o conector anterior enche por `scaleX` 0→1 (300 ms, `origin-left`) e a bolinha *estala* (.6→1.15→1);
- o próximo passo dá **um** "cutucão" (`scale` 1→1.2→1) ao abrir o detalhe, no lugar do `animate-pulse` em loop (`:124`);
- haptic success no passo concluído.

**14. O mapa acende os estados** (M). Na 1ª abertura do Mapa na sessão, os estados visitados acendem em sequência (30 ms entre eles). Um `<path>` de luz por cima faz `opacity` 0→1, porque animar `fill` não é transform/opacity. Estado **novo** desde a última visita (lista em `localStorage`): ACENDE de 600 ms + haptic light + rótulo "NOVO". É o item 10 do plano. *Menos movimento:* estados já acesos.

**15. Conquista: o selo cai pendurado e vira** (M). Em `Goals.jsx:64-136`, trocar as 12 partículas por: o selo cai preso a um cordão (BALANÇA), VIRA mostrando o verso com o nome da conquista, e chama `confetti()`. Mover a detecção para fora de Metas (ex.: depois de salvar um trabalho), para a festa acontecer **na hora** e não quando a pessoa abrir Metas. Tirar o loop do ícone (`:112-114`). *Menos movimento:* cartão parado + haptic success.

**Fora do top 15, mas baratas:** toast de erro treme; gaveta "Mais" arrastável; selo do Roadie estala; letras da credencial no Cadastro; kanban com `layout`.

---

### 6. Ordem e medição

1. **Faxina** (problemas 1, 2, 3, 5, 6, 10): tira peso antes de pôr vida.
2. **Tokens** (`motionTokens.js`), `useFirstEntry` e mapa de haptics.
3. **Lote "toque"** (nº 6, 7, 8, 11, 12, 13): é o que se usa todo dia.
4. **Lote "palco"** (nº 1, 2, 3, 4, 5, 10): os "uau".
5. **Lote "colecionar"** (nº 9, 14, 15).

Medir com `e2e/perf/startup.spec.js` antes e depois (o plano exige que a abertura não piore) e testar no iPhone real a VIRA (perspective + backface têm *bugs* históricos no Safari) e a direção da gaveta.

**Testes que podem quebrar:**
- `data-testid="save-check"` (`FeedbackLayer.jsx:83`): manter;
- `gaveta-puxador`, `despesa-linha`, `em-cena`, `ciclo-*`: manter as ids;
- e2e que esperam o texto "TURNO ENCERRADO — BOM SHOW!": ele continua no verso.

---

### 7. Perguntas que só o Guih responde

1. Qual é a "tela de mostrar credencial"? Tratei como o Crew Pass do Perfil. Existe ou vai existir uma tela cheia para mostrar a credencial do evento na portaria?
2. O verso do crachá na SAÍDA pode mostrar o **cachê do dia** na tela? Ou, por estar no palco com gente em volta, deve respeitar "ocultar valores" e só mostrar as horas?
3. No celular, o confete e a luz de palco são bem-vindos **no meio do evento** (Recebi durante o trabalho)? Ou prefere guardar a festa para fora do horário do turno?
4. Quer um ajuste no Perfil "Animações: completas / leves / desligadas" além do "reduzir movimento" do sistema?
5. Prioridade entre o **verso do crachá na SAÍDA** (nº 3) e o **crachá no puxar para atualizar** (nº 1): qual entra primeiro?

---

### 8. Glossário encontrado

- **All Access:** a identidade visual: preto `#0a0a0a`, amarelo de credencial `#ffd400`, rosa de alerta `#ff2e88`, títulos em Anton (`font-poster`).
- **Credencial / crachá / Crew Pass:** o cartão amarelo com furo do cordão. Aparece na logo, no Próximo Show, no cabeçalho do detalhe, no Perfil e no estado vazio.
- **CHEGUEI / BATER SAÍDA:** os botões gigantes de entrada e saída do turno do dia (`ModoPalcoActions.jsx`).
- **Em cena:** o contador ao vivo desde o CHEGUEI; passa de 12 h → hora extra.
- **Cachê / diária:** o valor do trabalho e o valor por dia (`computeWorkDay`, `workDay.js`).
- **Pendências:** a fila do que falta resolver (receber, horas, saída aberta, nota).
- **Dar baixa / Recebi:** confirmar que o dinheiro entrou; dispara o confete.
- **Roadie:** o assistente de IA com ações confirmáveis.
- **`LITE_MOTION`:** o modo leve (celular, aparelho fraco, economia de dados ou reduzir movimento). Corta loops do framer, mas não os de CSS.
- **`FeedbackLayer`:** a camada global do ✓ e do confete, por evento `bp:feedback`.
- **`SwipeRow`:** a linha deslizável (Despesas, Pendências).
- **Ciclo do trabalho:** Agendado → Realizado → Horas → Pago.
