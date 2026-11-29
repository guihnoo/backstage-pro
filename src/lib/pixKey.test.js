import { describe, it, expect } from 'vitest';
import {
  detectPixKeyType,
  resolvePixKeyType,
  normalizePixKey,
  formatPixKeyForDisplay,
  pixKeyLabel,
  pixKeyWarning,
  isValidCpf,
  isValidCnpj,
} from './pixKey';
import { generatePixPayload } from './pixPayload';

describe('pixKey', () => {
  it('valida CPF e CNPJ pelo dígito verificador', () => {
    expect(isValidCpf('529.982.247-25')).toBe(true);
    expect(isValidCpf('19995622753')).toBe(false);
    expect(isValidCpf('11111111111')).toBe(false);
    expect(isValidCnpj('11.222.333/0001-81')).toBe(true);
    expect(isValidCnpj('11222333000180')).toBe(false);
  });

  it('detecta o tipo pelo conteúdo', () => {
    expect(detectPixKeyType('19995622753')).toBe('Telefone');
    expect(detectPixKeyType('(19) 99562-2753')).toBe('Telefone');
    expect(detectPixKeyType('+55 19 99562-2753')).toBe('Telefone');
    expect(detectPixKeyType('529.982.247-25')).toBe('CPF');
    expect(detectPixKeyType('11.222.333/0001-81')).toBe('CNPJ');
    expect(detectPixKeyType('Fulano@Email.com')).toBe('E-mail');
    expect(detectPixKeyType('123e4567-e89b-12d3-a456-426614174000')).toBe('Chave aleatória');
    expect(detectPixKeyType('')).toBe('');
  });

  it('corrige "CPF" quando a chave é um celular (caso real do fechamento)', () => {
    expect(resolvePixKeyType('19995622753', 'CPF')).toBe('Telefone');
    expect(normalizePixKey('19995622753', 'CPF')).toBe('+5519995622753');
    expect(pixKeyLabel('19995622753', 'CPF')).toBe('Chave PIX (celular)');
    expect(formatPixKeyForDisplay('19995622753', 'CPF')).toBe('(19) 99562-2753');
    expect(pixKeyWarning('19995622753', 'CPF')).toMatch(/celular/);
  });

  it('respeita a escolha do usuário quando ela é válida', () => {
    expect(resolvePixKeyType('529.982.247-25', 'CPF')).toBe('CPF');
    expect(normalizePixKey('529.982.247-25', 'CPF')).toBe('52998224725');
    expect(formatPixKeyForDisplay('52998224725', 'CPF')).toBe('529.982.247-25');
    expect(pixKeyWarning('529.982.247-25', 'CPF')).toBe('');
  });

  it('normaliza telefone já com 55 e e-mail em minúsculo', () => {
    expect(normalizePixKey('5519995622753', 'Telefone')).toBe('+5519995622753');
    expect(normalizePixKey('+5519995622753', 'Telefone')).toBe('+5519995622753');
    expect(normalizePixKey(' Fulano@Email.com ', 'E-mail')).toBe('fulano@email.com');
    expect(normalizePixKey('+351912345678', 'Telefone')).toBe('+351912345678');
  });

  it('o copia-e-cola leva o celular com +55', () => {
    const payload = generatePixPayload({
      pixKey: '19995622753',
      pixKeyType: 'CPF',
      merchantName: 'Guilherme Monteiro',
      merchantCity: 'Campinas',
      amount: 2426.98,
      txId: 'FoxAudiovisualCWB',
    });
    expect(payload).toContain('0114+5519995622753');
    expect(payload).not.toContain('011119995622753');
  });
});
