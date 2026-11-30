/** Texto para o PDF do fechamento (react-pdf com Helvetica). */

const SYMBOLS = { '→': ' para ', '←': ' de ', '↔': ' / ', '⇒': ' para ', '✓': 'ok', '✔': 'ok', '•': '-' };
export function pdfText(value) {
  return String(value ?? '')
    .replace(/[→←↔⇒✓✔•]/g, (c) => SYMBOLS[c])
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** Nome curto do local para as linhas ("Museu Oscar Niemeyer - R. ..., Centro" → "Museu Oscar Niemeyer"). */
export function shortVenue(location) {
  const first = String(location || '').split(/\s[-–—]\s|,|\|/)[0].trim();
  if (!first) return '-';
  return first.length > 28 ? `${first.slice(0, 27).trim()}…` : first;
}

