/**
 * Despesas — controle por "quem paga" (aba Despesas é a visão de controle; o lançamento
 * mora dentro de cada trabalho). Despesas antigas sem paid_by seguem is_reimbursable.
 */

export const PAID_BY_SHORT = {
  client_reimburses: 'CLIENTE REEMBOLSA',
  client_paid: 'CLIENTE PAGOU',
  self: 'EU PAGUEI',
};

export const EXPENSE_FILTERS = [
  { id: 'todas', label: 'Todas' },
  { id: 'a_reembolsar', label: 'A reembolsar' },
  { id: 'sem_comprovante', label: 'Sem comprovante' },
  { id: 'meu_custo', label: 'Meu custo' },
  { id: 'cliente_pagou', label: 'Cliente pagou' },
];

export function expensePaidBy(exp) {
  if (exp?.paid_by && PAID_BY_SHORT[exp.paid_by]) return exp.paid_by;
  return exp?.is_reimbursable ? 'client_reimburses' : 'self';
}

const amount = (e) => Number(e?.amount) || 0;
const round2 = (n) => Math.round(n * 100) / 100;

/** Totais do controle: cliente te deve (reembolso pendente), seu custo, cliente pagou na hora. */
export function expenseSummary(expenses = []) {
  let aReceber = 0;
  let reembolsado = 0;
  let meuCusto = 0;
  let clientePagou = 0;
  let semComprovante = 0;
  for (const e of expenses) {
    const who = expensePaidBy(e);
    if (who === 'client_reimburses') {
      if (e.reimbursed) reembolsado += amount(e);
      else {
        aReceber += amount(e);
        // Já reembolsado não precisa mais de comprovante para cobrar.
        if (!e.receipt_url) semComprovante += 1;
      }
    } else if (who === 'self') meuCusto += amount(e);
    else clientePagou += amount(e);
  }
  return {
    aReceber: round2(aReceber),
    reembolsado: round2(reembolsado),
    meuCusto: round2(meuCusto),
    clientePagou: round2(clientePagou),
    semComprovante,
  };
}

export function filterExpenses(expenses = [], filter = 'todas') {
  switch (filter) {
    case 'a_reembolsar':
      return expenses.filter((e) => expensePaidBy(e) === 'client_reimburses' && !e.reimbursed);
    case 'sem_comprovante':
      return expenses.filter((e) => expensePaidBy(e) === 'client_reimburses' && !e.reimbursed && !e.receipt_url);
    case 'meu_custo':
      return expenses.filter((e) => expensePaidBy(e) === 'self');
    case 'cliente_pagou':
      return expenses.filter((e) => expensePaidBy(e) === 'client_paid');
    default:
      return expenses;
  }
}
