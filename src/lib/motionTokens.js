// Vocabulário de movimento do Backstage Pro — visual All Access (conselho, 02/12/2026).
// Use estes nomes em vez de números soltos. Regras:
// - só transform/opacity (nunca width/height/blur/sombra);
// - "menos movimento" do celular desliga tudo (MotionConfig reducedMotion="user" na raiz);
// - nada se mexe com a credencial aberta na tela, nem em lista longa ao rolar.

export const MOTION = {
  /** Credencial "puxada do cordão" (card do Início): 1 vez por dia. */
  lanyardPull: { type: 'spring', stiffness: 260, damping: 20, mass: 0.9 },
  /** Passe crescendo do Início até a janela do trabalho / tela cheia. */
  passExpand: { type: 'spring', stiffness: 320, damping: 32 },
  /** Toque firme (CHEGUEI, SAÍDA, botões grandes). */
  press: { type: 'spring', stiffness: 500, damping: 30 },
  /** Indicador de aba/filtro deslizando. */
  tabSwitch: { type: 'spring', stiffness: 500, damping: 40 },
  /** Confirmação de salvar (✓). */
  saved: { type: 'spring', stiffness: 420, damping: 22 },
  /** Gaveta/modal entrando por baixo. */
  sheetIn: { type: 'spring', stiffness: 340, damping: 32 },
  /** Gaveta saindo. */
  sheetOut: { duration: 0.18, ease: [0.4, 0, 1, 1] },
  /** Conteúdo trocando (crossfade curto). */
  fade: { duration: 0.12, ease: 'easeOut' },
  /** Item de lista entrando (só na primeira vez). */
  listItem: { duration: 0.2, ease: 'easeOut' },
};

/** Atraso de lista com teto: nunca passa de 6 itens × 30 ms. */
export function listDelay(index, step = 0.03, max = 6) {
  return Math.min(Math.max(0, index), max) * step;
}

/** Variante pronta para item de lista (opacity + y: 8). */
export function listItemMotion(index) {
  return {
    initial: { opacity: 0, y: 8 },
    animate: { opacity: 1, y: 0 },
    transition: { ...MOTION.listItem, delay: listDelay(index) },
  };
}

const LANYARD_KEY = 'bp_lanyard_pull_day';

/**
 * A credencial "puxada do cordão" anima uma vez por dia (decisão do Guih, 02/12/2026).
 * Devolve true só na primeira chamada do dia e já marca o dia.
 */
export function shouldPlayLanyardToday(storage = globalThis.localStorage, today = new Date()) {
  const day = `${today.getFullYear()}-${today.getMonth() + 1}-${today.getDate()}`;
  try {
    if (storage?.getItem(LANYARD_KEY) === day) return false;
    storage?.setItem(LANYARD_KEY, day);
    return true;
  } catch {
    return false;
  }
}
