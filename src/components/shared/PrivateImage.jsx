import { useFileUrl } from '@/lib/storageFiles';

/**
 * <img> que também abre arquivo do bucket privado (troca por link temporário).
 * Enquanto o link não fica pronto, mostra um quadro vazio do mesmo tamanho.
 */
export default function PrivateImage({ src, alt = '', className = '', ...rest }) {
  const href = useFileUrl(src);
  if (!href) {
    return <span role="img" aria-label={alt || 'Imagem carregando'} className={`block bg-[#161616] animate-pulse ${className}`} />;
  }
  return <img src={href} alt={alt} className={className} {...rest} />;
}
