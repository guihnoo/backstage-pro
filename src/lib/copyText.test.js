// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { copyText } from './copyText';

afterEach(() => vi.restoreAllMocks());

describe('copiar texto', () => {
  it('usa a área de transferência quando existe', async () => {
    const writeText = vi.fn().mockResolvedValue();
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    expect(await copyText('000201')).toBe(true);
    expect(writeText).toHaveBeenCalledWith('000201');
    vi.unstubAllGlobals();
  });

  it('sem área de transferência tenta o plano B e diz a verdade', async () => {
    vi.stubGlobal('navigator', {});
    document.execCommand = vi.fn().mockReturnValue(false);
    expect(await copyText('000201')).toBe(false);
    document.execCommand = vi.fn().mockReturnValue(true);
    expect(await copyText('000201')).toBe(true);
    vi.unstubAllGlobals();
  });

  it('texto vazio não copia', async () => {
    expect(await copyText('')).toBe(false);
  });
});
