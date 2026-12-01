-- 053 — "Produtor / quem chamou" (ideia do usuário Francimar, 30/11/2026)
-- Uma empresa pode ter vários produtores que chamam para o job. Cada usuário guarda os produtores
-- de cada cliente (nome + WhatsApp) e cada trabalho guarda quem chamou.
-- Isolamento: tudo por user_id, como clientes e trabalhos.

create table if not exists public.client_contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  name text not null check (btrim(name) <> ''),
  phone text,
  last_used_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists client_contacts_um_nome_por_cliente
  on public.client_contacts (user_id, client_id, lower(btrim(name)));
create index if not exists client_contacts_client_idx on public.client_contacts (client_id);

alter table public.client_contacts enable row level security;
drop policy if exists client_contacts_dono on public.client_contacts;
create policy client_contacts_dono on public.client_contacts
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

alter table public.events
  add column if not exists producer_id uuid references public.client_contacts(id) on delete set null,
  add column if not exists producer_name text;
create index if not exists events_producer_idx on public.events (producer_id);

-- O cliente do produtor tem de ser do mesmo usuário
create or replace function public.client_contacts_conferir()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  new.name := btrim(new.name);
  new.phone := nullif(btrim(coalesce(new.phone, '')), '');
  new.updated_at := now();
  if not exists (select 1 from public.clients c where c.id = new.client_id and c.user_id = new.user_id) then
    raise exception 'Cliente não encontrado';
  end if;
  return new;
end;
$$;
drop trigger if exists client_contacts_conferir on public.client_contacts;
create trigger client_contacts_conferir before insert or update on public.client_contacts
  for each row execute function public.client_contacts_conferir();

-- Trabalho com nome de produtor: liga ao produtor do cliente (cria se for novo, inclusive offline)
create or replace function public.events_ligar_produtor()
returns trigger language plpgsql set search_path = public, pg_temp as $$
declare
  nome text := nullif(btrim(coalesce(new.producer_name, '')), '');
  pid uuid;
begin
  if nome is null or new.client_id is null then
    new.producer_name := nome;
    new.producer_id := null;
    return new;
  end if;
  new.producer_name := nome;
  -- produtor escolhido da lista: confere se é do mesmo cliente e usuário
  if new.producer_id is not null then
    select id into pid from public.client_contacts
      where id = new.producer_id and user_id = new.user_id and client_id = new.client_id;
  end if;
  if pid is null then
    select id into pid from public.client_contacts
      where user_id = new.user_id and client_id = new.client_id and lower(name) = lower(nome);
  end if;
  if pid is null then
    insert into public.client_contacts (user_id, client_id, name)
      values (new.user_id, new.client_id, nome)
      on conflict (user_id, client_id, lower(btrim(name))) do nothing
      returning id into pid;
    if pid is null then
      select id into pid from public.client_contacts
        where user_id = new.user_id and client_id = new.client_id and lower(name) = lower(nome);
    end if;
  end if;
  new.producer_id := pid;
  update public.client_contacts set last_used_at = now() where id = pid;
  return new;
end;
$$;
drop trigger if exists events_ligar_produtor on public.events;
create trigger events_ligar_produtor before insert or update of producer_name, producer_id, client_id on public.events
  for each row execute function public.events_ligar_produtor();

-- Renomear o produtor atualiza o nome nos trabalhos dele
create or replace function public.client_contacts_renomear()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if new.name is distinct from old.name then
    update public.events set producer_name = new.name
      where producer_id = new.id and user_id = new.user_id;
  end if;
  return new;
end;
$$;
drop trigger if exists client_contacts_renomear on public.client_contacts;
create trigger client_contacts_renomear after update of name on public.client_contacts
  for each row execute function public.client_contacts_renomear();

-- O "Contato" de cada empresa vira o primeiro produtor dela (nada se perde)
insert into public.client_contacts (user_id, client_id, name)
select c.user_id, c.id, btrim(c.contact_person)
from public.clients c
where btrim(coalesce(c.contact_person, '')) <> ''
  and coalesce(c.client_type, 'empresa') <> 'pessoa'
on conflict (user_id, client_id, lower(btrim(name))) do nothing;
