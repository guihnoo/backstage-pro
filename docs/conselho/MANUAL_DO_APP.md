# Manual mestre do Backstage Pro — o que todo conselheiro precisa saber

Estudo do conselho, 03/12/2026, feito sobre a `main` (o que está em produção). Cinco especialistas leram o código, os docs e o histórico. **Todo conselheiro lê este manual antes de dar parecer.** Quando doc e código discordarem, vale o código.

## Como usar
- Pergunta de produto ou de regra de dinheiro: Parte 1.
- Tela do dia a dia (Início, Agenda, trabalho, horas, despesas, pendências, Roadie): Parte 2.
- Tela de gestão e conta (Dinheiro, Clientes, Metas/MEI, Mapa, Perfil, Admin, fechamento público, login, avisos, PWA): Parte 3.
- Banco, servidor, integrações e offline: Parte 4.
- Animação e interação, tela a tela: Parte 5.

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


# Parte 1 — Produto e regras do negócio (conselheiro de Produto)

Base: código da `main` em /tmp/estudo-wt (03/12/2026) + docs do repo. Não li os docs do Projeto claude.ai (`claude/regras-de-negocio-horas-e-cache.md`, `conselho-0x-*.md`): não tenho a ferramenta. Onde cito "decisão do Guih" sem arquivo, a fonte são as conversas registradas, não o repo.

## 1. Resumo em 5 linhas

1. O Backstage Pro é o controle pessoal do freelancer de eventos (luz, som, vídeo, montagem, DJ, produção) que ganha **por diária**: agenda → CHEGUEI/horas → fechamento → cobrança/PIX → baixa → nota/MEI.
2. A dor que ele resolve: o técnico vive na estrada, trabalha em eventos de vários dias, com regras de cachê que mudam por cliente (hora extra, meia, dobra, alimentação, reembolso), e perde dinheiro por não saber quanto e de quem tem a receber.
3. Nasceu num gerador (Base44), migrou para React + Supabase, passou por "Neon Bastidor" e chegou ao visual **All Access** (out/2026). Hoje o foco está em integridade financeira, auditoria e no **Roadie** (IA).
4. As regras de dinheiro estão em poucos módulos (`workDay.js`, `eventFinance.js`, `financeMetrics.js`, `financeDashboard.js`, `eventClosing.js`, `pendencias.js`). Ainda há **divergências reais entre eles** (reembolso fora do "A receber", duas regras de mês, caixa que desconta despesa que o cliente pagou).
5. Decisões firmes: pagamento é sempre único, não há equipe/convite, não há "caloteômetro", e o app não é para produtoras. Só o usuário grava: a IA prepara e ele confirma.

---

## 2. Corpo

### 2.1 Quem é o usuário e qual é a dor

- **Persona real**: técnico de iluminação de Campinas/SP que é MEI e emite nota de serviço (o próprio dono). Generalização pedida por ele: "melhorias valem para todos os usuários; o meu caso é exemplo". Há pelo menos um usuário externo ativo, testando e dando ideias.
- **Categorias no app** (`src/lib/categoryConfig.js`): Técnico de Som, Iluminação, Fotografia, Vídeo, DJ/Música, Produção, Cenografia, Hospitalidade, Segurança, Hospedagem, Palco/Rigging. Um técnico pode ter várias funções, cada uma com seu cachê (`profiles.role_rates`, `src/lib/roleRates.js`, ideia #109).
- **Dores declaradas** (docs/PLANO_REVISAO_GERAL.md:16-24, 28/08): "números que não batem" entre telas, telas densas demais ("me sinto perdido em todas"), Google Agenda, offline e push. O critério de pronto (docs/BACKSTAGE_PRO_GUIA_COMPLETO.md:434) é: "Abro o app, sei o que fazer, os números batem, o show fecha sem fricção".
- **Contexto de uso**: celular, no palco, muitas vezes sem sinal. Por isso o app é PWA com fila offline (`src/lib/offline/*`) e tem CHEGUEI de um toque.
- **Fora do escopo, por decisão**: produtoras e contratantes como usuários; equipe e convite de colegas (IDEIAS #114 ❌); "caloteômetro" e "SOS passar o job"; pagamento parcial (IDEIAS "— ❌ pagamento é sempre único").

### 2.2 História (fases, decisões e o que foi abandonado)

| Fase | Quando | O que aconteceu |
|---|---|---|
| Base44 | antes de jun/2026 | App gerado pelo Base44 (o README.md ainda diz "This app was created automatically by Base44"). Foi migrado para Supabase, com limpezas registradas em AGENT_LOG ("BASE44-CLEANUP"). Restam colunas legadas (`clients.company`, `total_spent`, `events.paid`). |
| Explosão de features | jun/2026 (S35–S189) | Mais de 100 ideias em poucos dias (IDEIAS #26–#104): Kanban, heatmap, YoY, aging, score de cliente, contrato/recibo PDF, PIX, timer, CRM de interações. Resultado: densidade excessiva. |
| Revisão geral | 28/08 | Plano em `docs/PLANO_REVISAO_GERAL.md` e "modelo oficial de competência" (§580). A divisão Cursor × Claude Code está documentada. |
| Números únicos | 09/10 | `src/lib/financeMetrics.js` passa a ser a fonte de recebido, previsto, despesa e horas. Achado: 100% dos eventos pagos estavam sem `paid_amount` (PLANO:622). |
| Horas e cachê v2 | 13–14/10 | Regra única em `workDay.js` (13/10), "um registro por dia" (036), escolha por dia ½/1/2 (035). Houve handoff para Codex (`docs/HANDOFF_CODEX_HORAS_V2.md`). |
| All Access | 19–23/10 | Visual novo em 15 entregas (`docs/AUDITORIA_VISUAL_ALLACCESS.md`). A logo "Credencial horizontal" saiu depois de 8 rodadas de opções (RELATORIO:290). Google Agenda v2 entrou no ar. |
| Dinheiro detalhado | 29–30/10 | `financeDashboard.js` + modais de origem dos números (`docs/FINANCEIRO_DETALHADO.md`). Datas de recebimento estimadas por "fim + 10 dias" (migração 047). |
| Pendências e Roadie | 07–08/11 | Tela `/pendencias`. Roadie fases 1–3: cartões, ações com confirmação, Escala do dia e push das 8h. |
| Despesas no evento | 24/11 | Campo "quem paga" (migração 050) e recibo lido por IA. |
| Auditoria e catálogo | 28/11–02/12 | Auditoria fase 1 (segurança) e fase 2 (todas as telas). Catálogo de empresas com razão social e apelidos (051/052). Roadie R1 com voz. Hotfix do `clients.company` (AGENTS.md). |

**O que foi tentado e abandonado ou recuado:**
- Visual "Neon Bastidor" (vidro azulado, neon), trocado pelo All Access.
- Navegação: 7 abas viraram 4 + "Mais" (S146). Hoje são Início · Agenda · ➕ · Dinheiro · Mais (`src/components/layout/AppLayout.jsx:24-42`).
- Agenda com 5 vistas: Mês e Próximos ficaram primárias e as outras foram para "···" (S144).
- "IA Mentor" virou **Roadie** (rota `/roadie`; `/ai-mentor` continua como alias, `src/routes.jsx:160-161`).
- Pendências "Não fechados" e "Sem nota" saíram da lista principal (`src/lib/pendencias.js:91-92`).
- O status "concluído" manual quase nunca era marcado. Agora o status vem da data (`getEventStatus`, `src/components/utils/dateUtils.jsx:184`; `isDoneEvent`, `eventFinance.js:18`).
- Personagem do Roadie: três direções recusadas (crachá, técnico, case). Está adiado.
- "Produtor / quem chamou" no trabalho: aprovado e depois adiado (30/11).
- Repasse para Codex/ChatGPT e uma "Empresa IA" (orquestrador de agentes) existiram como processo de desenvolvimento. Não são funções do app.

### 2.3 O modelo de dinheiro do freelancer e como o app calcula cada número

#### a) Cachê / diária (`src/lib/workDay.js`)
- **Cachê do dia** = valor que o usuário digita (`events.daily_cache_value`), contado **por dia de evento**. Ordem de leitura em `dailyBaseValue` (workDay.js:85-93): `daily_cache_value`, depois `cache_valor_base` (legado), depois `estimated_revenue ÷ dias`.
- **Jornada padrão: 12 h** (`JORNADA_PADRAO_MIN`, workDay.js:15). Tudo é calculado em minutos inteiros (workDay.js:11). Saída antes da entrada conta como virada de noite (+24 h). Entrada igual à saída gera a pergunta "0 h ou 24 h?" (`needsNextDayAnswer`).
- **Dois modelos de pagamento por trabalho** (`events.payment_model`; padrão do cliente em `clients.policy_default_payment_model`):
  - `HORAS_EXTRAS` (padrão): cachê + (minutos acima de 12 h) × cachê/12 (workDay.js:109-110).
  - `MEIO_CACHE_E_DOBRA` (regra antiga, por horas): até 6 h vale ½ cachê, até 12 h vale 1 cachê, acima de 12 h vale 2× (workDay.js:104-107).
- **Escolha por dia (Lote 2, ligada desde 08/11)**: `REGIMES` ½ / 1 / 2 + "contar hora extra" (workDay.js:135-139, 176-183). O regime `auto` decide pelas horas até o usuário escolher. Fórmula: `cachê × fator + hora extra × cachê/12`. **As horas não mudam o regime escolhido.**
- **12 h automáticas** (`src/lib/applyAuto12Hours.js`): preenchem 08:00–20:00 só nos dias sem registro, com `origem='estimada'`, e só em trabalho concluído. Servem para quem não quer lançar horas.
- **Um registro por dia** (`dedupeWorkByDay`, eventFinance.js:80): vale o registro mais recente que tem valor. O índice único da migração 036 garante isso no banco.

#### b) Valor do trabalho / "A receber" (`calculateEventReceivableAmount`, eventFinance.js:111-132)
Ordem de cálculo:
1. Se o usuário escolheu o **valor da nota fiscal**, ele vale para o trabalho inteiro (`nfeChosenAmount`).
2. Sem horas lançadas: total do evento (`getEventCacheAmount`: `actual_revenue`, depois `estimated_revenue`, depois diária × dias) + alimentação reembolsável.
3. Com horas: soma dos dias lançados + **diária cheia em cada dia sem registro** + alimentação reembolsável. Um registro nunca "apaga" os outros dias.
- **É "a receber"** quando o trabalho já terminou pela data, não foi cancelado e está `pending/unpaid/partial` (`isReceivableEvent`, eventFinance.js:24-30).
- **Alimentação** (`src/lib/mealPolicy.js`, regra de 17/10): o cliente reembolsa e a alimentação soma; o cliente paga no local e ela só aparece como informação; "por minha conta" vira despesa. A regra do evento vale mais que a do cliente. Sem regra, nada soma.
- ⚠️ **Despesas reembolsáveis NÃO entram no "A receber" do app.** `calculateEventReceivableAmount` não recebe despesas. Elas só entram no **fechamento/PDF/link** (`eventClosing.js:85-106`, `total = serviços + reembolsos`) e na mensagem do WhatsApp (`whatsapp.js:222-235`). A decisão de 24/11 diz "cliente reembolsa entra no relatório **e no valor a receber**". Por isso o "A receber" do Início/Dinheiro e o valor sugerido na baixa (`pendencias.js:79`) ficam menores que o que se cobra do cliente. **Divergência entre a regra e o código.**

#### c) Fechamento com o cliente (`src/lib/eventClosing.js`)
- Um relatório só, do evento inteiro (regra de 15/10). Cada dia aparece com entrada/saída, horas, H.E., diária e alimentação. O dia sem horas entra com a diária e aparece marcado. Dias lançados fora das datas (montagem na véspera) também entram (eventClosing.js:54-56).
- O código guarda `aReceberApp` para conferir se os serviços batem com o "a receber" (eventClosing.js:107-108).
- Saídas: PDF de fechamento (`EventPDFDocument.jsx`), **relatório só de horas** sem valores (#123), orçamento PDF (`quote.js`), contrato e recibo PDF, e um **link público `/fechamento?t=`** (migração 040). O link tem token aleatório e validade de 30 dias, o PIX e o nome são gravados pelo servidor, e o cliente pode tocar "Já paguei · avisar" (`src/pages/PublicClosingPage.jsx:149,407`).

#### d) Recebimento ("baixa"), PIX e lembretes
- **Recebido** = `paid_amount` (0 é válido). Para registros antigos, `actual_revenue`. Um valor calculado nunca conta como recebido (`financeMetrics.js:94-99`). A data é `paid_date` válida e não futura (financeMetrics.js:102-105).
- **Baixa** (`buildBaixaUpdate`, pendencias.js:124-139) exige valor e data e grava `paid_date_meta` (estimada ou confirmada pelo usuário). Para trabalho antigo, a data sugerida é **fim + 10 dias**, marcada como "estimada" (pendencias.js:56-59).
- **Trava de horas** (`src/lib/hoursGate.js`): avisa antes de confirmar o recebimento se falta lançar horas. O usuário pode "cobrar assim mesmo", e aí o dia vale a diária cheia, sem extra.
- **Lembrete de pagamento**: começa no **10º dia corrido após o fim** (`paymentReminderTiming.js:2,26-27`). Isso não é vencimento. "Atrasado" só existe com `payment_due_date` explícito e já passado (eventFinance.js:199-221).
- **PIX**: chave normalizada no padrão BACEN (`pixKey.js`, celular com +55, correção de 28/11). O payload copia-e-cola EMV com CRC16 fica em `pixPayload.js`.
- ⚠️ O orçamento PDF diz "Pagamento em até 30 dias após o evento, salvo combinado" quando não há vencimento (`quote.js:39`). O lembrete interno é no dia 10. São coisas diferentes, mas podem confundir.

#### e) Despesas — quem paga (`src/lib/expenseControl.js`, migração 050)
- `paid_by`: `client_reimburses` (entra para o cliente) / `client_paid` (cliente pagou na hora, não entra) / `self` (custo do técnico, não entra). Registros antigos seguem `is_reimbursable`.
- A aba Despesas é a visão de controle ("cliente te deve / seu custo / cliente pagou"). O lançamento é feito dentro de cada trabalho. O recibo é lido pela IA (`analyze-receipt`, Gemini), que pergunta a categoria quando está em dúvida (`receiptCategory.js`).
- **Quilometragem** = km × R$/km, com ida e volta (padrão R$ 1,20/km, `mileage.js:5`). O valor fica lembrado em `user_settings.km_rate`.
- Uma despesa fora das datas aparece como "Deslocamento de ida, antes do evento" (`expensePeriod.js`).

#### f) Dinheiro do mês (`src/lib/financeDashboard.js`, aba Dinheiro › Mês)
- **Faturamento** = trabalhos encerrados, contados **no mês do último dia** (financeDashboard.js:87, 141). Um evento de 28/10 a 10/11 conta em novembro.
- **Recebido** = pagamentos com valor final e `paid_date` no mês. Pagos sem valor final vão para `unverifiedReceiptRows` e **não somam**.
- **A receber (pendente)** = todos os trabalhos encerrados e não pagos, de qualquer mês. Por isso não zera na virada do mês (#120).
- **Em andamento / próximos** = trabalhos que cruzam o mês.
- **Caixa** = recebido − despesas do mês (financeDashboard.js:205). ⚠️ Soma **todas** as despesas do mês, inclusive `client_paid` (o cliente pagou na hora, não saiu do bolso do técnico) e reembolsáveis ainda não devolvidas. Pode deixar o "resultado" pior do que a realidade.
- ⚠️ **Duas regras de mês para "previsto"**: `financeMetrics.projectedEventsInPeriod` usa `start_date` (financeMetrics.js:127-134), e o faturamento do Dinheiro usa o mês de **fim**. Em trabalho que cruza a virada do mês, telas diferentes podem pôr o mesmo valor em meses diferentes.
- Abas do Dinheiro: Mês, Calendário, Comparações, Próximos meses, Conferência, Fiscal, Análise (`AllAccessDinheiro.jsx:12`).

#### g) Metas, MEI, IR
- **Meta mensal** em R$ (`monthly_goal_revenue`) e em diárias (`monthly_goal_events`, contadas como diárias únicas) (`homeSummary.js:10-25`).
- **Níveis**: Staff → Backstage (5 shows) → All Access (20) → Headliner (50) → Lenda (100), contando shows já feitos e não cancelados (`Goals.jsx:233-234`, `isDoneEvent`).
- **Projeção do ano** = média mensal × 12, a mesma em Metas e no MEI (`yearProjection.js`, decisão de 17/10).
- **MEI**: limite R$ 81.000/ano e DAS de serviços R$ 86,05 em 2026 (`meiConstants.js`, a atualizar todo janeiro). O faturamento do MEI conta **pelo recebido no ano (`paid_date`)** (`useBackstageData.js:393-431`). Lembrete do DAS no dia 20 (`MeiDashboard.jsx:50`). A barra mostra o marco de 70%.
- **NF-e**: o app não emite. Ele abre o Emissor Nacional (nfse.gov.br) com os dados prontos (#104), lê o PDF da nota com IA (`analyze-nfe`) e concilia empresa e valor (`nfeReconcile.js`): CNPJ ou nome; "Usar valor da nota / Manter do app".
- **IR**: `IRSummary.jsx` mostra receita, despesas e lucro do ano para a declaração, só como informação.

#### h) Pendências (`src/lib/pendencias.js`)
Grupos visíveis: **A receber** (baixa em lote), **Pago sem valor**, **Sem horas** (só trabalhos que acabaram nos últimos 45 dias), **Saída aberta** (CHEGUEI sem saída há 12 h ou mais). Lembretes por push: horas todo dia, saída de hora em hora, pagamento a partir do dia 10.

### 2.4 Rotina do dia (operacional)
- **CHEGUEI → BATER SAÍDA** (`src/components/home/ModoPalcoActions.jsx:137-181`): um botão gigante por vez e um contador "X h em cena". Usa o mesmo caminho offline do "Registrar horas" (correção de 22/10: antes falhava por `work_date` obrigatório). Com vários trabalhos no mesmo dia, mostra o primeiro pelo horário.
- **Modo de registro**: "ficha completa" ou "só entrada e saída" (`workLogMode.js`, #107). O Guih pediu um modo completo com chamada/passagem/show/desmontagem. Não encontrei esse detalhamento no código: o "completo" é entrada/saída + escolha do dia.
- **Novo trabalho**: colar mensagem do WhatsApp (leitor local + "Ler com IA"), foto da credencial (`analyze-job`, a foto não fica guardada), "Vai render" animado (`EventForm.jsx:987-993`), aviso de conflito de agenda e de dia ocupado no Google.
- **Google Agenda v2**: sincroniza a cada 15 min e só traz a agenda de shows escolhida, nunca compromissos pessoais. Ainda está em modo Testing no Google Cloud, então só funciona para e-mails liberados (IDEIAS #24, #110).

### 2.5 "All Access" — nome e identidade
- **O que é**: a credencial que dá acesso a todas as áreas do show. A metáfora é "pôster de turnê / crachá de backstage". O visual foi escolhido no redesign de out/2026.
- **Tokens** (`docs/AUDITORIA_VISUAL_ALLACCESS.md`): fundo `#0a0a0a`, cartão `#161616`, borda `#222`, amarelo `#ffd400` (ação principal, texto preto), rosa `#ff2e88` (a receber/alerta). Fontes: Anton (cartaz) e Space Mono (`font-tag`, etiquetas). Selos e etiquetas em caixa alta.
- **Logo**: "Credencial horizontal": crachá claro na fita rosa, faixa amarela ALL ACCESS, BACKSTAGE preto e PRO rosa, com código de barras. A abertura animada mostra a credencial balançando.
- **Onde o nome aparece no produto**: componentes `AllAccess*` (Dinheiro, Despesas), o nível "All Access" (20 shows) nas Metas e o "crew pass" do Perfil.
- **Pendente**: credencial como linguagem visual em todo o app, com mais motion (pedido de 30/11). O plano está em `docs/PLANO_VIDA_E_ANIMACAO.md` (#119 em progresso).

### 2.6 Roadie (IA)
- **O que é**: o "parceiro de bastidor". Tem a página `/roadie` (`AI_Mentor.jsx`), o `RoadieDock` no layout e cartões proativos.
- **Proativo, sem rede** (`src/lib/roadie/engine.js`): cartões `saida`, `hoje`, `horas`, `cobrar` (10 dias), `valor`, `cache`, `sumido` (cliente parado há 90 dias), `livre` e `mes`, com prioridade 1, 2 ou 3. A **Escala do dia** fica no Início e vira o push das 8h (`escala.js`).
- **Conversa** (`supabase/functions/ai-chat/index.ts`): Gemini 2.5 Flash. O app monta o retrato da conta (`roadie/context.js:30`) com as mesmas funções das telas, e a IA só pode usar esses números (prompt nas linhas 50-75). Tem respostas locais quando não há IA. A voz fica em `voice.js`.
- **Ações com confirmação** (`roadie/actions.js`): `/acao/baixa|horas|saida|cobrar|novo`. Nada é gravado sem "Confirmar".
- **Roadmap**: R2–R5 (memória entre aparelhos etc.) e o personagem visual (adiado). O Guih quer um conselheiro proativo de finanças e de vida na estrada, "com vida", não um FAQ.

### 2.7 Planejado / aberto (IDEIAS_PENDENTES + RELATORIO)
- **Abrir para todos**: OAuth do Google fora do Testing, que precisa de domínio próprio e verificação (#24). Rotacionar o `GOOGLE_CLIENT_SECRET` (backlog: "exposto em sessões passadas"). Decidir se o repositório GitHub, hoje **público**, fica privado (RELATORIO, backlog).
- **Vida e animação** (#119), credencial do evento por foto, mais motion, Mapa "Minha turnê" melhor.
- **Integridade**: 39 trabalhos com `events.paid` incoerente e valores históricos faltando ("usuário conferir"). Desempenho de RLS e índices "para quando houver mais usuários".
- **Roadie** R2–R5. Fase 4 de voz já foi entregue em R1.
- **Monetização**: a intenção é cobrar "um preço razoável só para manter o app". Não há nada no código (plano, paywall, limites).

---

## 3. Perguntas que só o Guih responde

1. **Meia dobra**: o app tem ½ (metade do cachê), 1 e 2×. Quando o cliente paga "meia dobra", o dia vale 1,5× (diária + metade) ou 0,5×? Hoje **não existe 1,5×** (`workDay.js:135-139`).
2. **Reembolso no "A receber"**: a despesa "cliente reembolsa" deve somar no "A receber" do Início/Dinheiro e no valor sugerido da baixa, como no PDF? Hoje só soma no fechamento.
3. **Caixa do mês**: o "Caixa" deve descontar só o que saiu do seu bolso (`self`), ou também o que o cliente pagou na hora e reembolsos pendentes?
4. **Mês de um trabalho que cruza a virada**: conta no mês em que começa ou no mês em que termina? Hoje o Dinheiro usa o fim e o "previsto" usa o início.
5. **Cobrança e escala**: quando abrir para outros usuários, qual é o modelo (mensalidade, grátis com limite, só PRO)? E o score "Paga em dia / Atrasado" por cliente (`ClientDetail.jsx:116`) está dentro do "sem caloteômetro" ou é ok por ser privado?

---

## 4. Glossário

- **Trabalho / show / evento**: um registro em `events`, de um ou mais dias. A interface diz "trabalho". O código e os docs antigos dizem "evento/show".
- **Cachê / diária**: valor de um dia de trabalho (`daily_cache_value`). Multiplica pelos dias.
- **Jornada**: 12 h. O que passa disso é **hora extra** (H.E.), a cachê/12 por hora.
- **Meia / cheia / dobra**: regime do dia (½, 1, 2× o cachê). **Auto** = o app decide pelas horas até o usuário escolher.
- **Modelo "Horas Extras" / "Meio Cache e Dobra"**: as duas regras de pagamento por trabalho ou cliente.
- **12 h automáticas**: dias preenchidos sozinhos (08–20 h), marcados como "estimada".
- **CHEGUEI / BATER SAÍDA**: ponto de um toque no Início. **Em cena**: contador desde a entrada. **Saída aberta**: CHEGUEI sem saída.
- **Modo ponto / ficha completa**: só entrada e saída × registro detalhado.
- **Vai render**: total previsto no formulário de novo trabalho.
- **A receber**: trabalho encerrado e não pago. **Baixa / Recebi**: confirmar valor e data do pagamento. **Pago sem valor**: marcado pago sem `paid_amount`.
- **Data estimada**: data de recebimento reconstruída como fim + 10 dias (`paid_date_meta`).
- **Fechamento**: relatório final do evento para o cliente (PDF ou link público `/fechamento`). **Já paguei**: aviso do cliente pelo link.
- **Relatório de horas**: PDF sem valores. **Orçamento**: PDF pré-show, com validade de 7 dias.
- **Quem paga**: cliente reembolsa / cliente pagou na hora / eu paguei.
- **Alimentação (meal policy)**: reembolso / pago no local / por minha conta.
- **Pendências**: tela que junta o que falta fazer (receber, valores, horas, saída).
- **Escala do dia**: resumo de hoje e de amanhã no Início e no push das 8h.
- **Roadie**: assistente de IA (antes "IA Mentor").
- **All Access**: identidade visual (credencial de backstage) e também o nível de 20 shows. Os níveis são Staff, Backstage, All Access, Headliner e Lenda.
- **Crew pass**: cartão-credencial do Perfil.
- **Minha turnê / Mapa**: cidades e estados onde o usuário já trabalhou.
- **Catálogo de empresas**: base compartilhada de empresas (razão social, apelidos, CNPJ). Mudanças viram sugestão que o dono aprova.
- **Conferência**: aba do Dinheiro que mostra a origem de cada número.
- **MEI / DAS / limite**: R$ 81 mil/ano, DAS mensal com vencimento no dia 20.
- **NF-e / nota**: emitida fora do app (gov.br), anexada e conciliada no app.


# Parte 2 — Telas do dia a dia, item a item (conselho de UX)

Fonte: código em `/tmp/estudo-wt` (cópia da `main`). Quando doc e código discordam, vale o código e anoto. Leitura feita com as lentes de `ux-researcher` e `ux-microcopy-reviewer` (os arquivos dos agentes não estão em `/home/claude/backstage-pro/.claude/agents/`; li a cópia em `/tmp/council-sel/agents/`).

## 1. Resumo em 5 linhas

1. O app gira em torno de um ciclo: **marcar o trabalho → CHEGUEI/BATER SAÍDA → horas → "Recebi?"**. A navegação tem 5 slots: Início · Agenda · ➕ (Novo trabalho) · Dinheiro · Mais (`src/components/layout/AppLayout.jsx:24-42`).
2. O Início é um painel de bordo: Escala do dia (Roadie), faixa rosa de Pendências, credencial amarela do Próximo Show com CHEGUEI, Dinheiro do mês e Meta.
3. A Agenda tem 5 vistas (Mês, Lista, Próximos, Semana, Kanban). Num celular, tocar num trabalho abre um menu de ações (action sheet), não o detalhe. O detalhe tem 3 abas (Resumo · Horas · Dinheiro) e uma barra de etapas.
4. O mesmo aviso ("faltam horas", "registre a saída", "cobrar") aparece em **até 7 lugares diferentes**, e cada um guarda o "dispensar" de um jeito. Esse é o maior problema de UX que encontrei.
5. Há muito código morto na Home e na IA, o manual do usuário está desatualizado e a mesma coisa recebe nomes diferentes (trabalho/evento/show/job, modelo/template).

---

## 2. Corpo, item por item

### 2.1 Rotas (`src/routes.jsx`)
- **Públicas:** `/login`, `/signup`, `/auth/callback`, `/reset-password`, `/privacidade` e `/privacy`, `/termos` e `/terms`, `/fechamento` (página pública do fechamento para a produtora, `routes.jsx:121`) e `/onboarding`.
- **Privadas** (dentro de `AppLayout`): `/` Início, `calendar`, `clients`, `client-detail?id=`, `expenses`, `reports` (o "Dinheiro"), `goals`, `mapa`, `pendencias`, `profile`, `help`, `roadie` e `ai-mentor` (as duas abrem a mesma tela), `admin/feedbacks` e `admin/empresas` (`routes.jsx:149-163`).
- Cada tela carrega sob demanda e tem um ErrorBoundary próprio (`routes.jsx:30-43`). Uma rota desconhecida leva para `/` ou para `/login`.
- **Deep links usados pelo app:** `/calendar?action=new-event` (com `client_id`, `titulo`, `inicio`, `fim` e `cache` opcionais, vindos do Roadie, em `Calendar.jsx:305-334`), `/calendar?event=ID` (abre o detalhe), `/pendencias?grupo=receber|semHoras|saidaAberta|pagosSemValor`, `/reports?aba=receber`, `/expenses?action=new` e `/roadie?q=pergunta`.
- **Ajuda:** `/help` não está no menu "Mais". Só se chega a ela pelo Perfil (`ProfileSimple.jsx:343,723`).

### 2.2 A moldura (`components/layout`)
**Barra de baixo** (`AppLayout.jsx:156-205`): Início · Agenda · ➕ amarelo · Dinheiro · Mais.
- O ➕ abre `/calendar?action=new-event&t=<agora>`. O `t` força o formulário a reabrir a cada toque (`AppLayout.jsx:121-126`).
- Ao tocar, o app vibra (`haptics.light`). Ao encostar o dedo numa aba, a tela dela já começa a baixar (prefetch).

**Gaveta "Mais"** (`AppLayout.jsx:207-262`): grade 3×3 com Pendências, Mapa, Clientes, Despesas, Metas, Roadie e Perfil. Fecha pelo X, tocando no fundo ou ao trocar de rota. Não fecha arrastando para baixo (a gaveta do Roadie fecha).

**Barra do topo** (`AppTopBar.jsx`): é uma pílula flutuante à direita, com Busca (🔍, atalho Ctrl/⌘+K), Avisos (`NotificationCenter`), Inbox de feedback (só para o dono, `isAppOwner`) e o avatar, que leva ao Perfil. Não mostra título nem botão de voltar.

**Busca global** (`GlobalSearch.jsx`):
- Ocupa a tela inteira e busca só no que já foi carregado no aparelho (`useEvents`, `useClients`).
- Ignora acentos e só começa a buscar a partir de 2 caracteres.
- Traz até 6 trabalhos (título, local, cidade, cliente, contato) e até 4 clientes (nome, contato, e-mail, telefone).
- Estados: "Digite ao menos 2 caracteres" e "Nenhum resultado para …".
- O título da seção de trabalhos é **"Shows"** (`GlobalSearch.jsx:172`). O botão de limpar (X) não tem `aria-label` (`:126-132`).

**Outras peças da moldura:**
- `OfflineBanner`, `SlowLoadingHint`, `IconUpdateNotice`, `FeedbackLayer`, `AppTour` (tour guiado com `data-tour`).
- `FloatingTimer`: uma pílula "Bater saída" do cronômetro que aparece em qualquer tela.
- `SwipeRow`: uma linha deslizável com limiar de 90 px (`SwipeRow.jsx:4`).

**Roadie Dock** (`RoadieDock.jsx`):
- Botão redondo flutuante acima da barra de baixo, com um selo rosa que conta os cartões de prioridade ≤2.
- Abre uma gaveta (que fecha arrastando para baixo mais de 100 px) com cartões gerados por `buildRoadieCards` (`lib/roadie/engine.js`). As regras são locais, sem rede:
  - "Registre sua saída" (12 h ou mais sem saída);
  - "Hoje: X" (trabalho hoje e ainda sem entrada);
  - "Faltam horas em X";
  - "X ainda não pagou" (10 dias ou mais depois do fim), com **Cobrar no WhatsApp** e **Já recebi**;
  - "N trabalhos sem valor";
  - "Cachê abaixo da sua média" (abaixo de 85% da média com o cliente, com pelo menos 2 trabalhos no histórico);
  - "Cliente sumiu" (90 dias ou mais);
  - "Próximos 7 dias livres";
  - "O mês passado fechou" (dias 1 a 3).
- O X de cada cartão o dispensa só por hoje (`localStorage bp_roadie_dispensados`).
- Embaixo há um campo "Pergunte: quem me deve?…", que leva a `/roadie?q=`.
- O dock some em `/roadie`. `cardsForRoute` só **reordena** os cartões pela tela atual, não filtra (`engine.js:160-165`).

### 2.3 Início (`pages/Home.jsx`)
**Dados:** `useHomeDashboard(userId)` faz uma consulta própria a `events` (filtro do mês, pagos no mês, não pagos e futuros) e a `daily_work`. Se essa consulta falha ou demora, a tela usa o cálculo local `deriveDashboard` em cima de `useEvents` e `useDailyWork` (`Home.jsx:158-177`). As despesas vêm de `useExpenses`. Puxar a tela para baixo atualiza e mostra o toast "Cockpit atualizado" (`Home.jsx:221`, um jargão que não aparece em nenhuma outra tela).

Ordem na tela:
1. **Cabeçalho:**
   - relógio ao vivo (`LiveClockBar`), seguido de "QUA 3 DEZ · Iluminação";
   - saudação por horário (antes das 5 h ainda diz "Boa noite", pensando em quem sai do show de madrugada, `Home.jsx:134`) com o primeiro nome;
   - um selo rosa **SHOW HOJE** ou **TURNO AO VIVO**; sem show, aparece uma frase motivacional da categoria.
2. **Horas não lançadas** (`HomeMonthSummary`): até 2 faixas amarelas com os dias passados (janela de 3 dias) sem horas. Tocar abre o detalhe na aba Horas.
3. **Escala do dia** (`EscalaDoDia` e `lib/roadie/escala.js`):
   - linhas Hoje / Amanhã / Próximo (sem trabalho hoje, mostra "Dia livre");
   - uma dica do Roadie, tirada só dos tipos cache, sumido, livre e mês, para não repetir as pendências.
4. **Faixa rosa de Pendências** (`PendenciasBanner`): "Pendências · N" com até 3 partes ("2 saídas sem registro · 1 trabalho sem horas · …"). Leva ao primeiro grupo que tem itens e some quando está tudo em dia.
5. **PRÓXIMO SHOW** (`ProximoShow.jsx`): a credencial amarela.
   - Etiqueta: `PRÓXIMO · SEX 5 DEZ`, `HOJE · …` ou `AO VIVO · TURNO ROLANDO`, mais o status.
   - Título grande: o nome do evento, ou a empresa. Grade com HORÁRIO / LOCAL / CACHÊ (fica •••••, se os valores estiverem ocultos).
   - Contagem regressiva em dias/horas/min, ou "SHOW HOJE ÀS 21:00 · faltam 3h 05min".
   - Botões: **Ver detalhes**, **Confirmar** (status pendente), **Rota** (Google Maps) e **Cliente**.
   - Estado vazio: "SEM CREDENCIAL AINDA · NENHUM SHOW AGENDADO · Criar próximo show". Erro: "NÃO FOI POSSÍVEL CARREGAR SEUS EVENTOS · Tentar de novo".
   - A escolha do próximo show (`useHomeDashboard.js:78-117`): primeiro um turno aberto; depois o de hoje pelo horário; depois o próximo futuro com status pendente ou confirmado. Um trabalho "realizado" no meio de um job de vários dias não esconde o CHEGUEI (`:70-71`).
6. **CHEGUEI** (`ModoPalcoActions.jsx`, só aparece em dia de show): um botão gigante por vez.
   - **CHEGUEI** (amarelo) grava um registro em `daily_work` com a entrada de agora e `status: pending`. Usa a fila offline (`useOfflineDailyWork`); sem sinal, o toast diz "guardada — sobe quando o sinal voltar".
   - Depois disso aparece o contador **"4 h 12 min 33s · Em cena desde 14:00"**, que fica rosa a partir de 12 h ("Passou de 12 h · conta hora extra", `:37`).
   - **BATER SAÍDA** (rosa) calcula horas, extras e cachê do dia por `computeWorkDay` (a regra única de `lib/workDay.js`). O toast diz "Saída às 23:10 · 9h · R$ 500".
   - No fim aparece "TURNO ENCERRADO — BOM SHOW!".
   - Não há confirmação, nem desfazer, nem como editar a hora aqui. Se o local estiver vazio, aparece **Marcar o local pelo GPS**.
   - **TAMBÉM HOJE · N:** os outros trabalhos do dia, cada um com o seu CHEGUEI (decisão de 11/2026).
7. **DINHEIRO** (`PipelineFinanceiro.jsx`):
   - bloco amarelo **SOBROU NO BOLSO · MÊS** = recebido menos as despesas do mês, com a barra "% DO MÊS JÁ CAIU NA CONTA";
   - três blocos menores: RECEBIDO (leva a /reports), A RECEBER (leva a /reports?aba=receber) e DESPESAS (leva a /expenses).
   - O "a receber" só conta trabalhos já realizados e não pagos (`eventFinance.js:24-30`).
8. **META DO MÊS** (`MetaMensalBar.jsx`):
   - barras de faturamento (usa o **recebido**) e de diárias (dias únicos com registro de horas);
   - "Dia 3/31 · 10% do mês" e uma projeção linear (recebido ÷ dia × dias do mês);
   - sem meta: "Defina sua meta do mês" (leva a /goals).
9. **AGENDA** (`ProximosEventos.jsx`):
   - até 5 próximos trabalhos agrupados (Hoje, Amanhã…), cada um com **Confirmar** e **Marcar pago** (abre `PaymentConfirmModal`) ou **Pago**;
   - tocar em **Pago** desmarca o pagamento na hora, sem confirmação.

### 2.4 Agenda (`pages/Calendar.jsx`, 1.884 linhas)
**Dados:** `useEvents`, `useClients`, `useDailyWork` e `useExpenses`, cruzados com os clientes (`enrichEventsWithClients`). A vista escolhida fica guardada em `localStorage backstage:calendar-view-mode`.

**Cabeçalho** (`CalendarPageHeader.jsx`):
- "AGENDA" com ‹ **DEZEMBRO** › (o nome do mês aparece sem o ano) e o seletor **Mês | Lista**;
- o selo "N fora do Google Agenda", que leva ao Perfil;
- uma grade de 4 números tocáveis: TRABALHOS (abre um drill-down), HORAS (drill-down), NO MÊS (/reports) e A RECEBER (/pendencias?grupo=receber). O "a receber" daqui é o acumulado até o fim do mês exibido (`calendarAgenda.js:90-93`).

**Barra de busca e menu "…":**
- busca por show, cliente ou local (sem acento, inclusive pelo apelido do cliente);
- o menu "…" tem VER A AGENDA (Próximos shows, Vista Semanal, Vista em Lista, Pipeline Kanban) e FERRAMENTAS (Calculadora de cachê, **Mandar dias livres no WhatsApp**, Exportar agenda iCal).

**Pílulas de filtro:** Todos · Pendentes · Confirmados · Concluídos · Pagos, cada uma com o seu contador.

**Vistas:**
- **Mês** (`AllAccessCalendar.jsx`):
  - grade que começa no domingo, com uma barra colorida contínua para trabalhos de vários dias;
  - cores: cinza = pago, amarelo = `status confirmed`, rosa = qualquer outro caso, inclusive um futuro só "pendente";
  - em dia passado com show, um ponto amarelo (tem horas) ou rosa (falta hora);
  - abaixo, o cartão do dia selecionado (hoje por padrão), com os botões **Horas · Despesa · Abrir**; dia vazio mostra "DIA LIVRE · Fechou um trabalho pra essa data? · Marcar evento".
- **Semana:** começa no domingo e é a única vista que troca de período **deslizando o dedo** (`Calendar.jsx:1142-1143`). Tocar no cabeçalho de um dia abre um popover com "Evento / Horas" (`DayQuickActions`).
- **Lista:** agrupa por mês.
- **Próximos:** grupos Hoje, Amanhã, Esta semana, Próxima semana, 30 dias, Mais adiante.
- **Kanban:** colunas Negociando, Confirmado, A Receber e Pago, com filtro de período. É só leitura: **não dá para arrastar** os cartões.

**Ao tocar num trabalho:** no celular abre o `EventActionSheet` com os botões:
- 12h automáticas (aplica na hora, sem confirmar, `Calendar.jsx:730-760`);
- Registrar horas e Despesa;
- Check-in de GPS (ou "Atualizar local");
- **Recebi** (abre a janela do valor real) ou **Desmarcar pago** (desmarca direto);
- Ver detalhes, Cliente e Editar;
- Duplicar pra outro dia e Excluir (este com confirmação).

No desktop, o toque abre o `EventDetailModal`.

**Abaixo da grade:**
- o **AlertsPanel**, com regras próprias: lembrete de entrada, registrar local, saída e hora extra, show amanhã, dias sem horas (7 dias);
- o `CalendarTodayStrip`, que aparece em todas as vistas menos Mês (e menos Semana no celular).

**Erros:** sem dados e sem rede, aparece "Não deu para carregar a agenda · Tentar de novo", com uma variação para quem está offline. Com erro mas com dados guardados, aparece um alerta rosa com o texto técnico do erro (`Calendar.jsx:991-998`). Sem nenhum cliente, aparece "Primeiro passo: cadastre um cliente em Clientes antes de agendar shows" (`:980`).

### 2.5 Novo trabalho / Editar (`EventForm.jsx`)
É um diálogo de 95% da altura, com a etiqueta "AGENDA" e o título **Novo trabalho** (ou Editar trabalho). Campo a campo:
1. **Usar um modelo salvo**: botão rosa tracejado, só aparece em trabalho novo. Abre a lista de `EventTemplate`.
2. **Colar mensagem do WhatsApp / Foto da credencial** (`PasteMessagePanel.jsx`):
   - o painel aberto tem uma caixa de texto com o exemplo "Show dia 25/10, chegada 16h…" e os botões Colar (se o navegador deixar ler a área de transferência), **Preencher**, **Ler com IA** e Cancelar;
   - **Preencher** usa o leitor local por regex (`lib/jobMessageParser.js`); **Ler com IA** e a **foto** vão para a edge function `analyze-job` (Gemini 2.5 Flash, `supabase/functions/analyze-job/index.ts:95`);
   - o resultado mostra o que foi achado (data, horário, local, cachê, cliente, função), com **Desfazer** e **Colar outra**;
   - se o cliente não está cadastrado, avisa: "Cliente na mensagem: X — não está na sua lista; escolha ou crie abaixo";
   - só preenche o que achou; as observações entram apenas se o campo estiver vazio.
3. **Cliente / contratante** (obrigatório):
   - pílulas com os 4 clientes de trabalho mais recente, mais o `ClientCombobox` ("Digite o nome para buscar ou criar…", com cadastro compartilhado da empresa);
   - escolher o cliente traz o cachê padrão (do cliente ou, na falta, do Perfil), o modelo de pagamento e a cor;
   - aparece também o histórico com esse cliente (shows, média, % pago, último).
4. **Nome do evento** (opcional): o placeholder mostra o padrão, que é o nome do cliente.
5. **Dias:**
   - uma faixa de 14 dias que **começa na segunda** (a grade e a semana começam no domingo);
   - o 1º toque marca o início e o 2º o fim; um ponto rosa indica que já há show no dia; as setas pulam 2 semanas;
   - o link "digitar datas" mostra campos de data;
   - logo abaixo aparecem o aviso "Já tem show nesse dia" e o `GoogleBusyWarning` (compromissos no Google, com cache de 2 min).
6. **Horário inicial/final:** começam vazios (antes o app gravava 09–18 escondido).
7. **Local** (`EventLocationSection`): opcional, com autocompletar.
8. **Função neste trabalho:** pílulas das funções do Perfil (para técnico multifunção).
9. **Cachê por diária:** R$, com o atalho "último valor" desse cliente. **Alimentação:** "Igual ao cliente" ou a política escolhida.
10. **Mais detalhes** (recolhido), com:
    - modelo de pagamento (Horas Extras / Meio Cache e Dobra);
    - registro das horas (**Ficha completa** / **Só entrada e saída**, que segue o Perfil quando é igual a ele);
    - vencimento, nº da NF, data de emissão e observações;
    - **Repetir este evento** ("Mais N vezes, a cada semana/mês", criando N+1 shows);
    - **Salvar como modelo**.
11. **Rodapé fixo:**
    - **VAI RENDER**: dias × cachê, animado. Não inclui hora extra nem dobra.
    - os botões X (cancelar) e **SALVAR**.
    - Validações: "Preencha cliente e data inicial." e "Data de término não pode ser anterior…".
    - A repetição cria uma a uma e informa as que falharam.

### 2.6 Detalhe do trabalho (`EventDetailModal.jsx`, 2.067 linhas)
**Cabeçalho:** credencial amarela com a data, o título, o cliente, o status e o selo "Pago".

**Barra de etapas** (`LifecycleBar`, `:98-107`): Agendado → Realizado → Horas → Pago. Tocar numa etapa:
- Agendado: edita o trabalho;
- **Realizado:** marca `completed` na hora (`:1238`), sem checar se há horas;
- Horas: abre o registro do primeiro dia que falta;
- Pago: abre a janela do valor real, ou a aba Dinheiro se o trabalho já estiver pago.

**Abas:**
- **Resumo:** datas e descrição; local, com "Salvar local"; observações inline; checklist (`EventChecklist`); equipamento, ou seja, o que levar e o que voltou (`EquipmentChecklist`); avaliação do cliente.
- **Horas** (valor interno `trabalho`):
  - botão "Relatório só de horas" (PDF sem valores);
  - bloco financeiro: cachê contratado, horas, extras, total a receber, ou "valor estimado"; receita, despesas, lucro e margem; vencimento;
  - **Cronômetro** (Iniciar/Parar); linha do tempo dos dias para trabalhos de vários dias;
  - registros de trabalho (editar e excluir, este com confirmação);
  - despesas do trabalho (total, "a reembolsar", "+").
- **Dinheiro** (valor interno `fiscal`, com um ● quando há NF):
  - envio da NF-e com leitura por IA;
  - PIX: copiar, mandar no WhatsApp ou editar na hora;
  - "Documentos e Fechamento": Baixar fechamento em PDF; Relatório só de horas (é o **segundo** botão igual); Enviar PDF + PIX no WhatsApp; **Copiar link do fechamento (para a produtora)**, que leva a `/fechamento`; Recibo (se pago); Orçamento; Contrato; Portal NFS-e Nacional.

**Rodapé:**
- um botão principal que muda conforme o status: Confirmar, registrar horas (em dia de show), dar baixa, "PDF Fechamento" ou Editar;
- o ícone do cronômetro;
- o menu "…": Editar evento, Duplicar, Ver cliente, Enviar proposta (texto), **Orçamento em PDF** (é a terceira vez que esse botão aparece), Cobrar via WhatsApp, Enviar relatório, Excluir evento.

### 2.7 Horas (`DailyWorkModal.jsx` no desktop e `EventHoursSheet.jsx` no celular)
- São dois formulários para a mesma coisa. Os dois:
  - mostram data do trabalho, entrada e saída, os atalhos **8h / 10h / 12h** (saída = entrada + N) e o "Terminou no dia seguinte (24 h)?";
  - têm a escolha do dia (`DayChoicePicker`): **½ · 1 · 2** com "Contar hora extra neste dia". Os nomes "Meio cachê, Cachê cheio, Dobra" só aparecem no `title` (tooltip, que não existe no toque; `workDay.js:135-139`);
  - mostram o resumo de horas, extras e cachê; no modo **Só entrada e saída** (`PontoFields`), cada campo tem um botão **Agora**, e há "abrir ficha completa só desta vez".
- **As diferenças:** só o desktop tem "Alimentação do dia (cliente reembolsa)"; só o celular tem "Foto do Dia" (5 MB no máximo) e o botão de excluir o registro.
- Os dois usam a fila offline. A regra de cálculo está em `lib/workDay.js`: jornada de 12 h, extra = cachê ÷ 12 por hora, ½ até 6 h, dobra acima de 12 h no modelo "Meio cachê e dobra".
- O banco aceita **um registro por dia e por trabalho**: `useDailyWork.create` transforma uma inserção repetida em atualização (`useDailyWork.js:103-130`). Por isso, parar o cronômetro **sobrescreve sem avisar** o registro que o CHEGUEI tinha criado.

### 2.8 Compartilhar disponibilidade (`AvailabilityShareModal.jsx`)
- Título "Compartilhar Disponibilidade", com ‹ mês › e as pílulas "N livres" e "N agendados".
- Mostra uma prévia da mensagem (só leitura) e os botões **Copiar** e **WhatsApp** (`wa.me/?text=`).
- A mensagem (`lib/whatsapp.js:298-326`) lista os dias livres e também **"📌 Já agendado: Dias 5 a 7 — <título do trabalho>"**, ou seja, manda para um contratante os nomes de trabalhos de outros clientes. Não há como editar nem esconder essa parte.

### 2.9 Google Agenda
- O app envia os trabalhos para o Google ("Agenda que recebe os trabalhos") e, se o usuário ligar, também traz do Google ("Agenda dos shows", com palavras-chave).
- "O app sincroniza sozinho a cada 15 min" (`GoogleCalendarSync.jsx:261`). Há ainda as opções "limpar duplicatas" e "sincronizar agora".
- A configuração mora no **Perfil**, não na Agenda. Na Agenda só aparecem o selo "N fora do Google Agenda" e o aviso de dias ocupados no formulário.

### 2.10 Despesas (`pages/Expenses.jsx` e `AllAccessDespesas.jsx`)
- No topo: ‹ mês › e dois botões grandes, **Fotografar recibo** (`ReceiptAnalyzer`, que usa a IA `analyze-receipt`) e **Digitar**.
- Controle do mês em 3 blocos tocáveis, que funcionam como filtro: CLIENTE TE DEVE, SEU CUSTO e CLIENTE PAGOU. Há também um aviso de quantas despesas estão "sem comprovante".
- Abaixo: as barras dos ÚLTIMOS 6 MESES (tocar numa troca o mês) e o PRA ONDE FOI, por categoria.
- A lista POR EVENTO tem os filtros Todas, A reembolsar, Sem comprovante, Meu custo e Cliente pagou. Deslizar uma linha para a esquerda faz **Excluir**, com confirmação.
- **Formulário** (`ExpenseForm.jsx`): título, valor, data, categoria (8, entre elas Quilometragem com km × R$/km), forma de pagamento, Evento (opcional), **Quem paga** (Cliente reembolsa / Cliente paga na hora / Eu pago), comprovante, descrição e notas. A regra fica em `lib/expenseControl.js`.
- Estados: vazio = "Nenhuma despesa · Toque em 'Fotografar recibo' ou 'Digitar'"; filtro vazio = "Nada neste filtro · Ver todas".

### 2.11 Pendências (`pages/Pendencias.jsx`, regra em `lib/pendencias.js`)
- Cabeçalho: "Deixe tudo em dia", **PENDÊNCIAS** com o contador e a barra "X de Y resolvidos" desta visita.
- Quatro abas, que só aparecem quando têm itens (`:21-27`):
  - **Recebi?** (trabalho terminado e não pago): campos de valor e data; a data sugerida é o fim + 10 dias, marcada "(estimada)", para trabalhos antigos; há a opção "Mesma data" para todos; **deslizar para a direita = Recebi ✓** e grava na hora;
  - **Falta o valor**;
  - **Horas** (janela de 45 dias): a ação em lote é **Lançar 12 h**;
  - **Saída** (12 h ou mais sem saída): hora + "Saída agora".
- Seleção múltipla, com uma barra fixa "Já recebi (3) · R$ 2.400". Ao concluir, toca confete e vibra.
- O estado vazio de cada aba diz "EM DIA", com o seu texto ("Tudo recebido.", etc.).
- A dica das Horas diz "Toque no trabalho para lançar o horário certo", mas o toque abre `/calendar?event=` na aba **Resumo** (`:219`), não na aba de horas.

### 2.12 Roadie / IA (`pages/AI_Mentor.jsx`, `components/roadie`, `components/ai`)
- Cabeçalho: "ROADIE · cuida dos seus bastidores", com os botões de áudio (lê as respostas em voz alta), Histórico (uma gaveta) e "Nova conversa".
- Atalhos prontos: Quem me deve? · Como foi meu mês? · O que falta eu resolver? · Qual cliente paga mais rápido? · Quanto cobrar no próximo trabalho? · Quanto falta para a meta?
- Há um microfone (`useOuvir`): a pergunta falada é enviada direto.
- **Por trás:**
  - a edge function `ai-chat` usa o Gemini 2.5 Flash, com no máximo 1.400 tokens de resposta e temperatura 0,6, e tem respostas **locais por regra** quando não há chave ou quando o Gemini falha (`ai-chat/index.ts:180-190`);
  - o contexto enviado é o "retrato" completo da conta (`buildRoadieContext`: trabalhos, horas, despesas, clientes, MEI) mais trechos do manual;
  - o histórico fica só no aparelho (`localStorage backstage_ai_conversations:<userId>`, até 20 conversas).
- **Cartões de ação** (`lib/roadie/actions.js`, `RoadieActionCard`): a IA responde com links `/acao/baixa|horas|saida|cobrar|novo?...`; o app confere com os dados reais e mostra um cartão com **Confirmar**. Nada é gravado sem toque do usuário.
- **Se der erro:** a mensagem do usuário é apagada da conversa e o campo já tinha sido limpo (`AI_Mentor.jsx:246,290`), então **a pergunta digitada se perde**.
- `components/ai/QuickActions.jsx` e `SmartSuggestions.jsx` não são usados.

---

### 2.13 Problemas transversais (o que um especialista precisa saber)

1. **Avisos em excesso.** "Faltam horas" aparece em:
   - HomeMonthSummary (janela de 3 dias);
   - PendenciasBanner (45 dias);
   - o cartão do Roadie;
   - o AlertsPanel da Agenda (7 dias);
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

## 3. Perguntas que só o Guih responde

1. Dos 7 lugares que avisam "faltam horas / saída / cobrar", qual deve ser **o** lugar? Pendências seria a casa única, e o resto só apontaria para lá?
2. "Sobrou no bolso" deve descontar só "Eu pago" (como diz a regra de Despesas) ou tudo o que saiu do bolso no dia, inclusive o que o cliente ainda vai reembolsar?
3. A mensagem de disponibilidade deve mesmo listar os trabalhos já marcados, com o nome deles, para outro contratante? Ou só os dias livres?
4. Dar baixa, desmarcar pago e BATER SAÍDA precisam de "Desfazer" (um toast de 5 s) ou de confirmação? E marcar "Realizado" sem horas deve ser bloqueado?
5. O nome oficial é "trabalho", "show" ou "evento"? Quero propor um só para o app inteiro.

## 4. Glossário encontrado

- **All Access:** a direção visual escolhida em 10/2026: credencial amarela `#ffd400`, rosa de alerta `#ff2e88`, preto; fontes `font-poster` e `font-tag`.
- **Credencial:** o cartão amarelo do Próximo Show e o cabeçalho do detalhe. "Foto da credencial" é a foto do crachá do evento, que a IA lê para preencher o trabalho.
- **CHEGUEI / BATER SAÍDA:** os botões de ponto do Início, que gravam a entrada e a saída do dia em `daily_work`.
- **Em cena:** o contador ao vivo depois do CHEGUEI.
- **Turno ao vivo:** tem entrada hoje e ainda não tem saída.
- **Cachê / diária:** o valor por dia de trabalho (`daily_cache_value`). "Cachê do dia" é o valor calculado de cada registro (`daily_cache`).
- **Meia / cheia / dobra (½ · 1 · 2):** o regime do dia, que vale 0,5×, 1× ou 2× o cachê.
- **Hora extra:** vale cachê ÷ 12 por hora acima de 12 h, quando marcada.
- **Modelo de pagamento:** "Horas Extras" ou "Meio Cache e Dobra".
- **12h automáticas:** lança 12 h nos dias sem registro.
- **Ficha completa / Só entrada e saída:** os dois modos de registrar horas (Perfil ou por trabalho).
- **Vai render:** a prévia de dias × cachê no formulário.
- **Sobrou no bolso:** recebido no mês menos as despesas.
- **A receber:** trabalho realizado e não pago.
- **Dar baixa / Recebi?:** marcar como pago com o valor e a data reais. A data é "estimada" quando fica em fim + 10 dias.
- **Pendências:** quatro grupos (Recebi?, Falta o valor, Horas, Saída).
- **Fechamento:** o PDF ou link público (`/fechamento`) com horas, valores, PIX e NF para a produtora.
- **Relatório só de horas:** o PDF sem valores.
- **Roadie:** a IA/personagem. Inclui o dock flutuante, a "Escala do dia" e a tela `/roadie`, com cartões "preparar e eu aprovo".
- **Escala do dia:** o cartão com Hoje, Amanhã e Próximo e uma dica.
- **Quem paga:** Cliente reembolsa / Cliente paga na hora / Eu pago.
- **Cadastro compartilhado:** o catálogo de empresas usado ao criar um cliente.
- **Modelo (template):** trabalho salvo para reutilizar.
- **Mais:** a gaveta com as telas secundárias.


# Parte 3 — Telas de gestão e conta (Dinheiro, Clientes, Metas/MEI, Mapa, Perfil, Ajuda, Admin, Fechamento público, Auth, Avisos, PWA)

Conselheiro de Produto/UX · estudo de 03/12/2026 · base: `/tmp/estudo-wt` (cópia da `main`). Quando doc e código discordam, vale o código e a divergência fica anotada.

## 1. Resumo em 5 linhas

1. "Relatórios" hoje é **Dinheiro** (`/reports`): uma tela única, o "explorador financeiro" `AllAccessDinheiro`, com 8 abas. Cada número abre a sua composição ("cada valor tem uma origem"). As regras de dinheiro moram em `financeDashboard.js`.
2. Uns **17 componentes de `components/reports/*` são código morto** (Aging, Fluxo de caixa, ExportManager, SmartInsights, TopClients…), e o **manual dentro do app ainda descreve essas abas antigas**.
3. Clientes, Metas, Mapa e Perfil funcionam, mas **Clientes e ClientDetail calculam dinheiro por conta própria**, fora do módulo único. O ClientDetail mostra dois números falsos: "CACHÊ COMBINADO por diária" e "ALIMENTAÇÃO R$ 40".
4. O link público de fechamento (`/fechamento?t=…`) é seguro: token de 48+ caracteres, validade de 30 dias e PIX gerado no navegador. Só que o botão **"Já paguei" do cliente grava um aviso que o app nunca mostra** ao técnico.
5. Push: três rodadas (8h "Escala do dia", 18h resumo, saída esquecida de hora em hora). O offline cobre eventos, clientes, despesas e horas. **"Sair" não cancela o push nem limpa os caches do aparelho.**

---

## 2. Corpo, item por item

### 2.1 Dinheiro (`/reports`, aba "Dinheiro" no menu de baixo)

**O que é / para quem.** O freelancer de evento recebe 10, 30 ou 60 dias depois do show, de várias produtoras. A tela responde: quanto entrou, quanto falta receber e de quem, e se dá para confiar em cada número. O lema na tela é "CADA VALOR TEM UMA ORIGEM — toque nas caixas para abrir a composição" (`AllAccessDinheiro.jsx:341`).

**Como funciona.** `Reports.jsx` carrega eventos, clientes, diárias e despesas (hooks offline) e entrega tudo ao `AllAccessDinheiro` (`Reports.jsx:227-272`). O componente monta um modelo com `createFinanceExplorerModel` (`financeExplorer.js:21`), que chama `buildFinanceDashboard` por mês e por empresa, com cache.

- Seletor de mês ‹ › no topo.
- Botão rosa **"Pendências · N"** (leva a `/pendencias`).
- **"Exportar PDF"**.
- Faixa "Dados que precisam de conferência".
- Toque em qualquer caixa abre um **diálogo em pilha**: dá para ir de composição → evento → empresa → despesa, com "‹ Voltar à composição" (`AllAccessDinheiro.jsx:100-112`, `:500-511`).

**Regras de número** (`financeDashboard.js:52-57, 87-146`):

| Número | Regra |
|---|---|
| **Faturamento do mês** | Eventos *encerrados* contam no mês do **fim** (`revenueDate = endDate`). |
| **Recebido ("Entrou em …")** | Pela `paid_date`. Só entra se tiver valor final: `paid_amount` (fonte "payment") ou, no legado, `actual_revenue` ("actual"). Pago sem valor fica **fora** do recebido e vai para a Conferência (`:107-112, :142-143`). Data futura ou inválida também fica fora. |
| **A receber** | No modelo, é o global: encerrado e não pago, de qualquer mês. O cartão do topo mostra o acumulado até o fim do mês escolhido, com a nota "X deste mês · Y de meses anteriores" (`AllAccessDinheiro.jsx:93-99`). |
| **Resultado de caixa** | Recebido − despesas do mês. A tela avisa: "não é saldo bancário" (`financeDashboard.js:205`; `AllAccessDinheiro.jsx:385`). |
| **Em andamento / Próximos** | Previsão: eventos que cruzam o mês. |
| **Data estimada** | `paid_date_meta.source='estimated'` → selo "Data estimada · encerramento +10 dias" (migração 047). |
| **Aviso de cobrança** | A partir do **10º dia** após o fim, se não pago. "Vencido" só se houver `payment_due_date` (`paymentReminderTiming.js:2, 22-38`). |

**As 8 abas** (`AllAccessDinheiro.jsx:12`):

1. **Mês** — "ingresso" amarelo `FinanceMonthHero`, com contagem animada, diferença contra o mês anterior e barras de 6 meses. Depois: "DE ONDE VEIO" (recebido por empresa), "O QUE EXPLICA O MÊS" (eventos encerrados e variação até hoje) e mini cartões Caixa / Em andamento / Próximos.
2. **Empresas · A receber** — abre por padrão em "A receber · todos os meses" (mudou em 08/11, antes abria zerado, `:69-70`). Tem busca, seletor de indicador e chips Todas/Pagos/Pendentes/Próximos/Em andamento/Em atraso/Sem vencimento. Cartão rosa quando há dívida.
3. **Calendário** — grade do mês alternando Recebimentos/Trabalho, mais barras "Entradas por dia". Nota da tela: "Cachês fechados não são divididos entre dias".
4. **Comparações** — "duelo" de duas barras, chips "Mesmos dias" × "Mês inteiro", filtro por empresa e "Contribuição das empresas" para a diferença (`financeExplorer.js:78-96`).
5. **Próximos meses** — 6 meses à frente, cada um com Faturamento previsto, Recebimento com data (só vencimentos cadastrados) e Sem data de pagamento. Mais o link "cenário +10 dias" (`financeExplorer.js:61-67`).
6. **Conferência** — "Confiança em cada número", com 5 grupos: datas estimadas, valor recebido não informado, valores de cadastro antigo, diferença para o cálculo, pendências a partir do dia 10 (`AllAccessDinheiro.jsx:127-152`). Há um glossário "Fontes que não se confundem".
7. **Fiscal** (`FinanceLegacyPanels.jsx:63-84`):
   - anel do MEI = recebido no ano ÷ R$ 81.000 (rosa a partir de 90%);
   - cartão fixo "DAS MEI · Dia 20";
   - contador "shows feitos sem nota";
   - `NfTracker`: lista com/sem NF; ✨ quando a IA conferiu a nota (`nfe_analise`);
   - `IRSummary` "PARA O CONTADOR · IMPOSTO DE RENDA": receita, despesas, lucro e margem do ano, mês a mês, com compartilhar/copiar para o contador (`IRSummary.jsx:87-110`).
8. **Análise** — encerrados no mês, "Feitos e não pagos", "Por função" (só com 2 ou mais funções, via `role_rates`) e `HoursReviewList` "SHOWS PARA REVISAR" (possíveis erros de horas/cachê; só mostra, nada corrige sozinho).

**Exportar PDF.** Não gera PDF de verdade. Abre uma janela HTML e chama `window.print()` (`financeDashboardExport.js:60-69`). Com os valores ocultos, ele se recusa ("Mostre os valores para exportar"). Navegador que bloqueia pop-up mostra o erro "Permita abrir a janela…".

**"Recebi".** Abre `PaymentConfirmModal`, que pede valor, forma e "Data do Recebimento — escolha o dia do depósito". Tem a trava de horas: se faltar hora lançada, avisa, mas permite "cobrar assim mesmo" (`hoursGate.js:1-5`).

**"Cobrar"** abre o WhatsApp com mensagem pronta (`buildChargeMessage`).

**Problemas.**
- Os componentes sem nenhum import são **código morto**: `ActivityHeatmap`, `CacheEvolutionChart`, `CashflowForecast`, `CategoryBreakdown`, `ClientDetailedTable`, `ExpenseAnalysis`, `ExportManager`, `FinancialSummary`, `HoursOriginChart`, `MonthlyTrend`, `ReceivablesAging`, `ReportEventList`, `ReportsChart`, `SeasonalityChart`, `SmartInsights`, `TopClients`, `WeekdayBreakdown`, `WorkAnalytics`, `YearOverYear`. `DrilldownModal` só é usado na Agenda.
- O "aging" e o "fluxo de caixa" do pedido hoje **são** a aba Empresas + o chip "Em atraso" e a aba Próximos meses. Não existe mais tela própria de aging, e CSV/ICS sumiram.
- Duas implementações do "recebido no ano": o anel MEI usa `financeDashboard` e o IR usa `financeMetrics`. As regras coincidem (pago com valor final, pela `paid_date`), mas é código duplicado.
- O texto do orçamento diz "Pagamento em até 30 dias após o evento" (`quote.js`), enquanto a cobrança do app começa no 10º dia. São prazos diferentes comunicados ao cliente e ao técnico.

### 2.2 Pendências (porta de entrada a partir de Dinheiro)

`buildPendencias` (`pendencias.js:6-11, 70-119`) separa os grupos `receber` (terminou e não pagou, com data sugerida para a baixa), `pagosSemValor`, `semHoras`, `saidaAberta` (deu CHEGUEI sem registrar saída) e `semNota` (empresa, trabalho feito, sem NF). O **total do badge não soma `semNota`** (`:119`). O mesmo número aparece no Início e no Dinheiro.

### 2.3 Clientes (`/clients`) e ClientDetail (`/client-detail?id=`)

**Lista.**
- Busca "Buscar cliente ou contato…".
- Chips Todos/Ativos/Inativos/Rascunhos/Empresas/Pessoas (`Clients.jsx:333-338`).
- Cada cartão traz: barra com a cor da empresa (`brand_color`), logo ou iniciais, contato, nº de shows, **"Em 2026"** (total do ano pelo fim do trabalho) e "falta R$ X" em rosa.
- Menu ⋯ com Editar/Excluir.

**Regras.**
- **Ativo** = teve evento não cancelado que começou há 0–90 dias. É regra única, criada depois que existiam quatro diferentes (`clientActivity.js:1-8`).
- **Rascunho** = `profile_complete=false`: cliente criado rápido pelo combobox do evento.
- **Painel Inativos** (só no filtro "Todos") lista quem tem histórico e está parado há mais de 90 dias, com botão de reativação por WhatsApp e mensagem pronta (`InactiveClientsPanel.jsx:19-40`).

**ClientDetail.** Tem voltar, Editar, WhatsApp, Ligar e "Novo job" (já com o cliente preenchido). Mostra 4 cartões, histórico de shows e anotações editáveis em linha.

**Formulário (`ClientForm`).**
- Alternância Empresa/Pessoa. Para empresa nova aparece a busca `CompanySearchInput`, com 3 abas: **Pesquisar** (nome + cidade), **CNPJ** (14 dígitos) e **NF-e XML** (lê destinatário e emitente do XML) (`CompanySearchInput.jsx:229-233`).
- A busca roda em paralelo no catálogo local e na edge `search-company` (BrasilAPI/CNPJá; logo via Clearbit pelo domínio) (`:279-282`).
- Ao salvar uma empresa nova, faz `upsertCompany` no **catálogo compartilhado** `companies` (`ClientForm.jsx:275-288`). Edições propostas por usuários viram **sugestões** para o dono revisar (`companyService.js:112`).
- Campos de negócio:
  - "Modelo de Pagamento Padrão": Padrão do Sistema (Horas Extras com base de 12h), Horas Extras ou Meio Cachê & Dobra;
  - permitir meio + dobra juntos;
  - cachê padrão por diária;
  - **Alimentação**: Cliente reembolsa (soma no a receber), Cliente paga no local (só informativo), Por minha conta (vira despesa) (`mealPolicy.js:1-14`);
  - portal de NF do cliente, logo, cor e notas.
- Regra do AGENTS.md: `clients.company` é TEXTO. A ficha do catálogo vem pelo join `catalog:`.

**Problemas.**
- **Números falsos no ClientDetail** (`ClientDetail.jsx:342-358`):
  - "CACHÊ COMBINADO por diária" lê `client.default_rate`, coluna que não existe (o formulário grava `default_daily_cache`). Na prática mostra a **média por evento**, não por diária.
  - "ALIMENTAÇÃO padrão deste cliente" lê `default_meal_allowance`, que também não existe, e cai no **texto fixo "R$ 40"**. O formulário grava `meal_policy`/`meal_daily_value`.
- **"COSTUMA PAGAR EM … depois do show"** mostra uma palavra ("Paga em dia"/"Atrasado"/"Em dia"), não dias. O critério é "≥80% dos realizados já pagos", não pontualidade (`ClientDetail.jsx:97, 330-336`).
- **Dinheiro calculado fora do módulo único**: Clientes e ClientDetail usam `calculateEventReceivableAmount` em linha (`Clients.jsx:105-170`; `ClientDetail.jsx:80-113`). O "Em 2026" ignora `paid_amount` dos eventos pagos e o "falta" usa `fim < hoje`, enquanto o Dinheiro também usa o status. Os valores podem divergir do Dinheiro, o que contraria a regra do `RELATORIO_VIDA_APP` ("não recalcular dinheiro inline").
- **Interações com cliente estão órfãs.**
  - `ClientInteractionLog`, `ClientDetailModal` (706 linhas) e `ClientInsightsModal` não são importados por ninguém.
  - Só `fetchPendingFollowUps` (`useClientInteractions.js:55-66`) é usado, no `AlertsPanel` da Agenda. Como nenhuma tela cria interação, esse alerta nunca dispara para dados novos.
  - Não encontrei migração de `client_interactions` em `supabase/migrations`.
- `sortBy` está fixo em `'nome'`: o código de ordenar por pendência/eventos/recente não tem controle na tela (`Clients.jsx:95`).
- Há dois caminhos de CNPJ: `cnpjSearch.js` (navegador → `open.cnpja.com`) e a edge `search-company`.

### 2.4 Metas (`/goals`) e MEI

**Para quê.** Gamificar a carreira e acompanhar o mês. Header "SUA CARREIRA NA ESTRADA — METAS". Abas: Metas · Nível · Conquistas · MEI (`Goals.jsx:486`).

**Metas.**
- Círculos de progresso: diárias do mês e recebido contra a meta.
- Ritmo: "1 show a cada X dias" e "no ritmo".
- Mensagem de mês batido, compartilhar progresso no WhatsApp, próximos shows, gráfico de 12 meses com a linha da meta e sequência de meses batidos.
- Padrões: **10 diárias** e **R$ 5.000** se o perfil estiver vazio (`:346-348`).
- **Diária = dia único trabalhado**: duas empresas no mesmo dia contam 1 (`useBackstageData.js:113`; texto no Perfil e no Onboarding).
- A meta de "receita" é medida pelo **recebido** (`faturamento_pago` = pago no mês pela `paid_date`), embora o Onboarding a chame de "Meta de faturamento/mês". No Dinheiro, "faturamento" significa outra coisa: encerrados no mês.

**Nível** (por shows já feitos): Staff 0 · Backstage 5 · All Access 20 · Headliner 50 · Lenda 100 (`Goals.jsx:230-234`).

**Conquistas** (6): Primeira Diária, 5 Shows, Em Chamas (20), Pro do Palco (50), Meta Financeira e Agenda Cheia. A festa aparece uma vez por conquista. Em aparelho novo, as que já existiam são marcadas como vistas sem festa (`:463-484`).

**MEI** (`MeiDashboard`):
- medidor do recebido no ano contra **R$ 81.000** e projeção até dezembro;
- alertas em 70/85/95/100% e quando a projeção passa de 90%;
- cartão do DAS com vencimento e link "Pagar DAS no Portal MEI" (aparece a 7 dias ou menos);
- valores 2026 em `meiConstants.js:3-13` (DAS serviços R$ 86,05; o comentário pede atualizar todo janeiro).
- O tipo de DAS está **fixo em "services"** (`Goals.jsx:1171`): não há campo para comércio ou ambos.

### 2.5 Mapa (`/mapa`, "Mais › Mapa") — "MINHA TURNÊ"

- Contadores SHOWS / CIDADES / ESTADOS (só shows já feitos e não cancelados).
- Mapa SVG do Brasil com estados pintados e pontos por cidade, usando `location_lat/lng` do evento ou o centróide da UF. Tem zoom/pan e destaca o "Mais recente".
- Lista de cidades com os shows e quanto **recebeu** em cada uma (`Mapa.jsx`; `BrazilVisitedMap.jsx:199-298`).
- Depende de o evento ter `location_city`/`location_state` preenchidos.
- O link antigo `/reports#mapa` redireciona (`Reports.jsx:134-136`).
- **Divergência:** o tour ainda diz que o Dinheiro tem "o mapa do Brasil" (`appTourSteps.js:93-97`).

### 2.6 Perfil (`/profile`)

O topo é um "CREW PASS · DESDE {ano}", com foto (trocar/remover), nome e contadores SHOWS/CIDADES (`ProfileSimple.jsx:153`). Em seguida vem o banner de ativar avisos. Depois, nesta ordem:

1. **Minhas funções e cachês**: função principal; "Cachê da função principal por diária" (preenche o Novo trabalho); "Outras funções (cachê diferente)" (`role_rates`, ideia #109); Especialidades.
2. **Como você registra o trabalho** (recolhível): "Ficha completa" ou "Só entrada e saída" (modo ponto; o evento pode ter regra própria) (`workLogMode.js`).
3. **Meu kit de equipamento**: grava na hora, sem passar pela barra SALVAR, e vira "Usar meu kit" no show (`KitEditor.jsx:6-7`).
4. **Meus dados**: nome, telefone, cidade, UF, anos de experiência; e-mail da conta só para leitura.
5. **Recebimento e fechamento**: tipo de chave PIX, chave (com detecção de tipo e aviso), CPF/CNPJ (MEI) e "Subtítulo no PDF". Vai na cobrança por WhatsApp, no PIX copia e cola e no PDF de fechamento. Fica em `user_settings`.
6. **Minha meta do mês**: diárias e R$.
7. Barra **SALVAR**: aparece só quando algo mudou e grava perfil + PIX juntos. Se só uma parte falhar, diz qual ("PIX salvo só neste aparelho", `:230-290`). Um reload do perfil **não apaga o que está sendo digitado** (`mergeFresh`, correção de 10/11).
8. **Modelos de evento** (`EventTemplatesManager`), **Avisos no celular** (tipos: Shows / Pagamentos / Metas + "Testar notificação") e **Google Agenda** (`GoogleCalendarSync`).
9. **Ajuda e suporte**: Abrir manual, Rever tour, Enviar feedback. Para o dono aparecem também "Inbox de feedback (N)" e "Catálogo de empresas" (`:751-780`).
10. **Conta**:
    - "Mostrar valores" (olho que esconde R$ no app todo; fica em localStorage e no servidor);
    - Privacidade e termos;
    - **Baixar meus dados**: JSON com eventos, diárias, clientes, despesas e configurações. Não inclui perfil, modelos, histórico do Roadie nem arquivos, e **não serve para restaurar** (`userDataBackup.js:4, 37-44`);
    - **Sair**: funciona offline e encerra a sessão local (`:309`);
    - **Excluir minha conta**: digitar "EXCLUIR" → edge `delete-account` apaga arquivos do Storage, revoga o Google, desliga a autoria no catálogo (a empresa fica), apaga o perfil e a conta, e o resto vai em cascata (`delete-account/index.ts`).
11. **Instalar como app** e rodapé "versão {build}" com "procurar atualização".

### 2.7 Ajuda e tour

- **Manual** `/help` (`AppHelp.jsx` + `userManualContent.js`, 12 seções) e botão "Prefere um tour visual?".
- **Tour** (`AppTour.jsx`): roda uma vez depois do onboarding e marca `profiles.tour_completed_at`; 9 passos (Bem-vindo → Pronto para o palco) e uma variante do mapa.
- **Manual desatualizado** (`userManualContent.js:194-236`): seção "Relatórios" com filtros de período, abas "Visão Geral / Clientes / Despesas / Trabalho / Atividade", Aging, Exportar CSV/ICS e "Mapa do Brasil". Nada disso existe assim hoje. As seções também se chamam "IA Mentor" (hoje Roadie) e "Relatórios" (hoje Dinheiro).

### 2.8 Admin (só o dono)

`isAppOwner` = `profiles.role='owner'` **ou** e-mail em `VITE_OWNER_EMAIL`. Na interface vale qualquer um dos dois; o RLS exige `role` (`isAppOwner.js`). Quem não é dono é redirecionado para "/".

- **Inbox de Feedback** (`/admin/feedbacks`): filtros Todos/Novos/Em análise/Resolvidos; tipos bug/sugestão/dúvida/elogio; nota do dono; contador de novos na TopBar e no Perfil.
- **Catálogo de empresas** (`/admin/empresas`), em três abas:
  - **Sugestões**: atual × sugerido, com Aprovar/Recusar via RPC `revisar_sugestao_empresa`;
  - **Completar**: empresas com CNPJ sem razão social, cidade ou CNAE, preenchidas pela Receita só no que está vazio;
  - **Histórico** de mudanças.
  - A origem aparece como "Receita Federal", "Nota fiscal" ou "Digitado por usuário".

### 2.9 Página pública de fechamento (`/fechamento?t=TOKEN`) e PDFs

**Como gera.** No `EventDetailModal`, "Link de Fechamento & PIX" monta um **snapshot** autocontido (prestador, cliente, dias, reembolsos, total, vencimento, PIX, NF) com `buildClosingShareData`. A RPC `criar_link_fechamento` grava em `closing_shares` um token aleatório (2 UUIDs, 48+ caracteres) que **vence em 30 dias** (migração 040). O link é copiado para mandar no WhatsApp.

**O que o cliente vê** (sem login):
- "FECHAMENTO DE SERVIÇO": prestador, "PARA" (razão social, CNPJ), dias com valores, reembolsos, total e vencimento combinado;
- se já pago, "PAGO ✓";
- senão, "PAGAR COM PIX": QR, copia e cola gerado no navegador a partir da chave (o payload não vem pronto no link, `PublicClosingPage.jsx:49-50`) e chave copiável;
- botão **"Já paguei"** → RPC `avisar_pagamento_fechamento` grava `client_notice_at` uma vez e a tela mostra "AVISO ENVIADO ✓". Isso **não dá baixa** (migração 042);
- baixar o PDF do fechamento.

**Problema.** `client_notice_at` **não é lido em lugar nenhum** de `src/` nem das funções. O técnico nunca fica sabendo que o cliente disse "já paguei": não há push, badge ou item em Pendências. Também não há tela para listar ou revogar links (`revoked_at` existe no banco, sem interface).

**PDFs no EventDetailModal** (react-pdf, carregado sob demanda):
- Fechamento (`EventPDFDocument`, pode sair com valores ocultos);
- **Orçamento** (`QuotePDFDocument`, nº de série, validade de 7 dias, condições por modelo de pagamento, alimentação, prazo e PIX; no celular abre o "Compartilhar" com o PDF, no PC baixa e abre o WhatsApp) (`quote.js`; `EventDetailModal.jsx:761-797`);
- Contrato (`ContractPDFDocument`);
- Recibo (`ReceiptPDFDocument`).

### 2.10 Login, cadastro, onboarding, senha

- **Login** "ALL ACCESS · ÁREA RESTRITA" (e-mail/senha e Google; dica: "Se você entrou com Google antes, use o botão de Google"). "Esqueci a senha" envia um link para `/auth/callback?type=recovery` → `/reset-password`.
- **Cadastro** "NOVA CREDENCIAL": senha com mínimo de 6, aceite obrigatório de Termos e Privacidade, depois "CONFIRME SEU E-MAIL ✓".
- **Senha vazada**: cadastro e redefinição consultam o HaveIBeenPwned por k-anonymity. Só o prefixo do SHA-1 sai do aparelho, e a checagem não bloqueia se a internet falhar (`passwordCheck.js`). Substitui um recurso pago do Supabase.
- **Onboarding** (`/onboarding`, 5 passos): (1) nome, WhatsApp, cidade, UF; (2) área; (3) especialidades; (4) anos de experiência, valor da diária, meta de diárias e meta de faturamento; (5) revisar e "Entrar". As rotas forçam o onboarding até `profiles.onboarding_complete` (`routes.jsx:58-73`; `authContext.jsx:211`).
- **Google OAuth** do app ainda está em modo de teste ou verificação: só e-mails testadores conseguem (mensagem em `googleOAuthErrors.js:11`; RELATÓRIO "OAuth para todos pendente").

### 2.11 Avisos: sino in-app e push

**Sino (NotificationCenter na TopBar)** — regras em `notificationRules.js`: Hoje em cena, Show amanhã, Pagamento pendente/vencido (a partir do dia 10), Registre sua saída, Registre as horas, Meta quase lá.

**Push** (Web Push VAPID, `send-push-digest` + `_shared/pushDigest.ts`):

| Rodada | Horário (cron em UTC) | O que manda |
|---|---|---|
| `brief` "Escala do dia" | 8h BRT (`0 11 * * *`, migração 049) | Um aviso só, que resume o dia. |
| `digest` | 18h BRT (`0 21 * * *`, migração 027) | Tudo: shows, horas, pagamentos, meta. |
| `exit` | De hora em hora, minuto 17 (migração 048) | Só a saída esquecida, até 3 por vez. |

- Os tipos respeitam as chaves Shows/Pagamentos/Metas do Perfil. Metas vem **desligado por padrão** (`pushDigest.ts:132`).
- O deduplicador `push_sent_log` é **por dia**: um pagamento atrasado pode notificar todo dia às 18h.
- Assinatura que retorna 404/410 é apagada sozinha.
- Toque na notificação abre a tela certa (`/pendencias?grupo=…`, `/calendar?event=…`).
- No iPhone o push só funciona com o app instalado na Tela de Início (texto do banner).

**Problema.** "Sair da conta" não chama `unsubscribeFromPush`. O aparelho continua recebendo push com nomes de shows e valores do usuário que saiu. `PushSubscriptionSync` até renova a assinatura no próximo login.

### 2.12 Instalação PWA e offline (como o usuário vê)

**Instalação.**
- Card "Instalar como app" no Perfil. **Só aparece onde existe `beforeinstallprompt`** (Android/Chrome/desktop). No iPhone não há card nem passo a passo, só a linha do banner de avisos.
- Manifesto: "Backstage", standalone, retrato. Ele aponta para `/screenshots/*.png`, **que não existem em `public/`**.

**Atualização.**
- `autoUpdate` + `skipWaiting`.
- `PwaLiveUpdater` confere versão nova a cada 45 s e ao voltar para o app.
- Botão "procurar atualização" no rodapé do Perfil.
- Chunk velho depois de deploy causa um reload automático.

**Offline.**
- O IndexedDB (`backstage-offline-v1`) espelha **eventos, clientes, despesas e diárias**, com fila de criar/editar/apagar e sync silencioso ao reconectar.
- O banner "Sem internet — seus dados continuam disponíveis" só aparece sem rede.
- O resto (perfil, metas, MEI, estatísticas) depende do cache Workbox **NetworkFirst** de todo `*.supabase.co` (7 dias, 200 entradas, timeout de 8 s) e do perfil em localStorage.
- Telas sem cache mostram "Não deu para carregar… sem internet e este aparelho ainda não guardou esses dados" (`Reports.jsx:199-209`).
- **Privacidade:** "Sair" não limpa o IndexedDB nem o cache `supabase-api`. Os dados do usuário anterior ficam no aparelho até 7 dias. O perfil offline, esse sim, é limpo.

---

## 3. Perguntas que só o Guih responde

1. **"Já paguei" do cliente**: deve virar push e item em Pendências ("Cliente diz que pagou — confira e dê baixa")? Ou foi proposital deixar só como registro?
2. **Prazo padrão de pagamento**: o orçamento promete "até 30 dias" e o app cobra a partir do 10º dia. Qual é o certo para o seu mercado? Deve ser um campo por cliente ("costuma pagar em X dias") que alimente orçamento, cobrança e o cartão do ClientDetail?
3. **Código morto do antigo Relatórios** (Aging, Fluxo de caixa, Sazonalidade, Top clientes, CSV/ICS): apagar ou trazer algo de volta para dentro do Dinheiro? Você sente falta de algum?
4. **Meta "de receita"**: ela deve medir o **recebido** (dinheiro que caiu, como hoje) ou o **faturamento** (shows feitos no mês, como o Onboarding sugere)?
5. **MEI**: todos os usuários são MEI de serviços? Vale perguntar o tipo de DAS (e se é MEI) no onboarding/perfil, em vez de fixar "services" e mostrar o anel MEI para todos?

---

## 4. Glossário encontrado no app

- **All Access**: nome do visual atual (preto, amarelo `#ffd400`, rosa `#ff2e88`, fontes "poster"/"tag"). Também é o 3º nível de carreira (20 shows) e o selo da tela de login.
- **Dinheiro**: a aba que substituiu "Relatórios" (`/reports`).
- **Recebi / dar baixa**: confirmar o recebimento com valor, data do depósito e forma. Grava `paid_amount`/`paid_date`.
- **Recebido / Faturamento / A receber / Resultado de caixa**: ver a tabela de regras em 2.1. Nas Metas, "faturamento" é usado para o recebido.
- **Conferência**: aba que separa datas estimadas, pagos sem valor, valores antigos e diferenças.
- **Data estimada (+10)**: data de recebimento reconstruída como fim do evento + 10 dias. Também é o "cenário +10" da previsão.
- **Valor antigo**: `actual_revenue` usado como valor final em pagamentos anteriores ao campo `paid_amount`.
- **Pendências**: `/pendencias`, com os grupos receber, pagos sem valor, sem horas, saída aberta e sem nota.
- **Diária**: dia único trabalhado (duas empresas no mesmo dia = 1).
- **Cachê**: valor por diária. Pode ser por função (`role_rates`).
- **Horas Extras (12h base)**: modelo padrão, com a diária cobrindo até 12h.
- **Meio Cachê & Dobra**: até 6h meio cachê, até 12h cheio, acima disso dobra.
- **CHEGUEI**: registro de entrada no local. A saída esquecida gera aviso de hora em hora.
- **Fechamento**: resumo do serviço para a produtora, em PDF ou no link público com PIX.
- **Orçamento**: PDF de proposta com validade de 7 dias.
- **Escala do dia**: push único das 8h.
- **Crew Pass / Minha turnê / Kit**: topo do Perfil / tela do Mapa / lista de equipamento usada no show.
- **Rascunho**: cliente criado rápido, com `profile_complete=false`.
- **Empresa / Pessoa**: `client_type` do cliente.
- **Catálogo de empresas**: tabela compartilhada `companies` (CNPJ, razão social, logo), alimentada pela Receita, por NF-e e por usuários, com sugestões revisadas pelo dono.
- **Níveis**: Staff → Backstage → All Access → Headliner → Lenda.
- **Mostrar valores**: olho que troca R$ por •••••.
- **Roadie**: assistente de IA (antes "IA Mentor"), rota `/roadie`.
- **DAS / limite MEI**: guia mensal (vence dia 20) e teto anual de R$ 81.000.


# Parte 4 — Dados, servidor e segurança (como o Backstage Pro funciona por trás)

Conselheiro: banco, servidor e segurança. Fonte: `/tmp/estudo-wt` (cópia da `main`), só leitura de arquivos. Nenhum acesso ao banco real.

## 1. Resumo em 5 linhas

1. O app é uma SPA React/Vite na Vercel que fala direto com o Supabase (Postgres + RLS, Auth, Storage, Realtime, Edge Functions). Não existe backend próprio: as regras de negócio (cachê, horas, a receber) rodam no navegador, em `src/lib/*`.
2. O banco tem 17 tabelas em produção. Cada usuário só vê as próprias linhas (`auth.uid() = user_id`). Fogem do padrão o catálogo compartilhado `companies` (com gatilhos de "só enriquecer" e sugestões) e o link público de fechamento (`closing_shares`, lido por RPC `SECURITY DEFINER`).
3. São 9 edge functions: Gemini (Roadie, recibo, NF-e, ler trabalho), Google Agenda (OAuth + sync a cada 15 min), Web Push (3 crons), busca de CNPJ e excluir conta.
4. Offline: espelho em IndexedDB + fila de sincronização por usuário. O PWA guarda por 7 dias, no Cache Storage, as respostas GET do Supabase.
5. Riscos de segurança: detalhes só no Projeto do claude.ai (repositório público).

---

## 2. Corpo

### 2.1 Arquitetura geral

- **Front**: React + Vite + `vite-plugin-pwa` (`vite.config.js:10-60`). O deploy é na Vercel (`vercel.json`: build `npm run build`, saída `dist`, todas as rotas reescritas para `/index.html`). Não há headers de segurança configurados (CSP, HSTS etc.).
- **Cliente Supabase**: `src/lib/supabase.js:112-126`. Usa PKCE, `persistSession` e `autoRefreshToken`, com um `fetch` próprio que:
  - corta em 20 s só as chamadas `/rest/v1/` (`:31-46`);
  - ao ver `JWT expired` tenta renovar uma vez e, se o servidor recusar, faz `signOut` local (`:51-81`).
- **Hooks de dados**: `@/lib/useEvents|useClients|useExpenses|useDailyWork` são *aliases* no Vite para as versões offline (`vite.config.js:70-73`). Toda tela passa pela camada offline sem perceber.
- **Realtime**: um canal por usuário escuta `events, clients, expenses, daily_work, user_settings, profiles` com filtro `user_id=eq.<id>` (`src/components/context/RealtimeSyncProvider.jsx:5-34`) e repassa pelo `realtimeBus`, que faz os hooks buscarem de novo. A migration 028 adiciona as tabelas à publicação, com `replica identity full`.

### 2.2 Tabelas (produção = retrato em `e2e/helpers/dbSchema.js`, de 22/10)

Atenção: o retrato do banco real tem colunas legadas obrigatórias que **nenhuma migration cria**: `events.event_date!`, `daily_work.work_date!`, `hours_worked`, `description`. O app mantém essas colunas em sincronia: `useEvents.js:35-37`, `useDailyWork.js:9-18` e o gatilho da migration 045. Conclusão: **as migrations não recriam o banco de produção** (ver 2.10).

| Tabela | Para que serve | Colunas-chave | Quem lê/escreve | RLS / gatilhos |
|---|---|---|---|---|
| `profiles` | Perfil profissional | name, category, daily_rate, metas, `role` (user/owner), work_log_mode, role_rates, tour_completed_at | app (upsert em `authContext.jsx`, `ensureUserProfile.js`) | FOR ALL `auth.uid()=id` (001). O gatilho `profiles_proteger_papel` impede o usuário de virar owner (038:22-41) |
| `clients` | Clientes do técnico | name, client_type empresa/pessoa, default_daily_cache, policy_default_payment_model, meal_policy/meal_daily_value, company_id → companies, brand_color, invoice_portal_url | app, google-calendar (cria cliente pelo nome) | FOR ALL user_id (003) |
| `events` ("trabalho") | Show/diária | start/end_date (+event_date legado), horários, status, payment_status, daily_cache_value, payment_model HORAS_EXTRAS / MEIO_CACHE_E_DOBRA, payment_due_date, paid, paid_amount, paid_date, paid_date_meta, nfe_* e nf_*, meal_policy, work_log_mode, equipment_items, checklist_items, google_* | app, google-calendar, send-push-digest | FOR ALL user_id (002). O gatilho `events_touch_updated_at` ignora colunas google_* (043) |
| `daily_work` ("horas do dia") | Um dia trabalhado | date + work_date, entry/exit_time, total/overtime_hours, daily_cache (valor do dia), regime meia/cheia/dobra, hora_extra, origem lancada/estimada, meal_allowance, photo_url | app, RPC 12h, push | FOR ALL user_id. Índice único (user, event, date) (036). Gatilho que mantém date e work_date juntas (045) |
| `expenses` | Despesas | amount, expense_date, category, paid_by (client_reimburses/client_paid/self), is_reimbursable, reimbursed, distance_km, receipt_url | app | FOR ALL user_id |
| `user_settings` | Preferências | tema, widgets, push_*, google_* (conectado, agenda, import, palavras, busy check, último erro), pix_key/tipo, cpf_cnpj, report_*, km_rate, equipment_kit | app, callback Google, crons | FOR ALL user_id; `user_id` único |
| `companies` | **Catálogo global** de empresas (compartilhado) | name, legal_name, trading_name, aliases[], search_text, cnpj (único), source, verified, created_by | todos os logados | SELECT/INSERT/UPDATE `to authenticated` (023/033), DELETE só o criador. Gatilhos: `companies_somente_enriquecer` (052: campo vazio é completado; valor existente trocado vira sugestão; telefone e e-mail só o criador muda), `companies_zz_search_text`, `companies_registrar_historico` (SECURITY DEFINER) |
| `company_suggestions` | Fila de correções para o dono aprovar | field, current/suggested_value, source usuario/receita/nfe, status | gatilho insere; owner revisa por RPC | Insert só como si mesmo; leitura do autor ou do owner |
| `company_changes` | Histórico do catálogo | action criou/preencheu/alterou/aprovou_sugestao | só gatilho; só o owner lê | — |
| `closing_shares` | Link público do fechamento | token (2 UUIDs, 64 hex), snapshot jsonb, expires_at (30 d, máx. 90), revoked_at, client_notice_at | RPCs | Sem INSERT direto. SELECT/UPDATE/DELETE do dono (040) |
| `push_subscriptions` | Inscrições Web Push | endpoint, p256dh, auth | app, functions | FOR ALL user_id |
| `push_sent_log` | Evita repetir aviso no mesmo dia | user, notification_key, sent_date | só service role | RLS ligado, sem política |
| `google_calendar_connections` | Tokens OAuth do Google | refresh_token, access_token, expiração, scope | só service role | RLS ligado, sem política; tokens em texto puro |
| `feedback` | Feedback, bugs e prints | type, status, page_path, screenshot_url, owner_notes | app (`useFeedback.js`), owner (`AdminFeedbacks`) | Insert/leitura do próprio; owner lê e atualiza (029) |
| `client_interactions` | CRM: log de contatos + follow-up | type, notes, follow_up_date | `useClientInteractions.js`, AlertsPanel | **Nenhuma migration cria esta tabela.** Ela existe no banco (dbSchema) e no AGENT_LOG:1129, então a RLS não pode ser conferida pelo repositório |
| `notifications`, `event_templates`, `ai_conversations` | Legado | — | **nenhum `.from()` no código** (o histórico do Roadie fica no localStorage, `mentorHistory.js`) | FOR ALL user_id |

### 2.3 Funções RPC e de banco

- `aplicar_12h_automaticas(event, cache, nota)` (035:44-105): roda como **SECURITY INVOKER**. Trava o evento (`for update`), cria os dias sem registro com 08:00–20:00, 12 h, `regime='cheia'`, `origem='estimada'`, e marca `auto_hours_applied`. Recusa evento cancelado ou com mais de 60 dias. Chamada só pelo botão manual (`EventDetailModal.jsx:823`).
- `criar_link_fechamento(event, snapshot, dias)` (040:41-88): SECURITY DEFINER. Confere se o evento é do usuário, limita o snapshot a 200 KB e **sobrescreve nome e PIX** com o `user_settings` do servidor.
- `ver_link_fechamento(token)` e `avisar_pagamento_fechamento(token)` (042): liberadas para `anon`. Exigem token de 48+ caracteres, válido e não revogado.
- `revisar_sugestao_empresa`, `nomes_usuarios_para_dono` (038/051): só funcionam para o owner (`is_app_owner()`).
- `cnpj_valido` confere os dígitos verificadores. `bp_sem_acento` e `bp_busca` fazem a normalização de busca.
- O RELATORIO (linha 306) registra "8 funções SECURITY DEFINER chamáveis por anon/authenticated" como pendência. Todas têm checagem interna; o risco está na superfície, não em uma falha conhecida.

### 2.4 Storage

O app usa um único bucket, `backstage`, **público**, com limite de 5 MB (010). Os arquivos ficam em `<user_id>/<pasta>/<timestamp>-<uuid>.<ext>` (`src/lib/uploadFile.js:6-10`).

Pastas: `receipts` (comprimidos para JPEG 1600 px, `:21-37`), `nfe` (`nfeFileSafety.js:39`), fotos de horas, logos, avatar e `feedback`.

- A 037 tirou a leitura pública por listagem: cada usuário só lista a própria pasta, e o owner lê `*/feedback/*`. **Mesmo assim, o link direto continua aberto para qualquer pessoa** (bucket público, `getPublicUrl`). NF-e (com CPF/CNPJ), recibos e prints ficam acessíveis a quem tiver a URL. O bucket privado com link temporário está previsto na própria 037:10 e ainda não foi feito.
- Os tipos aceitos na migration são só imagens. O PDF foi liberado direto no painel (AGENT_LOG:499-504), sem migration.

### 2.5 Edge functions (`supabase/functions`)

| Função | O que faz | Quem chama | Externo | Autenticação |
|---|---|---|---|---|
| `ai-chat` (Roadie) | O app monta o "retrato da conta" (`src/lib/roadie/context.js`) e manda junto com a conversa. A função monta o prompt com rotas e ações (`/acao/baixa`, `/acao/horas`...) e chama o Gemini 2.5 Flash (últimas 16 mensagens, 1400 tokens). Sem IA, responde com regras locais (`:82-136`) | `pages/AI_Mentor.jsx` | Gemini | `getUser()` com o JWT do usuário |
| `analyze-receipt` | Lê a foto do recibo → título, valor, data, categoria | `analyzeReceiptApi.js` | Gemini | JWT. **Faz `fetch(image_url)` de qualquer URL** (`:58`) |
| `analyze-nfe` | Baixa o PDF, sobe na Files API do Google, extrai número, valor, tomador e CNPJ, e confere com o evento (tolerância de R$ 1) | `NFeAttachment.jsx` | Gemini Files API | JWT. **`fetch(pdf_url)` sem restringir o domínio** (`:135`) |
| `analyze-job` | "Ler com IA": transforma uma mensagem ou foto de credencial em rascunho de trabalho (valida UF, datas, cachê entre 50 e 100 mil) | `analyzeJobApi.js` | Gemini | JWT |
| `search-company` | Busca por CNPJ (BrasilAPI → fallback open.cnpja) ou por nome (open.cnpja). Logo via `logo.clearbit.com` (`:28-31`) | `CompanySearchInput.jsx`, `AdminEmpresas.jsx` | BrasilAPI, CNPJá, Clearbit | Sem checagem no código. Depende do `verify_jwt` padrão da plataforma |
| `google-calendar` | Ações: `auth-start`, `disconnect`, `list-calendars`, `push-event`, `delete-event`, `sync-now`, `busy-days`, `dedupe-events` e `sync-all` (só cron) | `googleCalendarApi.js`, cron 044 | Google Calendar | `verify_jwt=false` no `config.toml`. O login é conferido no código (`index.ts:495-503`) |
| `google-calendar-callback` | Recebe o retorno do OAuth: confere o `state`, troca o code, grava os tokens e redireciona para `/profile?google_connected=1` | Google | OAuth2 | `verify_jwt=false`. Confiança só no `state` |
| `send-push-digest` | Modos `brief` (Escala do dia, 8h), `digest` (lembretes das 18h) e `exit` (saída esquecida, de hora em hora). Usa a regra de `_shared/pushDigest.ts` e o `push_sent_log` para não repetir | pg_cron | Web Push (VAPID) | `x-cron-secret` ou Bearer igual à service role (`:29-40`) |
| `send-push-test` | Envia um push de teste para o próprio usuário | Perfil | Web Push | JWT |
| `delete-account` | Apaga os arquivos, revoga o Google, solta o `created_by` das empresas, apaga o perfil e o usuário (o resto sai em cascata) | `DeleteAccountDialog.jsx` (palavra "EXCLUIR") | Google revoke | JWT |

Fora das functions, o navegador chama direto o open.cnpja e a BrasilAPI (`src/lib/cnpjSearch.js:7-8`), o Nominatim/OSM para geocodificar (`geocodeAddress.js:1`) e o HIBP para checar senha vazada (`passwordCheck.js:11`). **Não encontrei ReceitaWS.** n8n: só existe `automations/n8n/whatsapp_to_github_agent_pipeline.json`, um fluxo de desenvolvimento (WhatsApp → IA → issue no GitHub). Não faz parte do app em produção.

### 2.6 Crons (pg_cron + pg_net, chave da service role no Vault)

| Job | Quando (UTC → Brasília) | Corpo | Migration |
|---|---|---|---|
| `send-push-digest-morning` | 11:00 → 8h | `{"mode":"brief"}` (Escala do dia) | 049 |
| `send-push-digest-evening` | 21:00 → 18h | `{}` (lembretes: hoje, amanhã, horas, pagamento, meta) | 027 |
| `send-push-exit-hourly` | todo :17 | `{"mode":"exit"}`: saída aberta há mais de 12 h, repete a cada 3 h | 048 |
| `google-agenda-sync` | a cada 15 min | `{"action":"sync-all"}`, timeout de 120 s | 044 |

A URL do projeto está fixa no SQL. Números do push: lembrete de pagamento a partir de 10 dias (`pushDigest.ts:48`), saída após 12 h e repetição a cada 3 h (`:32-33`).

### 2.7 Google Agenda

- **Escopos**: `calendar.events`, `calendar.readonly` e `userinfo.email` (`_shared/googleCalendar.ts:8-12`).
- **Janela de sync**: 30 dias para trás e 180 para frente. Envia no máximo 50 eventos por rodada. O orçamento do `sync-all` é de 100 s (`index.ts:27-31`).
- **Regras**: evento importado tem `google_origin='google'` e o app nunca reescreve o título dele nem o apaga no Google. A importação vem desligada e filtra por agenda e palavras-chave. O cachê só vai para a descrição se `financial_visibility` estiver ligado.
- **Problema de escala**: `syncAllUsers` (`:417-440`) percorre os usuários em ordem fixa. Quando estoura os 100 s, os últimos ficam "deferred" **sempre os mesmos**: com mais usuários, alguns nunca sincronizam.
- O RELATORIO diz que o app OAuth ainda está em "Testing". Nesse modo o Google costuma expirar o refresh token em 7 dias, o que explicaria a mensagem "A conexão com o Google expirou" (`googleCalendar.ts:6`). Isso vem da regra do Google, não é visível no código.

### 2.8 Auth e sessão

- **Formas de entrar**: e-mail e senha, e Google OAuth (`authContext.jsx:126-170`). O retorno é sempre `/auth/callback` com `exchangeCodeForSession` (`AuthCallback.jsx:85`). O `OAuthUrlGuard` corrige `/?code=`.
- **`config.toml` (ambiente local)**: JWT de 1 h, rotação de refresh, senha mínima de 6 e `enable_confirmations=false`. **Não sei** se produção segue isso. O RELATORIO:306 diz que a proteção de senha vazada no servidor está desligada.
- **Perfil**: é criado pelo cliente (`ensureUserProfile.js`), sem gatilho em `auth.users`.
- **Owner**: `profiles.role='owner'` (o banco protege) ou `VITE_OWNER_EMAIL`. O e-mail só libera a interface; a RLS exige o role (`isAppOwner.js:1-9`).
- **Logout** (`authContext.jsx:179-182`): só chama `supabase.auth.signOut()`. **Não limpa** o IndexedDB (`clearUserOfflineData` existe em `offlineDb.js:193` e ninguém chama), nem o cache `supabase-api` do service worker, nem a inscrição de push. Em aparelho compartilhado, os avisos do usuário anterior (com valores) continuam chegando.

### 2.9 PWA e offline

- **Service worker**: Workbox com `autoUpdate`, `skipWaiting` e `clientsClaim`. O precache cobre js/css/html/png/svg/woff2, exceto os pedaços pesados (PDF, gráficos, AI_Mentor). `push-sw.js` cuida do push e do clique. O `PwaLiveUpdater` recarrega em versão nova.
- **Cache em tempo de execução**: tudo que é `*.supabase.co` usa NetworkFirst com 8 s de timeout, até 200 entradas por 7 dias (`vite.config.js:42-51`). Isso inclui respostas GET da REST com dados financeiros e arquivos do bucket. `hardRefresh` só apaga caches precache/workbox (`appBuild.js:50-51`).
- **IndexedDB** `backstage-offline-v1` v2 (`offlineDb.js:1-63`):
  - stores `events / clients / expenses / daily_work` (espelho, índice `user_id`);
  - `sync_queue` (create/update/delete com `tempId`);
  - `id_map` (tempId → id real).
  A fila v1 (gravada com `userId`) foi marcada `legacy_v1` e não é reenviada (decisão de 07/11).
- **Sincronização** (`offlineSync.js:297-330`): roda ao reconectar (`OfflineSyncProvider.jsx`), em ordem de criação.
  - Falhas continuam na fila e são tentadas de novo para sempre, sem limite e sem quarentena.
  - Um item que falha **não bloqueia** os seguintes: um update pode subir antes do create do qual depende.
  - Vale a última escrita (não compara `updated_at`).
  - `daily_work` tem proteção contra dia duplicado (busca o mesmo dia e trata 23505, `:229-255`).

### 2.10 Migrations: estado e divergências

- São 52 arquivos. **Não existe a 024.** `CONSOLIDATED.sql` só cobre as 7 primeiras tabelas e é antigo.
- O banco real tem objetos fora das migrations:
  - `client_interactions`;
  - `events.event_date` e `checklist_items`;
  - `events.payment_method` (existe na 034, mas não no `002`);
  - `daily_work.work_date / hours_worked / description`;
  - PDF liberado no bucket.
- O retrato `dbSchema.js` (22/10) já não tem `expenses.paid_by` (050). A trava de e2e acusaria essa coluna.
- **Recriar o banco do zero a partir do repositório não dá o banco de produção.** É preciso um `supabase db dump` do schema real como base.

### 2.11 Variáveis de ambiente (só nomes)

- **Front (Vercel)**: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (é uma *publishable key* nova), `VITE_VAPID_PUBLIC_KEY`, `VITE_OWNER_EMAIL`, `VITE_APP_VERSION`, `VITE_REGIME_POR_DIA` (ligado por padrão), `VITE_REGIME_POR_DIA_DESDE` (padrão 2026-11-08).
- **Edge (Supabase Secrets)**: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET` (opcional, ver 2.12), `GEMINI_API_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `BACKSTAGE_APP_URL`, `CRON_SECRET`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`.
- **Vault**: `service_role_key`.
- **Scripts e testes**: `SUPABASE_ACCESS_TOKEN`, `PLAYWRIGHT_BASE_URL`, `BP_CRAWL`, `BP_SAVE_PDF`, `PERF_OUT`.
- **Segredos no repositório**: ver o Projeto do claude.ai.

### 2.12 Pontos afiados (segurança)

Os detalhes ficam no Projeto do claude.ai (privado), porque o repositório é público. Aqui só o status: as correções estão nos PRs de segurança.

### 2.13 Fluxo: criar trabalho → horas → fechamento → recebido

```
[Novo trabalho]  EventForm / "Ler com IA"(analyze-job) / import Google (cron 15 min)
      │  useOfflineEvents → INSERT events {start/end_date (+event_date), daily_cache_value,
      │  payment_model, client_id, payment_due_date, meal_policy}   (offline: sync_queue + tempId)
      │  → syncEventToGoogleCalendar → google-calendar{push-event} → Google (se conectado)
      │  → Realtime → outros aparelhos refazem a busca
      ▼
[Dia do show]  Início/Modo Palco: CHEGUEI → INSERT daily_work {date+work_date, entry_time}
      │  (gatilho 045 junta as datas; índice 036 = 1 registro por dia)
      │  BATER SAÍDA → UPDATE exit_time → computeWorkDay (workDay.js:191):
      │     HORAS_EXTRAS: cachê + (min−12h)/60 × cachê/12
      │     MEIO_CACHE_E_DOBRA: ≤6h ½ · ≤12h 1 · >12h 2   (regime por dia escolhível)
      │  cron :17 → push "Registre sua saída" se aberto > 12h
      │  Esqueceu? botão "12h" → RPC aplicar_12h_automaticas (origem='estimada')
      ▼
[Evento terminou]  getEventStatus → 'completed' por data (dateUtils.jsx:184)
      │  a receber = calculateEventReceivableAmount (eventFinance.js:111):
      │     valor NF-e escolhido, senão Σ daily_cache dos dias + diária × dias sem registro
      │     + alimentação (só se meal_policy = reembolso)
      │  Pendências: receber / semHoras / saidaAberta / pagosSemValor
      │  push 18h "Pagamento pendente" (a partir de 10 dias)
      ▼
[Fechamento]  buildEventClosing (eventClosing.js:40) → PDF e/ou
      │  RPC criar_link_fechamento → closing_shares{token, snapshot, PIX do servidor, 30 d}
      │  link /fechamento?t=… → contratante (anon) → ver_link_fechamento
      │  NF-e: upload <uid>/nfe/*.pdf → analyze-nfe (Gemini) → events.nfe_analise
      │  contratante clica "Já paguei" → avisar_pagamento_fechamento → client_notice_at
      │  (⚠ ninguém lê isso no app)
      ▼
[Recebido]  "Dar baixa"/Confirmar Recebimento (trava de horas: hoursGate.js)
         → UPDATE events {payment_status:'paid', paid:true, paid_amount, paid_date,
            paid_date_meta{user_confirmed|estimated}, status:'completed'} (pendencias.js:123-138)
         → recebido do mês = soma por paid_date (financeMetrics.js)
```

---

## 3. Perguntas que só o Guih responde

1. O secret `SUPABASE_JWT_SECRET` está definido nas Edge Functions? Se não estiver, o OAuth do Google está exposto (2.12, item 1), e trocar por um secret próprio vira prioridade número um.
2. O "Já paguei" do contratante deve virar push e aparecer em Pendências? E você quer uma tela "Links enviados" para ver e revogar links?
3. As 12 h automáticas devem rodar sozinhas quando o trabalho termina? O código para isso existe (`checkCompletedEventsForAutoHours.js`), mas ninguém chama; hoje só existe o botão manual.
4. Podemos mover NF-e, recibos e prints para um bucket privado com link temporário? Isso muda o link de NF-e que vai no fechamento.
5. Quantos usuários conectam o Google hoje, e existe plano de domínio próprio e verificação do app OAuth? Isso define se o sync de 15 min precisa de rodízio já e se os tokens vão continuar expirando a cada 7 dias.

## 4. Glossário (termos do banco e do servidor)

- **Trabalho / evento**: linha de `events`; um show ou job de 1 ou mais dias.
- **Cachê / diária**: `daily_cache_value`, o valor combinado por dia. `daily_work.daily_cache` é o valor calculado do dia.
- **Modelo de pagamento**: `HORAS_EXTRAS` (cachê + cachê/12 por hora acima de 12 h) ou `MEIO_CACHE_E_DOBRA` (½ / 1 / 2 pelas horas).
- **Regime**: escolha por dia (`meia`, `cheia`, `dobra`) mais o liga/desliga de `hora_extra` (Lote 2, migration 035).
- **Origem**: `lancada` (horas reais) ou `estimada` (12 h automáticas).
- **CHEGUEI / BATER SAÍDA**: grava `entry_time` / `exit_time` do dia, pelo Início e Modo Palco.
- **Saída aberta**: CHEGUEI sem saída por 12 h ou mais (push de hora em hora).
- **12h automáticas**: preenche com 08–20 h os dias sem registro (RPC).
- **A receber**: trabalho concluído com `payment_status` pending, unpaid ou partial.
- **Dar baixa / Confirmar recebimento**: marcar como pago com valor e data.
- **Fechamento**: relatório do evento inteiro para o contratante, em PDF ou pelo link seguro (`closing_shares`).
- **Já paguei**: aviso do contratante no link (não dá baixa no pagamento).
- **Alimentação (meal_policy)**: `reembolso` (soma no a receber), `pago_no_local` (só informativo), `custo_proprio` (vira despesa).
- **paid_by**: quem paga a despesa (`client_reimburses`, `client_paid`, `self`).
- **Catálogo de empresas**: `companies`, compartilhada entre todos; enriquecer, sugestão, apelidos, razão social.
- **Dono / owner**: `profiles.role='owner'`; aprova sugestões e vê feedbacks.
- **Roadie**: o assistente de IA (`ai-chat` com Gemini). Propõe ações com o botão `/acao/...`, e o app pede confirmação antes de gravar.
- **Escala do dia**: o push das 8h (`mode: brief`).
- **Pendências**: tela com os grupos receber, semHoras, saidaAberta e pagosSemValor.
- **All Access**: nome do visual novo (página pública de fechamento etc.). Não é termo do banco.
- **MEI**: limite de R$ 81.000 por ano (`meiConstants.js:6`), usado nas telas e no Roadie.


# Parte 5 — Mapa de motion e interação do Backstage Pro

Conselheiro de motion e interação · 03/12/2026 · base: `/tmp/estudo-wt` (cópia da `main`, em produção)

## 1. Resumo em 5 linhas

1. O app já tem as peças certas: `framer-motion` 12 (≈75 arquivos), `liteMotion.js`, `haptics.js`, `FeedbackLayer` (✓ que se desenha e confete em canvas, sem biblioteca), `SwipeRow` e puxar para atualizar. **Nenhuma ideia abaixo precisa de pacote novo.**
2. O que falta é **coerência e momentos-chave**. A Home não tem nenhum número contando: o `AnimatedStatValue` só aparece em `QuickStats`, que não é usado. O CHEGUEI e o BATER SAÍDA só têm `whileTap` 0.97. A barra de baixo e as abas trocam de cor sem nenhum movimento.
3. Há **9 loops de CSS rodando no celular** (`animate-pulse`/`animate-ping`) que escapam do `LITE_MOTION`, e 6 animações de largura, altura ou filtro. As duas coisas furam o "orçamento" de `docs/PLANO_VIDA_E_ANIMACAO.md` §3.
4. No iPhone a vibração não existe: `navigator.vibrate` não é suportado no Safari do iOS. Lá, o retorno tem que vir do visual.
5. Proposta: um **vocabulário de 7 verbos tirados do palco** (TOCA, ENTRA, GAVETA, BALANÇA, ACENDE, VIRA, CONTA), tokens únicos e 15 momentos "uau" baratos. O carro-chefe é o **crachá pendurado no cordão**, que já é a logo, o splash (`index.html:52`) e o estado vazio.

> Não encontrei a ata `docs/conselho/2026-11-30-reuniao-01.md` nem em `/tmp/estudo-wt` nem em `/home/claude/backstage-pro`. O "vocabulário de motion" abaixo é proposta minha. O caminho da skill indicado (`.claude/skills/motion`) não existe; li a cópia em `/tmp/council-sel/skills/motion/` (SKILL.md + references) e `/tmp/council-sel/skills/frontend-design/SKILL.md`.

---

## 2. Vocabulário e tokens (proposta de `src/lib/motionTokens.js`)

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

## 3. Problemas no que já existe (corrigir antes de pôr mais)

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

## 4. Mapa tela a tela

Formato: **Hoje** (arquivo:linha) · **Parado** · **Proposta** = gatilho → propriedade → tempo → haptic → *menos movimento*.

### 4.1 Moldura do app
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

### 4.2 Início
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

### 4.3 Agenda
- **Mês** (`AllAccessCalendar.jsx`, swipe em `Calendar.jsx:393-416`).
  - *Hoje:* o deslizar troca de mês sem nenhum movimento; o painel do dia entra **sempre da direita** (`AllAccessCalendar.jsx:240-246`), mesmo voltando um dia.
  - *Proposta:* ver Top 15 nº 9. O dia tocado dá *estala* no número (scale .9→1, 150 ms). O dia com "falta hora" (ponto rosa) não pisca.
- **Semana** (`Calendar.jsx:1139-1308`): o ponto de "hoje" (`:1154`) sai de `animate-pulse` para fixo no celular. Trocar de semana usa a mesma direção do mês.
- **Lista "Próximos"** (`Calendar.jsx:1310-1410`): stagger só na 1ª entrada. Cada linha ganha `SwipeRow` com **Recebi** (direita, amarelo) e **Cobrar** (esquerda, rosa), o item 8 do plano que ainda não foi feito (Top 15 nº 8). O estado vazio passa a usar `EmptyState` (crachá).
- **Kanban** (`Calendar.jsx:1412-1444`): ao mudar de coluna, `layout` no cartão (FLIP) para ele *viajar*. Só `transform`; se o kanban passar de ~30 cartões, desligar.
- **Troca de visão** (menu em `Calendar.jsx:1034-1060`): é um menu e não precisa de mais. Se virar abas, usa a pílula deslizante (Top 15 nº 7).

### 4.4 Detalhe do trabalho (`EventDetailModal.jsx`)
- *Hoje:* puxador arrastável (`:1179-1189`), abas Radix sem movimento (`:1251-1272`), próximo passo do ciclo em `animate-pulse` (`:124`).
- *Proposta:*
  - corrigir a direção de entrada no celular (problema 9);
  - pílula amarela deslizante nas abas Resumo/Horas/Dinheiro (Top 15 nº 7);
  - conteúdo da aba com cross-fade de 150 ms, sem `x` (os conteúdos têm alturas diferentes e o `x` faria a página pular);
  - ciclo Agendado→Realizado→Horas→Pago (Top 15 nº 13);
  - o cabeçalho amarelo é uma credencial: ao marcar **Pago**, o selo "PAGO" entra com carimba (`:1207-1211`).

### 4.5 Formulários (Novo trabalho, Horas, Despesa, Cliente)
- *Hoje:* "Vai render" conta (`EventForm.jsx:992`); mensagens de erro do Cliente entram com `y` (`ClientForm.jsx:449-457`); o botão Salvar só mostra o spinner.
- *Proposta:*
  - erro de validação **treme** o campo + `haptics.error` (Top 15 nº 12);
  - Salvar: o botão TOCA, o spinner aparece no lugar do texto, a gaveta fecha (GAVETA ao contrário) e o ✓ **carimba** (Top 15 nº 11);
  - em "Horas" (`DailyWorkModal.jsx`, `EventHoursSheet.jsx`), quando a pessoa escolhe entrada e saída, o total de horas e o cachê do dia CONTAM;
  - o ícone `Timer` em `animate-pulse` (`DailyWorkModal.jsx:240`) fica parado no celular.

### 4.6 Dinheiro (`AllAccessDinheiro.jsx`, `FinanceMonthHero.jsx`)
- *Hoje:* ingresso "Entrou em…" e KPIs com CountUp, barras de 6 meses por `height`, abas sem movimento (`AllAccessDinheiro.jsx:345`).
- *Proposta:*
  - barras por `scaleY` (`origin-bottom`) com o mesmo stagger de 50 ms;
  - abas Mês/Empresas/Calendário/Comparar com a pílula deslizante;
  - trocar de mês (‹ ›, `:341`) desliza o ingresso ±24 px na direção da seta (mesma regra da Agenda);
  - **Recebi** (`PaymentConfirmModal.jsx:87-88`) passa a usar ACENDE + confete, sem ✓ duplicado (problema 10);
  - remover o `CountUp` local e usar o `AnimatedStatValue`.

### 4.7 Pendências (`Pendencias.jsx`), a tela mais viva hoje
- *Hoje:* o contador dá um *estala* a cada mudança (`:142-145`), barra de progresso com mola (por `width`, `:151`), o estado "Em dia" com ✓ que cai em mola (`:192-197`), `SwipeRow` para dar baixa e confete quando zera (`:110-111`).
- *Proposta:* barra por `scaleX`. Quando a lista **zera**, o ✓ de "Em dia" vira um crachá amarelo "EM DIA" que BALANÇA (reaproveita o `EmptyState`). Os itens resolvidos saem com `x: 100%` + `layout` nos de baixo (sobem sem pular).

### 4.8 Clientes e detalhe do cliente
- *Hoje:* a lista só faz fade (`Clients.jsx:289-290`); o detalhe tem 3 blocos com `y 10` (`ClientDetailModal.jsx:421-587`); a busca de empresa tem 18 usos de motion (`CompanySearchInput.jsx`).
- *Proposta:* o cartão do cliente TOCA; o "falta R$" e o total do ano CONTAM ao abrir o detalhe; a barra de cor da empresa enche por `scaleX`. Lista sem stagger (pode ser longa).

### 4.9 Metas (`Goals.jsx`)
- *Hoje:* anéis por `strokeDashoffset` em 1,2 s com `drop-shadow`; `BadgeCelebration` com 12 partículas em framer, sem confete nem haptic; abas sem movimento.
- *Proposta:*
  - anel ≤600 ms, sem filtro; o % no centro CONTA junto;
  - conquista: o selo **cai pendurado e VIRA** (Top 15 nº 15);
  - conquista bloqueada: ao tocar, VIRA e mostra no verso "falta X shows";
  - abas com a pílula deslizante;
  - o anel do MEI (`MeiDashboard.jsx`) segue a mesma regra.

### 4.10 Mapa (`Mapa.jsx` → `BrazilVisitedMap.jsx`)
- *Hoje:* estados mudam `fill/stroke/strokeWidth` em 200 ms (`:475-493`); a cidade ativa pulsa `r` em loop infinito (`:530-532`).
- *Proposta:* trocar o loop por um único anel que expande (`scale` 1→2.2 + `opacity` .7→0, 600 ms, num `<g>` com `transform`). Estados acendem (Top 15 nº 14).

### 4.11 Perfil (`ProfileSimple.jsx`)
- *Hoje:* seções recolhíveis por `height: auto` (`:59-65`, aceitável para acordeão; manter ≤220 ms) e `animate-in fade-in` na página (`:114`).
- **Crew Pass (`:351`): fica 100% parado**, inclusive os números SHOWS/CIDADES/ANOS (sem CONTA). É a credencial que se mostra.
- *Proposta:* o switch "Ocultar valores" (`:781`) faz os valores da Home/Dinheiro trocarem por cross-fade de 120 ms, e não por um salto seco.

### 4.12 Roadie (`RoadieDock.jsx`, `AI_Mentor.jsx`, `RoadieActionCard.jsx`)
- *Hoje:* o botão flutuante entra com `scale 0→1`, gaveta arrastável, cartões de ação com `opacity/height`, `TypingDots` em loop enquanto pensa (`AI_Mentor.jsx:58-62`, permitido: é espera), e confete na "baixa" (`RoadieActionCard.jsx:48`).
- *Proposta:* quando o número de urgentes **aumenta**, o selo rosa do botão dá *estala* uma vez (nunca em loop). A resposta aparece em fluxo (item 11 do plano), sem animação por letra. O "Confirmar" de uma ação carimba.

### 4.13 Estados vazios (`EmptyState.jsx`)
- *Hoje:* o crachá cai com `y −18`, `rotate −6` e mola 160/12 (`:24-28`). É bom, mas assenta rápido.
- *Proposta:* BALANÇA de verdade (Top 15 nº 10).

### 4.14 Carregando
- `LoadingSpinner.jsx` (Loader2 + `bp-fade-in`) e `RouteSkeleton.jsx`: ok, são loops de espera.
- `bp-load` (`index.css:209-213`) anima `width`/`margin-left`. Trocar por `translateX` numa barra de largura fixa.
- **Esqueleto → conteúdo:** cross-fade de 150 ms (item 9 do plano) só quando o carregamento passou de 300 ms; se veio do cache, aparece direto.
- **Splash** (`index.html:51-55`): o crachá balança em loop durante o carregamento. Está permitido e respeita "reduzir movimento". **Fio condutor:** o crachá do splash é o mesmo do puxar para atualizar e do estado vazio.

### 4.15 Login, Cadastro e Onboarding
- *Hoje:* feixe e letreiro só no computador (`AllAccessAuth.jsx:28,54` com `LITE_MOTION`); o Cadastro tem "sua credencial vai sendo montada" (`SignupNew.jsx:101-110`) sem movimento; os passos do Onboarding sempre entram da direita (`Onboarding.jsx:173-180`), inclusive ao voltar; no fim, um `Sparkles` flutua em loop no computador (`:426`).
- *Proposta:*
  - no **Cadastro**, cada letra nova do nome na credencial faz *estala* sutil (`scale` 1.04→1, 120 ms) e, ao criar a conta, a credencial é **perfurada**: o furo aparece com `scale` 0→1 e ela BALANÇA (pendurada pela 1ª vez);
  - no **Onboarding**, a direção segue o botão (voltar = da esquerda) e a barra de progresso enche por `scaleX`;
  - no último passo, sai o `Sparkles` e entra o crachá completo com BALANÇA + ACENDE;
  - tudo passa a respeitar o "reduzir movimento" (problema 3).

---

## 5. As 15 melhores ideias "uau" que custam pouco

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

## 6. Ordem e medição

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

## 7. Perguntas que só o Guih responde

1. Qual é a "tela de mostrar credencial"? Tratei como o Crew Pass do Perfil. Existe ou vai existir uma tela cheia para mostrar a credencial do evento na portaria?
2. O verso do crachá na SAÍDA pode mostrar o **cachê do dia** na tela? Ou, por estar no palco com gente em volta, deve respeitar "ocultar valores" e só mostrar as horas?
3. No celular, o confete e a luz de palco são bem-vindos **no meio do evento** (Recebi durante o trabalho)? Ou prefere guardar a festa para fora do horário do turno?
4. Quer um ajuste no Perfil "Animações: completas / leves / desligadas" além do "reduzir movimento" do sistema?
5. Prioridade entre o **verso do crachá na SAÍDA** (nº 3) e o **crachá no puxar para atualizar** (nº 1): qual entra primeiro?

---

## 8. Glossário encontrado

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
