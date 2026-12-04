# 20 — Dados, servidor e integrações (manual de referência)

> Conselho, 02/12/2026. Escrito para outros agentes. Fonte principal: o **código** do repo
> (`supabase/`, `src/lib/`, `vite.config.js`, `vercel.json`) + estrutura do banco real lida com
> `list_tables` / `list_migrations` / `list_edge_functions` (só estrutura, nenhum dado de usuário).
> Onde doc e código divergem, vale o código e a divergência fica anotada.
> "(a confirmar)" = dedução, não conferida.

**Estado do repo nesta leitura (02/12, madrugada; outro agente trabalhando em paralelo):**
- `origin/main` = `d2bc3bd` (é o que está na Vercel).
- Commit local `023a30d` "fix(seguranca)…" (branch `fix/arquivos-privados`, **não publicado, sem PR**):
  `_shared/safeIo.ts`, 4 funções de IA, `vite.config.js`, `src/lib/clearDeviceData.js`, `ProfileSimple.jsx`, migração `054` (esta já aplicada no banco).
- Em andamento, sem commit: bucket **privado** (`055_arquivos_privados.sql`, `src/lib/storageFiles.js`,
  `PrivateImage.jsx`, Edge Function nova `migrar-arquivos-privados`, mudanças em upload/NF-e/fechamento/`delete-account`). 055 **não aplicada**.
- Edge Functions no ar continuam as versões antigas (conferido com `list_edge_functions` em 02/12).

---

## 1. Peças do sistema (resumo em 10 linhas)

| Peça | O que é | Onde |
|---|---|---|
| App | PWA React 18 + Vite 6, publicado na Vercel | `src/`, `vercel.json` |
| Banco | Supabase Postgres, projeto `cwtallnetgodoacuoaow` (plano free) | `supabase/migrations/` |
| Login | Supabase Auth (e-mail+senha; botão Google no login) | `src/lib/authContext.jsx` |
| Arquivos | Supabase Storage, 1 bucket `backstage` **público** (bucket `privado` em andamento, §6) | migração 010/037, `src/lib/uploadFile.js` |
| Funções de servidor | 10 Edge Functions (Deno) | `supabase/functions/*` |
| Agendador | `pg_cron` + `pg_net` chamando Edge Functions | migrações 027, 044, 048, 049 |
| Tempo real | Supabase Realtime (`postgres_changes`) em 6 tabelas | 028, `RealtimeSyncProvider.jsx` |
| Offline | IndexedDB (espelho + fila) + cache do service worker (Workbox) | `src/lib/offline/`, `vite.config.js` |
| Terceiros | Gemini, Google Agenda/OAuth, Web Push, BrasilAPI, open.cnpja, Clearbit, Nominatim, Pwned Passwords | §16 |

---

## 2. Fluxo de dados (diagrama em texto)

```
                         CELULAR (PWA instalado ou navegador)
 ┌──────────────────────────────────────────────────────────────────────────────┐
 │ Tela (React)                                                                 │
 │   │ usa hooks: useEvents / useClients / useExpenses / useDailyWork           │
 │   │ (alias no vite.config → src/lib/offline/useOffline*.js)                  │
 │   ▼                                                                          │
 │ createOfflineHook ── online? ──sim──► supabase-js (REST /rest/v1, RPC)       │
 │   │                    │                   │  (timeout 20 s, renova JWT)     │
 │   │                   não / erro de rede   │                                 │
 │   │                    ▼                   │                                 │
 │   │   IndexedDB "backstage-offline-v1"     │                                 │
 │   │    ├ espelho: events, clients, expenses, daily_work (por user_id)        │
 │   │    ├ sync_queue (create/update/delete pendentes)                         │
 │   │    └ id_map (id temporário → id real)                                    │
 │   │                                        │                                 │
 │ Service worker (Workbox)                   │                                 │
 │   ├ precache do app (js/css/html/ícones)   │                                 │
 │   ├ cache "supabase-api" NetworkFirst 8 s, 7 dias, 200 entradas (GET)        │
 │   └ push-sw.js: recebe Web Push, abre a tela certa                           │
 │ localStorage: perfil offline, user_settings, histórico do Roadie, etc.       │
 └───────────────────────────────┬──────────────────────────────────────────────┘
                                 │ HTTPS (chave anon + JWT do usuário)
                                 ▼
 ┌──────────────────────────── SUPABASE ───────────────────────────────────────┐
 │ Auth ─► JWT                                                                  │
 │ Postgres + RLS (cada linha só do dono) ─► gatilhos (updated_at, catálogo,    │
 │   papel de dono, datas do daily_work) ─► Realtime (avisa outros aparelhos)   │
 │ Storage bucket "backstage" (público; pasta <user_id>/...)                    │
 │ pg_cron ──net.http_post (Bearer service_role do Vault)──┐                    │
 │ Edge Functions ◄────────────────────────────────────────┘◄── app (invoke)    │
 │   ai-chat, analyze-job, analyze-receipt, analyze-nfe ──► Google Gemini       │
 │   google-calendar(+callback) ──► Google OAuth + Calendar API                 │
 │   send-push-digest / send-push-test ──► Web Push (FCM/APNs/Mozilla)          │
 │   search-company ──► BrasilAPI / open.cnpja.com (+ URL Clearbit p/ logo)     │
 │   delete-account ──► Storage + Google revoke + auth.admin.deleteUser         │
 └──────────────────────────────────────────────────────────────────────────────┘
   Também direto do celular: Nominatim (endereço→coordenada), BrasilAPI/open.cnpja
   (busca de CNPJ em cnpjSearch.js), Pwned Passwords (senha vazada), wa.me (WhatsApp),
   logo.clearbit.com (imagens de logo).
   Cliente final (sem login): /fechamento?t=<token> → RPC ver_link_fechamento (anon).
```

---

## 3. Migrações

### 3.1 Arquivos no repo (`supabase/migrations/`)
001–023, 025–052, 054 (**não existem 024 nem 053**). `054` está no commit local `023a30d`; `055` (bucket privado) em andamento, sem commit.

| Faixa | Assunto |
|---|---|
| 001–007 | Tabelas base: profiles, events, clients, expenses, daily_work, user_settings, ai_conversations |
| 008–019 | Colunas extras (Google, cachê padrão do cliente, cor, local/GPS), bucket (010), notifications (011), feedback (012), templates (013), widgets (014) |
| 020–023, 033 | Catálogo global `companies` + RLS |
| 025–027 | Push: `push_subscriptions`, `push_sent_log`, cron 8h/18h |
| 028 | Realtime em 6 tabelas + `replica identity full` |
| 029 | Feedback fase 2 + `profiles.role` + `is_app_owner()` |
| 030–032, 034 | tour, avaliação do cliente, NF, `payment_method` |
| 035–036 | Horas e cachê v2: `regime`/`hora_extra`/`origem`, RPC `aplicar_12h_automaticas`, índice 1 registro por dia |
| 037–038 | Segurança (15/10): storage só a própria pasta; catálogo "só enriquecer"; papel de dono protegido; histórico e sugestões |
| 039–042 | Fechamento: colunas PIX/NF-e, link público seguro (`closing_shares`), "já paguei" |
| 041 | Alimentação por cliente |
| 043–044 | Google Agenda v2 (opções, `google_origin`, gatilho `updated_at`) + cron 15 min |
| 045 | Gatilho que mantém `daily_work.date` = `work_date` |
| 046–047 | Ideias 106–113 (modo ponto, cachê por função, km, equipamento), `paid_date_meta` |
| 048–049 | Crons de push: saída esquecida (de hora em hora) e "Escala do dia" |
| 050 | `expenses.paid_by` |
| 051–052 | Catálogo: razão social, apelidos, busca, toda troca vira sugestão |
| 054 | Segurança (01/12): revoke de funções para anon, `search_path`, `(select auth.uid())` nas RLS |

### 3.2 Histórico no banco real (`list_migrations`, 02/12)
- Registradas: 001–023, 025–033, depois **só** 042, 043, 044, 045, 046, `recebimento_data_origem` (=047),
  048, 049, `expenses_paid_by` (=050), 051, 052, **054 (aplicada em 01/12, 03:10 UTC)**.
- **034–041 não aparecem no histórico**, mas as colunas/tabelas delas existem → foram rodadas à mão
  no SQL Editor. O RELATORIO confirma "034–044 no ar".
- **Consequência:** `supabase db push` / reset de banco novo a partir do repo **não reproduz** o banco real.

### 3.3 Colunas/tabelas que existem no banco e **não** estão em nenhuma migração
- `events.event_date` (date, **NOT NULL**, legado) — o app copia `start_date` para ela (`useEvents.js` `mapPayloadToDb`). Insert sem `event_date` falha.
- `events.daily_rate`, `events.checklist_items` (jsonb, usado em `EventDetailModal.jsx:1355`).
- `clients.total_events`, `clients.total_spent` (legado, aparentemente sem uso).
- `daily_work.work_date` (**NOT NULL**, legado), `daily_work.hours_worked`, `daily_work.description`.
- Tabela **`client_interactions`** (id, user_id, client_id, type, notes, follow_up_date) — usada por
  `src/lib/useClientInteractions.js`; RLS ligada, regras desconhecidas (a confirmar).
- `user_settings.google_calendar_id` tem padrão `'primary'` no banco (na 016 não tinha).

### 3.4 `CONSOLIDATED.sql`
Cobre só 001–007 (+ algumas colunas extras de events/expenses/daily_work e migração `work_date→date`).
**Desatualizado**: não tem nada de 008 em diante. Não usar para recriar banco.

### 3.5 Regras de trabalho com migração (vindas do histórico)
- Backup do banco antes de aplicar; testar em transação desfeita (feito na 051/052); só aplicar com "ok" do Guih.
- Migrações novas devem ser idempotentes (`if not exists`, `drop ... if exists`) — todas as recentes são.
- Atualizar `e2e/helpers/dbSchema.js` (trava do banco nos E2E) quando colunas mudam.

---

## 4. Tabelas (banco real, schema `public`) — tabela por tabela

Padrão de RLS "dono": `for all using (auth.uid() = user_id) with check (auth.uid() = user_id)`.
Desde a 054, todas as expressões viraram `(select auth.uid())` (mesmo resultado, mais rápido).
Linhas aproximadas em 02/12 entre parênteses (contagem agregada, sem dados).

### profiles (11)
- Chave `id` = `auth.users.id` (sem cascade na FK → por isso `delete-account` apaga o perfil à mão).
- Colunas: `name, phone, city, state, category, category_label, specialties[], years_experience,
  daily_rate, monthly_goal_events, monthly_goal_revenue, avatar_url, onboarding_complete,
  role ('user'|'owner'), tour_completed_at, work_log_mode ('completo'|'ponto'), role_rates jsonb[]`.
- Quem escreve: o app (`ensureUserProfile.js`, `authContext.jsx`, Perfil/Onboarding).
- RLS: dono. **Gatilho `profiles_proteger_papel` (038)**: só postgres/service_role mudam `role`; insert força `'user'`.
- Realtime: sim (filtro `id`).

### events (66) — "trabalhos"
- Identidade: `id, user_id, client_id → clients (on delete set null)`.
- Datas: `start_date, end_date, event_date (legado NOT NULL), start_time, end_time` (time sem fuso; app usa America/Sao_Paulo).
- Status: `status` (pending/confirmed/completed/cancelled; legado 'confirmado' corrigido na 043), `payment_status`, `paid`.
- Dinheiro: `daily_cache_value` (cachê por dia), `cache_valor_base`, `payment_model`
  ('HORAS_EXTRAS'|'MEIO_CACHE_E_DOBRA'), `estimated_revenue, actual_revenue, paid_amount, paid_date,
  paid_date_meta (jsonb: origem da data), payment_due_date, payment_method`.
- Local: `location, location_city, location_state, location_lat, location_lng`.
- Fiscal: `nf_number, nf_issued_at, nfe_numero, nfe_arquivo_url, nfe_arquivo_nome, nfe_analise jsonb`.
- Outras: `meal_policy, work_log_mode, equipment_items jsonb[], checklist_items, category/category_label (função), client_rating(+notes), observacoes_md, notes, color, auto_hours_applied`.
- Google: `google_event_id, google_calendar_id, google_synced_at, google_origin ('google' = veio do Google)`.
- Quem escreve: app (hooks, `usePaymentToggle`, `useStatusToggle`, `FloatingTimer`), RPC `aplicar_12h_automaticas`
  (marca `auto_hours_applied`), `google-calendar` (service role: importa, liga e ajusta data/hora/local; **dedupe apaga**).
- Gatilho `events_touch_updated_at` (043): `updated_at` só muda se mudou algo fora das colunas `google_*`.
- RLS: dono. Realtime: sim.
- Regra de dinheiro: calcular só via `src/lib/financeMetrics.js` (RELATORIO) — não somar inline.

### clients (49)
- `user_id, name, client_type ('empresa'|'pessoa'), company (TEXTO), company_id → companies (set null),
  email, phone, contact_person, city, state, logo_url, brand_color, default_daily_cache,
  policy_default_payment_model, policy_allows_meio_e_dobra_juntos, invoice_portal_url,
  meal_policy, meal_daily_value, profile_complete (false = rascunho), is_favorite, notes`.
- **Regra (AGENTS.md, 30/11):** o join do catálogo é `catalog:companies(...)` (`CLIENT_SELECT` em
  `useClients.js:12`); nunca `company:companies(...)`, que esconde a coluna de texto e derruba o Início.
- Quem escreve: app; `google-calendar` cria cliente a partir do título do evento importado (`profile_complete=false`).
- RLS: dono. Realtime: sim.

### expenses (21)
- `user_id, event_id → events (cascade), title, description, category, amount, expense_date,
  payment_method, receipt_url, is_reimbursable, reimbursed, paid_by ('client_reimburses'|'client_paid'|'self', NOT NULL), distance_km, notes`.
- Quem escreve: app (`ExpenseForm`, IA do recibo preenche o formulário; o usuário salva).
- RLS: dono. Realtime: sim.

### daily_work (129) — um registro por dia de trabalho
- `user_id, event_id → events (cascade), date, work_date (legado NOT NULL), entry_time, exit_time (texto HH:MM),
  total_hours, overtime_hours, hours_worked (legado), daily_cache, regime ('meia'|'cheia'|'dobra'), hora_extra,
  origem ('lancada'|'estimada'), meal_allowance, photo_url, notes, description (legado), status`.
- Índice único `(user_id, event_id, date) where event_id is not null` (036).
- Gatilho `daily_work_datas_juntas` (045): `date` e `work_date` sempre iguais.
- Quem escreve: app (CHEGUEI/SAÍ no Início, ficha de horas, offline), RPC `aplicar_12h_automaticas`.
- RLS: dono. Realtime: sim.

### user_settings (4 linhas — a maioria das contas ainda não tem)
- `user_id unique`, preferências (`theme, currency, timezone, financial_visibility, widget_order, hidden_widgets, notification_preferences`).
- Push: `push_enabled, push_events, push_payments, push_goals`.
- Google: `google_calendar_connected, google_account_email, google_calendar_id, google_last_sync_at,
  google_push_enabled, google_import_enabled, google_import_calendar_id, google_import_keywords,
  google_busy_check_enabled, google_last_sync_error`.
- Fechamento: `pix_key, pix_key_type, cpf_cnpj, report_full_name, report_subtitle, report_profession`.
- Outras: `km_rate, equipment_kit`.
- Quem escreve: app (`useUserSettings.js`, Perfil, `GoogleCalendarSync`, push) e Edge (`google-calendar-callback`, `google-calendar`).
- RLS: dono. Realtime: sim. **O app guarda uma cópia inteira em `localStorage` (`backstage:user_settings:<id>`, inclui PIX e CPF/CNPJ)** — `useUserSettings.js:21`.

### ai_conversations (1)
- `messages jsonb, context jsonb`. RLS dono. **Praticamente sem uso**: o histórico do Roadie fica em
  `localStorage` (`backstage_ai_conversations:<user_id>`, `src/lib/mentorHistory.js`).

### notifications (0) / event_templates (0)
- Criadas (011/013), RLS dono, sem linhas. `notifications` aparece no mapa legado `src/api/entities.js`.

### feedback (0)
- `user_id (set null), user_email, rating, message, type, page_path, app_version, screenshot_url, status, owner_notes`.
- RLS: usuário insere/vê o próprio; dono do app (`is_app_owner()`) vê e atualiza todos (054 restringiu essas regras a `authenticated`).

### google_calendar_connections (1)
- `user_id PK, refresh_token, access_token, token_expires_at, scope`.
- **RLS ligada e sem nenhuma regra** → só service role lê/escreve (Edge Functions). O app nunca vê o token.

### companies (30) — catálogo GLOBAL compartilhado
- `name, trading_name, legal_name, aliases[], search_text, cnpj (único quando preenchido), city, state,
  address, phone, email, website, logo_url, cnae, porte, status, source ('manual'|'brasilapi'|'cnpja'|'nfe'), verified, created_by`.
- RLS: qualquer logado lê, insere e atualiza; só o criador apaga.
- Gatilhos (ordem alfabética, BEFORE): `companies_somente_enriquecer` (051/052) → campo vazio é preenchido
  na hora (CNPJ só se válido); trocar valor existente ou apelido novo vira linha em `company_suggestions`
  e o valor atual fica; telefone/e-mail só o criador; dono do app passa direto.
  `companies_zz_search_text` recalcula `search_text` (sem acento e pontuação, `bp_busca`).
  AFTER: `companies_registrar_historico` grava em `company_changes`.
- Quem escreve: app (`companyService.js`, `useClients.linkClientToCompanyAfterCreate`, `AdminEmpresas.jsx`), `delete-account` (zera `created_by`).

### company_changes (16) / company_suggestions (0)
- Histórico: só o dono lê; só o gatilho escreve.
- Sugestões: usuário insere as próprias (`status='pendente'`); lê as próprias; dono lê todas; aprovar/recusar só pela RPC `revisar_sugestao_empresa`.

### push_subscriptions (5) / push_sent_log (311)
- Assinatura Web Push por aparelho (`endpoint, p256dh, auth, user_agent`), única por `(user_id, endpoint)`. RLS dono.
- `push_sent_log`: chave `(user_id, notification_key, sent_date)` evita repetir aviso no dia. RLS sem regras (só service role).

### closing_shares (1) — link público do fechamento
- `token` (64 hex, 2 UUIDs), `user_id, event_id (cascade), snapshot jsonb, expires_at (padrão 30 d, 1–90), revoked_at, client_notice_at`.
- RLS: dono lê/atualiza/apaga; **insert revogado** (só pela RPC `criar_link_fechamento`).

---

## 5. Funções SQL (RPC) e gatilhos

| Função | Tipo | Quem chama | O que faz |
|---|---|---|---|
| `aplicar_12h_automaticas(event, cachê, nota)` | INVOKER | `applyAuto12Hours.js` | Cria dias de 12 h (08–20, `origem='estimada'`) só onde não há registro; trava o evento (`for update`); recusa cancelado e >60 dias |
| `criar_link_fechamento(event, snapshot, dias)` | DEFINER | `closingShareLink.js` | Confere dono, limita 200 KB, **sobrescreve nome e PIX com o cadastro do usuário**, devolve token |
| `ver_link_fechamento(token)` | DEFINER, anon | `/fechamento` | Devolve snapshot se token ≥48, não vencido, não revogado |
| `avisar_pagamento_fechamento(token)` | DEFINER, anon | `/fechamento` | Marca `client_notice_at` uma vez ("já paguei"); não dá baixa |
| `is_app_owner()` | DEFINER | RLS, gatilhos | `profiles.role='owner'` do usuário atual |
| `revisar_sugestao_empresa(id, aprovar)` | DEFINER | `companyService.js` | Só dono; aplica a troca com `bp.aprovando='sim'` |
| `nomes_usuarios_para_dono(uuid[])` | DEFINER | `AdminEmpresas.jsx` | Nome/e-mail dos autores, só para o dono |
| `cnpj_valido`, `bp_sem_acento`, `bp_busca` | imutáveis | gatilhos | Validação de CNPJ e normalização de busca |
| Gatilhos | — | — | `update_updated_at_column` (companies), `events_touch_updated_at`, `daily_work_datas_juntas`, `profiles_proteger_papel`, `companies_*` |

Depois da 054: `is_app_owner`, `nomes_usuarios_para_dono`, `revisar_sugestao_empresa` sem EXECUTE para anon;
`companies_registrar_historico` sem EXECUTE para ninguém (gatilho não precisa). Abertas a anon de propósito: só as 2 do fechamento.

---

## 6. Storage

- **Um bucket só: `backstage`, público** (010), limite 5 MB na criação, tipos permitidos na 010: só imagens.
  O app também envia **PDF** (NF-e) — então a lista de tipos do bucket no projeto real deve ter sido mudada (a confirmar no painel).
- Caminho: `<user_id>/<pasta>/<timestamp>-<uuid>.<ext>` (`uploadFile.js`). Pastas usadas:
  `logos` (ClientForm), `receipts` (ExpenseForm, foto reduzida a 1600 px), `feedback` (prints),
  `work-photos` (ficha de horas), `avatars` (foto do perfil, 512 px), `nfe` (NFeAttachment).
- Regras (037): listar/ler pela API só a própria pasta; dono lê `*/feedback/*`; upload/update/delete só na própria pasta.
- **Mas o bucket é público:** o app grava `getPublicUrl` (`uploadFile.js:80`) e qualquer pessoa com o link abre o arquivo, sem login e para sempre. A segurança é o nome aleatório.
- Próximo passo planejado desde 15/10 (comentário da 037): arquivos sensíveis em bucket privado com link temporário. `safeIo.storageRefFromUrl` já aceita links `sign`/`authenticated` em preparação.
- **Em andamento (02/12, sem commit, 055 não aplicada):** bucket `privado` (não público, 10 MB, imagens + PDF);
  pastas sensíveis `receipts, nfe, work-photos, feedback, credenciais` vão para ele; regras: dono lê/envia/apaga
  só a própria pasta (sem UPDATE), dono do app lê `feedback`. O banco guarda endereço `authenticated`;
  o app troca por link assinado de 1 h (`storageFiles.js`: `resolveFileUrl`, `useFileUrl`, `openFile`, cache de links apagado no sair).
  `logos` e `avatars` ficam no `backstage` público. Arquivos antigos: função `migrar-arquivos-privados`
  (só dono do app, `dry_run` padrão, lotes ≤200; copia, troca o link na linha, depois apaga o antigo) para
  `expenses.receipt_url`, `events.nfe_arquivo_url`, `daily_work.photo_url`, `feedback.screenshot_url`.
  Detalhes finais: conferir o código quando for commitado.
- Exclusão: `delete-account` lista recursivamente `<user_id>/` e remove em lotes de 100. Trocar NF-e remove o PDF anterior só se for da pasta `<user_id>/nfe/` (`nfeFileSafety.js`).

---

## 7. Realtime

- 028 publica `events, clients, expenses, daily_work, user_settings, profiles` com `replica identity full`.
- `src/components/context/RealtimeSyncProvider.jsx`: 1 canal por usuário (`backstage-sync:<id>`), filtro `user_id=eq.<id>` (profiles: `id`).
  Cada mudança vai para `realtimeBus` → `useRealtimeRefetch` faz refetch silencioso nos hooks.
- Não há realtime de `companies`, `push_*`, `closing_shares`.

---

## 8. Agendador (pg_cron + pg_net)

| Job | Quando (UTC) | Chama | Corpo | Timeout |
|---|---|---|---|---|
| `send-push-digest-morning` | `0 11 * * *` (8h Brasília) | send-push-digest | `{"mode":"brief"}` (Escala do dia) | 60 s |
| `send-push-digest-evening` | `0 21 * * *` (18h) | send-push-digest | `{}` (lembretes separados) | padrão do pg_net (a confirmar, ~5 s) |
| `send-push-exit-hourly` | `17 * * * *` | send-push-digest | `{"mode":"exit"}` | 60 s |
| `google-agenda-sync` | `*/15 * * * *` | google-calendar | `{"action":"sync-all"}` | 120 s |

- Autenticação: `Authorization: Bearer <segredo service_role_key do Vault>` (gravado por `scripts/setup-push-cron.mjs`).
  As funções comparam com o env `SUPABASE_SERVICE_ROLE_KEY` ou header `x-cron-secret` = `CRON_SECRET`.
- URL do projeto está fixa no SQL das migrações. Trocar de projeto = reagendar os 4 jobs.
- Fuso: UTC fixo (Brasil sem horário de verão hoje; se voltar, os horários andam 1 h).

---

## 9. Edge Functions (10)

Todas: CORS `*`, respondem `OPTIONS`. "verify_jwt" = checagem da plataforma antes do código.
Versão no ar conferida em 02/12 com `list_edge_functions`.

### 9.1 `ai-chat` — Roadie (v20, publicada 29/11, verify_jwt on)
- Chamada por: `src/pages/AI_Mentor.jsx` (`supabase.functions.invoke('ai-chat')`).
- Entrada: `{ messages: [{role, content}], context }` — o **app monta o retrato da conta** (`src/lib/roadie/context.js`: hoje, próximos, a receber, pendências, mês, 6 meses, metas, despesas, MEI, clientes, trechos do manual, tela atual).
- Confere login (`auth.getUser`). Gemini `gemini-2.5-flash`, últimas 16 mensagens, temperatura 0,6, 1400 tokens, sem "thinking".
- Saída: `{ answer, provider: 'gemini' | 'local' | 'local-fallback' }`. Botões em markdown só para rotas listadas (`/pendencias?...`, `/acao/baixa?event=ID`...). O app executa ações só depois de "Confirmar".
- Sem IA (sem chave ou erro): `localAnswer` responde com os números do contexto (hoje, agenda, despesas, MEI, metas, quem deve, "como faço").
- Segredos: `GEMINI_API_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`.
- Não grava nada no banco. Sem limite de tamanho do `context`/`messages` e sem limite de uso por usuário.

### 9.2 `analyze-job` — "Preencher com IA" (v1, 22/10, verify_jwt on)
- Chamada por: `src/lib/analyzeJobApi.js`.
- Entrada: `{ mode: 'text'|'image', text (≤4000), image_base64 (≤6 MB, jpeg/png/webp/heic), mime_type, today, clients[] (≤60), functions[] (≤15) }`.
  A foto (credencial) vai em base64, reduzida no aparelho (1600 px); **não é guardada**.
- Saída: `{ success, data: { title, client_name, start_date, end_date, start_time, end_time, location, location_city, location_state, daily_cache_value (50–100000 ou null), function, notes } }` — tudo validado/limpo no servidor.
- Segredos: `GEMINI_API_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`. 503 se faltar a chave.

### 9.3 `analyze-receipt` — leitura de recibo (v6, 30/11, verify_jwt on)
- Chamada por: `src/lib/analyzeReceiptApi.js` (depois do upload em `receipts/`).
- Entrada: `{ image_url }`. Saída: `{ success, data: { title, amount, date, category, category_confidence, category_options, notes, location, items, payment_method } }`.
  Categorias válidas: transporte, alimentacao, equipamento, hospedagem, combustivel, manutencao, outros. Insegura → o app pergunta (`receiptCategory.js`).
- **Versão no ar baixa a imagem com `fetch(image_url)` de qualquer URL.** A versão do disco (não publicada) usa `downloadOwnFile`: só `backstage/<user_id>/...`, com login, ≤8 MB.

### 9.4 `analyze-nfe` — leitura da NF-e em PDF (v5, 22/06, verify_jwt on)
- Chamada por: `src/components/shared/NFeAttachment.jsx`.
- Entrada: `{ pdf_url, event_context: { titulo, cliente_nome, cliente_cnpj, valor } }`.
- Fluxo: baixa o PDF → envia à **Files API do Gemini** (upload resumível; PDF não vai inline) → `generateContent` → apaga o arquivo no Gemini (melhor esforço) → confere tomador (CNPJ igual ou nome contido) e valor (±R$ 1).
- Saída: `nfe_numero, nfe_valor, nfe_competencia, nfe_tomador_nome/cnpj, nfe_prestador_nome, nfe_descricao, cliente_reconhecido, valor_confere, divergencias[], analisado_em` (o app grava em `events.nfe_analise`).
- **Versão no ar: `fetch(pdf_url)` de qualquer URL.** Disco: só a própria pasta, ≤10 MB, confere cabeçalho `%PDF-`.

### 9.5 `google-calendar` (v30, 22/10, **verify_jwt off**, confere login por dentro)
Ações (`body.action`):

| Ação | Quem | O que faz |
|---|---|---|
| `sync-all` | cron (service key ou `CRON_SECRET`) | `syncUser` para cada conectado, orçamento 100 s; o resto fica para a próxima rodada |
| `auth-start` | usuário | Monta URL do OAuth do Google com `state` assinado (HMAC) |
| `disconnect` | usuário | Apaga tokens; limpa opções Google em `user_settings` (não revoga no Google) |
| `list-calendars` | usuário | Agendas do Google (id, nome, principal, se dá para escrever, cor) |
| `push-event` | usuário (app após salvar) | Cria/atualiza 1 trabalho no Google |
| `delete-event` | usuário (app ao excluir) | Apaga no Google só se o evento foi criado pelo app (`google_origin != 'google'`) |
| `sync-now` / `import-events` | usuário | `syncUser` agora |
| `busy-days` | usuário (Novo trabalho) | Compromissos do Google nos dias (máx. 10) que não são trabalhos ligados |
| `dedupe-events` | usuário (Perfil) | **Apaga** trabalhos duplicados (mesmo dia + mesmo cliente/título) que não têm horas |

- `syncUser`: janela −30 / +180 dias; para cada agenda envolvida: aplica no app mudanças de data/hora/local feitas no Google (`changesFromGoogle`, só se mais novas); se "trazer" ligado, importa da agenda escolhida (`shouldImportGoogleEvent` + palavras-chave), liga ao trabalho existente pelo par `data|cliente-ou-título` ou cria trabalho + cliente; se "enviar" ligado, envia até 50 trabalhos com `updated_at > google_synced_at`. Grava `google_last_sync_at` ou `google_last_sync_error`.
- Conteúdo enviado ao Google: título `Cliente — Título`, local, **cachê/dia se `financial_visibility` ≠ false**, cliente, observações, `backstage://event/<id>`; horário em America/Sao_Paulo; cancelado vira "CANCELADO · …" e "livre".
- Token: renova com refresh token; `invalid_grant`/revogado → apaga a conexão, marca desconectado e grava "A conexão com o Google expirou…".
- Escopos: `calendar.events`, `calendar.readonly`, `userinfo.email`. `access_type=offline`, `prompt=consent`.
- Segredos: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` (opcional), `BACKSTAGE_APP_URL` (padrão `https://backstage-pro-beta.vercel.app`), `CRON_SECRET` (opcional), `GOOGLE_STATE_SECRET` (opcional, a partir do PR #33; senão usa a service role inteira).
- Regras compartilhadas: `_shared/googleSyncRules.ts` é **espelho** de `src/lib/googleSyncRules.js` (testado no vitest) — mudar os dois juntos. Idem `googleEventDedupe`.

### 9.6 `google-calendar-callback` (v20, 22/10, verify_jwt off)
- O Google redireciona para cá com `code` e `state`. Confere `state` (HMAC), troca `code` por tokens, pega e-mail (`userinfo`), grava `google_calendar_connections` (mantém refresh token antigo se o Google não mandar outro) e `user_settings` (`connected=true`; mesma conta mantém a agenda escolhida, conta nova volta para `primary`).
- Redireciona para `<APP>/profile?google_connected=1` ou `?error=…` (`googleOAuthErrors.js` traduz).

### 9.7 `send-push-digest` (v10, 08/11, verify_jwt off; só cron)
- Para cada `user_settings.push_enabled=true` com assinatura: lê trabalhos, clientes, meta, horas (60 dias) e o log do dia; `_shared/pushDigest.ts` monta os avisos:
  `exit:<work>:<faixa>` "Registre sua saída" (entrada há >12 h, repete a cada 3 h, máx. 3), `hours:<ev>`, `today:<ev>` "Hoje em cena", `tomorrow:<ev>` "Show amanhã", `payment:<ev>` "Pagamento vencido/pendente", `goal:diarias:<mês>`, e no modo `brief` um só `escala:<dia>`.
- Envia com `web-push` (VAPID); 404/410 apaga a assinatura; entregue → grava `push_sent_log`.
- Segredos: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET` (opcional), `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (opcional).

### 9.8 `send-push-test` (v4, 12/06, verify_jwt on)
- Botão de teste no Perfil (`pushNotifications.js`). Confere login, manda 1 aviso para as assinaturas do usuário. Mesmos segredos VAPID.

### 9.9 `search-company` (v5, 09/06, verify_jwt on)
- Chamada por: `CompanySearchInput.jsx`, `AdminEmpresas.jsx`. Entrada `{ cnpj }` ou `{ query, city }`.
- CNPJ: BrasilAPI → fallback `open.cnpja.com/cnpj`. Nome: `open.cnpja.com/company/search` (sem acento + cidade, depois sem cidade, depois original).
- Saída `{ results: [{ cnpj, name, trading_name, razao_social, city, state, address, phone, email, website, cnae, porte, status, contact_person, logo_url (logo.clearbit.com/<domínio>), source, verified }] }`.
- **Não confere o usuário no código** (só a plataforma, que aceita também a chave anon). Nenhum segredo.

### 9.10 `delete-account` (v1, 22/10, verify_jwt on)
- Chamada por: `DeleteAccountDialog.jsx` com `{ confirm: 'EXCLUIR' }`.
- Ordem: arquivos `<user_id>/` → revoga o refresh token no Google (melhor esforço) → `companies.created_by = null` (empresa fica no catálogo) → apaga `profiles` → `auth.admin.deleteUser` (cascata apaga events, clients, expenses, daily_work, user_settings, push, closing_shares, conexões…).
- Fica para trás: `feedback` (user_id vira null, **`user_email` permanece**), `company_changes.changed_by` e `company_suggestions.suggested_by` (uuid sem FK). Dados locais no aparelho: ver §11.5.
- Segredos: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.

### 9.11 `_shared/safeIo.ts` (commit local `023a30d`, **não publicado**)
`geminiFetch` (chave no header `x-goog-api-key`, não na URL), `PublicError` + `safeErrorBody` (erro genérico para o app, detalhe só no log), `storageRefFromUrl` + `downloadOwnFile` (só bucket permitido, só `<user_id>/`, limite de tamanho). Testes: `src/lib/edgeSafeIo.test.js`.

---

## 10. Cliente Supabase e hooks de dados

### 10.1 `src/lib/supabase.js`
- `createClient(VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY)`, `flowType: 'pkce'`, `detectSessionInUrl: false` (o `/auth/callback` troca o código), sessão persistida.
- `fetch` próprio: limpa cabeçalhos não-Latin1 (BOM em env quebrava), **timeout 20 s só em `/rest/v1/`**, e ao ver `401 JWT expired` tenta renovar 1 vez (30 s de trava) e, se o servidor recusar, sai **só neste aparelho**.
- Sem env configurado: usa URL placeholder (o app abre, mas nada carrega).

### 10.2 Hooks (todos em `src/lib/`)
| Hook | Tabela(s) | Notas |
|---|---|---|
| `useEvents` | events | `select('*')` ordenado por `start_date`; `mapPayloadToDb` copia `event_date`; após salvar chama `syncEventToGoogleCalendar`; `dedupeRequest` evita pedido duplo |
| `useClients` | clients + catálogo | `CLIENT_SELECT` com `catalog:companies(...)`; após criar liga à empresa (`linkClientToCompanyAfterCreate`) |
| `useExpenses`, `useDailyWork` | expenses, daily_work | mapeiam colunas legadas (`work_date`, `hours_worked`, `description`) |
| `useUserSettings` | user_settings | cópia em localStorage |
| `useBackstageData` | events, clients, daily_work | hooks de painel (`useStats`, `useUpcomingEvent`, `usePaymentAlerts`, `useMeiStats`, `usePaidEvents`…); usa o mesmo `CLIENT_SELECT` |
| `useHomeDashboard`, `useReceivable`, `usePaymentToggle`, `useStatusToggle` | events, daily_work | Início, a receber, baixa, status |
| `useCompanies`, `companyService` | companies, company_changes, company_suggestions | catálogo e admin |
| `useClientInteractions` | client_interactions | tabela sem migração |
| `useFeedback` | feedback | |
| `applyAuto12Hours`, `checkCompletedEventsForAutoHours` | RPC + daily_work | 12 h automáticas |

- **Alias importante** (`vite.config.js`): `@/lib/useEvents|useClients|useExpenses|useDailyWork` apontam para as versões **offline** em `src/lib/offline/`. Importar por caminho relativo (`./useEvents`) pega a versão crua sem offline.
- `src/api/entities.js`, `functions.js`, `integrations.js`: camada de compatibilidade do legado **Base44**; muitas funções são stubs `notAvailable`.

---

## 11. Offline

### 11.1 Espelho e fila (IndexedDB `backstage-offline-v1`, versão 2)
- Lojas: `events, clients, expenses, daily_work` (chave `id`, índice `user_id`), `sync_queue` (índices `user_id`, `createdAt`), `id_map` (`tempId → realId`).
- `createOfflineHook.js`: online → chama o hook normal e regrava o espelho com a resposta (só se todas as linhas forem do usuário atual); offline ou erro de rede → grava na fila, mostra a linha com `_offlinePending`, e a tela junta espelho + fila (`applyQueueToRows`).
- Excluir algo criado offline e ainda não enviado só remove o item de criação da fila.

### 11.2 Envio da fila (`offlineSync.js` + `OfflineSyncProvider.jsx`)
- Dispara em `backstage:reconnect` (depois de `probeConnectivity`). Itens em ordem de criação; sucesso remove; falha fica e mostra toast "não sincronizou — tentaremos de novo".
- `daily_work` create é à prova de duplicar: confere `id_map`, procura registro do mesmo dia/evento e atualiza; corrida `23505` vira atualização.
- Eventos: após enviar, chama o Google (`push-event`/`delete-event`).
- Conflito: **última escrita vence**; não há comparação de `updated_at` nem limite de tentativas.

### 11.3 Service worker (`vite.config.js`, `vite-plugin-pwa`, `autoUpdate`, `skipWaiting`, `clientsClaim`)
- Precache de `js/css/html/ico/png/svg/woff2` (exceto PDF, gráficos e Roadie, carregados sob demanda).
- `supabase-api`: **NetworkFirst** para GET em `*.supabase.co` (8 s, 7 dias, 200 entradas) — guarda respostas de dados da conta no aparelho.
  No commit `023a30d` (não publicado): não cachear `/auth/` nem `/storage/v1/object/sign/`.
- Fontes Google: StaleWhileRevalidate. `push-sw.js` importado no SW (push, clique, aviso de SW novo).
- Versão nova: `appBuild.js` compara o `index-*.js` publicado; `chunkReload.js` recarrega 1 vez a cada 30 s se um pedaço antigo sumir.

### 11.4 Perfil offline
`offlineProfileCache.js` (`backstage:profile:<id>`) + `ProfileOfflineProvider`.

### 11.5 Sair da conta (commit `023a30d`, não publicado)
`clearDeviceData(userId)` apaga espelho/fila/id_map do usuário, o cache `supabase-api` e `backstage:profile:<id>`. Antes de sair, o Perfil avisa se há alterações offline não enviadas ("Sair mesmo assim").
**Não apaga** (conferido no código): `backstage:user_settings:<id>` (tem PIX, CPF/CNPJ, e-mail do Google), `backstage_ai_conversations:<id>` (conversas do Roadie com valores), `backstage:financial_visibility:<id>`, `backstage_timer`, nem itens antigos da fila v1 (`legacy_v1`, sem `user_id`, que o índice não acha — a confirmar se ainda existem em algum aparelho).

---

## 12. Push notifications

- App: `pushNotifications.js` pede permissão, assina com `VITE_VAPID_PUBLIC_KEY`, grava em `push_subscriptions` (`upsert` por `user_id,endpoint`); `PushSubscriptionSync` re-assina após atualização do PWA; `PushNotificationSettings` liga tipos em `user_settings`.
- Servidor: §9.7 e §8. Chave pública VAPID tem que ser igual no Vercel (`VITE_VAPID_PUBLIC_KEY`) e no Supabase (`VAPID_PUBLIC_KEY`). VAPID foi rotacionada uma vez (S30) e as assinaturas antigas limpas.
- iPhone: push só com o app instalado na tela inicial (limitação do iOS).
- Clique no aviso: `push-sw.js` navega a janela aberta para `data.url` ou abre uma nova.

---

## 13. Google Agenda (visão de produto)

- Conectar: Perfil → `auth-start` → Google → `google-calendar-callback` → `/profile?google_connected=1`.
- Opções (043): enviar trabalhos (ligado), trazer shows (desligado por padrão; **precisa escolher a agenda** — decisão de 30/11: o app não escolhe a principal sozinho para não trazer compromissos pessoais), palavras-chave, aviso de dia ocupado.
- Sincronia: automática a cada 15 min + "Sincronizar agora"; envio imediato ao salvar/excluir.
- Evento vindo do Google (`google_origin='google'`): o app só ajusta data/hora/local lá e nunca reescreve título/descrição, nem apaga no Google.
- Dedupe: chave `data|cliente-ou-título` sem acento; mantém o que tem `google_event_id` (+4) e horas (+2), depois o mais antigo; nunca apaga quem tem horas.
- **OAuth do Google ainda em modo "Testing"** (só usuários de teste cadastrados no GCP conseguem conectar; refresh token de app em Testing vence em ~7 dias — a confirmar se é o motivo de "conexão expirou"). Sair de Testing exige domínio próprio + verificação dos escopos (ideia #24). Rotacionar `GOOGLE_CLIENT_SECRET` pendente (#23).

---

## 14. IA (Gemini)

| Uso | Função | Gatilho no app | Dados que saem para o Google |
|---|---|---|---|
| Roadie (chat + voz) | ai-chat | tela `/roadie`, dock | Retrato da conta: trabalhos, clientes, valores, despesas, MEI, nome |
| Ler mensagem/credencial | analyze-job | "Preencher com IA" (só quando o usuário toca) | Texto colado ou foto da credencial + nomes dos clientes |
| Ler recibo | analyze-receipt | foto no formulário de despesa | Foto do recibo |
| Ler NF-e | analyze-nfe | anexar PDF da nota | PDF da nota + nome/CNPJ/valor do cliente |

- Modelo `gemini-2.5-flash` em todas, `thinkingBudget: 0`. 429 do Gemini → mensagem "IA ocupada" (só na versão local).
- Sem chave: Roadie responde local; as outras devolvem 503.
- Termos de uso de dados dependem do plano da chave (gratuito pode usar dados para melhorar produtos — a confirmar qual plano está em uso).

---

## 15. Catálogo de empresas / CNPJ

- Global e compartilhado (todas as contas): ao cadastrar cliente-empresa, o app busca (CNPJ ou nome) via `search-company` ou direto do celular (`src/lib/cnpjSearch.js`: open.cnpja.com primeiro, BrasilAPI no CNPJ), cria/acha `companies` e liga `clients.company_id`.
- Regras do banco: §4 companies. Decisão do Guih (29/11): "agregar o máximo de infos… chega pra mim só dar o ok". Admin em `/admin/empresas` (só dono): sugestões, histórico, "Conferir na Receita", aba "Completar".
- NF-e analisada completa a razão social (`source='nfe'`).
- Logo: `https://logo.clearbit.com/<domínio>` (do site ou e-mail). O serviço gratuito do Clearbit Logo foi anunciado como descontinuado (a confirmar se ainda responde); se cair, o app mostra a inicial/cor.

---

## 16. Integrações externas — o que acontece quando cada uma cai

| Serviço | Para quê | Se cair / falhar |
|---|---|---|
| Supabase (REST/Auth) | Tudo | Online lento: 20 s e "Tentar de novo"; sem rede: lê espelho + fila offline; login novo impossível; sair funciona (`scope: local`) |
| Supabase Realtime | Atualizar outros aparelhos | Silencioso; dados atualizam no próximo refetch/reconexão |
| Supabase Storage | Fotos, recibos, NF-e, logos | Upload falha com mensagem; IA de recibo/NF-e não roda; links antigos podem não abrir |
| pg_cron / pg_net | Push e sync Google | Sem avisos e sem sync automático; nada quebra no app |
| Google Gemini | Roadie, ler job/recibo/NF-e | Roadie usa respostas locais; recibo/job/NF-e: erro, usuário preenche à mão |
| Google OAuth/Calendar | Agenda | Erro gravado em `google_last_sync_error` e mostrado no Perfil; token revogado → desconecta sozinho; trabalhos no app intactos; envio pendente sai na próxima rodada |
| Web Push (FCM/APNs) | Avisos | Aviso perdido; assinatura 404/410 é apagada; não é reenviado no mesmo dia só se tiver sido entregue |
| BrasilAPI / open.cnpja | Busca de CNPJ | Lista vazia; usuário digita à mão |
| Clearbit Logo | Logo da empresa | Imagem quebrada → fallback visual (a confirmar em todas as telas) |
| Nominatim (OSM) | Endereço ↔ coordenada (mapa, "Minha estrada") | Sem coordenada; trabalho salva sem lat/lng; limite de uso do OSM (1 req/s) |
| Pwned Passwords | Bloquear senha vazada no cadastro/troca | Não bloqueia (passa) |
| wa.me (WhatsApp) | Cobrança, disponibilidade | Só abre link; sem dependência de servidor |
| Vercel | Hospedar o app | App instalado abre do cache do SW; navegador novo não abre |

---

## 17. Auth, Vercel e variáveis de ambiente

### 17.1 Auth
- E-mail + senha (`signInWithPassword`, `signUp` com redirect `/auth/callback`), recuperar senha (`/auth/callback?type=recovery` → `/reset-password`), botão Google (`signInWithOAuth`, `SocialLoginButtons.jsx`; o provedor Google não está ligado no `config.toml` local — produção a confirmar).
- `config.toml` (local, espelhado na nuvem por `npm run supabase:auth-push`): `site_url` Vercel, redirects localhost + Vercel, JWT 1 h, cadastro aberto, **confirmação de e-mail desligada**, senha mínima 6, MFA (TOTP/telefone) desligado, login anônimo desligado.
- Senha vazada: a proteção do Supabase é só no plano Pro → feito no app com Pwned Passwords (k-anonymity, 29/11).
- Dono do app: `profiles.role='owner'` (RLS). `VITE_OWNER_EMAIL` só mostra itens de UI.

### 17.2 Vercel (`vercel.json`)
- `npm run build` → `dist`, framework vite, **rewrite de tudo para `/index.html`** (SPA). Sem cabeçalhos próprios (sem CSP/X-Frame-Options definidos no repo).
- Produção: `https://backstage-pro-beta.vercel.app`. Deploy só com pedido explícito do Guih.

### 17.3 Variáveis (só nomes)
- **Vercel / `.env.local` (vão para o navegador, são públicas):** `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_VAPID_PUBLIC_KEY`, `VITE_OWNER_EMAIL` (opcional), `VITE_APP_VERSION` (opcional), `VITE_REGIME_POR_DIA` (opcional; padrão ligado), `VITE_REGIME_POR_DIA_DESDE` (citado em `HoursOriginChart.jsx`).
- **Supabase → Edge Functions → Secrets:** `GEMINI_API_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` (opc.), `BACKSTAGE_APP_URL` (opc.), `CRON_SECRET` (opc.), `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (opc.), `SUPABASE_JWT_SECRET` (opc.). Automáticos: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
- **Vault do banco:** `service_role_key` (usado pelos crons).
- **Scripts/testes locais:** `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ACCESS_TOKEN`, `PLAYWRIGHT_BASE_URL`, `BP_CRAWL`, `BP_SAVE_PDF`, `PERF_OUT`.
- Regra: nunca commitar `client_secret_*.json` nem `.env.local`.

---

## 18. Segurança — achados conhecidos e status (02/12)

> Repositório **público**: aqui fica só o status. O detalhe técnico de cada falha ainda aberta ou
> não publicada fica fora do repo (Projeto do claude.ai), até a correção estar no ar.
> Fontes: ata do conselho de 30/11 (`docs/conselho/2026-11-30-reuniao-01.md`), auditorias de 15/10, 22/10 e 28/11, e PRs #33/#34.

Legenda: ✅ no ar · 🟡 corrigido em PR, **aguardando publicação** · ⬜ aberto.

| # | Achado (resumo) | Status (02/12) |
|---|---|---|
| S1 | Listagem pública do bucket | ✅ 037 |
| S2 | Usuário virando dono pelo próprio perfil | ✅ 038 |
| S3 | Edição de empresa alheia no catálogo | ✅ 037/038/051/052 |
| S4 | Dados pessoais na URL do link de fechamento | ✅ 040 |
| S5 | Funções internas chamáveis sem login; `search_path`; RLS initplan | ✅ 054 aplicada em 01/12 |
| S6 | Funções de IA abrindo endereço arbitrário | 🟡 PR #33 (`downloadOwnFile`) |
| S7 | Chave da IA em lugar visível | 🟡 PR #33 (`geminiFetch`) |
| S8 | Erro interno devolvido ao app | 🟡 PR #33 (IA, delete-account). `google-calendar` mantém a mensagem do Google (é mostrada ao usuário) |
| S9 | Cache do service worker com login/links assinados | 🟡 PR #33 |
| S10 | Dados no celular depois de sair | 🟡 PR #33 (`clearDeviceData` + `userStorageKeys`) |
| S11 | Arquivos sensíveis em bucket público | 🟡 PR #34 (bucket `privado`, link assinado, migração dos antigos) |
| S12 | Senha vazada | ✅ checagem no app (29/11); contas antigas não checadas |
| S13 | MFA desligado | ⬜ decisão do Guih |
| S14 | Cadastro aberto + IA sem limite por usuário (custo) | ⬜ limite por usuário a fazer |
| S15 | Busca de empresa sem login de verdade | 🟡 PR #33 |
| S16 | Login com Google (OAuth `state`) | 🟡 PR #33 (`signState`/`verifyState` novos, com validade) |
| S17 | Rotacionar `GOOGLE_CLIENT_SECRET` (#23) | ⬜ |
| S18 | FKs sem índice | ⬜ (advisors) |
| S19 | Cachê na descrição do evento do Google | ⬜ decisão de produto |
| S20 | Contexto do Roadie e documentos vão para o Gemini | ⬜ registrar em Privacidade |
| S21 | Cabeçalhos de segurança na Vercel (CSP, frame) | ⬜ baixo risco |

**Para publicar:** #33 (funções ai-chat, analyze-job, analyze-receipt, analyze-nfe, google-calendar, google-calendar-callback, search-company, delete-account) → 055 → #34 (+ migrar-arquivos-privados) → rodar a migração dos arquivos com `dry_run` primeiro. Só com OK do Guih.

---

## 19. Armadilhas conhecidas

1. **`clients.company` é texto.** Join do catálogo sempre `catalog:companies(...)`. Já derrubou o Início em 30/11.
2. **Colunas legadas NOT NULL** fora das migrações: `events.event_date`, `daily_work.work_date`. Insert direto sem elas falha (o CHEGUEI falhou 5× em 22/10 por isso; 045 protege `work_date`, mas `event_date` depende do app).
3. **`daily_work` tem notas em `notes` e em `description`** (a 035 criou `notes`; textos antigos estão em `description`). Ler os dois.
4. **Migrations do repo ≠ banco real** (034–041 rodadas à mão; tabela `client_interactions` e colunas sem arquivo; 024/053 não existem). Não confiar em `db reset`/`CONSOLIDATED.sql`.
5. **Alias do Vite**: `@/lib/useEvents` é a versão offline; caminho relativo pula o offline.
6. **Gatilhos BEFORE do catálogo rodam em ordem alfabética** — por isso `companies_zz_search_text`. Gatilho novo com nome que venha antes muda o resultado.
7. **Troca de dado em `companies` não dá erro, vira sugestão** — quem testa acha que "não salvou". Até a 051 era descartada em silêncio.
8. **`google_*` não mexe em `updated_at`** (043). Se criar coluna nova que o sync escreve, adicionar na lista `ignored`, senão o envio entra em loop.
9. **Regras do Google duplicadas** (`src/lib/googleSyncRules.js` ↔ `_shared/googleSyncRules.ts`, idem dedupe): mudar só um lado quebra.
10. **Dedupe do Google apaga trabalhos** com mesmo dia + mesmo cliente sem horas — dois turnos do mesmo cliente no mesmo dia podem sumir.
11. **Importação do Google cria cliente com o título do evento** (A17: palavra genérica vira cliente).
12. **Fila offline: última escrita vence**, sem limite de tentativas; item que falha sempre (ex.: coluna inexistente) fica eternamente e gera toast a cada reconexão.
13. **Fila v1 antiga** (antes de 07/11) não é reenviada de propósito (sobrescreveria edições novas).
14. **Edge Functions no ar ≠ disco.** Sempre conferir versão/data com `list_edge_functions` antes de afirmar que algo "está no ar". Ex.: Roadie R1 e categoria do recibo ficaram "não deployados" por dias.
15. **verify_jwt off** em `google-calendar`, `google-calendar-callback`, `send-push-digest` (está no `config.toml`). Deploy sem esse arquivo liga o verify_jwt e **quebra o cron** (a chave do Vault é `sb_secret_…`, não JWT, segundo o RELATORIO) e o callback do Google.
16. **Cron com URL fixa do projeto** e horário em UTC.
17. **`push_sent_log`**: aviso não entregue não é marcado; aviso entregue não repete no mesmo dia (dia de Brasília).
18. **Bucket público**: qualquer link gravado no banco abre sem login; não colocar dado sensível novo nele.
19. **Limite do bucket 5 MB**: foto de celular passa; o app reduz recibo (1600 px) e avatar (512 px). Logos e prints de feedback não são reduzidos.
20. **Sessão vencida** só é tratada em `/rest/v1/`; chamadas de Edge Function com JWT vencido voltam 401 sem renovar (a confirmar se o supabase-js renova antes).
21. **`ai_conversations` existe mas não é usada**; histórico do Roadie é por aparelho.
22. **Nunca rodar SQL em dados de usuário** para "conferir" — consultas de auditoria sempre filtradas por `user_id` (incidente 29/11: "duplicado" era de outra conta).

---

## 20. Perguntas em aberto

1. (Resolvido no PR #33: o state do Google não depende mais de `SUPABASE_JWT_SECRET`.)
2. A lista de tipos permitidos do bucket `backstage` inclui `application/pdf`? (010 só tem imagens; o app envia PDF.)
3. Regras de RLS de `client_interactions` (sem migração) e a origem de `events.checklist_items`/`daily_rate`.
4. Config de Auth na nuvem é igual ao `config.toml` (confirmação de e-mail desligada, senha mínima 6, Google ligado)?
5. Qual plano da chave Gemini (gratuito/pago) — afeta privacidade e limite 429.
6. Timeout do cron das 18h (sem `timeout_milliseconds`) corta a função? Há aviso das 18h perdido nos logs?
7. Quando sai o bucket privado + link temporário (S11) e como migrar os links já gravados (`receipt_url`, `photo_url`, `nfe_arquivo_url`, `logo_url`, `avatar_url`, snapshots de `closing_shares`)?
8. `clearDeviceData` deve também apagar `backstage:user_settings:<id>`, histórico do Roadie e timer? (Parece que sim, pelo objetivo declarado.)
9. Criar migração que registre o estado real (colunas legadas, `client_interactions`) e marcar 034–041 no histórico, para o repo voltar a reproduzir o banco?
10. OAuth do Google em "Testing": é a causa das desconexões periódicas? Plano do domínio próprio.
11. `search-company` deve exigir usuário logado no código e ter limite de uso?
12. Limite de uso por usuário para as funções de IA (por dia) — onde guardar (tabela nova ou `push_sent_log`-like)?
