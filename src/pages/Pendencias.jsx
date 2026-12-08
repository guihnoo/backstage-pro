import { useMemo, useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { m as motion, AnimatePresence } from 'framer-motion';
import { Check, Loader2, ChevronLeft, CircleDollarSign, Clock, LogOut, Receipt } from 'lucide-react';
import { useEvents } from '@/lib/useEvents';
import { useClients } from '@/lib/useClients';
import { useDailyWork } from '@/lib/useDailyWork';
import { useAuth } from '@/lib/authContext';
import { useClientPaidNotices, clientNoticeLabel } from '@/lib/useClientPaidNotices';
import { useFinancialVisibility } from '@/components/context/FinancialVisibilityContext';
import { todayLocalISO } from '@/components/utils/dateUtils';
import { buildPendencias, buildBaixaUpdate } from '@/lib/pendencias';
import { snapshotBefore, undoAll, withClears } from '@/lib/undo';
import { parseBRL, toBRLInput } from '@/lib/money';
import { applyAuto12Hours } from '@/lib/applyAuto12Hours';
import { computeWorkDay, defaultDayChoice } from '@/lib/workDay';
import { getClientDisplayName } from '@/lib/eventDisplay';
import { haptics } from '@/lib/haptics';
import { confetti } from '@/lib/celebrate';
import appToast from '@/lib/appToast';
import SwipeRow from '@/components/layout/SwipeRow';

// Lista simples (08/11, pedido do Guih: "informação em excesso"): só 4 perguntas, e só aparecem as que têm item.
const GRUPOS = [
  { key: 'receber', label: 'Recebi?', icon: CircleDollarSign, acao: 'Já recebi', dica: 'Marque o que já caiu na conta (ou deslize para a direita). Confira o valor e a data.', vazio: 'Tudo recebido.' },
  { key: 'pagosSemValor', label: 'Falta o valor', icon: Receipt, acao: 'Salvar valores', dica: 'Digite o valor de cada trabalho.', vazio: 'Todos os trabalhos têm valor.' },
  { key: 'semHoras', label: 'Horas', icon: Clock, acao: 'Lançar 12 h', dica: 'Dias sem horas registradas. Toque no trabalho para lançar o horário certo.', vazio: 'Todas as horas registradas.' },
  { key: 'saidaAberta', label: 'Saída', icon: LogOut, acao: null, dica: 'Você entrou e não registrou a saída.', vazio: 'Nenhuma saída esquecida.' },
];

const br = (iso) => (iso ? iso.split('-').reverse().join('/') : '');
const periodo = (it) => (it.start === it.end ? br(it.start) : `${br(it.start)} a ${br(it.end)}`);
const nowTime = () => new Date().toTimeString().slice(0, 5);

export default function Pendencias() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { user } = useAuth();
  const { events, loading, update: updateEvent, refetch: refetchEvents } = useEvents();
  const { clients } = useClients();
  const { dailyWork, update: updateWork, refetch: refetchWork } = useDailyWork();
  const { formatCurrency, isVisible } = useFinancialVisibility();
  const { notices: avisosCliente } = useClientPaidNotices();
  const money = (v) => (isVisible ? formatCurrency(Number(v) || 0) : '•••••');
  const today = todayLocalISO();

  const pend = useMemo(
    () => buildPendencias({ events, dailyWork, clients, today, now: new Date() }),
    [events, dailyWork, clients, today],
  );
  const firstWithItems = GRUPOS.find((g) => pend[g.key].length)?.key || 'receber';
  const tab = GRUPOS.some((g) => g.key === params.get('grupo')) ? params.get('grupo') : firstWithItems;
  const grupo = GRUPOS.find((g) => g.key === tab);
  const items = pend[tab];

  const [sel, setSel] = useState(() => new Set());
  const [edits, setEdits] = useState({}); // id -> { valor, data }
  const [mesmaData, setMesmaData] = useState('');
  const [busy, setBusy] = useState(false);
  const [saidas, setSaidas] = useState({});
  // Barra "X de Y resolvidos": guarda o maior total visto nesta visita.
  const [inicio, setInicio] = useState(0);
  useEffect(() => { if (!loading) setInicio((v) => Math.max(v, pend.total)); }, [loading, pend.total]);
  useEffect(() => { setSel(new Set()); setMesmaData(''); }, [tab]);

  const idOf = (it) => (tab === 'saidaAberta' ? it.work.id : it.event.id);
  // Mostra no padrão brasileiro (1234,50); antes aparecia 1234.5.
  const valorDe = (it) => edits[it.event.id]?.valor ?? (Number(it.valorPrevisto) > 0 ? toBRLInput(it.valorPrevisto) : '');
  const dataDe = (it) => mesmaData || edits[it.event.id]?.data || it.dataSugerida;
  const estimadaDe = (it) => !mesmaData && !edits[it.event.id]?.data && it.dataEstimada;
  const setEdit = (id, patch) => setEdits((p) => ({ ...p, [id]: { ...p[id], ...patch } }));

  const toggle = (id) => setSel((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const allSelected = items.length > 0 && items.every((it) => sel.has(idOf(it)));
  const toggleAll = () => setSel(allSelected ? new Set() : new Set(items.map(idOf)));
  const selecionados = items.filter((it) => sel.has(idOf(it)));
  const totalSel = selecionados.reduce((s, it) => s + (parseBRL(valorDe(it)) || 0), 0);

  // lista: os marcados, ou um trabalho só (deslizar para a direita, lote 3).
  async function executar(lista = selecionados) {
    if (!lista.length || busy) return;
    setBusy(true);
    let ok = 0;
    const falhas = [];
    const desfazer = []; // valores de antes, para o "Desfazer" (06/12/2026)
    const gravar = async (event, update) => {
      const before = snapshotBefore(event, update);
      await updateEvent(event.id, update);
      desfazer.push({ id: event.id, before });
    };
    for (const it of lista) {
      try {
        if (tab === 'receber') {
          await gravar(it.event, buildBaixaUpdate({ valor: valorDe(it), data: dataDe(it), estimada: estimadaDe(it) }));
        } else if (tab === 'pagosSemValor') {
          const v = Math.round(parseBRL(valorDe(it)) * 100) / 100;
          if (!Number.isFinite(v) || v < 0) throw new Error('valor inválido');
          if (!(v > 0)) throw new Error('digite o valor');
          // Pago: o que entrou. Ainda não pago: o valor do trabalho (aí ele vai para "Recebi?").
          await gravar(it.event, it.pago ? { paid_amount: v } : { estimated_revenue: v });
        } else if (tab === 'naoRealizados') {
          await gravar(it.event, { status: 'completed' });
        } else if (tab === 'semHoras') {
          const r = await applyAuto12Hours({ eventId: it.event.id, userId: user?.id });
          if (r?.data?.success === false) throw new Error(r.data.error);
          if (r?.undo) desfazer.push({ id: it.event.id, undo: r.undo });
        } else if (tab === 'semNota') {
          await gravar(it.event, { nf_issued_at: today });
        }
        ok += 1;
      } catch (err) {
        falhas.push(`${it.event.title || 'Trabalho'}: ${err.message}`);
      }
    }
    setBusy(false);
    setSel(new Set());
    if (tab === 'semHoras') refetchWork?.();
    refetchEvents?.();
    if (ok) {
      haptics.success();
      if (tab === 'receber' || ok === lista.length) confetti();
      const msg = `${ok} ${ok === 1 ? 'trabalho resolvido' : 'trabalhos resolvidos'}`;
      if (desfazer.length) {
        appToast.undo(msg, {
          quiet: true,
          onUndo: async () => {
            try {
              await undoAll(desfazer, (d) => (d.undo ? d.undo() : updateEvent(d.id, d.before)));
            } finally {
              refetchEvents?.();
              if (tab === 'semHoras') refetchWork?.();
            }
          },
        });
      } else {
        appToast.success(msg);
      }
    }
    if (falhas.length) appToast.error(`Não deu certo em ${falhas.length}`, { description: falhas.slice(0, 3).join(' · ') });
  }

  async function registrarSaida(it) {
    const exit = saidas[it.work.id] || nowTime();
    try {
      const choice = defaultDayChoice(it.event, it.work);
      const day = computeWorkDay({ event: it.event, entry: String(it.work.entry_time).slice(0, 5), exit, regime: choice.regime, horaExtra: choice.horaExtra });
      const payload = {
        exit_time: exit, total_hours: day.totalHours, overtime_hours: day.overtimeHours, daily_cache: day.cache,
        status: 'completed', regime: day.regime || 'cheia', hora_extra: Boolean(choice.horaExtra), origem: 'lancada',
      };
      const before = snapshotBefore(it.work, payload);
      await updateWork(it.work.id, payload);
      haptics.success();
      appToast.undo(`Saída às ${exit} registrada · ${String(day.totalHours).replace('.', ',')}h`, {
        quiet: true,
        onUndo: async () => { await updateWork(it.work.id, withClears(before)); refetchWork?.(); },
      });
      refetchWork?.();
    } catch (err) {
      appToast.error('Não foi possível registrar a saída', { description: err.message });
    }
  }

  return (
    <div className="max-w-2xl mx-auto px-4 pt-4 pb-40 text-white" data-testid="pendencias">
      <button type="button" onClick={() => navigate(-1)} className="flex items-center gap-1 min-h-[44px] -ml-1 pr-3 text-[#a8a8a8] text-sm mb-1">
        <ChevronLeft className="w-4 h-4" /> Voltar
      </button>
      <p className="font-tag text-[11px] tracking-[2px] text-[#a8a8a8] uppercase">Deixe tudo em dia</p>
      <div className="flex items-end justify-between gap-3">
        <h1 className="font-poster text-[40px] leading-none uppercase">Pendências</h1>
        <motion.span key={pend.total} initial={{ scale: 1.3 }} animate={{ scale: 1 }}
          className={`font-poster text-[28px] leading-none ${pend.total ? 'text-[#ff2e88]' : 'text-[#ffd400]'}`}>
          {loading ? '…' : pend.total}
        </motion.span>
      </div>
      {inicio > 0 && (
        <div className="mt-3" data-testid="pendencias-progresso">
          <div className="flex justify-between text-[12px] text-[#a8a8a8]"><span>{inicio - pend.total} de {inicio} resolvidos</span></div>
          <div className="h-2 rounded-full bg-[#222] overflow-hidden mt-1">
            <motion.div className="h-full w-full bg-[#ffd400] rounded-full origin-left" initial={false} animate={{ scaleX: (inicio - pend.total) / inicio }} transition={{ type: 'spring', stiffness: 120, damping: 20 }} />
          </div>
        </div>
      )}
      <p className="text-sm text-[#c8c8c8] mt-3">{grupo.dica}</p>

      <div className="flex gap-2 overflow-x-auto [scrollbar-width:none] mt-4 -mx-4 px-4 pb-1" role="tablist" aria-label="Tipos de pendência">
        {GRUPOS.filter((g) => pend[g.key].length || g.key === tab).map((g) => {
          const n = pend[g.key].length;
          const active = g.key === tab;
          const Icon = g.icon;
          return (
            <button key={g.key} type="button" role="tab" aria-selected={active}
              onClick={() => setParams({ grupo: g.key }, { replace: true })}
              className={`shrink-0 h-11 px-3.5 rounded-full flex items-center gap-1.5 text-[13px] font-extrabold border transition-colors ${active ? 'bg-[#ffd400] text-[#0a0a0a] border-[#ffd400]' : 'bg-[#161616] text-[#c8c8c8] border-[#2a2a2a]'}`}>
              <Icon className="w-4 h-4" />{g.label}
              <span className={`min-w-5 h-5 px-1 rounded-full text-[11px] flex items-center justify-center ${n ? (active ? 'bg-[#0a0a0a] text-[#ffd400]' : 'bg-[#ff2e88] text-white') : 'bg-transparent opacity-50'}`}>{n}</span>
            </button>
          );
        })}
      </div>

      {grupo.acao && items.length > 0 && (
        <div className="flex items-center justify-between mt-4 gap-3">
          <label className="flex items-center gap-2 text-sm font-bold cursor-pointer">
            <input type="checkbox" checked={allSelected} onChange={toggleAll} className="w-5 h-5 accent-[#ffd400]" aria-label="Selecionar todos" />
            Selecionar todos ({items.length})
          </label>
          {tab === 'receber' && items.length > 1 && (
            <label className="flex items-center gap-2 text-[12px] text-[#a8a8a8]">
              Mesma data
              <input type="date" value={mesmaData} max={today} onChange={(e) => setMesmaData(e.target.value)}
                className="h-9 rounded-lg bg-[#161616] border border-[#2a2a2a] px-2 text-white text-[12px]" aria-label="Mesma data de recebimento para todos" />
            </label>
          )}
        </div>
      )}

      <div className="mt-3 space-y-2.5">
        {loading && [0, 1, 2].map((i) => <div key={i} className="h-24 rounded-2xl bg-[#161616] animate-pulse" />)}
        {!loading && items.length === 0 && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            className="rounded-2xl border-2 border-dashed border-[#333333] p-6 text-center">
            <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }}
              className="mx-auto w-12 h-12 rounded-full bg-[#ffd400] text-[#0a0a0a] flex items-center justify-center mb-2">
              <Check className="w-6 h-6" strokeWidth={3} />
            </motion.div>
            <p className="font-poster text-[20px] uppercase">Em dia</p>
            <p className="text-sm text-[#a8a8a8]">{grupo.vazio}</p>
          </motion.div>
        )}
        <AnimatePresence initial={false}>
          {!loading && items.map((it) => {
            const id = idOf(it);
            const checked = sel.has(id);
            const cliente = getClientDisplayName(it.client) || 'Sem cliente';
            return (
              <motion.div key={id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: 60, transition: { duration: 0.25 } }}>
              <SwipeRow rounded="rounded-2xl" onSwipeRight={tab === 'receber' && isVisible ? () => executar([it]) : undefined} rightLabel="Recebi ✓">
              <section
                className={`rounded-2xl border p-3.5 flex gap-3 transition-colors ${checked ? 'bg-[#1d1a08] border-[#ffd400]' : 'bg-[#161616] border-[#222222]'}`}
                data-testid="pendencia-item">
                {grupo.acao && (
                  <input type="checkbox" checked={checked} onChange={() => toggle(id)} className="w-6 h-6 mt-0.5 accent-[#ffd400] shrink-0"
                    aria-label={`Selecionar ${it.event.title || 'trabalho'}`} />
                )}
                <div className="min-w-0 flex-1">
                  <button type="button" onClick={() => navigate(`/calendar?event=${it.event.id}`)} className="text-left w-full">
                    <p className="font-poster text-[18px] leading-tight uppercase truncate">{it.event.title || 'Trabalho'}</p>
                    <p className="text-[13px] text-[#c8c8c8] truncate">{cliente} · {periodo(it)}</p>
                  </button>
                  {tab === 'receber' && (
                    <>
                      {avisosCliente[it.event.id] && (
                        <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-[#ffd400] text-[#0a0a0a] px-2.5 py-1 text-[11px] font-extrabold" data-testid="aviso-cliente-pagou">
                          {clientNoticeLabel(avisosCliente[it.event.id])} · confira a conta
                        </p>
                      )}
                      <div className="grid grid-cols-2 gap-2 mt-2">
                        <label className="text-[11px] text-[#a8a8a8]">Valor recebido
                          <input inputMode="decimal" value={isVisible ? valorDe(it) : '•••••'} disabled={!isVisible}
                            onChange={(e) => setEdit(it.event.id, { valor: e.target.value })}
                            className="mt-0.5 w-full h-11 rounded-lg bg-[#0a0a0a] border border-[#2a2a2a] px-2 text-white text-[15px] font-bold" />
                        </label>
                        <label className="text-[11px] text-[#a8a8a8]">Data {estimadaDe(it) ? '(estimada)' : ''}
                          <input type="date" value={dataDe(it)} max={today} disabled={Boolean(mesmaData)}
                            onChange={(e) => setEdit(it.event.id, { data: e.target.value })}
                            className="mt-0.5 w-full h-11 rounded-lg bg-[#0a0a0a] border border-[#2a2a2a] px-2 text-white text-[13px]" />
                        </label>
                      </div>
                    </>
                  )}
                  {tab === 'pagosSemValor' && (
                    <label className="block text-[11px] text-[#a8a8a8] mt-2">{it.pago ? 'Quanto entrou' : 'Valor do trabalho'}
                      <input inputMode="decimal" value={isVisible ? valorDe(it) : '•••••'} disabled={!isVisible}
                        onChange={(e) => setEdit(it.event.id, { valor: e.target.value })}
                        className="mt-0.5 w-full h-11 rounded-lg bg-[#0a0a0a] border border-[#2a2a2a] px-2 text-white text-[15px] font-bold" />
                    </label>
                  )}
                  {tab === 'semHoras' && <p className="text-[12px] text-[#ff2e88] mt-1">Faltam: {it.dias.map(br).join(', ')}</p>}
                  {tab === 'saidaAberta' && (
                    <div className="mt-2">
                      <p className="text-[12px] text-[#ff2e88]">Entrada às {String(it.work.entry_time).slice(0, 5)} de {br(it.dia)} · {it.horasDesdeEntrada} h sem saída</p>
                      <div className="flex gap-2 mt-2">
                        <input type="time" value={saidas[it.work.id] || ''} onChange={(e) => setSaidas((p) => ({ ...p, [it.work.id]: e.target.value }))}
                          className="h-11 rounded-lg bg-[#0a0a0a] border border-[#2a2a2a] px-2 text-white" aria-label="Horário de saída" />
                        <button type="button" onClick={() => registrarSaida(it)}
                          className="flex-1 h-11 rounded-full bg-[#ffd400] text-[#0a0a0a] font-extrabold text-[13px]">
                          {saidas[it.work.id] ? `Saída às ${saidas[it.work.id]}` : 'Saída agora'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
                {(tab === 'naoRealizados' || tab === 'semNota') && (
                  <span className="font-poster text-[16px] text-white shrink-0">{money(it.valorPrevisto)}</span>
                )}
              </section>
              </SwipeRow>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {grupo.acao && selecionados.length > 0 && (
          <motion.div initial={{ y: 100, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 100, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 30 }}
            className="fixed left-0 right-0 bottom-[84px] z-[35] px-4">
            <button type="button" onClick={() => executar()} disabled={busy}
              className="w-full max-w-2xl mx-auto h-14 rounded-full bg-[#ffd400] text-[#0a0a0a] font-poster text-[18px] uppercase shadow-[0_8px_30px_rgba(255,212,0,0.25)] flex items-center justify-center gap-2 disabled:opacity-60">
              {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <Check className="w-5 h-5" strokeWidth={3} />}
              {grupo.acao} ({selecionados.length})
              {(tab === 'receber' || tab === 'pagosSemValor') && <span className="font-sans text-[14px] font-extrabold">· {money(totalSel)}</span>}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
