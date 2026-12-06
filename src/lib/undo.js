/**
 * "Desfazer" das ações de dinheiro (decisão do conselho, 06/12/2026): antes de gravar, guarda os
 * valores que a gravação vai trocar; o aviso com "Desfazer" grava esses valores de volta.
 */

/** Por quanto tempo o aviso com "Desfazer" fica na tela. */
export const UNDO_WINDOW_MS = 8000;

/**
 * Valores atuais do registro para cada campo que `update` vai trocar.
 * Campo ausente vira null (assim o desfazer limpa o que a ação preencheu).
 */
export function snapshotBefore(record, update) {
  const prev = {};
  for (const key of Object.keys(update || {})) {
    const value = record?.[key];
    prev[key] = value === undefined ? null : value;
  }
  return prev;
}
