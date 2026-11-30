-- 052 — Catálogo: ajustes da revisão do PR #20 (29/11/2026).
-- 1) Busca ignora pontuação, igual ao app (searchNormalize): "Acme (Brasil)" ~ "acme brasil".
-- 2) Origem da sugestão: Receita/nota só quando a própria alteração trouxe essa origem; apelido é sempre "usuario".

create or replace function public.bp_busca(p text)
returns text language sql immutable set search_path = pg_catalog as $$
  select btrim(regexp_replace(public.bp_sem_acento(p), '[^a-z0-9]+', ' ', 'g'));
$$;

create or replace function public.companies_zz_search_text()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  new.search_text := public.bp_busca(concat_ws(' ',
    new.name, new.trading_name, new.legal_name, array_to_string(new.aliases, ' '), new.cnpj));
  return new;
end;
$$;

update public.companies set search_text = public.bp_busca(concat_ws(' ',
  name, trading_name, legal_name, array_to_string(aliases, ' '), cnpj));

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

  -- Origem da troca: só conta Receita/nota quando ESTA alteração trouxe essa origem
  -- (source mudou); senão é algo digitado por usuário. Apelido é sempre do usuário.
  origem := case
    when (n->>'source') is distinct from (o->>'source') and n->>'source' in ('brasilapi', 'cnpja') then 'receita'
    when (n->>'source') is distinct from (o->>'source') and n->>'source' = 'nfe' then 'nfe'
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
  nomes := array(select public.bp_busca(x) from unnest(
    array[old.name, old.trading_name, old.legal_name] || coalesce(old.aliases, '{}')) x where x is not null);
  foreach apelido in array coalesce(new.aliases, '{}') loop
    apelido := btrim(apelido);
    if apelido <> '' and not (public.bp_busca(apelido) = any(nomes)) then
      begin
        insert into public.company_suggestions (company_id, suggested_by, field, current_value, suggested_value, source)
        values (old.id, auth.uid(), 'aliases', array_to_string(old.aliases, ', '), apelido, 'usuario');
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

