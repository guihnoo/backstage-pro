// Sair da conta apaga o que ficou guardado NESTE aparelho (conselho, 01/12/2026).
// Num celular emprestado ou compartilhado, a próxima pessoa não pode ver trabalhos,
// clientes ou valores de quem saiu — nem sem internet.
import { clearUserOfflineData, getSyncQueueCount } from '@/lib/offline/offlineDb';
import { clearSignedUrlCache } from '@/lib/storageFiles';

// Mesmo nome do cache de API em vite.config.js (runtimeCaching).
export const API_CACHE_NAME = 'supabase-api';

/** Quantas alterações feitas sem internet ainda não subiram (0 se não der para saber). */
export async function pendingOfflineChanges(userId) {
  if (!userId) return 0;
  try {
    return await getSyncQueueCount(userId);
  } catch {
    return 0;
  }
}

/** Apaga dados offline do usuário e o cache de respostas da API. Nunca lança erro. */
export async function clearDeviceData(userId, { cacheStorage = globalThis.caches, storage = globalThis.localStorage } = {}) {
  clearSignedUrlCache();
  const tasks = [];
  if (userId) tasks.push(clearUserOfflineData(userId));
  if (cacheStorage?.delete) tasks.push(cacheStorage.delete(API_CACHE_NAME));
  await Promise.allSettled(tasks);
  if (storage && userId) {
    try {
      storage.removeItem(`backstage:profile:${userId}`); // perfil para abrir offline (offlineProfileCache.js)
    } catch {
      /* armazenamento bloqueado: segue */
    }
  }
}
