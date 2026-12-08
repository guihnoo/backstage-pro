import { useMemo, useRef } from 'react';
import { m as motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  format,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  isSameMonth,
  isSameDay,
  parseISO,
} from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { getEventCacheAmount, isReceivableEvent } from '@/lib/eventFinance';
import { getEventStatus, todayLocalISO, todayLocalDate } from '@/components/utils/dateUtils';

const WEEKDAYS = [
  { label: 'D', color: '#ff2e88' },
  { label: 'S', color: '#a8a8a8' },
  { label: 'T', color: '#a8a8a8' },
  { label: 'Q', color: '#a8a8a8' },
  { label: 'Q', color: '#a8a8a8' },
  { label: 'S', color: '#a8a8a8' },
  { label: 'S', color: '#ffd400' },
];

export default function AllAccessCalendar({
  currentDate,
  events = [],
  clients = [],
  selectedDate,
  onDateSelect,
  onEventClick,
  onNewEvent,
  onRegisterWork,
  onAddExpense,
  formatCurrency,
  isVisible = true,
  loading = false,
  dailyWork = [],
}) {
  const reduceMotion = useReducedMotion();
  // Dias com horas registradas (para o ponto amarelo/rosa em cada dia que já passou).
  const workDays = useMemo(() => new Set((dailyWork || []).map((w) => String(w.work_date || w.date || '').slice(0, 10)).filter(Boolean)), [dailyWork]);
  const todayIso = todayLocalISO(); // "hoje" no fuso do app (São Paulo), igual ao Início
  const clientMap = useMemo(() => {
    const map = new Map();
    for (const c of clients) map.set(c.id, c);
    return map;
  }, [clients]);

  // Calendar cells
  const monthStart = startOfMonth(currentDate);
  const monthEnd = endOfMonth(monthStart);
  const calendarStart = startOfWeek(monthStart, { weekStartsOn: 0 });
  const calendarEnd = endOfWeek(monthEnd, { weekStartsOn: 0 });
  const calendarDays = useMemo(() => {
    return eachDayOfInterval({ start: calendarStart, end: calendarEnd });
  }, [calendarStart, calendarEnd]);

  // Events map by ISO date
  const eventsByDay = useMemo(() => {
    const map = new Map();
    for (const ev of events) {
      if (ev.status === 'cancelled') continue;
      const startIso = ev.start_date ? ev.start_date.slice(0, 10) : null;
      const endIso = ev.end_date ? ev.end_date.slice(0, 10) : startIso;
      if (!startIso) continue;

      let cur = parseISO(startIso);
      const end = endIso ? parseISO(endIso) : cur;
      while (cur <= end) {
        const key = format(cur, 'yyyy-MM-dd');
        if (!map.has(key)) map.set(key, []);
        map.get(key).push(ev);
        cur = new Date(cur.getTime() + 86400000);
      }
    }
    return map;
  }, [events]);

  const activeSelected = selectedDate ? (selectedDate instanceof Date ? selectedDate : parseISO(selectedDate)) : todayLocalDate();

  // Direção do movimento (motion, 03/12/2026): a Agenda segue o dedo — mês/dia seguinte entra
  // pela direita, anterior pela esquerda. Chave só no bloco (nunca na rota: ver S158).
  const monthKey = format(currentDate, 'yyyy-MM');
  const prevMonthRef = useRef(monthKey);
  const monthDirRef = useRef(0);
  if (prevMonthRef.current !== monthKey) {
    monthDirRef.current = monthKey > prevMonthRef.current ? 1 : -1;
    prevMonthRef.current = monthKey;
  }
  const prevDayRef = useRef(null);
  const dayDirRef = useRef(1);
  const selectedIsoNow = format(activeSelected, 'yyyy-MM-dd');
  if (prevDayRef.current !== selectedIsoNow) {
    dayDirRef.current = prevDayRef.current && selectedIsoNow < prevDayRef.current ? -1 : 1;
    prevDayRef.current = selectedIsoNow;
  }
  const dayDir = dayDirRef.current;
  const selectedIso = format(activeSelected, 'yyyy-MM-dd');
  const selectedEvents = eventsByDay.get(selectedIso) || [];

  return (
    <div className="flex flex-col gap-4">
      {/* Weekday headers */}
      <div>
        <div className="grid grid-cols-7 mb-1">
          {WEEKDAYS.map((w, i) => (
            <div
              key={i}
              style={{ color: w.color }}
              className="text-center font-tag text-[11px] font-bold tracking-wider"
            >
              {w.label}
            </div>
          ))}
        </div>

        {/* 7-column month grid matching All Access Board C with continuous multi-day bars */}
        <motion.div
          key={monthKey}
          role="grid"
          className="grid grid-cols-7 gap-y-1.5 gap-x-0"
          initial={monthDirRef.current && !reduceMotion ? { opacity: 0, x: monthDirRef.current * 32 } : false}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
        >
          {calendarDays.map((day) => {
            const iso = format(day, 'yyyy-MM-dd');
            const dayNum = day.getDate();
            const col = day.getDay(); // 0 = Dom, 6 = Sab
            const inMonth = isSameMonth(day, currentDate);
            const isSel = isSameDay(day, activeSelected);
            const isToday = iso === todayIso;
            const dayEvents = eventsByDay.get(iso) || [];
            const hasEvents = dayEvents.length > 0;
            const topEvent = dayEvents[0];

            let barColor = '#ffd400';
            let barTextColor = '#0a0a0a';
            let barLeft = '4px';
            let barRight = '4px';
            let barBorderRadius = '4px';
            let barLabel = '';

            if (topEvent) {
              const fromIso = topEvent.start_date ? topEvent.start_date.slice(0, 10) : iso;
              const toIso = topEvent.end_date ? topEvent.end_date.slice(0, 10) : fromIso;
              const isEventStart = iso === fromIso;
              const isEventEnd = iso === toIso;
              const isRowStart = col === 0;
              const isRowEnd = col === 6;

              // Cores que batem com a legenda (conselho 03/12): rosa só para "a receber" de verdade
              // (já terminou e não foi pago); trabalho ainda por confirmar fica amarelo-claro.
              if (topEvent.payment_status === 'paid') {
                barColor = '#5a5a5a';
                barTextColor = '#ffffff';
              } else if (isReceivableEvent(topEvent)) {
                barColor = '#ff2e88';
                barTextColor = '#0a0a0a';
              } else if (topEvent.status === 'confirmed') {
                barColor = '#ffd400';
                barTextColor = '#0a0a0a';
              } else {
                barColor = '#fff0a0';
                barTextColor = '#0a0a0a';
              }

              // Multi-day continuous bar geometry
              barLeft = isEventStart ? '4px' : (isRowStart ? '2px' : '-2px');
              barRight = isEventEnd ? '4px' : (isRowEnd ? '2px' : '-2px');
              barBorderRadius = `${isEventStart ? '4px' : '0'} ${isEventEnd ? '4px' : '0'} ${isEventEnd ? '4px' : '0'} ${isEventStart ? '4px' : '0'}`;

              // Display client/company name on start of event or start of row (week continuity)
              if (isEventStart || isRowStart) {
                const clientObj = topEvent.client_id ? clientMap.get(topEvent.client_id) : null;
                barLabel = clientObj?.name || topEvent.title || 'Evento';
              }
            }

            return (
              <div key={iso} className="h-[58px] relative">
                <button
                  type="button"
                  onClick={() => onDateSelect?.(day)}
                  aria-label={barLabel ? `Dia ${dayNum}: ${barLabel}` : `Dia ${dayNum}`}
                  aria-current={isToday ? 'date' : undefined}
                  className={`absolute inset-y-0 inset-x-[2px] rounded-[10px] p-0 flex flex-col items-center justify-start pt-1.5 transition-all duration-150 ${
                    isSel
                      ? 'bg-[#222222] ring-1 ring-[#ffd400]'
                      : inMonth
                      ? 'bg-[#141414] hover:bg-[#1a1a1a]'
                      : 'bg-[#0d0d0d] opacity-35'
                  }`}
                >
                  <span
                    className={`w-[26px] h-[26px] rounded-full flex items-center justify-center font-poster text-[15px] leading-none ${
                      isToday
                        ? 'bg-[#ffd400] text-[#0a0a0a] font-bold shadow-sm'
                        : isSel
                        ? 'text-[#ffd400] font-bold'
                        : inMonth
                        ? 'text-white'
                        : 'text-[#888888]'
                    }`}
                  >
                    {dayNum}
                  </span>
                  {hasEvents && iso < todayIso && (
                    <span
                      aria-hidden="true"
                      className="mt-[3px] w-[5px] h-[5px] rounded-full"
                      style={{ background: workDays.has(iso) ? '#ffd400' : '#ff2e88' }}
                    />
                  )}
                </button>

                {/* Continuous event bar under date number */}
                {hasEvents && (
                  <div
                    onClick={() => onDateSelect?.(day)}
                    style={{
                      background: barColor,
                      left: barLeft,
                      right: barRight,
                      borderRadius: barBorderRadius,
                    }}
                    className="absolute bottom-1 h-4 flex items-center px-1 overflow-hidden pointer-events-auto cursor-pointer z-10 shadow-sm"
                  >
                    {barLabel && (
                      <span
                        style={{ color: barTextColor }}
                        className="font-sans text-[8.5px] font-black uppercase tracking-tight truncate leading-none"
                      >
                        {barLabel}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </motion.div>

        {/* Legend */}
        <div className="flex items-center gap-3 mt-2 px-1 font-tag text-[10px] text-[#a8a8a8]">
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-1.5 rounded-sm bg-[#ffd400]" />
            confirmado
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-1.5 rounded-sm bg-[#fff0a0]" />
            a confirmar
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-1.5 rounded-sm bg-[#ff2e88]" />
            a receber
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-1.5 rounded-sm bg-[#5a5a5a]" />
            pago
          </span>
          <span className="flex items-center gap-1.5 ml-auto">
            <span className="w-[5px] h-[5px] rounded-full bg-[#ff2e88]" />
            falta hora
          </span>
        </div>
      </div>

      {/* Selected day section */}
      <AnimatePresence mode="popLayout" initial={false} custom={dayDir}>
      <motion.div
        key={selectedIso}
        custom={dayDir}
        variants={{
          enter: (d) => (reduceMotion ? { opacity: 0 } : { opacity: 0, x: 24 * d }),
          center: { opacity: 1, x: 0 },
          exit: (d) => (reduceMotion ? { opacity: 0 } : { opacity: 0, x: -24 * d }),
        }}
        initial="enter"
        animate="center"
        exit="exit"
        transition={{ duration: 0.22, ease: 'easeOut' }}
        className="flex flex-col gap-2 pt-2"
      >
        <div className="font-tag text-[11px] tracking-[2px] text-[#a8a8a8] uppercase">
          {format(activeSelected, 'yyyy-MM-dd') === todayIso ? 'HOJE · ' : ''}
          {format(activeSelected, "d 'de' MMMM", { locale: ptBR })}
        </div>

        {selectedEvents.length > 0 ? (
          <div className="space-y-3">
            {selectedEvents.map((ev) => {
              const cl = clientMap.get(ev.client_id);
              const amount = getEventCacheAmount(ev);
              const evStatus = getEventStatus(ev);
              const isPaid = ev.payment_status === 'paid';

              // Selo que diz a verdade (conselho 03/12): realizado e não pago = A RECEBER.
              let statusColor = '#ffd400';
              let statusLabel = 'CONFIRMADO';
              if (isPaid) {
                statusColor = '#8a8a8a';
                statusLabel = 'PAGO';
              } else if (evStatus === 'cancelled' || ev.status === 'cancelled') {
                statusColor = '#5a5a5a';
                statusLabel = 'CANCELADO';
              } else if (isReceivableEvent(ev)) {
                statusColor = '#ff2e88';
                statusLabel = 'A RECEBER';
              } else if (evStatus === 'pending' || ev.status === 'pending') {
                statusColor = '#fff0a0';
                statusLabel = 'A CONFIRMAR';
              }

              return (
                <section
                  key={ev.id}
                  className="rounded-2xl bg-[#161616] border border-[#222222] overflow-hidden flex shadow-lg transition-all"
                >
                  {/* Left color bar */}
                  <div
                    style={{ background: ev.color || statusColor }}
                    className="w-2.5 flex-shrink-0"
                  />
                  <div className="flex-1 p-3.5 flex flex-col gap-2 min-w-0">
                    <div className="flex justify-between items-start gap-2">
                      <div className="min-w-0">
                        <h3 className="font-poster text-[22px] leading-tight text-white uppercase truncate">
                          {ev.title}
                        </h3>
                        <p className="text-[13px] text-[#c8c8c8] truncate mt-0.5">
                          {cl?.name || ev.location || 'Sem cliente'}
                        </p>
                      </div>
                      <span
                        style={{ background: statusColor }}
                        className="flex-shrink-0 h-6 px-2.5 rounded-full text-[#0a0a0a] font-tag text-[10px] font-bold flex items-center justify-center uppercase"
                      >
                        {statusLabel}
                      </span>
                    </div>

                    <div className="flex justify-between items-baseline">
                      <span className="font-tag text-[12px] text-[#a8a8a8]">
                        {ev.start_time ? ev.start_time.slice(0, 5) : 'Dia todo'}
                        {ev.location ? ` · ${ev.location}` : ''}
                      </span>
                      <span className="font-poster text-[20px] text-white">
                        {!isVisible ? '•••••' : amount > 0 ? formatCurrency(amount) : <span className="font-tag text-[12px] text-[#888888]">sem cachê</span>}
                      </span>
                    </div>

                    {/* Quick action buttons matching Board C */}
                    <div className="grid grid-cols-3 gap-2 mt-1">
                      <button
                        type="button"
                        onClick={() => onRegisterWork?.(ev)}
                        className="h-10 rounded-full border border-[#333333] bg-transparent text-white font-sans text-[13px] font-extrabold hover:bg-[#222222] transition-colors active:scale-95"
                      >
                        Horas
                      </button>
                      <button
                        type="button"
                        onClick={() => onAddExpense?.(ev)}
                        className="h-10 rounded-full border border-[#333333] bg-transparent text-white font-sans text-[13px] font-extrabold hover:bg-[#222222] transition-colors active:scale-95"
                      >
                        Despesa
                      </button>
                      <button
                        type="button"
                        onClick={() => onEventClick?.(ev)}
                        style={{ background: statusColor }}
                        className="h-10 rounded-full border-none text-[#0a0a0a] font-sans text-[13px] font-extrabold hover:opacity-90 transition-opacity active:scale-95 shadow-sm"
                      >
                        Abrir
                      </button>
                    </div>
                  </div>
                </section>
              );
            })}
          </div>
        ) : loading ? (
          /* Enquanto os trabalhos carregam, não dizer "dia livre" (07/11) */
          <div className="h-[76px] rounded-2xl bg-[#161616] animate-pulse" aria-label="Carregando trabalhos do dia" />
        ) : (
          /* Free day dashed banner matching Board C */
          <section className="rounded-2xl border-2 border-dashed border-[#333333] p-4 flex justify-between items-center gap-3 bg-[#111111]/50">
            <div>
              <div className="font-poster text-[20px] text-white">DIA LIVRE</div>
              <div className="text-[13px] text-[#a8a8a8] mt-0.5">
                Fechou um trabalho pra essa data?
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNewEvent?.(activeSelected)}
              className="h-10 px-4 rounded-full border-none bg-[#ffd400] text-[#0a0a0a] font-sans text-[13px] font-extrabold hover:bg-[#ffe033] transition-transform active:scale-95 shrink-0 shadow-sm"
            >
              Marcar evento
            </button>
          </section>
        )}
      </motion.div>
      </AnimatePresence>
    </div>
  );
}
