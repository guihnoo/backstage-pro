import { Component, useCallback, useMemo, useRef, useState } from 'react';
import { m as motion, AnimatePresence } from 'framer-motion';
import { Map, MapPin, HelpCircle } from 'lucide-react';
import brazilMap from '@svg-maps/brazil';
import {
  BRAZIL_STATE_NAMES,
  inferCityFromLocation,
  inferStateFromLocation,
  normalizeCityName,
  normalizeStateCode,
} from '@/lib/parseEventLocation';
import { latlngToSvg, STATE_CENTROIDS } from '@/lib/brazilMapProjection';
import { lookupCityCoords, stripAccents } from '@/lib/brazilCityCoords';
import { requestMapTour } from '@/lib/appTourBus';
import { isDoneEvent } from '@/lib/eventFinance';
import { Link } from 'react-router-dom';
import { useCategoryTheme } from '@/lib/useCategoryTheme';
import {
  buildClientMap,
  getEventDisplay,
  resolveClientForEvent,
} from '@/lib/eventDisplay';

class BrazilMapErrorBoundary extends Component {
  state = { hasError: false };
  static getDerivedStateFromError() { return { hasError: true }; }
  render() {
    if (this.state.hasError) {
      return (
        <div className="rounded-xl border border-[#2a2a2a] bg-[#161616] p-6 text-center text-sm text-[#a8a8a8]">
          Mapa indisponível — recarregue a página.
        </div>
      );
    }
    return this.props.children;
  }
}

const STATE_NAMES = {
  ...BRAZIL_STATE_NAMES,
  ...Object.fromEntries(brazilMap.locations.map((loc) => [loc.id.toUpperCase(), loc.name])),
};


function jitterFromKey(key, base, spread = 14) {
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) | 0;
  }
  const angle = ((hash % 360) * Math.PI) / 180;
  const radius = (Math.abs(hash) % spread) + 5;
  return {
    x: base.x + Math.cos(angle) * radius,
    y: base.y + Math.sin(angle) * radius,
  };
}

function resolveCityCoords({ cityName, uf, cityKey, lat, lng }) {
  if (lat != null && lng != null) {
    return latlngToSvg(Number(lat), Number(lng));
  }
  const fallback = lookupCityCoords(cityName);
  if (fallback) return latlngToSvg(fallback[0], fallback[1]);
  if (uf && STATE_CENTROIDS[uf]) {
    return jitterFromKey(cityKey, STATE_CENTROIDS[uf]);
  }
  return null;
}

function eventLabel(ev, clientMap) {
  const client = resolveClientForEvent(ev, clientMap);
  const { companyName, eventName, showEventSubtitle } = getEventDisplay(ev, client);
  if (showEventSubtitle) return `${companyName} · ${eventName}`;
  return companyName;
}

function hexToRgb(hex) {
  const h = String(hex || '#A64AFF').replace('#', '');
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
  };
}

function rgbaHex(hex, alpha) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

// showTitle=false: a tela Minha estrada ja tem o titulo grande em cima.
function BrazilVisitedMapInner({ events = [], clients = [], showTitle = true }) {
  const theme = useCategoryTheme();
  const primary = theme.primaryHex;
  const accent = theme.accentHex;
  const clientMap = useMemo(() => buildClientMap(clients), [clients]);
  const [activeUf, setActiveUf] = useState(null);
  const [pinnedCityKey, setPinnedCityKey] = useState(null);
  const [hoverCityKey, setHoverCityKey] = useState(null);

  // Só onde você já trabalhou: show que já aconteceu e não foi cancelado
  const activeEvents = useMemo(
    () => events.filter((ev) => isDoneEvent(ev)),
    [events]
  );

  const { visited, countsByState, cities, citiesByState, latestCityKey, sortedCityEntries } = useMemo(() => {
    const stateSet = new Set();
    const stateCounts = {};
    const cityMap = {};
    const byState = {};
    let latestDate = null;
    let latestKey = null;

    for (const ev of events) {
      if (!isDoneEvent(ev)) continue;

      let uf = normalizeStateCode(ev.location_state);
      if (!uf) uf = inferStateFromLocation(ev.location);

      if (uf) {
        stateSet.add(uf);
        stateCounts[uf] = (stateCounts[uf] || 0) + 1;
      }

      let cityName = normalizeCityName(
        ev.location_city || inferCityFromLocation(ev.location) || ''
      );
      if (!cityName && uf) {
        cityName = STATE_NAMES[uf] || uf;
      }
      if (!cityName && !uf) continue;

      // Mesma cidade com/sem acento ou maiúscula vira um ponto só.
      const cityId = stripAccents(cityName).toLowerCase();
      const cityKey = uf ? `${uf}:${cityId}` : cityId;
      const evDate = ev.start_date || ev.end_date || null;

      const coords = resolveCityCoords({
        cityName,
        uf,
        cityKey,
        lat: ev.location_lat,
        lng: ev.location_lng,
      });

      if (!cityMap[cityKey]) {
        cityMap[cityKey] = {
          key: cityKey,
          name: cityName,
          uf,
          coords,
          count: 0,
          lastDate: null,
          events: [],
        };
      }
      cityMap[cityKey].count += 1;
      cityMap[cityKey].events.push({
        id: ev.id,
        title: eventLabel(ev, clientMap),
        date: evDate,
      });
      if (evDate && (!cityMap[cityKey].lastDate || evDate > cityMap[cityKey].lastDate)) {
        cityMap[cityKey].lastDate = evDate;
      }
      if (coords && !cityMap[cityKey].coords) {
        cityMap[cityKey].coords = coords;
      }

      if (uf) {
        if (!byState[uf]) byState[uf] = [];
        if (!byState[uf].includes(cityKey)) byState[uf].push(cityKey);
      }

      if (evDate && (!latestDate || evDate > latestDate)) {
        latestDate = evDate;
        latestKey = cityKey;
      }
    }

    for (const entry of Object.values(cityMap)) {
      if (!entry.coords) {
        entry.coords = resolveCityCoords({
          cityName: entry.name,
          uf: entry.uf,
          cityKey: entry.key,
        });
      }
      entry.events.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    }

    const sortedCityEntries = Object.entries(cityMap).sort(
      (a, b) => b[1].count - a[1].count || a[1].name.localeCompare(b[1].name, 'pt-BR')
    );

    return {
      visited: stateSet,
      countsByState: stateCounts,
      cities: cityMap,
      citiesByState: byState,
      latestCityKey: latestKey,
      sortedCityEntries,
    };
  }, [events, clientMap]);

  const totalStates = brazilMap.locations.length;
  const stateCount = visited.size;
  const cityCount = Object.keys(cities).length;
  const pct = Math.round((stateCount / totalStates) * 100);
  const focus = activeUf && visited.has(activeUf) ? activeUf : null;

  const focusCities = focus && citiesByState[focus]
    ? citiesByState[focus].map((k) => cities[k]).filter(Boolean).sort((a, b) => b.count - a.count)
    : [];

  const activeCityKey = pinnedCityKey || hoverCityKey;
  const activeCityData = activeCityKey ? cities[activeCityKey] : null;

  const listFilterUf = focus;
  const visibleCityEntries = listFilterUf
    ? sortedCityEntries.filter(([, c]) => c.uf === listFilterUf)
    : sortedCityEntries;

  const cityDots = Object.entries(cities).filter(([, c]) => c.coords);

  const cityListRef = useRef(null);

  // ── Zoom ──────────────────────────────────────────────────────────────────
  const SVG_W = 613, SVG_H = 639;
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });

  const vbW = SVG_W / zoom;
  const vbH = SVG_H / zoom;
  const dynamicViewBox = `${pan.x} ${pan.y} ${vbW} ${vbH}`;

  const zoomAt = useCallback((newZoom, cx, cy) => {
    const z = Math.max(1, Math.min(6, newZoom));
    const w = SVG_W / z;
    const h = SVG_H / z;
    setZoom(z);
    setPan({
      x: Math.max(0, Math.min(cx - w / 2, SVG_W - w)),
      y: Math.max(0, Math.min(cy - h / 2, SVG_H - h)),
    });
  }, []);

  const resetZoom = useCallback(() => { setZoom(1); setPan({ x: 0, y: 0 }); }, []);

  const handleWheel = useCallback((e) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.6 : -0.6;
    zoomAt(zoom + delta, pan.x + vbW / 2, pan.y + vbH / 2);
  }, [zoom, pan.x, pan.y, vbW, vbH, zoomAt]);
  // ──────────────────────────────────────────────────────────────────────────

  const selectCity = (key) => {
    const isDeselect = pinnedCityKey === key;
    setPinnedCityKey(isDeselect ? null : key);
    const city = cities[key];
    if (isDeselect) {
      if (city?.uf && STATE_CENTROIDS[city.uf]) {
        zoomAt(2.5, STATE_CENTROIDS[city.uf].x, STATE_CENTROIDS[city.uf].y);
      } else {
        resetZoom();
      }
      return;
    }
    if (city?.uf) setActiveUf(city.uf);
    if (city?.coords) zoomAt(4, city.coords.x, city.coords.y);
    requestAnimationFrame(() => {
      cityListRef.current
        ?.querySelector(`[data-city-key="${CSS.escape(key)}"]`)
        ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
  };

  const selectState = (uf) => {
    setPinnedCityKey(null);
    if (activeUf === uf) {
      setActiveUf(null);
      resetZoom();
    } else {
      setActiveUf(uf);
      const c = STATE_CENTROIDS[uf];
      if (c) zoomAt(2.5, c.x, c.y);
    }
  };

  return (
    <div
      className="rounded-2xl border border-[#222222] bg-[#161616] p-4"
      data-tour="reports-map"
      data-testid="brazil-visited-map"
    >
      {/* Header (All Access) */}
      <div className="flex items-end justify-between mb-1 gap-3 flex-wrap">
        {showTitle ? (
          <div>
            <div className="font-tag text-[11px] tracking-[2px] text-[#a8a8a8]">ONDE VOCÊ JÁ TRABALHOU</div>
            <h3 className="font-poster text-[26px] leading-none text-white flex items-center gap-2 mt-1">
              <Map className="w-5 h-5 text-[#ffd400]" />
              MINHA TURNÊ
            </h3>
          </div>
        ) : (
          <div className="font-tag text-[11px] tracking-[2px] text-[#a8a8a8] flex items-center gap-1.5">
            <Map className="w-4 h-4 text-[#ffd400]" /> MAPA
          </div>
        )}
        <div className="flex items-center gap-2 text-xs font-tag flex-wrap justify-end">
          <button
            type="button"
            onClick={() => requestMapTour()}
            className="inline-flex items-center gap-1 text-[10px] text-[#888888] transition-colors font-sans normal-case tracking-normal bp-hover-primary"
            aria-label="Como usar o mapa interativo"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            Como usar
          </button>
          <span style={{ color: primary }}>{stateCount}/{totalStates} estados · {pct}%</span>
          {cityCount > 0 && (
            <>
              <span className="text-[#888888]">·</span>
              <span style={{ color: accent }}>{cityCount} {cityCount === 1 ? 'cidade' : 'cidades'}</span>
            </>
          )}
        </div>
      </div>
      <p className="text-[11px] text-[#888888] mb-3">
        Estados e cidades com eventos cadastrados. Toque no mapa ou na lista para ver detalhes.
      </p>

      {/* SVG Map */}
      <div className="relative">
        {/* Controles de zoom */}
        {stateCount > 0 && (
          <div className="absolute top-2 right-2 z-10 flex flex-col gap-1">
            <button
              type="button"
              onClick={() => zoomAt(zoom + 0.8, pan.x + vbW / 2, pan.y + vbH / 2)}
              disabled={zoom >= 6}
              className="w-7 h-7 rounded-md bg-[#1f1f1f] border border-[#2a2a2a] text-[#e0e0e0] hover:text-white hover:bg-[#2a2a2a] text-base font-bold flex items-center justify-center backdrop-blur disabled:opacity-30 select-none"
              aria-label="Aproximar"
            >+</button>
            <button
              type="button"
              onClick={() => zoomAt(zoom - 0.8, pan.x + vbW / 2, pan.y + vbH / 2)}
              disabled={zoom <= 1}
              className="w-7 h-7 rounded-md bg-[#1f1f1f] border border-[#2a2a2a] text-[#e0e0e0] hover:text-white hover:bg-[#2a2a2a] text-base font-bold flex items-center justify-center backdrop-blur disabled:opacity-30 select-none"
              aria-label="Afastar"
            >−</button>
            {zoom > 1.05 && (
              <button
                type="button"
                onClick={resetZoom}
                className="w-7 h-7 rounded-md bg-[#1f1f1f] border border-[#2a2a2a] text-[#a8a8a8] hover:text-white hover:bg-[#2a2a2a] text-[9px] font-semibold flex items-center justify-center backdrop-blur select-none"
                aria-label="Ver Brasil completo"
              >fit</button>
            )}
          </div>
        )}
        <svg
          viewBox={dynamicViewBox}
          className="w-full h-auto max-h-[min(52vh,360px)] mx-auto"
          role="img"
          aria-label="Mapa interativo do Brasil com estados e cidades visitadas"
          onWheel={handleWheel}
          style={{ touchAction: 'none', cursor: zoom > 1 ? 'grab' : 'default' }}
        >
          {/* State fills */}
          {brazilMap.locations.map((loc) => {
            const uf = loc.id.toUpperCase();
            const active = visited.has(uf);
            const isFocus = focus === uf;

            return (
              <motion.path
                key={loc.id}
                d={loc.path}
                initial={false}
                animate={{
                  fill: active
                    ? isFocus
                      ? rgbaHex(primary, 0.55)
                      : rgbaHex(primary, 0.28)
                    : 'rgba(34, 34, 34, 0.9)',
                  stroke: active
                    ? isFocus
                      ? rgbaHex(primary, 1)
                      : rgbaHex(primary, 0.65)
                    : 'rgba(68, 68, 68, 0.9)',
                  strokeWidth: isFocus ? 1.4 : 0.8,
                }}
                transition={{ duration: 0.2 }}
                className="cursor-pointer outline-none"
                onMouseEnter={() => active && setActiveUf(uf)}
                onMouseLeave={() => !pinnedCityKey && setActiveUf(null)}
                onFocus={() => active && setActiveUf(uf)}
                onBlur={() => !pinnedCityKey && setActiveUf(null)}
                onClick={() => active && selectState(uf)}
                tabIndex={active ? 0 : -1}
                aria-label={`${loc.name}${active ? `, ${countsByState[uf]} evento(s)` : ', não visitado'}`}
              />
            );
          })}

          {/* City dots */}
          {cityDots.map(([key, city]) => {
            const { x, y } = city.coords;
            const isLatest = key === latestCityKey;
            const isActiveCity = key === activeCityKey;
            const r = Math.min(8, 3 + Math.log2(city.count + 1));

            return (
              <g
                key={key}
                onMouseEnter={() => setHoverCityKey(key)}
                onMouseLeave={() => setHoverCityKey(null)}
                onClick={() => selectCity(key)}
                className="cursor-pointer"
                style={{ isolation: 'isolate' }}
              >
                {/* Pulse ring for latest / focused */}
                {(isLatest || isActiveCity) && (
                  <motion.circle
                    cx={x}
                    cy={y}
                    r={r + 4}
                    fill="none"
                    stroke={isLatest ? rgbaHex(accent, 0.6) : rgbaHex(primary, 0.5)}
                    strokeWidth={1}
                    initial={{ r: r + 3, opacity: 0.7 }}
                    animate={{ r: [r + 3, r + 7, r + 3], opacity: [0.7, 0, 0.7] }}
                    transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
                  />
                )}
                {/* Outer glow */}
                <circle
                  cx={x}
                  cy={y}
                  r={r + 2}
                  fill={isLatest ? rgbaHex(accent, 0.25) : rgbaHex(primary, 0.15)}
                />
                {/* Main dot */}
                <motion.circle
                  cx={x}
                  cy={y}
                  r={r}
                  fill={isLatest ? rgbaHex(accent, 0.95) : `${primary}eb`}
                  initial={{ r }}
                  animate={isActiveCity ? { r: r * 1.4 } : { r }}
                  transition={{ type: 'spring', stiffness: 400, damping: 20 }}
                  style={{ filter: `drop-shadow(0 0 ${r * 1.2}px ${isLatest ? accent : primary})` }}
                />
              </g>
            );
          })}
        </svg>

      </div>

      {/* Painel de informações abaixo do mapa — sem sobreposição */}
      <AnimatePresence>
        {(activeCityData || focus) && (
          <motion.div
            key={activeCityData ? `city-${activeCityKey}` : `state-${focus}`}
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15 }}
            className="mt-2 rounded-lg border bg-[#161616] px-3 py-2.5 text-xs"
            style={{ borderColor: `${primary}40` }}
          >
            {activeCityData ? (
              <div className="flex items-start gap-2">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-0.5">
                    <span className="font-semibold text-white">{activeCityData.name}</span>
                    {activeCityData.uf && (
                      <span className="text-[#a8a8a8] text-[10px]">{STATE_NAMES[activeCityData.uf] || activeCityData.uf}</span>
                    )}
                    <span style={{ color: primary }}>{activeCityData.count} evento{activeCityData.count === 1 ? '' : 's'}</span>
                    {activeCityKey === latestCityKey && (
                      <span className="text-[10px]" style={{ color: accent }}>★ mais recente</span>
                    )}
                  </div>
                  {activeCityData.lastDate && (
                    <p className="text-[#888888] text-[10px]">
                      Última vez:{' '}
                      {new Date(activeCityData.lastDate + 'T12:00:00').toLocaleDateString('pt-BR', {
                        day: '2-digit', month: 'short', year: 'numeric',
                      })}
                    </p>
                  )}
                  {activeCityData.events?.length > 0 && (
                    <div className="mt-1.5 pt-1.5 border-t border-[#2a2a2a] flex flex-wrap gap-x-3 gap-y-0.5">
                      {activeCityData.events.slice(0, 6).map((item) => (
                        <span key={item.id || item.title} className="text-[#c8c8c8] truncate text-[11px]">{item.title}</span>
                      ))}
                      {activeCityData.events.length > 6 && (
                        <span className="text-[#888888] text-[10px]">+{activeCityData.events.length - 6} mais</span>
                      )}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => { setPinnedCityKey(null); resetZoom(); }}
                  className="text-[#888888] hover:text-white flex-shrink-0 text-lg leading-none mt-[-2px]"
                  aria-label="Fechar"
                >×</button>
              </div>
            ) : (
              <div className="flex items-start gap-2">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-0.5">
                    <span className="font-semibold" style={{ color: primary }}>{STATE_NAMES[focus]}</span>
                    <span className="text-[#a8a8a8]">{countsByState[focus]} evento{countsByState[focus] === 1 ? '' : 's'}</span>
                  </div>
                  {focusCities.length > 0 && (
                    <div className="mt-1 pt-1 border-t border-[#2a2a2a] flex flex-wrap gap-x-4 gap-y-0.5">
                      {focusCities.slice(0, 8).map((c) => (
                        <span key={c.name} className="text-[11px]">
                          <span className="text-white">{c.name}</span>
                          <span className="font-tag ml-1" style={{ color: primary }}>{c.count}×</span>
                        </span>
                      ))}
                      {focusCities.length > 8 && (
                        <span className="text-[#888888] text-[10px]">+{focusCities.length - 8} mais</span>
                      )}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => { setActiveUf(null); resetZoom(); }}
                  className="text-[#888888] hover:text-white flex-shrink-0 text-lg leading-none mt-[-2px]"
                  aria-label="Fechar"
                >×</button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Legend */}
      {(stateCount > 0 || cityCount > 0) && (
        <div className="flex items-center gap-4 mt-3 flex-wrap">
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-sm" style={{ background: `${primary}6b`, border: `1px solid ${primary}99` }} />
            <span className="text-[11px] text-[#a8a8a8]">Estado visitado</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-2.5 h-2.5 rounded-full" style={{ background: `${primary}eb`, boxShadow: `0 0 5px ${primary}` }} />
            <span className="text-[11px] text-[#a8a8a8]">Cidade</span>
          </div>
          {latestCityKey && cities[latestCityKey] && (
            <div className="flex items-center gap-1.5">
              <div className="w-2.5 h-2.5 rounded-full" style={{ background: rgbaHex(accent, 0.92), boxShadow: `0 0 5px ${accent}` }} />
              <span className="text-[11px] text-[#a8a8a8]">Mais recente</span>
            </div>
          )}
        </div>
      )}

      {/* Empty state */}
      {stateCount === 0 && (
        <div className="mt-4 flex flex-col items-center gap-2 rounded-lg border border-[#2a2a2a] bg-[#1f1f1f] p-4 text-center">
          <MapPin className="w-5 h-5" style={{ color: `${primary}99` }} />
          <p className="text-sm text-[#c8c8c8] font-medium">
            {activeEvents.length === 0
              ? events.length === 0
                ? 'Nenhum evento cadastrado ainda.'
                : 'Nenhum evento ativo no mapa.'
              : 'Seus eventos ainda não têm localização.'}
          </p>
          <p className="text-xs text-[#888888] leading-relaxed max-w-xs">
            {activeEvents.length === 0
              ? events.length === 0
                ? 'Adicione eventos com cidade/estado para ver o mapa iluminado.'
                : 'Eventos cancelados não aparecem aqui. Cadastre shows com local na Agenda.'
              : 'Edite seus eventos e preencha o campo "Local" com cidade e estado (ex: São Paulo, SP) para os estados aparecerem no mapa.'}
          </p>
          <Link
            to="/calendar"
            className="mt-1 text-xs font-medium transition-colors bp-hover-primary"
          >
            Ir para Agenda →
          </Link>
        </div>
      )}

      {/* Lista interativa de cidades */}
      {cityCount > 0 && (
        <div className="mt-4 pt-3 border-t border-[#2a2a2a]">
          <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
            <p className="text-[10px] text-[#888888] uppercase tracking-wide">
              {listFilterUf
                ? `Cidades em ${STATE_NAMES[listFilterUf] || listFilterUf}`
                : 'Suas cidades'}
            </p>
            {listFilterUf && (
              <button
                type="button"
                onClick={() => setActiveUf(null)}
                className="text-[10px] bp-hover-primary transition-colors"
              >
                Ver todas
              </button>
            )}
          </div>
          <div
            ref={cityListRef}
            className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1"
          >
            {visibleCityEntries.map(([key, city]) => {
              const isSelected = pinnedCityKey === key;
              const isLatest = key === latestCityKey;
              return (
                <button
                  key={key}
                  type="button"
                  data-city-key={key}
                  onClick={() => selectCity(key)}
                  className={`text-left rounded-lg border px-3 py-2 transition-colors ${
                    isSelected
                      ? ''
                      : 'border-[#2a2a2a] bg-[#1f1f1f] hover:border-[#2a2a2a]'
                  }`}
                  style={
                    isSelected
                      ? { borderColor: `${primary}99`, background: `${primary}1a` }
                      : undefined
                  }
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-white truncate">{city.name}</p>
                      {city.uf && (
                        <p className="text-[10px] text-[#888888]">{STATE_NAMES[city.uf] || city.uf}</p>
                      )}
                    </div>
                    <span className="text-[11px] font-tag flex-shrink-0" style={{ color: primary }}>{city.count}×</span>
                  </div>
                  {isLatest && (
                    <span className="text-[10px] mt-1 inline-block" style={{ color: accent }}>Mais recente</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default function BrazilVisitedMap(props) {
  return (
    <BrazilMapErrorBoundary>
      <BrazilVisitedMapInner {...props} />
    </BrazilMapErrorBoundary>
  );
}
