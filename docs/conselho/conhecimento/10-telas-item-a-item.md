# 10 — Telas item a item (Backstage Pro)

> Manual de referência para os conselheiros. Escrito em 02/12/2026 lendo o **código** (`src/routes.jsx`, `src/components/layout`, `src/pages`, modais principais).
> Quando doc antigo e código divergem, vale o código, e a divergência fica anotada.
> Linha `arquivo:N` = onde olhar. "(a confirmar)" = dedução, não testei no aparelho.
> Nenhum dado de usuário real foi consultado.

---

## 0. Mapa rápido

| Rota | Arquivo | Dentro da moldura (AppLayout)? | Como chega |
|---|---|---|---|
| `/login` | `pages/LoginNew.jsx` | não (pública) | abrir o app deslogado; `?esqueci=1` abre "Esqueci a senha" |
| `/signup` | `pages/SignupNew.jsx` | não | link "Criar conta" no login |
| `/auth/callback` | `pages/AuthCallback.jsx` | não | volta do Google / link de e-mail |
| `/reset-password` | `pages/ResetPassword.jsx` | não | link do e-mail de senha |
| `/privacidade` `/privacy` `/termos` `/terms` | `PrivacyPolicy.jsx`, `TermsOfService.jsx` | não | cadastro, Perfil, Google Agenda |
| `/fechamento?t=TOKEN` | `pages/PublicClosingPage.jsx` | não (para o **cliente**, sem login) | link copiado na janela do trabalho |
| `/onboarding` | `pages/Onboarding.jsx` | não | logo após o 1º login (até completar) |
| `/` | `pages/Home.jsx` | sim | aba **Início** |
| `/calendar` | `pages/Calendar.jsx` | sim | aba **Agenda** e botão **➕** |
| `/reports` | `pages/Reports.jsx` (+ `components/reports/AllAccessDinheiro.jsx`) | sim | aba **Dinheiro** |
| `/pendencias` | `pages/Pendencias.jsx` | sim | Mais › Pendências; faixa rosa do Início; botão rosa do Dinheiro; push |
| `/mapa` | `pages/Mapa.jsx` | sim | Mais › Mapa; `/reports#mapa` redireciona |
| `/clients` | `pages/Clients.jsx` | sim | Mais › Clientes; `?action=new-client` abre o form |
| `/client-detail?id=` | `pages/ClientDetail.jsx` | sim | tocar num cliente; botão "Cliente" em vários lugares |
| `/expenses` | `pages/Expenses.jsx` (+ `components/expenses/AllAccessDespesas.jsx`) | sim | Mais › Despesas; quadro DESPESAS do Início |
| `/goals` | `pages/Goals.jsx` | sim | Mais › Metas; barra "Meta do mês" do Início |
| `/roadie` e `/ai-mentor` | `pages/AI_Mentor.jsx` (mesma tela) | sim | Mais › Roadie; botão flutuante do Roadie; `?q=pergunta` |
| `/profile` | `pages/ProfileSimple.jsx` | sim | Mais › Perfil; avatar no topo; `?tab=google` |
| `/help` | `pages/AppHelp.jsx` | sim | Perfil › "Abrir manual do app" / ícone de ajuda |
| `/admin/feedbacks` | `pages/AdminFeedbacks.jsx` | sim | só dono (`isAppOwner`): ícone Inbox no topo, Perfil |
| `/admin/empresas` | `pages/AdminEmpresas.jsx` | sim | só dono: Perfil › "Catálogo de empresas" |
| `*` | — | — | manda para `/` (logado) ou `/login` |

Guardas (`src/routes.jsx`): `PublicRoute` tira o logado do login (vai para `/onboarding` ou `/`); `OnboardingRoute` só deixa entrar quem ainda não completou; `PrivateRoute` manda deslogado para `/login`. Toda tela logada é carregada sob demanda (`wrapPage` + `withChunkReload`) e envolvida num `ErrorBoundary` ("Oops! Algo deu errado" + "Recarregar Página"), que recarrega sozinho uma vez se o arquivo for de versão antiga (`lib/chunkReload.js`).

Se faltar `VITE_SUPABASE_URL`/`ANON_KEY`, `App.jsx` mostra uma tela de configuração em vez do app.

---

## 1. A moldura: `AppLayout` (`src/components/layout/AppLayout.jsx`)

Tudo que fica **em toda tela logada**:

### 1.1 Barra de baixo (`AppLayout.jsx:156-205`)
Cinco posições: **Início · Agenda · ➕ · Dinheiro · Mais**.
- Início (`/`), Agenda (`/calendar`), Dinheiro (`/reports`): `NavTab`, com risquinho amarelo em cima quando ativa, vibração leve (`haptics.light`) e pré-carregamento da tela ao encostar (`prefetchRoute`).
- **➕ Novo trabalho** (botão redondo amarelo, `AppLayout.jsx:121-126`): navega para `/calendar?action=new-event&t=<agora>`. O `t` faz abrir de novo a cada toque. Ou seja: **o formulário de Novo trabalho sempre abre por cima da Agenda**, mesmo se você estava no Início.
- **Mais**: abre a gaveta "MAIS".

### 1.2 Gaveta "Mais" (`AppLayout.jsx:33-42` e `207-262`)
Grade 3 colunas, nesta ordem: **Pendências, Mapa, Clientes, Despesas, Metas, Roadie, Perfil**. O item da tela atual fica amarelo; o botão "Mais" também acende quando você está numa dessas telas. Fecha ao tocar fora, no X ou ao trocar de tela.

### 1.3 Barra do topo (`AppTopBar.jsx`)
Pílula flutuante no canto direito (não é uma barra cheia):
1. **Lupa** → abre a Busca global (`GlobalSearch`). No computador, **Ctrl/Cmd+K**.
2. **Sininho** → Central de avisos (`NotificationCenter`).
3. **Inbox** (só o dono do app) → `/admin/feedbacks`, com contador de feedbacks novos.
4. **Avatar** (foto ou inicial) → `/profile`.

### 1.4 Camadas que aparecem por cima
| Peça | Arquivo | O que faz |
|---|---|---|
| `AppTour` | `components/tour/AppTour.jsx` + `lib/appTourSteps.js` | tour guiado (driver.js). Abre sozinho no Início se onboarding completo e `profile.tour_completed_at` vazio. |
| `FeedbackLayer` | `layout/FeedbackLayer.jsx` | confete leve em canvas (baixa, conquista). |
| `RoadieDock` | `roadie/RoadieDock.jsx` | botão redondo do Roadie, canto inferior direito, acima da barra. Detalhe na §12. |
| `OfflineBanner` | `layout/OfflineBanner.jsx` | faixa âmbar "Sem internet — seus dados continuam disponíveis" (só sem internet). |
| `SlowLoadingHint` | `layout/SlowLoadingHint.jsx` | "Está demorando mais que o normal." |
| `IconUpdateNotice` | `layout/IconUpdateNotice.jsx` | só iPhone/iPad com app instalado: "Atualizamos o ícone do app." + 3 passos para reinstalar; "Já fiz" grava no aparelho. |
| `FloatingTimer` | `timer/FloatingTimer.jsx` | cronômetro flutuante quando há timer ativo; "Parar timer?" grava as horas. |
| `PwaLiveUpdater` | `pwa/PwaLiveUpdater.jsx` (em `App.jsx`) | toast "Atualizando o app…" quando sai versão nova. |
| Toasts | `sonner` em `App.jsx` | sempre no topo. |

### 1.5 Regras da moldura
- Rolagem única em `main[data-app-scroll]`; ao trocar de rota volta ao topo, fecha a gaveta e limpa `data-scroll-lock` (`AppLayout.jsx:98-110`).
- `useUnstickBody()` destrava a tela se uma janela fechar e deixar o app sem toque.
- Comentário em `AppLayout.jsx:87-89`: **as 12 h automáticas não rodam mais sozinhas ao abrir o app**; só pelo botão "12h" do trabalho. Dia sem registro já conta a diária no valor.

---

## 2. Início `/` (`src/pages/Home.jsx`)

**Para que serve:** cockpit do dia — o que tem hoje, o botão de bater ponto, quanto sobrou no mês e o que falta resolver.
**Dados:** `useHomeDashboard` (consulta própria) com plano B `deriveDashboard` a partir de `useEvents`/`useDailyWork` em cache (`Home.jsx:158-177`). Puxar para baixo atualiza ("Cockpit atualizado").

Ordem dos blocos (de cima para baixo):

1. **Cabeçalho** (`Home.jsx:249-276`): relógio ao vivo (`LiveClockBar`), data curta + categoria (ex.: "TER 2 DEZ · Iluminação"), saudação gigante "Boa noite, NOME." (antes das 5h também diz "Boa noite" — pensado para a saída de madrugada). Embaixo: selo rosa **"TURNO AO VIVO"** (entrou e não saiu) ou **"SHOW HOJE"**; senão, frase motivacional da categoria.
2. ~~Horas não lançadas~~ — **saiu em 06/12/2026** (PR #47): as horas que faltam aparecem só na faixa rosa de Pendências (item 4).
3. **Escala do dia** (`home/EscalaDoDia.jsx` + `lib/roadie/escala.js`): avatar do Roadie, linhas "Hoje / Amanhã / Próximo" (título, "com Cliente", "às HH:MM"; "Dia livre" se nada) e uma **dica** do Roadie (tipos `cache`, `sumido`, `livre`, `mes`) que leva para a tela certa.
4. **Faixa rosa Pendências** (`home/PendenciasBanner.jsx`): "PENDÊNCIAS · N" + resumo ("1 saída sem registro · 2 trabalhos sem horas · 3 para confirmar se recebeu · N sem valor"). Leva a `/pendencias?grupo=<primeiro>`. Some quando está tudo em dia.
5. **PRÓXIMO SHOW** (`home/ProximoShow.jsx`) — a "credencial amarela":
   - Etiqueta: "PRÓXIMO · QUA 3 DEZ", "HOJE · …" ou "AO VIVO · TURNO ROLANDO"; selo do status (Pendente/Agendado/Confirmado…).
   - Título grande (empresa ou nome do evento, via `getEventDisplay`), linha com HORÁRIO / LOCAL / CACHÊ (cachê vira "•••••" se valores ocultos).
   - Tocar na credencial ou em **Ver detalhes** → janela do trabalho (aba Resumo).
   - **Modo palco** (só quando o trabalho é hoje): `home/ModoPalcoActions.jsx` — ver §8.
   - **Marcar o local pelo GPS** (hoje e sem local): grava endereço/cidade/coords do celular no trabalho.
   - Contagem regressiva ("ACONTECE EM 2 dias 05 horas 10 min" ou "SHOW HOJE ÀS 20:00 · faltam 3h 10min").
   - Descrição do trabalho (3 linhas).
   - Botões: **Confirmar** (status pendente/agendado), **Rota** (Google Maps, se tem local), **Cliente** (`/client-detail`).
   - Vazio: "SEM CREDENCIAL AINDA / NENHUM SHOW AGENDADO / Cadastre o próximo trabalho — sua diária padrão já vem preenchida." + **Criar próximo show** (abre o `EventForm` aqui mesmo).
   - Erro sem cache: "NÃO FOI POSSÍVEL CARREGAR SEUS EVENTOS" + "Tentar de novo".
6. **TAMBÉM HOJE · N** (`Home.jsx:320-344`): outros trabalhos de hoje, cada um com sua credencial e seu próprio CHEGUEI.
7. **DINHEIRO**:
   - `home/PipelineFinanceiro.jsx`: cartão amarelo **"SOBROU NO BOLSO · MÊS"** = recebido − despesas do mês, barra "X% DO MÊS JÁ CAIU NA CONTA"; toque → `/reports`. Três quadradinhos: **RECEBIDO** (→ `/reports`), **A RECEBER** rosa (→ `/reports?aba=receber`, abre "Empresas · A receber"), **DESPESAS** (→ `/expenses`).
   - `home/MetaMensalBar.jsx`: "META DO MÊS" com barras Faturamento e Diárias + ritmo; sem meta: "Defina sua meta do mês" (mostra diárias e horas do mês). Toque → `/goals`.
   - Sem conexão e sem cache: `LoadErrorBanner` "seu dinheiro" no lugar de valores zerados.
8. **AGENDA** (`home/ProximosEventos.jsx`): "Próximos Eventos" agrupados (Esta semana / Próxima semana / Em breve), até 5, sem repetir o principal nem os de hoje. Cada linha: abre a janela; botão **Confirmar** (pendente); botão **Marcar pago** (abre a janela de recebimento) ou **Pago** (desmarca na hora). "Ver agenda" → `/calendar`. Vazio: "📅 Nenhum evento próximo / Criar evento" (só navega para a Agenda, **não abre o formulário**).

Modais da tela: `EventDetailModal`, `EventForm` (editar/novo), `ConfirmDialog` "Excluir evento?".

**Offline:** mostra o que estava em cache; CHEGUEI/SAÍDA funcionam sem sinal (fila). **Pouco usado/escondido:** a dica do Roadie na Escala; o botão GPS (só aparece no dia).

---

## 3. Agenda `/calendar` (`src/pages/Calendar.jsx`, 1884 linhas)

**Para que serve:** o "coração operacional" — ver o mês, criar/editar trabalho, lançar horas e despesas, recebimento, ferramentas.

### 3.1 Parâmetros de URL que a Agenda entende
- `?action=new-event` → abre Novo trabalho (`useQueryAction`, `Calendar.jsx:305`). Limpa a URL depois.
- `?action=new-event&client_id=…&titulo=…&inicio=…&fim=…&cache=…` → Novo trabalho pré-preenchido (cliente da ficha do cliente; Roadie fase 2) (`Calendar.jsx:311-334`).
- `?event=ID` → abre a janela do trabalho (Busca, Pendências, Despesas, push) (`Calendar.jsx:339-352`).

### 3.2 Cabeçalho (`calendar/CalendarPageHeader.jsx`)
- "AGENDA" + **‹ MÊS ›** (setas trocam o mês; na grade também dá para deslizar).
- Alternador **Mês | Lista**.
- Selo rosa **"N fora do Google Agenda"** quando o envio ao Google está ligado e há trabalhos não enviados → `/profile?tab=google`.
- Grade 2×2 tocável (`calendarAgenda.js`, mesmas regras do Início/Dinheiro): **TRABALHOS** (abre lista do mês em `DrilldownModal`), **HORAS** (abre "Horas Trabalhadas em …"), **NO MÊS** (recebido pela data do pagamento → `/reports`), **A RECEBER** (→ `/pendencias?grupo=receber`). Enquanto carrega mostra "…" (não "0").

### 3.3 Avisos no topo
- Sem nenhum cliente: "**Primeiro passo:** cadastre um cliente em **Clientes** antes de agendar shows." (`Calendar.jsx:980`) — o link abre `/clients?action=new-client`.
- Erro do banco: faixa rosa "Erro: …". Sem dados e sem cache: tela "Não deu para carregar a agenda" + "Tentar de novo" (texto diferente se offline).

### 3.4 Busca + menu "…" (`Calendar.jsx:1004-1088`)
- Campo "Buscar show, cliente ou local" (sem acento/pontuação; acha razão social/apelido).
- Botão **…** (fica amarelo quando você está numa vista secundária):
  - **VER A AGENDA:** Próximos shows · Vista Semanal · Vista em Lista · Pipeline Kanban.
  - **FERRAMENTAS:** **Calculadora de cachê** (`CacheCalculator`: cachê base, dias, modelo — Diária simples / Cachê fixo / Cachê + horas extras / Meio cachê / dobra —, horas extras/dia, extras; "Total estimado", "Copiar", "Criar Evento" já preenchido) · **Mandar dias livres no WhatsApp** (`AvailabilityShareModal`: prévia da mensagem, copiar ou WhatsApp; conta todos os dias de trabalhos longos) · **Exportar agenda (iCal / Google)** (baixa `.ics` dos eventos filtrados).

### 3.5 Filtros (pílulas) — `Calendar.jsx:1090-1116`
Todos · Pendentes · Confirmados · Concluídos · Pagos, cada uma com contador.

### 3.6 As 5 vistas (salvas no aparelho em `localStorage['backstage:calendar-view-mode']`)
1. **Mês / grade** (padrão) — `calendar/AllAccessCalendar.jsx`: semana D S T Q Q S S (domingo rosa, sábado amarelo), barras coloridas por trabalho. Tocar num dia seleciona e mostra embaixo o **cartão do dia**: cada trabalho com horário, local, valor e três botões **Horas** (abre `DailyWorkModal` naquele dia) · **Despesa** (abre `ExpenseForm` ligado ao trabalho) · **Abrir** (janela do trabalho; no celular, o menu de ações). Dia sem nada: "DIA LIVRE · Fechou um trabalho pra essa data?" + **Marcar evento** (Novo trabalho com a data).
2. **Lista** — lista do mês ordenada por data e horário.
3. **Próximos shows** — agrupado a partir de hoje; vazio: "Agenda limpa · Nenhum show agendado a partir de hoje. Que tal criar o próximo?".
4. **Semanal** — 7 colunas, setas de semana e "hoje"; tocar num dia vazio abre o mini-menu `DayQuickActions` (**Evento** / **Horas**); "+N mais" é botão.
5. **Kanban** (`calendar/KanbanPipeline.jsx`, carregado sob demanda): colunas Negociando / Confirmado / A Receber / Pago; filtro Futuros / 3 meses / Este ano / Todos. Vazio: "Nenhum evento no pipeline".

### 3.7 Abaixo da vista
- **LEMBRETES** (`calendar/AlertsPanel.jsx`): cartões dispensáveis (guardados na sessão): Lembrete de entrada ("Registrar agora"), Registrar local do evento ("Check-in GPS"), Registrar saída e hora extra (+12 h desde a entrada, "Encerrar turno"), Show(s) amanhã, **um** cartão de horas que faltam (regra das Pendências, 45 dias; 1 trabalho → "Registrar horas" abre o trabalho; vários → "Ver pendências"), Pagamento vencido, Follow-up pendente.
- **Hoje** (`calendar/CalendarTodayStrip.jsx`): só fora da grade (e fora da semanal no celular). "Nenhum show agendado para hoje."

### 3.8 Tocar num trabalho
- **Celular (≤768 px):** abre `mobile/EventActionSheet.jsx` (gaveta de baixo) com ladrilhos: **12h automáticas** (quando dá para aplicar), **Registrar horas** (abre `EventHoursSheet`), **Despesa**, **Check-in / Atualizar local**, **Recebi / Desmarcar pago**, **Ver detalhes**, **Cliente**, **Editar**, **Duplicar pra outro dia**, **Excluir**.
- **Computador:** abre direto a janela do trabalho (`EventDetailModal`).

Modais montados na Agenda: `EventForm`, `DailyWorkModal`, `EventDetailModal`, seleção "vários trabalhos no dia" (lista para escolher a qual lançar horas), `ExpenseForm`, `DrilldownModal`, `PaymentConfirmModal`, `EventActionSheet`, `EventHoursSheet`, `NotesSheet`, `CacheCalculator`, `AvailabilityShareModal`, dois `ConfirmDialog` (excluir horas / excluir trabalho).

**Offline:** lê do cache; lançar horas entra na fila; criar/editar trabalho **não** tem fila (ver Armadilhas).

---

## 4. Novo trabalho / Editar trabalho — `EventForm` (`src/components/calendar/EventForm.jsx`)

Janela de 95% da altura. Título "AGENDA / **Novo trabalho**" ou "**Editar trabalho**". De cima para baixo:

1. **Usar um modelo salvo** (só novo; borda rosa tracejada) → `EventTemplateModal` lista os modelos; aplicar preenche ("Template … aplicado").
2. **Colar mensagem / Foto da credencial** (só novo) — `events/PasteMessagePanel.jsx`:
   - **Colar mensagem do WhatsApp**: caixa "MENSAGEM DO WHATSAPP" (exemplo: "Show dia 25/10, chegada 16h, das 21h às 23h, Allianz Parque - São Paulo/SP, cachê R$ 900"), botões **Colar**, **Preencher** (leitor local `lib/jobMessageParser.js`, sem IA) e **Ler com IA** (Edge Function `analyze-job`, `mode: 'text'`).
   - **Foto da credencial** ("A IA lê e preenche"): abre a câmera traseira (`capture="environment"`), manda a imagem para `analyze-job` (`mode: 'image'`). "Lendo a credencial com a IA…".
   - Resultado: "Preenchido pela mensagem/credencial: data, horário, local…", aviso se o cliente citado não está na lista, "Confira antes de salvar. A mensagem inteira ficou em Observações", botão **Desfazer**.
   - Importante: isto é **ler a credencial para preencher o formulário**. A decisão do Guih de "**Mostrar credencial**" (guardar 1 foto por trabalho, fundo branco, faixa da cor da área, IA só ao tocar "Preencher com IA") **ainda não existe no código** (busca por "Mostrar credencial"/"Preencher com IA" não acha nada).
3. **Cliente / contratante**: pílulas dos clientes recentes + `ClientCombobox` ("Digite o nome para buscar ou criar…", cria Empresa/Pessoa ali mesmo via `ClientQuickCreateDialog`; "Usar cadastro compartilhado" do catálogo). Mostra histórico do cliente (último cachê, média dos 3 últimos, botão "Usar"). **Cliente é obrigatório** ("Preencha cliente e data inicial.").
4. **Nome do evento** (opcional; padrão = nome do cliente).
5. **Faixa de dias** (`EventForm.jsx:667-700`): 14 dias em botões, setas de "duas semanas antes/depois"; toque escolhe início, segundo toque o fim. Também há campos **Data inicial / Data final**.
6. **Dia ocupado no Google** (`GoogleBusyWarning`) quando a opção está ligada no Perfil.
7. **Horário inicial / final**.
8. **Local** (`events/EventLocationSection.jsx`, opcional): endereço/venue/cidade com sugestões e botão de GPS.
9. **Função neste trabalho** (só se o Perfil tem 2+ funções): pílulas; trocar a função preenche o cachê dela.
10. **Cachê por diária** (texto com teclado decimal, `parseBRL`) e **Alimentação** (Cliente reembolsa / Cliente paga no local / Por minha conta).
11. **Mais detalhes** (recolhido; abre sozinho ao editar com algo preenchido): **Modelo de pagamento** (Horas Extras / Meio Cache e Dobra), **Registro das horas** (Ficha completa / Só entrada e saída — só para este trabalho), **Vencimento do pagamento**, **Nº nota fiscal** e **Emissão da NF**, **Observações**, **Repetir este evento** ("Mais N vezes, a cada semana/mês… Cria N+1 shows no total · mesmo cliente e cachê"), **Salvar como modelo**.
12. **Rodapé fixo:** "VAI RENDER" (só depois de escolher dias; número sobe animado; "N dias × R$ X") · botão X (cancelar) · **SALVAR**.

Ao salvar: novo trabalho nasce `status: 'pending'`, `payment_status: 'pending'` (`EventForm.jsx:469-470`) — **não há campo de status no formulário**; confirmar é outro botão. Toasts: "Evento criado · Já está na sua agenda." / "N eventos criados" / "Evento atualizado".

---

## 5. Janela do trabalho — `EventDetailModal` (`src/components/calendar/EventDetailModal.jsx`, 2067 linhas)

Única janela de detalhe do app (a antiga `reports/EventDetailModal` não existe mais). Abre de: Início, Agenda, Dinheiro, Metas, Ficha do cliente, Sininho, Busca (`/calendar?event=ID`). No celular é uma gaveta de baixo com **puxador** (arrastar para baixo fecha).

### 5.1 Cabeçalho
Faixa amarela "credencial": data curta (ou "INÍCIO → FIM"), título grande, empresa, selo de status e selo "Pago".

### 5.2 Barra do ciclo (`LifecycleBar`, `:98-151`)
4 passos tocáveis: **Agendado** (abre Editar) → **Realizado** (grava `status: 'completed'`) → **Horas** (abre o lançamento no primeiro dia que falta) → **Pago** (abre Confirmar recebimento; se já pago, vai para a aba Dinheiro).

### 5.3 Abas: **Resumo · Horas (N) · Dinheiro (●)**
O "●" aparece quando há NF anexada. A aba inicial pode vir de fora (`initialTab`, ex.: `'trabalho'` pela faixa "Horas não lançadas").

**Resumo** (`:1278-1376`)
- Cartão de próximos passos (só se status `completed`/`archived`): "Evento fechado!" quando horas + pagamento ok, ou checklist com **12h auto** / **Manual** para horas e **Pago** / cobrança, e atalho "Fechamento, NF-e & PDF com PIX".
- **Informações do Evento** (data ou início/fim, descrição).
- **Local do evento** (editar endereço, GPS; "Salvar local" aparece quando muda).
- **Observações** (`InlineNotes`, toque para editar).
- **Checklist de palco** (`EventChecklist`: modelos por área — Som, Iluminação, Vídeo/LED, Foto, DJ, Produção, Kit Básico de Estrada — e itens livres).
- **Equipamento** (`EquipmentChecklist`): abas "Ida · levar" / "Volta · voltou", "Usar meu kit" (kit do Perfil), "Falta voltar: …" depois do show.
- **Avaliação do cliente** (`ClientRatingSection`: estrelas + observação).

**Horas** (`:1377-1746`)
- **Relatório de horas para o cliente** (PDF sem nenhum valor) — só quando já há horas.
- **Financeiro**: cachê contratado; com horas: Horas, Extras, **Total a receber**; sem horas: "Valor estimado (cachê × duração)"; com despesas: Receita, Despesas, Lucro, Margem; vencimento em aberto com alerta.
- **Cronômetro** (status pendente/agendado/confirmado/em andamento): Iniciar/Parar → aciona o `FloatingTimer`.
- **Dias do evento**: um botão por dia — amarelo com horas ("12h est." se foi 12 h automática), rosa "faltou" (passado sem horas), contorno "hoje", cinza futuro (bloqueado). Legendas explicam as cores.
- **Horas trabalhadas**: lista com data, escolha do dia (Meio cachê / Cachê cheio / Dobra + "Xh extra"), cachê do dia, R$/h, Entrada/Saída/Horas, **Editar**, lixeira ("Excluir registro de horas?"). Botão **Registrar** só se hoje está dentro do trabalho. Vazio: "Nenhum registro de trabalho ainda."
- **Despesas** (recolhível): total, "A reembolsar", lista com categoria, data, "reembolsável", "deslocamento de ida, antes do evento", "cliente pagou na hora", "eu pago", "reembolsado"; **Adicionar** abre `ExpenseForm` já ligado.

**Dinheiro** (`:1747-1963`)
- Cartão **Valor total no Fechamento** (dias, horas, reembolsos, "✓ PIX no PDF" / "⚠ Sem PIX no PDF", "Faltam horas em N dias…" com botão para lançar).
- **Nota Fiscal Eletrônica** (`shared/NFeAttachment.jsx`): número e data, **Anexar PDF da NF-e** → IA (`analyze-nfe`) confere número, empresa, CNPJ, competência, serviço e valor; avisos "O CNPJ da nota é de outra empresa", "Usar valor da nota / Manter valor do app", "É a mesma empresa — guardar o CNPJ da nota"; baixar, re-analisar, remover; atalho para o portal NFS-e.
- **Dados de Pagamento (PIX no PDF)**: mostra a chave, **Copiar PIX Copia e Cola**, **Enviar PIX** (WhatsApp, se o cliente tem telefone), "Alterar chave"; sem chave: cadastro rápido com detecção do tipo.
- **Documentos e Fechamento**: Baixar fechamento em PDF · Relatório só de horas (sem valores) · **Enviar PDF + PIX no WhatsApp** · **Copiar link do fechamento (para a produtora)** (gera o link `/fechamento?t=`) · Recibo de Pagamento (se pago) · Orçamento em PDF e Contrato de Serviços (se ainda não realizado) · Portal NFS-e Nacional.

### 5.4 Rodapé
- **Botão principal muda com o status** (`:989-1033`): pendente → **Confirmar**; agendado/confirmado **e hoje dentro do trabalho** → **Registrar Horas**; `completed`/`archived` não pago → **Confirmar Recebimento**; `completed` pago → **PDF Fechamento**; qualquer outro caso → **Editar**.
- Botão de timer (ícone).
- Menu **…**: Editar evento · Duplicar · Ver cliente · Enviar proposta (texto) · Orçamento em PDF · Cobrar via WhatsApp · Enviar relatório (as duas últimas só com telefone) · **Excluir evento**.

Modais internos: `DailyWorkModal`, `ExpenseForm`, `PaymentConfirmModal`, `ConfirmDialog`.

---

## 6. Confirmar recebimento — `PaymentConfirmModal` (`src/components/reports/PaymentConfirmModal.jsx`)
Abre por: Pago (ciclo), Confirmar Recebimento, "Marcar pago"/"Recebi" na Agenda, Início e Dinheiro.
- Mostra o evento, campo de **valor real recebido** (com atalhos **Valor da nota** e **Valor do app**), **Forma de recebimento** (PIX, Dinheiro, Transferência, Cartão, Cheque — só se a coluna existir no banco), **Data do Recebimento** ("Escolha o dia do depósito, mesmo que esteja registrando depois." + "Recebi hoje").
- **Trava de horas:** se faltam horas, bloqueia com "Faltam horas neste evento. Lance as horas ou marque 'cobrar assim mesmo'." (regra "aprovar recebimento exige horas").
- Grava `paid_amount`, `paid_date`, `payment_status: 'paid'` (`buildMarkPaidUpdate`). "Pagamento confirmado com sucesso!".
- **Desmarcar pago** é direto, sem janela (`useStatusToggle.togglePayment`).

---

## 7. Fechamento público `/fechamento?t=TOKEN` (`src/pages/PublicClosingPage.jsx`)
Para o **cliente/produtora**, sem login. Lê pelo RPC `ver_link_fechamento`; o link é criado com `criar_link_fechamento` e vale **30 dias** (`lib/closingShareLink.js:121`).
- "FECHAMENTO DE SERVIÇO", selo PAGO quando pago ("Recebido em dd/mm").
- PARA (cliente), período, dias, **TOTAL**, "Vencimento combinado".
- **PAGAR COM PIX**: QR Code, chave (tipo correto, celular com +55), **Copiar chave**, **Copiar código PIX (valor já preenchido)**. Se o navegador do WhatsApp bloquear o copiar, mostra o código para tocar e segurar.
- **"Já paguei · avisar NOME"** → RPC `avisar_pagamento_fechamento` → "AVISO ENVIADO ✓". (Como o aviso chega ao profissional: a confirmar.)
- Nota fiscal ("Nº …" + "abrir" ou "não anexada") e botão de baixar o PDF.
- Link inválido/vencido: "Este link de fechamento é inválido, venceu ou foi cancelado. Peça um novo link ou o PDF diretamente ao profissional."

---

## 8. Horas: CHEGUEI / SAÍ e o lançamento manual

### 8.1 CHEGUEI / BATER SAÍDA (`src/components/home/ModoPalcoActions.jsx`)
Aparece no Início só para o trabalho de **hoje** (principal e "TAMBÉM HOJE"). Um botão gigante por vez:
1. **CHEGUEI** (amarelo, 64 px): cria `daily_work` com `work_date = hoje`, `entry_time = agora`, `status: 'pending'`. Toast "Entrada registrada às HH:MM" ou, sem sinal, "Entrada às HH:MM guardada — sobe quando o sinal voltar".
2. Contador **"4 h 12 min 33s · Em cena desde 16:00"**; passou de 12 h fica rosa: "Passou de 12 h · conta hora extra".
3. **BATER SAÍDA** (rosa): calcula pelo `computeWorkDay` (`lib/workDay.js`) com a escolha padrão do dia (`defaultDayChoice`), grava saída, horas, extras, `daily_cache`, `regime`, `hora_extra`, `origem: 'lancada'`. Toast "Saída às 04:12 · 12h · R$ 900".
4. "TURNO ENCERRADO — BOM SHOW!".
Usa `useDailyWork` **offline** (`lib/offline/useOfflineDailyWork.js`). Não pergunta meia/dobra na hora: a escolha é ajustada depois no lançamento.

### 8.2 `DailyWorkModal` (`src/components/calendar/DailyWorkModal.jsx`) — "Registrar horas" / "Editar horas"
- **Data do trabalho** (limitada aos dias do trabalho; aviso em português se fora).
- Faixa "Timer ativo: … · **Usar tempo**" quando há cronômetro deste trabalho.
- Modo **Só entrada e saída** (`PontoFields`: ENTRADA / SAÍDA) ou **Ficha completa** (Entrada/Saída + atalhos **8h / 10h / 12h**).
- **Cachê deste dia** (`hours/DayChoicePicker.jsx`): ½ Meio cachê · 1 Cachê cheio · 2 Dobra ("automático pelas horas · toque para mudar") + chave "contar hora extra" ("Acima de 12 h, cada hora vale cachê ÷ 12").
- Entrada = saída: caixa "terminou no dia seguinte (24 h)?".
- Resumo Horas / Extras / Cachê, **Alimentação do dia (cliente reembolsa)**, **Observações**.

### 8.3 `EventHoursSheet` (`src/components/mobile/EventHoursSheet.jsx`)
Versão gaveta do celular (vem do menu de ações): mesma regra e campos, mais **Foto do Dia** (imagem até 5 MB) e excluir registro.

### 8.4 12 h automáticas
Botão "12h automáticas" no menu do celular e "12h auto" no cartão de próximos passos. Preenche só os dias sem registro; dias assim aparecem como "12h est." (âmbar).

### 8.5 Cronômetro (`FloatingTimer` + `lib/timerStore`)
Iniciar na janela do trabalho; o relógio flutua em todas as telas ("NOME · em andamento"); "PARAR TIMER?" mostra o tempo → horas e grava ("Horas registradas!").

---

## 9. Pendências `/pendencias` (`src/pages/Pendencias.jsx` + `lib/pendencias.js`)
"Deixe tudo em dia / **Pendências**", botão **Voltar**. Só aparecem as abas que têm item (`?grupo=` escolhe):
| Aba | O que lista | Ação |
|---|---|---|
| **Recebi?** | trabalhos feitos e não pagos | valor previsto já preenchido, data sugerida (fim + 10 dias "estimada" para antigos, hoje para recentes), "Mesma data" para todos, **deslizar para a direita = Recebi ✓**, botão fixo "Já recebi (N) · R$ X" com confete |
| **Falta o valor** | pagos sem valor / sem valor do trabalho | digitar "Quanto entrou" / "Valor do trabalho", "Salvar valores" |
| **Horas** | dias passados sem horas (**janela 45 dias**) | "Faltam: dd/mm…", "Lançar 12 h"; tocar abre o trabalho |
| **Saída** | entrou e não saiu | "Entrada às 16:00 de dd/mm · 14 h sem saída", hora da saída ou **Saída agora** |
Vazio: "Em dia" + a frase de cada grupo ("Tudo recebido." etc.).
**Divergência:** o `lib/pendencias.js` ainda calcula `naoRealizados` e `semNota`, e o RELATÓRIO de 08/11 fala em 6 grupos; a tela atual mostra **só 4** (pedido do Guih: "informação em excesso").

---

## 10. Dinheiro `/reports` (`src/pages/Reports.jsx` + `components/reports/AllAccessDinheiro.jsx`)
Cabeçalho "CADA VALOR TEM UMA ORIGEM / **DINHEIRO** / Toque nas caixas para abrir a composição." + **‹ mês ›**. Botões: **Pendências · N →** (rosa), **Exportar PDF** (relatório financeiro do mês; pede para mostrar valores), "Dados que precisam de conferência" (vai para Conferência).

**8 abas** (`AllAccessDinheiro.jsx:12`; `?aba=mes|receber|calendario` ou o nome interno):
1. **Mês** — `FinanceMonthHero` (recebido × mês anterior, faturamento, a receber, despesas, histórico), "DE ONDE VEIO" (Ver pagamentos), "O QUE EXPLICA O MÊS", "Eventos encerrados".
2. **Empresas · A receber** — "EMPRESAS EM FOCO": busca, indicador (A receber · todos os meses / Recebido no mês / Faturamento do mês / Despesas vinculadas), barra por empresa; cada empresa abre valores, eventos, **Recebi** e **Cobrar** (WhatsApp).
3. **Calendário** — "CADA DIA CONTA": dias do mês pelo trabalho ou pelo depósito.
4. **Comparações** — "UM MÊS EXPLICA O OUTRO": chips, duelo lado a lado, contribuição das empresas.
5. **Próximos meses** — previsão pelos trabalhos agendados.
6. **Conferência** — "CONFIANÇA EM CADA NÚMERO": Datas estimadas, Valor recebido não informado, Valores de cadastro antigo, Diferenças para o cálculo, Pendências a partir do dia 10; legenda "FONTES QUE NÃO SE CONFUNDEM".
7. **Fiscal** — anel do MEI (recebido no ano × limite), DAS dia 20, `NfTracker` (notas: "Sem nota", "Verificada pela IA"), `IRSummary` ("PARA O CONTADOR / IMPOSTO DE RENDA": receita bruta, despesas, lucro, shows pagos, despesas por categoria, mês a mês, compartilhar).
8. **Análise** — encerrados no mês, "Feitos e não pagos", **Por função** (se 2+ funções), `HoursReviewList` ("CONFERIR HORAS").
Toda caixa abre uma "composição" (painel lateral com os registros e "Abrir evento completo ↗").
Erro sem cache: "Não deu para carregar o Dinheiro". Offline: dados do cache.
**Observação:** linguagem bem técnica ("composição", "origem da data", "recorte") — destoa do resto do app.

---

## 11. Despesas `/expenses` (`src/pages/Expenses.jsx` + `components/expenses/AllAccessDespesas.jsx`)
- "DESPESAS" + **‹ mês ›** + total do mês.
- Dois botões grandes: **Fotografar recibo** (`ReceiptAnalyzer`, "Digitalizar Recibo", IA `analyze-receipt` lê local, valor, data, itens, forma de pagamento → abre o form preenchido) e **Digitar**.
- Três caixas-filtro: **CLIENTE TE DEVE** (reembolsáveis), **SEU CUSTO**, **CLIENTE PAGOU**.
- Faixa "N despesas a reembolsar estão sem comprovante. Toque para ver."
- **ÚLTIMOS 6 MESES** (barras tocáveis), **PRA ONDE FOI** (por categoria).
- Lista **por trabalho** (cabeçalho do trabalho → `/calendar?event=`), filtros Todas / A reembolsar / Sem comprovante / Meu custo / Cliente pagou; selo "SEM RECIBO"; **deslizar para a esquerda = Excluir**.
- Vazio: "Nenhuma despesa · Toque em 'Fotografar recibo' ou 'Digitar' para lançar um gasto."

**`ExpenseForm`** (`expenses/ExpenseForm.jsx`): Título, Valor, Data, Categoria (Transporte, Alimentação, Equipamento, Hospedagem, Combustível, Manutenção, **Quilometragem (km)** — km × valor/km, Outros; quando a IA não tem certeza: "Que tipo de gasto foi?"), Forma de pagamento, Evento (opcional), **Quem paga** (Cliente reembolsa / Cliente paga na hora / Eu pago), "Já recebi o reembolso", Comprovante (anexado vai no Fechamento), "Lido do recibo (confira antes de salvar)", Descrição, Notas, excluir.

---

## 12. Roadie (assistente)

### 12.1 Botão flutuante `RoadieDock` (`src/components/roadie/RoadieDock.jsx`)
Em todas as telas, menos `/roadie`. Bolinha com o avatar e contador rosa de urgentes (prioridade ≤ 2). Abre uma gaveta com cartões de `lib/roadie/engine.js`: **Registre sua saída**, **Hoje: …**, **Faltam horas em …**, **Cliente ainda não pagou** (botão monta a cobrança no WhatsApp), **N trabalhos sem valor**, **Cachê abaixo da sua média**, **Cliente sumiu**, **Próximos 7 dias livres**, **O mês passado fechou**. Ordem muda conforme a tela (agenda/dinheiro/início). "Dispensar hoje" guarda no aparelho. Campo "Pergunte: quem me deve? quanto ganhei em outubro?" → `/roadie?q=…`. **Nada é gravado aqui.**

### 12.2 Tela `/roadie` (`src/pages/AI_Mentor.jsx`)
"Roadie — cuida dos seus bastidores · trabalhos, clientes e dinheiro". Histórico (gaveta), **Nova**, botão de **ler em voz alta**. Vazio: "Olá, NOME! / Pergunte ao Roadie" + dica por categoria + atalhos: Quem me deve? · Como foi meu mês? · O que falta eu resolver? · Qual cliente paga mais rápido? · Quanto cobrar no próximo trabalho? · Quanto falta para a meta?. Campo "Pergunte qualquer coisa…", **microfone** (se o navegador suporta). Respostas da Edge Function `ai-chat`; links `/acao/baixa|horas|saida|cobrar|novo` viram `RoadieActionCard` que só grava no **Confirmar**. Histórico só no aparelho (`lib/mentorHistory.js`, localStorage).

---

## 13. Clientes `/clients` (`src/pages/Clients.jsx`)
"QUEM TE CONTRATA / **CLIENTES**" + **+ Novo**. Busca "Buscar cliente ou contato..." (sem acento; telefone só com 3+ dígitos). Filtros Todos · Ativos · Inativos · Rascunhos · Empresas · Pessoas. Em "Todos": painel de **clientes inativos** (`InactiveClientsPanel`, com WhatsApp para reativar). Cartão: cor/logo da empresa, iniciais, "Contato · N shows", "Em 2026 R$ X", "falta R$ Y" ou "nada a receber"; menu **…** Editar / Excluir. Vazio: "Nenhum cliente cadastrado" + "Adicionar Primeiro Cliente".

**`ClientForm`** (`clients/ClientForm.jsx`): Empresa | Pessoa; busca de empresa em 3 abas (`CompanySearchInput`: Pesquisar / CNPJ / NF-e XML) que preenche razão social, CNPJ; "Nome jurídico na NF"; E-mail; Telefone; **Modelo de Pagamento Padrão** (Padrão do Sistema / Horas Extras / Meio Cachê & Dobra); Cachê diário padrão; Alimentação (+ valor por dia); "Permitir Meio Cachê + Dobra no mesmo dia"; Logo; Portal de NF-e; Observações.

---

## 14. Ficha do cliente `/client-detail?id=` (`src/pages/ClientDetail.jsx`)
‹ Clientes · **Editar** · **Excluir**. Cabeçalho com iniciais, contato e selo "R$ X PENDENTE" ou "PAGA EM DIA". Botões **WhatsApp** (se deve, já monta a cobrança), **Ligar**, **Novo job** (abre `EventForm` com o cliente). Números: JÁ TE PAGOU · COSTUMA PAGAR EM (dias depois do show) · CACHÊ COMBINADO (por diária) · ALIMENTAÇÃO. **HISTÓRICO DE SHOWS (N)** (ponto cinza = pago, amarelo = confirmado, rosa = a receber; toque abre a janela). **Anotações** editáveis. Não encontrado: "Cliente não encontrado" + "Voltar para Clientes".

---

## 15. Metas `/goals` (`src/pages/Goals.jsx`)
"Sua carreira na estrada / **Metas**". 4 abas:
- **Metas**: "Progresso do Mês" com 3 círculos (Recebido, Diárias, A Receber); edição de **Diárias/mês** e **Meta R$ / mês**; "Clientes ativos — quem te contratou neste mês" (→ Clientes); mensagens "Meta de diárias batida!" etc.; compartilhar resumo; **Próximos Shows**; gráfico **Últimos 12 meses** com linha da META ("Toque num mês para ver o valor"); "Previsto no ano".
- **Nível**: Staff (0) → Backstage (5) → All Access (20) → Headliner (50) → Lenda (100 shows feitos, regra `isDoneEvent`).
- **Conquistas**: Primeira Diária, 5 Shows, Em Chamas (20), Pro do Palco (50), Meta Financeira, Agenda Cheia; janela "Conquista desbloqueada!" e comemoração (auto-fecha 4 s).
- **MEI** (`goals/MeiDashboard.jsx`): DAS mensal, faturado × limite, margem, projeção, níveis Normal/Alerta/Atenção/Crítico, link para Dinheiro › Fiscal.

---

## 16. Mapa `/mapa` (`src/pages/Mapa.jsx`)
"Onde você já trabalhou / **Minha turnê**" (a decisão fala em "Minha estrada" — o texto ainda não mudou). Números SHOWS · CIDADES · ESTADOS (só shows já feitos, `isDoneEvent`). Mapa do Brasil (`reports/BrazilVisitedMap.jsx`, 762 linhas, tocável). **Cidade por cidade**: cidade/UF, nº de shows, "GANHOU AQUI" (só pagos), últimos 3 shows. Depende de `location_city`/`location_state` preenchidos.

---

## 17. Perfil `/profile` (`src/pages/ProfileSimple.jsx`)
Ordem real:
1. "**Perfil**" + ícone de ajuda (→ `/help`); foto (`ProfilePhotoPicker`: câmera/galeria/remover); SHOWS · CIDADES · ANOS NA ESTRADA.
2. Faixa grande **"Avisos desligados"** quando o push está desligado (`PushNotificationSettings variant="banner"`).
3. **Minhas funções e cachês**: Função principal, cachê por diária ("Já vem preenchido quando você cria um trabalho novo"), Outras funções com cachê próprio, Especialidades.
4. Seções recolhíveis (`Fold`, com resumo no título): **Como você registra o trabalho** (Ficha completa / Só entrada e saída) · **Meu kit de equipamento** (`KitEditor`, grava na hora) · **Meus dados** (nome, telefone, cidade, estado, anos na estrada, e-mail da conta) · **Recebimento e fechamento** (tipo + chave PIX, CPF/CNPJ do MEI, subtítulo no PDF) · **Minha meta do mês** (diárias e faturamento; "Diária = dia trabalhado (dois clientes no mesmo dia contam um)").
5. Barra **SALVAR ALTERAÇÕES** presa acima do menu, só quando algo mudou (valor inválido tipo "8oo" avisa e não salva).
6. **Modelos de trabalho** (`EventTemplatesManager`), **Avisos no celular** (`PushNotificationSettings`: ativar, tipos Shows/Pagamentos/Metas, testes), **Google Agenda** (`GoogleCalendarSync`: conectar, enviar trabalhos + agenda que recebe, trazer shows + agenda + palavras, avisar dia ocupado, sincronizar agora, limpar duplicatas, desconectar).
7. **Ajuda e suporte**: Abrir manual do app · Rever tour do app (volta ao Início e inicia) · Enviar feedback (`FeedbackModal`) · Inbox de feedback e Catálogo de empresas (só dono).
8. **Conta**: Mostrar valores (olho; esconde R$ no app todo), Privacidade e termos, Exportar dados (`createBackup`: cadastros, sem anexos nem restauração; formato do arquivo a confirmar), **Sair da conta** (confirma; apaga dados offline do aparelho), **Excluir minha conta** (`DeleteAccountDialog`, exige digitar "EXCLUIR").
9. `InstallPwaCard` "Instalar como app" e **Verificar atualização**.

---

## 18. Busca global (`src/components/layout/GlobalSearch.jsx`)
Abre pela lupa ou Ctrl/Cmd+K. "Buscar eventos, clientes, locais…"; "Digite ao menos 2 caracteres"; "Nenhum resultado para …". Evento → `/calendar?event=ID` (fecha e espera 220 ms); cliente → `/client-detail?id=`. Não busca despesas nem páginas.

## 19. Central de avisos — sininho (`src/components/notifications/NotificationCenter.jsx` + `lib/notificationRules.js`)
Menu suspenso "AVISOS" com **Limpar tudo**. Tipos: Hoje em cena, Show amanhã, Pagamento pendente/vencido (com "Cobrar via WhatsApp"), Registre sua saída (urgente), Registre as horas, Meta quase lá!. Dispensar some por 3 dias (localStorage). Tocar abre a janela do trabalho (dá para editar/excluir dali) ou a URL do aviso. Vazio: "TUDO CERTO POR AQUI / Sem avisos no momento". Push no celular (servidor) abre `/`, `/goals`, `/pendencias?grupo=…` ou `/calendar?event=ID`.

## 20. Tour (`AppTour` + `lib/appTourSteps.js`)
Passos: Bem-vindo · Seu cockpit · Meta mensal · Novo trabalho (➕) · Menu inferior · Agenda · Mapa interativo (só se o mapa estiver na tela) · Dinheiro · Notificações e perfil · Pronto para o palco. Variante "map" com 3 passos. **Textos desatualizados**: fala em "Mentor" (hoje Roadie), não cita Pendências, e o passo Dinheiro ainda fala do "mapa do Brasil" que mudou para `/mapa`.

---

## 21. Entrada no app

- **Login** (`LoginNew.jsx`): "ALL ACCESS · ÁREA RESTRITA / PRO / Agenda, horas e cachê de quem vive na estrada." E-mail + senha, botões sociais (Google), "Esqueci a senha" → painel "PERDEU A CREDENCIAL?" → "LINK ENVIADO ✓". Erros: "E-MAIL OU SENHA INCORRETOS" (com dica do Google), "E-MAIL NÃO CONFIRMADO". Link para cadastro.
- **Cadastro** (`SignupNew.jsx`): "NOVA CREDENCIAL / CRIAR CONTA / CREW · 2026", e-mail, senha (mín. 6), termos e privacidade; depois "CONFIRME SEU E-MAIL ✓" + reenviar.
- **Callback** (`AuthCallback.jsx`): "CONECTANDO SUA CONTA..." ou "NÃO FOI POSSÍVEL ENTRAR"; link de senha vai para `/reset-password`.
- **Nova senha** (`ResetPassword.jsx`): "NOVA SENHA", confirmar; link vencido → "LINK VENCIDO" + "Pedir novo link" (`/login?esqueci=1`).
- **Onboarding** (`Onboarding.jsx`, 5 passos, "Vamos conhecer você melhor"): 1) nome, telefone, cidade, estado · 2) "Qual é sua área?" · 3) "Suas especialidades" · 4) anos de experiência, **Valor por diária**, **Meta de diárias/mês**, **Meta de faturamento/mês** · 5) revisão "Confira seus dados e toque em Entrar para salvar". Termina no Início, onde o tour abre sozinho. **Não cria o primeiro trabalho nem o primeiro cliente.**

## 22. Telas do dono e de apoio
- **Manual** `/help` (`AppHelp.jsx` + `lib/userManualContent.js`): seções Primeiros passos, Home, Agenda, Clientes, Despesas, Relatórios, Metas, **IA Mentor**, Perfil, Offline e notificações, Atalhos e gestos, Segurança; cada uma com link para a tela; "Prefere um tour visual?". Desatualizado (nomes antigos; sem Pendências, Mapa, Roadie).
- **Inbox de Feedback** `/admin/feedbacks`: filtros Todos/Novos/Em análise/Resolvidos, status e notas internas.
- **Catálogo de empresas** `/admin/empresas`: abas Sugestões (aprovar mudanças com origem Receita/nota/usuário), Completar (buscar na Receita só o que falta), Histórico.
- **Privacidade / Termos**: texto estático.

---

## 23. O que funciona sem internet (resumo confirmado no código)
- **Leitura:** quase tudo que já foi aberto, via cache do Workbox (`vite.config.js`: Supabase `NetworkFirst`, 8 s, 200 entradas, 7 dias; login e links assinados de arquivo ficam fora) + cache de perfil (`ProfileOfflineProvider`). Telas mostram dados em cache e só bloqueiam se não há nada guardado.
- **Gravação com fila:** só **horas** — `lib/offline/useOfflineDailyWork.js`, usado por CHEGUEI/SAÍDA, `DailyWorkModal`, `EventHoursSheet` e ações do Roadie. Sobe sozinho ao reconectar.
- **Sem fila:** criar/editar trabalho, cliente, despesa, recebimento. `useOfflineEvents/Clients/Expenses.js` existem em `lib/offline/` mas **nenhuma tela importa** (a confirmar se é intencional). Docs antigos (S181–S183) dizem "fila CRUD" — hoje vale só para horas.
- IA (colar com IA, credencial, recibo, NF-e, Roadie), Google Agenda e PDFs que dependem do servidor precisam de internet. "Sair" funciona offline (encerra só no aparelho).

---

## 24. Mapa de navegação — caminho mais curto por tarefa

| Tarefa do dia a dia | Caminho mais curto | Toques |
|---|---|---|
| Cadastrar trabalho novo | **➕** → (Colar mensagem ou Foto da credencial) → cliente → dias → SALVAR | 1 + form |
| Trabalho a partir de uma data | Agenda → tocar no dia → "Marcar evento" | 2 + form |
| Chegar no show | Início → **CHEGUEI** | 1 |
| Sair do show (madrugada) | Início → **BATER SAÍDA** | 1 |
| Esqueci de bater saída | faixa rosa do Início → aba Saída → "Saída agora" ou horário | 2–3 |
| Lançar horas de dia passado | faixa rosa → Horas → "Lançar 12 h" **ou** Agenda → dia → Horas | 2–3 |
| Escolher meia/dobra/extra | janela do trabalho → Horas → dia → Cachê deste dia | 3–4 |
| Registrar despesa no show | Agenda → dia → **Despesa** (já ligada) / Mais › Despesas › Fotografar recibo | 3 |
| Confirmar que recebeu | faixa rosa → Recebi? → deslizar à direita (ou "Já recebi (N)") | 2 |
| Cobrar um cliente | botão do Roadie → "X ainda não pagou" **ou** janela › … › Cobrar via WhatsApp | 2–3 |
| Mandar fechamento ao cliente | janela do trabalho → Dinheiro → Enviar PDF + PIX no WhatsApp / Copiar link | 3 |
| Ver quanto entrou no mês | Início (SOBROU NO BOLSO) | 0 |
| Ver quem deve | Início → A RECEBER → Empresas · A receber | 1 |
| Mandar dias livres | Agenda → … → Mandar dias livres no WhatsApp | 3 |
| Achar um trabalho antigo | lupa → digitar → tocar | 2 + texto |
| Ver nota fiscal / MEI | Dinheiro → aba Fiscal | 2 |
| Ajustar cachê padrão / PIX | avatar → Perfil → seção → SALVAR | 3+ |

---

## 25. Telas e peças candidatas a enxugar

**A. Lembretes repetidos em 6 lugares** (o mesmo "faltam horas/saída/receber" aparece em):
faixa "Horas não lançadas" do Início (3 dias) · faixa rosa Pendências (45 dias) · Escala do dia · LEMBRETES da Agenda (`AlertsPanel`, 14 dias) · sininho · cartões do `RoadieDock` · push. Sugestão: uma fonte (`lib/pendencias.js`) e no máximo 2 superfícies (faixa rosa + push). `HomeMonthSummary` e `AlertsPanel` são os primeiros candidatos a sair.
**Resolvido em 06/12/2026 (PR #47):** a regra é uma só (`buildPendencias().semHoras`); saiu a faixa do Início e a Agenda tem um cartão só. Continuam: faixa rosa, sininho, Roadie (sem repetir pendências), ponto rosa da grade e push das 8 h (conferir a janela do servidor).

**B. Agenda com 5 vistas** (Mês, Lista, Próximos, Semanal, Kanban) — decisão do Conselho #4 é 5→3. "Lista" aparece duas vezes (alternador e menu "…"). Kanban usa `status === 'completed'` (regra que quase nunca é marcada) e Semanal duplica a grade. Candidatas: Kanban e Semanal.

**C. Dinheiro com 8 abas** e vocabulário de auditoria ("composição", "origem da data", "recorte"). Calendário, Comparações e Conferência parecem pouco usados (a confirmar com uso real); Fiscal repete o MEI de Metas.

**D. MEI em dois lugares** (Metas › MEI e Dinheiro › Fiscal). Metas também repete Recebido/A receber do Início.

**E. Duas portas para Perfil** (avatar + Mais) e **duas para o Roadie** (botão flutuante + Mais).

**F. Janela do trabalho muito longa** (2067 linhas): Resumo tem Checklist de palco **e** Equipamento; Horas tem Financeiro, Cronômetro, Dias do evento, lista e Despesas; o PDF de horas aparece em duas abas; timer em dois lugares (rodapé e aba Horas).

**G. Peças sem uso** (nenhum `import` no `src`, conferido em 02/12): `home/AReceber`, `home/AlertasBastidao`, `home/ForecastWidget`, `home/QuickStats`, `home/FloatingActions`; `calendar/BackstageCalendarGrid`; `clients/ClientDetailModal`, `ClientInsightsModal`, `ClientInteractionLog`; `mobile/ClientActionSheet`; 19 de `reports/` (ExportManager, ClientDetailedTable, ActivityHeatmap, MonthlyTrend, TopClients, FinancialSummary, WeekdayBreakdown, ReportsChart, ExpenseAnalysis, ReceivablesAging, CacheEvolutionChart, CashflowForecast, ReportEventList, WorkAnalytics, SeasonalityChart, YearOverYear, CategoryBreakdown, SmartInsights, HoursOriginChart); `ai/QuickActions`, `ai/SmartSuggestions`; `auth/StageBackdrop`, `FloatingEquipment`, `SpotlightRays`; `design/NeonSectionFrame`, `NeonLevelBars`, `LightingBeams`; `brand/BackstageLogo`; `hooks/useMediaQuery`; 8 de `ui/` (checkbox, progress, table, calendar, sonner, tooltip, radio-group, slider); `lib/offline/useOffline{Events,Clients,Expenses}`.
`NotesSheet` está montado na Agenda mas **o menu do celular nunca chama `onOpenNotes`** — inalcançável.

**H. Texto e ajuda velhos:** tour e `/help` (Mentor, Relatórios, mapa no Dinheiro).

---

## Armadilhas conhecidas

1. **Status `completed` quase nunca é marcado.** Mesmo assim, a janela do trabalho só mostra "Confirmar Recebimento" e o cartão "Próximos passos" quando `status` é `completed/archived` (`EventDetailModal.jsx:1009-1040`); trabalho passado ainda "confirmado" cai no botão **Editar**. Kanban "A Receber" usa a mesma regra. Para "feito" use `isDoneEvent`.
2. **Três janelas diferentes para "faltam horas":** Início 3 dias (`homeSummary.js:56`), Agenda 14 dias (`AlertsPanel.jsx:227`), Pendências/push 45 dias (`pendencias.js:20`). Números não batem entre telas. **→ Resolvido em 06/12/2026 (PR #47): uma janela só, 45 dias.**
3. **Atalho do ícone "Novo evento"** no `manifest.json` usa `/calendar?action=new`, mas a Agenda só reage a `action=new-event` → abre a Agenda sem o formulário.
4. **`hardNavigate` não faz nada** se a URL atual já começa com o destino (`lib/hardNavigate.js:10`). Ex.: em `/calendar?event=1`, `hardNavigate('/calendar')` é ignorado.
5. **Não chamar `navigate`/`replaceState` para limpar a URL dentro da Agenda** (tela preta S157/S158 com `AnimatePresence`). A Agenda usa `processedEventIdRef`/`processedActionRef`; `useQueryAction` já limpa com `replace`.
6. **Gravar horas só pelo `useDailyWork`** (ou o offline); gravar `daily_work` direto sem `work_date` deu "Não foi possível registrar a entrada" (22/10).
7. **Dinheiro:** usar `lib/financeMetrics.js`; `parseBRL` e input texto com teclado decimal (nunca `type="number"`); dinheiro ausente testa com `??`, não `||`.
8. **Formulários:** preencher só ao abrir (`useSeedOnOpen`/`mergeFresh` de `lib/formSeed.js`), senão a recarga apaga o que a pessoa digitou (bug da baixa, 10/11).
9. **Join do catálogo se chama `catalog`**, nunca `company` (derrubou o Início em 30/11).
10. **Copiar** sempre com `lib/copyText.js` (navegador do WhatsApp não tem `navigator.clipboard`).
11. **Texto preto só sobre amarelo/claro** (menu "…" da Agenda, níveis de Metas e "X" da janela já sumiram por isso).
12. **Celular × computador:** tocar num trabalho abre coisas diferentes (gaveta de ações vs. janela). Testes precisam cobrir as duas larguras (corte em 768 px).
13. **Fila offline só para horas.** Criar trabalho no subsolo sem sinal falha.
14. Docs com peças que não existem mais: `DateInfoModal`, `RecurringEventActionModal`, `DayBottomSheet`, `StatDetailModal`, `reports/EventDetailModal` (AUDITORIA_PAGINAS e RELATÓRIO).
15. Pastas `docs/conselho/` e `.claude/CONSELHO.md` citadas no brief **não existiam** em 02/12 (só este diretório novo).
16. Mudanças de segurança não commitadas (ex.: regra de cache em `vite.config.js` "01/12/2026") — não mexer.

## Perguntas em aberto

1. Quais vistas da Agenda e abas do Dinheiro são usadas de verdade? Não há telemetria de navegação no código (a confirmar) — vale medir antes de cortar.
2. O botão principal da janela deveria seguir `isDoneEvent` em vez de `status === 'completed'`? (Muda o que o usuário vê depois do show.)
3. Qual janela de "faltam horas" vale para o produto: 3, 14 ou 45 dias?
4. Onde entra o "**Mostrar credencial**" (1 foto por trabalho, fundo branco, faixa da cor da área): na credencial amarela do Início, na janela do trabalho ou nos dois?
5. O primeiro dia guiado (Conselho #4) deve emendar o onboarding direto no ➕ Novo trabalho? Hoje o onboarding termina no Início vazio + tour, e a Agenda ainda manda "cadastre um cliente primeiro" mesmo com o cliente podendo ser criado dentro do formulário.
6. A fila offline deveria valer para criar trabalho e despesa (os hooks já existem, sem uso)?
7. "Já paguei · avisar" na página pública: o aviso chega como push, no sininho ou só muda o link? (RPC `avisar_pagamento_fechamento` — conferir o SQL.)
8. Remover de vez os 47 componentes (+3 hooks offline) sem uso listados em §25-G (alinha com "42 arquivos mortos" do Conselho #4)?
9. Renomear "Minha turnê" para "Minha estrada" no Mapa, como decidido?
