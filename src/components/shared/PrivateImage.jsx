import { ImageOff } from 'lucide-react';
import { useFileUrlState } from '@/lib/storageFiles';

/**
 * <img> que também abre arquivo do bucket privado (troca por link temporário).
 * Enquanto o link não fica pronto, mostra um quadro vazio do mesmo tamanho.
 * Sem internet (ou sem permissão), mostra um aviso em vez de ficar carregando para sempre.
 */
export default function PrivateImage({ src, alt = '', className = '', ...rest }) {
  const { url: href, status } = useFileUrlState(src);
  if (status === 'failed') {
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    return (
      <span
        role="img"
        aria-label={alt ? `${alt}: não abriu` : 'Imagem não abriu'}
        className={`flex flex-col items-center justify-center gap-1 bg-[#161616] text-[#9a9a9a] text-[11px] font-semibold text-center px-2 ${className}`}
      >
        <ImageOff className="w-4 h-4" aria-hidden="true" />
        {offline ? 'Abre quando voltar a internet' : 'Não deu para abrir agora'}
      </span>
    );
  }
  if (!href) {
    return <span role="img" aria-label={alt || 'Imagem carregando'} className={`block bg-[#161616] animate-pulse ${className}`} />;
  }
  return <img src={href} alt={alt} className={className} {...rest} />;
}
