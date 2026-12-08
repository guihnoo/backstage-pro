import { reloadForChunkError } from './chunkReload';

// Busca os recursos de animação assim que o app começa a rodar (main.jsx), antes das telas e dos
// dados, e entrega a mesma promessa ao LazyMotion do App.jsx.
//
// Sem esses recursos, tudo que entra com animação fica no estado inicial (muitas vezes invisível).
// Por isso a promessa nunca desiste: tenta de novo com espera crescente (internet ruim no local do
// show) e, se for arquivo de versão antiga depois de uma publicação, recarrega o app uma vez —
// o mesmo que as telas já fazem.
const ESPERA_MS = 800;
const ESPERA_MAX_MS = 10000;
const TENTATIVAS_ANTES_DE_RECARREGAR = 3;

// No máximo 1 recarga por sessão por causa deste arquivo. Se continuar faltando (internet ou CDN
// fora do ar), segue tentando no lugar, sem recarregar a tela de novo (Codex, PR #52: recarregava
// a cada ~36 s e apagava o que estava na tela).
const RELOAD_FLAG = 'bp-motion-features-reload';
function reloadOnceForChunkError(err) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false; // sem internet: recarregar daria a tela de "sem conexão"
  try {
    if (window.sessionStorage.getItem(RELOAD_FLAG)) return false;
  } catch { return false; /* sem storage: não arrisca recarregar em loop */ }
  if (!reloadForChunkError(err)) return false; // inclui a checagem de "arquivo de versão antiga"
  try { window.sessionStorage.setItem(RELOAD_FLAG, '1'); } catch { /* recarga já pedida */ }
  return true;
}

let pending = null;
let ready = false;

/**
 * Os recursos já chegaram? Telas importantes (credencial do Início, botão do Google) usam isto
 * para entrar sem animação quando ainda não chegaram — assim nada fica invisível esperando o
 * arquivo com internet lenta (medido: ~1,2 s em 3G lento, 08/12/2026).
 */
export function motionFeaturesReady() {
  return ready;
}

// Sem internet, espera ela voltar em vez de tentar a cada 10 s.
function esperarInternet() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined' || navigator.onLine !== false) return Promise.resolve();
  return new Promise((resolve) => window.addEventListener('online', () => resolve(), { once: true }));
}

async function fetchFeatures(importFn, wait) {
  for (let i = 0; ; i += 1) {
    try {
      const mod = await importFn();
      ready = true;
      return mod.default;
    } catch (err) {
      if (i + 1 >= TENTATIVAS_ANTES_DE_RECARREGAR && reloadOnceForChunkError(err)) return new Promise(() => {});
      if (i + 1 === TENTATIVAS_ANTES_DE_RECARREGAR) console.warn('[animações] recursos não carregaram; tentando de novo', err);
      await wait(Math.min(ESPERA_MS * (i + 1), ESPERA_MAX_MS));
      await esperarInternet();
    }
  }
}

export function loadMotionFeatures(
  importFn = () => import('./motionFeatures'),
  wait = (ms) => new Promise((r) => setTimeout(r, ms)),
) {
  if (!pending) pending = fetchFeatures(importFn, wait);
  return pending;
}

/** Só para testes. */
export function resetMotionFeaturesForTests() {
  pending = null;
  ready = false;
}
