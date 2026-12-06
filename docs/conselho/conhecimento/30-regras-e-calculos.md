# 30 — Regras e cálculos do Backstage Pro (manual de referência)

Escrito em 02/12/2026 para o Conselho. Fonte: código em `src/lib/`, `src/components/utils/dateUtils.jsx`,
telas que chamam essas funções e migrations em `supabase/migrations/`. O código manda: onde doc antigo
ou regra de negócio diverge, está registrado. "(a confirmar)" = dedução não verificada em produção.

Estado dos testes no dia: `npx vitest run src/lib` → 67 arquivos e 563 testes passando; só
`offline/offlineDb.test.js` falha neste ambiente porque precisa do navegador do Playwright (não é bug do app).

Nenhum valor ou nome real de usuário aparece aqui. Todos os exemplos numéricos são inventados.

---

## 0. Mapa rápido: onde mora cada regra

| Assunto | Arquivo principal | Teste |
|---|---|---|
| Datas, "hoje" em São Paulo, status do trabalho | `src/components/utils/dateUtils.jsx` | `eventStatus.test.js`, `eventFinance.test.js` (todayLocalISO) |
| Horas, cachê do dia, hora extra, meia/dobra | `src/lib/workDay.js` | `workDay.test.js` |
| Valor do trabalho, a receber, vencimento, NF pendente | `src/lib/eventFinance.js` | `eventFinance.test.js`, `eventDays.test.js`, `nfPending.test.js` |
| Recebido, previsto, competência, marcar pago | `src/lib/financeMetrics.js` | `financeMetrics.test.js` |
| 12 h automáticas | `src/lib/applyAuto12Hours.js` + RPC `aplicar_12h_automaticas` (migration 035) | sem teste unitário |
| Trava "Recebi" sem horas | `src/lib/hoursGate.js` | `hoursGate.test.js` |
| Alimentação | `src/lib/mealPolicy.js` | `mealPolicy.test.js` |
| Fechamento (relatório ao cliente) | `src/lib/eventClosing.js` | `mealPolicy.test.js`, `whatsappReport.test.js` |
| Link público do fechamento | `src/lib/closingShareLink.js` + migrations 040/042 | `closingShareLink.test.js` |
| Despesas (quem paga) | `src/lib/expenseControl.js`, `expensePeriod.js`, `mileage.js` | `expenseControl.test.js`, `expensePeriod.test.js`, `mileage.test.js` |
| Pendências | `src/lib/pendencias.js` | `pendencias.test.js` |
| Lembrete de pagamento | `src/lib/paymentReminderTiming.js` (+ `supabase/functions/_shared/pushDigest.ts`) | `paymentReminderTiming.test.js`, `pushDigest.test.js` |
| Painel Dinheiro | `src/lib/financeDashboard.js` (+ `financeExplorer.js`, `financeMetricDetails.js`) | `financeDashboard.test.js` etc. |
| Metas, sequência, projeção | `src/lib/goalMetrics.js`, `yearProjection.js`, `homeSummary.js` | `goalMetrics.test.js`, `yearProjection.test.js`, `homeSummary.test.js` |
| Níveis (tiers) | `src/pages/Goals.jsx:229` | sem teste |
| MEI / DAS | `src/lib/meiConstants.js`, `src/components/goals/MeiDashboard.jsx` | sem teste |
| IR | `src/components/reports/IRSummary.jsx` | sem teste |
| NF-e x trabalho | `src/lib/nfeReconcile.js`, `nfeFileSafety.js` | `nfeReconcile.test.js`, `nfeFileSafety.test.js` |
| PIX | `src/lib/pixKey.js`, `pixPayload.js` | `pixKey.test.js` |
| Agenda e disponibilidade | `src/lib/calendarAgenda.js` | `calendarAgenda.test.js` |
| Mapa | `src/components/reports/BrazilVisitedMap.jsx`, `parseEventLocation.js`, `brazilMapProjection.js` | `parseEventLocation.test.js`, `brazilMapProjection.test.js` |
| Clientes e catálogo de empresas | `src/lib/companyEnrichment.js`, `clientSearch.js`, `companyService.js`, `useClients.js` | `companyEnrichment.test.js`, `clientSearch.test.js` |
| Revisão do passado (horas) | `src/lib/hoursReview.js` | `hoursReview.test.js` |
| Dinheiro digitado ("1.200,50") | `src/lib/money.js` | `money.test.js` |

---

## 1. Datas e fuso horário

### 1.1 "Hoje" = dia de São Paulo
- `todayLocalISO(now)` (`dateUtils.jsx:88`) devolve `YYYY-MM-DD` no fuso `America/Sao_Paulo`
  (`APP_TIME_ZONE`, `dateUtils.jsx:75`), independente do fuso do aparelho. Guarda o resultado por minuto (cache).
- Teste: `eventFinance.test.js:156` ("23 h em São Paulo ainda é o mesmo dia, mesmo já sendo dia seguinte em UTC").
- Exemplo: 01/12 às 23:30 em SP = 02/12 02:30 UTC → `todayLocalISO` = `2026-12-01`.

### 1.2 Datas guardadas como texto `YYYY-MM-DD`
- Comparação de datas é feita por texto (`'2026-11-24' <= '2026-11-27'`). Funciona porque o formato é fixo.
- Contas de dias usam `Date.parse(dia + 'T00:00:00Z')` (meia-noite UTC) para evitar horário de verão:
  `workDay.js:72`, `eventFinance.js:134`, `pendencias.js:30`, `paymentReminderTiming.js`.
- `toDateKey` (`financeMetrics.js:21`) e `validDate` (`financeDashboard.js:15`) rejeitam data impossível
  (ex.: `2026-02-31`). `normalizeDateString` (`dateUtils.jsx:18`) NÃO rejeita: data inválida vira HOJE (legado).

### 1.3 Onde o fuso do APARELHO ainda é usado (mistura)
- Horário do CHEGUEI/SAÍ: `nowTimeString()` em `ModoPalcoActions.jsx:10` e `clockNow()` em `workLogMode.js:28` usam
  `getHours()` do aparelho.
- `monthRange()` (`financeMetrics.js:35`), `monthKeyFromOffset` (`goalMetrics.js`), `isoMinusDays` (`homeSummary.js`),
  `bookedDaysInMonth` e `calcEventDays` (date-fns `parseISO`) usam o calendário local do aparelho.
- Na prática igual para usuário no Brasil (sem horário de verão hoje). Celular com fuso de fora mostraria mês/hora errados.

---

## 2. Status do trabalho (evento)

### 2.1 `getEventStatus(event)` — `dateUtils.jsx:184`
Ordem das regras:
1. Sem `start_date` OU sem `end_date` → `'scheduled'` (mesmo que a data já tenha passado!).
2. `status === 'cancelled'` → `'cancelled'`.
3. Status manual `'completed'` ou `'archived'` vale mais que a data.
4. Pela data (hoje SP): hoje < início → `scheduled`; início ≤ hoje ≤ fim → `in_progress`; hoje > fim → `completed`.
- Teste: `eventStatus.test.js` (manual tem prioridade; futuro com `confirmed` = scheduled; passado vira completed;
  `payment_status` não muda o status).
- Status gravados no banco usados no app: `pending` (padrão do formulário, `EventForm.jsx:469`), `confirmed`,
  `completed`, `archived`, `cancelled`, e o legado `cancelado`.

### 2.2 `isCancelledEvent` — `eventFinance.js:9`
- Aceita `cancelled` e `cancelado`. Atenção: `getEventStatus` só reconhece `cancelled` (ver Armadilhas).

### 2.3 `isDoneEvent(event, today)` — `eventFinance.js:18` ("show feito")
- Não cancelado e `start_date` (ou `event_date`) ≤ hoje. Ignora o status (quase ninguém marca "concluído").
- Usado em nível/tiers (Metas), conquistas, Mapa. Teste: `eventFinance.test.js:48`.
- Diferente de `getEventStatus`: um show que COMEÇOU hoje já é "feito" para nível e mapa.

### 2.4 Estágio no painel Dinheiro — `financeDashboard.js:85-89`
- `completed` se fim < hoje, OU status manual completed/archived E fim ≤ hoje (status manual não fecha trabalho futuro).
- `upcoming` se início > hoje; senão `ongoing`. Teste: `financeDashboard.test.js:48`.
- Diverge de `getEventStatus` (que aceita "concluído" manual mesmo no futuro).

### 2.5 Trabalhos de hoje (CHEGUEI) — `useHomeDashboard.js:78` `pickEventosHoje`
- Entram status `pending`, `confirmed` e `completed` (completed marcado no meio de um job de vários dias não
  esconde o CHEGUEI). Ordem: turno aberto → não iniciados por horário (sem horário por último) → encerrados.
- Teste: `eventosHoje.test.js`.

---

## 3. Horas, cachê por dia, hora extra, meia e dobra (`workDay.js`)

Regra declarada no topo do arquivo (`workDay.js:1-13`, dono em 13/10/2026). Tudo em MINUTOS inteiros;
arredonda só na exibição (horas com 1 casa) e no dinheiro (centavos).

### 3.1 Constantes
- `JORNADA_PADRAO_MIN = 720` (12 h), `MEIA_JORNADA_MIN = 360` (6 h), `DIA_MIN = 1440` (`workDay.js:15-17`).
- Modelos do trabalho (`events.payment_model`): `HORAS_EXTRAS` (padrão; qualquer valor diferente cai nele,
  `paymentModelOf`, `workDay.js:95`) e `MEIO_CACHE_E_DOBRA`.

### 3.2 Minutos trabalhados — `workedMinutes(entry, exit, {nextDay})` `workDay.js:55`
- saída > entrada: diferença. Saída < entrada: virou a noite, soma 24 h. Iguais: 0, a não ser `nextDay` (24 h).
- Exemplos: 20:00→04:00 = 480 min (8 h); 08:00→22:00 = 840 min (14 h); 08:00→08:00 = 0 (ou 1440 com nextDay).
- Teste: `workDay.test.js:30-42`.
- `parseTimeToMinutes` aceita `HH:MM` e `HH:MM:SS`; rejeita hora > 23 ou minuto > 59 (`workDay.js:26`).

### 3.3 Cachê base de UM dia — `dailyBaseValue(event)` `workDay.js:85`
Ordem: `daily_cache_value` > `cache_valor_base` (legado) > `estimated_revenue / nº de dias`.
- Exemplo: `estimated_revenue` 3.000 em evento de 3 dias, sem diária → base 1.000.
- Teste: `workDay.test.js:44-54`.

### 3.4 Regra ANTIGA por modelo (sem escolha do dia) — `dayCacheForMinutes` `workDay.js:100`
- 0 minuto = R$ 0 (nada é cobrado sozinho).
- `HORAS_EXTRAS`: `base + (minutos_acima_de_720 / 60) × (base / 12)`.
  - Base 1.200: 12 h = 1.200; 10 h = 1.200 (menos de 12 h continua a diária cheia); 14 h = 1.200 + 2 × 100 = 1.400;
    12:03 = 1.200 + 0,05 × 100 = 1.205.
- `MEIO_CACHE_E_DOBRA`: ≤ 6 h → base/2; ≤ 12 h → base; > 12 h → base × 2.
  - Base 500: 5 h = 250; 6 h exatas = 250; 10 h = 500; 12:01 = 1.000.
  - A faixa é decidida pelos minutos exatos, não pelas horas arredondadas (`workDay.test.js:85`, auditoria 1A).
- Testes: `workDay.test.js:56-98`.

### 3.5 Regra NOVA: escolha por dia (Lote 2) — `workDay.js:113-183`
- Ligada por padrão: `REGIME_POR_DIA_ATIVO` (`workDay.js:117`), só desliga com `VITE_REGIME_POR_DIA=false`.
  Data de ativação para telemetria: `REGIME_POR_DIA_DESDE` = `2026-11-08` (`workDay.js:126`).
- Regimes (`REGIMES`, `workDay.js:135`): `meia` = ×0,5 ("½"), `cheia` = ×1, `dobra` = ×2. Mais o regime `auto`.
- Fórmula — `dayCacheForChoice` `workDay.js:176`:
  `cachê_do_dia = base × fator_do_regime + (horaExtra ? (minutos_acima_de_720 / 60) × base/12 : 0)`
  - A quantidade de horas NÃO muda o regime escolhido (12:03 com "cheia" não dobra).
  - Base 1.200, 14 h: cheia sem HE = 1.200; cheia com HE = 1.400; dobra com HE = 2.400 + 200 = 2.600;
    meia sem HE = 600.
- `auto` (`suggestedRegime`, `workDay.js:154`): modelo MEIO_E_DOBRA → meia até 6 h, cheia até 12 h, dobra acima;
  modelo HORAS_EXTRAS → sempre cheia. Ou seja, "auto" reproduz a regra antiga (teste `workDay.test.js:177`).
- Escolha inicial de um dia novo — `defaultDayChoice` `workDay.js:163`: regime gravado no dia ou `auto`;
  hora extra = valor gravado no dia ou **ligada se o trabalho é HORAS_EXTRAS** (desligada se MEIO_E_DOBRA).
- Regime inválido → cai na regra antiga por modelo (`workDay.test.js:167`).
- Testes: `workDay.test.js:135-197` (inclui "mesmo trabalho: um dia com hora extra e outro com dobra").

### 3.6 Cálculo completo do dia — `computeWorkDay` `workDay.js:191`
- Entrada: `{event, entry, exit, nextDay, durationMinutes, regime, horaExtra}`.
- `durationMinutes` (cronômetro) tem prioridade sobre o relógio: permite 24 h ou mais (bug antigo: 26 h virava 2 h,
  teste `workDay.test.js:118`). Cronômetro não arredonda para 15 min (`elapsedMsToMinutes`, `workDay.js:216`).
- Devolve `minutes`, `overtimeMinutes`, `totalHours` (1 casa), `overtimeHours` (1 casa), `regime` resolvido
  (o `auto` já vira meia/cheia/dobra), `regimeAuto`, `cache`, `needsNextDayAnswer` (entrada = saída sem resposta).
- `overtimeHours` é SEMPRE gravado como horas acima de 12 h, mesmo com hora extra desligada (o valor em R$ é que muda).

### 3.7 Onde o cálculo do dia é chamado (todos usam `computeWorkDay`)
- SAÍ do Início: `components/home/ModoPalcoActions.jsx:86-112` (grava `regime: day.regime || 'cheia'`,
  `hora_extra`, `origem: 'lancada'`).
- Ficha do dia: `components/calendar/DailyWorkModal.jsx:109-181`.
- Folha de horas no celular: `components/mobile/EventHoursSheet.jsx`.
- Cronômetro flutuante: `components/timer/FloatingTimer.jsx`.
- Pendências (lançar horas faltantes): `pages/Pendencias.jsx:120`.
- Roadie (assistente): `lib/roadie/actions.js`.

### 3.8 Modo de registro — `workLogMode.js`
- `completo` (ficha com horas, extras, regime, alimentação, observações) ou `ponto` (só entrada e saída).
- Vale o do trabalho (`events.work_log_mode`), senão o do Perfil, senão `completo` (`resolveWorkLogMode`, linha 15).
- Grava `null` no trabalho quando a escolha é igual à do Perfil (linha 22). Os dois modos usam a mesma conta de `workDay.js`.
- Teste: `workLogMode.test.js`.

### 3.9 Um registro por dia
- Banco: índice único `daily_work_um_por_dia_idx` em `(user_id, event_id, date)` quando `event_id` não é nulo
  (migration 036). Trigger da migration 045 mantém `date` e `work_date` sempre iguais.
- App: `useDailyWork.create` (`useDailyWork.js:100-162`) procura o dia; se existe, ATUALIZA; se o insert bate no
  índice (erro `23505`), vira update.
- Leitura: `dedupeWorkByDay` (`eventFinance.js:80`) — se houver 2 no mesmo dia, vale o mais recente COM valor
  (turno aberto com valor 0 não apaga o dia fechado). Teste: `eventFinance.test.js:165-178`.
- `mapPayloadToDb` (`useDailyWork.js:8`) só envia `regime`/`hora_extra`/`origem`/`meal_allowance` quando definidos;
  `hora_extra: false` também vai (teste `useDailyWork.test.js:12`).

---

## 4. 12 horas automáticas

### 4.1 O que faz — `applyAuto12Hours` (`applyAuto12Hours.js:16`)
1. Recusa se `events.auto_hours_applied` já é true ("12h já foram aplicadas").
2. Recusa se `getEventStatus(event) !== 'completed'` ("O evento precisa estar concluído").
3. Preenche SÓ os dias do evento sem registro; dias lançados nunca mudam.
4. Valor de cada dia = `dayCacheForMinutes(event, 720)` = a diária base (nos dois modelos).
5. Com o Lote 2 ligado chama a RPC `aplicar_12h_automaticas` (migration 035, linha 43): trava o evento
   (`for update`), recusa cancelado e evento com mais de 60 dias, grava `08:00–20:00`, 12 h, 0 extra,
   `regime 'cheia'`, `hora_extra false`, `origem 'estimada'`, nota `12h automáticas (manual)` ou `12h automáticas`,
   e liga `auto_hours_applied`.
- Exemplo: evento 24–27/11, diária 800, dias 24 e 25 lançados → cria 26 e 27 com R$ 800 cada.

### 4.2 Quem chama (sempre por toque do usuário)
- Janela do trabalho: `EventDetailModal.jsx:823`; folha de ações da Agenda: `Calendar.jsx:737`;
  Pendências › "sem horas": `Pendencias.jsx:95`.
- `checkCompletedEventsForAutoHours` (`checkCompletedEventsForAutoHours.js:9`) aplicaria sozinho em todo evento
  concluído sem horas, mas **não é chamado em lugar nenhum** (só exportado em `api/functions.js:3`). Código morto.
- Não existe hoje um "modo 12 h automáticas" ligado no Perfil que rode sozinho (a confirmar com o dono se é o desejado).

### 4.3 Como o app reconhece dia estimado — `isEstimatedWork` (`eventFinance.js:148`)
- Coluna `origem === 'estimada'`; sem coluna, nota começando com "12h automáticas". Teste `eventFinance.test.js:217`.

---

## 5. Situação das horas por dia e trava do "Recebi"

### 5.1 `getEventHoursStatus(event, work, today)` — `eventFinance.js:159`
- Cada dia do evento recebe: `lancado` (horas reais), `estimado` (12 h automáticas), `pendente` (já chegou, sem
  registro; dia ≤ hoje), `futuro`.
- Devolve `missing` (pendentes), `estimated`, `complete`. Fim antes do início conta só o dia de início.
- Atenção: o dia de HOJE sem registro já conta como `pendente`.
- Teste: `eventFinance.test.js:197-242`.

### 5.2 Trava — `hoursGate.js`
- `shouldBlockPayment` (linha 18): bloqueia quando `missing.length > 0`.
- `buildHoursGateMessage` (linha 23): ex. "2 dias estão sem horas lançadas (26/11, 27/11). Sem horas, o dia entra
  como diária cheia, sem hora extra. ... Se você trabalhou mais de 12 h em algum dia, lance as horas reais antes de cobrar."
  Lista longa resume ("... e mais N").
- Usado em `components/reports/PaymentConfirmModal.jsx:43-45`: o usuário pode marcar "cobrar assim mesmo"
  (`ackMissingHours`). Teste: `hoursGate.test.js`.
- O "dar baixa" das Pendências (`pendencias.js:124`) NÃO passa por essa trava (ver Divergências).

### 5.3 Lembretes de horas faltando
- Início e Agenda: desde 06/12/2026 usam a mesma regra das Pendências (`buildPendencias().semHoras`: dias até ontem, trabalhos dos últimos 45 dias). `findRecentMissingHours` saiu.
  Teste `homeSummary.test.js:29-62`.
- Pendências › "sem horas": dias ANTES de hoje sem registro, só trabalhos que terminaram nos últimos 45 dias
  (`HORAS_JANELA_DIAS`, `pendencias.js:20`).
- Pendências › "saída aberta": entrou e não saiu há ≥ 12 h (`HORAS_ATE_LEMBRAR_SAIDA`, `pendencias.js:18`).
  Teste `pendencias.test.js:31`.

---

## 6. Valor do trabalho e "a receber"

### 6.1 Valor sem horas — `getEventCacheAmount(event)` `eventFinance.js:52`
Ordem: `actual_revenue` > `estimated_revenue` > `daily_cache_value × nº de dias` > `daily_cache` (legado) > 0.
- Exemplo: diária 900, evento de 3 dias, sem outros campos → 2.700.
- `calcEventDays` (`eventFinance.js:33`): dias inclusivos, mínimo 1; data inválida conta 1 (antes virava NaN,
  teste `eventDays.test.js`).
- O formulário de trabalho (`EventForm.jsx:461-492`) grava `daily_cache_value` e `cache_valor_base`; NÃO grava
  `estimated_revenue` nem `actual_revenue`. `estimated_revenue` só é gravado pelas Pendências › "falta o valor"
  (`Pendencias.jsx:90`) e por dados antigos.

### 6.2 Valor com horas — `calculateEventReceivableAmount(event, work)` `eventFinance.js:111`
1. Se o usuário escolheu "usar valor da nota" (`nfeChosenAmount`, ver §12) → esse valor vale para o trabalho
   inteiro (já inclui tudo; alimentação não soma por cima).
2. Deduplica por dia. Sem registro ou soma = 0 → `getEventCacheAmount + alimentação reembolsável`.
3. Soma o `daily_cache` (ou `daily_rate`) de cada registro.
4. Dias do evento sem registro valem a diária: `dailyBaseValue(event)` ou, se 0, `getEventCacheAmount / dias`.
   Registros fora das datas do evento somam valor mas não "ocupam" um dia do evento. Registro sem data (legado) ocupa.
5. Soma alimentação reembolsável (§7). Arredonda centavos.
- Exemplo: 3 dias, diária 1.000, um dia lançado com 14 h (HORAS_EXTRAS, HE ligada) = 1.400 →
  1.400 + 2 × 1.000 = 3.400. (Antes da auditoria 1A caía para 1 diária.)
- Exemplo: sem diária, `actual_revenue` 3.000 em 3 dias, um registro de 1.500 → 1.500 + 2 × 1.000 = 3.500.
- Testes: `eventFinance.test.js:117-195`, `nfeReconcile.test.js:47-62`, `mealPolicy.test.js:36-60`.

### 6.3 Quem é "a receber" — `isReceivableEvent` `eventFinance.js:24`
- Não cancelado, `getEventStatus === 'completed'` e `payment_status` em `pending | unpaid | partial`.
- `partial` é tratado como não pago (valor cheio; não existe pagamento parcial de verdade).
- `payment_status` nulo NÃO é a receber (ver Divergências). Testes: `eventFinance.test.js:244-305`.
- Soma: `sumReceivableAmount` (`eventFinance.js:178`).

### 6.4 Onde o "a receber" aparece e com que dados
- Início: `useHomeDashboard.js` (`computeStats` linha 43 e `buildReceivableRows` linha 147) — lê `events.*` e
  `daily_work.*` completos. É a versão mais fiel.
- `useStats` (`useBackstageData.js:50`, usado em Metas, Perfil e Mentor) e `useReceivableByClient`
  (`useReceivable.js`) leem `daily_work` só com `event_id, daily_cache` (sem data) e eventos sem `meal_policy`
  nem `nfe_analise` → podem dar valor diferente do Início (ver Armadilhas).
- Agenda: `calendarMonthStats` (`calendarAgenda.js:76`) — trata evento sem `end_date` como de um dia e conta só
  trabalhos que terminam até o fim do mês exibido.
- Alertas de pagamento no Início (`buildPaymentAlerts`, `useHomeDashboard.js:119`) mostram o valor por `eventValue`
  (sem horas), enquanto a lista "a receber" usa o valor com horas.

---

## 7. Alimentação — `mealPolicy.js` (regra do dono, 17/10)
- Regras: `reembolso` (soma no a receber e no fechamento), `pago_no_local` (só informativo), `custo_proprio`
  (o técnico paga; vira despesa lançada à parte).
- Vale a do trabalho (`events.meal_policy`), senão a do cliente, senão nenhuma (`resolveMealPolicy`, linha 19).
  Sem regra = não soma nada (dados antigos não mudam).
- Valor do dia: `daily_work.meal_allowance`, nunca negativo nem NaN (`mealOfDay`, linha 27).
- Exemplo: reembolso, 3 dias com R$ 40 de alimentação cada → +120 no a receber e no fechamento.
- Teste: `mealPolicy.test.js`.

---

## 8. Recebido x a receber x previsto (competência)

### 8.1 Modelo oficial — cabeçalho de `financeMetrics.js:4-14`
- Recebido → `paid_date`. Previsto → data do show (`start_date`). Despesas → `expense_date` (`date` legado).
  Horas/diárias → dia trabalhado (`date` ou `work_date`).

### 8.2 Recebido
- `isReceivedEvent` (linha 84): `payment_status === 'paid'` e não cancelado.
- Valor: `getEventReceivedAmount` (linha 94) = `paid_amount` (0 é válido!) senão `actual_revenue` informado senão 0.
  Cachê calculado ou horas NÃO comprovam depósito. Teste `financeMetrics.test.js:64-91`.
- Data: `getEventReceivedDate` (linha 102) = `paid_date` válido e ≤ hoje. Sem data → fora de qualquer mês.
- Exemplo: show de maio pago em junho → conta em junho (`financeMetrics.test.js:96`).

### 8.3 Previsto
- `projectedEventsInPeriod` (linha 127): não cancelado, `getEventStatus === 'scheduled'` e início no período.
  Trabalho em andamento (in_progress) não entra no previsto. Valor = `calculateEventReceivableAmount`.

### 8.4 Marcar como pago — dois caminhos
- Caminho oficial (janela do trabalho / Dinheiro): `PaymentConfirmModal` → `buildMarkPaidUpdate`
  (`financeMetrics.js:182`). Exige valor ≥ 0 e data válida ≤ hoje; grava `payment_status 'paid'`, `paid_date`,
  `paid_amount`, `paid: true` (se a coluna existe no objeto) e `paid_date_meta {source:'user_confirmed'}`.
  Teste `financeMetrics.test.js:199-227`.
- Desmarcar: `buildMarkUnpaidUpdate` (linha 195) limpa data, valor e meta. `usePaymentToggle` só desmarca;
  para marcar pago manda abrir o trabalho (toast).
- Caminho das Pendências: `buildBaixaUpdate` (`pendencias.js:124`) — lê valor com `parseBRL`, grava também
  `status 'completed'` e `paid_date_meta` com `source 'estimated'` (data sugerida fim + 10 dias) ou
  `'user_confirmed'`. Data sugerida: `suggestedPaidDate` (linha 56) — trabalho terminado há 10+ dias → fim + 10
  (estimada); recente → hoje. Teste `pendencias.test.js:41-60`.
- `distributePaidAmount` (`financeMetrics.js:207`) reparte um depósito entre vários trabalhos proporcionalmente
  (último absorve arredondamento). Testado, mas **nenhuma tela chama** hoje.

### 8.5 Pendências — `buildPendencias` (`pendencias.js:62`)
- `pagosSemValor` ("Falta o valor"): pago sem `paid_amount`, OU terminado, não pago e sem nenhum valor previsto.
- `receber`: terminado (fim < hoje), não pago e com valor. Ordenado pelo fim.
- `naoRealizados`, `semNota`: calculados mas fora do total desde 08/11 (só consulta). `semNota` = cliente que não é
  `pessoa`, sem nº/arquivo/`nf_issued_at`.
- `total` = receber + pagosSemValor + semHoras + saidaAberta.

---

## 9. Vencimento e lembretes de cobrança

### 9.1 Vencimento só existe se informado
- `payment_due_date` é opcional no formulário ("Mais detalhes", `EventForm.jsx:468`). "Prazo usual" (5–15 dias)
  NÃO é vencimento.
- `isPaymentOverdue` (`eventFinance.js:217`): vencido só com `payment_due_date` válido < hoje, não pago, não cancelado.
- `daysOverduePayment` (`eventFinance.js:209`): dias desde o vencimento; sem vencimento = 0.
- Teste: `eventFinance.test.js:307-342` ("pendência não significa vencimento").

### 9.2 Lembrete de pagamento — `getPaymentReminderTiming` (`paymentReminderTiming.js`)
- Só a partir do dia 10 corrido após o fim do trabalho (`PAYMENT_REMINDER_START_DAYS = 10`), não pago, não cancelado.
- `isOverdue` só com vencimento explícito passado. Dia 9 sem lembrete; dias 10 e 15 com linguagem de "pendente".
- O mesmo número está no push do servidor (`supabase/functions/_shared/pushDigest.ts`); `pushDigest.test.js`
  garante a paridade. Teste: `paymentReminderTiming.test.js`.

### 9.3 Mensagem de cobrança
- `buildChargeMessage` (`whatsapp.js:26`): 1 trabalho, vários (até 5 listados + "e mais N") ou só o total.
- `formatWhatsAppNumber` (`whatsapp.js:9`): só dígitos; até 11 dígitos ganha `55` na frente.

---

## 10. Despesas

### 10.1 Quem paga — `expenseControl.js` + migration 050
- `paid_by`: `client_reimburses` (cliente reembolsa), `client_paid` (cliente pagou na hora), `self` (eu paguei).
  Banco: NOT NULL, padrão `self`, check nos 3 valores; migração preencheu pelo `is_reimbursable` antigo.
- `expensePaidBy` (linha 20): `paid_by` válido, senão `is_reimbursable ? client_reimburses : self`.
- `ExpenseForm.jsx:252-254` grava os dois juntos: `is_reimbursable = (paid_by === 'client_reimburses')`;
  `reimbursed` só fica true se for reembolso.
- Resumo (`expenseSummary`, linha 29): `aReceber` (reembolso não devolvido), `reembolsado`, `meuCusto`,
  `clientePagou`, `semComprovante` (reembolso pendente sem `receipt_url`).
- Filtros: todas, a reembolsar, sem comprovante, meu custo, cliente pagou. Teste: `expenseControl.test.js`.

### 10.2 Reembolso entra onde
- No fechamento: despesas com `is_reimbursable && !reimbursed` (`eventClosing.js:85`) somam em `totalReembolsos`.
- NÃO entram no "a receber" do Início/Dinheiro (`calculateEventReceivableAmount` não olha despesas).
- No painel Dinheiro, `totals.cash = recebido − TODAS as despesas do mês` (inclui as que o cliente paga/reembolsa,
  `financeDashboard.js:203-205`).

### 10.3 Despesa fora do período — `expensePeriod.js`
- `before`/`after` comparando `expense_date` com início/fim do trabalho. Categorias de deslocamento
  (transporte, uber, passagem, combustivel, quilometragem) viram "Deslocamento de ida, antes do evento" /
  "de volta, após o evento". Teste: `expensePeriod.test.js`.

### 10.4 Quilometragem — `mileage.js`
- `calcMileage({km, rate, roundTrip})` (linha 21): `totalKm = km × (ida e volta ? 2 : 1)` (1 casa);
  `amount = totalKm × rate` (centavos). km ≤ 0 ou valor inválido → null.
- Exemplo: 45 km ida e volta a R$ 1,20 → 90 km → R$ 108,00; nota "2 × 45 km (ida e volta) × R$ 1,20/km".
- Valor sugerido `DEFAULT_KM_RATE = 1.2`; `parseKmRate` aceita 0 a 100. Aceita "1,20", "1.20", "1.234,5".
- Grava `expenses.amount` (R$) e `expenses.distance_km` (km já com a volta), categoria `quilometragem`.
- `mileageFromExpense` reabre como ida simples (`roundTrip:false`) com `rate = amount / km`.
- Teste: `mileage.test.js`.

---

## 11. Fechamento (relatório ao cliente) e link público

### 11.1 `buildEventClosing(event, work, expenses)` — `eventClosing.js:40`
Regras (dono, 15/10): um relatório do evento inteiro; dia sem horas entra com a diária e aparece marcado; total
bate com o "a receber" + reembolsos.
- Linhas: cada dia do evento + dias lançados FORA das datas (ex.: montagem na véspera). Registros sem data ficam fora.
- Dia sem registro: `status 'sem_horas'`, diária = base (`dailyBaseValue` ou total/dias).
- Dia com registro: `diaria = valor_do_dia − parte_hora_extra`; `horasExtras = min(valor_do_dia, overtime_hours × base/12)`
  só se a hora extra estava ligada naquele dia (`overtimePortion`, linha 30). Assim a extra não é somada 2× (bug
  antigo do PDF, corrigido na auditoria de 15/10).
- Totais: `totalServicos = diárias + extras + alimentação`; `total = totalServicos + reembolsos não devolvidos`;
  `aReceberApp` para conferência.
- Exemplo: 2 dias, base 1.200, dia 1 com 14 h e HE (1.400), dia 2 sem horas, reembolso de 150 →
  diárias 1.200 + 1.200, extras 200, serviços 2.600, total 2.750.
- Atenção: na escolha "dobra" a linha mostra diária = valor inteiro menos extras (a dobra não aparece separada).

### 11.2 Link público — `closingShareLink.js`
- `buildClosingShareData` (linha 10) monta uma FOTO (snapshot) do fechamento: prestador, cliente (CNPJ/razão social
  via `clientCatalog`), trabalho, NF-e (URL só se começar com `http`), PIX e linhas compactas.
- `createClosingShareLink` (linha 121) chama a RPC `criar_link_fechamento` (migration 040): confere dono, limita
  ~200 KB, sobrescreve nome do prestador e PIX com os dados de `user_settings` (servidor), validade padrão 30 dias,
  entre 1 e 90 (`p_dias`). URL = `/fechamento?t=<token>`; nenhum dado pessoal na URL.
- `fetchClosingShare` (linha 136) → RPC `ver_link_fechamento`: só lê se token ≥ 48 caracteres, não revogado e não
  vencido; devolve também `expiresAt`.
- `notifyClosingPaid` (linha 145) → RPC `avisar_pagamento_fechamento` (migration 042): o cliente avisa "já paguei";
  NÃO dá baixa, só avisa o dono.
- Como é foto: depois de criar o link, mudar horas/valores no app não muda o que o cliente vê.
- Teste: `closingShareLink.test.js`.

---

## 12. NF-e, MEI e IR

### 12.1 Conferência da nota — `reconcileNFe({analise, client, expectedAmount})` `nfeReconcile.js:71`
- Empresa: `cnpj` (CNPJ da nota = CNPJ do cadastro ou já confirmado `cnpj_guardado`), `cnpj_diferente`,
  `nome` (nomes normalizados batem), `nome_diferente`, `sem_dados`.
- Normalização de nome (`normalizeCompanyName`, linha 20): sem acento, minúsculo, sem pontuação, remove LTDA, ME,
  EPP, EIRELI, SA, S/A, SS, MEI, CIA, LIMITADA.
- Nomes "batem" (`namesMatch`, linha 49): iguais; ou o menor (≥ 4 letras) aparece inteiro no maior; ou ≥ 2 palavras
  em comum e ≥ 60% do menor.
- Nomes conhecidos do cliente: `clients.name`, texto `clients.company`, `catalog.name`, `catalog.trading_name`.
- `podeVincularCnpj`: nota tem CNPJ de 14 dígitos, cliente sem CNPJ e não é `pessoa`.
- Valor: compara com o valor CALCULADO do trabalho (cachê + extras + dobras + alimentação), em centavos;
  diferença ≤ R$ 1,00 → `confere`, senão `diferente`. Sem valor na nota → `sem_valor`.
  A tela passa `calculateEventReceivableAmount({...event, nfe_analise: null}, work)` (`EventDetailModal.jsx:1760`)
  para não comparar a nota com ela mesma.
- Escolha do usuário em `events.nfe_analise.escolha_valor`: `'nota'` → `nfeChosenAmount` (linha 103) substitui o valor
  do trabalho em A receber, Recebi e relatórios; `'app'` → nada muda.
- Exemplo: nota 2.950, app 3.000 → `diferente`, diferença −50. Nota 2.999,50 → `confere`.
- Teste: `nfeReconcile.test.js`.

### 12.2 Arquivo da nota — `nfeFileSafety.js`
- `replaceNFeFile` só apaga o PDF anterior depois de confirmar upload E vínculo no evento; não apaga arquivo de outra
  conta ou fora da pasta de notas. Teste: `nfeFileSafety.test.js`.

### 12.3 NF pendente
- `hasNfFor` (`eventFinance.js:224`): `nf_number` ou `nfe_numero` ou `nfe_arquivo_url`.
- `isNfPendingEvent` (linha 232): concluído, não cancelado, sem nota e com valor (`paid_amount > 0` ou cachê > 0).
  Futuro nunca é pendente. Usado em `NfTracker.jsx:71` e `FinanceLegacyPanels.jsx:57`. Teste: `nfPending.test.js`.

### 12.4 MEI — `meiConstants.js` + `MeiDashboard.jsx`
- `MEI_LIMIT = 81000`/ano; `MEI_VALUES_YEAR = 2026` (atualizar todo janeiro).
- DAS mensal 2026: serviços 86,05; comércio 82,05; ambos 87,05. A tela usa sempre `services` (`Goals.jsx:1171`).
- Faturamento do ano = recebido no ano por `paid_date` (`useMeiStats`, `useBackstageData.js:393`).
- % do limite = faturamento / 81.000 (máx 100%). Alertas: ≥ 70% amarelo, ≥ 85% laranja, ≥ 95% vermelho, 100%
  "consulte um contador"; projeção ≥ 90% avisa.
- Projeção do ano — `projectYearEnd(total, mesesPassados)` (`yearProjection.js`): `total / meses × 12`, meses entre
  1 e 12, inclui o mês atual. Mesma conta em Metas e MEI (decisão de 17/10). Ex.: outubro com 1.500 → 1.800.
  Teste: `yearProjection.test.js`.
- Vencimento do DAS mostrado: sempre dia 20 do MÊS SEGUINTE (`MeiDashboard.jsx:36`) — ver Divergências.

### 12.5 IR — `IRSummary.jsx`
- Não calcula imposto. Mostra: receita bruta = recebido no ano por `paid_date` (`paidEventsInPeriod` + `sumReceived`);
  despesas do ano (por `expense_date`/`date`, todas as categorias, inclusive reembolsáveis); lucro = receita − despesas;
  margem %; mês a mês; compartilhar texto. Sem teste unitário.

---

## 13. PIX — `pixKey.js` e `pixPayload.js`

### 13.1 Tipo e formato da chave
- Tipos: Telefone, CPF, CNPJ, E-mail, Chave aleatória (`PIX_TYPES`).
- `detectPixKeyType` (`pixKey.js:73`): `@` = e-mail; UUID = aleatória; começa com `+` = telefone; 14 dígitos com DV
  válido = CNPJ; 11 dígitos: CPF se só o DV de CPF bate, telefone se só parece celular; ambíguo → a pontuação
  digitada desempata, senão vale a escolha do usuário.
- `resolvePixKeyType` (linha 102): respeita a escolha, exceto quando impossível (ex.: "CPF" com DV inválido que parece
  celular → vira Telefone — caso real do fechamento).
- `normalizePixKey` (linha 116): Telefone → `+55` + dígitos (mantém outro código de país se veio com `+`);
  CPF/CNPJ só dígitos; e-mail e aleatória minúsculos.
- Teste: `pixKey.test.js` (inclui "o copia-e-cola leva o celular com +55").

### 13.2 Copia e cola — `generatePixPayload` (`pixPayload.js:50`)
- BR Code estático EMV: `00 01` + `26 (BR.GOV.BCB.PIX + chave)` + `52 0000` + `53 986` + `54 valor` (só se > 0) +
  `58 BR` + `59 nome (≤25)` + `60 cidade (≤15)` + `62 (05 txid ≤25)` + `6304` + CRC16-CCITT (0xFFFF, polinômio 0x1021).
- Nome e cidade sem acento e sem símbolos; vazio vira `N/A`. txid padrão `***`.
- QR em imagem: `generatePixQrDataUrl` usa a biblioteca `pix-utils`.
- No link público, a chave PIX vem do servidor (`user_settings`), não do snapshot do aparelho.

---

## 14. Metas e níveis

### 14.1 Metas do mês
- Perfil: `monthly_goal_revenue` (R$) e `monthly_goal_events` (diárias).
- Início (`buildMonthSummary`, `homeSummary.js`): sem meta definida (0) não mostra meta. Meta atingida quando
  recebido ≥ meta de R$; se só há meta de diárias, quando diárias ≥ meta.
- Metas (`Goals.jsx:346-348`): sem meta definida usa PADRÃO 10 diárias e R$ 5.000 (ver Divergências).
- "Diárias do mês" = dias únicos com registro em `daily_work` no mês (`countUniqueWorkDays`, `dateUtils.jsx:312`).
- Sequência (`computeGoalStreak`, `goalMetrics.js:21`): meses consecutivos ANTERIORES ao atual com recebido ≥ meta
  (até 24). Pagos sem valor final não contam.
- Shows que faltam (`computeEventsNeededForGoal`, linha 34): `ceil((meta − recebido) / média_recebida_por_show_dos_últimos_3_meses)`.
  Ex.: meta 5.000, recebido 3.000, média 800 → faltam 2.000 → 3 shows.
- Testes: `goalMetrics.test.js`, `homeSummary.test.js`.

### 14.2 Níveis (tiers) — `Goals.jsx:229-242`
- Conta shows feitos (`isDoneEvent`; um trabalho de vários dias = 1 show).
- Staff (0+), Backstage (5+), All Access (20+), Headliner (50+), Lenda (100+).
- Progresso = `shows / próximo_mínimo × 100` (ex.: 12 shows → 12/20 = 60% para All Access). Sem teste unitário.

---

## 15. Painel Dinheiro — `buildFinanceDashboard` (`financeDashboard.js:58`)
- Faturamento do mês = trabalhos com estágio `completed` cujo FIM cai no mês (evento 28/10–10/11 fatura em novembro).
- Recebido = pagos com `paid_amount` ou `actual_revenue` informados e `paid_date` válido ≤ hoje no mês. Pago sem
  valor final vai para `unverifiedReceiptRows` (não soma). Data futura é descartada com aviso.
- Pendente = estágio completed e não pago (qualquer `payment_status` diferente de `paid`), GLOBAL (todos os meses).
- Em andamento / próximos = cruzam o mês.
- Atraso só com vencimento conhecido e passado.
- Dinheiro somado em centavos (`cents`, linha 7). Avisos (`WARNING_LABELS`) para dados ruins, sem inventar data.
- Calendário: dia a dia, recebimentos e valor dos dias trabalhados (deduplicado; não rateia cachê fechado).
- Docs: `docs/FINANCEIRO_DETALHADO.md`. Teste: `financeDashboard.test.js` (+ explorer, metric details, export).

---

## 16. Agenda e disponibilidade — `calendarAgenda.js`
- Ordem: data → horário (sem horário por último) → título pt-BR (`compareEventsByDateTime`, linha 28).
- Dia da Agenda: trabalhos não cancelados que cobrem o dia, inclusive vários dias e sem data final (`activeEventsOnDate`).
- Busca (`eventMatchesSearch`, linha 56): título, local, cidade, `client_name`, nome do cliente, texto da empresa e
  todos os nomes do catálogo; sem acento/pontuação; TODAS as palavras precisam aparecer.
- Números do mês (`calendarMonthStats`, linha 76): trabalhos que cruzam o mês, dias trabalhados únicos, horas,
  clientes únicos, recebido (por `paid_date`), a receber (trabalhos terminados até o fim do mês exibido).
- Disponibilidade para WhatsApp: `bookedDaysInMonth` (linha 109) marca cada dia ocupado (vários dias contam todos,
  inclusive vindo do mês anterior); `groupBookedRanges` junta dias seguidos do mesmo título;
  `AvailabilityShareModal.jsx:23-55` lista como livres os dias não ocupados de hoje em diante (mês passado mostra
  todos); texto em `buildAvailabilityMessage` (`whatsapp.js:298`).
- Teste: `calendarAgenda.test.js`.

---

## 17. Mapa — `BrazilVisitedMap.jsx`
- Só shows feitos (`isDoneEvent`).
- UF: `location_state` normalizada, senão inferida do texto do local (`parseEventLocation.js:37/47`).
- Cidade: `location_city`, senão inferida do local; sem cidade usa o nome do estado. Chave `UF:cidade-sem-acento`
  (mesma cidade com/sem acento vira um ponto).
- Contagem por cidade e por estado, última data, cidade mais recente. Coordenadas: `location_lat/lng` do evento,
  senão tabela de cidades, senão centro do estado com deslocamento fixo pela chave.
- Projeção: `brazilMapProjection.js` (teste garante que pins não caem no Atlântico).
- **Não há cálculo de km entre cidades no Mapa.** "Km" no app hoje é só a despesa de quilometragem (§10.4).
  "Minha estrada" (decisão do dono) ainda não está no código.

---

## 18. Clientes e catálogo de empresas

### 18.1 Regra de ouro: `clients.company` é TEXTO (AGENTS.md, 30/11)
- A ficha do catálogo vem no join `catalog:companies(logo_url, cnpj, name, trading_name, legal_name, aliases)`
  (`CLIENT_SELECT`, `useClients.js:12`).
- Ler a ficha: `clientCatalog(client)` (`companyEnrichment.js:153`; aceita cache antigo com ficha em `company`).
  Ler o texto: `clientCompanyText(client)` (linha 161).
- Trava: `companyEnrichment.test.js:223` falha se `useClients.js` ou `useBackstageData.js` voltarem a usar
  `company:companies(`.
- Nome mostrado (`getClientDisplayName`, `eventDisplay.js:7`): `name`, senão o texto `company`.

### 18.2 Busca
- `searchNormalize` (`companyEnrichment.js:180`): minúsculo, sem acento, pontuação vira espaço — igual à coluna
  `companies.search_text` (migration 052).
- Clientes (`clientMatchesSearch`, `clientSearch.js:9`): nome, contato, razão social, e-mail, cidade, texto da
  empresa e nomes do catálogo; todas as palavras. Telefone/CNPJ só quando a busca tem ≥ 3 dígitos ("abc" não acha
  todo cliente com telefone). Teste: `clientSearch.test.js`.
- Catálogo (`searchCompaniesLocal`, `companyService.js:62`): `search_text ilike %chave%`, mais CNPJ se ≥ 4 dígitos;
  verificadas primeiro. Mínimo 2 letras.

### 18.3 Enriquecimento compartilhado
- `mergeCompanyRecord` (`companyEnrichment.js:43`): só preenche campo vazio; fonte verificada (`brasilapi`, `cnpja`,
  `nfe`) pode substituir dado manual; dado verificado nunca é trocado por manual. Razão social chega como `razao_social`.
- Apelidos: só soma nomes novos (viram sugestão para o dono aprovar — migration 038).
- `companyPatchFromClient` (linha 132): do cliente para o catálogo vai só o nome (como apelido) e o logo próprio;
  telefone, e-mail e cidade digitados NUNCA vão ao catálogo. Pessoa física não vai.
- `clientDataFromCompany` (linha 115): contato do catálogo só é copiado se a empresa é verificada.
- Troca de logo existente vira sugestão (`buildCompanySuggestions`, linha 214).
- `upsertCompanyRecord` (`companyService.js:128`): acha por CNPJ, senão por nome (qualquer nome/apelido), senão cria.
- `linkClientToCompanyAfterCreate` (`useClients.js:14`): cliente novo do tipo empresa é ligado/criado no catálogo.
- `isValidCNPJ` (linha 198): DV correto, rejeita repetidos.
- Teste: `companyEnrichment.test.js`.

### 18.4 Cliente ativo — `clientActivity.js`
- Ativo = tem trabalho não cancelado que começou há 0 a 90 dias (inclusive), contando o dia de São Paulo.
  Futuro não ativa. Teste: `clientActivity.test.js` (89 e 90 ativos, 91 inativo).

---

## 19. Revisão do passado — `hoursReview.js`
- `findHoursIssues` (linha 26): só trabalhos já terminados, só aponta (nada é gravado):
  `dia_repetido`, `zero_horas_cobrado` (entrada = saída, 0 h, com valor), `valor_diferente` (recalcula com a regra
  atual, usando o regime do dia se houver; tolerância R$ 0,50), `recebido_a_menos` (pago abaixo do calculado).
  Dias estimados (12 h auto) não são recalculados.
- `hoursOriginStats` (linha 110): dias lançados x estimados por mês desde `REGIME_POR_DIA_DESDE`, médias e horas extras.
- Teste: `hoursReview.test.js`. Tela: `components/reports/HoursReviewList.jsx`.

---

## 20. Outras regras de apoio
- Dinheiro digitado — `parseBRL` (`money.js:6`): "1.200,50" → 1200,5; "1.200" → 1200; "1200.50" → 1200,5;
  lixo → NaN (nunca valor errado). `toBRLInput` → "1200,50". `formatHours` → "8,5h". Teste: `money.test.js`.
- Cachê por função — `roleRates.js`: função principal = `profiles.category` + `profiles.daily_rate`; outras em
  `profiles.role_rates`. O trabalho guarda a função em `events.category`. Teste: `roleRates.test.js`.
- Orçamento — `quote.js`: validade 7 dias; total = `getEventCacheAmount`; texto do modelo (HE ou meia/dobra);
  sem vencimento escreve "Pagamento em até 30 dias após o evento" (texto, não grava vencimento). Teste: `quote.test.js`.

---

## 21. Funções centrais que NENHUMA mudança visual pode quebrar

Mudar visual = não tocar nessas assinaturas, ordens de prioridade nem arredondamentos. Se precisar, rode
`npx vitest run src/lib` antes e depois.

Datas e status
- `todayLocalISO`, `getEventStatus`, `normalizeDateString`, `countUniqueWorkDays` — `dateUtils.jsx`
- `isCancelledEvent`, `isDoneEvent`, `calcEventDays` — `eventFinance.js`

Horas e cachê
- `parseTimeToMinutes`, `workedMinutes`, `dailyBaseValue`, `paymentModelOf`, `dayCacheForMinutes`,
  `dayCacheForChoice`, `suggestedRegime`, `defaultDayChoice`, `computeWorkDay`, `elapsedMsToMinutes`,
  `REGIME_POR_DIA_ATIVO` — `workDay.js`
- `mapPayloadToDb`, `mapRowFromDb`, `useDailyWork().create` (um registro por dia) — `useDailyWork.js`
- `applyAuto12Hours` + RPC `aplicar_12h_automaticas`; `isEstimatedWork`
- `resolveWorkLogMode` — `workLogMode.js`

Valor e cobrança
- `getEventCacheAmount`, `dedupeWorkByDay`, `calculateEventReceivableAmount`, `isReceivableEvent`,
  `sumReceivableAmount`, `getEventHoursStatus`, `isPaymentOverdue`, `daysOverduePayment`, `hasNfFor`,
  `isNfPendingEvent` — `eventFinance.js`
- `shouldBlockPayment`, `buildHoursGateMessage` — `hoursGate.js`
- `resolveMealPolicy`, `reimbursableMeals` — `mealPolicy.js`
- `getEventReceivedAmount`, `getEventReceivedDate`, `receivedInPeriod`, `projectedInPeriod`, `buildMarkPaidUpdate`,
  `buildMarkUnpaidUpdate`, `buildWorkByEvent`, `monthRange`, `toDateKey` — `financeMetrics.js`
- `buildPendencias`, `buildBaixaUpdate`, `suggestedPaidDate` — `pendencias.js`
- `getPaymentReminderTiming` (+ paridade com `pushDigest.ts`)
- `buildFinanceDashboard` — `financeDashboard.js`; `deriveDashboard`, `pickEventosHoje` — `useHomeDashboard.js`

Documentos ao cliente
- `buildEventClosing` — `eventClosing.js`; `buildClosingShareData`, `createClosingShareLink`, `fetchClosingShare`
- `normalizePixKey`, `resolvePixKeyType`, `generatePixPayload` (CRC) — PIX
- `reconcileNFe`, `nfeChosenAmount`, `replaceNFeFile`

Clientes
- `clientCatalog`, `clientCompanyText`, `CLIENT_SELECT` (join `catalog:`), `searchNormalize`, `mergeCompanyRecord`,
  `companyPatchFromClient`, `clientMatchesSearch`

Metas e mapa
- `projectYearEnd`, `computeGoalStreak`, `buildMonthSummary`, `calendarMonthStats`, `bookedDaysInMonth`, `calcMileage`

---

## 22. Onde o código diverge das regras de negócio (brief do Conselho)

| # | Regra de negócio | O que o código faz | Onde |
|---|---|---|---|
| D1 | Hora extra só se MARCADA | Em trabalho `HORAS_EXTRAS` a hora extra já vem LIGADA por padrão em cada dia novo (o SAÍ do Início grava ligada sem perguntar). Na regra antiga (sem escolha), HE sempre conta nesse modelo. A "marcação" acaba sendo o modelo do trabalho. | `workDay.js:163-169`, `ModoPalcoActions.jsx:92-110` |
| D2 | Meia dobra/dobra são ESCOLHA, não automáticas | Regime `auto` (padrão de dia novo) em trabalho `MEIO_CACHE_E_DOBRA` decide pelas horas: ≤ 6 h meia, > 12 h dobra. É automático até o usuário trocar. O SAÍ do Início grava o regime resolvido. | `workDay.js:154-160`, `198` |
| D3 | "Meia dobra = metade do cachê" | Código: regime `meia` = dia vale 0,5 × cachê (não +50%). Termo "meia dobra" no mercado costuma ser 1,5× (a confirmar com o dono). | `workDay.js:136` |
| D4 | Modo "12 h automáticas" | Só existe como botão manual. A função que aplicaria sozinha (`checkCompletedEventsForAutoHours`) não é chamada. | §4.2 |
| D5 | Finalizar/aprovar recebimento exige horas | Vale no `PaymentConfirmModal` (com "cobrar assim mesmo"). O "dar baixa" das Pendências (inclusive deslizar) marca pago SEM checar horas e sem limitar a data a hoje. | `pendencias.js:124`, `Pendencias.jsx:85` |
| D6 | Momento mágico: dia seguinte ao vencimento, cobrança pronta | Lembrete só a partir do dia 10 após o FIM do trabalho; vencimento explícito anterior a isso não antecipa. | `paymentReminderTiming.js` |
| D7 | Pendência não é atraso (regra de 29–30/10) | Ainda presumem atraso pelo fim do evento: `ReceivablesAging.jsx:53` (sem vencimento, conta dias desde o fim; vencimento = hoje já conta), `KanbanPipeline.jsx:56`, `SmartInsights.jsx:28-31` (7 dias). `useBackstageData.usePaymentAlerts` também, mas não é usado. | componentes citados |
| D8 | Fuso America/Sao_Paulo | "Hoje" usa SP; hora do CHEGUEI/SAÍ e mês do `monthRange` usam o relógio do aparelho. | §1.3 |
| D9 | Fechamento existe para o freelancer RECEBER | Link mostra `paidAt` de `event.paid_at`, coluna que não existe nas migrations (o app grava `paid_date`) → data de pagamento sai vazia (a confirmar no banco). | `closingShareLink.js:70`, `EventPDFDocument.jsx:475` |
| D10 | Link da NF-e para o cliente vence (decisão) | Link do fechamento vence (30 dias, até 90). A URL do PDF da NF-e dentro do snapshot é a `nfe_arquivo_url` gravada; validade dela depende do storage (a confirmar se é URL assinada). | `closingShareLink.js:77-80` |
| D11 | Mapa "Minha estrada" com km | Mapa só conta cidades/estados; não há km rodados entre cidades. | §17 |

---

## 23. Armadilhas conhecidas

1. **`clients.company` é texto.** Já derrubou o Início ("Oops! Algo deu errado") quando o join se chamava `company`.
   Use `clientCatalog`/`clientCompanyText`. Há teste de trava.
2. **Evento sem `end_date` nunca vira "concluído"** em `getEventStatus` (fica `scheduled`): não entra em a receber,
   12 h automáticas recusa, NF pendente não aparece. O formulário sempre grava `end_date`, mas Roadie/IA/importações
   antigas podem não gravar (a confirmar). `calendarAgenda` e `financeDashboard` já contornam.
3. **`cancelado` (legado) x `cancelled`.** `getEventStatus` só reconhece `cancelled`; um `cancelado` com data passada
   vira `completed` ali. As funções de dinheiro filtram antes com `isCancelledEvent`, mas qualquer tela nova que use só
   `getEventStatus` erra.
4. **`payment_status` nulo** não é "a receber" no Início (`UNPAID_STATUSES`), mas é "pendente" no painel Dinheiro
   (`!paid`). Os dois números podem divergir. Formulário grava `pending` por padrão.
5. **Ordem de prioridade diferente para o valor:** `getEventCacheAmount` (actual > estimated > diária×dias) x
   `dailyBaseValue` (diária > cache_valor_base > estimated/dias). Trabalho com `estimated_revenue` antigo e diária
   nova mostra o total antigo enquanto não houver horas, e a diária nova nos dias sem horas quando houver.
   `cache_valor_base` é ignorado por `getEventCacheAmount`.
6. **Hooks com dados incompletos:** `useStats` (Metas, Perfil, Mentor) e `useReceivableByClient` buscam `daily_work`
   sem data e eventos sem `meal_policy`/`nfe_analise` → registros repetidos no mesmo dia somam 2×, alimentação e
   "valor da nota" não entram. O Início (`useHomeDashboard`) busca tudo. Números podem não bater entre telas.
7. **Alertas de pagamento do Início** mostram valor sem horas (`eventValue`), a lista "a receber" mostra com horas.
8. **SAÍ com entrada = saída** (ex.: 08:00 → 08:00 do dia seguinte): o Início não pergunta "virou o dia?" e grava
   0 h e R$ 0 (`computeWorkDay` sinaliza `needsNextDayAnswer`, mas `ModoPalcoActions` ignora). Turnos ≥ 24 h só
   saem certos pelo cronômetro ou pela ficha com "dia seguinte".
9. **Hoje sem horas já conta como `pendente`** em `getEventHoursStatus` → a trava do Recebi avisa no próprio dia.
10. **NF "emitida" pelas Pendências** grava só `nf_issued_at`; `hasNfFor` (Fiscal/NfTracker) não olha esse campo e
    continua mostrando como NF pendente. `isNfPendingEvent` também inclui clientes pessoa física; as Pendências não.
11. **`overtime_hours` gravado mesmo com hora extra desligada.** Relatórios que mostram "H.E." em horas exibem as horas
    acima de 12 mesmo sem cobrança (o valor em R$ é que respeita a escolha).
12. **Fechamento x a receber:** fechamento ignora registros sem data (legado) e soma reembolsos; o a receber conta
    registros sem data e não soma reembolsos. Na escolha "dobra", o fechamento não mostra a dobra separada.
13. **Link público é foto.** Corrigir horas depois não atualiza o link; é preciso gerar outro.
14. **DAS do MEI:** vencimento mostrado é sempre dia 20 do mês seguinte, então em 02/12 a tela fala em ~49 dias
    quando o DAS de novembro vence em 20/12; o aviso "DAS do mês venceu" nunca aparece. `dasType` fixo em serviços.
15. **Metas com padrão escondido:** Metas assume 10 diárias e R$ 5.000 quando o perfil não tem meta; o Início trata
    como "sem meta".
16. **12 h automáticas em trabalho marcado "concluído" antes do fim** preenche também os dias futuros (a RPC gera a
    série toda; a checagem é só `getEventStatus`).
17. **`normalizeDateString` com data inválida devolve HOJE** (não erro). Funções financeiras novas usam
    `toDateKey`/`validDate`, que rejeitam.
18. **`distributePaidAmount` e `checkCompletedEventsForAutoHours`** existem e parecem prontos, mas não estão ligados
    a nenhuma tela — não presuma que rodam.
19. **Fila offline do `daily_work`** (`offline/useOfflineDailyWork.js`) usa o gerador genérico; a fusão "um registro
    por dia" de `useDailyWork.create` não roda nela, quem segura é o índice único 036 (a confirmar como o erro 23505
    é tratado no envio da fila).
20. **Bugs já corrigidos, não reintroduzir:** evento de vários dias com 1 registro caindo para 1 diária (auditoria 1A);
    faixa meia/dobra decidida pelas horas arredondadas; cronômetro de 26 h virando 2 h; PDF somando hora extra 2×;
    "3.817,00" virando erro e "3.817" virando R$ 3,82 na baixa; datas inválidas virando NaN; atraso presumido em
    7 dias; CHEGUEI gravando só `date` (migration 045).

---

## 24. Perguntas em aberto (para o dono)

1. "Meia dobra" é o dia valer METADE do cachê (como está) ou cachê + 50%?
2. Hora extra deve vir desligada por padrão e o técnico liga na saída (regra "só se marcada"), ou o modelo
   "Horas Extras" do trabalho já conta como marcação?
3. No modelo "Meio cachê e dobra", o regime `auto` pelas horas pode continuar, ou o padrão deve ser "cheia" e a dobra
   só por toque?
4. Deve existir o modo "12 h automáticas" ligado no Perfil (aplicar sozinho quando o trabalho termina)? Se sim, religar
   `checkCompletedEventsForAutoHours` e com que aviso?
5. O "dar baixa" das Pendências deve respeitar a trava de horas e a data ≤ hoje como o Recebi?
6. O lembrete de cobrança deve sair no dia seguinte ao vencimento informado (momento mágico 3), mesmo antes do dia 10?
7. Reembolsos de despesa devem entrar no "a receber" do Início (hoje só no fechamento)?
8. Caixa do painel Dinheiro deve descontar despesas que o cliente paga/reembolsa?
9. Qual o vencimento do DAS a mostrar: o do mês corrente (dia 20) ou o próximo?
10. A coluna `paid_at` existe no banco (fora das migrations) ou o fechamento deve usar `paid_date`?
11. "Minha estrada": km entre cidades por linha reta, por rota, ou pela soma das despesas de quilometragem?
12. A URL do PDF da NF-e enviada no link público deve ser assinada e vencer junto com o link?
