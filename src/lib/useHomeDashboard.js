import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from './supabase';
import { useRealtimeRefetch } from './useRealtimeRefetch';
import { todayLocalISO, countUniqueWorkDays } from '@/components/utils/dateUtils';
import {
  calcEventDays,
  isCancelledEvent,
  isReceivableEvent,
  sumReceivableAmount,
  calculateEventReceivableAmount,
  daysOverduePayment,
  isPaymentOverdue,
} from './eventFinance';
import {
  buildWorkByEvent,
  monthRange,
  receivedInPeriod,
  workInPeriod,
} from './financeMetrics';
import { mapRowFromDb } from './useDailyWork';
import { getClientDisplayName } from './eventDisplay';

// producer: WhatsApp de quem chamou (migração 053) para o botão do card do Início
const EVENT_SELECT = '*, clients (id, name, email, phone), producer:client_contacts (phone)';

const EMPTY_STATS = {
  faturamento_pago: 0,
  a_receber: 0,
  horas_trabalhadas: 0,
  eventos_count: 0,
  diarias_count: 0,
  clientes_ativos: 0,
};

function eventValue(e) {
  if (Number(e.actual_revenue) > 0) return Number(e.actual_revenue);
  if (Number(e.estimated_revenue) > 0) return Number(e.estimated_revenue);
  if (Number(e.daily_cache_value) > 0) {
    return Math.round(Number(e.daily_cache_value) * calcEventDays(e) * 100) / 100;
  }
  return 0;
}

function computeStats(events, workRows) {
  const month = monthRange();
  const { start: monthStart, end: monthEnd } = month;
  const monthEvents = events.filter(
    (e) =>
      !isCancelledEvent(e) &&
      e.start_date <= monthEnd &&
      e.end_date >= monthStart
  );
  const receivableEvents = events.filter((e) =>
    ['pending', 'unpaid', 'partial'].includes(e.payment_status)
  );
  const monthWork = workInPeriod(workRows, month);
  const workByEvent = buildWorkByEvent(workRows);

  return {
    faturamento_pago: receivedInPeriod(events, month, workByEvent),
    a_receber: sumReceivableAmount(receivableEvents, workByEvent),
    horas_trabalhadas: monthWork.reduce((sum, d) => sum + (d.total_hours || 0), 0),
    eventos_count: monthEvents.length,
    diarias_count: countUniqueWorkDays(monthWork),
    clientes_ativos: new Set(monthEvents.map((e) => e.client_id).filter(Boolean)).size,
  };
}

const isActiveStatus = (e) => !isCancelledEvent(e) && ['pending', 'confirmed'].includes(e.status);
// Hoje: "realizado" marcado no meio de um job de vários dias não pode esconder o CHEGUEI (Fox 24–27/11).
const isTodayStatus = (e) => !isCancelledEvent(e) && ['pending', 'confirmed', 'completed'].includes(e.status);

/**
 * Trabalhos de hoje, na ordem em que aparecem na Home (CHEGUEI de cada um).
 * 1) turno aberto (chegou e não saiu) primeiro;
 * 2) depois os que ainda não começaram, pelo horário de início (sem horário vai por último);
 * 3) os já encerrados hoje descem para o fim.
 */
export function pickEventosHoje(events, today, workRows = []) {
  const active = (events || []).filter(
    (e) => isTodayStatus(e) && e.start_date <= today && (e.end_date || e.start_date) >= today
  );
  if (active.length <= 1) return active;

  const workToday = new Map();
  for (const w of workRows || []) {
    if (w?.event_id && (w.work_date || w.date) === today) workToday.set(w.event_id, w);
  }
  const stage = (e) => {
    const w = workToday.get(e.id);
    if (w?.entry_time && !w?.exit_time) return 0;
    if (w?.exit_time) return 2;
    return 1;
  };
  const time = (e) => (e.start_time ? String(e.start_time).slice(0, 5) : '99:99');

  return [...active].sort(
    (a, b) =>
      stage(a) - stage(b) ||
      time(a).localeCompare(time(b)) ||
      String(b.start_date).localeCompare(String(a.start_date)) ||
      String(a.title || '').localeCompare(String(b.title || ''))
  );
}

function pickProximoEvento(events, today, workRows = []) {
  const hoje = pickEventosHoje(events, today, workRows);
  if (hoje.length) return hoje[0];

  const upcoming = (events || []).filter((e) => isActiveStatus(e) && e.start_date >= today);
  return (
    upcoming.sort(
      (a, b) =>
        a.start_date.localeCompare(b.start_date) ||
        (a.start_time ? String(a.start_time) : '99:99').localeCompare(b.start_time ? String(b.start_time) : '99:99')
    )[0] || null
  );
}

function buildPaymentAlerts(receivableEvents) {
  return receivableEvents
    .filter(isReceivableEvent)
    .map((event) => {
      const daysOverdue = daysOverduePayment(event);
      const overdue = isPaymentOverdue(event);
      const value = eventValue(event);
      return {
        id: event.id,
        type: overdue ? 'overdue' : 'pending',
        title: `${getClientDisplayName(event.clients) || 'Sem empresa'} — R$${value.toLocaleString('pt-BR')}`,
        daysOverdue,
        description: overdue
          ? `Vencimento passado há ${daysOverdue} dia${daysOverdue !== 1 ? 's' : ''}`
          : event.payment_due_date
            ? `Vence em ${new Date(event.payment_due_date + 'T12:00:00').toLocaleDateString('pt-BR')}`
            : 'Aguardando pagamento',
        clientId: event.client_id,
        clientName: getClientDisplayName(event.clients) || 'Sem empresa',
        phone: event.clients?.phone || null,
        amount: value,
        eventTitle: event.title,
        eventStartDate: event.start_date,
      };
    })
    .sort((a, b) => b.daysOverdue - a.daysOverdue);
}

function buildReceivableRows(receivableEvents, workByEvent) {
  const byClient = {};

  for (const event of receivableEvents) {
    if (!isReceivableEvent(event)) continue;

    const clientId = event.client_id || event.clients?.id || 'unknown';
    const amount = calculateEventReceivableAmount(event, workByEvent[event.id] || []);
    const daysOverdue = daysOverduePayment(event);

    if (!byClient[clientId]) {
      byClient[clientId] = {
        clientId,
        clientName: getClientDisplayName(event.clients) || 'Sem empresa',
        phone: event.clients?.phone || null,
        totalAmount: 0,
        eventsCount: 0,
        maxDaysOverdue: 0,
        events: [],
      };
    }

    const row = byClient[clientId];
    row.totalAmount += amount;
    row.eventsCount += 1;
    row.maxDaysOverdue = Math.max(row.maxDaysOverdue, daysOverdue);
    row.events.push({
      id: event.id,
      title: event.title,
      start_date: event.start_date,
      amount,
      daysOverdue,
    });
    if (!row.phone && event.clients?.phone) {
      row.phone = event.clients.phone;
    }
  }

  return Object.values(byClient).sort((a, b) => b.totalAmount - a.totalAmount);
}

export function deriveDashboard(eventsRaw, workRaw) {
  const today = todayLocalISO();
  const events = eventsRaw || [];
  const workRows = (workRaw || []).map(mapRowFromDb);
  const workByEvent = buildWorkByEvent(workRows);

  const receivableEvents = events.filter((e) =>
    ['pending', 'unpaid', 'partial'].includes(e.payment_status)
  );

  const upcomingEvents = events
    .filter((e) => !isCancelledEvent(e) && e.end_date >= today)
    .sort((a, b) => a.start_date.localeCompare(b.start_date))
    .slice(0, 30);

  return {
    stats: computeStats(events, workRows),
    proximoEvento: pickProximoEvento(events, today, workRows),
    eventosHoje: pickEventosHoje(events, today, workRows),
    alerts: buildPaymentAlerts(receivableEvents),
    receivableRows: buildReceivableRows(receivableEvents, workByEvent),
    upcomingEvents,
    dailyWork: workRows,
  };
}

/**
 * Cockpit Home — 2 requests Supabase (events + daily_work) em vez de ~10 hooks paralelos.
 */
export function useHomeDashboard(userId) {
  const [stats, setStats] = useState(EMPTY_STATS);
  const [proximoEvento, setProximoEvento] = useState(null);
  const [eventosHoje, setEventosHoje] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [receivableRows, setReceivableRows] = useState([]);
  const [upcomingEvents, setUpcomingEvents] = useState([]);
  const [dailyWork, setDailyWork] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [version, setVersion] = useState(0);
  const silentRef = useRef(false);
  const pendingRef = useRef(null);

  const refetch = useCallback((opts = {}) => {
    if (opts?.silent) silentRef.current = true;
    return new Promise((resolve, reject) => {
      pendingRef.current = { resolve, reject };
      setVersion((v) => v + 1);
    });
  }, []);

  useRealtimeRefetch(['events', 'daily_work'], refetch);

  useEffect(() => {
    if (!userId) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    const { start: monthStart, end: monthEnd } = monthRange();
    const today = todayLocalISO();
    const silent = silentRef.current;
    silentRef.current = false;

    async function load() {
      if (!silent) {
        setLoading(true);
        setError(null);
      }

      try {
        const eventsFilter = [
          `and(start_date.lte.${monthEnd},end_date.gte.${monthStart})`,
          // recebido conta pela data do pagamento: shows de outros meses pagos neste mês
          `and(payment_status.eq.paid,paid_date.gte.${monthStart},paid_date.lte.${monthEnd})`,
          'payment_status.in.(pending,unpaid,partial)',
          `and(end_date.gte.${today},status.neq.cancelled)`,
        ].join(',');

        const [eventsRes, workRes] = await Promise.all([
          supabase
            .from('events')
            .select(EVENT_SELECT)
            .eq('user_id', userId)
            .or(eventsFilter)
            .order('start_date', { ascending: true }),
          supabase.from('daily_work').select('*').eq('user_id', userId).order('date', { ascending: false }),
        ]);

        if (eventsRes.error) throw eventsRes.error;
        if (workRes.error) throw workRes.error;

        if (cancelled) return;

        const derived = deriveDashboard(eventsRes.data, workRes.data);
        setStats(derived.stats);
        setProximoEvento(derived.proximoEvento);
        setEventosHoje(derived.eventosHoje);
        setAlerts(derived.alerts);
        setReceivableRows(derived.receivableRows);
        setUpcomingEvents(derived.upcomingEvents);
        setDailyWork(derived.dailyWork);
      } catch (err) {
        if (!cancelled) setError(err.message);
        pendingRef.current?.reject?.(err);
      } finally {
        if (!cancelled) setLoading(false);
        pendingRef.current?.resolve?.();
        pendingRef.current = null;
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [userId, version]);

  const totalReceivable = useMemo(
    () => receivableRows.reduce((sum, r) => sum + r.totalAmount, 0),
    [receivableRows]
  );

  return {
    stats,
    proximoEvento,
    eventosHoje,
    alerts,
    receivableRows,
    totalReceivable,
    upcomingEvents,
    dailyWork,
    loading,
    error,
    refetch,
  };
}
