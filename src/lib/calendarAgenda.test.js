import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  activeEventsOnDate,
  bookedDaysInMonth,
  groupBookedRanges,
  calendarMonthStats,
  compareEventsByDateTime,
  eventMatchesSearch,
} from './calendarAgenda';
import { buildAvailabilityMessage } from './whatsapp';

afterEach(() => vi.useRealTimers());

describe('agenda: ordem e dias', () => {
  it('ordena por data e horário; sem horário vai por último no dia', () => {
    const list = [
      { id: 'c', start_date: '2026-11-23', title: 'Sem hora' },
      { id: 'b', start_date: '2026-11-23', start_time: '14:00:00', title: 'Tarde' },
      { id: 'a', start_date: '2026-11-23', start_time: '08:00', title: 'Manhã' },
      { id: 'z', start_date: '2026-11-22', title: 'Antes' },
    ];
    expect([...list].sort(compareEventsByDateTime).map((e) => e.id)).toEqual(['z', 'a', 'b', 'c']);
  });

  it('dia inclui trabalho de vários dias e sem data final; cancelado fica fora', () => {
    const list = [
      { id: 1, start_date: '2026-11-23', end_date: '2026-11-26' },
      { id: 2, start_date: '2026-11-24', end_date: null },
      { id: 3, start_date: '2026-11-24', end_date: '2026-11-24', status: 'cancelado' },
      { id: 4, start_date: '2026-11-25', end_date: '2026-11-25' },
    ];
    expect(activeEventsOnDate(list, '2026-11-24').map((e) => e.id)).toEqual([1, 2]);
  });
});

describe('agenda: busca', () => {
  it('ignora acento e pontuação e acha por razão social ou apelido', () => {
    const ev = { title: 'Montagem', location: 'São Paulo' };
    const client = { name: 'Sincronia', catalog: { legal_name: 'Sincronia Eventos Ltda.', aliases: ['SYNC'] } };
    expect(eventMatchesSearch(ev, client, 'sao paulo')).toBe(true);
    expect(eventMatchesSearch(ev, client, 'eventos ltda')).toBe(true);
    expect(eventMatchesSearch(ev, client, 'sync')).toBe(true);
    expect(eventMatchesSearch(ev, client, 'montagem sincronia')).toBe(true);
    expect(eventMatchesSearch(ev, client, 'rio')).toBe(false);
  });
});

describe('agenda: números do mês', () => {
  it('segue a regra do Início: recebido pela data do pagamento, horas antigas contam', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 29, 12));
    const events = [
      { id: 'pago', client_id: 'c1', start_date: '2026-10-20', end_date: '2026-10-20', payment_status: 'paid', paid_amount: 700, paid_date: '2026-11-05' },
      { id: 'cancelado-pago', start_date: '2026-11-02', end_date: '2026-11-02', status: 'cancelled', payment_status: 'paid', paid_amount: 999, paid_date: '2026-11-03' },
      { id: 'legado', start_date: '2026-11-01', end_date: '2026-11-01', payment_status: 'paid', actual_revenue: 300, paid_date: '2026-11-10' },
      { id: 'futuro-pago', start_date: '2026-11-01', end_date: '2026-11-01', payment_status: 'paid', paid_amount: 50, paid_date: '2026-11-30' },
      { id: 'devendo', client_id: 'c2', start_date: '2026-11-23', end_date: '2026-11-26', payment_status: 'pending', daily_cache_value: 500 },
      { id: 'proximo', client_id: 'c2', start_date: '2026-12-02', end_date: '2026-12-02', payment_status: 'pending', daily_cache_value: 500 },
    ];
    const work = [
      { event_id: 'devendo', date: '2026-11-23', total_hours: 10 },
      { event_id: 'devendo', work_date: '2026-11-24', total_hours: 12 },
    ];
    const s = calendarMonthStats(events, work, new Date(2026, 10, 15));
    expect(s.received).toBe(1000); // 700 + 300 (sem cancelado e sem data futura)
    expect(s.totalHours).toBe(22);
    expect(s.workDays).toBe(2);
    expect(s.totalEvents).toBe(3); // legado, futuro-pago, devendo (cancelado, outubro e dezembro fora)
    expect(s.pending).toBeGreaterThan(0);
    expect(calendarMonthStats(events, work, new Date(2026, 9, 15)).pending).toBe(0);
    // trabalho passado sem data final continua "a receber"
    const semFim = [{ id: 'x', start_date: '2026-11-10', end_date: null, payment_status: 'pending', daily_cache_value: 400 }];
    expect(calendarMonthStats(semFim, [], new Date(2026, 10, 15)).pending).toBe(400);
  });
});

describe('dias livres para o WhatsApp', () => {
  it('trabalho de vários dias ocupa todos os dias, inclusive vindo do mês anterior', () => {
    const events = [
      { title: 'Disney', start_date: '2026-11-23', end_date: '2026-11-26' },
      { title: 'Virada', start_date: '2026-10-30', end_date: '2026-11-02' },
      { title: 'Cancelado', start_date: '2026-11-10', end_date: '2026-11-10', status: 'cancelled' },
    ];
    const booked = bookedDaysInMonth(events, new Date(2026, 10, 1));
    expect([...booked.keys()].sort((a, b) => a - b)).toEqual([1, 2, 23, 24, 25, 26]);
    expect(booked.get(25)).toEqual(['Disney']);
  });

  it('junta dias seguidos do mesmo trabalho numa linha só', () => {
    const events = [
      { title: 'Disney', start_date: '2026-11-23', end_date: '2026-11-26' },
      { title: 'Feira', start_date: '2026-11-27', end_date: '2026-11-27' },
      { title: 'Disney', start_date: '2026-11-29', end_date: '2026-11-29' },
    ];
    const ranges = groupBookedRanges(bookedDaysInMonth(events, new Date(2026, 10, 1)));
    expect(ranges).toEqual([
      { day: 23, endDay: 26, title: 'Disney' },
      { day: 27, endDay: 27, title: 'Feira' },
      { day: 29, endDay: 29, title: 'Disney' },
    ]);
    const msg = buildAvailabilityMessage({ monthLabel: 'Novembro', freeDays: [28], bookedShows: ranges });
    expect(msg).toContain('Dias 23 a 26 — Disney');
    expect(msg).toContain('Dia 27 — Feira');
  });
});
