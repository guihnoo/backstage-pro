import { useState, useEffect, useMemo, useRef } from 'react';
import { mergeFresh } from '@/lib/formSeed';
import { parseBRL } from '@/lib/money';
import { createPortal } from 'react-dom';
import { AnimatePresence, m as motion } from 'framer-motion';
import { useAuth } from '@/lib/authContext';
import { useFinancialVisibility } from '@/components/context/FinancialVisibilityContext';
import { hardNavigate } from '@/lib/hardNavigate';
import { getCategoryConfig, CATEGORIES, resolveCategoryId } from '@/lib/categoryConfig';
import { WORK_LOG_MODES } from '@/lib/workLogMode';
import { ratesListToMap, ratesMapToList, normalizeRoleRates } from '@/lib/roleRates';
import KitEditor from '@/components/profile/KitEditor';
import {
  User, Phone, MapPin, Mail, LogOut, Save, Loader2, CheckCircle, Eye, EyeOff, Download,
  DollarSign, Target, Calendar, Camera, MessageCircle, Inbox, Building2, ChevronRight, ChevronDown, Compass, BookOpen, Trash2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import FeedbackModal from '@/components/feedback/FeedbackModal';
import { isAppOwner } from '@/lib/isAppOwner';
import { useOwnerFeedbacks } from '@/lib/useFeedback';
import { createBackup } from '@/api/functions';
import ProfilePhotoPicker from '@/components/profile/ProfilePhotoPicker';
import { runningBuildId, hasNewerBuild, hardRefresh } from '@/lib/appBuild';
import appToast from '@/lib/appToast';
import GoogleCalendarSync from '@/components/calendar/GoogleCalendarSync';
import PushNotificationSettings from '@/components/notifications/PushNotificationSettings';
import { useStats } from '@/lib/useBackstageData';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import PullToRefreshIndicator from '@/components/layout/PullToRefreshIndicator';
import InstallPwaCard from '@/components/pwa/InstallPwaCard';
import EventTemplatesManager from '@/components/calendar/EventTemplatesManager';
import { requestAppTour } from '@/lib/appTourBus';
import { useUserSettings } from '@/lib/useUserSettings';
import { Skeleton } from '@/components/ui/skeleton';
import { useEvents } from '@/lib/useEvents';
import { isDoneEvent } from '@/lib/eventFinance';
import DeleteAccountDialog from '@/components/profile/DeleteAccountDialog';
import { PIX_TYPES, detectPixKeyType, resolvePixKeyType, pixKeyWarning } from '@/lib/pixKey';
import { cpfCnpjWarning, profileSaveProblems } from '@/lib/profileValidation';
import { searchNormalize } from '@/lib/companyEnrichment';
import { supabase } from '@/lib/supabase';
import { clearDeviceData, pendingOfflineChanges } from '@/lib/clearDeviceData';

const ABERTAS_KEY = 'bp_perfil_abertas';
function loadAbertas() {
  try { return JSON.parse(localStorage.getItem(ABERTAS_KEY) || '{}') || {}; } catch { return {}; }
}

/** Seção do Perfil que abre e fecha; o título mostra o resumo do que está salvo. */
function Fold({ id, sectionId, title, summary, open, onToggle, children }) {
  return (
    <section id={sectionId} className="rounded-2xl bg-[#161616] border border-[#222222] scroll-mt-20" data-testid={`perfil-secao-${id}`}>
      <button type="button" onClick={() => onToggle(id)} aria-expanded={Boolean(open)} className="w-full min-h-[56px] flex items-center gap-3 p-4 text-left">
        <span className="min-w-0 flex-1">
          <h2 className="font-tag text-[11px] tracking-[2px] text-[#a8a8a8] uppercase">{title}</h2>
          {!open && summary ? <span className="block text-[14px] font-bold text-white truncate mt-0.5">{summary}</span> : null}
        </span>
        <ChevronDown className={`w-5 h-5 text-[#a8a8a8] shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.22 }} className="overflow-hidden">
            <div className="px-4 pb-4 space-y-3">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

function profileToForm(profile) {
  return {
    name: profile?.name || '',
    phone: profile?.phone || '',
    city: profile?.city || '',
    state: profile?.state || '',
    years_experience: profile?.years_experience != null ? String(profile.years_experience) : '',
    daily_rate: profile?.daily_rate || '',
    monthly_goal_revenue: profile?.monthly_goal_revenue || '',
    monthly_goal_events: profile?.monthly_goal_events || '',
    category: resolveCategoryId(profile?.category || ''),
    work_log_mode: profile?.work_log_mode === 'ponto' ? 'ponto' : 'completo',
  };
}

// Campo digitado vira texto ("12") e o gravado pode ser número (12): compara como texto
const MONEY_FIELDS = new Set(['daily_rate', 'monthly_goal_revenue']);

function sameFields(a, b) {
  return Object.keys(b).every((k) => {
    if (MONEY_FIELDS.has(k)) {
      // "850,50" digitado e 850.5 gravado são o mesmo valor.
      const x = String(a[k] ?? '').trim();
      const y = String(b[k] ?? '').trim();
      if (x === y) return true;
      const nx = parseBRL(x);
      const ny = parseBRL(y);
      return Number.isFinite(nx) && Number.isFinite(ny) && nx === ny;
    }
    return String(a[k] ?? '').trim() === String(b[k] ?? '').trim();
  });
}

function settingsToPix(settings) {
  return {
    pix_key: settings?.pix_key || '',
    pix_key_type: resolvePixKeyType(settings?.pix_key, settings?.pix_key_type) || settings?.pix_key_type || '',
    cpf_cnpj: settings?.cpf_cnpj || '',
    report_subtitle: settings?.report_subtitle || '',
  };
}

function ProfileSkeleton() {
  return (
    <div className="min-h-full pb-28 px-4 max-w-2xl mx-auto space-y-6 pt-6 animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex items-center justify-between mb-2">
        <div className="space-y-1.5">
          <Skeleton className="h-3 w-20 rounded" />
          <Skeleton className="h-6 w-36 rounded" />
        </div>
        <Skeleton className="h-8 w-24 rounded-lg" />
      </div>
      {/* Avatar */}
      <div className="flex flex-col items-center gap-3 py-4">
        <Skeleton className="w-20 h-20 rounded-full" />
        <Skeleton className="h-4 w-32 rounded" />
        <Skeleton className="h-3 w-48 rounded" />
      </div>
      {/* Stats widget */}
      <div className="grid grid-cols-4 gap-2">
        {[0,1,2,3].map(i => <Skeleton key={i} className="h-14 rounded-xl" />)}
      </div>
      {/* Form sections */}
      {[0,1,2].map(i => (
        <div key={i} className="rounded-2xl border border-[#222222]/50 bg-[#161616]/30 p-4 space-y-3">
          <Skeleton className="h-3 w-28 rounded" />
          <Skeleton className="h-11 w-full rounded-xl" />
          <Skeleton className="h-11 w-full rounded-xl" />
        </div>
      ))}
    </div>
  );
}

export default function ProfileSimple() {
  const { user, profile, signOut, updateProfile } = useAuth();
  const { settings: userSettings, upsert: upsertSettings } = useUserSettings();
  // Resumo do mes saiu do Perfil (repetia Home/Metas); fica so o "puxar para atualizar".
  const { refetch: refetchStats } = useStats(user?.id);
  const { pullDistance, isRefreshing, threshold } = usePullToRefresh(refetchStats);
  const { isVisible, toggleVisibility } = useFinancialVisibility();
  const { events: allEvents } = useEvents();
  const crewStats = useMemo(() => {
    const valid = (allEvents || []).filter((e) => isDoneEvent(e));
    const cities = new Set(valid.map((e) => searchNormalize(e.location_city || '')).filter(Boolean));
    return { shows: valid.length, cities: cities.size };
  }, [allEvents]);
  const categoryId = profile?.category || 'lighting';

  const [form, setForm] = useState(() => profileToForm(profile));
  // Outras funções com cachê diferente (ideia #109): { categoria: 'valor digitado' }
  const [rates, setRates] = useState(() => ratesListToMap(profile?.role_rates));

  const config = getCategoryConfig(form.category || categoryId);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  // null = ainda conferindo; o botão Sair só libera depois da conferência (não perder alteração offline).
  const [pendingOffline, setPendingOffline] = useState(null);
  const [showDeleteAccount, setShowDeleteAccount] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [pixForm, setPixForm] = useState(() => settingsToPix(null));
  // Lote 3: seções recolhíveis (lembra o que o usuário deixou aberto neste aparelho).
  const [abertas, setAbertas] = useState(loadAbertas);
  const alternar = (id) => setAbertas((a) => { const n = { ...a, [id]: !a[id] }; try { localStorage.setItem(ABERTAS_KEY, JSON.stringify(n)); } catch { /* sem storage */ } return n; });
  const owner = isAppOwner(user, profile);
  const { newCount: ownerNewFeedbacks } = useOwnerFeedbacks(owner);

  // Perfil recarregado (foto, avisos, outra aba): atualiza só o que o usuário NÃO mexeu.
  // Antes cada recarga apagava o que estava sendo digitado (mesmo bug da baixa, 10/11).
  const baseForm = useRef(null);
  const baseRates = useRef(null);
  const basePix = useRef(null);
  useEffect(() => {
    if (!profile) return;
    const nextForm = profileToForm(profile);
    const nextRates = ratesListToMap(profile.role_rates);
    const prevForm = baseForm.current;
    const prevRates = baseRates.current;
    baseForm.current = nextForm;
    baseRates.current = nextRates;
    setForm((cur) => mergeFresh(cur, prevForm, nextForm));
    setRates((cur) => (prevRates && JSON.stringify(cur) !== JSON.stringify(prevRates) ? cur : nextRates));
  }, [profile]);

  useEffect(() => {
    if (!userSettings) return;
    const next = settingsToPix(userSettings);
    const prev = basePix.current;
    basePix.current = next;
    setPixForm((cur) => mergeFresh(cur, prev, next));
  }, [userSettings]);

  // A barra de salvar só aparece quando algo mudou em relação ao que está gravado
  const isDirty = useMemo(
    () => !sameFields(form, profileToForm(profile)) || !sameFields(pixForm, settingsToPix(userSettings))
      || JSON.stringify(ratesMapToList(rates, form.category)) !== JSON.stringify(normalizeRoleRates(profile?.role_rates, form.category)),
    [form, pixForm, rates, profile, userSettings]
  );

  const handleExportData = async () => {
    setExporting(true);
    try {
      const result = await createBackup({});
      if (result?.data?.success) {
        appToast.success('Dados exportados!', { description: 'Cadastros exportados. Arquivos anexados e restauração não estão incluídos.' });
      } else {
        appToast.error('Erro ao exportar', { description: result?.data?.error || 'Tente novamente.' });
      }
    } catch (err) {
      appToast.error('Erro ao exportar', { description: err.message });
    } finally {
      setExporting(false);
    }
  };

  // Um botao Salvar so (missao 196d6): grava perfil e PIX/PDF. Se uma parte falhar, avisa qual
  // e mantem o que foi digitado na tela para tentar de novo.
  const handleSave = async () => {
    const problemas = profileSaveProblems(form);
    if (problemas.length) {
      appToast.error('Confira antes de salvar', { description: problemas.join(' ') });
      return;
    }
    setSaving(true);
    let perfilOk = false;
    // O que vai ser gravado vira a nova base: quando o perfil recarregar, os campos iguais ao
    // enviado recebem o valor do servidor; o que for digitado durante o envio continua.
    const antes = { form: baseForm.current, rates: baseRates.current, pix: basePix.current };
    baseForm.current = form;
    baseRates.current = rates;
    basePix.current = pixForm;
    try {
      await updateProfile({
        ...form,
        years_experience: form.years_experience !== '' ? Number(form.years_experience) : null,
        // Aceita 850,50 / 1.200 (antes o campo numérico do iPhone podia zerar com vírgula).
        daily_rate: Number.isFinite(parseBRL(form.daily_rate)) ? parseBRL(form.daily_rate) : null,
        monthly_goal_revenue: Number.isFinite(parseBRL(form.monthly_goal_revenue)) ? parseBRL(form.monthly_goal_revenue) : null,
        monthly_goal_events: form.monthly_goal_events !== '' ? Number(form.monthly_goal_events) : null,
        role_rates: ratesMapToList(rates, form.category),
      });
      perfilOk = true;
      const temPix = pixForm.pix_key.trim() || pixForm.cpf_cnpj.trim() || pixForm.report_subtitle.trim()
        || userSettings?.pix_key || userSettings?.cpf_cnpj || userSettings?.report_subtitle;
      if (temPix) {
        const r = await upsertSettings({
          pix_key: pixForm.pix_key.trim(),
          pix_key_type: resolvePixKeyType(pixForm.pix_key, pixForm.pix_key_type) || pixForm.pix_key_type || null,
          cpf_cnpj: pixForm.cpf_cnpj.trim() || null,
          report_subtitle: pixForm.report_subtitle.trim() || null,
        });
        if (r?._somenteNoAparelho) {
          appToast.warning('Perfil salvo. PIX salvo so neste aparelho.', {
            description: 'O servidor nao recebeu o PIX. Tente de novo mais tarde.',
          });
          return;
        }
      }
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (err) {
      console.error('Erro ao salvar:', err);
      if (!perfilOk) { baseForm.current = antes.form; baseRates.current = antes.rates; }
      basePix.current = antes.pix;
      appToast.error(perfilOk ? 'Perfil salvo, mas o PIX nao foi salvo.' : 'Erro ao salvar perfil.', { description: err?.message });
    } finally {
      setSaving(false);
    }
  };

  const handlePhotoRemove = async () => {
    try {
      await updateProfile({ avatar_url: null });
      appToast.success('Foto removida.');
    } catch (err) {
      appToast.error('Não deu para remover a foto', { description: err.message });
    }
  };

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    try {
      const newer = await hasNewerBuild();
      if (newer) {
        appToast.info('Versão nova encontrada. Atualizando…');
        await hardRefresh();
        return;
      }
      appToast.success('Você já está na versão mais recente.');
    } catch {
      appToast.error('Não deu para procurar atualização agora.', { description: 'Confira a internet e tente de novo.' });
    }
    setCheckingUpdate(false);
  };

  // Ao abrir "Tem certeza que quer sair?", confere se há alteração feita sem internet ainda não enviada.
  useEffect(() => {
    if (!showLogoutConfirm) return undefined;
    let alive = true;
    setPendingOffline(null);
    pendingOfflineChanges(user?.id).then((n) => { if (alive) setPendingOffline(n); });
    return () => { alive = false; };
  }, [showLogoutConfirm, user?.id]);

  // Sair funciona mesmo sem internet (antes travava se o servidor não respondesse).
  // Ao sair, apaga deste aparelho os dados guardados para uso offline (celular compartilhado).
  const handleLogout = async () => {
    if (pendingOffline === null) return;
    const userId = user?.id;
    try {
      await signOut();
    } catch {
      // Sem resposta do servidor: encerra a sessão só neste aparelho.
      await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    }
    await clearDeviceData(userId);
    hardNavigate('/login');
  };

  // Conta já apagada no servidor: só limpa a sessão local e volta ao login
  const handleAccountDeleted = async () => {
    const userId = user?.id;
    await signOut().catch(() => supabase.auth.signOut({ scope: 'local' }).catch(() => {}));
    await clearDeviceData(userId);
    hardNavigate('/login');
  };

  if (!profile) return <ProfileSkeleton />;

  const displayName = profile?.name || user?.email?.split('@')[0] || '';
  const sinceYear = (profile?.created_at || user?.created_at || '').slice(0, 4);
  const place = [form.city, form.state].filter(Boolean).join(', ');
  const fieldCls = 'w-full h-12 bg-[#0a0a0a] border border-[#333333] rounded-[12px] pl-10 pr-4 text-base font-semibold text-white placeholder:font-normal placeholder:text-[#888888] focus:outline-none focus:border-[#ffd400] transition-colors';
  const labelCls = 'block font-tag text-[10px] tracking-[1px] uppercase text-[#a8a8a8] mb-1.5';
  const rowCls = 'w-full flex items-center justify-between gap-3 h-14 px-4 rounded-[12px] bg-[#0a0a0a] border border-[#222222] transition-colors hover:border-[#444444] min-w-0';

  return (
    <div className="relative min-h-full overflow-x-clip bg-[#0a0a0a] text-white pb-28">
      <PullToRefreshIndicator pullDistance={pullDistance} isRefreshing={isRefreshing} threshold={threshold} primaryHex="#ffd400" />

      <div className="px-4 pt-3 max-w-2xl xl:max-w-6xl mx-auto space-y-3 w-full min-w-0">
        {/* Cabecalho */}
        <div className="flex items-center justify-between">
          <h1 className="font-poster text-[40px] leading-none uppercase tracking-wide">Perfil</h1>
          <Link
            to="/help"
            aria-label="Ajuda do app"
            className="h-10 w-10 rounded-full bg-[#1a1a1a] border border-[#333333] flex items-center justify-center font-poster text-[18px]"
          >
            ?
          </Link>
        </div>

        {/* Crew pass (credencial amarela) */}
        <section className="relative rounded-[18px] bg-[#ffd400] text-[#0a0a0a] p-4 pt-6 overflow-hidden">
          <span className="absolute top-2 left-1/2 -translate-x-1/2 w-14 h-1.5 rounded-full bg-[#0a0a0a]" aria-hidden />
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setPhotoOpen(true)}
              aria-label="Trocar foto de perfil"
              className="relative w-16 h-16 rounded-[14px] bg-[#0a0a0a] text-[#ffd400] overflow-hidden flex items-center justify-center shrink-0 font-poster text-[32px]"
            >
              {profile?.avatar_url ? (
                <img src={profile.avatar_url} alt="Foto de perfil" className="w-full h-full object-cover" />
              ) : (
                displayName.charAt(0).toUpperCase() || '?'
              )}
              <span className="absolute bottom-0 right-0 w-5 h-5 rounded-tl-[8px] bg-[#ffd400] flex items-center justify-center">
                <Camera className="w-3 h-3" />
              </span>
            </button>
            <div className="min-w-0">
              <div className="font-tag text-[10px] tracking-[1px] font-bold">CREW PASS{sinceYear ? ` · DESDE ${sinceYear}` : ''}</div>
              <div className="font-poster text-[30px] leading-none uppercase truncate" title={displayName}>{displayName}</div>
              <div className="text-[13px] font-bold truncate">{config.label}{place ? ` · ${place}` : ''}</div>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-1.5 mt-3">
            {[
              { value: crewStats.shows, label: 'SHOWS' },
              { value: crewStats.cities, label: 'CIDADES' },
              { value: form.years_experience || '—', label: 'ANOS NA ESTRADA' },
            ].map(({ value, label }) => (
              <div key={label} className="rounded-[10px] bg-[#0a0a0a]/10 px-2.5 py-2">
                <div className="font-poster text-[22px] leading-none">{value}</div>
                <div className="font-tag text-[9px] font-bold mt-1 leading-tight">{label}</div>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => { setAbertas((a) => ({ ...a, dados: true })); setTimeout(() => document.getElementById('perfil-dados')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60); }}
            className="w-full h-11 mt-3 rounded-full bg-[#0a0a0a] text-white text-sm font-extrabold active:scale-[0.98]"
          >
            Editar perfil e foto
          </button>
          <p className="font-tag text-[10px] mt-2 truncate opacity-70">{user?.email}</p>
        </section>

        <PushNotificationSettings variant="banner" />

        {/* Funcao e cache padrao */}
        <section className="rounded-2xl bg-[#161616] border border-[#222222] p-4 space-y-3">
          <h2 className="font-tag text-[11px] tracking-[2px] text-[#a8a8a8] uppercase">Minhas funções e cachês</h2>
          <div className={labelCls}>Função principal</div>
          <div className="grid grid-cols-2 gap-1.5">
            {Object.values(CATEGORIES).map((cat) => {
              const active = form.category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setForm((f) => ({ ...f, category: cat.id }))}
                  className={`h-11 flex items-center gap-2 px-3 rounded-[12px] border text-[13px] font-extrabold transition-colors min-w-0 ${
                    active ? 'bg-white border-white text-[#0a0a0a]' : 'bg-[#0a0a0a] border-[#2a2a2a] text-[#c8c8c8]'
                  }`}
                >
                  <span className="w-1.5 h-5 rounded-full shrink-0" style={{ background: cat.primaryHex }} />
                  <span className="truncate">{cat.label}</span>
                </button>
              );
            })}
          </div>
          <div>
            <label htmlFor="goals-daily_rate" className={labelCls}>Cachê da função principal por diária (R$)</label>
            <div className="relative">
              <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#888888]" />
              <input
                id="goals-daily_rate"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={form.daily_rate}
                onChange={(e) => setForm((f) => ({ ...f, daily_rate: e.target.value }))}
                placeholder="800"
                className={fieldCls}
              />
            </div>
            <p className="text-[11px] text-[#888888] mt-1">Já vem preenchido quando você cria um trabalho novo.</p>
          </div>
          <div data-testid="outras-funcoes">
            <div className={labelCls}>Outras funções (cachê diferente)</div>
            {Object.keys(rates).filter((id) => id !== form.category).length > 0 && (
              <div className="space-y-2 mb-2">
                {Object.keys(rates).filter((id) => id !== form.category).map((id) => (
                  <div key={id} className="flex items-center gap-2">
                    <span className="flex-1 min-w-0 truncate text-[13px] font-extrabold text-white">{CATEGORIES[id]?.label || id}</span>
                    <div className="relative w-36 shrink-0">
                      <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#888888]" />
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label={`Cachê de ${CATEGORIES[id]?.label || id}`}
                        value={rates[id]}
                        onChange={(e) => setRates((r) => ({ ...r, [id]: e.target.value }))}
                        placeholder="950"
                        className={fieldCls}
                      />
                    </div>
                    <button
                      type="button"
                      aria-label={`Tirar ${CATEGORIES[id]?.label || id}`}
                      onClick={() => setRates((r) => { const next = { ...r }; delete next[id]; return next; })}
                      className="w-9 h-9 shrink-0 rounded-full border border-[#333333] text-[#a8a8a8] flex items-center justify-center"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="flex flex-wrap gap-1.5">
              {Object.values(CATEGORIES).filter((cat) => cat.id !== form.category && !(cat.id in rates)).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setRates((r) => ({ ...r, [cat.id]: '' }))}
                  className="h-11 px-3.5 rounded-full bg-transparent border border-dashed border-[#444444] text-xs font-bold text-[#c8c8c8]"
                >
                  + {cat.label}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-[#888888] mt-1">No Novo trabalho você escolhe a função e o cachê dela já vem preenchido.</p>
          </div>
          {profile?.specialties?.length > 0 && (
            <div>
              <div className={labelCls}>Especialidades</div>
              <div className="flex flex-wrap gap-1.5">
                {profile.specialties.map((spec) => (
                  <span key={spec} className="h-8 px-3 rounded-full bg-[#0a0a0a] border border-[#333333] text-xs font-bold text-white flex items-center">
                    {spec}
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Como registra o trabalho (ideia #107) */}
        <Fold id="registro" title="Como você registra o trabalho" summary={(WORK_LOG_MODES.find((m) => m.id === form.work_log_mode) || WORK_LOG_MODES[0]).label} open={abertas.registro} onToggle={alternar}>
          <div className="grid grid-cols-1 gap-2">
            {WORK_LOG_MODES.map((m) => {
              const active = form.work_log_mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setForm((f) => ({ ...f, work_log_mode: m.id }))}
                  className={`text-left rounded-[14px] border px-3.5 py-3 transition-colors ${
                    active ? 'bg-white border-white text-[#0a0a0a]' : 'bg-[#0a0a0a] border-[#2a2a2a] text-white'
                  }`}
                >
                  <span className="block text-[14px] font-extrabold">{m.label}</span>
                  <span className={`block text-[12px] mt-0.5 ${active ? 'text-[#333333]' : 'text-[#888888]'}`}>{m.hint}</span>
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-[#888888]">Vale para todos os trabalhos; dá para mudar só um no Novo trabalho › Mais detalhes.</p>
        </Fold>

        {/* Meu kit de equipamento (ideia #113) */}
        <KitEditor
          kit={userSettings?.equipment_kit}
          onSave={async (kit) => {
            const r = await upsertSettings({ equipment_kit: kit });
            if (r?._somenteNoAparelho) throw new Error('Salvo só neste aparelho; tente de novo com internet.');
          }}
        />

        {/* Dados pessoais */}
        <Fold id="dados" sectionId="perfil-dados" title="Meus dados" summary={[form.name, form.city].filter(Boolean).join(' · ') || 'Nome, telefone e cidade'} open={abertas.dados} onToggle={alternar}>
          {[
            { key: 'name', label: 'Nome completo', icon: User, placeholder: 'Seu nome' },
            { key: 'phone', label: 'Telefone / WhatsApp', icon: Phone, placeholder: '(11) 99999-9999', type: 'tel' },
            { key: 'city', label: 'Cidade', icon: MapPin, placeholder: 'São Paulo' },
            { key: 'state', label: 'Estado', icon: MapPin, placeholder: 'SP' },
            { key: 'years_experience', label: 'Anos na estrada', icon: Calendar, placeholder: '5', type: 'number' },
          ].map(({ key, label, icon: Icon, placeholder, type = 'text' }) => (
            <div key={key}>
              <label htmlFor={`profile-${key}`} className={labelCls}>{label}</label>
              <div className="relative">
                <Icon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#888888]" />
                <input
                  id={`profile-${key}`}
                  type={type}
                  value={form[key]}
                  onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
                  placeholder={placeholder}
                  className={fieldCls}
                />
              </div>
            </div>
          ))}
          <div>
            <label htmlFor="profile-email" className={labelCls}>Email (conta)</label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#888888]" />
              <input id="profile-email" value={user?.email || ''} disabled className={`${fieldCls} text-[#888888] cursor-not-allowed`} />
            </div>
          </div>
        </Fold>

        {/* Recebimento e fechamento (PIX + PDF) */}
        <Fold id="pix" title="Recebimento e fechamento" summary={pixForm.pix_key ? `PIX cadastrado${pixForm.pix_key_type ? ` (${pixForm.pix_key_type})` : ''}` : 'PIX não cadastrado'} open={abertas.pix} onToggle={alternar}>
          <div>
            <p className="text-xs text-[#888888] mt-1">Vai na cobrança pelo WhatsApp, no PIX copia e cola e no PDF de fechamento.</p>
          </div>
          <div>
            <label htmlFor="pix-key-type" className={labelCls}>Tipo de chave PIX</label>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Tipo de chave PIX">
              {PIX_TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={pixForm.pix_key_type === t}
                  onClick={() => setPixForm((f) => ({ ...f, pix_key_type: t }))}
                  className={`h-9 px-3.5 rounded-full border text-xs font-extrabold ${
                    pixForm.pix_key_type === t ? 'bg-white border-white text-[#0a0a0a]' : 'border-[#333333] text-[#c8c8c8]'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <select
              id="pix-key-type"
              value={pixForm.pix_key_type}
              onChange={(e) => setPixForm((f) => ({ ...f, pix_key_type: e.target.value }))}
              className="sr-only"
              tabIndex={-1}
            >
              {PIX_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="pix-key" className={labelCls}>Chave PIX</label>
            <div className="relative">
              <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#888888]" />
              <input
                id="pix-key"
                type="text"
                value={pixForm.pix_key}
                onChange={(e) => {
                  const v = e.target.value;
                  const detected = detectPixKeyType(v);
                  setPixForm((f) => ({ ...f, pix_key: v, pix_key_type: detected || f.pix_key_type }));
                }}
                placeholder="Celular, CPF, CNPJ, e-mail ou chave aleatória"
                className={fieldCls}
              />
            </div>
            {pixKeyWarning(pixForm.pix_key, pixForm.pix_key_type) ? (
              <p className="text-[11px] text-[#ffd400] mt-1" data-testid="pix-key-warning">
                {pixKeyWarning(pixForm.pix_key, pixForm.pix_key_type)}
              </p>
            ) : pixForm.pix_key.trim() && pixForm.pix_key_type ? (
              <p className="text-[11px] text-[#888888] mt-1">Tipo reconhecido: {pixForm.pix_key_type}.</p>
            ) : null}
          </div>
          <div>
            <label htmlFor="profile-cpf-cnpj" className={labelCls}>CPF ou CNPJ (MEI)</label>
            <div className="relative">
              <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#888888]" />
              <input
                id="profile-cpf-cnpj"
                type="text"
                value={pixForm.cpf_cnpj}
                onChange={(e) => setPixForm((f) => ({ ...f, cpf_cnpj: e.target.value }))}
                placeholder="00.000.000/0001-00 ou 000.000.000-00"
                className={fieldCls}
              />
            </div>
            {cpfCnpjWarning(pixForm.cpf_cnpj) && (
              <p className="text-[11px] text-[#ffd400] mt-1" data-testid="cpf-cnpj-warning">{cpfCnpjWarning(pixForm.cpf_cnpj)}</p>
            )}
          </div>
          <div>
            <label htmlFor="profile-report-subtitle" className={labelCls}>Subtítulo no PDF (opcional)</label>
            <input
              id="profile-report-subtitle"
              type="text"
              value={pixForm.report_subtitle}
              onChange={(e) => setPixForm((f) => ({ ...f, report_subtitle: e.target.value }))}
              placeholder="Ex: Engenharia de Áudio & RF · MEI"
              className={`${fieldCls} pl-4`}
            />
          </div>
        </Fold>

        {/* Meta do mes */}
        <Fold id="meta" title="Minha meta do mês" summary={`${form.monthly_goal_events || '—'} diárias · R$ ${(parseBRL(form.monthly_goal_revenue || 0) || 0).toLocaleString('pt-BR')}`} open={abertas.meta} onToggle={alternar}>
          <div className="grid grid-cols-2 gap-2">
            {[
              { key: 'monthly_goal_events', label: 'Diárias', placeholder: '12', icon: Calendar },
              { key: 'monthly_goal_revenue', label: 'Faturamento (R$)', placeholder: '5000', icon: Target },
            ].map(({ key, label, placeholder, icon: Icon }) => (
              <div key={key}>
                <label htmlFor={`goals-${key}`} className={labelCls}>{label}</label>
                <div className="relative">
                  <Icon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#888888]" />
                  <input
                    id={`goals-${key}`}
                    type={key === 'monthly_goal_revenue' ? 'text' : 'number'}
                    inputMode={key === 'monthly_goal_revenue' ? 'decimal' : 'numeric'}
                    min="0"
                    value={form[key]}
                    onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
                    placeholder={placeholder}
                    className={fieldCls}
                  />
                </div>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-[#888888]">Diária = dia trabalhado (dois clientes no mesmo dia contam um).</p>
        </Fold>

        {/* Salvar unico (dados, funcao, metas e PIX): barra presa em cima do menu, so com alteracao.
            Fica no body para o "fixed" nao depender das animacoes da pagina. */}
        {(isDirty || saving || saved) && createPortal(
          <div
            role="region"
            aria-label="Salvar alterações do perfil"
            className="fixed left-0 right-0 z-20 bg-[#0a0a0a] border-t border-[#222222]"
            style={{ bottom: 'calc(60px + env(safe-area-inset-bottom, 0px))' }}
          >
            <div className="max-w-2xl mx-auto px-4 py-2.5 flex items-center gap-3">
              <p className="flex-1 min-w-0 text-xs text-[#a8a8a8]">
                {saved ? 'Tudo salvo.' : 'Alterações não salvas'}
              </p>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving || (!isDirty && saved)}
                className={`h-11 px-6 rounded-full font-poster text-[18px] tracking-[2px] flex items-center justify-center gap-2 shrink-0 active:scale-[0.98] disabled:opacity-80 ${
                  saved ? 'bg-white text-[#0a0a0a]' : 'bg-[#ffd400] text-[#0a0a0a]'
                }`}
              >
                {saving ? (
                  <><Loader2 className="w-5 h-5 animate-spin" /> SALVANDO</>
                ) : saved ? (
                  <><CheckCircle className="w-5 h-5" /> SALVO</>
                ) : (
                  <><Save className="w-5 h-5" /> SALVAR ALTERAÇÕES</>
                )}
              </button>
            </div>
          </div>,
          document.body,
        )}

        {/* Avisos e Google Agenda (componentes proprios) */}
        <EventTemplatesManager primaryHex="#ffd400" />

        <PushNotificationSettings />
        <GoogleCalendarSync />

        {/* Ajuda e suporte */}
        <section className="rounded-2xl bg-[#161616] border border-[#222222] p-4 space-y-2">
          <h2 className="font-tag text-[11px] tracking-[2px] text-[#a8a8a8] uppercase pb-1">Ajuda e suporte</h2>
          <Link to="/help" className={rowCls}>
            <span className="flex items-center gap-3 min-w-0">
              <BookOpen className="w-5 h-5 shrink-0 text-[#ffd400]" />
              <span className="text-sm font-bold text-white">Abrir manual do app</span>
            </span>
            <ChevronRight className="w-4 h-4 text-[#888888] shrink-0" />
          </Link>
          <button
            type="button"
            onClick={() => {
              hardNavigate('/');
              window.setTimeout(() => requestAppTour(), 400);
            }}
            className={rowCls}
          >
            <span className="flex items-center gap-3 min-w-0">
              <Compass className="w-5 h-5 shrink-0 text-[#a8a8a8]" />
              <span className="text-sm font-bold text-white">Rever tour do app</span>
            </span>
            <ChevronRight className="w-4 h-4 text-[#888888] shrink-0" />
          </button>
          <button type="button" onClick={() => setFeedbackOpen(true)} className={rowCls}>
            <span className="flex items-center gap-3 min-w-0">
              <MessageCircle className="w-5 h-5 shrink-0 text-[#ffd400]" />
              <span className="text-sm font-bold text-white">Enviar feedback</span>
            </span>
            <ChevronRight className="w-4 h-4 text-[#888888] shrink-0" />
          </button>
          {owner && (
            <Link to="/admin/feedbacks" className={rowCls}>
              <span className="flex items-center gap-3 min-w-0">
                <Inbox className="w-5 h-5 shrink-0 text-[#ffd400]" />
                <span className="text-sm font-bold text-white">Inbox de feedback</span>
              </span>
              <span className="flex items-center gap-2 shrink-0">
                {ownerNewFeedbacks > 0 && (
                  <span className="font-tag text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#ff2e88] text-[#0a0a0a]">
                    {ownerNewFeedbacks} novo{ownerNewFeedbacks !== 1 ? 's' : ''}
                  </span>
                )}
                <ChevronRight className="w-4 h-4 text-[#888888]" />
              </span>
            </Link>
          )}
          {owner && (
            <Link to="/admin/empresas" className={rowCls}>
              <span className="flex items-center gap-3 min-w-0">
                <Building2 className="w-5 h-5 shrink-0 text-[#ffd400]" />
                <span className="text-sm font-bold text-white">Catálogo de empresas</span>
              </span>
              <ChevronRight className="w-4 h-4 text-[#888888] shrink-0" />
            </Link>
          )}
        </section>

        {/* Conta */}
        <section className="rounded-2xl bg-[#161616] border border-[#222222] p-4 space-y-2">
          <h2 className="font-tag text-[11px] tracking-[2px] text-[#a8a8a8] uppercase pb-1">Conta</h2>
          <button type="button" onClick={toggleVisibility} className={rowCls} aria-pressed={isVisible}>
            <span className="flex items-center gap-3 min-w-0 text-left">
              {isVisible ? <Eye className="w-5 h-5 shrink-0 text-[#ffd400]" /> : <EyeOff className="w-5 h-5 text-[#888888] shrink-0" />}
              <span className="min-w-0">
                <span className="block text-sm font-bold text-white">Mostrar valores</span>
                <span className="block text-[11px] text-[#888888]">{isVisible ? 'Valores visíveis em todo o app' : 'Valores escondidos (modo privado)'}</span>
              </span>
            </span>
            <span className={`w-11 h-6 rounded-full p-0.5 shrink-0 transition-colors ${isVisible ? 'bg-[#ffd400]' : 'bg-[#333333]'}`}>
              <span className={`block w-5 h-5 rounded-full bg-[#0a0a0a] transition-transform ${isVisible ? 'translate-x-5' : 'translate-x-0'}`} />
            </span>
          </button>
          <Link to="/privacidade" className={rowCls}>
            <span className="text-sm font-bold text-white">Privacidade e termos</span>
            <ChevronRight className="w-4 h-4 text-[#888888] shrink-0" />
          </Link>
          <button type="button" onClick={handleExportData} disabled={exporting} aria-label={exporting ? 'Exportando...' : 'Baixar meus dados'} aria-describedby="export-scope" className={`${rowCls} disabled:opacity-50`}>
            <span className="min-w-0 text-left">
              <span className="block text-sm font-bold text-white">{exporting ? 'Exportando...' : 'Baixar meus dados'}</span>
              <span id="export-scope" className="block text-[11px] text-[#888888]">Eventos, diárias, clientes, despesas e configurações. Sem arquivos anexados ou restauração.</span>
            </span>
            {exporting ? <Loader2 className="w-4 h-4 animate-spin text-[#a8a8a8]" /> : <Download className="w-4 h-4 text-[#888888] shrink-0" />}
          </button>
          {showLogoutConfirm ? (
            <div className="rounded-[12px] bg-[#0a0a0a] border border-[#ff2e88]/40 p-3 space-y-2.5">
              <p className="text-sm font-bold text-white text-center">Tem certeza que quer sair?</p>
              {pendingOffline > 0 ? (
                <p role="alert" className="text-xs text-[#ff2e88] text-center">
                  {pendingOffline === 1
                    ? '1 alteração feita sem internet ainda não foi enviada. Se sair agora, ela se perde.'
                    : `${pendingOffline} alterações feitas sem internet ainda não foram enviadas. Se sair agora, elas se perdem.`}
                  {' '}Conecte à internet e espere enviar.
                </p>
              ) : (
                <p className="text-xs text-[#a8a8a8] text-center">Os dados guardados neste celular para usar sem internet serão apagados.</p>
              )}
              <div className="flex gap-2">
                <button type="button" onClick={() => setShowLogoutConfirm(false)} className="flex-1 h-11 rounded-full border border-[#444444] text-white text-sm font-extrabold">
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={pendingOffline === null}
                  className="flex-1 h-11 rounded-full bg-[#ff2e88] text-[#0a0a0a] text-sm font-extrabold disabled:opacity-60"
                >
                  {pendingOffline === null ? 'Conferindo…' : pendingOffline > 0 ? 'Sair mesmo assim' : 'Sair'}
                </button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setShowLogoutConfirm(true)} className={rowCls}>
              <span className="flex items-center gap-3">
                <LogOut className="w-5 h-5 text-[#ff2e88]" />
                <span className="text-sm font-bold text-[#ff2e88]">Sair da conta</span>
              </span>
            </button>
          )}
          <button type="button" onClick={() => setShowDeleteAccount(true)} className={rowCls}>
            <span className="flex items-center gap-3">
              <Trash2 className="w-5 h-5 text-[#ff2e88]" />
              <span className="text-sm font-bold text-[#ff2e88]">Excluir minha conta</span>
            </span>
            <ChevronRight className="w-4 h-4 text-[#888888] shrink-0" />
          </button>
        </section>

        <DeleteAccountDialog open={showDeleteAccount} onOpenChange={setShowDeleteAccount} onDeleted={handleAccountDeleted} />

        <InstallPwaCard primaryHex="#ffd400" />

        <div className="text-center pb-2 space-y-1.5">
          <p className="text-[#888888] text-xs font-tag">Backstage Pro · versão {runningBuildId()?.slice(0, 8) || 'dev'}</p>
          <button
            type="button"
            onClick={handleCheckUpdate}
            disabled={checkingUpdate}
            className="text-xs font-bold text-[#ffd400] underline underline-offset-2 disabled:opacity-60"
          >
            {checkingUpdate ? 'Verificando…' : 'Verificar atualização'}
          </button>
        </div>

        <ProfilePhotoPicker
          open={photoOpen}
          onOpenChange={setPhotoOpen}
          hasPhoto={Boolean(profile?.avatar_url)}
          onUploaded={(url) => updateProfile({ avatar_url: url })}
          onRemove={handlePhotoRemove}
        />
      </div>

      <FeedbackModal
        open={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
        primaryHex="#ffd400"
      />
    </div>
  );
}
