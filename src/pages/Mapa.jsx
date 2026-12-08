import { lazy, Suspense, useMemo, useState } from 'react';
import { format, parseISO, isValid } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { m as motion } from 'framer-motion';
import { ChevronDown } from 'lucide-react';
import { useEvents } from '@/lib/useEvents';
import { useClients } from '@/lib/useClients';
import { useDailyWork } from '@/lib/useDailyWork';
import { useAuth } from '@/lib/authContext';
import { buildWorkByEvent } from '@/lib/financeMetrics';
import { buildRoadStats, resolveBaseCoords } from '@/lib/roadStats';
import { useFinancialVisibility } from '@/components/context/FinancialVisibilityContext';
import { Skeleton } from '@/components/ui/skeleton';
import LoadErrorBanner from '@/components/layout/LoadErrorBanner';
import AnimatedStatValue from '@/components/home/AnimatedStatValue';
import { hardNavigate } from '@/lib/hardNavigate';
import { withChunkReload } from '@/lib/chunkReload';
import { MOTION } from '@/lib/motionTokens';

const BrazilVisitedMap = lazy(withChunkReload(() => import('@/components/reports/BrazilVisitedMap')));

const fmtDate = (iso) => {
  const d = iso ? parseISO(String(iso).slice(0, 10)) : null;
  return d && isValid(d) ? format(d, 'dd MMM yy', { locale: ptBR }).toUpperCase() : '—';
};
const km = (n) => `${Number(n).toLocaleString('pt-BR')} km`;

// "Minha estrada" (conselho 30/11 + 2º estudo 03/12): onde você já trabalhou, quanto ganhou
// em cada cidade, a que distância da sua base e por ano. Lista e mapa usam a mesma conta.
export default function Mapa() {
  const { events, loading: eventsLoading, error: eventsError, refetch: refetchEvents } = useEvents();
  const { clients } = useClients();
  const { dailyWork } = useDailyWork();
  const { profile } = useAuth();
  const { formatCurrency, isVisible } = useFinancialVisibility();
  const [year, setYear] = useState('all');
  const [open, setOpen] = useState(null);

  const workByEvent = useMemo(() => buildWorkByEvent(dailyWork || []), [dailyWork]);
  const base = useMemo(() => resolveBaseCoords(profile, events), [profile, events]);
  const road = useMemo(
    () => buildRoadStats(events || [], { workByEvent, year, base, baseCity: profile?.city }),
    [events, workByEvent, year, base, profile?.city],
  );
  const money = (v) => (isVisible ? formatCurrency(v) : '•••••');
  const baseName = String(profile?.city || '').trim();

  return (
    <div className="relative min-h-full overflow-x-clip bg-[#0a0a0a] text-white pb-24">
      <div className="px-4 pt-4 max-w-2xl xl:max-w-6xl mx-auto w-full min-w-0 space-y-3">
        <div>
          <p className="font-tag text-[11px] tracking-[2px] text-[#a8a8a8] uppercase">Onde você já trabalhou</p>
          <h1 className="font-poster text-[40px] leading-none uppercase tracking-wide mt-0.5">Minha estrada</h1>
        </div>
        {eventsError && !(events || []).length && (
          <LoadErrorBanner what="seus shows" onRetry={() => refetchEvents()} />
        )}

        {road.years.length > 1 && (
          <div className="flex gap-1.5 overflow-x-auto -mx-1 px-1 pb-1" role="group" aria-label="Filtrar por ano">
            {['all', ...road.years].map((y) => (
              <button
                key={y}
                type="button"
                onClick={() => { setYear(y); setOpen(null); }}
                aria-pressed={year === y}
                className={`relative isolate shrink-0 h-9 px-3.5 rounded-full text-xs font-extrabold border ${year === y ? 'text-[#0a0a0a] border-[#ffd400]' : 'text-[#c8c8c8] border-[#333333]'}`}
              >
                {year === y && (
                  <motion.span layoutId="mapa-ano" transition={MOTION.tabSwitch} className="absolute inset-0 -z-10 rounded-full bg-[#ffd400]" aria-hidden="true" />
                )}
                {y === 'all' ? 'Tudo' : y}
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-3 gap-1.5">
          {[
            { value: road.totals.shows, label: 'SHOWS', color: 'text-[#ffd400]' },
            { value: road.totals.cities, label: 'CIDADES', color: 'text-white' },
            { value: road.totals.states, label: 'ESTADOS', color: 'text-white' },
          ].map(({ value, label, color }) => (
            <div key={label} className="rounded-[10px] bg-[#161616] border border-[#222222] p-2.5">
              {eventsLoading ? (
                <Skeleton className="h-6 w-10" />
              ) : (
                <div className={`font-poster text-[24px] leading-none ${color}`}><AnimatedStatValue value={value} format={(n) => String(Math.round(n))} /></div>
              )}
              <div className="font-tag text-[10px] text-[#a8a8a8] mt-1">{label}</div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <div className="rounded-[10px] bg-[#161616] border border-[#222222] p-2.5">
            <div className="font-tag text-[10px] text-[#a8a8a8]">GANHOU NA ESTRADA</div>
            <div className="font-poster text-[20px] leading-none text-[#ffd400] mt-1">{money(road.totals.received)}</div>
            {road.totals.toReceive > 0 && <div className="font-tag text-[10px] text-[#ff2e88] mt-1">+ {money(road.totals.toReceive)} a receber</div>}
          </div>
          <div className="rounded-[10px] bg-[#161616] border border-[#222222] p-2.5">
            <div className="font-tag text-[10px] text-[#a8a8a8]">MAIS LONGE</div>
            {road.farthest ? (
              <>
                <div className="font-poster text-[20px] leading-none text-white mt-1 truncate">{road.farthest.name}</div>
                <div className="font-tag text-[10px] text-[#a8a8a8] mt-1">{km(road.farthest.km)} em linha reta{baseName ? ` de ${baseName}` : ''}</div>
              </>
            ) : (
              <button type="button" onClick={() => hardNavigate('/profile')} className="text-left mt-1">
                <div className="text-[12px] font-bold text-white leading-tight">{base ? 'Sem distância ainda' : 'Coloque sua cidade no Perfil'}</div>
                {!base && <div className="font-tag text-[10px] text-[#ffd400] mt-1">IR PARA O PERFIL</div>}
              </button>
            )}
          </div>
        </div>

        <div id="mapa-visitado" className="scroll-mt-20">
          <Suspense fallback={<Skeleton className="w-full h-72 rounded-2xl" />}>
            <BrazilVisitedMap events={year === 'all' ? events || [] : road.events} clients={clients} showTitle={false} />
          </Suspense>
        </div>

        {road.totals.semCidade > 0 && (
          <p className="text-[12px] text-[#a8a8a8]">
            {road.totals.semCidade} show{road.totals.semCidade !== 1 ? 's' : ''} sem cidade não aparece{road.totals.semCidade !== 1 ? 'm' : ''} no mapa. Coloque o local no trabalho.
          </p>
        )}

        {road.cities.length > 0 && (
          <section className="space-y-2">
            <h2 className="font-tag text-[11px] tracking-[2px] text-[#a8a8a8] uppercase">Cidade por cidade</h2>
            {road.cities.map((c, i) => {
              const isOpen = open === c.key;
              return (
                <motion.div
                  key={c.key}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, delay: Math.min(i, 6) * 0.03 }}
                  className="rounded-[14px] bg-[#161616] border border-[#222222] overflow-hidden"
                >
                  <button type="button" onClick={() => setOpen(isOpen ? null : c.key)} aria-expanded={isOpen} className="w-full text-left p-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-poster text-[22px] leading-none uppercase truncate">{c.name}</div>
                        <div className="font-tag text-[10px] text-[#a8a8a8] mt-1">
                          {c.uf ? `${c.uf} · ` : ''}{c.count} show{c.count !== 1 ? 's' : ''}
                          {c.km != null ? ` · ${c.km === 0 ? 'sua base' : km(c.km)}` : ''}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-tag text-[9px] text-[#a8a8a8]">GANHOU AQUI</div>
                        <div className="font-poster text-[20px] leading-none text-[#ffd400]">{money(c.received)}</div>
                        {c.toReceive > 0 && <div className="font-tag text-[10px] text-[#ff2e88] mt-0.5">+ {money(c.toReceive)} a receber</div>}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 mt-2 font-tag text-[10px] text-[#888888]">
                      Último: {fmtDate(c.lastDate)}
                      <ChevronDown className={`w-3.5 h-3.5 ml-auto transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                    </div>
                  </button>
                  {isOpen && (
                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="px-3.5 pb-3 space-y-1.5 border-t border-[#222222] pt-2.5">
                      {c.shows.map((ev) => (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => hardNavigate(`/calendar?event=${ev.id}`)}
                          className="w-full flex items-center gap-2 text-[13px] text-left"
                        >
                          <span className="font-tag text-[10px] text-[#888888] w-16 shrink-0">{fmtDate(ev.start_date)}</span>
                          <span className="font-bold text-white truncate flex-1">{ev.title || 'Show'}</span>
                          {ev.payment_status === 'paid'
                            ? <span className="font-tag text-[9px] text-[#a8a8a8]">PAGO</span>
                            : <span className="font-tag text-[9px] text-[#ff2e88]">A RECEBER</span>}
                        </button>
                      ))}
                    </motion.div>
                  )}
                </motion.div>
              );
            })}
          </section>
        )}
      </div>
    </div>
  );
}
