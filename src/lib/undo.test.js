import { describe, it, expect } from 'vitest';
import { snapshotBefore } from './undo';

describe('snapshotBefore', () => {
  it('guarda só os campos que a gravação vai trocar, com os valores de antes', () => {
    const event = { id: 'e1', title: 'Show', payment_status: 'pending', paid: false, paid_amount: null, status: 'confirmed' };
    const update = { payment_status: 'paid', paid: true, paid_amount: 700, paid_date: '2026-12-06', status: 'completed' };
    expect(snapshotBefore(event, update)).toEqual({
      payment_status: 'pending', paid: false, paid_amount: null, paid_date: null, status: 'confirmed',
    });
  });

  it('campo que não existia volta como null; nada além do update entra', () => {
    expect(snapshotBefore({ title: 'x' }, { paid_date_meta: { source: 'estimated' } })).toEqual({ paid_date_meta: null });
    expect(snapshotBefore(null, {})).toEqual({});
  });
});
