# 00 — O app e o dono

> Manual de referência para conselheiros e agentes. Escrito em 02/12/2026.
> Fontes: código em `src/` e `supabase/`, `docs/*.md`, `AGENTS.md`, `CLAUDE.md`, `git log`,
> a branch `chore/conselho-opensource` (ata da reunião 1) e o resumo dos docs do Projeto no claude.ai
> (que não dá para abrir daqui; está marcado como "resumo do Projeto").
> Regra deste arquivo: só o que foi conferido. Dedução está marcada "(a confirmar)".
> Quando doc e código discordam, vale o código, e a diferença está registrada.

---

## 1. Em uma frase

O Backstage Pro é um **app de celular (PWA)** para o **freelancer técnico de eventos no Brasil**
(luz, som, vídeo, palco) controlar a própria vida de trabalho: **agenda de shows, horas, cachê,
hora extra, despesas, quem deve, cobrança, nota fiscal/MEI e metas**. É controle pessoal. Não é
ferramenta de produtora.

- Produção: https://backstage-pro-beta.vercel.app
- Repositório: `guihnoo/backstage-pro` (GitHub). Backend: Supabase. Front: Vercel.
- Nome do pacote ainda é `backstage-pro` versão `0.0.0` (`package.json`).

---

## 2. Por que foi criado e para quem

### 2.1 O dono

- **Guih** — técnico de iluminação de shows, eventos e corporativo, em Campinas/SP, que também programa.
  Ele é ao mesmo tempo **o dono do produto e o usuário principal**: as regras de negócio vêm da rotina dele
  (ex.: "regra do dono, 17/10/2026" em `supabase/migrations/041_alimentacao_por_cliente.sql:2`;
  "Regras de negócio (dono do produto, 13/10/2026)" em `src/lib/workDay.js:4`).
- Testa no **iPhone** (vários itens do backlog pedem "Guih testar no iPhone", `docs/RELATORIO_VIDA_APP.md:923`)
  e manda prints dos erros ("print do Guih, 20:44", `docs/RELATORIO_VIDA_APP.md:200`).
- No Conselho, a cadeira humana é "**Guih** (o freelancer de verdade, decide)" (`.claude/CONSELHO.md` na branch
  `chore/conselho-opensource`).

### 2.2 A persona real

Freelancer técnico de evento (luz, som, vídeo, palco), MEI ou autônomo, que trabalha para várias produtoras e
locadoras. O que o código e os docs mostram da rotina dele:

| Situação da rotina | Onde aparece no app |
|---|---|
| A produtora chama **pelo WhatsApp** com data, horário de chegada, local e cachê | "Colar do WhatsApp" no Novo trabalho; exemplo no campo: *"Show dia 25/10, chegada 16h, das 21h às 23h, Allianz Parque - São Paulo/SP, cachê R$ 900"* (`src/components/events/PasteMessagePanel.jsx`) |
| Recebe uma **credencial** (crachá/QR) do evento | "Foto da credencial · A IA lê e preenche" (`PasteMessagePanel.jsx:136`); decisão de 30/11 de guardar a foto da credencial (ainda não feito, ver §7) |
| Job de **vários dias** (montagem, show, desmontagem) | `start_date`/`end_date`; escolha de cachê **por dia** (`src/components/hours/DayChoicePicker.jsx:7`: "sexta hora extra, sábado dobra"); Google traz eventos com palavras como "show, montagem" (`RELATORIO_VIDA_APP.md:165`) |
| Jornada longa, **saída de madrugada** | jornada padrão 12 h (`src/lib/workDay.js:15`); horário que vira a noite soma +24 h (`workDay.js:55`); botão gigante **BATER SAÍDA** (`src/components/home/ModoPalcoActions.jsx:181`) |
| Ganha **cachê por diária**, às vezes **hora extra**, **meio cachê** ou **dobra** | `src/lib/workDay.js` (regra única) |
| Faz **várias funções** com cachê diferente (ex.: luz R$ 850, vídeo R$ 950) | "Minhas funções e cachês" no Perfil (`profiles.role_rates`), ideia #109 |
| **Alimentação**: o cliente reembolsa, paga no local, ou sai do bolso | `meal_policy` (`041_alimentacao_por_cliente.sql:3-5`) |
| **Deslocamento** de carro | despesa "Quilometragem (km)" (km × valor, ida e volta), ideia #112 |
| Leva **equipamento** próprio e precisa conferir o que voltou | "Equipamento" na janela do trabalho (Ida/Volta, "Falta voltar"), "Meu kit" no Perfil, ideia #113 |
| Recebe **uma vez só**, normalmente 5 a 15 dias depois do job | "pagamento é sempre único" (`docs/IDEIAS_PENDENTES.md`, linha "Pagamento parcial ❌"); lembrete a partir do 10º dia (`src/lib/pendencias.js:17`) |
| Precisa **cobrar** sem constrangimento | mensagem de cobrança pronta no WhatsApp (`src/lib/whatsapp.js:26`), PIX copia-e-cola, link público de fechamento |
| Emite **NF** como MEI e paga **DAS** | aba Fiscal do Dinheiro, `MEI_LIMIT = 81000` e DAS 2026 (`src/lib/meiConstants.js:6-9`), atalho para o Emissor Nacional (`nfse.gov.br`) |
| Usa **Google Agenda** | sincronização a cada 15 min; do Google só entram "eventos e shows, nunca compromisso pessoal" (`RELATORIO_VIDA_APP.md:342`) |
| Às vezes **sem sinal** no local do show | fila offline (IndexedDB) e CHEGUEI que funciona sem sinal (`RELATORIO_VIDA_APP.md:324`) |

### 2.3 O problema que resolve

Antes do app (dedução a partir das regras, a confirmar com o Guih): agenda no WhatsApp/Google, horas na cabeça,
cachê e hora extra calculados à mão, dinheiro a receber esquecido, nota fiscal atrasada.

O app resolve, nesta ordem de dor (fontes: resumo do Projeto e `docs/BACKSTAGE_PRO_GUIA_COMPLETO.md:79-84`):
1. **Quanto eu tenho a receber e de quem** (A receber, Pendências, cobrança pronta).
2. **Quanto vale cada dia** (horas → cachê, hora extra, meio cachê, dobra, por dia).
3. **Números que batem** entre telas (a dor nº 1 de agosto/2026; resolvida com regra única em 09/10).
4. **Fechar o trabalho para o cliente**: PDF de fechamento, relatório só de horas, link público com PIX.
5. **Fiscal**: NF pendente, conferência da NF com o app, limite MEI, resumo de IR.

### 2.4 Os 3 momentos mágicos (resumo do Projeto)

1. **4 h da manhã**: um toque na saída lança as horas e a hora extra. No código o botão se chama
   **BATER SAÍDA** (não "Saí"), e depois de 12 h o contador mostra "Passou de 12 h · conta hora extra"
   (`ModoPalcoActions.jsx:37`).
2. **Ao abrir**: horas que faltam ficam só na faixa rosa de Pendências (desde 06/12/2026; a faixa `HomeMonthSummary` saiu).
3. **Dia seguinte ao vencimento**: mensagem de cobrança pronta. Hoje: lembrete a partir do 10º dia após o fim
   do job, sem vencimento explícito (`docs/RELATORIO_VIDA_APP.md:970-972`), e botão "Cobrar" com
   `buildChargeMessage`.

---

## 3. Escopo

### 3.1 O que É

- Controle pessoal do freelancer: eventos do mês, financeiro, agenda, metas, horas extras (resumo do Projeto, 16/10).
- Documentos que o freelancer manda ao cliente **para receber**: fechamento (PDF e link público), relatório de horas,
  orçamento em PDF, contrato PDF, recibo PDF, mensagem de cobrança, disponibilidade do mês.
- Fiscal do próprio freelancer: NF por trabalho (com leitura por IA), MEI/DAS, IR.
- Um assistente (Roadie) que lê a conta e **prepara** ações; o usuário confirma.

### 3.2 O que NÃO é (decidido)

| Não é / não terá | Fonte |
|---|---|
| Ferramenta para produtor/contratante | resumo do Projeto (16/10): "NÃO é para produtor/contratante" |
| Equipe: convidar colegas para o mesmo show | `docs/IDEIAS_PENDENTES.md` #114 ❌ "não sugerir de novo" (22/10) |
| Pagamento parcial | `IDEIAS_PENDENTES.md` ❌ "pagamento é sempre único — não sugerir" (07/11) |
| Compromisso pessoal vindo do Google | `RELATORIO_VIDA_APP.md:342` |
| Rateio artificial de cachê fechado entre dias | `docs/FINANCEIRO_DETALHADO.md` ("Cachê fechado não é rateado artificialmente") |
| Gravar dinheiro sozinho | "Recibo/Recebi exige valor e data explícitos… Nenhum caminho grava automaticamente cachê ou hoje como depósito" (`FINANCEIRO_DETALHADO.md`, atualização 30/10) |
| Produtor / "quem chamou" | **adiado** (PR #31, branch `feat/produtor-quem-chamou`, migração 053 só nessa branch) |
| Apple Wallet, Sentry SDK, Leaflet/tiles, selo holográfico, km por estrada | cortados pelo "advogado do diabo" na reunião 1 (30/11) |

### 3.3 Mudança de escopo ao longo do tempo (registrar)

- Em maio–agosto/2026 o app se descrevia para "técnicos de som, iluminadores, fotógrafos, videógrafos, DJs,
  produtores" e "CRM leve", "plataforma de referência" (`docs/BACKSTAGE_PRO_GUIA_COMPLETO.md:33,47-53,77`;
  `STRATEGIC_ANALYSIS_REPORT.md`).
- Em 16/10 o escopo foi estreitado para **controle pessoal do técnico** (resumo do Projeto).
- O código ainda carrega a fase larga: 11 áreas de atuação no onboarding (`src/lib/categoryConfig.js`: Som,
  Iluminação, Fotografia, Vídeo, DJ, Produção, Cenografia, Hospitalidade, Segurança, Hospedagem, Palco/Rigging),
  Kanban de negociação, CRM de interações, score de pagamento. Não são proibidos, mas não são o foco.

---

## 4. Princípios de produto

1. **Velocidade antes de tudo.** "Prefiro feio e instantâneo a neon lindo que demora" (resumo do Projeto).
   Metas da reunião 1: JS inicial da "/" ≤ 300 KB gz, LCP no 4G ruim ≤ 3,0 s, segunda abertura ≤ 1,5 s,
   nenhuma tarefa longa > 200 ms, fontes ≤ 100 KB servidas pelo app. Medição de 30/11: 356 KB gz, LCP 4,0 s
   ("/") e 5,2 s (`/calendar`).
2. **O momento crítico é a saída de madrugada**: uma mão, no escuro, cansado. Botões grandes, um por vez
   (CHEGUEI amarelo → BATER SAÍDA rosa, `ModoPalcoActions.jsx:137`), áreas de toque ≥ 44 px
   (`src/index.css:422`, `@media (pointer: coarse)`).
3. **Uma regra só para cada número.** Nunca recalcular dinheiro na tela:
   - dinheiro recebido/previsto: `src/lib/financeMetrics.js` (recebido por `paid_date`; previsto pela data do show;
     despesa por `expense_date`; horas pelo dia trabalhado);
   - horas e cachê do dia: `src/lib/workDay.js`;
   - "show feito": `isDoneEvent` (`src/lib/eventFinance.js:18`); "a receber": `isReceivableEvent` (`eventFinance.js:24`);
   - pendências: `src/lib/pendencias.js`;
   - Agenda: `src/lib/calendarAgenda.js`.
4. **O app prepara, o usuário confirma.** Roadie: "liberdade padrão: preparar e o usuário aprova"
   (`docs/AGENT_LOG.md`, Roadie fase 1, 08/11); ações só gravam no "Confirmar". Recebimento exige valor e data.
5. **Escolha do usuário, não automática**, para meio cachê/dobra e hora extra (resumo do Projeto, 13/10).
   Atenção à nuance no código (§8, armadilha 6).
6. **Não inventar dado.** Data de recebimento reconstruída fica marcada como "estimada" (`paid_date_meta`,
   migração 047); pago sem valor fica separado ("Pago sem valor") e fora do "Entrou no mês".
7. **Funciona sem sinal.** Fila offline e sincronização silenciosa; banner só quando está sem internet.
8. **Privacidade.** Ocultar valores em todo o app (`useFinancialVisibility`, "isVisible"); IA só lê a credencial
   quando o usuário pede (decisão de 30/11); excluir conta existe (`delete-account`, digitar EXCLUIR).
9. **Grátis primeiro.** Senha vazada via Pwned Passwords "grátis" (PR #19); relator de erros próprio "sem Sentry";
   CI no GitHub Actions "(grátis)"; conselheiros open source "nada aqui custa dinheiro" (`.claude/CONSELHO.md`).
10. **Menos é mais.** Conselho #4 (30/11): enxugar (42 arquivos mortos; Agenda de 5 para 3 visões).
    "Advogado do diabo" pergunta "precisa mesmo?" antes de cada item.

---

## 5. Princípios de design (visual All Access)

Desde 20–21/10/2026 o app inteiro usa o visual **All Access**: "visual de quem carrega rack" — case de estrada,
fita gaffer, credencial de bastidor. Substituiu o tema antigo "Neon Bastidor" (roxo/âmbar, vidro azulado).

### 5.1 Tokens (decididos na reunião 1, 30/11)

| Token | Hex | Papel |
|---|---|---|
| `aa-pass` | `#FFD400` | amarelo do laminado ALL ACCESS (ação principal, destaque) |
| `aa-cue` | `#FF2E88` | rosa: atenção / a receber (texto **preto** sobre rosa) |
| `aa-stage` | `#0A0A0A` | fundo |
| `aa-case` | `#161616` | cartão |
| `aa-line` | `#2A2A2A` | borda |
| `aa-ink2` | `#A8A8A8` | texto secundário (mínimo `#888`) |

- Fontes: **Anton** (`font-poster`) para nome do show e da cidade; **Space Mono** (`font-tag`) para dados
  "impressos"; **Archivo** para o resto (`tailwind.config.js:14-15`). JetBrains Mono sai. Decidido: fontes
  servidas pelo próprio app.
- Cantos: 18 (passe) / 12 (cartão) / pílula. Botões em pílula; amarelo com texto preto; apagar em rosa.
- Elementos de credencial: furo do cordão, picote com canhoto, faixa de função, código de barras, selo.
- Logo (23/10): **Credencial horizontal** — crachá claro na fita rosa, faixa amarela ALL ACCESS, BACKSTAGE preto,
  PRO rosa, código de barras (`RELATORIO_VIDA_APP.md:292`).

### 5.2 Regras de movimento

- Só `transform` e `opacity`; entradas 150–300 ms; nada > 400 ms; listas animam só os primeiros itens;
  sem loop fora da abertura/carregamento; tudo respeita "reduzir movimento" e a regra de economia
  `src/lib/liteMotion.js` (`docs/PLANO_VIDA_E_ANIMACAO.md` §3).
- Vocabulário aprovado (reunião 1): credencial puxada do cordão; passe que cresce do Início até o trabalho
  (`layoutId`, "**o** momento marcante do app"); CHEGUEI com mola e vibração; indicador amarelo deslizando nas
  abas; ✓ de salvar em 350 ms; gaveta que entra por baixo.
- **Onde não animar**: credencial mostrada na entrada do evento, troca de página, valores ocultos, listas longas
  ao rolar, loops no celular, telas de carregando/offline.
- Guih quer **mais** animação/interação (decisão 30/11), mas dentro desse orçamento.

### 5.3 Texto e linguagem

- Interface e docs em **pt-BR simples**, sem jargão técnico. A aba financeira se chama **Dinheiro** (rota
  `/reports`); o evento aparece como **trabalho** ("Novo trabalho") e **show** ("Próximo show").
- Erros do Supabase traduzidos (`src/lib/authErrors.js`). Valores sempre em R$ com `parseBRL`.
- Termos rejeitados pelo Guih: "**portaria**" (usar "Mostrar credencial"), "**Contrarregra**" (nome do assistente
  virou Roadie).

---

## 6. Linha do tempo

Observação: o clone local é **raso** (`git rev-parse --is-shallow-repository` = true). A branch atual tem
**84 commits** visíveis (90 somando todas as branches locais), o mais antigo de **22/10/2026**. A numeração dos PRs
recomeça em **#1 em 29/10/2026** (possível repositório novo; a confirmar). O antes disso vem dos docs.

### 6.1 Origem (até maio/2026)

- O app nasceu no **Base44** (gerador de apps): o `README.md` ainda diz "Base44 App … created automatically by Base44".
- 09/05/2026: `RESUMO_EXECUTIVO.md` — nota 6/10, "Não é PWA", 0% de testes.
- 11/05/2026: `STRATEGIC_ANALYSIS_REPORT.md` — "60% implementado", tema imersivo, Modo Palco já existia.

### 6.2 Junho/2026 — saída do Base44 e explosão de funções (sessões S1–S190)

- 05/06: Google OAuth, mapa do Brasil, scroll/z-index (a hierarquia oficial nasceu aqui), páginas legais.
- 06/06: hooks Supabase no lugar do Base44 (S1/S2, migração 008); Storage próprio (`uploadFile.js`).
- 09–17/06: PDF de fechamento, Empresa × Pessoa, Kanban, CRM, PIX copia-e-cola, contrato/recibo PDF, IR,
  heatmap, busca global, acessibilidade (S132–S138), atalho para NF-e.
- 19/06: NF-e lida por IA (Gemini, `analyze-nfe`).
- 20/06: Home em 3 blocos; barra de baixo de 7 para 4 abas.
- 25/06: offline fase 2 (IndexedDB + fila), haptics, esqueletos.

### 6.3 Agosto/2026 — revisão de produto

- 28/08: `docs/PLANO_REVISAO_GERAL.md` e `docs/BACKSTAGE_PRO_GUIA_COMPLETO.md`. Guih disse: "funciona, mas nem tudo";
  "muita informação na tela"; dores: Google, offline, **números que não batem**, push.
- Decisões aprovadas: modelo de competência (recebido por `paid_date`, previsto pela data do evento, etc.);
  os 7 status de evento ficam; usar `??` (não `||`) em dinheiro.

### 6.4 Outubro/2026 — regras, visual novo, ideias

| Data | Marco |
|---|---|
| 09/10 | Projeto sai do OneDrive para `C:\dev\backstage-pro`; `financeMetrics.js` (números iguais em todas as telas) |
| 13/10 | Regras de horas e cachê (Conselho #1) → `workDay.js` |
| 16/10 | Escopo: controle pessoal do freelancer |
| 17/10 | Regra da alimentação por cliente (migração 041) |
| 19–20/10 | Decisões no Projeto; visual All Access entregas 1–6 (agente Antigravity) e "All Access v2.0" publicado; manual da "software house autônoma" (n8n + WhatsApp + GitHub, `docs/EMPRESA_AUTONOMA_SOP.md`) |
| 21/10 | Entregas 9–15 + auditoria visual publicadas; **Google Agenda v2** no ar (sincroniza a cada 15 min) |
| 22/10 | CHEGUEI corrigido + varredura de 438 destinos/392 cliques, publicado (`03ee64a`); "Excluir minha conta"; ideias #106–#113 (colar WhatsApp, modo entrada/saída, foto da credencial, funções, orçamento, km, equipamento) |
| 23/10 | Nova logo: Credencial horizontal; abertura animada |
| 29–30/10 | Financeiro detalhado (agente Codex), PR #1/#2; regra do 10º dia; migração 047 |

### 6.5 Novembro/2026 — Pendências, Roadie, auditorias

| Data | Marco |
|---|---|
| 07/11 | PR #3: escolha por dia (meio/cheio/dobra + hora extra), A receber que não zera na virada, conferência da NF, relatório só de horas, conserto dos avisos desligados |
| 08/11 | PRs #4–#11: varredura; **Pendências** + lembretes; Dinheiro no visual novo; design lotes 1–3; Mentor vira **Roadie** (fases 1–3: cartões proativos, ações com confirmação, **Escala do dia**) |
| 10/11 | PR #13: confirmar recebimento não perde o valor; auditoria de formulários e R$ |
| 24–25/11 | PR #15/#16: despesas "quem paga", recibo lido pela IA |
| 28–29/11 | PRs #17–#25: PIX com +55, deslocamento, CHEGUEI para vários trabalhos no dia, senha vazada, Roadie R1 + voz, **catálogo de empresas**, auditoria fase 2 |
| 30/11 | PRs #26–#30: hotfix "Oops" do Início (`clients.company`), Google "trazer shows", Perfil/senha. **Conselho #4** e **Conselho Open Source — Reunião 1**. PR #31 (produtor) fica para o futuro |

### 6.6 Dezembro/2026

- 02/12: branch atual `fix/seguranca-arquivos-ia` com mudanças **não commitadas** (edge functions de IA,
  `_shared/safeIo.ts`, `clearDeviceData.js`, migração `054_seguranca_funcoes_e_regras.sql`) — fase 2 "Segurança
  urgente" da reunião 1. Não mexer. Missão "conhecimento" do Conselho.

---

## 7. Glossário (mundo do freelancer + app)

Formato: **termo** — significado — onde aparece.

### 7.1 Trabalho e horas

- **Trabalho / job / show / evento** — a mesma coisa: um serviço contratado, de 1 ou mais dias. Tabela `events`.
  UI: "Novo trabalho" (botão ➕ central, `AppLayout.jsx`), "PRÓXIMO SHOW" (`Home.jsx:296`).
- **Diária** — um dia de trabalho. Também a meta "diárias do mês" = **dias únicos** trabalhados (`diarias_count`),
  não número de eventos. UI: Metas, Início (`MetaMensalBar`), Perfil.
- **Jornada padrão** — 12 h por dia (`workDay.js:15`). Meia jornada = 6 h (`workDay.js:16`).
- **Cachê** — o valor que o usuário digita, **por dia** de evento (`daily_cache_value`; ordem de leitura em
  `workDay.js:85`). Pode vir do cachê padrão da função (`role_rates`).
- **Hora extra** — só conta se marcada; a partir de 12 h no dia; valor da hora = cachê / 12
  (`workDay.js:176`). UI: "Contar hora extra neste dia" (`DayChoicePicker.jsx:41`).
- **Meio cachê** — metade do cachê do dia (fator 0,5, `workDay.js:136`). O resumo do Projeto chama de "meia dobra";
  na tela o nome é "**Meio cachê**" (`DayChoicePicker.jsx:3`). Ver Perguntas em aberto.
- **Cachê cheio** — fator 1.
- **Dobra** — 2× o cachê do dia (`workDay.js:138`).
- **Modelo de pagamento** — `HORAS_EXTRAS` ou `MEIO_CACHE_E_DOBRA` por trabalho (`workDay.js:19-20`);
  calculadora "Meio cachê / dobra" (`CacheCalculator.jsx:19`).
- **Escolha por dia / regime** — cada dia do trabalho tem a sua escolha (½ · 1 · 2 + hora extra). Ligada desde
  08/11 (`REGIME_POR_DIA_ATIVO`, `workDay.js:117`). Começa em "auto" (ver armadilha 6).
- **12 h automáticas** — botão que preenche 12 h nos dias sem registro (`src/lib/applyAuto12Hours.js:12`). Não roda
  mais sozinho ao abrir (`AppLayout.jsx:87`). Dia fechado assim aparece em âmbar no detalhe.
- **CHEGUEI** — botão amarelo gigante que registra a entrada no trabalho de hoje; depois vira contador
  "em cena" (`ModoPalcoActions.jsx:164`). Um CHEGUEI por trabalho do dia, na ordem do horário (`Home.jsx:172`).
- **BATER SAÍDA** — botão rosa que registra a saída (`ModoPalcoActions.jsx:181`). O resumo do Projeto chama de "Saí".
- **Em cena** — tempo desde o CHEGUEI ("4 h 12 min em cena", `ModoPalcoActions.jsx:15`).
- **Modo Palco** — estado do card do próximo show quando o show é agora (`ProximoShow.jsx:90,193`).
- **Saída aberta / saída esquecida** — entrou e não saiu; lembrete 12 h depois e a cada 3 h (`pendencias.js:18`,
  `send-push-digest`, migração 048).
- **Registrar horas** — janela/gaveta de horas (ficha completa) ou **modo ponto** "só entrada e saída"
  (`profiles.work_log_mode = 'ponto'`, `ProfileSimple.jsx:82`; `src/components/hours/PontoFields.jsx`).
- **Montagem** — dia(s) de preparar o palco antes do show (jargão; no app só aparece como palavra-chave sugerida
  para trazer do Google).

### 7.2 Dinheiro

- **A receber** — trabalho **já feito** e não pago (`isReceivableEvent`). Show futuro é previsão, não dívida
  (`docs/AUDITORIA_PAGINAS.md:241`). Cor: rosa. Soma também meses anteriores (não zera na virada).
  UI: Início (bloco DINHEIRO), Dinheiro › "Empresas · A receber", Pendências.
- **Recebido / Entrou no mês** — pelo dia do pagamento (`paid_date`) e valor final (`paid_amount`)
  (`financeMetrics.js:84-120`).
- **Faturamento do mês** — trabalhos encerrados no mês (competência do show).
- **Vai render** — estimativa do trabalho no formulário, só aparece com as datas escolhidas
  (`EventForm.jsx:990`).
- **Dar baixa / Recebi** — confirmar recebimento com valor e data (`PaymentConfirmModal`; em lote nas Pendências,
  `buildBaixaUpdate`, `Pendencias.jsx:85`). Atalhos "Valor da nota", "Valor do app", "Recebi hoje".
- **Data estimada** — recebimento antigo sem data, reconstruído como fim do job + 10 dias e marcado
  (`AllAccessDinheiro.jsx`, `dateSource`).
- **Pago sem valor** — marcado pago sem valor recebido; fica fora do "Entrou no mês" (Pendências, Dinheiro › Conferência).
- **Cobrar / cobrança** — mensagem pronta no WhatsApp (`whatsapp.js:26`).
- **PIX** — chave no Perfil; copia-e-cola/QR com padrão BACEN (`src/lib/pixKey.js`, `pixPayload.js`).
- **Despesa / quem paga** — "cliente reembolsa" (entra no a receber), "cliente paga na hora", "eu pago"
  (`src/lib/expenseControl.js:7`). **Reembolso**, **Quilometragem (km)**, **Deslocamento de ida, antes do evento**.
- **Alimentação** — reembolso / pago no local / custo próprio, padrão por cliente (`meal_policy`).
- **Dinheiro** — aba principal financeira (rota `/reports`), abas: Mês, Empresas · A receber, Calendário,
  Comparações, Próximos meses, Conferência, Fiscal, Análise (`src/components/reports/AllAccessDinheiro.jsx:12`).
- **Conferência** — aba que mostra pagos sem valor e horas para checar.

### 7.3 Fechamento e documentos

- **Fechamento** — o resumo final do trabalho para o cliente pagar: dias, horas, cachê, extras, alimentação,
  reembolsos, total, vencimento, PIX. Existe como PDF (`src/lib/EventPDFDocument.jsx`) e como **link público
  sem login** `/fechamento` (`src/routes.jsx:121`, `src/lib/closingShareLink.js:6-9`). No link o cliente toca
  "**Já paguei · avisar …**" (`PublicClosingPage.jsx:407`, migração 042).
- **Relatório de horas** — PDF só com dias, entrada/saída, horas, H.E. e tipo da diária, **sem valores**.
- **Orçamento em PDF** — para a produtora antes do show, validade de 7 dias (#111).
- **Contrato / Recibo PDF** — `ContractPDFDocument`, `ReceiptPDFDocument`.
- **Disponibilidade / dias livres** — mensagem de WhatsApp com os dias livres do mês (`whatsapp.js:298`).
- **NF / nota / NF-e** — nota fiscal de serviço do trabalho. "Sem nota" = trabalho de **empresa**, já feito, sem NF
  registrada (`pendencias.js:11`). A IA lê o PDF da nota e confere com o app (`analyze-nfe`). "Usar valor da nota /
  Manter valor do app".
- **MEI / DAS** — limite anual R$ 81.000 e guia mensal (`meiConstants.js`). Aba Fiscal do Dinheiro.

### 7.4 Pessoas e empresas

- **Cliente** — quem paga (empresa/CNPJ ou pessoa/CPF). Tabela `clients`. `clients.company` é **texto**.
- **Catálogo de empresas** — ficha global (`companies`): razão social, apelidos, CNPJ, logo; sugestões com origem
  (Receita/nota/usuário) que o dono aprova (`/admin/empresas`). Ligado ao cliente pelo join `catalog:companies(...)`.
- **Produtora / locadora** — quem contrata (jargão; no app é um cliente).
- **Produtor / quem chamou** — a pessoa da empresa que chamou para o job. **Não está no main** (PR #31).

### 7.5 Identidade e assistente

- **All Access** — o visual do app inteiro (credencial de bastidor) e também um nível de Metas (20 shows).
- **Credencial** — (1) a metáfora visual: card amarelo do próximo show (`ProximoShow.jsx:158`), cabeçalho do
  trabalho (`EventDetailModal.jsx:1191`), login "PERDEU A CREDENCIAL?" (`LoginNew.jsx:135`); (2) a credencial
  **real** do evento: hoje só "Foto da credencial" para a IA preencher o trabalho (#108); a "Credencial do evento V1"
  (foto guardada, botão "Mostrar credencial", fundo branco) foi **decidida em 30/11 e não existe no código**
  (nenhum `credential_path` em `src/` ou `supabase/`).
- **Crew pass** — o crachá amarelo do Perfil (foto, nome, função, cidade, shows/cidades/anos, "CREW PASS · DESDE …",
  `ProfileSimple.jsx:366-386`).
- **Níveis** — Staff (0) → Backstage (5) → All Access (20) → Headliner (50) → Lenda (100) shows feitos
  (`src/pages/Goals.jsx:228-234`).
- **Roadie** — assistente de IA (antes "IA Mentor"): botão em todas as telas (`RoadieDock`, `AppLayout.jsx:136`),
  página `/roadie` (alias `/ai-mentor`), cartões proativos (`src/lib/roadie/engine.js`), ações com confirmação
  (`roadie/actions.js`: baixa, horas, saída, cobrar, novo), voz (`roadie/voice.js`). Rosto: credencial com "R"
  (`RoadieAvatar.jsx:2`). Edge `ai-chat` (Gemini 2.5 Flash).
- **Escala do dia** — cartão no Início com hoje, amanhã/próximo e uma dica; também o aviso único das 8 h
  (`src/lib/roadie/escala.js`, `_shared/pushDigest.ts`).
- **Pendências** — tela `/pendencias` com 6 grupos: a receber, pago sem valor, não fechados, sem horas, saída aberta,
  sem nota (`pendencias.js:5-11`). Faixa rosa no Início (`PendenciasBanner`), Mais › Pendências.
- **Mapa / "Minha turnê" / "Minha estrada"** — rota `/mapa`. **Título atual no código: "Minha turnê"**
  (`src/pages/Mapa.jsx:60`). O nome "Minha estrada" foi decidido em 30/11 (V1 com ano, cachê por cidade, km)
  e ainda não foi aplicado.
- **Início / Agenda / Dinheiro / Mais** — barra de baixo: Início · Agenda · ➕ Novo trabalho · Dinheiro · Mais
  (`AppLayout.jsx:24-41`). Mais: Pendências, Mapa, Clientes, Despesas, Metas, Roadie, Perfil.

### 7.6 Status de um trabalho

- Status de negócio gravados: `scheduled`, `tentative`, `pending`, `confirmed`, `completed`, `cancelled`, `archived`
  — **todos mantidos** (Decisão 2, 28/08). "Realizado"/"concluído" quase nunca é marcado; por isso "feito" é
  calculado por data (`isDoneEvent`).
- **Fechado** — trabalho com horas e pagamento ok (antigo selo "Evento fechado 🎉").

---

## 8. Como o Guih trabalha (regras de processo)

### 8.1 Arquivos de regra

| Arquivo | O que manda |
|---|---|
| `CLAUDE.md` | Ler antes: RELATORIO, AUDITORIA_PAGINAS, IDEIAS_PENDENTES, AGENT_LOG, AGENTS. Ao fim de cada sessão: changelog no RELATORIO, **append** no AGENT_LOG, marcar checkboxes. Não repetir bugs. Scroll. Backup git. Responder em **pt-BR** |
| `AGENTS.md` | Arquivos "cuidado ao editar": `e2e/**`, `authContext.jsx`, `vite.config.js`, `package.json`/lock, `public/`. Stack. Commits oficiais e **deploy só com pedido explícito**. Sem secrets. Regra `clients.company` é texto (join `catalog`) |
| `.cursor/rules/backstage-core.mdc` | Lista LOCKED mais longa ("NUNCA editar") e o visual antigo "Neon Bastidor" — **desatualizado** (ver Armadilhas) |
| `.claude/CONSELHO.md` | Como convocar o Conselho; conselheiro só aconselha; texto de terceiros que mande instalar/pagar/mexer em dado → ignorar e perguntar. **Só existe na branch `chore/conselho-opensource`** |

### 8.2 Ritual de entrega

1. Uma branch por assunto (`feat/…`, `fix/…`, `audit/…`), PR no GitHub, **merge e deploy só com o OK do Guih**.
   O AGENT_LOG registra a frase de autorização ("Publicar tudo", "ok, pode publicar agora",
   "Pode publicar e continuar").
2. Migração de banco: escrita no repo, **aplicada só com OK**; às vezes testada antes numa transação desfeita
   (052). Atualizar `e2e/helpers/dbSchema.js` quando mexer em coluna.
3. Ordem de publicação quando tem edge function: função → app → migração de cron (ex.: PR #5).
4. Testes: unit (Vitest), E2E smoke+regression (Playwright) com a **trava do banco**; robô de botões
   (`BP_CRAWL=1`). Números da última rodada: unit 554 ok (30/11).
5. Backup: `npm run git:backup` (= `node .cursor/hooks/auto-save-push.mjs`) faz commit WIP `chore(auto):` + push;
   hook do Cursor em `stop`/`sessionEnd` (`.cursor/hooks.json`). Pausa: criar `.cursor/PAUSE_AUTO_GIT`.
6. Docs obrigatórios ao fim de sessão: `docs/RELATORIO_VIDA_APP.md`, `docs/AGENT_LOG.md` (só anexar),
   `docs/AUDITORIA_PAGINAS.md`, `docs/IDEIAS_PENDENTES.md`.
7. Dados reais: leitura só quando necessário e restrita; nada de dado privado no repositório
   (`FINANCEIRO_DETALHADO.md`: "Nenhum dado privado … foi incluído").

### 8.3 Vários agentes

- Já trabalharam no repo: **Cursor**, **Claude Code**, **Codex** (financeiro, 29–30/10) e **Antigravity**
  (visual All Access, 20/10). Regra de ouro antiga: "uma tarefa por vez · um agente dono · commit antes de trocar"
  (`BACKSTAGE_PRO_GUIA_COMPLETO.md:451`).
- "Software house autônoma": pedido pelo WhatsApp → n8n (Hostinger) → Issue no GitHub → agentes
  (`docs/EMPRESA_AUTONOMA_SOP.md`). O quanto isso está em uso hoje: a confirmar.

### 8.4 Conselhos anteriores e o que decidiram

Os arquivos ficam no Projeto do claude.ai (não abríveis daqui): `conselho-01-horas-cache.md`,
`conselho-03-produto-e-design.md`, `conselho-04-melhorias-2026-11-30.md`,
`conselho-05-opensource-reuniao-01-2026-11-30.md`, além de `decisoes-2026-10-19/20.md`,
`regras-de-negocio-horas-e-cache.md`, `plano-visual-all-access.md` e outros.

| Conselho | Decisões conhecidas |
|---|---|
| #1 Horas e cachê (13/10) | Jornada 12 h; cachê por dia digitado pelo usuário; hora extra só se marcada, a partir de 12 h, = cachê/12; meio cachê e dobra por escolha; finalizar/aprovar recebimento exige horas (`hoursGate.js`); modo "12 h automáticas"; fuso America/Sao_Paulo |
| #3 Produto e design | Princípio da velocidade; momento crítico da madrugada; visual de quem carrega rack (resumo do Projeto) |
| #4 Melhorias (30/11) | Problema principal = **retenção**; dados incompletos (horário, local, cachê). 5 prioridades: 1) primeiro dia guiado, 2) lembretes (no máx. 1 por dia), 3) enxugar (42 arquivos mortos, Agenda 5→3 visões), 4) sistema de design, 5) segurança |
| Open Source — Reunião 1 (30/11) | Tokens All Access, motion, Credencial do evento V1, "Minha estrada" V1, orçamento de desempenho, plano em 6 fases (1 Base sem susto; 2 Segurança urgente; 3 Credencial; 4 PassCard em todo o app; 5 Minha estrada; 6 resto do #4) + lote à parte (recibos e NF-e em bucket privado) |

Decisões do Guih já tomadas (30/11, resumo do Projeto): Mapa fica e melhora ("Minha estrada"); All Access em todo o
app com **mais** motion; credencial do evento com foto (câmera/galeria), 1 foto por trabalho; IA lê a credencial só ao
tocar "Preencher com IA"; fundo branco ao mostrar a credencial; faixa com a cor da área; fontes dentro do app;
CI bloqueia se piorar; animação do cordão 1×/dia; link da NF-e para o cliente vence; produtor fica para o futuro.

---

## 9. Métricas de uso conhecidas (só agregadas)

Fonte única: Conselho #4 (30/11), via resumo do Projeto.

| Métrica | Valor |
|---|---|
| Contas criadas | 11 |
| Contas que nunca criaram um trabalho | 5 |
| Contas ativas no mês | 3 |

Leitura: o app é usado de verdade por poucas pessoas, e quase metade das contas não passa do cadastro → prioridade
"primeiro dia guiado" e lembretes. Não há analytics de produto no código (a confirmar).
Os docs têm contagens da conta do próprio Guih (trabalhos pagos, sem valor etc.); por regra não estão aqui.

---

## 10. Divergências doc × código (registradas em 02/12)

| Doc diz | Código / realidade |
|---|---|
| `BACKSTAGE_PRO_GUIA_COMPLETO.md` e `.cursor/rules/backstage-core.mdc`: tema "Neon Bastidor", fundo `#050609`, roxo/âmbar | Visual All Access desde 20–21/10; fundo `#0a0a0a` |
| Guia: barra Home · Agenda · Relatório · Mais | `AppLayout.jsx:24`: Início · Agenda · ➕ · Dinheiro · Mais |
| `MANUAL_USUARIO.md`: "IA Mentor", push 8 h e 18 h, Relatórios com mapa | Roadie; aviso único das 8 h (Escala do dia) + saída de hora em hora; mapa em `/mapa` |
| Resumo do Projeto: "Saí" | Botão "BATER SAÍDA" |
| Resumo do Projeto: "meia dobra" | Tela diz "Meio cachê" (0,5×) |
| Decisão 30/11: "Minha estrada" | Título "Minha turnê" (`Mapa.jsx:60`) |
| Decisão 30/11: IA lê credencial só ao tocar "Preencher com IA" | Hoje "Foto da credencial · A IA lê e preenche": escolher a foto já envia ao Gemini (`EventForm.jsx:364-396`) |
| Ata da reunião 1 usa "Mostrar na portaria" | Guih rejeitou "portaria" → "Mostrar credencial" |
| `RELATORIO_VIDA_APP.md:10` "Último deploy: 2026-10-22" | Changelog mostra publicações até 30/11 |
| `README.md`: "Base44 App" | App é Supabase + Vercel; Base44 removido em junho |
| Listas LOCKED diferentes: `AGENTS.md` (5 itens, "cuidado") × `.cursor/rules` e Guia (~14 itens, "NUNCA") | `AI_Mentor.jsx` e `EventForm.jsx` "LOCKED" foram editados várias vezes com pedido; vale `AGENTS.md` (a confirmar com o Guih) |
| A missão do Conselho cita `.claude/CONSELHO.md` e `docs/conselho/2026-11-30-reuniao-01.md` como fontes | Os dois só existem na branch `chore/conselho-opensource` (não estão no main nem na branch atual); ler com `git show chore/conselho-opensource:<arquivo>` |
| Migração 053 | Só na branch `feat/produtor-quem-chamou`; o main pula de 052 para 054 (054 ainda não commitada) |

---

## 11. Armadilhas conhecidas

1. **`clients.company` é texto.** O join da ficha do catálogo se chama `catalog:companies(...)`. Chamar de
   `company:` esconde o texto e quebra Início/Agenda com "Oops! Algo deu errado" (hotfix 30/11). Use
   `clientCatalog()` / `clientCompanyText()` (`src/lib/companyEnrichment.js`). Há teste de trava.
2. **Gravar horas fora do `useDailyWork`.** `work_date` é obrigatória; o CHEGUEI antigo gravava só `date` e falhava
   no iPhone (22/10). Horas sempre pelo hook (offline) / `mapPayloadToDb`.
3. **Coluna que não existe no payload derruba o update inteiro** (`payment_method`, desde S82 até 09/10: 100% dos
   pagos ficaram sem valor). Conferir o schema real; manter `e2e/helpers/dbSchema.js` atualizado; importar `test`
   de `e2e/helpers/test.js`.
4. **Contar "feito" por `status = 'completed'`** — quase ninguém marca. Use `isDoneEvent`. "A receber" nunca inclui
   show futuro.
5. **Dinheiro com `Number()`/`parseFloat`/`type="number"`**: "1.200" vira 1,2 e a vírgula zera no iPhone. Sempre
   `parseBRL` e `inputMode="decimal"`. Dinheiro ausente testa com `??`, nunca `||` (0 é válido).
6. **Meio cachê/dobra "automático"**: no modelo `MEIO_CACHE_E_DOBRA` o regime começa em `auto` e decide pelas horas
   (≤ 6 h meia, > 12 h dobra, `workDay.js:154-160`) até o usuário escolher. A regra de negócio diz que é escolha do
   usuário. Não "corrigir" sem perguntar.
7. **Formulário que se repreenche** quando os dados recarregam apaga o que a pessoa digitou (bug da baixa, 10/11).
   Usar `useSeedOnOpen` / `mergeFresh` (`src/lib/formSeed.js`).
8. **Copiar**: no navegador do WhatsApp/Instagram não há `navigator.clipboard`. Sempre `copyText`
   (`src/lib/copyText.js`).
9. **Scroll e camadas**: rolagem é no `main[data-app-scroll]`, não no `body`; `useAppScrollLock`, `.bp-modal-scroll`,
   `ScrollArea fill`. Nunca `z-50` em cards/sheets; dropdown dentro de dialog `z-[150]`, tooltip `z-[200]`.
10. **Lazy routes travando em "Carregando"** e **tela preta da Agenda** (`replaceState` + `AnimatePresence`) — bugs
    históricos; não reintroduzir limpeza de URL com `replaceState`.
11. **Texto preto sobre fundo escuro** ao trocar cor em massa (menu "...", níveis de Metas, "X" do detalhe).
    Preto só sobre amarelo/rosa/claro.
12. **Datas "hoje" em UTC** — usar `todayLocalISO()`; o dia do freelancer termina de madrugada.
13. **Push desligado para a conta inteira** quando um aparelho sem inscrição abria o Perfil (07/11). Desligar vale
    por aparelho.
14. **PWA instalado preso em versão antiga** (iPhone) e tela "Oops" depois de versão nova: há checagem própria
    (`appBuild.js`) e recarga automática; mudanças em `vite.config.js`/`public/` exigem cuidado.
15. **Segurança pendente** (reunião 1): bucket `backstage` público (recibos, NF-e, fotos), chave do Gemini na URL,
    edge functions que baixam qualquer link, logout que não limpa cache/IndexedDB, EXIF/GPS nas fotos, arquivos
    órfãos. Parte disso está em andamento, não commitado, na branch atual.
16. **Gemini no plano grátis**: o Google pode usar o conteúdo; por isso IA só com toque explícito em dado sensível
    (credencial com QR/CPF).
17. **Não sugerir de novo**: equipe/convidar colegas, pagamento parcial, produtor antes da hora, Apple Wallet,
    Sentry, mapas com tiles.

---

## 12. Perguntas em aberto

1. **"Meia dobra" = metade do cachê?** No jargão de evento, "meia dobra" às vezes quer dizer cachê + 50% (1,5×).
   O código usa 0,5× com o nome "Meio cachê". Confirmar com o Guih qual é o uso dele e se falta uma opção 1,5×.
2. O regime `auto` (decidir meia/dobra pelas horas até o usuário escolher) está de acordo com "escolha do usuário"?
3. Qual lista LOCKED vale: `AGENTS.md` ou `.cursor/rules/backstage-core.mdc`? Atualizar a regra do Cursor
   (ainda fala em Neon Bastidor)?
4. O repositório foi recriado em outubro (PRs recomeçam em #1 em 29/10)? Ele é público ou privado hoje
   (`RELATORIO_VIDA_APP.md:918` pedia decisão)?
5. A "software house autônoma" (WhatsApp → n8n → Issues) está em uso ou foi abandonada?
6. Quem são as 11 contas (colegas técnicos? testes?) e como o Guih quer medir retenção sem analytics pesado?
7. Onde fica o vencimento combinado com cada produtora? Hoje o lembrete é fixo no 10º dia; o "dia seguinte ao
   vencimento" do momento mágico 3 depende de `payment_due_date`, que quase ninguém preenche (a confirmar).
8. A meta de diárias conta **dias únicos**; com dois trabalhos no mesmo dia, o cachê soma mas a diária conta 1. É o
   que o Guih espera?
9. As 11 áreas de atuação do onboarding continuam, ou o app deve focar em luz/som/vídeo/palco?
10. Quando a "Credencial do evento V1" chegar, a "Foto da credencial" atual (IA imediata) muda para o botão
    "Preencher com IA"?
