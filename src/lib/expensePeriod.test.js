import { describe, it, expect } from 'vitest';
import { expensePeriodNote, expensePeriodPosition } from './expensePeriod';
import { buildEventReport } from './whatsapp';

const event = { start_date: '2026-11-24', end_date: '2026-11-27' };

describe('expensePeriod', () => {
  it('marca a viagem de ida no dia anterior (caso real do fechamento)', () => {
    const bus = { expense_date: '2026-11-23', category: 'passagem' };
    expect(expensePeriodPosition(bus, event)).toBe('before');
    expect(expensePeriodNote(bus, event)).toBe('Deslocamento de ida, antes do evento');
  });

  it('marca volta e despesas não ligadas a deslocamento', () => {
    expect(expensePeriodNote({ date: '2026-11-28', category: 'uber' }, event)).toBe('Deslocamento de volta, após o evento');
    expect(expensePeriodNote({ date: '2026-11-23', category: 'alimentacao' }, event)).toBe('Antes do período do evento');
  });

  it('não marca despesas dentro do período nem sem data', () => {
    expect(expensePeriodNote({ date: '2026-11-24', category: 'uber' }, event)).toBe('');
    expect(expensePeriodNote({ date: '2026-11-27', category: 'uber' }, event)).toBe('');
    expect(expensePeriodNote({ category: 'uber' }, event)).toBe('');
    expect(expensePeriodNote({ date: '2026-11-24' }, { start_date: '2026-11-24' })).toBe('');
  });

  it('aparece no relatório do WhatsApp', () => {
    const msg = buildEventReport({
      event: { ...event, title: 'Fox', cache_value: 500 },
      client: { name: 'Fox' },
      work: [],
      expenses: [{ id: 1, title: 'Ônibus', amount: 244.99, date: '2026-11-23', category: 'passagem', is_reimbursable: true, paid_by: 'client_reimburses' }],
    });
    expect(msg).toContain('deslocamento de ida, antes do evento');
  });
});
