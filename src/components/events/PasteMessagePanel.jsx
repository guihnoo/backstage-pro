import { useEffect, useRef, useState } from 'react';
import { ClipboardPaste, MessageCircle, Undo2, Loader2, Sparkles, Camera, X, BadgeCheck } from 'lucide-react';
import { CredentialPickers } from '@/components/events/CredentialSection';

// "Colar mensagem do WhatsApp" no Novo trabalho (ideia #106).
// onApply(texto) devolve { found, clientName } do leitor; onUndo volta o formulário como estava.
// onReadWithAI (opcional, ideia #108) lê a mesma mensagem com a IA;
// onCredentialPhoto (opcional, ideia #108) lê a foto de uma credencial com a IA.
// credentialFile/onCredentialPick (credencial do evento, 03/12/2026): a foto fica anexada e é guardada
// no trabalho ao salvar. A IA só lê quando o usuário toca "Preencher com IA" (decisão de 02/12).
export default function PasteMessagePanel({ onApply, onUndo, onReadWithAI, onCredentialPhoto, credentialFile, onCredentialPick }) {
  const [choosing, setChoosing] = useState(false);
  const [preview, setPreview] = useState('');
  useEffect(() => {
    if (!credentialFile) { setPreview(''); return undefined; }
    const u = URL.createObjectURL(credentialFile);
    setPreview(u);
    return () => URL.revokeObjectURL(u);
  }, [credentialFile]);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [result, setResult] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [photoLoading, setPhotoLoading] = useState(false);
  const photoRef = useRef(null);
  const canPaste = typeof navigator !== 'undefined' && Boolean(navigator.clipboard?.readText);

  const apply = (value) => {
    const r = onApply(value);
    if (r?.found?.length) {
      setResult(r);
      setOpen(false);
    }
  };

  const pasteFromClipboard = async () => {
    try {
      const value = await navigator.clipboard.readText();
      if (value) {
        setText(value);
        apply(value);
      }
    } catch {
      // Sem permissão para ler a área de transferência: o técnico cola no campo.
    }
  };

  const readWithAI = async () => {
    if (!onReadWithAI || !text.trim()) return;
    setAiLoading(true);
    try {
      const r = await onReadWithAI(text);
      if (r?.found?.length) {
        setResult(r);
        setOpen(false);
      }
    } finally {
      setAiLoading(false);
    }
  };

  const readPhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onCredentialPhoto) return;
    setPhotoLoading(true);
    try {
      const r = await onCredentialPhoto(file);
      if (r?.found?.length) setResult(r);
    } finally {
      setPhotoLoading(false);
    }
  };

  const readAttachedWithAI = async () => {
    if (!credentialFile || !onCredentialPhoto) return;
    setPhotoLoading(true);
    try {
      const r = await onCredentialPhoto(credentialFile);
      if (r?.found?.length) setResult(r);
    } finally {
      setPhotoLoading(false);
    }
  };

  const attached = onCredentialPick && credentialFile ? (
    <div className="rounded-2xl border border-[#ffd400]/40 bg-[#0a0a0a] p-3 flex gap-3 items-center" data-testid="credential-attached">
      {preview ? <img src={preview} alt="" className="w-14 h-16 rounded-lg object-cover bg-white shrink-0" /> : null}
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-extrabold text-white flex items-center gap-1.5"><BadgeCheck className="w-4 h-4 text-[#ffd400]" /> Credencial anexada</p>
        <p className="text-[11px] text-[#a8a8a8]">Fica guardada no trabalho ao salvar.</p>
        {onCredentialPhoto && (
          <button type="button" onClick={readAttachedWithAI} className="mt-1.5 h-9 px-3 rounded-full border border-[#ffd400]/50 text-[#ffd400] text-xs font-extrabold flex items-center gap-1.5">
            <Sparkles className="w-4 h-4" /> Preencher com IA
          </button>
        )}
      </div>
      <button type="button" onClick={() => onCredentialPick(null)} aria-label="Tirar a credencial anexada" className="w-9 h-9 rounded-full border border-[#333333] text-white flex items-center justify-center shrink-0">
        <X className="w-4 h-4" />
      </button>
    </div>
  ) : null;

  const chooser = onCredentialPick && choosing && !credentialFile ? (
    <div className="rounded-2xl border border-[#333333] bg-[#0a0a0a] p-3 space-y-2" data-testid="credential-chooser">
      <p className="text-[12px] text-[#c8c8c8]">Foto do crachá, da pulseira ou do QR de acesso. Ela fica guardada no trabalho e abre sem internet.</p>
      <CredentialPickers onPick={(f) => { setChoosing(false); onCredentialPick(f); }} />
      <button type="button" onClick={() => setChoosing(false)} className="h-9 px-3 rounded-full text-[#a8a8a8] text-xs font-extrabold">Cancelar</button>
    </div>
  ) : null;

  const photoInput = onCredentialPhoto ? (
    <input
      ref={photoRef}
      type="file"
      accept="image/*"
      capture="environment"
      className="hidden"
      onChange={readPhoto}
      data-testid="credential-input"
    />
  ) : null;

  if (photoLoading) {
    return (
      <div className="rounded-2xl border border-[#333333] bg-[#0a0a0a] p-3.5 flex items-center gap-3" role="status">
        <Loader2 className="w-5 h-5 text-[#ffd400] animate-spin shrink-0" />
        <span className="text-[13px] font-extrabold text-white">Lendo a credencial com a IA…</span>
      </div>
    );
  }

  if (chooser) return chooser;

  if (result && !open) {
    return (
      <div className="space-y-2">
      {attached}
      <div className="rounded-2xl border border-[#ffd400]/40 bg-[#ffd400]/10 p-3" role="status" data-testid="paste-result">
        <p className="text-[13px] font-extrabold text-[#ffd400]">Preenchido{result.source === 'credencial' ? ' pela credencial' : ' pela mensagem'}: {result.found.join(', ')}</p>
        {result.clientName && result.found.includes('cliente (novo)') && (
          <p className="text-xs text-[#e0e0e0] mt-1">Cliente na mensagem: <strong>{result.clientName}</strong> — não está na sua lista; escolha ou crie abaixo.</p>
        )}
        <p className="text-xs text-[#c8c8c8] mt-1">Confira antes de salvar. {result.source === 'credencial' ? 'O que a IA leu ficou em Observações.' : 'A mensagem inteira ficou em Observações.'}</p>
        <div className="flex gap-2 mt-2">
          <button
            type="button"
            onClick={() => { onUndo?.(); setResult(null); }}
            className="h-8 px-3 rounded-full border border-[#ffd400]/50 text-[#ffd400] text-xs font-extrabold flex items-center gap-1.5"
          >
            <Undo2 className="w-3.5 h-3.5" /> Desfazer
          </button>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="h-8 px-3 rounded-full border border-[#333333] text-[#c8c8c8] text-xs font-extrabold"
          >
            Colar outra
          </button>
        </div>
      </div>
      </div>
    );
  }

  if (!open) {
    return (
      <div className="space-y-2">
      {attached}
      <div className={onCredentialPhoto && !attached ? 'grid grid-cols-2 gap-2' : ''}>
        <button
          type="button"
          aria-label="Colar mensagem do WhatsApp"
          onClick={() => setOpen(true)}
          className="w-full rounded-2xl border border-dashed border-[#444444] bg-[#0a0a0a] px-3.5 py-3 text-left flex items-center gap-3 active:scale-[0.99]"
        >
          <MessageCircle className="w-5 h-5 text-[#25D366] shrink-0" />
          <span className="min-w-0">
            <span className="block text-[14px] font-extrabold text-white">{onCredentialPhoto ? 'Colar do WhatsApp' : 'Colar mensagem do WhatsApp'}</span>
            <span className="block text-[11px] text-[#888888]">{onCredentialPhoto ? 'Preenche sozinho' : 'O app preenche data, horário, local, cliente e cachê'}</span>
          </span>
        </button>
        {onCredentialPhoto && !attached && (
          <button
            type="button"
            onClick={() => (onCredentialPick ? setChoosing(true) : photoRef.current?.click())}
            className="w-full rounded-2xl border border-dashed border-[#444444] bg-[#0a0a0a] px-3.5 py-3 text-left flex items-center gap-3 active:scale-[0.99]"
          >
            <Camera className="w-5 h-5 text-[#ffd400] shrink-0" />
            <span className="min-w-0">
              <span className="block text-[14px] font-extrabold text-white">Foto da credencial</span>
              <span className="block text-[11px] text-[#888888]">{onCredentialPick ? 'Guarda no trabalho' : 'A IA lê e preenche'}</span>
            </span>
          </button>
        )}
        {photoInput}
      </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-[#333333] bg-[#0a0a0a] p-3 space-y-2" data-testid="paste-panel">
      <label htmlFor="paste-message" className="font-tag text-[11px] tracking-[0.14em] text-[#a8a8a8] block">MENSAGEM DO WHATSAPP</label>
      <textarea
        id="paste-message"
        autoFocus
        rows={5}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={'Cole aqui a mensagem da produtora.\nEx.: Show dia 25/10, chegada 16h, das 21h às 23h, Allianz Parque - São Paulo/SP, cachê R$ 900'}
        className="w-full rounded-xl bg-[#161616] border border-[#333333] p-3 text-sm text-white placeholder:text-[#888888] resize-none"
      />
      <div className="flex flex-wrap gap-2">
        {canPaste && (
          <button
            type="button"
            onClick={pasteFromClipboard}
            className="h-10 px-3 rounded-full border border-[#333333] text-white text-xs font-extrabold flex items-center gap-1.5"
          >
            <ClipboardPaste className="w-4 h-4" /> Colar
          </button>
        )}
        <button
          type="button"
          disabled={!text.trim()}
          onClick={() => apply(text)}
          className="h-10 px-4 rounded-full bg-[#ffd400] text-[#0a0a0a] text-xs font-extrabold disabled:opacity-40"
        >
          Preencher
        </button>
        {onReadWithAI && (
          <button
            type="button"
            disabled={!text.trim() || aiLoading}
            onClick={readWithAI}
            className="h-10 px-3 rounded-full border border-[#ffd400]/50 text-[#ffd400] text-xs font-extrabold flex items-center gap-1.5 disabled:opacity-40"
          >
            {aiLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />} Ler com IA
          </button>
        )}
        <button
          type="button"
          onClick={() => { setOpen(false); setText(''); }}
          className="h-10 px-3 rounded-full text-[#a8a8a8] text-xs font-extrabold ml-auto"
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}
