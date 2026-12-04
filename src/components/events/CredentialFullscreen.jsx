import { useEffect, useState } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X, WifiOff } from 'lucide-react';
import { useFileUrl } from '@/lib/storageFiles';
import { cachedCredentialUrl, cacheCredential } from '@/lib/eventCredential';

const TIP_KEY = 'bp-credencial-dica-brilho';

/**
 * "Mostrar credencial": a foto em tela cheia para quem confere na entrada.
 * Decisões (02/12/2026): fundo branco (o leitor de QR lê melhor), nada se mexe,
 * a tela não apaga (Wake Lock) e o app pede para aumentar o brilho (a web não consegue).
 * Abre a cópia do celular quando não há internet.
 */
export default function CredentialFullscreen({ event, onClose }) {
  const online = useFileUrl(event?.credential_url);
  const [offlineUrl, setOfflineUrl] = useState('');
  const [zoom, setZoom] = useState(false);
  const [tip, setTip] = useState(() => {
    try { return !localStorage.getItem(TIP_KEY); } catch { return true; }
  });

  // Cópia do celular: mostra na hora (sem esperar a internet) e serve de reserva.
  useEffect(() => {
    let alive = true;
    let made = '';
    cachedCredentialUrl(event?.id, event?.credential_url).then((u) => {
      made = u;
      if (alive) setOfflineUrl(u);
      else if (u) URL.revokeObjectURL(u);
    });
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [event?.id, event?.credential_url]);

  // Abriu com internet e não havia cópia: guarda agora para a próxima vez.
  useEffect(() => {
    if (online && !offlineUrl && event?.id) cacheCredential(event.id, event.credential_url);
  }, [online, offlineUrl, event?.id, event?.credential_url]);

  // Tela acesa enquanto a credencial está aberta.
  useEffect(() => {
    let lock = null;
    let cancelled = false;
    const request = async () => {
      try {
        if (document.visibilityState === 'visible' && navigator.wakeLock?.request) {
          lock = await navigator.wakeLock.request('screen');
          if (cancelled) lock?.release?.();
        }
      } catch { /* sem permissão ou sem suporte: segue sem */ }
    };
    request();
    const onVis = () => { if (document.visibilityState === 'visible') request(); };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      lock?.release?.().catch?.(() => {});
    };
  }, []);

  const src = offlineUrl || online;
  const date = String(event?.start_date || '').slice(0, 10).split('-').reverse().join('/');

  const closeTip = () => {
    setTip(false);
    try { localStorage.setItem(TIP_KEY, '1'); } catch { /* modo privado */ }
  };

  // Diálogo Radix de verdade: aberto de dentro da janela do trabalho, vira a camada de cima
  // (toque, foco e Esc funcionam). Antes era um portal solto e o toque ficava bloqueado (revisão Codex, PR #37).
  return (
    <DialogPrimitive.Root open onOpenChange={(o) => { if (!o) onClose?.(); }}>
    <DialogPrimitive.Portal>
    <DialogPrimitive.Content
      aria-describedby={undefined}
      className="fixed inset-0 z-[200] bg-white text-[#0a0a0a] flex flex-col outline-none"
      style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
      data-testid="credential-fullscreen"
    >
      <DialogPrimitive.Title className="sr-only">{`Credencial de ${event?.title || 'trabalho'}`}</DialogPrimitive.Title>
      <header className="flex items-start gap-3 px-4 pt-3 pb-2">
        <div className="min-w-0 flex-1">
          <p className="font-poster text-[26px] leading-[0.95] uppercase break-words">{event?.title || 'Credencial'}</p>
          {date && <p className="font-tag text-[12px] font-bold tracking-[0.12em] mt-1">{date}</p>}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="h-12 px-4 rounded-full bg-[#0a0a0a] text-white font-extrabold text-sm flex items-center gap-1.5 shrink-0"
        >
          <X className="w-5 h-5" /> Fechar
        </button>
      </header>

      {tip && (
        <button type="button" onClick={closeTip} className="mx-4 mb-2 rounded-xl bg-[#0a0a0a] text-white text-[13px] font-bold px-3 py-2.5 text-left">
          Aumente o brilho do celular para a leitura do QR. <span className="text-[#ffd400]">Entendi</span>
        </button>
      )}

      <div className="flex-1 min-h-0 overflow-auto flex items-center justify-center px-2" style={{ touchAction: 'pinch-zoom pan-x pan-y' }}>
        {src ? (
          <img
            src={src}
            alt="Foto da credencial"
            onClick={() => setZoom((z) => !z)}
            className={zoom ? 'max-w-none w-[200%]' : 'max-w-full max-h-full object-contain'}
            draggable={false}
          />
        ) : (
          <div className="text-center px-6">
            <WifiOff className="w-8 h-8 mx-auto mb-2" />
            <p className="font-bold">Abrindo a credencial…</p>
            <p className="text-sm text-[#444] mt-1">Sem internet e sem cópia no celular, ela não abre. Abra uma vez com internet antes do show.</p>
          </div>
        )}
      </div>
      {src && <p className="text-center text-[12px] font-bold text-[#444] py-2">Toque na foto para ampliar</p>}
    </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
