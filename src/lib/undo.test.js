import { describe, it, expect } from 'vitest';
import { snapshotBefore, undoAll } from './undo';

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

describe('undoAll', () => {
  it('tenta todos mesmo se um falhar, e o retry refaz só os que faltaram', async () => {
    const feitos = [];
    let falharB = true;
    const restore = async (x) => {
      if (x === 'b' && falharB) throw new Error('sem rede');
      feitos.push(x);
    };
    let erro;
    try { await undoAll(['a', 'b', 'c'], restore); } catch (e) { erro = e; }
    expect(feitos).toEqual(['a', 'c']);
    expect(erro.message).toMatch(/1 de 3/);
    falharB = false;
    await erro.retry();
    expect(feitos).toEqual(['a', 'c', 'b']);
  });

  it('sem falhas não lança', async () => {
    await expect(undoAll([1, 2], async () => {})).resolves.toBeUndefined();
  });
});


describe('withClears', () => {
  it('marca em __clear os campos que eram vazios antes', async () => {
    const { withClears } = await import('./undo');
    expect(withClears({ exit_time: null, status: 'pending', daily_cache: null })).toEqual({
      exit_time: null, status: 'pending', daily_cache: null, __clear: ['exit_time', 'daily_cache'],
    });
    expect(withClears({ status: 'pending' })).toEqual({ status: 'pending' });
  });
});
