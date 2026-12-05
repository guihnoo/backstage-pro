// Sair da conta apaga o que ficou guardado NESTE aparelho (conselho, 01/12/2026).
// Num celular emprestado ou compartilhado, a próxima pessoa não pode ver trabalhos,
// clientes ou valores de quem saiu — nem sem internet.
import { clearUserOfflineData, getSyncQueueCount } from '@/lib/offline/offlineDb';
import { CREDENTIAL_CACHE } from './credentialCache';
import { clearSignedUrlCache } from '@/lib/storageFiles';

// Mesmo nome do cache de API em vite.config.js (runtimeCaching).
export const API_CACHE_NAME = 'supabase-api';

/**
 * Chaves do aparelho com dado da pessoa que está saindo:
 * perfil offline, configurações (PIX, CPF/CNPJ), visibilidade dos valores, conversas do Roadie,
 * cronômetro e avisos dispensados.
 */
export function userStorageKeys(userId) {
  return [
    `backstage:profile:${userId}`,
    `backstage:user_settings:${userId}`,
    `backstage:financial_visibility:${userId}`,
    `backstage_ai_conversations:${userId}`,
    'backstage_timer',
    'bp_roadie_dispensados',
    'bp_dismissed_alerts',
  ];
}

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
  // Fotos das credenciais guardadas para abrir sem internet (credencial do evento).
  if (cacheStorage?.delete) tasks.push(cacheStorage.delete(CREDENTIAL_CACHE));
  await Promise.allSettled(tasks);
  if (storage && userId) {
    for (const key of userStorageKeys(userId)) {
      try {
        storage.removeItem(key);
      } catch {
        /* armazenamento bloqueado: segue */
      }
    }
  }
}
