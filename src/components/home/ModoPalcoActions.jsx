import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, m as motion, useReducedMotion } from 'framer-motion';
import { MOTION } from '@/lib/motionTokens';
import { haptics } from '@/lib/haptics';
import { LogIn, LogOut, Clock, Loader2 } from 'lucide-react';
import appToast from '@/lib/appToast';
import { snapshotBefore, withClears } from '@/lib/undo';
import { useFinancialVisibility } from '@/components/context/FinancialVisibilityContext';

import { useDailyWork } from '@/lib/offline/useOfflineDailyWork';
import { todayLocalISO } from '@/components/utils/dateUtils';
import { computeWorkDay, REGIME_POR_DIA_ATIVO, defaultDayChoice } from '@/lib/workDay';

function nowTimeString() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Contador ao vivo depois do CHEGUEI (08/11): "4 h 12 min em cena", atualiza a cada segundo. */
function EmCena({ date, entry }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const hhmm = String(entry || '').slice(0, 5);
  const start = /^\d{2}:\d{2}$/.test(hhmm) ? new Date(`${date}T${hhmm}:00`).getTime() : NaN;
  if (!Number.isFinite(start)) return null;
  const secs = Math.max(0, Math.floor((now - start) / 1000));
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  const pastShift = secs >= 12 * 3600;
  return (
    <motion.div
      className="text-center mb-2"
      data-testid="em-cena"
      initial={{ opacity: 0, y: 12, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={MOTION.press}
    >
      <p className="font-poster text-[40px] leading-none tracking-wide" style={{ color: pastShift ? '#ff2e88' : '#ffffff' }}>
        {h}<span className="text-[22px]"> h </span>{String(m).padStart(2, '0')}<span className="text-[22px]"> min </span>
        <span className="text-[18px] text-[#a8a8a8] tabular-nums">{String(s).padStart(2, '0')}s</span>
      </p>
      <p className="font-tag text-[10px] tracking-[2px] uppercase text-[#a8a8a8] mt-1">
        {pastShift ? 'Passou de 12 h · conta hora extra' : `Em cena desde ${hhmm}`}
      </p>
    </motion.div>
  );
}

import { getCategoryConfig } from '@/lib/categoryConfig';
import { AUTH_HERO_CATEGORY } from '@/lib/categoryGear';

export default function ModoPalcoActions({ event, accentColor = getCategoryConfig(AUTH_HERO_CATEGORY).primaryHex, onRefresh }) {
  const { isVisible } = useFinancialVisibility();
  // Mesmo caminho do "Registrar horas": grava work_date + date, não duplica o dia
  // e, sem sinal no local do show, guarda na fila e sobe quando a conexão volta.
  const { dailyWork, loading, create, update } = useDailyWork();
  const [saving, setSaving] = useState(false);
  // Flash de "luz de palco" depois de bater entrada/saída (motion, 03/12/2026).
  const [flash, setFlash] = useState(null);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (!flash) return undefined;
    const id = setTimeout(() => setFlash(null), 900);
    return () => clearTimeout(id);
  }, [flash]);

  const today = todayLocalISO();

  const record = useMemo(
    () => (dailyWork || []).find((w) => w.event_id === event?.id && (w.work_date || w.date) === today) || null,
    [dailyWork, event?.id, today]
  );

  const handleEntry = async () => {
    if (!event?.id) return;
    setSaving(true);
    try {
      const entryTime = nowTimeString();
      const saved = await create({
        event_id: event.id,
        work_date: today,
        entry_time: entryTime,
        status: 'pending',
        total_hours: 0,
      });

      haptics.success();
      setFlash('entrada');
      appToast.success(
        saved?._offlinePending
          ? `Entrada às ${entryTime} guardada — sobe quando o sinal voltar`
          : `Entrada registrada às ${entryTime}`
      );
      onRefresh?.();
    } catch (err) {
      console.error(err);
      appToast.error('Não foi possível registrar a entrada.');
    } finally {
      setSaving(false);
    }
  };

  const handleExit = async () => {
    if (!record?.id || !record.entry_time) return;
    setSaving(true);
    try {
      const exitTime = nowTimeString();
      // Regra única de horas e cachê (src/lib/workDay.js)
      const choice = defaultDayChoice(event, record);
      const day = computeWorkDay({
        event,
        entry: record.entry_time,
        exit: exitTime,
        ...(REGIME_POR_DIA_ATIVO ? { regime: choice.regime, horaExtra: choice.horaExtra } : {}),
      });
      const worked = { total: day.totalHours, overtime: day.overtimeHours };
      const cache = day.cache;

      const payload = {
        exit_time: exitTime,
        total_hours: worked.total,
        overtime_hours: worked.overtime,
        daily_cache: cache,
        status: 'completed',
        ...(REGIME_POR_DIA_ATIVO
          ? { regime: day.regime || 'cheia', hora_extra: choice.horaExtra, origem: 'lancada' }
          : {}),
      };
      const before = snapshotBefore(record, payload);
      await update(record.id, payload);

      haptics.success();
      setFlash('saida');
      // Com os valores ocultos, o aviso não mostra o cachê (conselho 03/12).
      // Desfazer (06/12): bateu saída sem querer → volta a contar o turno. Usa a mesma fila offline.
      appToast.undo(`Saída às ${exitTime} · ${worked.total}h${isVisible ? ` · R$ ${cache.toLocaleString('pt-BR')}` : ''}`, {
        quiet: true,
        onUndo: async () => { await update(record.id, withClears(before)); onRefresh?.(); },
      });
      onRefresh?.();
    } catch (err) {
      console.error(err);
      appToast.error('Não foi possível registrar a saída.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-4 text-[#a8a8a8] text-sm gap-2">
        <Loader2 className="w-4 h-4 animate-spin" />
        Carregando turno...
      </div>
    );
  }

  const hasEntry = Boolean(record?.entry_time);
  const hasExit = Boolean(record?.exit_time);
  const isCompleted = record?.status === 'completed' || hasExit;
  const totalH = record?.total_hours || record?.hours_worked;

  // Visual "All Access": um botão gigante por vez — CHEGUEI (amarelo) → BATER SAÍDA (rosa).
  return (
    <div className="relative rounded-2xl bg-[#161616] p-3 overflow-hidden">
      {/* Luz de palco: um facho que acende e apaga quando a entrada/saída é registrada. */}
      <AnimatePresence>
        {flash && !reduce && (
          <motion.span
            key={flash}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background: `radial-gradient(120% 80% at 50% 0%, ${flash === 'saida' ? 'rgba(255,46,136,0.35)' : 'rgba(255,212,0,0.38)'} 0%, transparent 70%)`,
            }}
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 1, 0] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.9, times: [0, 0.25, 1], ease: 'easeOut' }}
          />
        )}
      </AnimatePresence>
      <div className="flex items-center justify-between gap-2 mb-2 px-1">
        <p className="font-tag text-[11px] font-bold tracking-[0.14em] text-[#a8a8a8] flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5" style={{ color: accentColor }} />
          TURNO DE HOJE
        </p>
        {hasEntry && (
          <p className="font-tag text-[11px] text-[#c8c8c8]">
            entrou {record.entry_time}
            {hasExit && <> · saiu {record.exit_time}{totalH > 0 ? ` · ${totalH}h` : ''}</>}
          </p>
        )}
      </div>

      {!hasEntry && (
        <div className="relative">
          {/* Anel que chama atenção 2 vezes quando o botão aparece (não fica em loop). */}
          {!reduce && (
            <motion.span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-full border-2 border-[#ffd400]"
              initial={{ opacity: 0.7, scale: 1 }}
              animate={{ opacity: 0, scale: 1.12 }}
              transition={{ duration: 1.1, ease: 'easeOut', repeat: 1, repeatDelay: 0.6, delay: 0.4 }}
            />
          )}
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            transition={MOTION.press}
            onTapStart={() => haptics.medium()}
            disabled={saving}
            onClick={handleEntry}
            aria-label="Registrar entrada (cheguei)"
            className="relative w-full min-h-[64px] flex items-center justify-center gap-2 rounded-full font-poster text-[28px] tracking-[0.06em] disabled:opacity-50"
            style={{ background: '#ffd400', color: '#0a0a0a' }}
          >
            {saving ? <Loader2 className="w-6 h-6 animate-spin" /> : <LogIn className="w-6 h-6" strokeWidth={2.6} />}
            CHEGUEI
          </motion.button>
        </div>
      )}

      {hasEntry && !isCompleted && <EmCena date={record.work_date || record.date || today} entry={record.entry_time} />}

      {hasEntry && !isCompleted && (
        <motion.button
          type="button"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          whileTap={{ scale: 0.94 }}
          transition={MOTION.press}
          onTapStart={() => haptics.medium()}
          disabled={saving}
          onClick={handleExit}
          aria-label="Registrar saída (bater saída)"
          className="w-full min-h-[64px] flex items-center justify-center gap-2 rounded-full font-poster text-[28px] tracking-[0.06em] disabled:opacity-50"
          style={{ background: '#ff2e88', color: '#0a0a0a' }}
        >
          {saving ? <Loader2 className="w-6 h-6 animate-spin" /> : <LogOut className="w-6 h-6" strokeWidth={2.6} />}
          BATER SAÍDA
        </motion.button>
      )}

      {isCompleted && (
        <motion.p
          className="text-center font-poster text-xl tracking-wide text-[#ffd400] py-3"
          initial={{ opacity: 0, scale: 0.85 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={MOTION.saved}
        >
          TURNO ENCERRADO — BOM SHOW!
        </motion.p>
      )}
    </div>
  );
}
