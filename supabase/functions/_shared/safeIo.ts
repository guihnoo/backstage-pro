// Entradas e saídas seguras das funções de IA (auditoria do conselho, 01/12/2026).
//
// 1) A chave do Gemini vai no cabeçalho x-goog-api-key, nunca na URL: URL aparece em
//    mensagem de erro de rede e em log; cabeçalho não.
// 2) Arquivo do usuário é baixado pelo Storage com o login dele, só da própria pasta
//    (<user_id>/...) e com limite de tamanho. A função não busca mais "qualquer link".
// 3) Erro que volta para o app é genérico; o detalhe fica só no log do servidor.

export const GEMINI_BASE = 'https://generativelanguage.googleapis.com';

export function geminiFetch(path: string, key: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers ?? {});
  headers.set('x-goog-api-key', key);
  return fetch(`${GEMINI_BASE}${path}`, { ...init, headers });
}

export class PublicError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

/** Converte um erro qualquer em resposta segura: só PublicError mostra a mensagem. */
export function safeErrorBody(err: unknown, fallback = 'Não deu para concluir agora. Tente de novo em instantes.') {
  if (err instanceof PublicError) return { status: err.status, body: { error: err.message } };
  console.error('[erro interno]', err instanceof Error ? err.stack ?? err.message : err);
  return { status: 500, body: { error: fallback } };
}

/**
 * Lê bucket e caminho de um link do Storage deste projeto.
 * Aceita só /storage/v1/object/{public|sign|authenticated}/<bucket>/<caminho> do mesmo host.
 */
export function storageRefFromUrl(url: string, supabaseUrl: string): { bucket: string; path: string } | null {
  let parsed: URL;
  let base: URL;
  try {
    parsed = new URL(url);
    base = new URL(supabaseUrl);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' && base.protocol === 'https:') return null;
  if (parsed.host !== base.host) return null;
  const m = parsed.pathname.match(/^\/storage\/v1\/object\/(?:public|sign|authenticated)\/([^/]+)\/(.+)$/);
  if (!m) return null;
  let path: string;
  try {
    path = decodeURIComponent(m[2]);
  } catch {
    return null;
  }
  if (!path || path.split('/').some((p) => p === '..' || p === '.' || p === '')) return null;
  return { bucket: m[1], path };
}

type StorageClient = {
  storage: { from: (bucket: string) => { download: (path: string) => Promise<{ data: Blob | null; error: unknown }> } };
};

/** Baixa um arquivo da pasta do próprio usuário, com limite de tamanho. */
export async function downloadOwnFile(
  supabase: StorageClient,
  userId: string,
  url: string,
  opts: { supabaseUrl: string; buckets: string[]; maxBytes: number; label: string },
): Promise<{ blob: Blob; mimeType: string }> {
  const ref = storageRefFromUrl(url, opts.supabaseUrl);
  if (!ref || !opts.buckets.includes(ref.bucket) || !ref.path.startsWith(`${userId}/`)) {
    throw new PublicError(`Esse ${opts.label} não é um arquivo seu no app.`, 400);
  }
  const { data, error } = await supabase.storage.from(ref.bucket).download(ref.path);
  if (error || !data) {
    console.error('[download]', ref.bucket, error);
    throw new PublicError(`Não deu para abrir o ${opts.label}. Envie de novo.`, 404);
  }
  if (data.size > opts.maxBytes) {
    throw new PublicError(`O ${opts.label} é grande demais para a IA ler.`, 413);
  }
  return { blob: data, mimeType: data.type || 'application/octet-stream' };
}
