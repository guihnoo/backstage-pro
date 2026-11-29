/**
 * Senha vazada — checagem grátis com a base aberta Pwned Passwords (HaveIBeenPwned).
 *
 * Privacidade (k-anonymity): a senha nunca sai do aparelho. O app calcula o SHA-1,
 * manda só os 5 primeiros caracteres do hash e compara o resto aqui mesmo.
 * Sem chave de API e sem custo. Substitui a opção do Supabase, que só existe no plano Pro.
 *
 * Se a internet ou o serviço falharem, NÃO bloqueia o cadastro (retorna null).
 */

const RANGE_URL = 'https://api.pwnedpasswords.com/range/';

async function sha1Hex(text) {
  const data = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-1', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

/**
 * @returns {Promise<number|null>} quantas vezes a senha apareceu em vazamentos (0 = nunca), ou null se não deu para checar
 */
export async function pwnedCount(password, { fetchImpl = globalThis.fetch, timeoutMs = 4000 } = {}) {
  if (!password || typeof fetchImpl !== 'function' || !globalThis.crypto?.subtle) return null;
  try {
    const hash = await sha1Hex(password);
    const prefix = hash.slice(0, 5);
    const suffix = hash.slice(5);
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    let timedOut;
    const deadline = new Promise((resolve) => {
      timedOut = setTimeout(() => resolve(null), timeoutMs);
    });
    // O prazo vale até o fim da leitura da resposta (cabeçalho rápido + corpo travado não prende o cadastro).
    const body = await Promise.race([
      (async () => {
        const res = await fetchImpl(`${RANGE_URL}${prefix}`, {
          headers: { 'Add-Padding': 'true' },
          signal: ctrl?.signal,
        });
        if (!res?.ok) return null;
        return res.text();
      })(),
      deadline,
    ]).finally(() => {
      clearTimeout(timedOut);
      if (timer) clearTimeout(timer);
    });
    if (body == null) {
      ctrl?.abort();
      return null;
    }
    for (const line of body.split('\n')) {
      const [s, count] = line.trim().split(':');
      if (s === suffix) return Number(count) || 0;
    }
    return 0;
  } catch {
    return null;
  }
}

/**
 * Valida uma senha nova (cadastro, redefinição, troca).
 * @returns {Promise<string>} mensagem de erro em pt-BR, ou '' se pode usar
 */
export async function checkNewPassword(password, opts) {
  if (!password || password.length < 6) return 'A senha deve ter pelo menos 6 caracteres.';
  const count = await pwnedCount(password, opts);
  if (count && count > 0) {
    return 'Essa senha já apareceu em vazamentos de dados na internet e é fácil de adivinhar. Escolha outra.';
  }
  return '';
}
