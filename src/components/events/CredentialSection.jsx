import { useEffect, useRef, useState, lazy, Suspense } from 'react';
import { Camera, ImageIcon, BadgeCheck, Trash2, RefreshCw, Loader2 } from 'lucide-react';
import { useFileUrl } from '@/lib/storageFiles';
import { saveEventCredential, removeEventCredential } from '@/lib/eventCredential';
import { appToast } from '@/lib/appToast';
import { withChunkReload } from '@/lib/chunkReload';

const CredentialFullscreen = lazy(withChunkReload(() => import('@/components/events/CredentialFullscreen')));

/** Dois campos de arquivo: "Tirar foto" abre a câmera; "Escolher da galeria" abre a galeria
 *  (no Android, `capture` sozinho esconde a galeria e o print do WhatsApp não aparecia). */
export function CredentialPickers({ onPick, disabled, compact = false }) {
  const camRef = useRef(null);
  const galRef = useRef(null);
  const pick = (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f) onPick(f);
  };
  const btn = `h-11 rounded-full font-extrabold text-[13px] flex items-center justify-center gap-1.5 disabled:opacity-50 ${compact ? 'px-3' : 'flex-1'}`;
  return (
    <div className="flex gap-2">
      <button type="button" disabled={disabled} onClick={() => camRef.current?.click()} className={`${btn} bg-[#ffd400] text-[#0a0a0a]`}>
        <Camera className="w-4 h-4" /> Tirar foto
      </button>
      <button type="button" disabled={disabled} onClick={() => galRef.current?.click()} className={`${btn} border border-[#333333] text-white`}>
        <ImageIcon className="w-4 h-4" /> Escolher da galeria
      </button>
      <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={pick} data-testid="credential-camera" />
      <input ref={galRef} type="file" accept="image/*" className="hidden" onChange={pick} data-testid="credential-gallery" />
    </div>
  );
}

function friendlyError(err) {
  const m = String(err?.message || '');
  if (/heic|decod|format/i.test(m)) return 'Não deu para abrir essa foto. Tire um print da credencial e escolha o print.';
  if (!navigator.onLine) return 'Sem internet agora. Guarde a credencial quando a internet voltar.';
  return m || 'Não deu para guardar a credencial agora.';
}

/** Seção "Credencial" no detalhe do trabalho. */
export default function CredentialSection({ event, updateEvent }) {
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  // O trabalho aberto vem de um estado da tela de trás, que não muda sozinho: a seção guarda o
  // endereço atual da credencial e atualiza na hora ao guardar, trocar ou apagar (revisão Codex, PR #37).
  const [credUrl, setCredUrl] = useState(event?.credential_url || null);
  useEffect(() => { setCredUrl(event?.credential_url || null); }, [event?.id, event?.credential_url]);
  const current = { ...event, credential_url: credUrl };
  const thumb = useFileUrl(credUrl);

  const save = async (file) => {
    setBusy(true);
    try {
      const url = await saveEventCredential(current, file, updateEvent);
      setCredUrl(url);
      appToast.success('Credencial guardada', { description: 'Ela abre mesmo sem internet neste celular.' });
    } catch (err) {
      appToast.error(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await removeEventCredential(current, updateEvent);
      setCredUrl(null);
      appToast.success('Credencial apagada');
    } catch (err) {
      appToast.error(friendlyError(err));
    } finally {
      setBusy(false);
      setConfirmDel(false);
    }
  };

  return (
    <section className="rounded-2xl bg-[#161616] border border-[#222222] p-3.5" data-testid="credential-section">
      <div className="flex items-center gap-2 mb-2.5">
        <BadgeCheck className="w-4 h-4 text-[#ffd400]" />
        <h3 className="font-tag text-[11px] font-bold tracking-[0.14em] text-[#a8a8a8]">CREDENCIAL</h3>
        {busy && <Loader2 className="w-4 h-4 text-[#ffd400] animate-spin ml-auto" />}
      </div>

      {!credUrl ? (
        <>
          <p className="text-[13px] text-[#c8c8c8] mb-2.5">Guarde a foto do crachá, da pulseira ou do QR de acesso. Ela abre mesmo sem internet.</p>
          <CredentialPickers onPick={save} disabled={busy} />
        </>
      ) : (
        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => setShow(true)}
            className="w-20 h-24 rounded-xl overflow-hidden bg-white shrink-0 border-2 border-[#ffd400]"
            aria-label="Ver credencial"
          >
            {thumb ? <img src={thumb} alt="" className="w-full h-full object-cover" /> : <span className="block w-full h-full bg-[#2a2a2a]" />}
          </button>
          <div className="min-w-0 flex-1 flex flex-col gap-2">
            <button type="button" onClick={() => setShow(true)} className="h-11 rounded-full bg-[#ffd400] text-[#0a0a0a] font-extrabold text-[14px]" data-testid="mostrar-credencial">
              Mostrar credencial
            </button>
            {!confirmDel ? (
              <div className="flex gap-2">
                <label className="flex-1 h-9 rounded-full border border-[#333333] text-white text-[12px] font-extrabold flex items-center justify-center gap-1 cursor-pointer">
                  <RefreshCw className="w-3.5 h-3.5" /> Trocar foto
                  <input type="file" accept="image/*" className="hidden" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) save(f); }} />
                </label>
                <button type="button" onClick={() => setConfirmDel(true)} disabled={busy} className="h-9 px-3 rounded-full border border-[#333333] text-[#ff8ab8] text-[12px] font-extrabold flex items-center gap-1">
                  <Trash2 className="w-3.5 h-3.5" /> Apagar
                </button>
              </div>
            ) : (
              <div className="rounded-xl border border-[#ff2e88]/50 p-2">
                <p className="text-[12px] text-white">Apagar a credencial deste trabalho? A foto sai deste celular e da nuvem.</p>
                <div className="flex gap-2 mt-2">
                  <button type="button" onClick={remove} className="flex-1 h-9 rounded-full bg-[#ff2e88] text-[#0a0a0a] text-[12px] font-extrabold">Apagar credencial</button>
                  <button type="button" onClick={() => setConfirmDel(false)} className="flex-1 h-9 rounded-full border border-[#333333] text-white text-[12px] font-extrabold">Manter</button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {show && (
        <Suspense fallback={null}>
          <CredentialFullscreen event={current} onClose={() => setShow(false)} />
        </Suspense>
      )}
    </section>
  );
}
