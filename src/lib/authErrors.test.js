import { describe, it, expect } from 'vitest';
import { authErrorFromUrl, humanizeAuthError } from './authErrors';

describe('mensagens de login em português', () => {
  it('traduz as respostas comuns do Supabase', () => {
    expect(humanizeAuthError('New password should be different from the old password.')).toMatch(/diferente/);
    expect(humanizeAuthError('For security purposes, you can only request this after 40 seconds.')).toMatch(/Muitas tentativas/);
    expect(humanizeAuthError('Auth session missing!')).toMatch(/link venceu/);
    expect(humanizeAuthError('TypeError: Failed to fetch')).toMatch(/internet/);
  });
  it('inglês desconhecido vira mensagem padrão; português passa', () => {
    expect(humanizeAuthError('Something is not right with the request', 'Padrão')).toBe('Padrão');
    expect(humanizeAuthError('Senha muito curta')).toBe('Senha muito curta');
  });
  it('lê o link vencido no endereço', () => {
    expect(authErrorFromUrl('#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired')).toMatch(/link venceu/);
    expect(authErrorFromUrl('#access_token=abc')).toBeNull();
  });
});
