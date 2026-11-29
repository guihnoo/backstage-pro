/**
 * Despesa fora do período do evento (ex.: viagem de ida no dia anterior).
 * Não é erro: só precisa ficar explícito no fechamento para o cliente não estranhar.
 */

const TRAVEL_CATEGORIES = new Set(['transporte', 'uber', 'passagem', 'combustivel', 'quilometragem']);

const dayOf = (v) => (v ? String(v).slice(0, 10) : '');

/**
 * @param {{ expense_date?: string, date?: string, category?: string }} expense
 * @param {{ start_date?: string, end_date?: string }} event
 * @returns {'before'|'after'|''}
 */
export function expensePeriodPosition(expense, event) {
  const d = dayOf(expense?.expense_date || expense?.date);
  const start = dayOf(event?.start_date);
  const end = dayOf(event?.end_date) || start;
  if (!d || !start) return '';
  if (d < start) return 'before';
  if (end && d > end) return 'after';
  return '';
}

/**
 * Texto curto para PDF/WhatsApp/tela. Vazio quando a despesa está dentro do período.
 * Ex.: "Deslocamento de ida, antes do evento".
 */
export function expensePeriodNote(expense, event) {
  const pos = expensePeriodPosition(expense, event);
  if (!pos) return '';
  const travel = TRAVEL_CATEGORIES.has(String(expense?.category || '').toLowerCase());
  if (pos === 'before') return travel ? 'Deslocamento de ida, antes do evento' : 'Antes do período do evento';
  return travel ? 'Deslocamento de volta, após o evento' : 'Após o período do evento';
}
