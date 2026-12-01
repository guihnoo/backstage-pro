import { describe, it, expect } from 'vitest';
import { cpfCnpjWarning, profileSaveProblems } from './profileValidation';

describe('conferência do Perfil', () => {
  it('valor digitado errado não apaga o salvo em silêncio', () => {
    expect(profileSaveProblems({ daily_rate: '8oo' })).toHaveLength(1);
    expect(profileSaveProblems({ daily_rate: '850,50', monthly_goal_revenue: '5.000', monthly_goal_events: '12', years_experience: '' })).toEqual([]);
    expect(profileSaveProblems({ monthly_goal_events: '10 diárias' })).toHaveLength(1);
  });
  it('CPF/CNPJ que não confere ganha aviso', () => {
    expect(cpfCnpjWarning('')).toBeNull();
    expect(cpfCnpjWarning('529.982.247-25')).toBeNull();
    expect(cpfCnpjWarning('111.111.111-12')).toMatch(/CPF/);
    expect(cpfCnpjWarning('11.222.333/0001-81')).toBeNull();
    expect(cpfCnpjWarning('11.222.333/0001-00')).toMatch(/CNPJ/);
    expect(cpfCnpjWarning('1234')).toMatch(/11 números/);
  });
});
