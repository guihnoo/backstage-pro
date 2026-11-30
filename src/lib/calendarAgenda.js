/**
 * Regras da Agenda (auditoria fase 2, 29/11/2026).
 * Funções puras: ordem dos trabalhos no dia, quem cai num dia, busca e números do mês.
 * Dinheiro e horas usam os mesmos módulos do Início e do Dinheiro (financeMetrics / eventFinance).
 */
import { companyNames, searchNormalize } from './companyEnrichment';
import { calculateEventReceivableAmount, isCancelledEvent, isReceivableEvent } from './eventFinance';
import {
  buildWorkByEvent,
  getWorkDate,
  hoursInPeriod,
  monthRange,
  receivedInPeriod,
  toDateKey,
  workInPeriod,
} from './financeMetrics';

const dayOf = (value) => String(value || '').slice(0, 10);

/** Primeiro dia e último dia do trabalho (sem data final = um dia só). */
export function eventDayRange(event) {
  const start = dayOf(event?.start_date);
  const end = dayOf(event?.end_date) || start;
  return { start, end: end < start ? start : end };
}

/** Ordem da Agenda: data, depois horário (sem horário vai por último no dia), depois título. */
export function compareEventsByDateTime(a, b) {
  const da = dayOf(a?.start_date);
  const db = dayOf(b?.start_date);
  if (da !== db) return da < db ? -1 : 1;
  const ta = String(a?.start_time || '').slice(0, 5);
  const tb = String(b?.start_time || '').slice(0, 5);
  if (ta !== tb) {
    if (!ta) return 1;
    if (!tb) return -1;
    return ta < tb ? -1 : 1;
  }
  return String(a?.title || '').localeCompare(String(b?.title || ''), 'pt-BR');
}

/** Trabalhos não cancelados que ocupam o dia (inclui os de vários dias e os sem data final). */
export function activeEventsOnDate(events = [], dateIso) {
  const day = dayOf(dateIso);
  if (!day) return [];
  return events
    .filter((event) => {
      if (!event || isCancelledEvent(event)) return false;
      const { start, end } = eventDayRange(event);
      return Boolean(start) && day >= start && day <= end;
    })
    .sort(compareEventsByDateTime);
}

/** Busca da Agenda: título, local e qualquer nome do cliente, sem acento e sem pontuação. */
export function eventMatchesSearch(event, client, query) {
  const q = searchNormalize(query);
  if (!q) return true;
  const company = client?.company && typeof client.company === 'object' ? client.company : null;
  const haystack = searchNormalize([
    event?.title,
    event?.location,
    event?.location_city,
    event?.client_name,
    client?.name,
    typeof client?.company === 'string' ? client.company : '',
    ...companyNames(company),
  ].filter(Boolean).join(' '));
  return q.split(' ').every((word) => haystack.includes(word));
}

/**
 * Números do topo da Agenda para o mês de refDate — mesma regra do Início e do Dinheiro:
 * recebido pela data do pagamento; a receber = trabalhos encerrados até o fim do mês e não pagos.
 */
export function calendarMonthStats(events = [], dailyWork = [], refDate = new Date()) {
  const range = monthRange(refDate);
  const workByEvent = buildWorkByEvent(dailyWork);

  const monthEvents = events.filter((event) => {
    if (!event || isCancelledEvent(event)) return false;
    const { start, end } = eventDayRange(event);
    return Boolean(start) && start <= range.end && end >= range.start;
  });
  const monthWork = workInPeriod(dailyWork, range);
  const workDays = new Set(monthWork.map(getWorkDate).filter(Boolean)).size;
  const totalHours = hoursInPeriod(dailyWork, range);

  // Sem data final = trabalho de um dia (getEventStatus trataria como "agendado" para sempre).
  const pending = events
    .map((event) => (event && !event.end_date && event.start_date ? { ...event, end_date: event.start_date } : event))
    .filter((event) => isReceivableEvent(event) && eventDayRange(event).end <= range.end)
    .reduce((sum, event) => sum + calculateEventReceivableAmount(event, workByEvent[event.id] || []), 0);

  return {
    range,
    monthEvents,
    monthWork,
    totalEvents: monthEvents.length,
    workDays,
    totalHours: Math.round(totalHours * 10) / 10,
    uniqueClients: new Set(monthEvents.map((e) => e.client_id).filter(Boolean)).size,
    received: receivedInPeriod(events, range, workByEvent),
    pending,
  };
}

/** Dias do mês ocupados por trabalhos (cada dia de um trabalho de vários dias conta). */
export function bookedDaysInMonth(events = [], refDate = new Date(), labelFor = (e) => e?.title || 'Trabalho') {
  const range = monthRange(refDate);
  const booked = new Map();
  for (const event of events) {
    if (!event || isCancelledEvent(event)) continue;
    const { start, end } = eventDayRange(event);
    if (!start || start > range.end || end < range.start) continue;
    const from = start < range.start ? range.start : start;
    const to = end > range.end ? range.end : end;
    const [y, m, d] = from.split('-').map(Number);
    for (let cur = new Date(y, m - 1, d); toDateKey(cur) <= to; cur.setDate(cur.getDate() + 1)) {
      const day = cur.getDate();
      if (!booked.has(day)) booked.set(day, []);
      booked.get(day).push(labelFor(event));
    }
  }
  return booked;
}

/** Junta dias seguidos do mesmo trabalho: 23, 24, 25, 26 "Disney" → { day: 23, endDay: 26 }. */
export function groupBookedRanges(booked) {
  const days = [...booked.keys()].sort((a, b) => a - b);
  const ranges = [];
  for (const day of days) {
    const title = booked.get(day)[0];
    const last = ranges[ranges.length - 1];
    if (last && last.title === title && last.endDay === day - 1) last.endDay = day;
    else ranges.push({ day, endDay: day, title });
  }
  return ranges;
}
