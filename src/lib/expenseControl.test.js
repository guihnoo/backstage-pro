import { describe, it, expect } from 'vitest';
import { expensePaidBy, expenseSummary, filterExpenses } from './expenseControl';

const list = [
  { id: 1, amount: '244.99', paid_by: 'client_reimburses', receipt_url: 'x' },
  { id: 2, amount: 12.94, paid_by: 'client_reimburses' },
  { id: 3, amount: 40, paid_by: 'client_paid' },
  { id: 4, amount: 30, paid_by: 'self' },
  { id: 5, amount: 100, paid_by: 'client_reimburses', reimbursed: true, receipt_url: 'y' },
  { id: 6, amount: 50, is_reimbursable: true }, // antiga, sem paid_by
  { id: 7, amount: 20 }, // antiga, não reembolsável
  { id: 8, amount: 15, paid_by: 'client_reimburses', reimbursed: true }, // já reembolsado, sem recibo
];

describe('controle de despesas por quem paga', () => {
  it('despesa antiga segue is_reimbursable', () => {
    expect(expensePaidBy({ is_reimbursable: true })).toBe('client_reimburses');
    expect(expensePaidBy({})).toBe('self');
  });

  it('soma cada grupo (valor em texto também conta)', () => {
    const s = expenseSummary(list);
    expect(s.aReceber).toBe(307.93);
    expect(s.reembolsado).toBe(115);
    expect(s.meuCusto).toBe(50);
    expect(s.clientePagou).toBe(40);
    expect(s.semComprovante).toBe(2);
  });

  it('filtros', () => {
    expect(filterExpenses(list, 'a_reembolsar').map((e) => e.id)).toEqual([1, 2, 6]);
    expect(filterExpenses(list, 'sem_comprovante').map((e) => e.id)).toEqual([2, 6]);
    expect(filterExpenses(list, 'meu_custo').map((e) => e.id)).toEqual([4, 7]);
    expect(filterExpenses(list, 'cliente_pagou').map((e) => e.id)).toEqual([3]);
    expect(filterExpenses(list, 'todas')).toHaveLength(8);
  });
});
