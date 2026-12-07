import { describe, expect, it } from 'vitest';
import { mapPayloadToDb, mapRowFromDb } from './useDailyWork';

describe('mapPayloadToDb — campos do Lote 2', () => {
  it('sem escolha por dia, não envia colunas novas (seguro antes da migration 035)', () => {
    const row = mapPayloadToDb({ event_id: 'e1', date: '2026-10-01', total_hours: 12, daily_cache: 500 });
    expect(row).not.toHaveProperty('regime');
    expect(row).not.toHaveProperty('hora_extra');
    expect(row).not.toHaveProperty('origem');
  });

  it('com escolha por dia, envia regime, hora_extra (inclusive false) e origem', () => {
    const row = mapPayloadToDb({
      event_id: 'e1', date: '2026-10-01', total_hours: 12, daily_cache: 250,
      regime: 'meia', hora_extra: false, origem: 'lancada',
    });
    expect(row).toMatchObject({ regime: 'meia', hora_extra: false, origem: 'lancada' });
  });
});

describe('mapPayloadToDb — limpar campos no Desfazer (06/12/2026)', () => {
  it('null comum continua descartado (formulário não apaga dado sem querer)', () => {
    const out = mapPayloadToDb({ exit_time: null, status: 'pending' });
    expect(out).not.toHaveProperty('exit_time');
  });

  it('__clear limpa só os campos permitidos', () => {
    const out = mapPayloadToDb({ exit_time: null, overtime_hours: null, status: 'pending', __clear: ['exit_time', 'overtime_hours', 'user_id'] });
    expect(out.exit_time).toBeNull();
    expect(out.overtime_hours).toBeNull();
    expect(out).not.toHaveProperty('user_id');
    expect(out).not.toHaveProperty('__clear');
  });

  it('__clear não manda null em coluna obrigatória (origem, alimentação)', () => {
    const out = mapPayloadToDb({ origem: null, meal_allowance: null, __clear: ['origem', 'meal_allowance'] });
    expect(out).not.toHaveProperty('origem');
    expect(out).not.toHaveProperty('meal_allowance');
  });

  it('mapRowFromDb não carrega __clear para a lista', () => {
    expect(mapRowFromDb({ id: 'w1', exit_time: null, __clear: ['exit_time'] })).not.toHaveProperty('__clear');
  });
});
