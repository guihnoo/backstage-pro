// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';

const reload = vi.fn(() => false);
vi.mock('./chunkReload', () => ({ reloadForChunkError: (e) => reload(e), isChunkLoadError: () => true }));
const { loadMotionFeatures, resetMotionFeaturesForTests } = await import('./loadMotionFeatures');

const noWait = () => Promise.resolve();

describe('loadMotionFeatures', () => {
  beforeEach(() => { resetMotionFeaturesForTests(); reload.mockClear(); reload.mockImplementation(() => false); window.sessionStorage.clear(); });

  it('uma promessa só para o app todo', async () => {
    const importFn = vi.fn(async () => ({ default: 'feat' }));
    const a = loadMotionFeatures(importFn, noWait);
    const b = loadMotionFeatures(importFn, noWait);
    expect(a).toBe(b);
    await expect(a).resolves.toBe('feat');
    expect(importFn).toHaveBeenCalledTimes(1);
  });

  it('internet falhou: tenta de novo até conseguir (não desiste)', async () => {
    let n = 0;
    const importFn = vi.fn(async () => { n += 1; if (n < 5) throw new TypeError('Failed to fetch dynamically imported module'); return { default: 'feat' }; });
    await expect(loadMotionFeatures(importFn, noWait)).resolves.toBe('feat');
    expect(importFn).toHaveBeenCalledTimes(5);
  });

  it('arquivo de versão antiga: depois de 3 tentativas recarrega o app', async () => {
    reload.mockImplementation(() => true);
    const importFn = vi.fn(async () => { throw new TypeError('Failed to fetch dynamically imported module'); });
    const p = loadMotionFeatures(importFn, noWait);
    await new Promise((r) => setTimeout(r, 10));
    expect(importFn).toHaveBeenCalledTimes(3);
    expect(reload).toHaveBeenCalledTimes(1);
    let settled = false;
    p.then(() => { settled = true; }, () => { settled = true; });
    await new Promise((r) => setTimeout(r, 10));
    expect(settled).toBe(false); // espera o reload
  });
});

describe('motionFeaturesReady', () => {
  beforeEach(() => resetMotionFeaturesForTests());
  it('só fica true depois que os recursos chegam', async () => {
    const { motionFeaturesReady } = await import('./loadMotionFeatures');
    expect(motionFeaturesReady()).toBe(false);
    let resolve;
    const p = loadMotionFeatures(() => new Promise((r) => { resolve = r; }), noWait);
    expect(motionFeaturesReady()).toBe(false);
    resolve({ default: 'feat' });
    await p;
    expect(motionFeaturesReady()).toBe(true);
  });
});

describe('recarga por causa das animações', () => {
  beforeEach(() => { resetMotionFeaturesForTests(); reload.mockClear(); window.sessionStorage.clear(); });
  it('no máximo 1 vez por sessão; depois só tenta de novo no lugar', async () => {
    reload.mockImplementation(() => true);
    const falha = async () => { throw new TypeError('Failed to fetch dynamically imported module'); };
    loadMotionFeatures(falha, noWait);
    await new Promise((r) => setTimeout(r, 10));
    expect(reload).toHaveBeenCalledTimes(1);

    // "Depois da recarga": a mesma sessão, arquivo ainda faltando → não recarrega de novo.
    resetMotionFeaturesForTests();
    reload.mockClear();
    let n = 0;
    const p = loadMotionFeatures(async () => { n += 1; if (n < 6) throw new TypeError('Failed to fetch dynamically imported module'); return { default: 'feat' }; }, noWait);
    await expect(p).resolves.toBe('feat');
    expect(reload).not.toHaveBeenCalled();
  });
});
