import {
  BRAZIL_STATE_NAMES,
  inferCityFromLocation,
  inferStateFromLocation,
  normalizeCityName,
  normalizeStateCode,
} from './parseEventLocation';
import { lookupCityCoordsInState, stripAccents } from './brazilCityCoords';
import { calculateEventReceivableAmount, isDoneEvent, isReceivableEvent } from './eventFinance';
import { getEventReceivedAmount } from './financeMetrics';

/**
 * "Minha estrada" (Mapa): uma conta só para a lista e para o mapa (antes contavam cidades
 * de jeitos diferentes). Conselho 30/11 + 2º estudo 03/12/2026.
 * - Só trabalho que já aconteceu e não foi cancelado (isDoneEvent).
 * - Cidade: a do trabalho; sem ela, a que dá para ler do endereço; sem nada, o estado.
 * - Por cidade: shows, recebido, a receber e km em linha reta a partir da cidade base do Perfil.
 */

const money = (n) => Math.round((Number(n) || 0) * 100) / 100;

export function eventYear(ev) {
  const d = String(ev?.start_date || ev?.event_date || '').slice(0, 4);
  return /^\d{4}$/.test(d) ? d : null;
}

/** Distância em linha reta (km) entre dois pontos [lat, lng]. */
export function haversineKm(a, b) {
  if (!a || !b) return null;
  const R = 6371;
  const toRad = (x) => (x * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}

/** Chave e nome da cidade de um trabalho, do mesmo jeito que o mapa desenha. */
export function eventCityRef(ev) {
  let uf = normalizeStateCode(ev?.location_state);
  if (!uf) uf = inferStateFromLocation(ev?.location);
  let name = normalizeCityName(ev?.location_city || inferCityFromLocation(ev?.location) || '');
  const onlyState = !name && Boolean(uf);
  if (!name && uf) name = BRAZIL_STATE_NAMES[uf] || uf;
  if (!name && !uf) return null;
  const id = stripAccents(name).toLowerCase();
  return { key: uf ? `${uf}:${id}` : id, name, uf: uf || '', onlyState };
}

/** Coordenada da cidade base do Perfil: tabela de cidades; senão, um trabalho seu nessa cidade com GPS. */
export function resolveBaseCoords(profile, events = []) {
  const city = String(profile?.city || '').trim();
  if (!city) return null;
  const uf = normalizeStateCode(profile?.state);
  const fromTable = lookupCityCoordsInState(city, uf);
  if (fromTable) return fromTable;
  const id = stripAccents(city).toLowerCase();
  const hit = (events || []).find((ev) => {
    const ref = eventCityRef(ev);
    return ref && ref.name && stripAccents(ref.name).toLowerCase() === id && (!uf || ref.uf === uf)
      && ev.location_lat != null && ev.location_lng != null;
  });
  return hit ? [Number(hit.location_lat), Number(hit.location_lng)] : null;
}

export function buildRoadStats(events = [], { workByEvent = {}, year = 'all', base = null, baseCity = '' } = {}) {
  const baseId = baseCity ? stripAccents(String(baseCity)).toLowerCase().trim() : '';
  const done = (events || []).filter((ev) => isDoneEvent(ev));
  const years = [...new Set(done.map(eventYear).filter(Boolean))].sort().reverse();
  const inYear = year === 'all' ? done : done.filter((ev) => eventYear(ev) === year);

  const map = new Map();
  let semCidade = 0;
  // Dinheiro do ano inteiro, com ou sem cidade (revisão Codex, PR #38): só o mapa depende do local.
  let totalReceived = 0;
  let totalToReceive = 0;
  for (const ev of inYear) {
    const w = workByEvent[ev.id] || [];
    if (ev.payment_status === 'paid') totalReceived += getEventReceivedAmount(ev, w);
    else if (isReceivableEvent(ev)) totalToReceive += calculateEventReceivableAmount(ev, w);
    const ref = eventCityRef(ev);
    if (!ref) {
      semCidade += 1;
      continue;
    }
    if (!map.has(ref.key)) {
      map.set(ref.key, { key: ref.key, name: ref.name, uf: ref.uf, onlyState: ref.onlyState, shows: [], received: 0, toReceive: 0, gps: [] });
    }
    const c = map.get(ref.key);
    c.shows.push(ev);
    const work = workByEvent[ev.id] || [];
    if (ev.payment_status === 'paid') c.received += getEventReceivedAmount(ev, work);
    else if (isReceivableEvent(ev)) c.toReceive += calculateEventReceivableAmount(ev, work);
    if (ev.location_lat != null && ev.location_lng != null) c.gps.push([Number(ev.location_lat), Number(ev.location_lng)]);
  }

  const cities = [...map.values()].map((c) => {
    const coords = c.gps.length
      ? [c.gps.reduce((s, p) => s + p[0], 0) / c.gps.length, c.gps.reduce((s, p) => s + p[1], 0) / c.gps.length]
      : c.onlyState ? null : lookupCityCoordsInState(c.name, c.uf);
    const shows = [...c.shows].sort((a, b) => String(b.start_date || '').localeCompare(String(a.start_date || '')));
    return {
      key: c.key, name: c.name, uf: c.uf, onlyState: c.onlyState,
      shows, count: shows.length, lastDate: shows[0]?.start_date || null,
      received: money(c.received), toReceive: money(c.toReceive),
      // A própria cidade base conta 0 km (o GPS do local do show não vira "6 km").
      coords, km: baseId && stripAccents(c.name).toLowerCase() === baseId ? 0 : base && coords ? haversineKm(base, coords) : null,
    };
  }).sort((a, b) => b.count - a.count || b.received - a.received || a.name.localeCompare(b.name, 'pt-BR'));

  const withKm = cities.filter((c) => c.km != null && c.km > 0);
  const farthest = withKm.reduce((best, c) => (!best || c.km > best.km ? c : best), null);
  return {
    years,
    cities,
    totals: {
      shows: inYear.length,
      cities: cities.length,
      states: new Set(cities.map((c) => c.uf).filter(Boolean)).size,
      received: money(totalReceived),
      toReceive: money(totalToReceive),
      semCidade,
    },
    farthest,
    // Para o mapa desenhar só o ano escolhido.
    events: inYear,
  };
}
