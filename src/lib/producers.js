/**
 * "Produtor / quem chamou" (migração 053, ideia do usuário Francimar — 30/11/2026).
 * Cada cliente tem os produtores que chamam para o job (nome + WhatsApp). O trabalho guarda
 * `producer_name` (e o banco liga/cria o produtor sozinho, até offline) e `producer_id`.
 */
import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';
import { searchNormalize } from './companyEnrichment';

export const PRODUCER_LABEL = 'Produtor / quem chamou';

export function cleanProducerName(name) {
  return String(name || '').replace(/\s+/g, ' ').trim();
}

/** Produtores do cliente, quem chamou por último primeiro. */
export function sortProducers(list = []) {
  return [...list].sort((a, b) => {
    const la = a.last_used_at || '';
    const lb = b.last_used_at || '';
    if (la !== lb) return la < lb ? 1 : -1;
    return String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR');
  });
}

/** Produtor já salvo com esse nome (sem diferença de maiúscula/acento). */
export function findProducerByName(list = [], name) {
  const key = searchNormalize(cleanProducerName(name));
  if (!key) return null;
  return list.find((p) => searchNormalize(p.name) === key) || null;
}

/** Sugestões enquanto digita: começa com o texto primeiro, depois contém. */
export function filterProducers(list = [], query = '') {
  const q = searchNormalize(query);
  const sorted = sortProducers(list);
  if (!q) return sorted;
  const starts = sorted.filter((p) => searchNormalize(p.name).startsWith(q));
  const has = sorted.filter((p) => !starts.includes(p) && searchNormalize(p.name).includes(q));
  return [...starts, ...has];
}

/** Link do WhatsApp (Brasil: completa 55 quando vier só DDD + número). */
export function producerWhatsAppUrl(phone, text = '') {
  let digits = String(phone || '').replace(/\D/g, '');
  if (digits.length < 10) return null;
  if (digits.length <= 11) digits = `55${digits}`;
  const msg = text ? `?text=${encodeURIComponent(text)}` : '';
  return `https://wa.me/${digits}${msg}`;
}

/** Quantos trabalhos (não cancelados) cada produtor passou e quando foi o último. */
export function producerStats(events = [], producerId) {
  const mine = events.filter((e) => e?.producer_id === producerId && !['cancelled', 'cancelado'].includes(e.status));
  const last = mine.map((e) => String(e.start_date || '').slice(0, 10)).filter(Boolean).sort().pop() || null;
  return { count: mine.length, lastDate: last };
}

/** Produtores do cliente (só do usuário logado — RLS). */
export function useClientProducers(clientId) {
  const [producers, setProducers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const refetch = useCallback(async () => {
    if (!clientId) { setProducers([]); return; }
    setLoading(true);
    const { data, error: err } = await supabase
      .from('client_contacts')
      .select('id, client_id, name, phone, last_used_at, created_at')
      .eq('client_id', clientId);
    setError(err ? err.message : null);
    setProducers(sortProducers(data || []));
    setLoading(false);
  }, [clientId]);

  useEffect(() => { refetch(); }, [refetch]);

  const create = useCallback(async ({ name, phone }) => {
    const clean = cleanProducerName(name);
    if (!clean || !clientId) return null;
    const { data, error: err } = await supabase
      .from('client_contacts')
      .insert({ client_id: clientId, name: clean, phone: phone || null })
      .select('id, client_id, name, phone, last_used_at, created_at')
      .single();
    if (err) throw err;
    setProducers((list) => sortProducers([...list, data]));
    return data;
  }, [clientId]);

  const update = useCallback(async (id, patch) => {
    const next = { ...patch };
    if ('name' in next) next.name = cleanProducerName(next.name);
    const { data, error: err } = await supabase
      .from('client_contacts')
      .update(next)
      .eq('id', id)
      .select('id, client_id, name, phone, last_used_at, created_at')
      .single();
    if (err) throw err;
    setProducers((list) => sortProducers(list.map((p) => (p.id === id ? data : p))));
    return data;
  }, []);

  const remove = useCallback(async (id) => {
    const { error: err } = await supabase.from('client_contacts').delete().eq('id', id);
    if (err) throw err;
    setProducers((list) => list.filter((p) => p.id !== id));
  }, []);

  return { producers, loading, error, refetch, create, update, remove };
}
