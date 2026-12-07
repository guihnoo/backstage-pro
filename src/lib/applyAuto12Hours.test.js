import { describe, it, expect, vi, beforeEach } from 'vitest';

const calls = [];
let rows = [];
function chain(table) {
  const q = { table, filters: [], op: 'select' };
  const api = {
    select: () => api,
    eq: (k, v) => { q.filters.push([k, v]); return api; },
    in: (k, v) => { q.filters.push([k, v]); return api; },
    delete: () => { q.op = 'delete'; return api; },
    update: (body) => { q.op = 'update'; q.body = body; return api; },
    then: (resolve) => {
      calls.push(q);
      return Promise.resolve(q.op === 'select' ? { data: rows, error: null } : { error: null }).then(resolve);
    },
  };
  return api;
}
vi.mock('./supabase', () => ({ supabase: { from: (t) => chain(t) } }));
const { undoAuto12Hours } = await import('./applyAuto12Hours');

describe('undoAuto12Hours', () => {
  beforeEach(() => { calls.length = 0; });

  it('apaga só os dias criados agora e ainda estimados; desliga auto_hours_applied', async () => {
    rows = [
      { id: 'antigo', origem: 'lancada', notes: null },          // já existia (keepIds)
      { id: 'novo1', origem: 'estimada', notes: '12h automáticas (manual)' },
      { id: 'novo2', origem: 'estimada', notes: '12h automáticas (manual)' },
      { id: 'editado', origem: 'lancada', notes: 'ajustei a saída' }, // criado agora mas já editado à mão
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
