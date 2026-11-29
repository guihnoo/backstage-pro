import { describe, it, expect } from 'vitest';
import { pwnedCount, checkNewPassword } from './passwordCheck';

// SHA-1("password") = 5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8
const range = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA:2\r\n1E4C9B93F3F0682250B6CF8331B7EE68FD8:9545824\r\n';
const fakeFetch = (body, ok = true) => async (url, opts) => {
  fakeFetch.lastUrl = url;
  fakeFetch.lastHeaders = opts?.headers;
  return { ok, text: async () => body };
};

describe('passwordCheck (Pwned Passwords, k-anonymity)', () => {
  it('manda só os 5 primeiros caracteres do hash e acha a senha vazada', async () => {
    const f = fakeFetch(range);
    const n = await pwnedCount('password', { fetchImpl: f });
    expect(n).toBe(9545824);
    expect(fakeFetch.lastUrl).toBe('https://api.pwnedpasswords.com/range/5BAA6');
    expect(fakeFetch.lastHeaders).toEqual({ 'Add-Padding': 'true' });
  });

  it('senha que não aparece na lista passa', async () => {
    expect(await pwnedCount('password', { fetchImpl: fakeFetch('ABC:1\n') })).toBe(0);
    expect(await checkNewPassword('password', { fetchImpl: fakeFetch('ABC:1\n') })).toBe('');
  });

  it('bloqueia senha vazada com mensagem clara', async () => {
    expect(await checkNewPassword('password', { fetchImpl: fakeFetch(range) })).toMatch(/vazamentos/);
  });

  it('sem internet ou serviço fora do ar não bloqueia', async () => {
    const boom = async () => { throw new Error('offline'); };
    expect(await pwnedCount('password', { fetchImpl: boom })).toBeNull();
    expect(await checkNewPassword('password', { fetchImpl: boom })).toBe('');
    expect(await checkNewPassword('password', { fetchImpl: fakeFetch('', false) })).toBe('');
  });

  it('resposta que trava no meio respeita o prazo e não bloqueia', async () => {
    const stalled = async () => ({ ok: true, text: () => new Promise(() => {}) });
    const t0 = Date.now();
    expect(await pwnedCount('password', { fetchImpl: stalled, timeoutMs: 50 })).toBeNull();
    expect(Date.now() - t0).toBeLessThan(1000);
  });

  it('continua exigindo 6 caracteres', async () => {
    expect(await checkNewPassword('12345', { fetchImpl: fakeFetch('') })).toMatch(/6 caracteres/);
  });
});
