// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';

const reload = vi.fn(() => false);
vi.mock('./chunkReload', () => ({ reloadForChunkError: (e) => reload(e) }));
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

describe('recarga: casos que não podem gastar a marca nem recarregar', () => {
  beforeEach(() => { resetMotionFeaturesForTests(); reload.mockClear(); window.sessionStorage.clear(); vi.spyOn(console, 'warn').mockImplementation(() => {}); });

  it('se a recarga não aconteceu (janela de 30 s), a marca não é gasta', async () => {
    reload.mockImplementation(() => false);
    let n = 0;
    await loadMotionFeatures(async () => { n += 1; if (n < 4) throw new TypeError('Failed to fetch dynamically imported module'); return { default: 'f' }; }, noWait);
    expect(window.sessionStorage.getItem('bp-motion-features-reload')).toBeNull();
  });

  it('sem internet não recarrega (daria a tela de "sem conexão")', async () => {
    reload.mockImplementation(() => true);
    const online = vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false);
    let n = 0;
    // Fica sem internet até a 3ª falha (o ponto em que recarregaria).
    const p = loadMotionFeatures(async () => { n += 1; if (n < 4) throw new TypeError('Failed to fetch dynamically imported module'); return { default: 'f' }; }, noWait);
    await new Promise((r) => setTimeout(r, 10));
    expect(n).toBe(1); // parado esperando a internet voltar, sem tentar a cada 10 s
    for (let k = 0; k < 2; k += 1) { window.dispatchEvent(new Event('online')); await new Promise((r) => setTimeout(r, 5)); }
    expect(n).toBe(3);
    expect(reload).not.toHaveBeenCalled();
    reload.mockImplementation(() => false);
    online.mockReturnValue(true);
    window.dispatchEvent(new Event('online'));
    await expect(p).resolves.toBe('f');
    online.mockRestore();
  });
});
