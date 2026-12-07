import { describe, it, expect, vi, beforeEach } from 'vitest';

const calls = [];
let rows = [];
let eventRow = null;
function chain(table) {
  const q = { table, filters: [], op: 'select' };
  const api = {
    select: () => api,
    eq: (k, v) => { q.filters.push([k, v]); return api; },
    in: (k, v) => { q.filters.push([k, v]); return api; },
    delete: () => { q.op = 'delete'; return api; },
    update: (body) => { q.op = 'update'; q.body = body; return api; },
    single: () => { calls.push(q); return Promise.resolve({ data: eventRow, error: null }); },
    then: (resolve) => {
      calls.push(q);
      return Promise.resolve(q.op === 'select' ? { data: rows, error: null } : { error: null }).then(resolve);
    },
  };
  return api;
}
let rpcCreated = 1;
vi.mock('./supabase', () => ({
  supabase: { from: (t) => chain(t), rpc: () => Promise.resolve({ data: rpcCreated, error: null }) },
}));
vi.mock('./workDay', async (orig) => ({ ...(await orig()), REGIME_POR_DIA_ATIVO: true }));
const { applyAuto12Hours, undoAuto12Hours } = await import('./applyAuto12Hours');

describe('undoAuto12Hours', () => {
  beforeEach(() => { calls.length = 0; });

  it('apaga só os dias criados agora e ainda estimados; desliga auto_hours_applied', async () => {
    rows = [
      { id: 'antigo', origem: 'estimada', notes: '12h automáticas' },  // já existia (keepIds), mesmo estimado
      { id: 'novo1', origem: 'estimada', notes: '12h automáticas (manual)' },
      { id: 'novo2', origem: 'estimada', notes: '12h automáticas (manual)' },
      { id: 'editado', origem: 'lancada', notes: '12h automáticas (manual)' }, // criado agora, horas ajustadas à mão
    ];
    const n = await undoAuto12Hours({ eventId: 'e1', userId: 'u1', keepIds: ['antigo'] });
    expect(n).toBe(2);
    const del = calls.find((c) => c.op === 'delete');
    expect(del.table).toBe('daily_work');
    expect(del.filters).toContainEqual(['id', ['novo1', 'novo2']]);
    expect(del.filters).toContainEqual(['user_id', 'u1']);
    const upd = calls.find((c) => c.op === 'update');
    expect(upd.table).toBe('events');
    expect(upd.body).toEqual({ auto_hours_applied: false });
  });

  it('nada criado: não apaga nada, só desliga a marca', async () => {
    rows = [{ id: 'antigo', origem: 'lancada' }];
    const n = await undoAuto12Hours({ eventId: 'e1', userId: 'u1', keepIds: ['antigo'] });
    expect(n).toBe(0);
    expect(calls.some((c) => c.op === 'delete')).toBe(false);
  });

  it('sem evento ou usuário: erro', async () => {
    await expect(undoAuto12Hours({ eventId: null, userId: 'u1' })).rejects.toThrow();
  });
});

describe('applyAuto12Hours → undo', () => {
  beforeEach(() => { calls.length = 0; });

  it('o Desfazer devolvido protege os dias que já existiam antes das 12 h', async () => {
    eventRow = { id: 'e1', user_id: 'u1', start_date: '2026-01-10', end_date: '2026-01-12', status: 'completed', auto_hours_applied: false };
    rows = [{ id: 'ja-existia', date: '2026-01-10', origem: 'estimada' }];
    const result = await applyAuto12Hours({ eventId: 'e1', userId: 'u1' });
    expect(result.data.success).toBe(true);
    expect(typeof result.undo).toBe('function');

    // Depois das 12 h o banco tem o dia antigo + um novo; o Desfazer só pode apagar o novo.
    rows = [{ id: 'ja-existia', origem: 'estimada' }, { id: 'novo', origem: 'estimada' }];
    calls.length = 0;
    await result.undo();
    const del = calls.find((c) => c.op === 'delete');
    expect(del.filters).toContainEqual(['id', ['novo']]);
  });

  it('outra aba já aplicou (banco criou 0 dias): não oferece Desfazer', async () => {
    eventRow = { id: 'e1', user_id: 'u1', start_date: '2026-01-10', end_date: '2026-01-11', status: 'completed', auto_hours_applied: false };
    rows = [];
    rpcCreated = 0;
    const result = await applyAuto12Hours({ eventId: 'e1', userId: 'u1' });
    rpcCreated = 1;
    expect(result.data.success).toBe(true);
    expect(result.undo).toBeUndefined();
  });
});
