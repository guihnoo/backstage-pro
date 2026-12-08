import { useState, useMemo } from 'react';
import {
  format,
  parseISO,
  isSameMonth,
  subMonths,
  addMonths,
} from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { m as motion } from 'framer-motion';
import { Camera, Plus, ChevronLeft, ChevronRight, Paperclip, AlertTriangle } from 'lucide-react';
import { Link } from 'react-router-dom';
import SwipeRow from '@/components/layout/SwipeRow';
import { expensePaidBy, expenseSummary, filterExpenses, EXPENSE_FILTERS, PAID_BY_SHORT } from '@/lib/expenseControl';

const CATEGORY_COLORS = {
  transporte: '#ffd400',
  alimentacao: '#ff2e88',
  equipamento: '#00d2ff',
  hospedagem: '#a855f7',
  combustivel: '#ff9900',
  quilometragem: '#38bdf8',
  manutencao: '#10b981',
  outros: '#888888',
};

const CATEGORY_LABELS = {
  transporte: 'Transporte',
  alimentacao: 'Alimentação',
  equipamento: 'Equipamento',
  hospedagem: 'Hospedagem',
  combustivel: 'Combustível',
  quilometragem: 'Quilometragem',
  manutencao: 'Manutenção',
  outros: 'Outros',
};

export default function AllAccessDespesas({
  expenses = [],
  events = [],
  clients = [],
  formatCurrency,
  isVisible = true,
  onScanReceipt,
  onNewExpense,
  onEditExpense,
  onDeleteExpense,
}) {
  const [currentDate, setCurrentDate] = useState(() => new Date());

  const eventMap = useMemo(() => {
    const map = new Map();
    for (const ev of events) map.set(ev.id, ev);
    return map;
  }, [events]);

  const clientMap = useMemo(() => {
    const map = new Map();
    for (const c of clients) map.set(c.id, c);
    return map;
  }, [clients]);

  const monthLabel = format(currentDate, "MMMM 'de' yyyy", { locale: ptBR }).toUpperCase();

  // Expenses in current month
  const monthExpenses = useMemo(() => {
    return expenses.filter((exp) => {
      const d = exp.expense_date || exp.date;
      if (!d) return false;
      return isSameMonth(parseISO(d), currentDate);
    });
  }, [expenses, currentDate]);

  // ?filtro=a_reembolsar (vindo do Início) já abre no filtro certo.
  const [filter, setFilter] = useState(() => {
    try {
      const f = new URLSearchParams(window.location.search).get('filtro');
      return EXPENSE_FILTERS.some((x) => x.id === f) ? f : 'todas';
    } catch {
      return 'todas';
    }
  });

  const totalMonth = useMemo(() => {
    return monthExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
  }, [monthExpenses]);

  // Controle do mês: o que o cliente deve, o que foi custo seu e o que o cliente pagou na hora.
  const summary = useMemo(() => expenseSummary(monthExpenses), [monthExpenses]);
  // Vindo do Início ("+ R$ X reembolso"): mostra os reembolsos pendentes de TODOS os meses,
  // senão o saldo anunciado poderia abrir uma lista vazia (revisão Codex, PR #36).
  const [allPending, setAllPending] = useState(() => {
    try { return new URLSearchParams(window.location.search).get('filtro') === 'a_reembolsar'; } catch { return false; }
  });
  const visibleExpenses = useMemo(
    () => (allPending && filter === 'a_reembolsar' ? filterExpenses(expenses, 'a_reembolsar') : filterExpenses(monthExpenses, filter)),
    [allPending, expenses, monthExpenses, filter],
  );

  // Lote 3: barras dos últimos 6 meses (até o mês escolhido); tocar troca o mês.
  const monthBars = useMemo(() => {
    const out = [];
    for (let i = 5; i >= 0; i -= 1) {
      const d = subMonths(currentDate, i);
      const total = expenses.reduce((s, exp) => {
        const dt = exp.expense_date || exp.date;
        return dt && isSameMonth(parseISO(dt), d) ? s + (Number(exp.amount) || 0) : s;
      }, 0);
      out.push({ date: d, total, label: format(d, 'MMM', { locale: ptBR }).replace('.', ''), current: i === 0 });
    }
    return out;
  }, [expenses, currentDate]);
  const barMax = Math.max(1, ...monthBars.map((b) => b.total));

  // "PRA ONDE FOI" category distribution
  const categoryStats = useMemo(() => {
    const map = {};
    for (const exp of monthExpenses) {
      const cat = exp.category || 'outros';
      map[cat] = (map[cat] || 0) + (Number(exp.amount) || 0);
    }
    const total = totalMonth || 1;
    return Object.entries(map).map(([cat, val]) => ({
      category: cat,
      label: CATEGORY_LABELS[cat] || cat,
      color: CATEGORY_COLORS[cat] || '#888888',
      value: val,
      pct: `${Math.round((val / total) * 100)}%`,
    })).sort((a, b) => b.value - a.value);
  }, [monthExpenses, totalMonth]);

  // Grouped by event (mais recente primeiro; dentro do grupo, por data)
  const expensesByEvent = useMemo(() => {
    const groups = new Map();
    const dayOf = (e) => String(e.expense_date || e.date || '');
    const sorted = [...visibleExpenses].sort((a, b) => dayOf(b).localeCompare(dayOf(a)));
    for (const exp of sorted) {
      const evId = exp.event_id || 'sem-evento';
      if (!groups.has(evId)) groups.set(evId, []);
      groups.get(evId).push(exp);
    }
    return Array.from(groups.entries()).map(([evId, list]) => {
      const ev = eventMap.get(evId);
      const cl = ev ? clientMap.get(ev.client_id) : null;
      const total = list.reduce((s, e) => s + (Number(e.amount) || 0), 0);
      const reimbursable = list
        .filter((e) => expensePaidBy(e) === 'client_reimburses' && !e.reimbursed)
        .reduce((s, e) => s + (Number(e.amount) || 0), 0);
      return {
        event: ev,
        eventId: evId,
        title: ev?.title || 'Despesas Gerais',
        subtitle: cl ? cl.name : ev?.location || 'Sem evento vinculado',
        color: ev?.color || '#ffd400',
        total,
        reimbursable,
        items: list,
      };
    });
  }, [visibleExpenses, eventMap, clientMap]);

  return (
    <div className="flex flex-col gap-3 max-w-2xl mx-auto w-full">
      {/* Header matching Board C */}
      <div className="flex justify-between items-end">
        <div>
          <div className="flex items-center gap-1.5 font-tag text-[11px] tracking-[2px] text-[#a8a8a8]">
            <button
              type="button"
              aria-label="Mês anterior"
              onClick={() => setCurrentDate((d) => subMonths(d, 1))}
              className="-ml-3 w-11 h-11 flex items-center justify-center rounded-full text-[#a8a8a8] hover:text-white"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span aria-live="polite">{monthLabel}</span>
            <button
              type="button"
              aria-label="Próximo mês"
              onClick={() => setCurrentDate((d) => addMonths(d, 1))}
              className="w-11 h-11 flex items-center justify-center rounded-full text-[#a8a8a8] hover:text-white"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <h1 className="font-poster text-[38px] sm:text-[40px] text-white leading-none tracking-wide uppercase mt-0.5">
            DESPESAS
          </h1>
        </div>

        <div className="text-right">
          <div className="font-poster text-[26px] text-white leading-none">
            {isVisible ? formatCurrency(totalMonth) : '•••••'}
          </div>
          <div className="font-tag text-[10px] text-[#a8a8a8] uppercase mt-0.5">
            NO MÊS
          </div>
        </div>
      </div>

      {/* 2 Big Action CTAs matching Board C */}
      <div className="grid grid-cols-2 gap-2 mt-1">
        <button
          type="button"
          onClick={onScanReceipt}
          className="h-16 rounded-2xl border-none bg-[#ffd400] text-[#0a0a0a] font-sans text-sm font-extrabold flex items-center justify-center gap-2 hover:bg-[#ffe033] transition-transform active:scale-95 shadow-sm"
        >
          <Camera className="w-5 h-5 stroke-[2.2]" />
          Fotografar recibo
        </button>

        <button
          type="button"
          onClick={onNewExpense}
          aria-label="Nova despesa (digitar)"
          className="h-16 rounded-2xl border border-[#333333] bg-transparent text-white font-sans text-sm font-extrabold flex items-center justify-center gap-2 hover:bg-[#161616] transition-transform active:scale-95"
        >
          <Plus className="w-5 h-5 stroke-[2.2]" />
          Digitar
        </button>
      </div>

      {/* Controle do mês */}
      <div className="grid grid-cols-3 gap-2" data-testid="despesas-controle">
        {[
          { key: 'a_receber', label: 'CLIENTE TE DEVE', value: summary.aReceber, color: '#ffd400', filter: 'a_reembolsar' },
          { key: 'meu_custo', label: 'SEU CUSTO', value: summary.meuCusto, color: '#ff2e88', filter: 'meu_custo' },
          { key: 'cliente_pagou', label: 'CLIENTE PAGOU', value: summary.clientePagou, color: '#a8a8a8', filter: 'cliente_pagou' },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setFilter((f) => (f === t.filter ? 'todas' : t.filter))}
            aria-pressed={filter === t.filter}
            className={`rounded-2xl border p-2.5 text-left transition-colors ${filter === t.filter ? 'border-[#ffd400] bg-[#1d1a08]' : 'border-[#222222] bg-[#161616]'}`}
          >
            <div className="font-tag text-[9px] tracking-wider text-[#a8a8a8]">{t.label}</div>
            <div className="font-poster text-[19px] leading-tight mt-0.5" style={{ color: t.color }}>
              {isVisible ? formatCurrency(t.value) : '••••'}
            </div>
          </button>
        ))}
      </div>
      {summary.semComprovante > 0 && (
        <button
          type="button"
          onClick={() => setFilter('sem_comprovante')}
          className="flex items-center gap-2 rounded-xl border border-[#ff2e88]/40 bg-[#ff2e88]/10 px-3 py-2.5 text-left text-xs text-[#ffb3d1]"
          data-testid="despesas-sem-comprovante"
        >
          <AlertTriangle className="w-4 h-4 flex-shrink-0 text-[#ff2e88]" />
          {summary.semComprovante === 1
            ? '1 despesa a reembolsar está sem comprovante. Toque para ver.'
            : `${summary.semComprovante} despesas a reembolsar estão sem comprovante. Toque para ver.`}
        </button>
      )}

      {/* Últimos 6 meses */}
      <div className="rounded-2xl bg-[#161616] border border-[#222222] p-3.5" data-testid="despesas-meses">
        <div className="font-tag text-[11px] tracking-wider text-[#a8a8a8] mb-2">ÚLTIMOS 6 MESES</div>
        <div className="flex items-end gap-2 h-24">
          {monthBars.map((b, i) => (
            <button
              key={b.label + i}
              type="button"
              onClick={() => setCurrentDate(b.date)}
              aria-label={`${format(b.date, "MMMM 'de' yyyy", { locale: ptBR })}: ${isVisible ? formatCurrency(b.total) : 'valor oculto'}`}
              aria-pressed={b.current}
              className="flex-1 h-full flex flex-col justify-end items-center gap-1 min-w-0"
            >
              <motion.span
                className="block w-full flex-1 rounded-t-md origin-bottom"
                initial={{ scaleY: 0 }}
                animate={{ scaleY: (isVisible ? Math.max(b.total > 0 ? 6 : 2, (b.total / barMax) * 100) : 30) / 100 }}
                transition={{ duration: 0.5, delay: Math.min(i, 6) * 0.04, ease: [0.16, 1, 0.3, 1] }}
                style={{ background: b.current ? '#ff2e88' : b.total > 0 ? '#3a3a3a' : '#262626' }}
              />
              <span className={`font-tag text-[10px] capitalize ${b.current ? 'text-[#ff2e88] font-bold' : 'text-[#888888]'}`}>{b.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* PRA ONDE FOI Card */}
      <div className="rounded-2xl bg-[#161616] border border-[#222222] p-3.5">
        <div className="font-tag text-[11px] tracking-wider text-[#a8a8a8] mb-2">
          PRA ONDE FOI
        </div>

        {categoryStats.length > 0 ? (
          <>
            <div className="flex h-3 rounded-md overflow-hidden gap-0.5 mb-2.5">
              {categoryStats.map((c, i) => (
                <div
                  key={i}
                  style={{ width: c.pct, background: c.color }}
                  title={`${c.label}: ${c.pct}`}
                  className="h-full transition-all"
                />
              ))}
            </div>

            <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
              {categoryStats.map((c, i) => (
                <div key={i} className="flex items-center gap-2 text-xs">
                  <span
                    style={{ background: c.color }}
                    className="w-2 h-2 rounded-[2px] flex-shrink-0"
                  />
                  <span className="flex-1 text-[#c8c8c8] truncate">{c.label}</span>
                  <span className="font-tag text-white">
                    {isVisible ? formatCurrency(c.value) : '•••'}
                  </span>
                </div>
              ))}
            </div>
          </>
        ) : (
          <p className="text-xs text-[#888888] font-tag">Sem gastos registrados neste mês.</p>
        )}
      </div>

      {/* POR EVENTO List */}
      <div className="flex flex-col gap-2 pt-1">
        <div className="font-tag text-[11px] tracking-[2px] text-[#a8a8a8] uppercase">
          POR EVENTO
        </div>
      {allPending && filter === 'a_reembolsar' && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-[#ffd400]/40 bg-[#ffd400]/10 px-3 py-2 mb-2" data-testid="reembolsos-todos-meses">
          <p className="text-[12px] font-bold text-[#ffd400]">Reembolsos pendentes de todos os meses</p>
          <button type="button" onClick={() => setAllPending(false)} className="text-[12px] font-extrabold text-white underline">Só este mês</button>
        </div>
      )}
        <div className="flex gap-1.5 overflow-x-auto -mx-1 px-1 pb-1" role="group" aria-label="Filtrar despesas">
          {EXPENSE_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              aria-pressed={filter === f.id}
              className={`shrink-0 h-9 px-3 rounded-full text-xs font-bold border transition-colors ${filter === f.id ? 'bg-[#ffd400] text-[#0a0a0a] border-[#ffd400]' : 'bg-transparent text-[#c8c8c8] border-[#333333]'}`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {expensesByEvent.length > 0 ? (
          <div className="space-y-4">
            {expensesByEvent.map((grp) => (
              <div key={grp.eventId} className="space-y-1.5">
                {/* Event header strip */}
                <div
                  style={{ borderTopColor: grp.color }}
                  className="flex items-center gap-2 pt-2 border-t-2"
                >
                  <div className="flex-1 min-w-0">
                    {grp.event ? (
                      <Link
                        to={`/calendar?event=${grp.eventId}`}
                        className="block text-[15px] font-extrabold text-white truncate underline-offset-2 hover:underline"
                        aria-label={`Abrir trabalho ${grp.title}`}
                      >
                        {grp.title}
                      </Link>
                    ) : (
                      <div className="text-[15px] font-extrabold text-white truncate">{grp.title}</div>
                    )}
                    <div className="text-[11px] text-[#a8a8a8] truncate mt-0.5">
                      {grp.subtitle}
                    </div>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <div className="font-poster text-[18px] text-white">
                      {isVisible ? formatCurrency(grp.total) : '•••••'}
                    </div>
                    {grp.reimbursable > 0 && (
                      <div className="font-tag text-[9px] text-[#ff2e88] font-bold">
                        {isVisible ? formatCurrency(grp.reimbursable) : '••••'} A REEMBOLSAR
                      </div>
                    )}
                  </div>
                </div>

                {/* Expense items */}
                <div className="space-y-1">
                  {grp.items.map((exp) => {
                    const catColor = CATEGORY_COLORS[exp.category] || '#888888';
                    const expTitle = exp.title || exp.description || CATEGORY_LABELS[exp.category] || 'Despesa';
                    const expDate = exp.expense_date || exp.date;
                    return (
                      <SwipeRow key={exp.id} onSwipeLeft={onDeleteExpense ? () => onDeleteExpense(exp) : undefined} leftLabel="Excluir" testId="despesa-linha">
                      <button
                        type="button"
                        onClick={() => onEditExpense?.(exp)}
                        aria-label={`Editar despesa ${expTitle}`}
                        className="w-full min-h-[52px] text-left rounded-xl bg-[#161616] border border-[#222222] hover:border-[#333333] p-2 sm:px-3 flex items-center gap-2.5 cursor-pointer transition-colors"
                      >
                        <div
                          style={{ background: catColor }}
                          className="w-7 h-7 rounded-lg text-[#0a0a0a] font-poster text-[11px] flex items-center justify-center flex-shrink-0 uppercase"
                        >
                          {(exp.category || 'O').slice(0, 2)}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-[13px] font-bold text-white truncate">{expTitle}</div>
                          {expDate && (
                            <div className="font-tag text-[10px] text-[#888888] mt-0.5">
                              {format(parseISO(expDate), "dd/MM", { locale: ptBR })} · {CATEGORY_LABELS[exp.category] || 'Outros'}
                            </div>
                          )}
                        </div>
                        <div className="flex flex-col items-end gap-0.5 flex-shrink-0">
                          <span className={`font-tag text-[9px] font-bold uppercase ${expensePaidBy(exp) === 'client_reimburses' ? 'text-[#ffd400]' : expensePaidBy(exp) === 'self' ? 'text-[#ff2e88]' : 'text-[#a8a8a8]'}`}>
                            {expensePaidBy(exp) === 'client_reimburses' && exp.reimbursed ? 'REEMBOLSADO' : PAID_BY_SHORT[expensePaidBy(exp)]}
                          </span>
                          {exp.receipt_url ? (
                            <span className="font-tag text-[9px] text-[#888888] inline-flex items-center gap-0.5" aria-label="Tem comprovante">
                              <Paperclip className="w-3 h-3" /> RECIBO
                            </span>
                          ) : expensePaidBy(exp) === 'client_reimburses' ? (
                            <span className="font-tag text-[9px] text-[#ff2e88]">SEM RECIBO</span>
                          ) : null}
                        </div>
                        <span className="font-tag text-[13px] font-bold text-white min-w-[58px] text-right">
                          {isVisible ? formatCurrency(exp.amount) : '••••'}
                        </span>
                      </button>
                      </SwipeRow>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        ) : filter !== 'todas' && monthExpenses.length > 0 ? (
          <div className="rounded-xl bg-[#161616] border border-[#222222] p-6 text-center">
            <p className="font-bold text-white">Nada neste filtro</p>
            <button type="button" onClick={() => setFilter('todas')} className="mt-2 text-xs font-bold text-[#ffd400]">Ver todas</button>
          </div>
        ) : (
          <div className="rounded-xl bg-[#161616] border border-[#222222] p-8 text-center">
            <p className="font-bold text-white">Nenhuma despesa</p>
            <p className="text-xs text-[#888888] font-tag mt-1">Toque em “Fotografar recibo” ou “Digitar” para lançar um gasto.</p>
          </div>
        )}
      </div>
    </div>
  );
}
