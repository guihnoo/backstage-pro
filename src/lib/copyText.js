/**
 * Copia texto com plano B. O navegador dentro do WhatsApp/Instagram às vezes não tem
 * `navigator.clipboard` (ou nega): antes o app dizia "copiado" sem copiar nada.
 * Devolve true só quando copiou de verdade.
 */
export async function copyText(text) {
  const value = String(text ?? '');
  if (!value) return false;
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    /* cai no plano B */
  }
  try {
    if (typeof document === 'undefined') return false;
    const area = document.createElement('textarea');
    area.value = value;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    area.setSelectionRange(0, value.length);
    const ok = document.execCommand?.('copy') === true;
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}
