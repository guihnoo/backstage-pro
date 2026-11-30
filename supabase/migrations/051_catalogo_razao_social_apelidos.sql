-- 051 — Catálogo de empresas: razão social, apelidos, busca por qualquer nome e
-- toda troca de dado existente vira sugestão para o dono aprovar (antes era descartada em silêncio).
-- Decisão do Guih em 29/11/2026: "agregar o máximo de infos… chega pra mim só dar o ok e aprovar".
-- Regras: completar campo vazio continua automático (CNPJ só se válido); telefone/e-mail só o criador muda;
-- dono do app e aprovação de sugestão passam direto.

-- 1) Novos campos -------------------------------------------------------------
alter table public.companies add column if not exists legal_name text;              -- razão social (Receita / nota)
alter table public.companies add column if not exists aliases text[] not null default '{}'; -- como o pessoal chama
alter table public.companies add column if not exists search_text text;              -- todos os nomes, minúsculo e sem acento

alter table public.company_suggestions add column if not exists source text not null default 'usuario';

alter table public.company_suggestions drop constraint if exists company_suggestions_field_check;
alter table public.company_suggestions add constraint company_suggestions_field_check
  check (field in ('name', 'trading_name', 'legal_name', 'aliases', 'logo_url', 'cnpj', 'city', 'state',
                   'address', 'website', 'cnae', 'porte', 'status'));

alter table public.company_suggestions drop constraint if exists company_suggestions_source_check;
alter table public.company_suggestions add constraint company_suggestions_source_check
  check (source in ('usuario', 'receita', 'nfe'));

-- Vários apelidos do mesmo usuário podem ficar pendentes ao mesmo tempo.
drop index if exists public.company_suggestions_uma_pendente;
create unique index if not exists company_suggestions_uma_pendente
  on public.company_suggestions (company_id, suggested_by, field, suggested_value) where status = 'pendente';

-- 2) Texto de busca --------------------------------------------------------------
create or replace function public.bp_sem_acento(p text)
returns text language sql immutable set search_path = pg_catalog as $$
  select lower(translate(coalesce(p, ''),
    'áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ',
    'aaaaaeeeeiiiiooooouuuucaaaaaeeeeiiiiooooouuuuc'));
$$;

create or replace function public.companies_zz_search_text()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  new.search_text := public.bp_sem_acento(concat_ws(' ',
    new.name, new.trading_name, new.legal_name, array_to_string(new.aliases, ' '), new.cnpj));
  return new;
end;
$$;

-- "zz" no nome: roda depois de companies_somente_enriquecer (gatilhos BEFORE rodam em ordem alfabética).
drop trigger if exists companies_zz_search_text on public.companies;
create trigger companies_zz_search_text
  before insert or update on public.companies
  for each row execute function public.companies_zz_search_text();

update public.companies set search_text = public.bp_sem_acento(concat_ws(' ',
  name, trading_name, legal_name, array_to_string(aliases, ' '), cnpj));

create index if not exists companies_search_text_idx on public.companies (search_text);

-- 3) Proteção: preencher vazio é livre; trocar o que existe vira sugestão ------------------
create or replace function public.companies_somente_enriquecer()
returns trigger language plpgsql set search_path = public, pg_temp as $$
declare
  o jsonb := to_jsonb(old);
  n jsonb := to_jsonb(new);
  f text;
  ov text;
  nv text;
  origem text;
  apelido text;
  nomes text[];
  campos text[] := array['name','trading_name','legal_name','cnpj','city','state','address',
                         'website','logo_url','cnae','porte','status'];
begin
  if public.is_app_owner() or current_setting('bp.aprovando', true) = 'sim' then
    return new;
  end if;

  origem := case
    when n->>'source' in ('brasilapi', 'cnpja') then 'receita'
    when n->>'source' = 'nfe' then 'nfe'
    else 'usuario' end;

  foreach f in array campos loop
    ov := nullif(btrim(coalesce(o->>f, '')), '');
    nv := nullif(btrim(coalesce(n->>f, '')), '');
    if f = 'cnpj' and nv is not null then
      nv := case when public.cnpj_valido(nv) then regexp_replace(nv, '\D', '', 'g') else null end;
    end if;

    if ov is null then
      -- Campo vazio: completa (ou mantém vazio se o valor não serve).
      n := jsonb_set(n, array[f], coalesce(to_jsonb(nv), 'null'::jsonb));
    elsif nv is not null and nv is distinct from ov then
      -- Troca de valor existente: guarda como sugestão e mantém o atual.
      begin
        insert into public.company_suggestions (company_id, suggested_by, field, current_value, suggested_value, source)
        values (old.id, auth.uid(), f, ov, nv, origem);
      exception when unique_violation then null;
      end;
      n := jsonb_set(n, array[f], to_jsonb(ov));
    else
      n := jsonb_set(n, array[f], to_jsonb(ov));
    end if;
  end loop;

  -- Apelidos novos viram sugestão (o que já é um dos nomes da empresa é ignorado).
  nomes := array(select public.bp_sem_acento(x) from unnest(
    array[old.name, old.trading_name, old.legal_name] || coalesce(old.aliases, '{}')) x where x is not null);
  foreach apelido in array coalesce(new.aliases, '{}') loop
    apelido := btrim(apelido);
    if apelido <> '' and not (public.bp_sem_acento(apelido) = any(nomes)) then
      begin
        insert into public.company_suggestions (company_id, suggested_by, field, current_value, suggested_value, source)
        values (old.id, auth.uid(), 'aliases', array_to_string(old.aliases, ', '), apelido, origem);
      exception when unique_violation then null;
      end;
    end if;
  end loop;

  new := jsonb_populate_record(new, n);
  new.aliases    := old.aliases;
  new.created_by := old.created_by;
  new.verified   := old.verified;
  new.created_at := old.created_at;
  new.source     := old.source;
  -- Telefone e e-mail: só quem criou a empresa altera (regra 6).
  if old.created_by is null or auth.uid() is distinct from old.created_by then
    new.phone := old.phone;
    new.email := old.email;
  end if;
  return new;
end;
$$;

-- 4) Aprovar sugestão (só o dono): campos permitidos + apelido entra na lista --------------
create or replace function public.revisar_sugestao_empresa(p_id bigint, p_aprovar boolean)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  s public.company_suggestions;
begin
  if not public.is_app_owner() then
    raise exception 'Somente o dono do app pode revisar sugestoes';
  end if;
  select * into s from public.company_suggestions where id = p_id and status = 'pendente' for update;
  if not found then
    raise exception 'Sugestao nao encontrada ou ja revisada';
  end if;
  if p_aprovar then
    if s.field not in ('name','trading_name','legal_name','aliases','logo_url','cnpj','city','state',
                       'address','website','cnae','porte','status') then
      raise exception 'Campo nao permitido';
    end if;
    if s.field = 'cnpj' and not public.cnpj_valido(s.suggested_value) then
      raise exception 'CNPJ invalido';
    end if;
    perform set_config('bp.aprovando', 'sim', true);
    if s.field = 'aliases' then
      update public.companies
         set aliases = case when s.suggested_value = any(aliases) then aliases else aliases || s.suggested_value end
       where id = s.company_id;
    else
      execute format('update public.companies set %I = $1 where id = $2', s.field)
        using case when s.field = 'cnpj' then regexp_replace(s.suggested_value, '\D', '', 'g') else s.suggested_value end,
              s.company_id;
    end if;
    perform set_config('bp.aprovando', '', true);
  end if;
  update public.company_suggestions
     set status = case when p_aprovar then 'aprovada' else 'recusada' end, reviewed_at = now()
   where id = p_id;
end;
$$;

-- 5) Histórico também registra razão social e apelidos -----------------------------------
create or replace function public.companies_registrar_historico()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  campo text;
  antes text;
  depois text;
  campos text[] := array['name','trading_name','legal_name','aliases','cnpj','city','state','address','phone','email',
                         'website','logo_url','cnae','porte','status','source','verified'];
begin
  if tg_op = 'INSERT' then
    insert into public.company_changes (company_id, changed_by, action, field, new_value)
    values (new.id, auth.uid(), 'criou', 'name', new.name);
    return new;
  end if;
  foreach campo in array campos loop
    execute format('select ($1).%I::text, ($2).%I::text', campo, campo) into antes, depois using old, new;
    if antes is distinct from depois then
      insert into public.company_changes (company_id, changed_by, action, field, old_value, new_value)
      values (new.id, auth.uid(),
              case when current_setting('bp.aprovando', true) = 'sim' then 'aprovou_sugestao'
                   when coalesce(antes, '') = '' or antes = '{}' then 'preencheu' else 'alterou' end,
              campo, antes, depois);
    end if;
  end loop;
  return new;
end;
$$;
