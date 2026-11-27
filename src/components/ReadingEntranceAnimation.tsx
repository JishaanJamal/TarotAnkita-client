import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';

interface ConfettiMote {
  id: number;
  dx: number;
  peakY: number;
  endY: number;
  rot: number;
  scale: number;
  duration: number;
  delay: number;
  kind: 'ribbon' | 'star' | 'mote';
  toneClass: string;
}

const TONE_CLASSES = [
  'text-amber-500 dark:text-amber-300',
  'text-amber-600 dark:text-amber-200',
  'text-yellow-600 dark:text-yellow-200',
  'text-amber-700 dark:text-amber-400',
];

const RIBBON_TONE_CLASSES = [
  'bg-amber-400/90 dark:bg-amber-300/90',
  'bg-amber-500/85 dark:bg-amber-400/85',
  'bg-yellow-500/85 dark:bg-yellow-200/90',
  'bg-amber-600/80 dark:bg-amber-200/85',
];

// Deterministic celestial gold-leaf & starlight particles (zero runtime random jitter)
const CONFETTI_MOTES: ConfettiMote[] = Array.from({ length: 30 }, (_, index) => {
  const spreadRatio = (index / 29) * 2 - 1; // -1 .. +1
  const wave = Math.sin((index + 1) * 2.17);
  const cosWave = Math.cos((index + 1) * 1.63);
  const dx = Math.round(spreadRatio * 230 + wave * 34);
  const peakY = -Math.round(18 + Math.abs(cosWave) * 32);
  const endY = Math.round(52 + ((index * 19) % 108));
  const rot = Math.round((wave >= 0 ? 1 : -1) * (140 + ((index * 37) % 210)));
  const scale = Number((0.75 + ((index % 5) * 0.12)).toFixed(2));
  const duration = Number((1.35 + ((index % 6) * 0.09)).toFixed(2));
  const delay = Number(((index % 7) * 0.035).toFixed(3));
  const kind: ConfettiMote['kind'] =
    index % 3 === 0 ? 'star' : index % 3 === 1 ? 'ribbon' : 'mote';

  return {
    id: index,
    dx,
    peakY,
    endY,
    rot,
    scale,
    duration,
    delay,
    kind,
    toneClass:
      kind === 'ribbon'
        ? RIBBON_TONE_CLASSES[index % RIBBON_TONE_CLASSES.length]
        : TONE_CLASSES[index % TONE_CLASSES.length],
  };
});

interface ReadingEntranceAnimationProps {
  animationKey: number;
  containerRef?: React.RefObject<HTMLDivElement | null>;
  children: React.ReactNode;
}

export const ReadingEntranceAnimation: React.FC<ReadingEntranceAnimationProps> = ({
  animationKey,
  containerRef,
  children,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const [showBurst, setShowBurst] = useState(false);

  useEffect(() => {
    if (animationKey <= 0 || shouldReduceMotion) {
      setShowBurst(false);
      return;
    }

    setShowBurst(true);
    const timer = window.setTimeout(() => {
      setShowBurst(false);
    }, 2100);

    return () => window.clearTimeout(timer);
  }, [animationKey, shouldReduceMotion]);

  return (
    <motion.div
      ref={containerRef}
      key={animationKey}
      initial={
        shouldReduceMotion
          ? { opacity: 0 }
          : { opacity: 0, y: 16, scale: 0.985 }
      }
      animate={
        shouldReduceMotion
          ? { opacity: 1 }
          : { opacity: 1, y: 0, scale: 1 }
      }
      transition={{
        duration: shouldReduceMotion ? 0.15 : 0.55,
        ease: [0.16, 1, 0.3, 1],
      }}
      className="relative"
    >
      {/* Ambient Radial Golden Glow behind the Reading Result surface */}
      {!shouldReduceMotion && (
        <motion.div
          aria-hidden="true"
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: [0, 0.9, 0.28], scale: [0.96, 1.02, 1] }}
          transition={{ duration: 1.55, ease: [0.16, 1, 0.3, 1] }}
          className="pointer-events-none -inset-2 sm:-inset-3 absolute rounded-[2rem] bg-[radial-gradient(ellipse_at_top,rgba(245,158,11,0.24),rgba(217,119,6,0.08)_48%,transparent_75%)] dark:bg-[radial-gradient(ellipse_at_top,rgba(251,191,36,0.28),rgba(245,158,11,0.1)_48%,transparent_75%)] blur-xl"
        />
      )}

      {/* Main Reading Result Surface */}
      <div className="relative overflow-hidden p-8 sm:p-12 rounded-3xl bg-white dark:bg-stone-900 border border-amber-800/25 dark:border-amber-500/40 shadow-2xl space-y-8">
        {/* Soft Inner Top Glow Wash & Specular Edge Sweep */}
        {!shouldReduceMotion && (
          <>
            <motion.div
              aria-hidden="true"
              initial={{ opacity: 0 }}
              animate={{ opacity: [0, 0.75, 0.15] }}
              transition={{ duration: 1.45, ease: [0.16, 1, 0.3, 1] }}
              className="pointer-events-none absolute inset-x-0 top-0 h-44 bg-gradient-to-b from-amber-300/20 via-amber-200/5 to-transparent dark:from-amber-400/15 dark:via-amber-500/5 dark:to-transparent"
            />
            <motion.div
              aria-hidden="true"
              initial={{ x: '-100%', opacity: 0 }}
              animate={{ x: '110%', opacity: [0, 0.9, 0] }}
              transition={{ duration: 1.15, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
              className="pointer-events-none absolute top-0 left-0 h-0.5 w-2/3 bg-gradient-to-r from-transparent via-amber-500/80 dark:via-amber-300/90 to-transparent"
            />
          </>
        )}

        {/* Subtle Gold-Leaf & Starlight Confetti Burst */}
        {showBurst && !shouldReduceMotion && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-6 z-20 flex justify-center overflow-visible"
          >
            {CONFETTI_MOTES.map((mote) => (
              <motion.span
                key={mote.id}
                initial={{ x: 0, y: 0, rotate: 0, scale: 0.25, opacity: 0 }}
                animate={{
                  x: [0, mote.dx * 0.68, mote.dx],
                  y: [0, mote.peakY, mote.endY],
                  rotate: [0, mote.rot * 0.55, mote.rot],
                  scale: [0.25, mote.scale, mote.scale * 0.7],
                  opacity: [0, 0.95, 0.85, 0],
                }}
                transition={{
                  duration: mote.duration,
                  delay: mote.delay,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="absolute top-0 left-1/2 -translate-x-1/2 will-change-transform"
              >
                {mote.kind === 'star' ? (
                  <svg
                    viewBox="0 0 12 12"
                    className={`w-2.5 h-2.5 fill-current ${mote.toneClass}`}
                  >
                    <path d="M6 0L7.4 4.6L12 6L7.4 7.4L6 12L4.6 7.4L0 6L4.6 4.6Z" />
                  </svg>
                ) : mote.kind === 'ribbon' ? (
                  <span
                    className={`block w-2 h-1 rounded-[1px] ${mote.toneClass}`}
                  />
                ) : (
                  <span
                    className={`block w-1.5 h-1.5 rounded-full bg-current ${mote.toneClass}`}
                  />
                )}
              </motion.span>
            ))}
          </div>
        )}

        <div className="relative z-10 space-y-8">{children}</div>
      </div>
    </motion.div>
  );
};
