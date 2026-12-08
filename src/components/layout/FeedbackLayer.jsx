import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, m as motion, useReducedMotion } from 'framer-motion';
import { FEEDBACK_EVENT } from '@/lib/celebrate';

const COLORS = ['#ffd400', '#ff2e88', '#ffffff', '#ffd400'];

/** Confete leve em canvas (~1,2 s, 70 pedaços). Sem biblioteca. */
function burst(canvas) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  ctx.scale(dpr, dpr);
  const parts = Array.from({ length: 70 }, () => ({
    x: w / 2 + (Math.random() - 0.5) * 80,
    y: h * 0.62,
    vx: (Math.random() - 0.5) * 9,
    vy: -(6 + Math.random() * 8),
    r: 3 + Math.random() * 4,
    a: Math.random() * Math.PI,
    va: (Math.random() - 0.5) * 0.3,
    c: COLORS[Math.floor(Math.random() * COLORS.length)],
  }));
  const start = performance.now();
  let raf = 0;
  const step = (t) => {
    const k = (t - start) / 1300;
    ctx.clearRect(0, 0, w, h);
    for (const p of parts) {
      p.vy += 0.32;
      p.x += p.vx;
      p.y += p.vy;
      p.a += p.va;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - k);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.a);
      ctx.fillStyle = p.c;
      ctx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r);
      ctx.restore();
    }
    if (k < 1) raf = requestAnimationFrame(step);
    else ctx.clearRect(0, 0, w, h);
  };
  raf = requestAnimationFrame(step);
  return () => cancelAnimationFrame(raf);
}

/** Camada do ✓ animado e do confete. Montada uma vez no AppLayout. */
export default function FeedbackLayer() {
  const reduce = useReducedMotion();
  const [check, setCheck] = useState(0);
  // Luz de palco: dois fachos cruzam a tela uma vez junto com o confete (Recebi, meta, pendências zeradas).
  const [beam, setBeam] = useState(0);
  const canvasRef = useRef(null);

  useEffect(() => {
    let stop = () => {};
    let timer;
    let beamTimer;
    const onFeedback = (e) => {
      const kind = e.detail?.kind;
      if (kind === 'save') {
        setCheck(Date.now());
        clearTimeout(timer);
        timer = setTimeout(() => setCheck(0), 950);
      } else if (kind === 'confetti' && !reduce && canvasRef.current) {
        stop();
        stop = burst(canvasRef.current);
        setBeam(Date.now());
        clearTimeout(beamTimer);
        beamTimer = setTimeout(() => setBeam(0), 900);
      }
    };
    window.addEventListener(FEEDBACK_EVENT, onFeedback);
    return () => { window.removeEventListener(FEEDBACK_EVENT, onFeedback); stop(); clearTimeout(timer); clearTimeout(beamTimer); };
  }, [reduce]);

  return (
    <div className="pointer-events-none fixed inset-0 z-[210]" aria-hidden="true">
      <AnimatePresence>
        {beam ? (
          <motion.div key={beam} className="absolute inset-0 overflow-hidden" initial={{ opacity: 1 }} exit={{ opacity: 0 }}>
            {[-1, 1].map((side) => (
              <motion.span
                key={side}
                className="absolute top-[-10%] w-[38vw] max-w-[220px] h-[120%]"
                style={{
                  [side < 0 ? 'left' : 'right']: '8%',
                  transformOrigin: '50% 0%',
                  background: 'linear-gradient(180deg, rgba(255,212,0,0.55) 0%, rgba(255,212,0,0.12) 55%, transparent 100%)',
                  clipPath: 'polygon(42% 0, 58% 0, 100% 100%, 0 100%)',
                }}
                initial={{ opacity: 0, rotate: side * 22 }}
                animate={{ opacity: [0, 0.85, 0], rotate: side * -14 }}
                transition={{ duration: 0.75, ease: 'easeInOut' }}
              />
            ))}
          </motion.div>
        ) : null}
      </AnimatePresence>
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
      <AnimatePresence>
        {check ? (
          <motion.div
            key={check}
            data-testid="save-check"
            className="absolute left-1/2 top-[38%] w-20 h-20 rounded-full bg-[#ffd400] shadow-[0_10px_40px_rgba(255,212,0,0.35)] flex items-center justify-center"
            // Centralizar pelo motion (x: -50%): a classe -translate-x-1/2 era apagada pelo transform da animação.
            style={{ x: '-50%' }}
            // Carimbo "OK" na credencial: entra grande e torto e assenta (motion, 03/12/2026).
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 1.35, rotate: -10 }}
            animate={{ opacity: 1, scale: 1, rotate: reduce ? 0 : -3 }}
            exit={{ opacity: 0, scale: reduce ? 1 : 0.9 }}
            transition={{ type: 'spring', stiffness: 500, damping: 18 }}
          >
            <svg viewBox="0 0 48 48" width="44" height="44">
              <motion.path
                d="M12 25 L21 34 L37 15"
                fill="none"
                stroke="#0a0a0a"
                strokeWidth="5.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={{ pathLength: reduce ? 1 : 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.35, delay: 0.08, ease: 'easeOut' }}
              />
            </svg>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
