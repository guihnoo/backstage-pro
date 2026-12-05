# Ideias e pedidos do usuário — Backstage Pro

> Tudo que foi pedido e **ainda não está 100%** — ou precisa revalidação pós-deploy.  
> Atualize status: `⬜ Pendente` · `🔄 Em progresso` · `✅ Feito` · `🟡 Feito — precisa polish` · `❌ Cancelado`

**Fontes:** conversas Cursor/Claude, `RELATORIO_VIDA_APP.md`, `STRATEGIC_ANALYSIS_REPORT.md`

---

## UX / Premium (pedidos recorrentes)

| # | Ideia | Status | Onde / notas |
|---|-------|--------|--------------|
| 1 | App **premium** — sensação native PWA, animações Framer | 🔄 | Várias telas OK; polish contínuo |
| 2 | **Revisão página a página** com testes e correções scroll/modais | ✅ | Sessão 10 — auditoria completa, todas 🟢 |
| 3 | Cards/páginas/modais **sem rolagem** — corrigir todos | ✅ | Sessão 10 — todos os padrões validados |
| 4 | Gráficos financeiros animados no dashboard | ✅ | Sprint C1 — AreaChart + gradientes + AnimatePresence |
| 5 | Relógios dinâmicos / dados em tempo real na Home | ✅ | Cursor sessão 15 — `LiveClockBar`, `AnimatedStatValue`, `useLiveClock` |
| 6 | Modais CRM automatizados (fluxos inteligentes) | ✅ | S32: painel "Próximos Passos" em `EventDetailModal` — checklist horas+pagamento, "Evento fechado 🎉" quando tudo ok (`b9363ce`) |
| 7 | Celebração ao desbloquear badge (Goals) | ✅ | `BadgeCelebration` implementado — partículas + auto-close |

---

## Funcionalidades

| # | Ideia | Status | Onde / notas |
|---|-------|--------|--------------|
| 8 | Google Calendar OAuth + sync completo | 🟡 | v2 no ar (2026-10-21, `b3ee776`, ver #110); OAuth para todos depende de #24 |
| 9 | Local do evento (endereço + GPS check-in) | ✅ | EventLocationSection, Modo Palco |
| 10 | Mapa Brasil visitados (relatórios) | ✅ | BrazilVisitedMap — marcadores recalibrados S39 |
| 11 | Alertas agenda — check-in local hoje | ✅ | AlertsPanel |
| 12 | Busca inteligente empresas / CNPJ compartilhado | ✅ | migrations 020 + Edge Function + NF-e XML sessão 10 |
| 13 | Export PDF/CSV relatórios | ✅ | exportReport.js |
| 14 | OCR recibo despesas (ReceiptAnalyzer) | ✅ | Gemini Vision via Edge Function `analyze-receipt`; auto-preenche form |
| 15 | PWA offline refinado + sync estado | ✅ | S32 + S180 + **S181** (IDB + fila CRUD offline + sync auto); polish futuro: badge visual pending + conflitos |
| 16 | Push notifications | ✅ | VAPID keys + cron 8h/18h + service worker + UI Perfil; reativar no Perfil após próximo deploy |
| 17 | Code-split **seguro** (sem travar rotas) | ✅ | Cursor Sprint PERF-SPA-LAZY — bundle principal ~263 KB; todas as rotas lazy + Suspense ✅ |
| 18 | Dedupe eventos Google Calendar | ✅ | `googleEventDedupe` + unit tests + smoke E2E no Perfil |
| 19 | **Revisão geral de produto** — clareza + completude funcional; reduzir densidade de tela; números consistentes entre telas | 🔄 | `docs/PLANO_REVISAO_GERAL.md` — Trilha A: Home, Agenda e Clientes auditadas (2026-08-28); **números consistentes implementados em 2026-10-09** (`src/lib/financeMetrics.js`, ainda sem deploy); faltam auditar Relatórios, Metas, Despesas, Perfil e reduzir a densidade das telas |

---

## Estabilidade / processo (pedido atual)

| # | Ideia | Status | Onde / notas |
|---|-------|--------|--------------|
| 19 | **Registrar vida do app** (Cursor + Claude Code) | ✅ | Sessão 9–10: `CLAUDE.md`, RELATORIO, AUDITORIA, IDEIAS, AGENT_LOG |
| 20 | Não repetir bugs (lazy routes, scroll, OAuth) | 🔄 | Seção “Bugs conhecidos” em AUDITORIA |
| 21 | Check-in em itens prontos sem quebrar o que funciona | 🔄 | LOCKED em AGENTS.md |
| 22 | Testes E2E smoke em cada release | ✅ | 29 smoke tests — kanban, google-calendar-sync, goals-streak, admin-feedbacks, etc. |

---

## Segurança / ops

| # | Ideia | Status |
|---|-------|--------|
| 23 | Rotacionar GOOGLE_CLIENT_SECRET | ⬜ |
| 24 | OAuth app sair de modo Testing (GCP) | ⬜ Precisa de domínio próprio (Hostinger → Vercel, verificado no Search Console) + verificação dos escopos de agenda; roteiro em `RELATORIO_VIDA_APP.md` § Checklist OAuth |
| 25 | Nunca commitar `client_secret_*.json` | ✅ Regra documentada |

---

## Ideias novas (adicionar aqui quando o usuário pedir)

| # | Ideia | Data | Status |
|---|-------|------|--------|
| 26 | PDF de fechamento de evento (relatório final para cliente) | 2026-06-09 | ✅ `EventPDFDocument` + `@react-pdf/renderer` |
| 27 | Template de fechamento configurável no Perfil | 2026-06-09 | ✅ Campos: nome, subtítulo, PIX |
| 28 | Campo Razão Social separado do Nome Fantasia no cadastro | 2026-06-09 | ✅ `ClientForm` + `CompanySearchInput` |
| 29 | Importar dados de empresa via NF-e XML | 2026-06-09 | ✅ Parse local no browser, extrai dest/emit |
| 30 | Busca por CNPJ dedicada (sem pesquisa por nome) | 2026-06-09 | ✅ Aba CNPJ no `CompanySearchInput` |
| 31 | Goals: mostrar A Receber nos círculos de progresso | 2026-06-09 | ✅ 3° círculo âmbar |
| 32 | Expenses: agrupar despesas por mês | 2026-06-09 | ✅ `MonthGroup` com collapse animado |
| 33 | Criar empresa inline no EventForm com busca CNPJ | 2026-06-09 | ✅ `ClientQuickCreateDialog` + `ClientCombobox` |
| 34 | Diferenciar **Empresa** vs **Pessoa** no cadastro de clientes | 2026-06-10 | ✅ Migration `022_clients_type.sql` + toggle em `ClientForm`, `ClientCombobox`, `ClientDetailModal`, `ClientDetail.jsx`, `Clients.jsx`, `ClientQuickCreateDialog` |
| 35 | Busca de eventos na Agenda (título, cliente, local) | 2026-06-12 | ✅ `searchQuery` state + campo Search + lista de resultados cross-mês em `Calendar.jsx` |
| 36 | Vista em lista na Agenda (alternativa ao grid mensal) | 2026-06-12 | ✅ Toggle Grid/Lista + `listViewGroups` useMemo + render condicional em `Calendar.jsx` |
| 37 | Botão Duplicar evento no modal de detalhe | 2026-06-12 | ✅ `Copy` icon + `onDuplicate` prop em `EventDetailModal`; prefill inclui localização |
| 38 | Agendar show diretamente de um cliente | 2026-06-12 | ✅ Botão "Agendar Show" em `ClientDetailModal` + "Agendar Novo Show" em `ClientActionSheet`; Calendar lê `?client_id=` e pré-seleciona |
| 39 | Export ICS da Agenda (importar no Google/Apple Calendar) | 2026-06-12 | ✅ `exportCalendarIcs` em `exportReport.js`; botão ↓ ao lado do toggle Grid/Lista; exporta eventos filtrados |
| 40 | Próximos Shows por cliente em ClientDetail | 2026-06-12 | ✅ Seção indigo antes do Resumo Financeiro; lista até 4 eventos futuros com data, local, badge, valor |
| 41 | Marcar evento como Pago diretamente na lista do calendário | 2026-06-12 | ✅ Botão `BadgeCheck` inline na vista lista para eventos concluídos/confirmados não pagos |
| 42 | Período "Esta Semana" nos Relatórios | 2026-06-12 | ✅ `PERIOD_OPTIONS` + case `this_week` em `Reports.jsx` |
| 43 | Export ICS no ExportManager dos Relatórios | 2026-06-12 | ✅ Botão ICS azul em `ExportManager.jsx`; exporta eventos do período filtrado |
| 44 | Vista Semanal na Agenda (Week View) | 2026-06-12 | ✅ Toggle Grid/Semana/Lista; 7 colunas scroll-x mobile; banner hoje; cor do evento; horário; +N mais; resumo semanal |
| 45 | Vista "Próximos Shows" na Agenda | 2026-06-13 | ✅ Botão ⚡ — lista futuros agrupados (Hoje/Amanhã/Esta semana/…) com countdown, valor, indicador vencido/pago |
| 46 | Mapa de atividade anual (heatmap) em Relatórios | 2026-06-13 | ✅ Aba "Atividade" em Reports — grade 52×7 estilo GitHub; tooltip; legenda de escala |
| 47 | Avaliação de cliente por evento (1-5 estrelas) | 2026-06-13 | ✅ Migration 031; widget estrelas em EventDetailModal (concluídos); média em ClientDetail |
| 48 | Observações do evento visíveis no EventDetailModal | 2026-06-13 | ✅ Seção `observacoes_md` exibida quando preenchida |
| 49 | Rastreamento de NF em Relatórios (aba Fiscal) | 2026-06-13 | ✅ `NfTracker.jsx` — 5ª aba em Reports; pendentes âmbar / emitidas verde; badge com contagem |
| 50 | Gráfico de tendência mensal (12 meses) em Relatórios | 2026-06-13 | ✅ `MonthlyTrend.jsx` — barra por mês; linha de meta; verde/cyan/slate por status; aba Visão Geral |
| 51 | Compartilhar resumo mensal (WhatsApp / clipboard) | 2026-06-13 | ✅ Botão "Compartilhar" em ExportManager + "Compartilhar resultado" em Goals; Web Share API com fallback clipboard |
| 52 | Busca global (eventos + clientes) acessível de qualquer tela | 2026-06-13 | ✅ `GlobalSearch.jsx` — overlay full-screen, ícone 🔍 na TopBar; busca normalizada sem acentos |
| 53 | Resultado líquido por show (receita − despesas + margem %) | 2026-06-13 | ✅ Card "Resultado do Show" no EventDetailModal (Agenda e Relatórios); barra de margem colorida |
| 54 | Painel anual em Metas (barras mensais + projeção dezembro) | 2026-06-13 | ✅ `yearlyPanel` useMemo; 12 barras + pulse no mês atual; total do ano + projeção linear |
| 55 | Taxa horária (R$/hora) por show nos registros de trabalho | 2026-06-13 | ✅ `hourlyRate` em `totals` useMemo no EventDetailModal; header + por registro; aba "Trabalho" em Reports com `WorkAnalytics.jsx` |
| 56 | Previsão de Caixa — próximos 90 dias com eventos a receber | 2026-06-13 | ✅ `CashflowForecast.jsx` — KPIs 30/60/90 dias, agrupamento por mês, status colorido, barra proporcional; aba Visão Geral de Reports |
| 57 | Análise de receita por categoria de evento | 2026-06-13 | ✅ `CategoryBreakdown.jsx` — ranking por categoria com barra colorida, receita/show, R$/hora; grid ao lado do CashflowForecast |
| 58 | Aging de recebíveis — cobrar clientes inadimplentes via WhatsApp | 2026-06-13 | ✅ `ReceivablesAging.jsx` — buckets 0–90+ dias, colapsável, botão Cobrar com mensagem pronta; topo da Visão Geral de Reports |
| 59 | Score de confiabilidade de pagamento por cliente | 2026-06-13 | ✅ `paymentScore` (pct pagos/concluídos) em Clients.jsx (barra+badge no card) e ClientDetail.jsx (4ª coluna no Resumo Financeiro) |
| 60 | Resumo de IR — receita, despesas e lucro líquido anual para declaração | 2026-06-13 | ✅ `IRSummary.jsx` — KPIs 4 colunas, despesas por categoria, tabela mês a mês colapsável, seletor de ano, compartilhar; aba Fiscal de Reports |
| 61 | PIX "Copia e Cola" — gerar payload EMV e enviar via WhatsApp | 2026-06-13 | ✅ `pixPayload.js` (CRC16-CCITT); botão PIX no EventDetailModal; configuração de chave PIX no Perfil |
| 62 | Proposta Rápida via WhatsApp — enviar proposta técnica pré-evento | 2026-06-13 | ✅ `buildProposalMessage()` em `whatsapp.js`; `handleSendProposal` + botão Send (violet) no footer do EventDetailModal para status pending/scheduled/confirmed |
| 63 | Checklist de equipamentos por evento com templates por categoria | 2026-06-13 | ✅ `EventChecklist.jsx`; coluna `checklist_items` jsonb no DB; templates Áudio/Iluminação/DJ/Foto/Geral; check/uncheck/delete; barra de progresso; salva automático |
| 64 | Timer ao vivo para registro automático de horas durante o show | 2026-06-13 | ✅ `timerStore.js` + `FloatingTimer.jsx`; persiste em localStorage; pill flutuante global; botão no EventDetailModal; ao parar cria work record via `useDailyWork` |
| 65 | CRM: histórico de interações por cliente com follow-up e alertas | 2026-06-13 | ✅ `client_interactions` DB + `useClientInteractions` + `ClientInteractionLog.jsx` em ClientDetail; 5 tipos; alerta violet no AlertsPanel para follow-ups vencidos |
| 66 | Top Clientes por receita em Relatórios com ranking e score | 2026-06-13 | ✅ `TopClients.jsx`; ranking top-10; barra proporcional; medalhas; ticket médio; score de pagamento; navega para ClientDetail |
| 67 | Contrato de Serviços em PDF gerado direto do evento | 2026-06-14 | ✅ `ContractPDFDocument.jsx`; partes, evento, pagamento, 6 cláusulas, assinaturas; botão ScrollText (emerald) no footer do EventDetailModal para pre-show |
| 68 | Gráfico de sazonalidade de receita histórica por mês | 2026-06-14 | ✅ `SeasonalityChart.jsx`; Recharts BarChart Jan-Dez; intensidade de cor; KPIs Melhor Mês/+ Shows/Baixa Temporada; aba Atividade de Reports |
| 69 | Insights Inteligentes baseados em dados reais do usuário | 2026-06-14 | ✅ `SmartInsights.jsx`; 7 regras (inadimplência, agenda vazia, crescimento, concentração, melhor mês chegando, meta, taxa horária); topo da aba Visão Geral |
| 70 | Gerenciar Templates de Evento no Perfil (listar + excluir) | 2026-06-14 | ✅ `EventTemplatesManager.jsx`; collapsível; lista com cor, título, valor, modelo; delete com confirmação; hint de como criar |
| 71 | Recibo de Pagamento em PDF para eventos pagos | 2026-06-14 | ✅ `ReceiptPDFDocument.jsx`; declaração formal, detalhes do evento, carimbo PAGO, assinaturas; botão BadgeCheck (verde) no footer do EventDetailModal para eventos com payment_status=paid |
| 72 | Painel de Clientes Inativos com reativação via WhatsApp | 2026-06-14 | ✅ `InactiveClientsPanel.jsx`; detecta clientes sem shows há 90+ dias; mostra meses inativo + histórico; botão "Reativar" abre WhatsApp com mensagem calorosa; aparece só no filtro "Todos" |
| 73 | Desempenho por dia da semana em Relatórios — Atividade | 2026-06-14 | ✅ `WeekdayBreakdown.jsx`; BarChart Dom-Sáb; intensidade de cor; KPIs +Receita/+Shows/Mais Livre; tooltip com receita, shows e média/show; grid ao lado de SeasonalityChart |
| 74 | Compartilhar disponibilidade mensal via WhatsApp na Agenda | 2026-06-14 | ✅ `AvailabilityShareModal.jsx` + `buildAvailabilityMessage()` em whatsapp.js; navegação por mês; lista dias livres vs agendados; copiar + abrir WhatsApp; botão Share2 (verde) na Agenda |
| 75 | Comparação Ano a Ano (YoY) em Relatórios | 2026-06-14 | ✅ `YearOverYear.jsx`; tabela mostra shows, receita, ticket médio e clientes ativos de jan-hoje do ano atual vs mesmo período do ano anterior; variação % com seta; mensagem motivacional; só aparece se houver dados do ano anterior |
| 76 | Vista Kanban Pipeline na Agenda (5ª view) | 2026-06-14 | ✅ `KanbanPipeline.jsx`; 4 colunas: Negociando/Confirmado/A Receber/Pago; cards com cor do evento, cliente, data, valor; total por coluna; horizontal scroll mobile; ícone Columns2 (violet) no grupo de views |
| 77 | Linha do tempo do ciclo de vida do evento | 2026-06-14 | ✅ `EventLifecycleBar` inline no `EventDetailModal`; 4 etapas: Agendado/Realizado/Horas/Pago; círculos coloridos + conectores; dica textual da próxima ação; invisível para cancelados |
| 78 | Marcar evento como Realizado sem abrir o form | 2026-06-14 | ✅ Botão "Realizado" (esmeralda) no footer do `EventDetailModal`; visível só para eventos passados em status scheduled/confirmed; `updateEvent` direto com spinner |
| 79 | Compartilhar detalhes do evento via WhatsApp/clipboard | 2026-06-14 | ✅ Botão "Compartilhar" no footer do `EventDetailModal`; Web Share API + fallback clipboard; formata título, data, horário, local e cachê |
| 80 | Sumário de pipeline no Kanban (a receber + pago) | 2026-06-14 | ✅ Barra de chips acima das colunas do `KanbanPipeline`; total de shows, valor a receber (amber), total pago (emerald); respeita máscara financeira |
| 81 | Calculadora de Cachê na Agenda | 2026-06-14 | ✅ `CacheCalculator.jsx`; modal com ícone calculadora (amarelo) no header; campos: dias, cachê/dia, modelo (4 opções), extras; total em tempo real; Copiar + Criar Evento pré-preenchido |
| 82 | Forma de recebimento + prefill real no Confirmar Pagamento | 2026-06-14 | ✅ `PaymentConfirmModal`: prefill via `getEventCacheAmount`; seletor PIX/Dinheiro/Transferência/Cartão/Cheque em chips; salvo em `payment_method` |
| 83 | Notas do evento editáveis inline no modal | 2026-06-14 | ✅ `InlineNotes` em `EventDetailModal`; clica no texto ou no botão Editar/+ Adicionar; textarea com autoFocus; salva `observacoes_md` sem abrir o form completo |
| 84 | Total de horas + ordenação na seção Trabalho do modal | 2026-06-14 | ✅ Badge índigo com Xh total ao lado do título; registros ordenados por data asc |
| 85 | Total de despesas na seção Despesas do modal | 2026-06-14 | ✅ Badge amber com R$ total ao lado do contador de despesas |
| 86 | Resumo financeiro do mês no cabeçalho da Agenda | 2026-06-14 | ✅ `CalendarPageHeader`: linha com shows / recebido (esmeralda) / a receber (âmbar) abaixo do mês/ano; respeita máscara; animated de entrada |
| 87 | Gráfico de evolução do cachê médio por show (12 meses) | 2026-06-14 | ✅ `CacheEvolutionChart.jsx`; LineChart 12 meses; tooltip shows+médio+total; linha de referência na média; badge de tendência % alta/queda; aba Atividade de Reports |
| 88 | Histórico do cliente ao selecionar no EventForm | 2026-06-14 | ✅ `EventForm.jsx`: mini-card abaixo do ClientCombobox com shows, cachê médio, score de pagamento colorido (verde/âmbar/vermelho), data do último show |
| 89 | Detecção de conflito de agenda no EventForm | 2026-06-14 | ✅ `EventForm.jsx`: banner âmbar aparece quando datas do evento se sobrepõem a outros eventos existentes; lista os conflitos com nome + período; apenas aviso (não bloqueia) |
| 90 | Filtro temporal no Kanban Pipeline | 2026-06-15 | ✅ `KanbanPipeline.jsx`: chips Futuros / 3 meses / Este ano / Todos; padrão 3 meses; A Receber sempre visível |
| 91 | Badge de urgência "A Receber" no Kanban | 2026-06-15 | ✅ `KanbanPipeline.jsx`: badge colorido por dias vencidos (vermelho/âmbar/slate); coluna ordenada do mais urgente |
| 92 | Alertas de dias esquecidos em eventos multi-dia | 2026-06-15 | ✅ `AlertsPanel.jsx`: regra `crm_missing_days` detecta dias sem horas nos últimos 7 dias |
| 93 | Bugfix double-insert EventHoursSheet | 2026-06-15 | ✅ `Calendar.jsx`: `handleHoursSheetSave` não duplicava mais o insert no DB |
| 94 | Timeline de dias por evento no EventDetailModal | 2026-06-15 | ✅ `calendar/EventDetailModal.jsx`: chips por dia (verde=registrado, vermelho=faltou, brand=hoje, cinza=futuro); click abre DailyWorkModal com data correta |
| 95 | Polish tema S90–S92 (violet/indigo → tokens dinâmicos) | 2026-06-15 | ✅ Kanban, modais, gráficos, badges Confirmado, CRM e-mail |
| 96 | Smoke E2E vista Kanban na Agenda | 2026-06-15 | ✅ `calendar-navigation.spec.js` — 29 testes smoke |
| 97 | Filtro rápido por cliente em Relatórios | 2026-06-15 | ✅ `Reports.jsx`: chips horizontais abaixo do filtro de período; filtra lista de eventos |
| 98 | Alertas individuais por evento (dias faltantes) | 2026-06-15 | ✅ `AlertsPanel.jsx`: 1 alerta por evento com ID único; máx 3 + resumo p/ restante |
| 99 | Swipe para navegar meses/semanas na Agenda | 2026-06-15 | ✅ `Calendar.jsx`: touch left/right em grade e vista semanal; threshold 50px |
| 100 | Indicador de timer ativo no DailyWorkModal | 2026-06-15 | ✅ `DailyWorkModal.jsx`: banner âmbar com tempo ao vivo; "Usar tempo" preenche saída |
| 101 | Resultado Líquido (Recebido − Despesas) na Home | 2026-06-15 | ✅ `PipelineFinanceiro.jsx`: seção Despesas + Resultado abaixo do Total Pipeline; visível quando há despesas no mês |
| 102 | Hint "show em Xd" na seção A Receber da Home | 2026-06-15 | ✅ `AReceber.jsx`: badge slate discreto para shows futuros ainda não realizados; "Xd atraso" para vencidos |
| 103 | Repetição de Evento no formulário de criação | 2026-06-15 | ✅ `EventForm.jsx`: toggle "Repetir este evento" + seletor vezes (1–24) + unidade (Semana/Mês); cria série com mesmo cliente/horário/cachê |
| 104 | Atalho para emitir NF-e ao finalizar evento | 2026-06-17 | ✅ Redirect para `nfse.gov.br/EmissorNacional/Login`; card com dados do evento (serviço/tomador/CNPJ/valor) após marcar "Realizado"; botão permanente para eventos já concluídos; step no "Próximos Passos" do calendário |
| 105 | Terminar o visual **All Access** em todo o app (protótipo "Direção Visual", 19 telas) | 2026-10-21 | ✅ Entregas 9–15 + auditoria visual publicadas em 21/10 (`89132f5`, migração 042 aplicada) |
| 106 | Novo trabalho: **colar mensagem do WhatsApp** e o app preencher o evento | 2026-10-21 | ✅ **Feito** 22/10 (branch `feat/ideias-novas`, não publicado): "Colar mensagem do WhatsApp" no Novo trabalho — leitor local (datas, horários, cachê, local, cliente, função) + "Ler com IA"; resumo e Desfazer |
| 107 | Modo **"entrada e saída"** (só bater o ponto) além da ficha completa | 2026-10-21 | ✅ **Feito** 22/10 (branch `feat/ideias-novas`, não publicado): Perfil "Como você registra o trabalho" + escolha por trabalho; Registrar horas no modo ponto = só ENTRADA/SAÍDA com "Agora" |
| 108 | **Credencial do evento com foto** (ler a credencial e preencher o evento) | 2026-10-21 | ✅ **Feito** 22/10 (branch `feat/ideias-novas`, não publicado): "Foto da credencial" no Novo trabalho — função `analyze-job` (Gemini, foto não guardada) **precisa publicar** |
| 109 | **Várias funções com cachê diferente** (Iluminação R$ 850, Vídeo R$ 950…) | 2026-10-21 | ✅ **Feito** 22/10 (branch `feat/ideias-novas`, não publicado): Perfil "Minhas funções e cachês" (`profiles.role_rates`), "Função neste trabalho" no Novo trabalho, "Por função" no Dinheiro › Análise |
| 110 | **Google Agenda para os usuários**: sincronizar sozinho com o app; do Google só entram **eventos e shows** (nada pessoal) | 2026-10-21 | 🟡 **No ar** em 21/10 (`b3ee776`, migrações 043/044, edge v30): opções no Perfil, a cada 15 min, aviso de dia ocupado. Falta #24 para abrir a todos |
| 111 | **Orçamento em PDF** para mandar à produtora antes do show (hoje "Enviar proposta" é só texto) | 2026-10-22 | ✅ **Feito** 22/10 (branch `feat/ideias-novas`, não publicado): "Orçamento em PDF" na janela do trabalho (compartilhar no celular / baixar + WhatsApp) |
| 112 | **Deslocamento por km** virando despesa (km × valor) | 2026-10-22 | ✅ **Feito** 22/10 (branch `feat/ideias-novas`, não publicado): despesa "Quilometragem (km)" — km × valor por km, ida e volta, valor lembrado |
| 113 | **Checklist de equipamento por show** (o que levar e o que voltou) | 2026-10-22 | ✅ **Feito** 22/10 (branch `feat/ideias-novas`, não publicado): "Equipamento" na janela do trabalho (Ida/Volta, aviso do que falta voltar) + "Meu kit" no Perfil |
| 115 | **Excluir minha conta** no app (LGPD + verificação do Google) | 2026-10-22 | ✅ **No ar** em 22/10 (`03ee64a`, função `delete-account` v1): Perfil → Conta → "Excluir minha conta" (digitar EXCLUIR) |
| 116 | **Foto do perfil** por câmera, galeria ou arquivo (com redução automática) | 2026-10-22 | 🟡 Pronto na branch `feat/foto-perfil-pwa`; falta publicar |
| 117 | **Atualização do app instalado** (checagem própria, botão no Perfil, não recarregar digitando) | 2026-10-22 | 🟡 Pronto na branch `feat/foto-perfil-pwa`; falta publicar e testar no iPhone real |
| 118 | **Nova logo** e ícone novo do app instalado (PWA), com aviso para quem usa iPhone apagar e readicionar o ícone | 2026-10-22 | ✅ Logo escolhida em 23/10: **Credencial horizontal**. Kit v2, abertura animada e aviso do iPhone prontos na branch `feat/logo-motion` (não publicado). Faltam: teste Android/iPhone real, PDFs e página pública, logo do Google |
| 119 | **Dar vida ao app**: animações e interatividade leves (abertura animada, salvar com check, números que sobem, confete, listas suaves). Regras em `docs/PLANO_VIDA_E_ANIMACAO.md` | 2026-10-22 | 🔄 Abertura animada feita (credencial balançando, 23/10). Faltam salvar com check, números que sobem, anéis/confete, listas, aba |
| 120 | **A receber não zerar na virada do mês** | 2026-11-07 | ✅ Pronto na branch `feat/financeiro-calendario-v2` (não publicado) |
| 121 | **Nota fiscal**: reconhecer a empresa com nome diferente (CNPJ/razão social) e escolher valor da nota ou do app | 2026-11-07 | ✅ Pronto na branch (não publicado) |
| 122 | **Hora extra num dia, dobra/meio cachê em outro** no mesmo trabalho | 2026-11-07 | ✅ Escolha por dia ligada na branch (não publicado) |
| 123 | **Relatório só de horas** (sem valores) para o cliente | 2026-11-07 | ✅ Pronto na branch (não publicado) |
| 124 | Avisos de pagamento pendente a partir de 10 dias após o fim | 2026-11-07 | ✅ Regra no ar desde 30/10; conserto dos "avisos desligados sozinhos" na branch |
| 125 | Calendário: registrar horas no dia tocado e salvar | 2026-11-07 | ✅ Corrigido na branch (não publicado) |
| 126 | **Credencial do evento V2 de verdade**: foto guardada no trabalho (câmera ou galeria), passe no Início, tela "Mostrar na portaria" offline | 2026-11-30 | 🔄 05/12: pasta privada (055) aplicada e #34 no ar (PR #40); #37 revisado por completo (aprovado + 3 correções), aguarda só a 056 |
| 127 | **Visual All Access em todo o app + mais motion** (tokens `aa-*`, PassCard, vocabulário de motion) | 2026-11-30 | ✅ Fase 1 + motion no ar (PR #35, 04/12); PassCard em todas as telas segue |
| 128 | **Mapa "Minha estrada"** (manter e melhorar: ano, cachê por cidade, km da base) | 2026-11-30 | 🔄 PR #38 (Minha estrada: ano, cachê por cidade, km da base) — 04/12 |
| — | Pagamento parcial | 2026-11-07 | ❌ Guih: pagamento é sempre único — não sugerir |
| 114 | Equipe: convidar colegas para o mesmo show | 2026-10-22 | ❌ Guih decidiu que o app **não** terá isso (22/10) — não sugerir de novo |

---

## Como usar (agentes)

1. Usuário pede feature → adicionar linha com `⬜`
2. Ao implementar → `🔄` durante trabalho → `✅` ou `🟡` ao terminar
3. Referenciar commit/deploy na coluna notas
4. Se descartar → `❌` com motivo


## 2026-10-29 — Abrir a origem dos valores financeiros
- [x] Preparar modais nos indicadores mensais com empresa, evento, valor e data.
- [x] Separar recebido de eventos do próprio mês e de eventos de outros meses.
- [x] Priorizar o pagamento final confirmado e manter o cálculo anterior visível para comparação.
- [x] Separar pagamentos sem valor final dos totais confirmados, sem preencher dados automaticamente.
- [x] Publicar esta rodada e validar com os dados da conta. (PR #2, 30/10)
- [ ] Usuário conferir e informar valores faltantes no histórico.


## 2026-10-29 — Reconstrução de recebimentos e lembrete
- [x] Regra escolhida pelo usuário: data estimada no décimo dia após encerramento.
- [x] Backup financeiro, atualização transacional e reversão delimitados preparados nos artefatos privados.
- [x] Identificação de datas estimadas, avisos do app e código de push preparados localmente.
- [x] Autorização explícita da migração047 exigida pela revisão automática.
- [x] Aplicar e conferir as seis datas após a autorização da etapa anterior.
- [x] Publicar e validar app/Edge (push v7). Avisos paravam porque a conta ficava com push desligado — corrigido em 07/11 (branch).
- [x] Roadie fase 2: ações na conversa com confirmação (baixa, horas, saída, cobrar, novo trabalho) — publicado 08/11 (PR #11).
- [x] Roadie fase 3: Escala do dia no Início e aviso único das 8h — publicado 08/11 (PR #11).
- [x] Design lote 3 (Comparações, Fiscal/Análise, Vai render, Metas 12 meses, Perfil recolhível + aviso, Despesas, Clientes, deslizar nas Pendências, toque 44 px) — publicado 08/11 (PR #11).
- [ ] Roadie fase 4: voz.
