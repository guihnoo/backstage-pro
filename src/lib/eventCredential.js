import { supabase } from './supabase';
import { uploadUserFile } from './uploadFile';
import { parseStorageUrl, PRIVATE_BUCKET, resolveFileUrl } from './storageFiles';

/**
 * Credencial do evento (conselho 30/11 + decisões 02/12/2026).
 * - 1 foto por trabalho, no bucket privado (pasta credenciais/), sem EXIF/GPS.
 * - Uma cópia fica no celular (Cache Storage) para mostrar sem internet na entrada do evento.
 * - A IA não lê sozinha: só quando o usuário toca "Preencher com IA".
 */

import { CREDENTIAL_CACHE } from './credentialCache';

export { CREDENTIAL_CACHE };
const cacheKey = (eventId) => `/__credencial__/${encodeURIComponent(eventId)}`;

/** Trabalho com credencial guardada? */
export function hasCredential(event) {
  return Boolean(event?.credential_url);
}

/** Mostrar o botão em destaque: o show é hoje ou está rolando. */
export function credentialIsForToday(event, today) {
  if (!hasCredential(event) || !today) return false;
  const start = String(event.start_date || event.event_date || '').slice(0, 10);
  const end = String(event.end_date || start).slice(0, 10);
  return Boolean(start) && today >= start && today <= end;
}

/** Guarda (ou troca) a foto da credencial do trabalho. Devolve o endereço salvo. */
export async function saveEventCredential(event, file, updateEvent) {
  if (!event?.id) throw new Error('Salve o trabalho antes de guardar a credencial.');
  const { file_url: url } = await uploadUserFile(file, { folder: 'credenciais' });
  const old = event.credential_url;
  try {
    await updateEvent(event.id, { credential_url: url, credential_updated_at: new Date().toISOString() });
  } catch (err) {
    // Não deixa a foto nova perdida no servidor se o trabalho não aceitou a gravação.
    await removeStoredFile(url).catch(() => {});
    throw err;
  }
  // A cópia do celular passa a ser a nova; a antiga sai do servidor (não há UPDATE no bucket).
  await cacheCredential(event.id, url).catch(() => {});
  if (old && old !== url) await removeStoredFile(old).catch(() => {});
  return url;
}

/** Apaga a credencial: do servidor, do trabalho e do celular. */
export async function removeEventCredential(event, updateEvent) {
  if (!event?.id || !event.credential_url) return;
  await updateEvent(event.id, { credential_url: null, credential_updated_at: new Date().toISOString() });
  await removeStoredFile(event.credential_url).catch(() => {});
  await forgetCachedCredential(event.id).catch(() => {});
}

/**
 * O trabalho foi apagado: a foto da credencial sai do servidor e do celular.
 * Não mexe no banco (a linha já não existe). Falhas não travam o apagar.
 */
export async function discardEventCredential(event) {
  if (!event?.id) return;
  if (event.credential_url) await removeStoredFile(event.credential_url).catch(() => {});
  await forgetCachedCredential(event.id).catch(() => {});
}

async function removeStoredFile(url) {
  const ref = parseStorageUrl(url);
  if (!ref || ref.bucket !== PRIVATE_BUCKET) return;
  const { data } = await supabase.auth.getUser();
  const uid = data?.user?.id;
  // Só apaga arquivo da própria pasta de credenciais (a regra do banco também garante).
  if (!uid || !ref.path.startsWith(`${uid}/credenciais/`)) return;
  await supabase.storage.from(PRIVATE_BUCKET).remove([ref.path]);
}

function cacheApi() {
  return typeof caches !== 'undefined' ? caches : null;
}

/** Baixa a foto e guarda no celular. Não lança erro. */
export async function cacheCredential(eventId, url) {
  const api = cacheApi();
  if (!api || !eventId || !url) return false;
  try {
    const href = await resolveFileUrl(url);
    if (!href) return false;
    const resp = await fetch(href);
    if (!resp.ok) return false;
    const blob = await resp.blob();
    const cache = await api.open(CREDENTIAL_CACHE);
    await cache.put(cacheKey(eventId), new Response(blob, {
      headers: { 'Content-Type': blob.type || 'image/jpeg', 'X-Credential-Url': url },
    }));
    return true;
  } catch {
    return false;
  }
}

/** Cópia do celular, se for desta mesma foto. Devolve um blob: URL ou ''. */
export async function cachedCredentialUrl(eventId, url) {
  const api = cacheApi();
  if (!api || !eventId) return '';
  try {
    const cache = await api.open(CREDENTIAL_CACHE);
    const hit = await cache.match(cacheKey(eventId));
    if (!hit) return '';
    if (url && hit.headers.get('X-Credential-Url') !== url) return '';
    return URL.createObjectURL(await hit.blob());
  } catch {
    return '';
  }
}

export async function forgetCachedCredential(eventId) {
  const api = cacheApi();
  if (!api) return;
  const cache = await api.open(CREDENTIAL_CACHE);
  await cache.delete(cacheKey(eventId));
}
