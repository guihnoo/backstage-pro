/** Utilitários compartilhados da camada offline. */

import { isAppOnline, markConnectivityOffline } from './connectivityStore';

export function isBrowserOffline() {
  return !isAppOnline();
}

export function isNetworkError(err) {
  if (!err) return false;
  const msg = String(err.message || err).toLowerCase();
  const networkLike =
    isBrowserOffline() ||
    msg.includes('failed to fetch') ||
    msg.includes('network') ||
    msg.includes('load failed') ||
    msg.includes('networkerror') ||
    msg.includes('não foi possível conectar') ||
    err.name === 'TypeError';

  if (networkLike && !isBrowserOffline()) {
    markConnectivityOffline('request-failed');
  }

  return networkLike;
}

export function newTempId() {
  return crypto.randomUUID();
}

export function stampOfflineRow(row, tempId) {
  return {
    ...row,
    id: tempId,
    _offlinePending: true,
    _offlineTempId: tempId,
    _offlineUpdatedAt: new Date().toISOString(),
  };
}

/**
 * Campos com dois nomes na cópia local (o mapeamento guarda os dois). Se a alteração trouxer
 * qualquer um deles, os dois nomes antigos saem antes de juntar — senão o nome "oficial" antigo
 * ganharia do apelido novo (ex.: tela de horas manda `work_date`, a cópia já tinha `date`).
 */
const ALIAS_PAIRS = {
  daily_work: [['date', 'work_date'], ['total_hours', 'hours_worked'], ['notes', 'description']],
  events: [['start_date', 'event_date']],
  expenses: [['expense_date', 'date']],
};

/** Junta uma alteração (só os campos que mudaram) por cima da cópia guardada no celular. */
export function mergeOfflinePatch(entity, previous, payload) {
  const base = { ...(previous || {}) };
  for (const pair of ALIAS_PAIRS[entity] || []) {
    if (pair.some((k) => payload && Object.prototype.hasOwnProperty.call(payload, k))) {
      pair.forEach((k) => delete base[k]);
    }
  }
  return { ...base, ...(payload || {}) };
}

/**
 * Mescla fila pendente sobre linhas espelhadas para exibição offline.
 */
export function applyQueueToRows(rows, queueItems, entity, mapRow) {
  const byId = new Map((rows || []).map((r) => [r.id, { ...r }]));

  queueItems
    .filter((q) => q.entity === entity)
    .forEach((item) => {
      if (item.op === 'create') {
        const id = item.tempId || item.recordId;
        const base = byId.get(id) || {};
        byId.set(
          id,
          mapRow(
            stampOfflineRow(
              {
                ...item.payload,
                ...base,
                user_id: item.userId,
                id,
              },
              id
            )
          )
        );
      } else if (item.op === 'update') {
        const id = item.recordId;
        const prev = byId.get(id) || { id, user_id: item.userId };
        byId.set(id, mapRow({ ...mergeOfflinePatch(entity, prev, item.payload), id, _offlinePending: true }));
      } else if (item.op === 'delete') {
        byId.delete(item.recordId);
      }
    });

  return Array.from(byId.values());
}

export const OFFLINE_SYNC_EVENT = 'backstage:offline-sync-complete';
export const OFFLINE_QUEUE_EVENT = 'backstage:offline-queue-changed';

export function notifyQueueChanged() {
  window.dispatchEvent(new CustomEvent(OFFLINE_QUEUE_EVENT));
}

export function notifySyncComplete(detail) {
  window.dispatchEvent(new CustomEvent(OFFLINE_SYNC_EVENT, { detail }));
}
