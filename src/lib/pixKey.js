/**
 * Chave PIX: detecção do tipo, normalização para o padrão BACEN e rótulo para exibição.
 *
 * Por que existe: o app gravava a chave como digitada e usava "CPF" como tipo padrão.
 * Um celular digitado como "19995622753" ia no copia-e-cola sem "+55" e o banco
 * tentava achar um CPF com esse número ("chave não encontrada").
 *
 * Formatos exigidos no BR Code (Manual de Padrões para Iniciação do Pix):
 *  - Telefone: +55DDDNUMERO (ex.: +5519995622753)
 *  - CPF: 11 dígitos, sem pontuação
 *  - CNPJ: 14 dígitos, sem pontuação
 *  - E-mail: minúsculo
 *  - Chave aleatória (EVP): UUID minúsculo
 */

export const PIX_TYPES = ['Telefone', 'CPF', 'CNPJ', 'E-mail', 'Chave aleatória'];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const onlyDigits = (v) => String(v ?? '').replace(/\D/g, '');

export function isValidCpf(value) {
  const d = onlyDigits(value);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const calc = (len) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(d[i]) * (len + 1 - i);
    const r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return calc(9) === Number(d[9]) && calc(10) === Number(d[10]);
}

export function isValidCnpj(value) {
  const d = onlyDigits(value);
  if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;
  const calc = (len) => {
    const weights = len === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const sum = weights.reduce((acc, w, i) => acc + Number(d[i]) * w, 0);
    const r = sum % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return calc(12) === Number(d[12]) && calc(13) === Number(d[13]);
}

/** Celular/fixo brasileiro: 10–11 dígitos (DDD + número) ou 12–13 com 55 na frente. */
function looksLikePhone(raw) {
  const s = String(raw ?? '').trim();
  const d = onlyDigits(s);
  if (s.startsWith('+')) return d.length >= 12 && d.length <= 13 && d.startsWith('55');
  if (d.length === 11) return d[2] === '9' && d[0] !== '0'; // DDD + 9xxxx-xxxx
  if (d.length === 10) return d[0] !== '0' && /[2-5]/.test(d[2]); // fixo
  if ((d.length === 12 || d.length === 13) && d.startsWith('55')) return true;
  return false;
}

/** Normaliza nomes de tipo antigos/variações para os valores de PIX_TYPES. */
export function canonicalPixType(type) {
  const t = String(type ?? '').trim().toLowerCase();
  if (!t) return '';
  if (t.includes('cnpj')) return 'CNPJ';
  if (t.includes('cpf')) return 'CPF';
  if (t.includes('mail')) return 'E-mail';
  if (t.includes('tel') || t.includes('cel') || t.includes('fone') || t.includes('phone')) return 'Telefone';
  if (t.includes('aleat') || t.includes('evp') || t.includes('random')) return 'Chave aleatória';
  return '';
}

/**
 * Detecta o tipo da chave só pelo conteúdo.
 * @returns {'Telefone'|'CPF'|'CNPJ'|'E-mail'|'Chave aleatória'|''}
 */
export function detectPixKeyType(key) {
  const s = String(key ?? '').trim();
  if (!s) return '';
  if (s.includes('@')) return 'E-mail';
  if (UUID_RE.test(s)) return 'Chave aleatória';
  if (s.startsWith('+')) return looksLikePhone(s) ? 'Telefone' : '';
  const d = onlyDigits(s);
  if (d.length === 14 && isValidCnpj(d)) return 'CNPJ';
  if (d.length === 11) {
    const cpf = isValidCpf(d);
    const phone = looksLikePhone(d);
    if (cpf && !phone) return 'CPF';
    if (phone && !cpf) return 'Telefone';
    if (cpf && phone) {
      // Ambíguo: a pontuação digitada desempata; sem pontuação, vale a escolha do usuário.
      if (/^\d{3}\.\d{3}\.\d{3}-\d{2}$/.test(s)) return 'CPF';
      if (/[()]/.test(s) || /^\d{2}\s?9\d{4}-?\d{4}$/.test(s) && s.includes('-') && !s.includes('.')) return 'Telefone';
      return '';
    }
    return '';
  }
  if (looksLikePhone(d)) return 'Telefone';
  return '';
}

/**
 * Tipo efetivo: respeita a escolha do usuário, exceto quando ela é impossível
 * para a chave (ex.: "CPF" com dígito verificador inválido mas formato de celular).
 */
export function resolvePixKeyType(key, declaredType) {
  const declared = canonicalPixType(declaredType);
  const detected = detectPixKeyType(key);
  const d = onlyDigits(key);
  if (!declared) return detected;
  if (declared === 'CPF' && !isValidCpf(d) && detected) return detected;
  if (declared === 'CNPJ' && !isValidCnpj(d) && detected) return detected;
  if (declared === 'E-mail' && !String(key).includes('@') && detected) return detected;
  if (declared === 'Chave aleatória' && !UUID_RE.test(String(key).trim()) && detected) return detected;
  if (declared === 'Telefone' && !looksLikePhone(key) && detected && detected !== 'Telefone') return detected;
  return declared;
}

/** Chave no formato que vai dentro do copia-e-cola / QR. */
export function normalizePixKey(key, declaredType) {
  const s = String(key ?? '').trim();
  if (!s) return '';
  const type = resolvePixKeyType(s, declaredType);
  const d = onlyDigits(s);
  switch (type) {
    case 'Telefone':
      // Código de país explícito ("+351...") é mantido; +55 só para número no formato nacional.
      if (s.startsWith('+')) return `+${d}`;
      if (d.startsWith('55') && (d.length === 12 || d.length === 13)) return `+${d}`;
      return `+55${d}`;
    case 'CPF':
    case 'CNPJ':
      return d;
    case 'E-mail':
    case 'Chave aleatória':
      return s.toLowerCase();
    default:
      return s;
  }
}

/** Chave formatada para leitura humana (PDF, WhatsApp, tela). */
export function formatPixKeyForDisplay(key, declaredType) {
  const s = String(key ?? '').trim();
  if (!s) return '';
  const type = resolvePixKeyType(s, declaredType);
  let d = onlyDigits(s);
  switch (type) {
    case 'Telefone': {
      if (d.startsWith('55') && (d.length === 12 || d.length === 13)) d = d.slice(2);
      if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
      if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
      return s;
    }
    case 'CPF':
      return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : s;
    case 'CNPJ':
      return d.length === 14
        ? `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`
        : s;
    default:
      return s;
  }
}

const TYPE_LABEL = {
  Telefone: 'celular',
  CPF: 'CPF',
  CNPJ: 'CNPJ',
  'E-mail': 'e-mail',
  'Chave aleatória': 'chave aleatória',
};

/** Rótulo para exibição: "Chave PIX (celular)". */
export function pixKeyLabel(key, declaredType) {
  const type = resolvePixKeyType(key, declaredType);
  return type ? `Chave PIX (${TYPE_LABEL[type]})` : 'Chave PIX';
}

/**
 * Aviso quando a chave digitada não combina com o tipo escolhido (para o formulário do Perfil).
 * @returns {string} mensagem ou '' se ok
 */
export function pixKeyWarning(key, declaredType) {
  const s = String(key ?? '').trim();
  if (!s) return '';
  const declared = canonicalPixType(declaredType);
  const effective = resolvePixKeyType(s, declared);
  if (declared && effective && declared !== effective) {
    return `Essa chave parece ser ${TYPE_LABEL[effective]}, não ${TYPE_LABEL[declared]}. Vamos usar ${TYPE_LABEL[effective]} no PIX.`;
  }
  if (!effective) {
    return 'Não reconhecemos o formato da chave. Confira se está igual ao cadastro no seu banco.';
  }
  return '';
}
