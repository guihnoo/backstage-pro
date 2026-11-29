import { describe, it, expect, vi, afterEach } from 'vitest';
import { pickEventosHoje, deriveDashboard } from './useHomeDashboard';

const today = '2026-11-28';
const ev = (id, extra = {}) => ({
  id, title: id, status: 'confirmed', start_date: '2026-11-28', end_date: '2026-12-23', ...extra,
});

describe('pickEventosHoje (CHEGUEI com 2+ trabalhos no dia)', () => {
  afterEach(() => vi.useRealTimers());

  it('ordena pelo horário de início; sem horário vai por último', () => {
    const list = pickEventosHoje([ev('noite', { start_time: '19:00' }), ev('semHora'), ev('manha', { start_time: '08:00:00' })], today);
    expect(list.map((e) => e.id)).toEqual(['manha', 'noite', 'semHora']);
  });

  it('turno aberto sobe para o topo e turno encerrado desce', () => {
    const work = [
      { event_id: 'manha', work_date: today, entry_time: '08:00', exit_time: '12:00' },
      { event_id: 'noite', work_date: today, entry_time: '18:50', exit_time: null },
    ];
    const list = pickEventosHoje(
      [ev('manha', { start_time: '08:00' }), ev('tarde', { start_time: '14:00' }), ev('noite', { start_time: '19:00' })],
      today,
      work
    );
    expect(list.map((e) => e.id)).toEqual(['noite', 'tarde', 'manha']);
  });

  it('job de vários dias marcado como realizado no meio continua no CHEGUEI (caso Fox 24–27/11)', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-26T09:00:00-03:00'));
    const fox = ev('fox', { start_date: '2026-11-24', end_date: '2026-11-27', status: 'completed' });
    const disney = ev('disney', { start_date: '2026-11-28', end_date: '2026-12-23' });
    const d = deriveDashboard([fox, disney], []);
    expect(d.proximoEvento.id).toBe('fox');
  });

  it('ignora cancelados, futuros e encerrados', () => {
    const list = pickEventosHoje(
      [ev('ok'), ev('cancelado', { status: 'cancelled' }), ev('amanha', { start_date: '2026-11-29' }), ev('acabou', { end_date: '2026-11-27' })],
      today
    );
    expect(list.map((e) => e.id)).toEqual(['ok']);
  });

  it('dashboard: principal é o primeiro de hoje e a lista vem junto', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-28T15:00:00-03:00'));
    const d = deriveDashboard([ev('b', { start_time: '20:00' }), ev('a', { start_time: '09:00' })], []);
    expect(d.proximoEvento.id).toBe('a');
    expect(d.eventosHoje.map((e) => e.id)).toEqual(['a', 'b']);
  });
});
