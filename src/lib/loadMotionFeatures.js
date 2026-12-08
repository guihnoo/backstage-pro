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

async function fetchFeatures(importFn, wait) {
  for (let i = 0; ; i += 1) {
    try {
      const mod = await importFn();
      ready = true;
      return mod.default;
    } catch (err) {
      if (i + 1 >= TENTATIVAS_ANTES_DE_RECARREGAR && reloadForChunkError(err)) return new Promise(() => {});
      await wait(Math.min(ESPERA_MS * (i + 1), ESPERA_MAX_MS));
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
