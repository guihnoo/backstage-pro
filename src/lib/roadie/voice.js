/**
 * Voz do Roadie — grátis, do próprio navegador (Web Speech API).
 * Falar: SpeechRecognition (Chrome/Android/Edge; Safari iOS 14.5+ com webkit).
 * Ouvir: speechSynthesis (quase todos). Onde não existe, os botões nem aparecem.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

const getRecognition = () =>
  typeof window === 'undefined' ? null : window.SpeechRecognition || window.webkitSpeechRecognition || null;

export const canListen = () => Boolean(getRecognition());
export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function';

/** Texto para falar: sem markdown, sem botões ([texto](/rota) vira só "texto"), sem emoji. */
export function textoParaFala(md) {
  return String(md || '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_`#>~]/g, '')
    .replace(/R\$\s?/g, 'R$ ')
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '')
    .replace(/([.!?:])?[ \t]*\n{2,}[ \t]*/g, (_, p) => (p ? `${p} ` : '. '))
    .replace(/\s+/g, ' ')
    .trim();
}

export function falar(md, { lang = 'pt-BR', onEnd } = {}) {
  if (!canSpeak()) return false;
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new window.SpeechSynthesisUtterance(textoParaFala(md));
  u.lang = lang;
  const voz = synth.getVoices?.().find((v) => v.lang?.toLowerCase().startsWith('pt'));
  if (voz) u.voice = voz;
  u.rate = 1.05;
  if (onEnd) u.onend = onEnd;
  synth.speak(u);
  return true;
}

export function pararFala() {
  if (canSpeak()) window.speechSynthesis.cancel();
}

/**
 * Microfone: devolve o texto final em onResult. Um toque liga, outro para.
 * @returns {{ supported:boolean, listening:boolean, start:()=>void, stop:()=>void, error:string|null }}
 */
export function useOuvir({ lang = 'pt-BR', onResult } = {}) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState(null);
  const recRef = useRef(null);
  const cbRef = useRef(onResult);
  cbRef.current = onResult;
  const supported = canListen();

  const stop = useCallback(() => {
    try { recRef.current?.stop(); } catch { /* já parou */ }
    setListening(false);
  }, []);

  const start = useCallback(() => {
    const Rec = getRecognition();
    if (!Rec) return;
    setError(null);
    const rec = new Rec();
    rec.lang = lang;
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (e) => {
      const t = Array.from(e.results || []).map((r) => r[0]?.transcript || '').join(' ').trim();
      if (t) cbRef.current?.(t);
    };
    rec.onerror = (e) => {
      setError(e?.error === 'not-allowed' ? 'Libere o microfone para falar com o Roadie.' : 'Não entendi. Tente de novo.');
      setListening(false);
    };
    rec.onend = () => setListening(false);
    recRef.current = rec;
    try {
      rec.start();
      setListening(true);
    } catch {
      setListening(false);
    }
  }, [lang]);

  useEffect(() => () => {
    try { recRef.current?.abort?.(); } catch { /* nada */ }
  }, []);

  return { supported, listening, start, stop, error };
}
