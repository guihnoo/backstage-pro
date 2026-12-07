import { eachDayOfInterval, format, parseISO } from 'date-fns';
import { supabase } from './supabase';
import { mapPayloadToDb } from './useDailyWork';
import { getEventStatus } from '@/components/utils/dateUtils';
import { dayCacheForMinutes, JORNADA_PADRAO_MIN, REGIME_POR_DIA_ATIVO } from './workDay';

const DEFAULT_ENTRY = '08:00';
const DEFAULT_EXIT = '20:00';
const AUTO_HOURS = JORNADA_PADRAO_MIN / 60;

/**
 * Aplica 12h automáticas nos dias do evento que ainda NÃO têm registro (Supabase).
 * Dias já lançados nunca são alterados nem duplicados.
 * Retorno compatível com o contrato legado Base44: { data: { success, error?, daysCreated? } }
 */
export async function applyAuto12Hours({ eventId, userId, origin = 'manual_12h' }) {
  let resolvedUserId = userId;
  if (!resolvedUserId) {
    const { data: authData } = await supabase.auth.getUser();
    resolvedUserId = authData?.user?.id;
  }

  if (!eventId || !resolvedUserId) {
    return { data: { success: false, error: 'Evento ou usuário inválido.' } };
  }

  try {
    const { data: event, error: eventErr } = await supabase
      .from('events')
      .select('*')
      .eq('id', eventId)
      .eq('user_id', resolvedUserId)
      .single();

    if (eventErr || !event) {
      return { data: { success: false, error: 'Evento não encontrado.' } };
    }

    if (event.auto_hours_applied) {
      return { data: { success: false, error: '12h já foram aplicadas neste evento.' } };
    }

    if (getEventStatus(event) !== 'completed') {
      return { data: { success: false, error: 'O evento precisa estar concluído.' } };
    }

    const { data: existingWork, error: workErr } = await supabase
      .from('daily_work')
      .select('id, date')
      .eq('event_id', eventId)
      .eq('user_id', resolvedUserId);

    if (workErr) throw workErr;
    const datesWithWork = new Set(
      (existingWork || []).map((w) => (w.date ? String(w.date).slice(0, 10) : null)).filter(Boolean)
    );

    const start = parseISO(event.start_date);
    const end = parseISO(event.end_date || event.start_date);
    const days = eachDayOfInterval({ start, end })
      .filter((day) => !datesWithWork.has(format(day, 'yyyy-MM-dd')));

    if (days.length === 0) {
      return { data: { success: false, error: 'Todos os dias deste evento já têm horas lançadas.' } };
    }

    const dailyCache = dayCacheForMinutes(event, JORNADA_PADRAO_MIN);

    // Lote 2 (migration 035): uma única transação no banco, com trava no evento,
    // grava os dias faltantes como 'estimada' e liga a flag. Não duplica com duas abas.
    if (REGIME_POR_DIA_ATIVO) {
      const { data: created, error: rpcErr } = await supabase.rpc('aplicar_12h_automaticas', {
        p_event_id: eventId,
        p_daily_cache: dailyCache,
        p_nota: origin === 'manual_12h' ? '12h automáticas (manual)' : '12h automáticas',
      });
      if (rpcErr) throw rpcErr;
      const daysCreated = Number(created) || 0;
      return {
        data: { success: true, daysCreated },
        // Nada criado por esta chamada (outra aba aplicou antes, a trava do banco segurou): sem Desfazer,
        // senão ele apagaria os dias que a outra aba criou.
        undo: daysCreated > 0
          ? () => undoAuto12Hours({ eventId, userId: resolvedUserId, keepIds: (existingWork || []).map((w) => w.id) })
          : undefined,
      };
    }
    const note = origin === 'manual_12h' ? '12h automáticas (manual)' : '12h automáticas';

    const rows = days.map((day) =>
      mapPayloadToDb({
        user_id: resolvedUserId,
        event_id: eventId,
        date: format(day, 'yyyy-MM-dd'),
        entry_time: DEFAULT_ENTRY,
        exit_time: DEFAULT_EXIT,
        total_hours: AUTO_HOURS,
        overtime_hours: 0,
        daily_cache: dailyCache,
        status: 'completed',
        notes: note,
      })
    );

    const { error: insertErr } = await supabase.from('daily_work').insert(rows);
    if (insertErr) throw insertErr;

    const { error: updateErr } = await supabase
      .from('events')
      .update({ auto_hours_applied: true })
      .eq('id', eventId)
      .eq('user_id', resolvedUserId);

    if (updateErr) throw updateErr;

    return {
      data: { success: true, daysCreated: rows.length },
      undo: () => undoAuto12Hours({ eventId, userId: resolvedUserId, keepIds: (existingWork || []).map((w) => w.id) }),
    };
  } catch (error) {
    console.error('applyAuto12Hours:', error);
    return {
      data: {
        success: false,
        error: error.message || 'Falha ao aplicar 12h automáticas.',
      },
    };
  }
}

/**
 * Desfaz as 12h automáticas recém-aplicadas (06/12/2026): apaga só os dias criados agora
 * (que não existiam antes — `keepIds` — e continuam estimados, sem edição do usuário) e
 * desliga `auto_hours_applied` no trabalho. Dias lançados à mão nunca são tocados.
 */
export async function undoAuto12Hours({ eventId, userId, keepIds = [] }) {
  if (!eventId || !userId) throw new Error('Evento ou usuário inválido.');
  const keep = new Set(keepIds);
  const { data: rows, error } = await supabase
    .from('daily_work')
    .select('id, origem, notes')
    .eq('event_id', eventId)
    .eq('user_id', userId);
  if (error) throw error;
  const criados = (rows || [])
    .filter((w) => !keep.has(w.id))
    // Com o regime por dia (035) a função do banco grava 'estimada', e editar o dia à mão troca para
    // 'lancada' — então só 'estimada' sai. Sem o regime, os dias criados só se reconhecem pela nota.
    .filter((w) => (REGIME_POR_DIA_ATIVO ? w.origem === 'estimada' : String(w.notes || '').startsWith('12h automáticas')))
    .map((w) => w.id);
  if (criados.length) {
    const { error: delErr } = await supabase.from('daily_work').delete().in('id', criados).eq('user_id', userId);
    if (delErr) throw delErr;
  }
  const { error: updErr } = await supabase
    .from('events')
    .update({ auto_hours_applied: false })
    .eq('id', eventId)
    .eq('user_id', userId);
  if (updErr) throw updErr;
  return criados.length;
}

