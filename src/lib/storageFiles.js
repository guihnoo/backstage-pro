// Arquivos sensíveis (recibos, NF-e, fotos de trabalho, prints de feedback) ficam no bucket
// PRIVADO "privado" (segurança, conselho 02/12/2026). O banco guarda um endereço "authenticated"
// que só funciona com login; para mostrar ou baixar, o app troca por um link temporário assinado.
//
// Arquivos antigos no bucket público "backstage" continuam abrindo pelo link que já está gravado,
// até a migração dos arquivos (função migrar-arquivos-privados) movê-los para cá.
import { useEffect, useState } from 'react';

// Import tardio: a página pública de fechamento usa este arquivo sem carregar o cliente do Supabase.
async function defaultClient() {
  return (await import('./supabase')).supabase;
}

export const PRIVATE_BUCKET = 'privado';
export const LEGACY_PUBLIC_BUCKET = 'backstage';

/** Pastas que guardam arquivo sensível: vão para o bucket privado. */
export const PRIVATE_FOLDERS = new Set(['receipts', 'nfe', 'work-photos', 'feedback', 'credenciais']);

const SIGNED_TTL_SECONDS = 60 * 60; // 1 h
const CACHE_MARGIN_MS = 5 * 60 * 1000; // renova 5 min antes de vencer
const signedCache = new Map(); // path -> { url, expiresAt }

function supabaseBaseUrl() {
  try {
    return String(import.meta.env?.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
  } catch {
    return '';
  }
}

/**
 * Lê bucket e caminho de um endereço do Storage.
 * Aceita /storage/v1/object/{public|sign|authenticated}/<bucket>/<caminho>.
 */
export function parseStorageUrl(url) {
  if (typeof url !== 'string' || !url.startsWith('http')) return null;
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  const m = parsed.pathname.match(/^\/storage\/v1\/object\/(public|sign|authenticated)\/([^/]+)\/(.+)$/);
  if (!m) return null;
  let path;
  try {
    path = decodeURIComponent(m[3]);
  } catch {
    return null;
  }
  if (!path || path.split('/').some((p) => p === '..' || p === '.' || p === '')) return null;
  return { kind: m[1], bucket: m[2], path };
}

/** Endereço guardado no banco para um arquivo do bucket privado (não abre sem login). */
export function privateFileUrl(path, base = supabaseBaseUrl()) {
  const clean = String(path || '').split('/').map(encodeURIComponent).join('/');
  return `${base}/storage/v1/object/authenticated/${PRIVATE_BUCKET}/${clean}`;
}

export function isPrivateFileUrl(url) {
  return parseStorageUrl(url)?.bucket === PRIVATE_BUCKET;
}

/**
 * Devolve um link que o navegador consegue abrir.
 * - arquivo privado → link assinado (1 h por padrão, reaproveitado enquanto vale);
 * - qualquer outro (público antigo, data:, externo) → o próprio endereço.
 * Nunca lança erro: sem permissão/sem internet devolve '' para arquivo privado.
 */
export async function resolveFileUrl(url, { expiresIn = SIGNED_TTL_SECONDS, client, now = Date.now } = {}) {
  const ref = parseStorageUrl(url);
  if (!ref || ref.bucket !== PRIVATE_BUCKET) return url || '';
  const useCache = expiresIn === SIGNED_TTL_SECONDS;
  const hit = useCache ? signedCache.get(ref.path) : null;
  if (hit && hit.expiresAt - CACHE_MARGIN_MS > now()) return hit.url;
  try {
    const sb = client || (await defaultClient());
    const { data, error } = await sb.storage.from(PRIVATE_BUCKET).createSignedUrl(ref.path, expiresIn);
    if (error || !data?.signedUrl) return '';
    if (useCache) signedCache.set(ref.path, { url: data.signedUrl, expiresAt: now() + expiresIn * 1000 });
    return data.signedUrl;
  } catch {
    return '';
  }
}

/** Esquece links assinados (ex.: ao sair da conta). */
export function clearSignedUrlCache() {
  signedCache.clear();
}

/**
 * Hook com estado: { url, status } — status 'idle' (sem arquivo), 'loading', 'ready' ou 'failed'
 * (sem internet ou sem permissão; a tela mostra um aviso em vez de ficar carregando para sempre).
 */
export function useFileUrlState(url) {
  const direct = url && !isPrivateFileUrl(url) ? url : '';
  const [state, setState] = useState(() => ({
    url: direct,
    status: !url ? 'idle' : direct ? 'ready' : 'loading',
  }));
  useEffect(() => {
    let alive = true;
    if (!url) {
      setState({ url: '', status: 'idle' });
      return undefined;
    }
    if (!isPrivateFileUrl(url)) {
      setState({ url, status: 'ready' });
      return undefined;
    }
    setState({ url: '', status: 'loading' });
    resolveFileUrl(url).then((u) => {
      if (alive) setState({ url: u, status: u ? 'ready' : 'failed' });
    });
    return () => {
      alive = false;
    };
  }, [url]);
  return state;
}

/** Hook para <img src> / <a href>: devolve o link pronto ou '' enquanto resolve (ou se falhou). */
export function useFileUrl(url) {
  return useFileUrlState(url).url;
}

/**
 * Abre o arquivo numa aba nova. A aba é aberta já no toque (evita bloqueio de pop-up)
 * e recebe o endereço quando o link assinado fica pronto.
 */
export async function openFile(url) {
  if (!url) return false;
  if (!isPrivateFileUrl(url)) {
    window.open(url, '_blank', 'noopener,noreferrer');
    return true;
  }
  const tab = window.open('', '_blank');
  const signed = await resolveFileUrl(url);
  if (!signed) {
    tab?.close();
    return false;
  }
  if (tab) {
    tab.opener = null;
    tab.location.href = signed;
  } else {
    window.location.href = signed;
  }
  return true;
}

/** Baixa o conteúdo (para anexar ao PDF ou compartilhar). Devolve null se não der. */
export async function fetchFileBlob(url) {
  const href = await resolveFileUrl(url);
  if (!href) return null;
  try {
    const resp = await fetch(href);
    if (!resp.ok) return null;
    return await resp.blob();
  } catch {
    return null;
  }
}
