import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// Move arquivos SENSÍVEIS antigos do bucket público "backstage" para o privado "privado"
// (segurança, conselho 02/12/2026). Só o dono do app pode rodar.
//
// Para cada linha com link público de recibo, NF-e, foto de trabalho ou print de feedback:
//   1) baixa do "backstage";  2) envia para o "privado" no MESMO caminho;
//   3) NF-e: troca o link nos fechamentos ainda válidos por link assinado que vence junto;
//   4) apaga o antigo (se nenhuma outra linha usa);  5) troca o link na linha pelo endereço "authenticated".
// Se qualquer passo até o 4 falha, a linha fica com o link antigo e a próxima rodada tenta de novo
// (inclusive apagar o público: falha ao apagar não some do relatório — revisão Codex no PR #40).
// Se só o passo 5 falha, o arquivo já está no privado e a próxima rodada religa o endereço.
//
// Se o link antigo voltou para a linha (formulário aberto ou edição offline salva depois da migração)
// e o arquivo já está no "privado", só religa o endereço (revisão completa 05/12).
//
// Corpo: { dry_run?: boolean (padrão true), limit?: number (padrão 50, máx. 200),
//          cursores?: { "<tabela>.<coluna>": "<último id>" } }
// Rodar primeiro com dry_run, conferir os números, depois em lotes passando os "cursores" devolvidos,
// até "restantes: 0" (ou só sobrarem "falhas", que ficam listadas para conferir).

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

// Links de fechamento já enviados guardam o link público da NF-e no snapshot. Antes de apagar o
// arquivo antigo, troca esse link por um link assinado do "privado" que vence junto com o link
// de fechamento (revisão Codex no PR #34). Links vencidos ou revogados não abrem mais: ficam como estão.
// deno-lint-ignore no-explicit-any
async function refreshClosingSnapshots(svc: any, oldUrl: string, path: string) {
  const { data: shares, error } = await svc
    .from('closing_shares')
    .select('id, snapshot, expires_at')
    .eq('snapshot->nfe->>fileUrl', oldUrl)
    .is('revoked_at', null)
    .gt('expires_at', new Date().toISOString());
  if (error) throw error;
  for (const share of shares ?? []) {
    const secs = Math.max(60, Math.ceil((new Date(share.expires_at).getTime() - Date.now()) / 1000) + 3600);
    const { data: signed, error: signErr } = await svc.storage.from(TO).createSignedUrl(path, secs);
    if (signErr || !signed?.signedUrl) throw signErr ?? new Error('link assinado vazio');
    const snapshot = { ...share.snapshot, nfe: { ...(share.snapshot?.nfe ?? {}), fileUrl: signed.signedUrl } };
    const { error: updErr } = await svc.from('closing_shares').update({ snapshot }).eq('id', share.id);
    if (updErr) throw updErr;
  }
  return (shares ?? []).length;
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
  type Linha = {
    pendentes: number; movidos: number; religados: number; ignorados: number; falhas: number;
    publico_nao_apagado: number; links_fechamento?: number; ids_com_falha: string[];
  };
  const report: Record<string, Linha> = {};
  const cursoresIn: Record<string, string> = (body?.cursores && typeof body.cursores === 'object') ? body.cursores : {};
  const cursores: Record<string, string | null> = {};
  let budget = limit;

  for (const { table, column, folder } of TARGETS) {
    const key = `${table}.${column}`;
    const pattern = `%/storage/v1/object/public/${FROM}/%/${folder}/%`;
    const { count } = await svc.from(table).select('id', { count: 'exact', head: true }).like(column, pattern);
    const r: Linha = {
      pendentes: count ?? 0, movidos: 0, religados: 0, ignorados: 0, falhas: 0, publico_nao_apagado: 0, ids_com_falha: [],
    };
    report[key] = r;
    let cursor: string | null = typeof cursoresIn[key] === 'string' ? cursoresIn[key] : null;
    cursores[key] = cursor;
    if (dryRun || !count) continue;

    // Em ordem de id, com cursor: linhas que falham sempre não gastam o lote das próximas rodadas.
    while (budget > 0) {
      let q = svc.from(table).select(`id, ${column}`).like(column, pattern).order('id', { ascending: true }).limit(budget);
      if (cursor) q = q.gt('id', cursor);
      const { data: rows, error } = await q;
      if (error || !rows) {
        console.error('[listar]', table, error);
        break;
      }
      if (!rows.length) {
        cursor = null; // chegou ao fim desta tabela
        break;
      }
      for (const row of rows as Record<string, string>[]) {
        budget -= 1;
        cursor = row.id;
        const oldUrl = row[column];
        const path = legacyPath(oldUrl, base);
        if (!path) {
          r.ignorados += 1; // logo, foto de perfil ou link de outro lugar: fica onde está
          continue;
        }
        try {
          const { data: blob, error: dlErr } = await svc.storage.from(FROM).download(path);
          let relink = false;
          if (dlErr || !blob) {
            // O público já foi apagado numa rodada anterior? Se o arquivo está no privado, só religa.
            const { data: priv } = await svc.storage.from(TO).download(path);
            if (!priv) throw dlErr ?? new Error('arquivo não está em nenhum dos dois buckets');
            relink = true;
          } else {
            const { error: upErr } = await svc.storage.from(TO).upload(path, blob, {
              contentType: blob.type || undefined, upsert: true,
            });
            if (upErr) throw upErr;
          }
          if (folder === 'nfe') {
            // Antes de trocar a linha: se falhar, nada muda e o link de fechamento continua abrindo.
            r.links_fechamento = (r.links_fechamento ?? 0) + await refreshClosingSnapshots(svc, oldUrl, path);
          }
          {
            // Outras linhas podem apontar para o mesmo arquivo (ex.: duplicado): só apaga se ninguém mais usa.
            // A última linha a ser migrada apaga. Apagar ANTES de trocar a linha: se falhar, a linha continua
            // com o link público e entra de novo na próxima rodada. Também ao religar: se o download do
            // público falhou por instabilidade, a cópia pública não fica esquecida (apagar o que não existe não dá erro).
            const { count: others, error: cntErr } = await svc.from(table).select('id', { count: 'exact', head: true })
              .eq(column, oldUrl).neq('id', row.id);
            if (cntErr) throw cntErr;
            if (!others) {
              const { error: rmErr } = await svc.storage.from(FROM).remove([path]);
              if (rmErr) {
                r.publico_nao_apagado += 1;
                throw rmErr;
              }
            }
          }
          const newUrl = privateUrl(base, path);
          const { error: updErr } = await svc.from(table).update({ [column]: newUrl }).eq('id', row.id).eq(column, oldUrl);
          if (updErr) throw updErr;
          if (relink) {
            r.religados += 1;
            continue;
          }
          r.movidos += 1;
        } catch (err) {
          console.error('[mover]', table, row.id, err);
          r.falhas += 1;
          if (r.ids_com_falha.length < 20) r.ids_com_falha.push(row.id);
        }
      }
    }
    cursores[key] = cursor;
  }

  const restantes = Object.values(report).reduce((s, r) => s + r.pendentes - r.movidos - r.religados, 0);
  return json({ success: true, dry_run: dryRun, relatorio: report, restantes, cursores });
});
