import { parseStorageUrl } from './storageFiles';

const NFE_BUCKETS = ['backstage', 'privado'];

// Só operações do próprio usuário podem remover um objeto identificado pelo app.
function ownedRef(url, userId) {
  if (!url || !userId) return null;
  const ref = parseStorageUrl(url);
  if (!ref || !NFE_BUCKETS.includes(ref.bucket)) return null;
  return ref.path.startsWith(`${userId}/nfe/`) ? ref : null;
}

export async function updateNFeWithLegacyFallback(updateEvent, eventId, patch) {
  try {
    return await updateEvent(eventId, patch);
  } catch (error) {
    const missingColumn = error?.code === '42703' || error?.code === 'PGRST204';
    const numberOnly = Object.keys(patch).every(key => ['nfe_numero', 'nf_number', 'nf_issued_at'].includes(key));
    // Nunca mascarar falha ao vincular arquivo ou gravar análise com um update parcial.
    if (!missingColumn || !numberOnly || patch.nfe_numero === undefined) throw error;
    return updateEvent(eventId, {
      nf_number: patch.nfe_numero,
      ...(patch.nf_issued_at !== undefined ? { nf_issued_at: patch.nf_issued_at } : {}),
    });
  }
}

/**
 * Remove o PDF anterior. `storage` pode ser uma função (bucket → storage do bucket)
 * ou, no formato antigo, o storage já preso ao bucket "backstage".
 */
export async function removePreviousNFe(storage, url, userId) {
  const ref = ownedRef(url, userId);
  if (!ref) return true;
  try {
    const target = typeof storage === 'function' ? storage(ref.bucket) : (ref.bucket === 'backstage' ? storage : null);
    if (!target) return false;
    const { error } = await target.remove([ref.path]);
    return !error;
  } catch {
    return false;
  }
}

export async function replaceNFeFile({ storage, toUrl, file, userId, eventId, previousUrl, patch, update, removeStorage }) {
  const path = `${userId}/nfe/${eventId}-${crypto.randomUUID()}.pdf`;
  const { data, error } = await storage.upload(path, file, {
    cacheControl: '3600', upsert: false, contentType: 'application/pdf',
  });
  if (error) throw error;
  // Bucket privado: o banco guarda o endereço "authenticated" (toUrl); legado: link público.
  const url = toUrl ? toUrl(data.path) : storage.getPublicUrl(data.path).data.publicUrl;
  const saved = await update({ ...patch, nfe_arquivo_url: url, nfe_arquivo_nome: file.name });
  if (saved?.nfe_arquivo_url !== url) {
    throw new Error('O vínculo do PDF não foi confirmado. O arquivo anterior foi preservado.');
  }
  // Falha de gravação pode ter resposta ambígua de rede: não apagar o novo objeto
  // no catch. Preservar ambos é preferível a remover um PDF já vinculado no servidor.
  const cleaned = previousUrl === url || await removePreviousNFe(removeStorage || storage, previousUrl, userId);
  return { url, cleanupPending: !cleaned };
}
