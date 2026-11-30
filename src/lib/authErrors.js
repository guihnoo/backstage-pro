/**
 * Mensagens do login/cadastro/senha em português (auditoria fase 2, 30/11/2026).
 * O Supabase responde em inglês; antes algumas apareciam assim para o usuário.
 */
export function humanizeAuthError(message, fallback = 'Não deu certo. Tente de novo.') {
  const m = String(message || '').toLowerCase();
  if (!m) return fallback;
  if (m.includes('different from the old password') || m.includes('same_password')) return 'A nova senha precisa ser diferente da atual.';
  if (m.includes('auth session missing') || m.includes('session_not_found') || m.includes('otp_expired') || m.includes('expired')) {
    return 'O link venceu ou já foi usado. Peça um novo em "Esqueci a senha".';
  }
  if (m.includes('for security purposes') || m.includes('rate limit') || m.includes('too many requests')) {
    return 'Muitas tentativas. Espere um minuto e tente de novo.';
  }
  if (m.includes('already registered') || m.includes('already been registered')) return 'Este email já está cadastrado. Tente entrar ou recuperar sua senha.';
  if (m.includes('invalid format') || m.includes('invalid email')) return 'Esse email não parece certo. Confira e tente de novo.';
  if (m.includes('password should be at least') || m.includes('weak password')) return 'Senha muito fraca. Use pelo menos 6 caracteres.';
  if (m.includes('signups not allowed') || m.includes('signup is disabled')) return 'Cadastro fechado no momento.';
  if (m.includes('network') || m.includes('failed to fetch') || m.includes('fetch')) return 'Sem conexão com o servidor. Verifique sua internet.';
  return /[a-z]/.test(m) && !/[áéíóúãõç]/.test(m) && /\b(the|is|not|should|invalid|error)\b/.test(m) ? fallback : String(message);
}

/** Erro que o Supabase manda no endereço quando o link de e-mail venceu (#error_code=otp_expired). */
export function authErrorFromUrl(hash = '', search = '') {
  const params = new URLSearchParams(String(hash).replace(/^#/, ''));
  const query = new URLSearchParams(String(search).replace(/^\?/, ''));
  const code = params.get('error_code') || query.get('error_code') || params.get('error') || query.get('error');
  if (!code) return null;
  const desc = params.get('error_description') || query.get('error_description') || code;
  return humanizeAuthError(`${code} ${desc}`);
}
