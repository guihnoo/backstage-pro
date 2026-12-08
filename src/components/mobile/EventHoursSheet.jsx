import { useState, useEffect, useRef } from 'react';
import { m as motion, AnimatePresence } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { uploadUserFile } from '@/lib/uploadFile';
// Fila offline: no local do show o sinal costuma faltar.
import { useDailyWork } from '@/lib/offline/useOfflineDailyWork';
import { useAuth } from '@/lib/authContext';
import { resolveWorkLogMode } from '@/lib/workLogMode';
import PontoFields from '@/components/hours/PontoFields';
import { X, Clock, Camera, Loader2, AlertCircle, Save, Zap, Calendar as CalendarIcon, Trash2 } from 'lucide-react';
import appToast from '@/lib/appToast';
import ConfirmDialog from '@/components/layout/ConfirmDialog';

import { normalizeDateString, formatDisplayDate } from '../utils/dateUtils';
import { useAppScrollLock } from '@/lib/useAppScrollLock';
import { useCategoryTheme } from '@/lib/useCategoryTheme';
import { useFinancialVisibility } from '@/components/context/FinancialVisibilityContext';
import EventHeading from '@/components/events/EventHeading';
import { computeWorkDay, addMinutesToClock, isSameEntryExit, REGIME_POR_DIA_ATIVO, defaultDayChoice } from '@/lib/workDay';
import DayChoicePicker from '@/components/hours/DayChoicePicker';
import { formatHours } from '@/lib/money';
import PrivateImage from '@/components/shared/PrivateImage';

export default function EventHoursSheet({ 
  isOpen, 
  onClose, 
  event,
  client,
  initialDate,
  existingWork,
  onSave 
}) {
  const { create, update, delete: deleteWork } = useDailyWork();
  const { profile } = useAuth();
  // Modo "só entrada e saída" (Perfil ou o próprio trabalho); dá para abrir a ficha completa só desta vez.
  const [fichaCompleta, setFichaCompleta] = useState(false);
  const isPonto = resolveWorkLogMode(event, profile) === 'ponto' && !fichaCompleta;
  const { primaryHex } = useCategoryTheme();
  const { formatCurrency, isVisible } = useFinancialVisibility();
  useAppScrollLock(isOpen);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const [formData, setFormData] = useState({
    date: '',
    entry_time: '',
    exit_time: '',
    notes: '',
    photo_url: '',
    next_day: false
  });
  
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const photoInputRef = useRef(null);

  const initialDateKey = initialDate ? normalizeDateString(initialDate) : '';
  // CRÍTICO: Inicializar formulário corretamente
  useEffect(() => {
    if (isOpen) {
      setFichaCompleta(false);
      let dateToUse;

      if (existingWork?.id) {
        const savedDay = existingWork.work_date || existingWork.date;
        dateToUse = savedDay ? normalizeDateString(savedDay) : normalizeDateString(new Date());
        setFormData({
          date: dateToUse,
          entry_time: existingWork.entry_time || '',
          exit_time: existingWork.exit_time || '',
          notes: existingWork.notes || '',
          photo_url: existingWork.photo_url || '',
          next_day: isSameEntryExit(existingWork.entry_time, existingWork.exit_time)
            && Number(existingWork.total_hours) >= 24,
          ...(() => {
            const choice = defaultDayChoice(event, existingWork);
            return { regime: choice.regime, hora_extra: choice.horaExtra };
          })()
        });
      } else {
        // NOVO registro
        if (initialDate) {
          dateToUse = normalizeDateString(initialDate);
        } else if (event?.start_date) {
          dateToUse = normalizeDateString(event.start_date);
        } else {
          dateToUse = normalizeDateString(new Date());
        }
        
        setFormData({
          date: dateToUse,
          entry_time: event?.start_time || '',
          exit_time: event?.end_time || '',
          notes: '',
          photo_url: '',
          next_day: false,
          ...(() => {
            const choice = defaultDayChoice(event);
            return { regime: choice.regime, hora_extra: choice.horaExtra };
          })()
        });
      }
      
      setErrors({});
      setTouched({});
    }
    // Depende do DIA e dos IDs: a Agenda passa `new Date()` novo a cada render e isso
    // apagava o horário digitado sempre que a tela atualizava os dados (07/11).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existingWork?.id, initialDateKey, event?.id, isOpen]);

  // Regra única de horas e cachê (src/lib/workDay.js)
  // Evento sem cachê preenchido usa o cachê padrão do cliente (auditoria 1C).
  const eventForCalc = event && !(Number(event.daily_cache_value) > 0) && Number(client?.default_daily_cache) > 0
    ? { ...event, daily_cache_value: Number(client.default_daily_cache) }
    : event;
  const computeDay = () => computeWorkDay({
    event: eventForCalc,
    entry: formData.entry_time,
    exit: formData.exit_time,
    nextDay: formData.next_day,
    // Lote 2: a escolha do dia (½ / 1 / 2 e hora extra) só vale com a migration 035 aplicada.
    ...(REGIME_POR_DIA_ATIVO ? { regime: formData.regime, horaExtra: formData.hora_extra } : {}),
  });

  const validateField = (name, value) => {
    const newErrors = { ...errors };
    switch (name) {
      case 'date':
        if (!value) newErrors.date = 'Data é obrigatória';
        else delete newErrors.date;
        break;
      case 'entry_time':
        if (!value) newErrors.entry_time = 'Horário de entrada é obrigatório';
        else delete newErrors.entry_time;
        break;
      case 'exit_time':
        if (!value) newErrors.exit_time = 'Horário de saída é obrigatório';
        else delete newErrors.exit_time;
        break;
      default:
        break;
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleChange = (name, value) => {
    setFormData(prev => ({ ...prev, [name]: value }));
    if (touched[name]) {
      validateField(name, value);
    }
  };

  const handleBlur = (name) => {
    setTouched(prev => ({ ...prev, [name]: true }));
    validateField(name, formData[name]);
  };

  const handlePhotoUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      appToast.error('Por favor, selecione apenas arquivos de imagem.');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      appToast.error('Arquivo muito grande. Máximo 5MB.');
      return;
    }

    setUploading(true);
    try {
      const { file_url } = await uploadUserFile(file, { folder: 'work-photos' });
      setFormData(prev => ({ ...prev, photo_url: file_url }));
      appToast.success('Foto enviada!');
    } catch (error) {
      console.error('Erro no upload:', error);
      appToast.error('Erro ao fazer upload da foto.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const allTouched = { date: true, entry_time: true, exit_time: true };
    setTouched(allTouched);

    if (!validateField('date', formData.date) || 
        !validateField('entry_time', formData.entry_time) || 
        !validateField('exit_time', formData.exit_time)) {
      appToast.error('Por favor, corrija os erros');
      return;
    }

    if (!event) {
      appToast.error('Nenhum evento selecionado');
      return;
    }

    const firstDay = normalizeDateString(event.start_date || event.event_date || formData.date);
    const lastDay = normalizeDateString(event.end_date || event.start_date || formData.date);
    if (formData.date < firstDay || formData.date > lastDay) {
      const br = (iso) => iso.split('-').reverse().join('/');
      appToast.error(`Escolha um dia do trabalho: de ${br(firstDay)} a ${br(lastDay)}.`);
      return;
    }

    setLoading(true);

    try {
      const day = computeDay();
      if (day.needsNextDayAnswer) {
        appToast.error('Entrada e saída iguais. Se foram 24 horas, marque "Terminou no dia seguinte".');
        setLoading(false);
        return;
      }
      if (day.minutes <= 0) {
        appToast.error('Confira os horários de entrada e saída.');
        setLoading(false);
        return;
      }
      const total = day.totalHours;
      const overtime = day.overtimeHours;
      const dailyCache = day.cache;

      const normalizedDate = normalizeDateString(formData.date);

      const workData = {
        event_id: event.id,
        date: normalizedDate,
        entry_time: formData.entry_time,
        exit_time: formData.exit_time,
        total_hours: total,
        overtime_hours: overtime,
        daily_cache: dailyCache,
        notes: formData.notes || null,
        photo_url: formData.photo_url || null,
        ...(REGIME_POR_DIA_ATIVO
          ? { regime: day.regime || 'cheia', hora_extra: Boolean(formData.hora_extra), origem: 'lancada' }
          : {})
      };

      if (existingWork?.id) {
        await update(existingWork.id, workData);
        appToast.success('Registro atualizado!');
      } else {
        await create(workData);
        appToast.success('Registro criado!');
      }

      if (onSave) {
        onSave(workData);
      }
      onClose();
    } catch (error) {
      console.error('Erro ao salvar:', error);
      appToast.error('Erro ao salvar registro.');
    } finally {
      setLoading(false);
    }
  };

  const day = computeDay();
  const hours = { total: day.totalHours, overtime: day.overtimeHours };
  const estimatedCache = day.cache;
  const sameEntryExit = isSameEntryExit(formData.entry_time, formData.exit_time);

  const handleDelete = async () => {
    if (!existingWork?.id) return;
    setLoading(true);
    try {
      await deleteWork(existingWork.id);
      appToast.success('Registro excluído.');
      onSave?.();
      onClose();
    } catch (error) {
      console.error('Erro ao excluir:', error);
      appToast.error('Erro ao excluir registro.');
    } finally {
      setLoading(false);
      setConfirmDelete(false);
    }
  };

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[90]"
            onClick={onClose}
          />
        )}
      </AnimatePresence>

      {/* Bottom Sheet */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 300 }}
            className="fixed bottom-0 left-0 right-0 bg-[#161616] rounded-t-2xl shadow-2xl z-[95] max-h-[90dvh] flex flex-col overflow-hidden bp-focus-scope"
          >
            {/* Handle */}
            <div className="flex justify-center pt-3 pb-2">
              <div className="w-12 h-1 bg-[#2a2a2a] rounded-full" />
            </div>

            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#2a2a2a]">
              <div>
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <Clock className="w-5 h-5 bp-text-primary" />
                  {existingWork ? 'Editar Horas' : 'Registrar Horas'}
                </h3>
                {event && (
                  <div className="mt-1">
                    <EventHeading event={event} client={client} size="sm" />
                  </div>
                )}
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={onClose}
                className="text-[#a8a8a8] hover:text-white"
                aria-label="Fechar"
              >
                <X className="w-5 h-5" />
              </Button>
            </div>

            {/* Content */}
            <div className="bp-modal-scroll px-6 py-4 pb-safe">
              <form onSubmit={handleSubmit} className="space-y-5" noValidate>
                {/* Data */}
                <div className="space-y-2">
                  <Label htmlFor="mobile_work_date" className="flex items-center gap-2">
                    <CalendarIcon className="w-4 h-4" />
                    Data do Trabalho *
                  </Label>
                  <Input
                    id="mobile_work_date"
                    type="date"
                    value={formData.date}
                    onChange={(e) => handleChange('date', e.target.value)}
                    onBlur={() => handleBlur('date')}
                    className={`bg-[#1f1f1f] border-[#2a2a2a] text-white h-12 text-base ${
                      errors.date && touched.date ? 'border-[#ff2e88]' : ''
                    }`}
                    required
                  />
                  {/* CORREÇÃO CRÍTICA: Usar formData.date */}
                  <p className="text-xs text-[#a8a8a8]">
                    {formData.date ? `Trabalho realizado em ${formatDisplayDate(formData.date)}` : 'Selecione a data'}
                  </p>
                  {errors.date && touched.date && (
                    <p className="text-[#ff2e88] text-sm flex items-center gap-1">
                      <AlertCircle className="w-3 h-3" />
                      {errors.date}
                    </p>
                  )}
                </div>

                {/* Horários */}
                {isPonto ? (
                  <PontoFields
                    idPrefix="mobile-ponto"
                    entry={formData.entry_time}
                    exit={formData.exit_time}
                    onEntryChange={(v) => handleChange('entry_time', v)}
                    onExitChange={(v) => handleChange('exit_time', v)}
                  />
                ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label>Entrada / Saída *</Label>
                    {formData.entry_time && (
                      <div className="flex items-center gap-1">
                        <Zap className="w-3 h-3 text-[#888888]" />
                        {[8, 10, 12].map(h => (
                          <button
                            key={h}
                            type="button"
                            onClick={() => handleChange('exit_time', addMinutesToClock(formData.entry_time, h * 60))}
                            className="text-[10px] font-semibold px-1.5 py-0.5 rounded border border-[#2a2a2a] text-[#a8a8a8] hover:border-[#2a2a2a] hover:text-[#e0e0e0] transition-colors"
                          >
                            {h}h
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="mobile_entry_time">
                      Entrada
                    </Label>
                    <Input
                      id="mobile_entry_time"
                      type="time"
                      value={formData.entry_time}
                      onChange={(e) => handleChange('entry_time', e.target.value)}
                      onBlur={() => handleBlur('entry_time')}
                      className={`bg-[#1f1f1f] border-[#2a2a2a] text-white h-12 text-base ${
                        errors.entry_time && touched.entry_time ? 'border-[#ff2e88]' : ''
                      }`}
                      required
                    />
                    {errors.entry_time && touched.entry_time && (
                      <p className="text-[#ff2e88] text-xs flex items-center gap-1">
                        <AlertCircle className="w-3 h-3" />
                        {errors.entry_time}
                      </p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="mobile_exit_time">
                      Saída
                    </Label>
                    <Input
                      id="mobile_exit_time"
                      type="time"
                      value={formData.exit_time}
                      onChange={(e) => handleChange('exit_time', e.target.value)}
                      onBlur={() => handleBlur('exit_time')}
                      className={`bg-[#1f1f1f] border-[#2a2a2a] text-white h-12 text-base ${
                        errors.exit_time && touched.exit_time ? 'border-[#ff2e88]' : ''
                      }`}
                      required
                    />
                    {errors.exit_time && touched.exit_time && (
                      <p className="text-[#ff2e88] text-xs flex items-center gap-1">
                        <AlertCircle className="w-3 h-3" />
                        {errors.exit_time}
                      </p>
                    )}
                  </div>
                </div>
                </div>
                )}

                {REGIME_POR_DIA_ATIVO && (
                  <DayChoicePicker
                    regime={day.regime || 'cheia'}
                    auto={day.regimeAuto}
                    horaExtra={formData.hora_extra}
                    accentColor={primaryHex}
                    onChange={({ regime, horaExtra }) => {
                      handleChange('regime', regime);
                      handleChange('hora_extra', horaExtra);
                    }}
                  />
                )}

                {sameEntryExit && (
                  <label className="flex items-center gap-2 p-3 rounded-lg border border-[#ffd400]/30 bg-[#ffd400]/10 text-[#ffd400] text-sm">
                    <input
                      type="checkbox"
                      checked={formData.next_day}
                      onChange={(e) => handleChange('next_day', e.target.checked)}
                      className="w-4 h-4"
                    />
                    Entrada e saída iguais: terminou no dia seguinte (24 h)?
                  </label>
                )}

                {/* Modo ponto: só horas e cachê */}
                {hours.total > 0 && isPonto && (
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-lg p-3 text-center border border-[#2a2a2a] bg-[#1f1f1f]">
                      <p className="text-[10px] text-[#888888] uppercase tracking-wider mb-1">Horas</p>
                      <p className="text-lg font-black font-tag leading-tight" style={{ color: primaryHex }}>{formatHours(hours.total)}</p>
                    </div>
                    <div className="rounded-lg p-3 text-center border border-[#ffd400]/25 bg-[#ffd400]/5">
                      <p className="text-[10px] text-[#888888] uppercase tracking-wider mb-1">Cachê do dia</p>
                      <p className="text-sm font-black text-[#ffd400] font-tag leading-tight">
                        {isVisible ? formatCurrency(estimatedCache) : '••••'}
                      </p>
                    </div>
                  </div>
                )}
                {isPonto && (
                  <button
                    type="button"
                    onClick={() => setFichaCompleta(true)}
                    className="text-xs text-[#a8a8a8] underline underline-offset-2"
                  >
                    Ver ficha completa (extras, observações, foto)
                  </button>
                )}

                {/* Cálculos — 3 cards visuais */}
                {hours.total > 0 && !isPonto && (
                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-lg p-3 text-center border border-[#2a2a2a] bg-[#1f1f1f]">
                      <p className="text-[10px] text-[#888888] uppercase tracking-wider mb-1">Horas</p>
                      <p className="text-lg font-black font-tag leading-tight" style={{ color: primaryHex }}>{formatHours(hours.total)}</p>
                    </div>
                    <div className="rounded-lg p-3 text-center border border-[#ff2e88]/25 bg-[#ff2e88]/5">
                      <p className="text-[10px] text-[#888888] uppercase tracking-wider mb-1">Extras</p>
                      <p className="text-lg font-black text-[#ff2e88] font-tag leading-tight">{formatHours(hours.overtime)}</p>
                    </div>
                    <div className="rounded-lg p-3 text-center border border-[#ffd400]/25 bg-[#ffd400]/5">
                      <p className="text-[10px] text-[#888888] uppercase tracking-wider mb-1">Cachê</p>
                      <p className="text-sm font-black text-[#ffd400] font-tag leading-tight">
                        {isVisible ? formatCurrency(estimatedCache) : '••••'}
                      </p>
                    </div>
                  </div>
                )}
                {event?.payment_model && (
                  <p className="text-[11px] text-[#888888] -mt-1">
                    Modelo: {event.payment_model === 'MEIO_CACHE_E_DOBRA' ? 'Meio Cache e Dobra' : 'Cachê + Horas Extras'}
                  </p>
                )}

                {!isPonto && (<>
                {/* Observações */}
                <div className="space-y-2">
                  <Label htmlFor="mobile_notes">
                    Observações
                  </Label>
                  <Textarea
                    id="mobile_notes"
                    value={formData.notes}
                    onChange={(e) => handleChange('notes', e.target.value)}
                    className="min-h-[80px] resize-none"
                    placeholder="Anotações..."
                  />
                </div>

                {/* Foto */}
                <div className="space-y-2">
                  <Label>Foto do Dia</Label>
                  <div className="flex items-center gap-2">
                    <input
                      type="file"
                      ref={photoInputRef}
                      onChange={handlePhotoUpload}
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => photoInputRef.current?.click()}
                      disabled={uploading}
                      className="bg-[#1f1f1f] border-[#2a2a2a] hover:bg-[#2a2a2a] h-12 flex-1"
                    >
                      {uploading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin mr-2" />
                          Enviando...
                        </>
                      ) : (
                        <>
                          <Camera className="w-4 h-4 mr-2" />
                          {formData.photo_url ? 'Trocar' : 'Adicionar'}
                        </>
                      )}
                    </Button>
                    {formData.photo_url && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => setFormData(prev => ({ ...prev, photo_url: '' }))}
                        className="text-[#ff2e88] h-12 w-12"
                        aria-label="Remover foto"
                      >
                        <X className="w-5 h-5" />
                      </Button>
                    )}
                  </div>
                  {formData.photo_url && (
                    <PrivateImage
                      src={formData.photo_url}
                      alt="Preview" 
                      className="w-full h-32 object-cover rounded-lg border border-[#2a2a2a]"
                    />
                  )}
                </div>
                </>)}
              </form>
            </div>

            {/* Footer */}
            <div className="p-6 pt-4 border-t border-[#2a2a2a] bg-[#161616] pb-safe">
              <div className="flex gap-3">
                {existingWork?.id && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setConfirmDelete(true)}
                    disabled={loading}
                    className="h-12 px-3 border-[#ff2e88]/40 text-[#ff2e88] hover:bg-[#ff2e88]/10"
                    aria-label="Excluir registro"
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  onClick={onClose}
                  disabled={loading}
                  className="flex-1 bg-transparent border-[#2a2a2a] hover:bg-[#1f1f1f] h-12"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  onClick={handleSubmit}
                  disabled={loading || !formData.date || !formData.entry_time || !formData.exit_time || Object.keys(errors).length > 0}
                  className="flex-1 text-white h-12 hover:opacity-90"
                  style={{ backgroundColor: primaryHex }}
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin mr-2" />
                      Salvando...
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4 mr-2" />
                      {existingWork ? 'Atualizar' : 'Salvar'}
                    </>
                  )}
                </Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Excluir registro de horas?"
        description="Esta ação não pode ser desfeita."
        confirmLabel="Excluir"
        destructive
        onConfirm={handleDelete}
      />
    </>
  );
}