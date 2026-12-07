// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mapRowFromDb } from '../useDailyWork';

const store = new Map();
vi.mock('./offlineDb', () => ({
  deleteMirrorRow: vi.fn(),
  enqueueSyncItem: vi.fn(async () => {}),
  getMirrorRow: vi.fn(async (_s, id) => store.get(id) || null),
  getSyncQueue: vi.fn(async () => []),
  removeSyncItem: vi.fn(),
  resolveRecordId: vi.fn(async (_u, id) => id),
  saveIdMapping: vi.fn(),
  upsertMirrorRow: vi.fn(async (_s, row) => { store.set(row.id, row); }),
}));
vi.mock('../supabase', () => ({ supabase: {} }));
vi.mock('@/lib/googleCalendarPush', () => ({ syncEventToGoogleCalendar: vi.fn() }));

const { mergeOfflinePatch, applyQueueToRows } = await import('./offlineUtils');
const { queueOfflineUpdate } = await import('./offlineSync');

// Cópia guardada no celular (já mapeada: tem os dois nomes de cada campo).
const guardado = () => mapRowFromDb({
  id: 'w1', user_id: 'u1', event_id: 'e1', date: '2026-12-06', entry_time: '08:00', total_hours: 10, notes: 'velho', status: 'pending',
});

describe('cópia local sem internet (07/12/2026)', () => {
  beforeEach(() => store.clear());

  it('Bater saída: junta com a cópia e não perde data, trabalho e entrada', async () => {
    store.set('w1', guardado());
    const row = await queueOfflineUpdate('u1', 'daily_work', 'w1', { exit_time: '20:00', total_hours: 12, status: 'completed' }, 'daily_work', mapRowFromDb);
    expect(row).toMatchObject({ event_id: 'e1', date: '2026-12-06', entry_time: '08:00', exit_time: '20:00', total_hours: 12, status: 'completed' });
    expect(store.get('w1')).toMatchObject({ event_id: 'e1', date: '2026-12-06', exit_time: '20:00' });
  });

  it('tela de horas manda os outros nomes (work_date, hours_worked, description): o novo ganha', async () => {
    store.set('w1', guardado());
    const patch = { work_date: '2026-12-07', hours_worked: 6, description: 'novo' };
    const row = await queueOfflineUpdate('u1', 'daily_work', 'w1', patch, 'daily_work', mapRowFromDb);
    expect(row).toMatchObject({ date: '2026-12-07', work_date: '2026-12-07', total_hours: 6, hours_worked: 6, notes: 'novo', event_id: 'e1' });

    // A lista da tela (cópia + fila pendente) mostra o mesmo.
    const [shown] = applyQueueToRows([store.get('w1')], [{ entity: 'daily_work', op: 'update', recordId: 'w1', userId: 'u1', payload: patch }], 'daily_work', mapRowFromDb);
    expect(shown).toMatchObject({ date: '2026-12-07', total_hours: 6, notes: 'novo' });
  });

  it('sem cópia guardada: fica só com a alteração (como antes)', async () => {
    const row = await queueOfflineUpdate('u1', 'daily_work', 'w9', { exit_time: '20:00' }, 'daily_work', mapRowFromDb);
    expect(row).toMatchObject({ id: 'w9', exit_time: '20:00' });
  });

  it('mergeOfflinePatch: trabalho e despesa trocam os dois nomes juntos', () => {
    expect(mergeOfflinePatch('events', { start_date: 'a', event_date: 'a', title: 't' }, { start_date: 'b' })).toEqual({ start_date: 'b', title: 't' });
    expect(mergeOfflinePatch('expenses', { expense_date: 'a', date: 'a', amount: 5 }, { date: 'b' })).toEqual({ date: 'b', amount: 5 });
    expect(mergeOfflinePatch('clients', { name: 'x' }, { name: 'y' })).toEqual({ name: 'y' });
  });
});
