/**
 * Roadie — trechos do manual do app que combinam com a pergunta ("como faço X?").
 * Busca simples por palavras (sem rede): os melhores trechos vão no contexto da IA,
 * para ela explicar o caminho certo e oferecer o botão da tela.
 */
import { USER_MANUAL_SECTIONS } from '../userManualContent';

const STOP = new Set([
  'a', 'o', 'as', 'os', 'de', 'da', 'do', 'das', 'dos', 'e', 'em', 'no', 'na', 'nos', 'nas', 'um', 'uma',
  'para', 'pra', 'por', 'com', 'que', 'como', 'faco', 'faz', 'fazer', 'eu', 'meu', 'minha', 'onde', 'qual',
  'quero', 'posso', 'tem', 'ter', 'se', 'me', 'mais', 'é', 'e', 'ao', 'aos', 'isso', 'esse', 'essa', 'app',
]);

export function palavras(texto) {
  return String(texto || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP.has(w));
}

/** Raiz curta para casar plural/conjugação ("despesas" ~ "despesa", "lancar" ~ "lancamento"). */
const raiz = (w) => w.slice(0, Math.max(4, Math.min(6, w.length - 1)));

/**
 * @returns {Array<{secao:string, titulo:string, texto:string, tela:string|null}>} até `limit` trechos
 */
export function manualSnippets(pergunta, { limit = 4, sections = USER_MANUAL_SECTIONS } = {}) {
  const q = palavras(pergunta).map(raiz);
  if (!q.length) return [];
  const scored = [];
  for (const sec of sections || []) {
    for (const item of sec.items || []) {
      const titulo = palavras(`${sec.title} ${item.heading}`).map(raiz);
      const corpo = palavras(item.body).map(raiz);
      let score = 0;
      for (const w of q) {
        if (titulo.includes(w)) score += 3;
        if (corpo.includes(w)) score += 1;
      }
      if (score > 0) {
        scored.push({ score, secao: sec.title, titulo: item.heading, texto: item.body, tela: sec.route || null });
      }
    }
  }
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ score: _s, ...rest }) => rest);
}
