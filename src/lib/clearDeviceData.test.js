import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/offline/offlineDb', () => ({
  clearUserOfflineData: vi.fn(async () => {}),
  getSyncQueueCount: vi.fn(async () => 2),
}));

import { clearUserOfflineData, getSyncQueueCount } from '@/lib/offline/offlineDb';
import { API_CACHE_NAME, clearDeviceData, pendingOfflineChanges } from './clearDeviceData';

function memoryStorage(entries) {
  const map = new Map(Object.entries(entries));
  return { removeItem: (k) => map.delete(k), has: (k) => map.has(k) };
}

describe('clearDeviceData', () => {
  beforeEach(() => vi.clearAllMocks());

  it('apaga dados offline do usuário, o cache da API e o perfil guardado', async () => {
    const cacheStorage = { delete: vi.fn(async () => true) };
    const storage = memoryStorage({ 'backstage:profile:u1': '{}', 'backstage:profile:u2': '{}' });
    await clearDeviceData('u1', { cacheStorage, storage });
    expect(clearUserOfflineData).toHaveBeenCalledWith('u1');
    expect(cacheStorage.delete).toHaveBeenCalledWith(API_CACHE_NAME);
    expect(cacheStorage.delete).toHaveBeenCalledWith('bp-credenciais-v1');
    expect(storage.has('backstage:profile:u1')).toBe(false);
    expect(storage.has('backstage:profile:u2')).toBe(true);
  });

  it('apaga PIX/CPF, conversas do Roadie, visibilidade e cronômetro de quem sai, e só dele', async () => {
    const storage = memoryStorage({
      'backstage:user_settings:u1': '{"pix_key":"x"}',
      'backstage:user_settings:u2': '{}',
      'backstage:financial_visibility:u1': 'true',
      'backstage_ai_conversations:u1': '[]',
      backstage_timer: '{}',
      'backstage:calendar-view-mode': 'month',
    });
    await clearDeviceData('u1', { cacheStorage: null, storage });
    expect(storage.has('backstage:user_settings:u1')).toBe(false);
    expect(storage.has('backstage:financial_visibility:u1')).toBe(false);
    expect(storage.has('backstage_ai_conversations:u1')).toBe(false);
    expect(storage.has('backstage_timer')).toBe(false);
    expect(storage.has('backstage:user_settings:u2')).toBe(true);
    expect(storage.has('backstage:calendar-view-mode')).toBe(true);
  });

  it('nunca trava o sair, mesmo se a limpeza falhar', async () => {
    clearUserOfflineData.mockRejectedValueOnce(new Error('IndexedDB bloqueado'));
    const cacheStorage = { delete: vi.fn(async () => { throw new Error('sem cache'); }) };
    await expect(clearDeviceData('u1', { cacheStorage, storage: null })).resolves.toBeUndefined();
  });

  it('conta alterações pendentes e devolve 0 quando não dá para saber', async () => {
    expect(await pendingOfflineChanges('u1')).toBe(2);
    getSyncQueueCount.mockRejectedValueOnce(new Error('x'));
    expect(await pendingOfflineChanges('u1')).toBe(0);
    expect(await pendingOfflineChanges(null)).toBe(0);
  });
});
