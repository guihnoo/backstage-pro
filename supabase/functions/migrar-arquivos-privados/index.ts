import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// Move arquivos SENSÍVEIS antigos do bucket público "backstage" para o privado "privado"
// (segurança, conselho 02/12/2026). Só o dono do app pode rodar.
//
// Para cada linha com link público de recibo, NF-e, foto de trabalho ou print de feedback:
//   1) baixa do "backstage";  2) envia para o "privado" no MESMO caminho;
//   3) troca o link na linha pelo endereço "authenticated";  4) só então apaga o antigo.
// Se qualquer passo falha, a linha fica como estava (o link antigo continua abrindo).
//
// Corpo: { dry_run?: boolean (padrão true), limit?: number (padrão 50, máx. 200) }
// Rodar primeiro com dry_run, conferir os números, depois em lotes até "restantes: 0".

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const FROM = 'backstage';
const TO = 'privado';
const FOLDERS = ['receipts', 'nfe', 'work-photos', 'feedback'];

const TARGETS = [
  { table: 'expenses', column: 'receipt_url', folder: 'receipts' },
  { table: 'events', column: 'nfe_arquivo_url', folder: 'nfe' },
  { table: 'daily_work', column: 'photo_url', folder: 'work-photos' },
  { table: 'feedback', column: 'screenshot_url', folder: 'feedback' },
] as const;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}

function legacyPath(url: string, base: string): string | null {
  try {
    const u = new URL(url);
    if (u.host !== new URL(base).host) return null;
    const prefix = `/storage/v1/object/public/${FROM}/`;
    if (!u.pathname.startsWith(prefix)) return null;
    const path = decodeURIComponent(u.pathname.slice(prefix.length));
    const parts = path.split('/');
    if (parts.some((p) => p === '' || p === '.' || p === '..')) return null;
    if (!FOLDERS.includes(parts[1])) return null;
    return path;
  } catch {
    return null;
  }
}

function privateUrl(base: string, path: string) {
  return `${base.replace(/\/+$/, '')}/storage/v1/object/authenticated/${TO}/${path.split('/').map(encodeURIComponent).join('/')}`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const base = Deno.env.get('SUPABASE_URL') ?? '';
  const authClient = createClient(base, Deno.env.get('SUPABASE_ANON_KEY') ?? '', {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: { user } } = await authClient.auth.getUser();
  if (!user) return json({ error: 'Não autorizado' }, 401);
  const { data: isOwner } = await authClient.rpc('is_app_owner');
  if (isOwner !== true) return json({ error: 'Só o dono do app pode rodar esta migração.' }, 403);

  const body = await req.json().catch(() => ({}));
  const dryRun = body?.dry_run !== false;
  const limit = Math.min(Math.max(Number(body?.limit) || 50, 1), 200);

  const svc = createClient(base, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '');
  const report: Record<string, { pendentes: number; movidos: number; falhas: number }> = {};
  let budget = limit;

  for (const { table, column, folder } of TARGETS) {
    const pattern = `%/storage/v1/object/public/${FROM}/%/${folder}/%`;
    const { count } = await svc.from(table).select('id', { count: 'exact', head: true }).like(column, pattern);
    const r = { pendentes: count ?? 0, movidos: 0, falhas: 0 };
    report[`${table}.${column}`] = r;
    if (dryRun || budget <= 0 || !count) continue;

    const { data: rows, error } = await svc.from(table).select(`id, ${column}`).like(column, pattern).limit(budget);
    if (error || !rows) {
      console.error('[listar]', table, error);
      continue;
    }
    for (const row of rows as Record<string, string>[]) {
      budget -= 1;
      const oldUrl = row[column];
      const path = legacyPath(oldUrl, base);
      if (!path) continue; // logo, foto de perfil ou link estranho: fica onde está
      try {
        const { data: blob, error: dlErr } = await svc.storage.from(FROM).download(path);
        if (dlErr || !blob) throw dlErr ?? new Error('download vazio');
        const { error: upErr } = await svc.storage.from(TO).upload(path, blob, {
          contentType: blob.type || undefined, upsert: true,
        });
        if (upErr) throw upErr;
        const newUrl = privateUrl(base, path);
        const { error: updErr } = await svc.from(table).update({ [column]: newUrl }).eq('id', row.id).eq(column, oldUrl);
        if (updErr) throw updErr;
        // Outras linhas podem apontar para o mesmo arquivo (ex.: duplicado): só apaga se ninguém mais usa.
        const { count: stillUsed } = await svc.from(table).select('id', { count: 'exact', head: true }).eq(column, oldUrl);
        if (!stillUsed) await svc.storage.from(FROM).remove([path]);
        r.movidos += 1;
      } catch (err) {
        console.error('[mover]', table, row.id, err);
        r.falhas += 1;
      }
    }
  }

  const restantes = Object.values(report).reduce((s, r) => s + r.pendentes - r.movidos, 0);
  return json({ success: true, dry_run: dryRun, relatorio: report, restantes });
});
