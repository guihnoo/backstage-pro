import React, { useEffect, useMemo, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Camera, ImagePlus, Loader2, Sparkles, Trash2 } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { isCancelledEvent } from '@/lib/eventFinance';
import appToast from '@/lib/appToast';
import { parseBRL, toBRLInput } from '@/lib/money';
import { useSeedOnOpen } from '@/lib/formSeed';

import { normalizeDateString } from '@/components/utils/dateUtils';
import { useExpenses } from '@/lib/useExpenses';
import { UploadFile } from '@/api/integrations';
import { analyzeReceipt } from '@/lib/analyzeReceiptApi';
import { useUserSettings } from '@/lib/useUserSettings';
import { categoryQuestionFrom } from '@/lib/receiptCategory';
import { KM_CATEGORY, DEFAULT_KM_RATE, calcMileage, mileageNote, mileageFromExpense, parseKmRate } from '@/lib/mileage';
import PrivateImage from '@/components/shared/PrivateImage';

function fileToCompressedDataUrl(file, maxWidth = 900, quality = 0.72) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Falha ao ler imagem'));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => resolve(String(reader.result || ''));
      img.onload = () => {
        try {
          const scale = Math.min(1, maxWidth / (img.width || maxWidth));
          const canvas = document.createElement('canvas');
          canvas.width = Math.round((img.width || maxWidth) * scale);
          canvas.height = Math.round((img.height || maxWidth) * scale);
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', quality));
        } catch {
          resolve(String(reader.result || ''));
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

const CATEGORIES = [
  { value: 'transporte', label: 'Transporte' },
  { value: 'alimentacao', label: 'Alimentação' },
  { value: 'equipamento', label: 'Equipamento' },
  { value: 'hospedagem', label: 'Hospedagem' },
  { value: 'combustivel', label: 'Combustível' },
  { value: 'manutencao', label: 'Manutenção' },
  { value: KM_CATEGORY, label: 'Quilometragem (km)' },
  { value: 'outros', label: 'Outros' },
];

const PAYMENT_METHODS = [
  { value: 'dinheiro', label: 'Dinheiro' },
  { value: 'cartao_credito', label: 'Cartão de crédito' },
  { value: 'cartao_debito', label: 'Cartão de débito' },
  { value: 'pix', label: 'PIX' },
  { value: 'transferencia', label: 'Transferência' },
  { value: 'outros', label: 'Outros' },
];

const PAID_BY_OPTIONS = [
  { value: 'client_reimburses', label: 'Cliente reembolsa', hint: 'Entra no valor a receber' },
  { value: 'client_paid', label: 'Cliente paga na hora', hint: 'Não entra no valor a receber' },
  { value: 'self', label: 'Eu pago', hint: 'Custo meu, não entra para o cliente' },
];

const defaultState = {
  event_id: '',
  title: '',
  amount: '',
  category: 'outros',
  payment_method: 'cartao_debito',
  date: normalizeDateString(new Date()),
  description: '',
  notes: '',
  receipt_url: '',
  is_reimbursable: false,
  paid_by: 'self',
  reimbursed: false,
  // Quilometragem (ideia #112)
  km: '',
  km_rate: '',
  round_trip: true,
};

export default function ExpenseForm({
  open = false,
  onOpenChange,
  expense,
  events = [],
  onSuccess,
  prefillData,
  prefillEventId,
  initialEventId,
  onDelete,
}) {
  const { create: createExpense, update: updateExpense } = useExpenses();
  const { settings: userSettings, upsert: upsertSettings } = useUserSettings();
  const savedKmRate = Number(userSettings?.km_rate) > 0 ? Number(userSettings.km_rate) : DEFAULT_KM_RATE;
  const [loading, setLoading] = useState(false);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [analyzingReceipt, setAnalyzingReceipt] = useState(false);
  const [formData, setFormData] = useState(defaultState);
  const [receiptInfo, setReceiptInfo] = useState(null);
  const [categoryQuestion, setCategoryQuestion] = useState(null);

  const initialEvent = useMemo(() => prefillEventId || initialEventId || '', [prefillEventId, initialEventId]);

  // Trabalhos mais recentes primeiro, com a data; cancelados só se já estiverem ligados a esta despesa
  const eventOptions = useMemo(() => {
    const keep = expense?.event_id || initialEvent;
    return [...events]
      .filter((evt) => !isCancelledEvent(evt) || evt.id === keep)
      .sort((a, b) => String(b.start_date || '').localeCompare(String(a.start_date || '')));
  }, [events, expense?.event_id, initialEvent]);

  // Preenche só ao abrir (antes: cada recarga da despesa/lista apagava o que foi digitado).
  const seedKey = open ? `${expense?.id || 'nova'}|${initialEvent || ''}|${JSON.stringify(prefillData || null)}` : null;
  useSeedOnOpen(seedKey, () => {
    // Nova sessão do formulário: nada do recibo anterior pode sobrar (dica da IA e pergunta de categoria).
    setReceiptInfo(null);
    setCategoryQuestion(null);
    const seed = expense || prefillData || {};
    const km = seed.category === KM_CATEGORY ? mileageFromExpense(seed) : null;
    const paidBy = seed.paid_by || ((seed.is_reimbursable ?? Boolean(initialEvent)) ? 'client_reimburses' : 'self');

    setFormData({
      ...defaultState,
      event_id: seed.event_id || initialEvent,
      title: seed.title || '',
      amount: seed.amount ?? '',
      category: seed.category || 'outros',
      payment_method: seed.payment_method || 'cartao_debito',
      date: normalizeDateString(seed.expense_date || seed.date || new Date()),
      description: seed.description || '',
      notes: seed.notes || '',
      receipt_url: seed.receipt_url || '',
      is_reimbursable: paidBy === 'client_reimburses',
      paid_by: paidBy,
      reimbursed: Boolean(seed.reimbursed),
      km: km ? String(km.km).replace('.', ',') : '',
      km_rate: km ? toBRLInput(km.rate) : '',
      round_trip: km ? km.roundTrip : true,
    });
  });

  // Quilometragem: o valor da despesa sai de km × valor por km.
  const isKm = formData.category === KM_CATEGORY;
  const kmRateInput = formData.km_rate || toBRLInput(savedKmRate);
  const mileage = isKm ? calcMileage({ km: formData.km, rate: kmRateInput, roundTrip: formData.round_trip }) : null;
  useEffect(() => {
    if (!mileage) return;
    const next = toBRLInput(mileage.amount);
    setFormData((prev) => (prev.amount === next ? prev : { ...prev, amount: next }));
  }, [mileage?.amount]); // eslint-disable-line react-hooks/exhaustive-deps

  const setField = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleReceiptSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingReceipt(true);
    let savedUrl = '';
    try {
      const res = await UploadFile({ file, folder: 'receipts' });
      savedUrl = res?.file_url || '';
    } catch (uploadError) {
      // Sem URL pública a leitura automática da IA não roda: avisa o motivo.
      appToast.error(uploadError?.message || 'Não foi possível enviar o comprovante.', {
        description: 'Você pode preencher os dados à mão.',
      });
      // Fallback local para imagem comprimida em Data URL (funciona offline)
      try {
        savedUrl = await fileToCompressedDataUrl(file);
      } catch {
        appToast.error('Não foi possível anexar o comprovante.');
      }
    } finally {
      setUploadingReceipt(false);
    }

    if (!savedUrl) return;
    setField('receipt_url', savedUrl);
    appToast.success('Comprovante anexado!');

    if (savedUrl.startsWith('http')) {
      setAnalyzingReceipt(true);
      try {
        const extracted = await analyzeReceipt(savedUrl);
        setReceiptInfo(extracted);
        // IA insegura da categoria: pergunta (padrão transporte) em vez de chutar.
        const pergunta = categoryQuestionFrom(extracted);
        setCategoryQuestion(pergunta);
        setFormData((prev) => ({
          ...prev,
          title: prev.title || extracted.title || '',
          description: prev.description || extracted.items || '',
          amount: prev.amount || (extracted.amount > 0 ? toBRLInput(extracted.amount) : ''),
          date: extracted.date || prev.date,
          category: pergunta ? pergunta.preselect : extracted.category || prev.category,
          notes: prev.notes || extracted.notes || '',
        }));
        appToast.success('Dados do recibo preenchidos pela IA!');
      } catch {
        // Silencioso caso OCR não esteja configurado
      } finally {
        setAnalyzingReceipt(false);
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (isKm && !mileage) {
      appToast.error('Preencha os km rodados e o valor por km.');
      return;
    }
    const amountValue = isKm ? mileage.amount : parseBRL(formData.amount); // aceita 45,90 / 1.200,50
    const titleValue = formData.title.trim() || (isKm ? 'Deslocamento' : '');
    if (!titleValue || !formData.date || !Number.isFinite(amountValue) || amountValue <= 0) {
      appToast.error('Preencha título, valor e data da despesa.');
      return;
    }

    setLoading(true);

    try {
      const payload = {
        event_id: formData.event_id || null,
        title: titleValue,
        amount: amountValue,
        category: formData.category || 'outros',
        payment_method: formData.payment_method || null,
        expense_date: normalizeDateString(formData.date),
        description: formData.description || (isKm ? mileageNote({ km: formData.km, rate: kmRateInput, roundTrip: formData.round_trip }) : null),
        notes: formData.notes || null,
        // km só vai quando a despesa é (ou era) de quilometragem (migration 046)
        ...(isKm ? { distance_km: mileage.totalKm } : expense?.distance_km != null ? { distance_km: null } : {}),
        receipt_url: formData.receipt_url || null,
        paid_by: formData.paid_by,
        is_reimbursable: formData.paid_by === 'client_reimburses',
        reimbursed: formData.paid_by === 'client_reimburses' ? formData.reimbursed : false,
      };

      // Lembra o valor por km do técnico para a próxima vez
      const rate = isKm ? parseKmRate(kmRateInput) : null;
      if (rate != null && rate !== Number(userSettings?.km_rate)) {
        upsertSettings({ km_rate: rate }).catch(() => {});
      }

      if (expense?.id) {
        await updateExpense(expense.id, payload);
        appToast.success('Despesa atualizada com sucesso.');
      } else {
        await createExpense(payload);
        appToast.success('Despesa criada com sucesso.');
      }

      onSuccess?.();
      onOpenChange?.(false);
    } catch (error) {
      console.error('Erro ao salvar despesa:', error);
      appToast.error('Não foi possível salvar a despesa.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl p-0 flex flex-col overflow-hidden h-[95dvh] max-h-[95dvh]">
        <DialogHeader className="px-4 pt-4 pb-3 sm:px-6 sm:pt-5 border-b border-[#2a2a2a] flex-shrink-0 pr-14">
          <DialogTitle>{expense?.id ? 'Editar Despesa' : 'Nova Despesa'}</DialogTitle>
        </DialogHeader>

        <form className="flex flex-col flex-1 min-h-0" onSubmit={handleSubmit}>
          <ScrollArea fill>
            <div className="space-y-4 p-4 sm:p-6 pb-2">
              <div className="space-y-2">
                <Label htmlFor="exp-title">Título</Label>
                <Input id="exp-title" value={formData.title} onChange={(e) => setField('title', e.target.value)} className="h-12" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="exp-amount">Valor</Label>
                  <Input id="exp-amount" type="text" inputMode="decimal" placeholder="0,00" value={formData.amount} onChange={(e) => setField('amount', e.target.value)} readOnly={isKm} className={`h-12 ${isKm ? 'opacity-70' : ''}`} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="exp-date">Data</Label>
                  <Input id="exp-date" type="date" value={formData.date} onChange={(e) => setField('date', e.target.value)} className="h-12" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Categoria</Label>
                  {categoryQuestion && (
                    <div className="rounded-xl border border-[#ffd400]/50 bg-[#ffd400]/10 p-2.5 space-y-2" data-testid="category-question" role="group" aria-label="Qual a categoria?">
                      <p className="text-xs text-[#ffe680]">A IA não teve certeza. Que tipo de gasto foi?</p>
                      <div className="flex flex-wrap gap-1.5">
                        {categoryQuestion.options.map((value) => (
                          <button
                            key={value}
                            type="button"
                            onClick={() => {
                              setField('category', value);
                              setCategoryQuestion(null);
                            }}
                            aria-pressed={formData.category === value}
                            className={`h-9 px-3 rounded-full text-xs font-bold border ${formData.category === value ? 'bg-[#ffd400] text-[#0a0a0a] border-[#ffd400]' : 'border-[#555555] text-white'}`}
                          >
                            {CATEGORIES.find((c) => c.value === value)?.label || value}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  <Select value={formData.category} onValueChange={(value) => { setField('category', value); setCategoryQuestion(null); }}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CATEGORIES.map((category) => (
                        <SelectItem key={category.value} value={category.value}>
                          {category.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Forma de pagamento</Label>
                  <Select value={formData.payment_method} onValueChange={(value) => setField('payment_method', value)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PAYMENT_METHODS.map((method) => (
                        <SelectItem key={method.value} value={method.value}>
                          {method.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {isKm && (
                <div className="rounded-2xl bg-[#0a0a0a] border border-[#2a2a2a] p-3 space-y-3" data-testid="km-fields">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="exp-km">Km rodados</Label>
                      <Input id="exp-km" type="text" inputMode="decimal" placeholder="Ex: 45" value={formData.km} onChange={(e) => setField('km', e.target.value)} className="h-12" />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="exp-km-rate">Valor por km (R$)</Label>
                      <Input id="exp-km-rate" type="text" inputMode="decimal" value={kmRateInput} onChange={(e) => setField('km_rate', e.target.value)} className="h-12" />
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-pressed={formData.round_trip}
                    onClick={() => setField('round_trip', !formData.round_trip)}
                    className={`w-full h-10 rounded-full border text-xs font-extrabold transition-colors ${
                      formData.round_trip ? 'bg-white border-white text-[#0a0a0a]' : 'bg-transparent border-[#333333] text-[#c8c8c8]'
                    }`}
                  >
                    {formData.round_trip ? 'Ida e volta (conta 2×)' : 'Só ida'}
                  </button>
                  <p className="text-xs text-[#a8a8a8]">
                    {mileage
                      ? `${mileage.totalKm.toLocaleString('pt-BR')} km × R$ ${kmRateInput} = R$ ${toBRLInput(mileage.amount)}`
                      : 'O valor da despesa é calculado sozinho. O app lembra o seu valor por km.'}
                  </p>
                </div>
              )}

              <div className="space-y-2">
                <Label>Evento (opcional)</Label>
                <Select value={formData.event_id || ''} onValueChange={(value) => setField('event_id', value)}>
                  <SelectTrigger className="min-w-0 truncate">
                    <SelectValue placeholder="Sem vínculo" />
                  </SelectTrigger>
                  <SelectContent className="max-w-[min(100vw-2rem,24rem)]">
                    {eventOptions.map((evt) => (
                      <SelectItem key={evt.id} value={evt.id} title={evt.title}>
                        <span className="truncate block">
                          {evt.start_date ? `${format(parseISO(evt.start_date), 'dd/MM')} · ` : ''}{evt.title}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Quem paga</Label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2" role="radiogroup" aria-label="Quem paga esta despesa">
                  {PAID_BY_OPTIONS.map((opt) => {
                    const active = formData.paid_by === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setFormData((prev) => ({ ...prev, paid_by: opt.value, is_reimbursable: opt.value === 'client_reimburses' }))}
                        className={`min-h-11 rounded-xl border p-2.5 text-left transition-all ${
                          active ? 'bg-[#ffd400]/15 border-[#ffd400]/40 text-[#ffd400]' : 'bg-[#1f1f1f] border-[#2a2a2a] text-[#a8a8a8]'
                        }`}
                      >
                        <p className="text-sm font-medium">{opt.label}</p>
                        <p className="text-[11px] opacity-70">{opt.hint}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {formData.is_reimbursable && (
                <button
                  type="button"
                  aria-pressed={formData.reimbursed}
                  onClick={() => setField('reimbursed', !formData.reimbursed)}
                  className={`w-full flex items-center gap-3 p-3 rounded-xl border transition-all text-left ${
                    formData.reimbursed
                      ? 'bg-[#ffd400]/15 border-[#ffd400]/40 text-[#ffd400]'
                      : 'bg-[#1f1f1f] border-[#2a2a2a] text-[#a8a8a8]'
                  }`}
                >
                  <div className={`w-9 h-5 rounded-full flex-shrink-0 relative transition-colors ${formData.reimbursed ? 'bg-[#ffd400]' : 'bg-[#333333]'}`}>
                    <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all ${formData.reimbursed ? 'left-4' : 'left-0.5'}`} />
                  </div>
                  <div>
                    <p className="text-sm font-medium">Já recebi o reembolso</p>
                    <p className="text-xs opacity-70">Sai da conta “a reembolsar” e não entra mais na cobrança</p>
                  </div>
                </button>
              )}

              <div className="space-y-2 rounded-xl border border-[#2a2a2a] bg-[#1f1f1f] p-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#e0e0e0]">Comprovante / Recibo (opcional)</p>
                    <p className="text-[11px] text-[#a8a8a8]">
                      Anexe foto do Uber, alimentação ou pedágio para sair no PDF de Fechamento
                    </p>
                  </div>
                  {analyzingReceipt && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-[#ffd400] font-medium">
                      <Sparkles className="w-3.5 h-3.5 animate-pulse" /> Lendo IA...
                    </span>
                  )}
                </div>

                {formData.receipt_url ? (
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-[#ffd400]/30 bg-[#ffd400]/10 p-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <PrivateImage
                        src={formData.receipt_url}
                        alt="Comprovante"
                        className="w-11 h-11 rounded-md object-cover border border-[#2a2a2a] shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#ffd400] truncate">Comprovante anexado</p>
                        <p className="text-[11px] text-[#a8a8a8] truncate">Incluído automaticamente no Fechamento</p>
                      </div>
                    </div>
                    <Button aria-label="Remover comprovante"
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => { setField('receipt_url', ''); setReceiptInfo(null); setCategoryQuestion(null); }}
                      className="text-[#ff2e88] hover:text-[#ff2e88] hover:bg-[#ff2e88]/10 h-8 px-2"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <label className="flex-1 cursor-pointer">
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        className="hidden"
                        disabled={uploadingReceipt || analyzingReceipt}
                        onChange={handleReceiptSelect}
                      />
                      <span className="w-full h-10 rounded-lg border border-[#2a2a2a] bg-[#1f1f1f] hover:bg-[#2a2a2a] text-xs font-medium text-[#e0e0e0] flex items-center justify-center gap-1.5 transition-colors">
                        {uploadingReceipt ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5 text-[#ffd400]" />}
                        Tirar Foto
                      </span>
                    </label>
                    <label className="flex-1 cursor-pointer">
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={uploadingReceipt || analyzingReceipt}
                        onChange={handleReceiptSelect}
                      />
                      <span className="w-full h-10 rounded-lg border border-[#2a2a2a] bg-[#1f1f1f] hover:bg-[#2a2a2a] text-xs font-medium text-[#e0e0e0] flex items-center justify-center gap-1.5 transition-colors">
                        {uploadingReceipt ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImagePlus className="w-3.5 h-3.5 text-[#ffd400]" />}
                        Galeria / Arquivo
                      </span>
                    </label>
                  </div>
                )}
              </div>

              {receiptInfo && (
                <div className="rounded-lg border border-[#2a2a2a] bg-[#161616] p-2.5 space-y-1 text-[11px] text-[#c8c8c8]" data-testid="receipt-info">
                  <p className="text-[10px] uppercase tracking-wider text-[#888888]">Lido do recibo (confira antes de salvar)</p>
                  {receiptInfo.title && <p><span className="text-[#888888]">Local:</span> {receiptInfo.title}</p>}
                  {receiptInfo.location && <p><span className="text-[#888888]">Cidade/endereço:</span> {receiptInfo.location}</p>}
                  {receiptInfo.amount > 0 && <p><span className="text-[#888888]">Valor:</span> R$ {toBRLInput(receiptInfo.amount)}</p>}
                  {receiptInfo.date && <p><span className="text-[#888888]">Data:</span> {receiptInfo.date}</p>}
                  {receiptInfo.payment_method && <p><span className="text-[#888888]">Pagamento:</span> {receiptInfo.payment_method}</p>}
                  {receiptInfo.items && <p><span className="text-[#888888]">Itens:</span> {receiptInfo.items}</p>}
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="exp-description">Descrição</Label>
                <Textarea id="exp-description" value={formData.description} onChange={(e) => setField('description', e.target.value)} />
              </div>

              <div className="space-y-2">
                <Label htmlFor="exp-notes">Notas</Label>
                <Textarea id="exp-notes" value={formData.notes} onChange={(e) => setField('notes', e.target.value)} />
              </div>
            </div>
          </ScrollArea>

          <div className="flex gap-3 px-4 py-3 sm:px-6 border-t border-[#2a2a2a] flex-shrink-0 pb-safe">
            {expense?.id && onDelete && (
              <Button
                type="button"
                variant="outline"
                onClick={() => onDelete(expense)}
                disabled={loading}
                aria-label="Excluir despesa"
                className="h-11 w-11 p-0 shrink-0 border-[#ff2e88]/60 text-[#ff2e88] hover:bg-[#ff2e88]/10 hover:text-[#ff2e88]"
              >
                <Trash2 className="w-4 h-4" />
              </Button>
            )}
            <Button type="button" variant="outline" onClick={() => onOpenChange?.(false)} disabled={loading} className="flex-1 h-11">
              Cancelar
            </Button>
            <Button type="submit" disabled={loading} className="flex-1 bg-[#ffd400] hover:bg-[#ffe033] text-[#0a0a0a] h-11">
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Salvar'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
