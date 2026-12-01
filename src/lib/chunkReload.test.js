import { describe, it, expect, vi, afterEach } from 'vitest';
import { isChunkLoadError, reloadForChunkError, withChunkReload } from './chunkReload';

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('chunkReload', () => {
  it('reconhece erro de arquivo de tela que sumiu após nova versão', () => {
    expect(isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: https://x/assets/Home-abc.js'))).toBe(true);
    expect(isChunkLoadError(new Error('Importing a module script failed.'))).toBe(true);
    expect(isChunkLoadError(new Error('Cannot read properties of undefined'))).toBe(false);
  });

  it('carregamento normal passa direto', async () => {
    const load = withChunkReload(async () => ({ default: 'Tela' }));
    await expect(load()).resolves.toEqual({ default: 'Tela' });
  });

  it('erro comum não recarrega e é repassado', async () => {
    const load = withChunkReload(async () => { throw new Error('bug na tela'); });
    await expect(load()).rejects.toThrow('bug na tela');
  });

  it('recarrega de novo depois de 30 s (vários deploys com o app aberto)', () => {
    const store = {};
    const reload = vi.fn();
    vi.stubGlobal('window', {
      sessionStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } },
      location: { reload },
    });
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-30T10:00:00Z'));
    const err = new TypeError('Failed to fetch dynamically imported module: /assets/EventDetailModal-old.js');
    expect(reloadForChunkError(err)).toBe(true);
    expect(reloadForChunkError(err)).toBe(false); // logo em seguida: não entra em loop
    vi.setSystemTime(new Date('2026-11-30T18:00:00Z'));
    expect(reloadForChunkError(err)).toBe(true); // deploy seguinte no mesmo dia
    expect(reload).toHaveBeenCalledTimes(2);
    expect(reloadForChunkError(new Error('bug'))).toBe(false);
  });
});
