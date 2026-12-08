import { useState, useEffect, useRef, useMemo } from 'react';
import { m as motion, AnimatePresence } from 'framer-motion';
import { Search, X, Calendar, Users, MapPin, ChevronRight } from 'lucide-react';
import { useEvents } from '@/lib/useEvents';
import { useClients } from '@/lib/useClients';
import { hardNavigate } from '@/lib/hardNavigate';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { useAppScrollLock } from '@/lib/useAppScrollLock';
import { useCategoryTheme } from '@/lib/useCategoryTheme';
import EventHeading from '@/components/events/EventHeading';
import { DEFAULT_EVENT_COLOR } from '@/lib/brandColors';

const STATUS_LABEL = {
  scheduled:   { label: 'Agendado',     cls: 'bg-[#ffd400]/20 text-[#ffd400]' },
  confirmed:   { label: 'Confirmado',   themePrimary: true },
  in_progress: { label: 'Em andamento', cls: 'bg-[#ffd400]/20 text-[#ffd400]' },
  completed:   { label: 'Concluído',    cls: 'bg-[#ffd400]/20 text-[#ffd400]' },
  cancelled:   { label: 'Cancelado',    cls: 'bg-[#ff2e88]/20 text-[#ff2e88] line-through' },
  archived:    { label: 'Arquivado',    cls: 'bg-[#555555]/20 text-[#a8a8a8]' },
};

function normalize(s) {
  return (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

export default function GlobalSearch({ isOpen, onClose }) {
  const [query, setQuery] = useState('');
  const inputRef = useRef(null);
  const theme = useCategoryTheme();
  const { events = [] } = useEvents();
  const { clients = [] } = useClients();

  useAppScrollLock(isOpen);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 80);
    }
  }, [isOpen]);

  useEffect(() => {
    const handler = (e) => { if (e.key === 'Escape') onClose(); };
    if (isOpen) window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [isOpen, onClose]);

  const clientById = useMemo(() => {
    const m = {};
    clients.forEach(c => { m[c.id] = c; });
    return m;
  }, [clients]);

  const { matchedEvents, matchedClients } = useMemo(() => {
    const q = normalize(query.trim());
    if (q.length < 2) return { matchedEvents: [], matchedClients: [] };

    const me = events
      .filter(ev => {
        const client = clientById[ev.client_id];
        return (
          normalize(ev.title).includes(q) ||
          normalize(ev.location).includes(q) ||
          normalize(ev.location_city).includes(q) ||
          normalize(client?.name).includes(q) ||
          normalize(client?.contact_person).includes(q)
        );
      })
      .sort((a, b) => (b.start_date || '') > (a.start_date || '') ? 1 : -1)
      .slice(0, 6);

    const mc = clients
      .filter(c =>
        normalize(c.name).includes(q) ||
        normalize(c.contact_person).includes(q) ||
        normalize(c.email).includes(q) ||
        normalize(c.phone).includes(q)
      )
      .slice(0, 4);

    return { matchedEvents: me, matchedClients: mc };
  }, [query, events, clients, clientById]);

  const hasResults = matchedEvents.length > 0 || matchedClients.length > 0;
  const hasQuery = query.trim().length >= 2;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          className="fixed inset-0 z-[110] bg-[#0a0a0a]/95 backdrop-blur-sm flex flex-col"
          role="dialog"
          aria-modal="true"
          aria-label="Busca global"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: -20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -20, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            className="bg-[#0a0a0a] border-b-2 border-[#ffd400] px-4 pt-safe pb-3"
            style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
            onClick={e => e.stopPropagation()}
          >
            <div className="max-w-2xl mx-auto flex items-center gap-3 h-12 mt-2 px-4 rounded-full bg-[#161616] border border-[#333333] focus-within:border-[#ffd400]">
              <Search className="w-5 h-5 text-[#a8a8a8] flex-shrink-0" />
              <input
                ref={inputRef}
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Buscar eventos, clientes, locais…"
                aria-label="Termo de busca"
                className="flex-1 min-w-0 bg-transparent text-white font-semibold placeholder:font-normal placeholder:text-[#888888] text-base outline-none"
                style={{ caretColor: theme.primaryHex }}
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
              />
              {query && (
                <button aria-label="Limpar busca"
                  type="button"
                  onClick={() => setQuery('')}
                  className="p-1 text-[#888888] hover:text-white transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="text-xs font-extrabold text-[#ffd400] transition-colors ml-1 flex-shrink-0"
              >
                Fechar
              </button>
            </div>
          </motion.div>

          {/* Results */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.05 }}
            className="flex-1 overflow-y-auto overscroll-contain bp-modal-scroll"
            onClick={e => e.stopPropagation()}
          >
            <div className="max-w-2xl mx-auto px-4 py-3 space-y-4 pb-20">

              {/* Empty / hint */}
              {!hasQuery && (
                <div className="text-center py-10 text-[#888888]">
                  <Search className="w-10 h-10 mx-auto mb-3 opacity-30" />
                  <p className="text-sm">Digite ao menos 2 caracteres</p>
                </div>
              )}

              {hasQuery && !hasResults && (
                <div className="text-center py-10 text-[#888888]">
                  <p className="text-sm">Nenhum resultado para <span className="text-[#a8a8a8]">&quot;{query}&quot;</span></p>
                </div>
              )}

              {/* Events */}
              {matchedEvents.length > 0 && (
                <section>
                  <p className="font-tag text-[11px] text-[#a8a8a8] uppercase tracking-[2px] mb-2 flex items-center gap-1.5">
                    <Calendar className="w-3 h-3" /> Shows ({matchedEvents.length})
                  </p>
                  <div className="space-y-1.5">
                    {matchedEvents.map(ev => {
                      const client = clientById[ev.client_id];
                      const st = STATUS_LABEL[ev.status] || STATUS_LABEL.scheduled;
                      const dateLabel = ev.start_date
                        ? format(parseISO(ev.start_date), "d 'de' MMM yyyy", { locale: ptBR })
                        : null;
                      return (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => {
                            onClose();
                            setTimeout(() => hardNavigate(`/calendar?event=${ev.id}`), 220);
                          }}
                          className="w-full flex items-center gap-3 p-3 rounded-xl bg-[#161616] border border-[#2a2a2a] hover:border-[#2a2a2a] hover:bg-[#1f1f1f] transition-colors text-left bp-focus-ring"
                        >
                          <div
                            className="w-1.5 self-stretch rounded-full flex-shrink-0"
                            style={{ background: ev.color || DEFAULT_EVENT_COLOR }}
                          />
                          <div className="flex-1 min-w-0">
                            <EventHeading event={ev} client={client} size="sm" />
                            <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                              {dateLabel && (
                                <span className="text-[11px] text-[#888888]">{dateLabel}</span>
                              )}
                              {(ev.location_city || ev.location) && (
                                <span className="text-[11px] text-[#888888] flex items-center gap-0.5">
                                  <MapPin className="w-2.5 h-2.5" />
                                  {ev.location_city || ev.location}
                                </span>
                              )}
                              <span
                                className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full ${st.themePrimary ? '' : st.cls}`}
                                style={st.themePrimary ? {
                                  backgroundColor: `${theme.primaryHex}33`,
                                  color: theme.primaryHex,
                                } : undefined}
                              >
                                {st.label}
                              </span>
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-[#888888] flex-shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Clients */}
              {matchedClients.length > 0 && (
                <section>
                  <p className="font-tag text-[11px] text-[#a8a8a8] uppercase tracking-[2px] mb-2 flex items-center gap-1.5">
                    <Users className="w-3 h-3" /> Clientes ({matchedClients.length})
                  </p>
                  <div className="space-y-1.5">
                    {matchedClients.map(c => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          onClose();
                          setTimeout(() => hardNavigate(`/client-detail?id=${c.id}`), 220);
                        }}
                        className="w-full flex items-center gap-3 p-3 rounded-xl bg-[#161616] border border-[#2a2a2a] hover:border-[#2a2a2a] hover:bg-[#1f1f1f] transition-colors text-left bp-focus-ring"
                      >
                        <div className="w-8 h-8 rounded-full bg-[#2a2a2a] flex items-center justify-center text-sm font-bold text-[#c8c8c8] flex-shrink-0 overflow-hidden">
                          {c.logo_url
                            ? <img src={c.logo_url} alt="" className="w-full h-full object-cover" />
                            : c.name?.charAt(0)?.toUpperCase()
                          }
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-white truncate">{c.name}</p>
                          {c.contact_person && c.contact_person !== c.name && (
                            <p className="text-[11px] text-[#888888] truncate">{c.contact_person}</p>
                          )}
                        </div>
                        <ChevronRight className="w-4 h-4 text-[#888888] flex-shrink-0" />
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
