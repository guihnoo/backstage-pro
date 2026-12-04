import { describe, it, expect } from 'vitest';
import { buildRoadStats, haversineKm, resolveBaseCoords, eventCityRef } from './roadStats';

const ev = (id, date, extra = {}) => ({
  id, start_date: date, end_date: date, status: 'completed', payment_status: 'pending', daily_cache_value: 500, ...extra,
});

describe('Minha estrada', () => {
  const events = [
    ev('a', '2025-05-10', { location_city: 'São Paulo', location_state: 'SP', payment_status: 'paid', paid_amount: 800 }),
    ev('b', '2026-03-02', { location_city: 'sao paulo', location_state: 'sp' }),
    ev('c', '2026-04-01', { location_city: 'Curitiba', location_state: 'PR', payment_status: 'paid', paid_amount: 1200 }),
    ev('d', '2026-04-05', {}),
    ev('e', '2099-01-01', { location_city: 'Curitiba', location_state: 'PR' }), // futuro: não conta
    ev('f', '2026-02-01', { location_city: 'Recife', location_state: 'PE', status: 'cancelled' }), // cancelado: não conta
  ];

  it('junta a mesma cidade com e sem acento e soma recebido e a receber', () => {
    const r = buildRoadStats(events);
    const sp = r.cities.find((c) => c.key === 'SP:sao paulo');
    expect(sp.count).toBe(2);
    expect(sp.received).toBe(800);
    expect(sp.toReceive).toBe(500);
    expect(r.totals.cities).toBe(2);
    expect(r.totals.shows).toBe(4);
    expect(r.totals.semCidade).toBe(1);
    // O show sem cidade (d, 500 a receber) entra no dinheiro do total.
    expect(r.totals.toReceive).toBe(1000);
    expect(r.totals.received).toBe(2000);
    expect(r.years).toEqual(['2026', '2025']);
  });

  it('filtra por ano', () => {
    const r = buildRoadStats(events, { year: '2025' });
    expect(r.totals.shows).toBe(1);
    expect(r.cities.map((c) => c.name)).toEqual(['São Paulo']);
  });

  it('calcula km em linha reta a partir da base e o mais longe', () => {
    const base = resolveBaseCoords({ city: 'Campinas', state: 'SP' });
    expect(base).toBeTruthy();
    const r = buildRoadStats(events, { base });
    const cwb = r.cities.find((c) => c.name === 'Curitiba');
    expect(cwb.km).toBeGreaterThan(300);
    expect(cwb.km).toBeLessThan(400);
    expect(r.farthest.name).toBe('Curitiba');
    const own = buildRoadStats(events, { base: resolveBaseCoords({ city: 'São Paulo' }), baseCity: 'sao paulo' });
    expect(own.cities.find((c) => c.name === 'São Paulo').km).toBe(0);
  });

  it('haversine e cidade só com estado', () => {
    expect(haversineKm([0, 0], [0, 1])).toBe(111);
    expect(haversineKm(null, [0, 0])).toBeNull();
    expect(eventCityRef({ location_state: 'BA' })).toMatchObject({ uf: 'BA', onlyState: true });
    expect(resolveBaseCoords({ city: '' })).toBeNull();
    // Palmas/PR não pode virar Palmas/TO; com um show seu em Palmas/PR com GPS, usa esse ponto.
    expect(resolveBaseCoords({ city: 'Palmas', state: 'PR' })).toBeNull();
    expect(resolveBaseCoords({ city: 'Palmas', state: 'PR' }, [
      { location_city: 'Palmas', location_state: 'PR', location_lat: -26.48, location_lng: -51.99 },
    ])).toEqual([-26.48, -51.99]);
    expect(resolveBaseCoords({ city: 'Palmas', state: 'TO' })).toBeTruthy();
  });
});
