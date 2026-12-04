import { describe, expect, it } from 'vitest';
import { listDelay, shouldPlayLanyardToday } from './motionTokens';

function mem() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v) };
}

describe('motionTokens', () => {
  it('atraso de lista tem teto (lista longa não demora)', () => {
    expect(listDelay(0)).toBe(0);
    expect(listDelay(3)).toBeCloseTo(0.09);
    expect(listDelay(50)).toBeCloseTo(0.18);
    expect(listDelay(-2)).toBe(0);
  });

  it('cordão anima só 1 vez por dia', () => {
    const s = mem();
    const d1 = new Date(2026, 11, 2, 9);
    expect(shouldPlayLanyardToday(s, d1)).toBe(true);
    expect(shouldPlayLanyardToday(s, new Date(2026, 11, 2, 23))).toBe(false);
    expect(shouldPlayLanyardToday(s, new Date(2026, 11, 3, 0, 5))).toBe(true);
  });

  it('sem armazenamento não anima (e não quebra)', () => {
    const broken = { getItem: () => { throw new Error('bloqueado'); }, setItem: () => {} };
    expect(shouldPlayLanyardToday(broken)).toBe(false);
  });
});
