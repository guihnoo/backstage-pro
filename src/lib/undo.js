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

/**
 * Desfaz uma lista de gravações sem parar no primeiro erro. Se alguma falhar, lança um erro com
 * `retry()` que tenta de novo só as que faltaram (o aviso mostra "Tentar de novo").
 * `restore(item)` grava os valores de antes de um item.
 */
export async function undoAll(items, restore) {
  const falhas = [];
  for (const item of items) {
    try {
      await restore(item);
    } catch (err) {
      falhas.push({ item, err });
    }
  }
  if (falhas.length) {
    const err = new Error(`${falhas.length} de ${items.length} não voltaram: ${falhas[0].err?.message || 'erro'}`);
    err.retry = () => undoAll(falhas.map((f) => f.item), restore);
    throw err;
  }
}

/**
 * Para registros de horas (daily_work): o salvamento descarta null, então os campos que eram
 * vazios antes vão em `__clear` para o banco limpá-los de volta (ex.: hora de saída).
 */
export function withClears(before) {
  const clear = Object.keys(before || {}).filter((k) => before[k] === null);
  return clear.length ? { ...before, __clear: clear } : { ...before };
}

