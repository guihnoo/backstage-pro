import { describe, expect, it } from 'vitest';
import { signState, verifyState } from '../../supabase/functions/_shared/googleCalendar.ts';

const SECRET = 'segredo-de-teste-com-mais-de-32-caracteres-123';
const U = '11111111-2222-3333-4444-555555555555';

describe('state do login com Google', () => {
  it('aceita o state certo dentro de 15 min', async () => {
    const now = 1_000_000_000;
    const state = await signState(U, SECRET, now);
    await expect(verifyState(state, SECRET, now + 14 * 60 * 1000)).resolves.toBe(U);
  });

  it('recusa state vencido, com outro segredo, outro usuário ou adulterado', async () => {
    const now = 1_000_000_000;
    const state = await signState(U, SECRET, now);
    await expect(verifyState(state, SECRET, now + 16 * 60 * 1000)).resolves.toBeNull();
    await expect(verifyState(state, `${SECRET}x`, now)).resolves.toBeNull();
    const outro = state.replace(U, '99999999-2222-3333-4444-555555555555');
    await expect(verifyState(outro, SECRET, now)).resolves.toBeNull();
    await expect(verifyState(`${state}x`, SECRET, now)).resolves.toBeNull();
  });

  it('não depende só do começo do segredo (chaves JWT começam iguais)', async () => {
    const a = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.projeto-A-assinatura';
    const b = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.projeto-B-diferente';
    const state = await signState(U, a, 5);
    await expect(verifyState(state, b, 5)).resolves.toBeNull();
  });

  it('formato antigo (sem validade) e segredo curto são recusados', async () => {
    await expect(verifyState(`${U}:nonce:assinatura`, SECRET)).resolves.toBeNull();
    await expect(signState(U, 'curto')).rejects.toThrow();
  });
});
