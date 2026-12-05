-- 056 — Credencial do evento (conselho, ata de 30/11 e decisões de 02/12/2026).
--
-- A foto da credencial (crachá, pulseira, QR de acesso) fica guardada no trabalho, no bucket
-- PRIVADO "privado" (migração 055), na pasta <user_id>/credenciais/. O app abre por link
-- assinado e guarda uma cópia no celular para mostrar sem internet.
-- Decisões: 1 foto por trabalho; a IA só lê quando o usuário toca "Preencher com IA".
--
-- ADITIVA e idempotente: só cria duas colunas vazias. Depende da 055 (bucket e regras).

alter table public.events
  add column if not exists credential_url text,
  add column if not exists credential_updated_at timestamptz;

comment on column public.events.credential_url is
  'Foto da credencial do evento: endereço "authenticated" do bucket privado (<user_id>/credenciais/...). Abre só com login.';

-- O endereço guardado precisa ser um arquivo da pasta do próprio dono do trabalho.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'events_credential_url_dono') then
    alter table public.events
      add constraint events_credential_url_dono check (
        credential_url is null
        or credential_url ~ ('/storage/v1/object/authenticated/privado/' || user_id::text || '/credenciais/[^/]+$')
      ) not valid;
  end if;
end $$;
