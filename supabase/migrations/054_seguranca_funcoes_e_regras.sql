-- 054 — Segurança do banco (conselho open source, 01/12/2026). Não muda o que o usuário vê.
--
-- 1) Funções internas deixam de ser chamáveis sem login (anon). No Supabase, "revoke from public"
--    não basta: anon e authenticated recebem EXECUTE direto. Continuam abertas para anon, de
--    propósito, só as duas do link de fechamento (ver_link_fechamento e avisar_pagamento_fechamento),
--    protegidas por token de 48+ caracteres.
--    Funções de gatilho (companies_registrar_historico, rls_auto_enable) não precisam de EXECUTE
--    de ninguém para rodar como gatilho: o Postgres confere a permissão só ao criar o gatilho.
-- 2) search_path fixo nas funções que rodam com poder de dono (SECURITY DEFINER) e na de updated_at.
-- 3) Regras de acesso (RLS) com (select auth.uid()): o Postgres calcula o usuário uma vez por
--    consulta em vez de uma vez por linha. Mesmo resultado, mais rápido com muitos trabalhos.
-- 4) As regras "Owner ..." de feedback passam a valer só para quem está logado.
--
-- Idempotente: pode rodar de novo sem erro.

-- ---------- 1) Funções fora do alcance de quem não está logado ----------
revoke execute on function public.is_app_owner() from anon, public;
revoke execute on function public.nomes_usuarios_para_dono(uuid[]) from anon, public;
revoke execute on function public.revisar_sugestao_empresa(bigint, boolean) from anon, public;
revoke execute on function public.companies_registrar_historico() from anon, authenticated, public;
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    execute 'revoke execute on function public.rls_auto_enable() from anon, authenticated, public';
  end if;
end $$;

-- ---------- 2) search_path fixo ----------
alter function public.update_updated_at_column() set search_path = pg_catalog, public;
alter function public.is_app_owner() set search_path = public, pg_temp;
alter function public.ver_link_fechamento(text) set search_path = public, pg_temp;
alter function public.avisar_pagamento_fechamento(text) set search_path = public, pg_temp;
alter function public.criar_link_fechamento(uuid, jsonb, integer) set search_path = public, pg_temp;
alter function public.events_touch_updated_at() set search_path = public, pg_temp;

-- ---------- 3) auth.uid() calculado uma vez por consulta ----------
do $$
declare
  r record;
  v_using text;
  v_check text;
  v_sql text;
begin
  for r in
    select n.nspname as schemaname, c.relname as tablename, p.polname as policyname,
           pg_get_expr(p.polqual, p.polrelid) as qual,
           pg_get_expr(p.polwithcheck, p.polrelid) as with_check
    from pg_policy p
    join pg_class c on c.oid = p.polrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('public', 'storage')
  loop
    v_using := r.qual;
    v_check := r.with_check;
    if v_using is not null and v_using ~ 'auth\.uid\(\)' and v_using !~* 'select auth\.uid\(\)' then
      v_using := regexp_replace(v_using, 'auth\.uid\(\)', '(select auth.uid())', 'g');
    else
      v_using := null;
    end if;
    if v_check is not null and v_check ~ 'auth\.uid\(\)' and v_check !~* 'select auth\.uid\(\)' then
      v_check := regexp_replace(v_check, 'auth\.uid\(\)', '(select auth.uid())', 'g');
    else
      v_check := null;
    end if;
    if v_using is null and v_check is null then
      continue;
    end if;
    v_sql := format('alter policy %I on %I.%I', r.policyname, r.schemaname, r.tablename);
    if v_using is not null then
      v_sql := v_sql || format(' using (%s)', v_using);
    end if;
    if v_check is not null then
      v_sql := v_sql || format(' with check (%s)', v_check);
    end if;
    execute v_sql;
  end loop;
end $$;

-- ---------- 4) Regras do dono do app só para quem está logado ----------
do $$
begin
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'feedback' and policyname = 'Owner vê todos os feedbacks') then
    execute 'alter policy "Owner vê todos os feedbacks" on public.feedback to authenticated';
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'feedback' and policyname = 'Owner atualiza feedbacks') then
    execute 'alter policy "Owner atualiza feedbacks" on public.feedback to authenticated';
  end if;
end $$;
