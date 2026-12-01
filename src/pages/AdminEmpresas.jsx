import { useCallback, useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Building2, Check, Loader2, RefreshCw, X, History, ListChecks, ShieldCheck, Wand2 } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { useAuth } from '@/lib/authContext';
import { isAppOwner } from '@/lib/isAppOwner';
import { getCategoryConfig } from '@/lib/categoryConfig';
import { NeonPageShell } from '@/components/design/NeonPageShell';
import { supabase } from '@/lib/supabase';
import {
  listCompanyChanges,
  listCompanySuggestions,
  reviewCompanySuggestion,
} from '@/lib/companyService';
import appToast from '@/lib/appToast';

const FIELD_LABELS = {
  name: 'Nome principal',
  trading_name: 'Nome fantasia',
  legal_name: 'Razão social',
  aliases: 'Apelido',
  cnpj: 'CNPJ',
  logo_url: 'Logo',
  city: 'Cidade',
  state: 'UF',
  address: 'Endereço',
  phone: 'Telefone',
  email: 'E-mail',
  website: 'Site',
  cnae: 'CNAE',
  porte: 'Porte',
  status: 'Situação',
  source: 'Origem',
  verified: 'Verificada',
};

const SOURCE_LABELS = {
  receita: { text: 'Receita Federal', cls: 'border-[#ffd400]/50 text-[#ffd400]' },
  nfe: { text: 'Nota fiscal', cls: 'border-[#ffd400]/50 text-[#ffd400]' },
  usuario: { text: 'Digitado por usuário', cls: 'border-[#333333] text-[#a8a8a8]' },
};

/** Campo da sugestão → campo da resposta da busca por CNPJ (search-company). */
const RECEITA_FIELD = {
  name: 'name',
  trading_name: 'trading_name',
  legal_name: 'razao_social',
  city: 'city',
  state: 'state',
  address: 'address',
  website: 'website',
  cnae: 'cnae',
  porte: 'porte',
  status: 'status',
  cnpj: 'cnpj',
};

const norm = (v) =>
  String(v || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

async function consultarReceita(cnpj) {
  const clean = String(cnpj || '').replace(/\D/g, '');
  if (clean.length !== 14) return null;
  const { data, error } = await supabase.functions.invoke('search-company', { body: { cnpj: clean } });
  if (error || !data?.results?.length) return null;
  return data.results[0];
}

function ReceitaCheck({ suggestion }) {
  const [state, setState] = useState({ loading: false, data: null, done: false });
  const cnpj = suggestion.company?.cnpj;
  if (!cnpj) return <p className="text-[11px] text-[#666666]">Sem CNPJ no catálogo: não dá para conferir na Receita.</p>;
  const key = RECEITA_FIELD[suggestion.field];
  const check = async () => {
    setState({ loading: true, data: null, done: false });
    const data = await consultarReceita(cnpj);
    setState({ loading: false, data, done: true });
  };
  if (!state.done) {
    return (
      <button type="button" onClick={check} disabled={state.loading}
        className="text-xs font-semibold text-[#ffd400] inline-flex items-center gap-1.5 disabled:opacity-50">
        {state.loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
        Conferir na Receita
      </button>
    );
  }
  if (!state.data) return <p className="text-[11px] text-[#a8a8a8]">A Receita não respondeu para este CNPJ.</p>;
  const oficial = key ? state.data[key] : null;
  const nomes = [state.data.razao_social, state.data.trading_name, state.data.name].map(norm).filter(Boolean);
  const bate = suggestion.field === 'aliases'
    ? nomes.some((n) => n.includes(norm(suggestion.suggested_value)) || norm(suggestion.suggested_value).includes(n))
    : oficial && norm(oficial) === norm(suggestion.suggested_value);
  return (
    <div className="rounded-xl border border-[#2a2a2a] bg-[#0f0f0f] p-2.5 text-xs space-y-1" data-testid="receita-check">
      <p className="text-[#888888]">
        Receita: <span className="text-white">{state.data.razao_social || state.data.name}</span>
        {state.data.trading_name ? <> · fantasia <span className="text-white">{state.data.trading_name}</span></> : null}
        {state.data.status ? <> · {state.data.status}</> : null}
      </p>
      {key && suggestion.field !== 'aliases' && (
        <p className="text-[#888888]">{FIELD_LABELS[suggestion.field]} na Receita: <span className="text-white">{oficial || 'vazio'}</span></p>
      )}
      <p className={bate ? 'text-[#ffd400] font-semibold' : 'text-[#ff2e88] font-semibold'}>
        {bate ? '✓ A sugestão bate com a Receita' : '✗ A sugestão não bate com a Receita'}
      </p>
    </div>
  );
}

const ACTION_LABELS = {
  criou: 'cadastrou',
  preencheu: 'preencheu',
  alterou: 'alterou',
  aprovou_sugestao: 'aprovou sugestão em',
};

function fmtDate(iso) {
  try {
    return format(parseISO(iso), "dd/MM/yy 'às' HH:mm", { locale: ptBR });
  } catch {
    return iso || '';
  }
}

function Value({ field, value }) {
  if (value == null || value === '') return <span className="text-[#666666]">vazio</span>;
  if (field === 'logo_url') {
    return <img src={value} alt="" className="w-10 h-10 rounded bg-white object-contain p-0.5 inline-block" />;
  }
  return <span className="break-all">{String(value)}</span>;
}

async function fetchNames(ids) {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return {};
  const { data, error } = await supabase.rpc('nomes_usuarios_para_dono', { p_ids: unique });
  if (error) return {};
  return Object.fromEntries((data || []).map((u) => [u.id, u.nome || u.email || 'Usuário']));
}

async function fetchCompanyNames(ids) {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return {};
  const { data } = await supabase.from('companies').select('id, name, trading_name').in('id', unique);
  return Object.fromEntries((data || []).map((c) => [c.id, c.trading_name || c.name]));
}

export default function AdminEmpresas() {
  const { user, profile, loading: authLoading } = useAuth();
  const owner = isAppOwner(user, profile);
  const config = getCategoryConfig(profile?.category || 'lighting');

  const [tab, setTab] = useState('sugestoes');
  const [suggestions, setSuggestions] = useState([]);
  const [changes, setChanges] = useState([]);
  const [names, setNames] = useState({});
  const [companyNames, setCompanyNames] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    if (!owner) return;
    setLoading(true);
    setError(null);
    try {
      const [sug, hist] = await Promise.all([listCompanySuggestions('pendente'), listCompanyChanges(200)]);
      setSuggestions(sug);
      setChanges(hist);
      const [n, cn] = await Promise.all([
        fetchNames([...sug.map((s) => s.suggested_by), ...hist.map((h) => h.changed_by)]),
        fetchCompanyNames(hist.map((h) => h.company_id)),
      ]);
      setNames(n);
      setCompanyNames(cn);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [owner]);

  useEffect(() => { load(); }, [load]);

  const review = async (id, approve) => {
    setBusyId(id);
    try {
      await reviewCompanySuggestion(id, approve);
      appToast.success(approve ? 'Sugestão aprovada' : 'Sugestão recusada');
      await load();
    } catch (e) {
      appToast.error(e.message);
    } finally {
      setBusyId(null);
    }
  };

  if (authLoading || (user && !profile)) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-[#888888]" />
      </div>
    );
  }

  if (!owner) return <Navigate to="/" replace />;

  const who = (id) => names[id] || (id ? 'Usuário' : 'Sistema');

  return (
    <NeonPageShell primary={config.primaryHex} accent={config.accentHex} className="min-h-full pb-24">
      <div className="px-4 pt-4 pb-6 max-w-2xl mx-auto space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-[#888888] uppercase tracking-wider flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5" />
              Área exclusiva
            </p>
            <h1 className="text-2xl font-black text-white">Catálogo de empresas</h1>
            <p className="text-sm text-[#888888] mt-1">
              {suggestions.length > 0
                ? `${suggestions.length} sugest${suggestions.length !== 1 ? 'ões' : 'ão'} para revisar`
                : 'Nenhuma sugestão pendente'}
            </p>
          </div>
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="p-2.5 rounded-xl border border-[#2a2a2a] text-[#a8a8a8] hover:text-white shrink-0"
            aria-label="Atualizar"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <div className="flex gap-1 bg-[#161616] p-1 rounded-xl border border-[#2a2a2a]">
          {[
            { id: 'sugestoes', label: 'Sugestões', icon: ListChecks },
            { id: 'completar', label: 'Completar', icon: Wand2 },
            { id: 'historico', label: 'Histórico', icon: History },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`flex-1 py-2 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                tab === t.id ? 'bg-[#1f1f1f] text-white' : 'text-[#888888] hover:text-[#a8a8a8]'
              }`}
            >
              <t.icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          ))}
        </div>

        {error && (
          <p className="text-sm text-[#ffd400] border border-[#ffd400]/30 rounded-xl p-3">
            Não foi possível carregar: {error}
          </p>
        )}

        {tab === 'sugestoes' && (
          <div className="space-y-3">
            {!loading && suggestions.length === 0 && (
              <p className="text-sm text-[#888888] text-center py-8">Tudo revisado.</p>
            )}
            {suggestions.map((s) => (
              <div key={s.id} className="rounded-2xl border border-[#2a2a2a] bg-[#161616] p-4 space-y-3">
                <div className="text-sm text-[#c8c8c8]">
                  <span className="font-semibold text-white">{who(s.suggested_by)}</span>{' '}
                  {s.field === 'aliases' ? 'chama' : 'sugere trocar'}{' '}
                  {s.field === 'aliases' ? (
                    <span className="font-semibold text-white">{s.company?.trading_name || s.company?.name || 'a empresa'}</span>
                  ) : (
                    <>
                      <span className="font-semibold">{FIELD_LABELS[s.field] || s.field}</span> de{' '}
                      <span className="font-semibold text-white">{s.company?.trading_name || s.company?.name || 'empresa'}</span>
                    </>
                  )}
                  {s.field === 'aliases' ? <> de <span className="font-semibold text-white">“{s.suggested_value}”</span></> : null}
                  <div className="flex items-center gap-2 mt-1">
                    <span className={`text-[10px] px-2 py-0.5 rounded-full border ${(SOURCE_LABELS[s.source] || SOURCE_LABELS.usuario).cls}`}>
                      {(SOURCE_LABELS[s.source] || SOURCE_LABELS.usuario).text}
                    </span>
                    <span className="text-xs text-[#888888]">{fmtDate(s.created_at)}</span>
                  </div>
                </div>
                <ReceitaCheck suggestion={s} />
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <p className="text-[11px] uppercase text-[#888888] mb-1">{s.field === 'aliases' ? 'Apelidos atuais' : 'Atual'}</p>
                    <Value field={s.field} value={s.current_value} />
                  </div>
                  <div>
                    <p className="text-[11px] uppercase text-[#888888] mb-1">{s.field === 'aliases' ? 'Novo apelido' : 'Sugerido'}</p>
                    <Value field={s.field} value={s.suggested_value} />
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busyId === s.id}
                    onClick={() => review(s.id, true)}
                    className="flex-1 py-2 rounded-xl bg-[#ffd400] text-[#0a0a0a] text-sm font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <Check className="w-4 h-4" /> Aprovar
                  </button>
                  <button
                    type="button"
                    disabled={busyId === s.id}
                    onClick={() => review(s.id, false)}
                    className="flex-1 py-2 rounded-xl border border-[#2a2a2a] text-[#c8c8c8] text-sm font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <X className="w-4 h-4" /> Recusar
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'completar' && <CompletarComReceita />}

        {tab === 'historico' && (
          <ul className="space-y-2">
            {!loading && changes.length === 0 && (
              <p className="text-sm text-[#888888] text-center py-8">Nenhuma mudança registrada ainda.</p>
            )}
            {changes.map((h) => (
              <li key={h.id} className="rounded-xl border border-[#2a2a2a] bg-[#161616] p-3 text-sm text-[#c8c8c8]">
                <p>
                  <span className="font-semibold text-white">{who(h.changed_by)}</span>{' '}
                  {ACTION_LABELS[h.action] || h.action}{' '}
                  {h.action !== 'criou' && <span className="font-semibold">{FIELD_LABELS[h.field] || h.field}</span>}{' '}
                  {h.action !== 'criou' ? 'de ' : ''}
                  <span className="font-semibold text-white">{companyNames[h.company_id] || 'empresa'}</span>
                </p>
                <p className="text-xs text-[#888888]">{fmtDate(h.changed_at)}</p>
                {h.action !== 'criou' && (
                  <div className="flex items-center gap-2 mt-1.5 text-xs">
                    <Value field={h.field} value={h.old_value} />
                    <span className="text-[#666666]">→</span>
                    <Value field={h.field} value={h.new_value} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </NeonPageShell>
  );
}

/** Empresas com CNPJ e sem razão social: busca na Receita e completa (dono do app passa direto). */
function CompletarComReceita() {
  const [rows, setRows] = useState(null);
  const [busy, setBusy] = useState(null);
  const [msg, setMsg] = useState({});

  const [loadError, setLoadError] = useState(null);
  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('companies')
      .select('id, name, trading_name, legal_name, cnpj, city, state, cnae, porte, status, address')
      .not('cnpj', 'is', null)
      .order('name');
    // Erro não pode virar "todas completas".
    setLoadError(error ? error.message : null);
    setRows((data || []).filter((c) => !c.legal_name || !c.city || !c.cnae));
  }, []);

  useEffect(() => { load(); }, [load]);

  const completar = async (c) => {
    setBusy(c.id);
    try {
      const r = await consultarReceita(c.cnpj);
      if (!r) { setMsg((m) => ({ ...m, [c.id]: 'A Receita não respondeu.' })); return; }
      const patch = {};
      const pares = { legal_name: r.razao_social, trading_name: r.trading_name, city: r.city, state: r.state, address: r.address, cnae: r.cnae, porte: r.porte, status: r.status };
      for (const [k, v] of Object.entries(pares)) if (v && !c[k]) patch[k] = v;
      if (!Object.keys(patch).length) { setMsg((m) => ({ ...m, [c.id]: 'Nada novo na Receita.' })); return; }
      const { error } = await supabase.from('companies').update({ ...patch, verified: true, source: 'brasilapi' }).eq('id', c.id);
      if (error) throw error;
      setMsg((m) => ({ ...m, [c.id]: `Completado: ${Object.keys(patch).map((k) => FIELD_LABELS[k] || k).join(', ')}` }));
      await load();
    } catch (e) {
      setMsg((m) => ({ ...m, [c.id]: e.message }));
    } finally {
      setBusy(null);
    }
  };

  if (rows === null) return <div className="py-8 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-[#888888]" /></div>;
  if (loadError) return <p className="text-sm text-[#ff2e88] text-center py-8">Não deu para carregar as empresas: {loadError}</p>;
  if (!rows.length) return <p className="text-sm text-[#888888] text-center py-8">Todas as empresas com CNPJ já estão completas.</p>;
  return (
    <ul className="space-y-2" data-testid="completar-receita">
      <p className="text-xs text-[#888888]">Empresas com CNPJ faltando razão social, cidade ou atividade. Só preenche o que está vazio.</p>
      {rows.map((c) => (
        <li key={c.id} className="rounded-xl border border-[#2a2a2a] bg-[#161616] p-3 text-sm flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-semibold text-white truncate">{c.trading_name || c.name}</p>
            <p className="text-xs text-[#888888]">CNPJ {c.cnpj}{c.legal_name ? ` · ${c.legal_name}` : ' · sem razão social'}</p>
            {msg[c.id] && <p className="text-xs text-[#ffd400] mt-0.5">{msg[c.id]}</p>}
          </div>
          <button type="button" disabled={busy === c.id} onClick={() => completar(c)}
            className="shrink-0 py-2 px-3 rounded-xl bg-[#ffd400] text-[#0a0a0a] text-xs font-bold disabled:opacity-50 inline-flex items-center gap-1.5">
            {busy === c.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
            Buscar na Receita
          </button>
        </li>
      ))}
    </ul>
  );
}
