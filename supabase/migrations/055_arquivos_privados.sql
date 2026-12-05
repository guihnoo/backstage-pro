-- 055 — Arquivos sensíveis em bucket PRIVADO (conselho, 02/12/2026).
--
-- Antes: recibos, PDFs de NF-e, fotos de trabalho e prints de feedback ficavam no bucket público
-- "backstage". Quem tivesse o link abria sem login.
-- Agora: novos arquivos dessas pastas vão para o bucket "privado". O app só abre com login,
-- trocando o endereço guardado por um link temporário assinado (1 h; no link de fechamento,
-- a mesma validade do link).
-- Pasta: <user_id>/<receipts|nfe|work-photos|feedback|credenciais>/<arquivo>.
-- Logos e fotos de perfil continuam no "backstage" (não são sensíveis).
-- Arquivos antigos: movidos depois pela função "migrar-arquivos-privados" (rodada pelo dono do app).
--
-- Idempotente: pode rodar de novo sem erro.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'privado',
  'privado',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf']
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Cada usuário lê, envia e apaga só na própria pasta. Não há UPDATE: trocar = enviar novo e apagar o antigo.
drop policy if exists privado_dono_le on storage.objects;
create policy privado_dono_le
  on storage.objects for select
  to authenticated
  using (bucket_id = 'privado' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists privado_dono_envia on storage.objects;
create policy privado_dono_envia
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'privado'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (storage.foldername(name))[2] in ('receipts', 'nfe', 'work-photos', 'feedback', 'credenciais')
  );

drop policy if exists privado_dono_apaga on storage.objects;
create policy privado_dono_apaga
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'privado' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- O dono do app lê os prints de feedback para atender os chamados (como no 037).
drop policy if exists privado_dono_app_le_feedback on storage.objects;
create policy privado_dono_app_le_feedback
  on storage.objects for select
  to authenticated
  using (bucket_id = 'privado' and (storage.foldername(name))[2] = 'feedback' and (select public.is_app_owner()));
