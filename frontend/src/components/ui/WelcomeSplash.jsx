import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';

const SEEN_KEY = 'aura-welcome-seen';
const HOLD_MS = 2800;
const LEAVE_MS = 700;

const PIECES = [
  { kind: 'leaf', left: '4%', delay: '-1.2s', duration: '6.4s', size: 26, rot: '-18deg', drift: '18px' },
  { kind: 'bud', left: '12%', delay: '-3.1s', duration: '7.2s', size: 22, rot: '8deg', drift: '-14px' },
  { kind: 'leaf', left: '20%', delay: '-0.4s', duration: '6.8s', size: 34, rot: '16deg', drift: '10px' },
  { kind: 'bud', left: '31%', delay: '-2.4s', duration: '7.6s', size: 20, rot: '-8deg', drift: '22px' },
  { kind: 'leaf', left: '42%', delay: '-4.2s', duration: '8s', size: 24, rot: '6deg', drift: '-16px' },
  { kind: 'bud', left: '58%', delay: '-1.6s', duration: '6.6s', size: 28, rot: '-14deg', drift: '12px' },
  { kind: 'leaf', left: '68%', delay: '-3.6s', duration: '7.4s', size: 30, rot: '20deg', drift: '-20px' },
  { kind: 'bud', left: '78%', delay: '-0.8s', duration: '6.2s', size: 18, rot: '4deg', drift: '16px' },
  { kind: 'leaf', left: '88%', delay: '-2.8s', duration: '7.8s', size: 36, rot: '-22deg', drift: '-10px' },
  { kind: 'bud', left: '94%', delay: '-4.8s', duration: '8.2s', size: 22, rot: '12deg', drift: '-18px' },
  { kind: 'leaf', left: '16%', delay: '-5.2s', duration: '7s', size: 20, rot: '24deg', drift: '8px' },
  { kind: 'leaf', left: '73%', delay: '-5.6s', duration: '6.9s', size: 22, rot: '-6deg', drift: '14px' },
];

const SPARKS = [
  { top: '28%', left: '18%', size: 14, delay: '0.2s' },
  { top: '22%', right: '20%', size: 18, delay: '0.8s' },
  { top: '62%', left: '24%', size: 10, delay: '1.1s' },
  { top: '58%', right: '18%', size: 16, delay: '0.4s' },
];

const Leaf = () => (
  <svg viewBox="0 0 40 72" fill="none" aria-hidden="true" className="w-full h-full">
    <path d="M20 3C20 3 5 22 8 40C11 58 20 69 20 69C20 69 29 58 32 40C35 22 20 3 20 3Z" stroke="currentColor" strokeWidth="1.2" fill="rgba(196,149,106,0.2)" />
    <path d="M20 12V62" stroke="currentColor" strokeWidth="0.8" />
    <path d="M20 24C14 27 12 32 11 36" stroke="currentColor" strokeWidth="0.6" />
    <path d="M20 34C27 36 29 41 30 46" stroke="currentColor" strokeWidth="0.6" />
    <path d="M20 44C15 46 13 50 12 54" stroke="currentColor" strokeWidth="0.6" />
  </svg>
);

const Bud = () => (
  <svg viewBox="0 0 36 64" fill="none" aria-hidden="true" className="w-full h-full">
    <path d="M18 62V30" stroke="currentColor" strokeWidth="1" />
    <circle cx="18" cy="22" r="3.3" fill="#C4A484" stroke="currentColor" strokeWidth="0.7" />
    <circle cx="9" cy="30" r="2.5" fill="#E4CDB6" stroke="currentColor" strokeWidth="0.6" />
    <circle cx="27" cy="32" r="2.3" fill="#D7B899" stroke="currentColor" strokeWidth="0.6" />
    <path d="M18 36C11 33 9 30 9 30" stroke="currentColor" strokeWidth="0.7" />
    <path d="M18 38C25 35 27 32 27 32" stroke="currentColor" strokeWidth="0.7" />
  </svg>
);

const Spark = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="w-full h-full">
    <path d="M12 1.5L13.5 9.4L21.5 12L13.5 14.6L12 22.5L10.5 14.6L2.5 12L10.5 9.4L12 1.5Z" fill="#A67C52" />
  </svg>
);

const alreadySeen = () => {
  try {
    return sessionStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return false;
  }
};

const markSeen = () => {
  try {
    sessionStorage.setItem(SEEN_KEY, '1');
  } catch {
    /* la entrada sigue funcionando si el navegador bloquea el storage */
  }
};

const WelcomeSplash = () => {
  const { pathname } = useLocation();
  const isAdmin = pathname.startsWith('/admin');
  const [phase, setPhase] = useState(() => (isAdmin || alreadySeen() ? 'off' : 'show'));

  useEffect(() => {
    if (phase !== 'show') return undefined;
    markSeen();
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const hold = window.setTimeout(() => setPhase('leave'), reduced ? 900 : HOLD_MS);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.clearTimeout(hold);
      document.body.style.overflow = previousOverflow;
    };
  }, [phase]);

  useEffect(() => {
    if (phase !== 'leave') return undefined;
    const done = window.setTimeout(() => setPhase('off'), LEAVE_MS);
    return () => window.clearTimeout(done);
  }, [phase]);

  if (phase === 'off' || isAdmin) return null;

  return (
    <button
      type="button"
      className={`welcome-splash ${phase === 'leave' ? 'welcome-splash--leave' : ''}`}
      onClick={() => setPhase('leave')}
      aria-label="Entrar a Aura Canela"
    >
      {PIECES.map((piece, index) => (
        <span
          key={`${piece.kind}-${index}`}
          className="welcome-piece"
          style={{
            left: piece.left,
            width: piece.size,
            height: piece.kind === 'leaf' ? piece.size * 1.8 : piece.size * 1.7,
            animationDelay: piece.delay,
            animationDuration: piece.duration,
            '--rot': piece.rot,
            '--drift': piece.drift,
          }}
        >
          {piece.kind === 'leaf' ? <Leaf /> : <Bud />}
        </span>
      ))}
      {SPARKS.map((spark, index) => (
        <span
          key={`spark-${index}`}
          className="welcome-spark"
          style={{
            top: spark.top,
            left: spark.left,
            right: spark.right,
            width: spark.size,
            height: spark.size,
            animationDelay: spark.delay,
          }}
        >
          <Spark />
        </span>
      ))}
      <img src="/logo.png?v=3" alt="" className="welcome-splash__logo" />
      <span className="welcome-splash__hint">Tocá para entrar</span>
    </button>
  );
};

export default WelcomeSplash;
