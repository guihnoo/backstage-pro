import { parseBRL } from './money';
import { isValidCnpj, isValidCpf } from './pixKey';

/**
 * Conferência antes de salvar o Perfil (auditoria fase 2, 30/11/2026).
 * Antes, cachê ou meta digitados errado ("8oo", "abc") viravam vazio e apagavam o valor salvo
 * sem aviso; "Diárias" com letra virava NaN.
 */
export function profileSaveProblems(form = {}) {
  const problems = [];
  const money = (key, label) => {
    const raw = String(form[key] ?? '').trim();
    if (raw && !Number.isFinite(parseBRL(raw))) problems.push(`${label}: digite só o valor (ex.: 850 ou 850,50).`);
  };
  const whole = (key, label) => {
    const raw = String(form[key] ?? '').trim();
    if (raw && !/^\d+$/.test(raw)) problems.push(`${label}: digite um número inteiro.`);
  };
  money('daily_rate', 'Cachê da diária');
  money('monthly_goal_revenue', 'Meta de faturamento');
  whole('monthly_goal_events', 'Meta de diárias');
  whole('years_experience', 'Anos na estrada');
  return problems;
}

/** Aviso (não bloqueia): CPF/CNPJ que não confere vai errado no PDF e na nota. */
export function cpfCnpjWarning(value) {
  const digits = String(value || '').replace(/\D/g, '');
  if (!digits) return null;
  if (digits.length === 11) return isValidCpf(digits) ? null : 'Esse CPF não confere. Confira os números.';
  if (digits.length === 14) return isValidCnpj(digits) ? null : 'Esse CNPJ não confere. Confira os números.';
  return 'CPF tem 11 números e CNPJ tem 14.';
}
