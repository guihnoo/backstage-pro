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
    return () => { alive = false; };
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
