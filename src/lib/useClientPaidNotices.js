import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/authContext';

/**
 * Avisos "Já paguei" que o cliente tocou no link de fechamento (/fechamento).
 * Antes ficavam gravados em closing_shares.client_notice_at sem nenhuma tela mostrar
 * (achado do 2º estudo do conselho, 03/12/2026). Agora aparecem no "Recebi?" e no trabalho.
 * O aviso NÃO marca como recebido: quem confirma é o técnico, quando o dinheiro cai.
 *
 * @returns {{ notices: Record<string, string>, loading: boolean }} eventId → data do aviso (ISO)
 */
export function noticesByEvent(rows = []) {
  const out = {};
  for (const r of rows || []) {
    if (!r?.event_id || !r?.client_notice_at) continue;
    // Vários links do mesmo trabalho: vale o aviso mais recente.
    if (!out[r.event_id] || r.client_notice_at > out[r.event_id]) out[r.event_id] = r.client_notice_at;
  }
  return out;
}

export function useClientPaidNotices() {
  const { user } = useAuth();
  const [notices, setNotices] = useState({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!user?.id || !supabase) return undefined;
    let alive = true;
    const load = () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      setLoading(true);
      supabase
        .from('closing_shares')
        .select('event_id, client_notice_at')
        .eq('user_id', user.id)
        .not('client_notice_at', 'is', null)
        .order('client_notice_at', { ascending: false })
        .limit(200)
        .then(({ data, error }) => {
          if (!alive) return;
          // Sem internet ou erro: só não mostra o aviso (nada quebra).
          if (!error) setNotices(noticesByEvent(data));
          setLoading(false);
        }, () => alive && setLoading(false));
    };
    load();
    // O cliente pode avisar com a tela aberta: confere de novo ao voltar para o app, ao
    // reconectar e a cada 2 min com a tela visível (revisão Codex, PR #36).
    const onVisible = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', load);
    const timer = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 120_000);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', load);
      clearInterval(timer);
    };
  }, [user?.id]);

  return { notices, loading };
}

/** "Cliente avisou que pagou em 03/12" */
export function clientNoticeLabel(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Cliente avisou que pagou';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `Cliente avisou que pagou em ${dd}/${mm}`;
}
