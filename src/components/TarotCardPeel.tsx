import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { TarotCard } from '../types';
import { TarotCardArtwork } from './TarotCardArtwork';
import { TarotCardBack } from './TarotCardBack';

interface TarotCardPeelProps {
  card: TarotCard;
  isFaceDown: boolean;
  isReversed?: boolean;
  selectedThemeId: string;
  cardBackImage?: string;
  onCompletePeel: () => void;
  triggerPeelNonce?: number;
  className?: string;
}

type PeelSide = 'left' | 'right';

interface Point2D {
  x: number;
  y: number;
}

const CARD_ASPECT_RATIO_X_OVER_Y = 0.6; // 3 / 5 card aspect ratio

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

/**
 * Clips the [0..100] x [0..100] card quad against the fold line x(y) = xTop + (xBot - xTop) * (y / 100).
 * keepLeft=true returns points where x <= x(y); keepLeft=false returns points where x >= x(y).
 */
function clipCardHalfPlane(xTop: number, xBot: number, keepLeft: boolean): string {
  const rect: Point2D[] = [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 100 },
    { x: 0, y: 100 },
  ];

  const evalLine = (p: Point2D) => {
    const lineX = xTop + ((xBot - xTop) * p.y) / 100;
    return p.x - lineX;
  };

  const isInside = (f: number) => (keepLeft ? f <= 1e-5 : f >= -1e-5);

  const output: Point2D[] = [];
  for (let i = 0; i < rect.length; i++) {
    const curr = rect[i];
    const prev = rect[(i + rect.length - 1) % rect.length];
    const fCurr = evalLine(curr);
    const fPrev = evalLine(prev);
    const currIn = isInside(fCurr);
    const prevIn = isInside(fPrev);

    if (currIn) {
      if (!prevIn) {
        const denom = fPrev - fCurr;
        const t = Math.abs(denom) < 1e-6 ? 0.5 : fPrev / denom;
        output.push({
          x: prev.x + t * (curr.x - prev.x),
          y: prev.y + t * (curr.y - prev.y),
        });
      }
      output.push(curr);
    } else if (prevIn) {
      const denom = fPrev - fCurr;
      const t = Math.abs(denom) < 1e-6 ? 0.5 : fPrev / denom;
      output.push({
        x: prev.x + t * (curr.x - prev.x),
        y: prev.y + t * (curr.y - prev.y),
      });
    }
  }

  if (output.length < 3) {
    return 'polygon(0% 0%, 0% 0%, 0% 0%)';
  }

  return `polygon(${output
    .map((pt) => `${clamp(pt.x, -5, 105).toFixed(2)}% ${clamp(pt.y, -5, 105).toFixed(2)}%`)
    .join(', ')})`;
}

export const TarotCardPeel: React.FC<TarotCardPeelProps> = ({
  card,
  isFaceDown,
  isReversed = false,
  selectedThemeId,
  cardBackImage,
  onCompletePeel,
  triggerPeelNonce = 0,
  className = '',
}) => {
  const shouldReduceMotion = useReducedMotion();
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [peelProgress, setPeelProgress] = useState(0);
  const [peelSide, setPeelSide] = useState<PeelSide>('right');
  const [touchYRatio, setTouchYRatio] = useState(0.76);
  const [isDragging, setIsDragging] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  const progressRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const isAnimatingRef = useRef(false);
  const prevNonceRef = useRef(triggerPeelNonce);
  const onCompletePeelRef = useRef(onCompletePeel);

  onCompletePeelRef.current = onCompletePeel;

  const dragRef = useRef<{
    pointerId: number | null;
    active: boolean;
    locked: boolean;
    startX: number;
    startY: number;
    startTime: number;
    lastX: number;
    lastTime: number;
    velocityX: number;
    maxTravel: number;
    side: PeelSide;
    cardWidth: number;
  }>({
    pointerId: null,
    active: false,
    locked: false,
    startX: 0,
    startY: 0,
    startTime: 0,
    lastX: 0,
    lastTime: 0,
    velocityX: 0,
    maxTravel: 0,
    side: 'right',
    cardWidth: 240,
  });

  const cancelAnimation = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    isAnimatingRef.current = false;
  }, []);

  const setProgressSync = useCallback((value: number) => {
    const clamped = clamp(value, 0, 1);
    progressRef.current = clamped;
    setPeelProgress(clamped);
  }, []);

  const animatePeelTo = useCallback(
    (target: 0 | 1, durationMs = 460, sideOverride?: PeelSide, yRatioOverride?: number) => {
      cancelAnimation();

      if (sideOverride) setPeelSide(sideOverride);
      if (typeof yRatioOverride === 'number') setTouchYRatio(yRatioOverride);

      if (shouldReduceMotion) {
        if (target === 1) {
          setProgressSync(0);
          onCompletePeelRef.current();
        } else {
          setProgressSync(0);
        }
        return;
      }

      const startVal = progressRef.current;
      const delta = target - startVal;
      if (Math.abs(delta) < 0.005) {
        if (target === 1) {
          setProgressSync(0);
          onCompletePeelRef.current();
        } else {
          setProgressSync(0);
        }
        return;
      }

      const startTime = performance.now();
      isAnimatingRef.current = true;

      const tick = (now: number) => {
        const elapsed = now - startTime;
        const t = clamp(elapsed / durationMs, 0, 1);
        const eased = easeOutCubic(t);
        const current = startVal + delta * eased;
        setProgressSync(current);

        if (t < 1) {
          rafRef.current = window.requestAnimationFrame(tick);
        } else {
          rafRef.current = null;
          isAnimatingRef.current = false;
          if (target === 1) {
            setProgressSync(0);
            onCompletePeelRef.current();
          } else {
            setProgressSync(0);
          }
        }
      };

      rafRef.current = window.requestAnimationFrame(tick);
    },
    [cancelAnimation, setProgressSync, shouldReduceMotion]
  );

  useEffect(() => {
    if (triggerPeelNonce !== prevNonceRef.current) {
      prevNonceRef.current = triggerPeelNonce;
      if (!isAnimatingRef.current && !dragRef.current.active) {
        animatePeelTo(1, 500, 'right', 0.78);
      }
    }
  }, [triggerPeelNonce, animatePeelTo]);

  useEffect(() => {
    return () => {
      cancelAnimation();
    };
  }, [cancelAnimation]);

  const stopTouchPropagation = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.stopPropagation();

    const rect = containerRef.current?.getBoundingClientRect();
    const width = rect?.width || 240;
    const height = rect?.height || 400;
    const localXRatio = rect ? clamp((e.clientX - rect.left) / width, 0, 1) : 0.75;
    const localYRatio = rect ? clamp((e.clientY - rect.top) / height, 0.14, 0.86) : 0.75;

    cancelAnimation();
    const now = performance.now();
    const initialSide: PeelSide = localXRatio < 0.42 ? 'left' : 'right';

    setTouchYRatio(localYRatio);
    setPeelSide(initialSide);

    dragRef.current = {
      pointerId: e.pointerId,
      active: true,
      locked: false,
      startX: e.clientX,
      startY: e.clientY,
      startTime: now,
      lastX: e.clientX,
      lastTime: now,
      velocityX: 0,
      maxTravel: 0,
      side: initialSide,
      cardWidth: width,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;
    e.stopPropagation();

    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    const dist = Math.hypot(dx, dy);
    if (dist > drag.maxTravel) drag.maxTravel = dist;

    if (!drag.locked) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      if (Math.abs(dx) >= Math.abs(dy) * 0.8) {
        drag.locked = true;
        drag.side = dx < 0 ? 'right' : 'left';
        setPeelSide(drag.side);
        setIsDragging(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore pointer capture errors on synthetic pointers
        }
      } else {
        // Vertical gesture — release so page scroll works naturally
        drag.active = false;
        return;
      }
    }

    if (drag.locked) {
      const now = performance.now();
      const dt = Math.max(8, now - drag.lastTime);
      const instantVelocity = (e.clientX - drag.lastX) / dt;
      drag.velocityX = drag.velocityX * 0.45 + instantVelocity * 0.55;
      drag.lastX = e.clientX;
      drag.lastTime = now;

      // Flip peeling edge dynamically if user reverses past center
      const effectiveSide: PeelSide = dx <= 0 ? 'right' : 'left';
      if (effectiveSide !== drag.side) {
        drag.side = effectiveSide;
        setPeelSide(effectiveSide);
      }

      const rawProgress = Math.abs(dx) / Math.max(150, drag.cardWidth * 0.82);
      setProgressSync(clamp(rawProgress, 0, 1));
    }
  };

  const finishPointerInteraction = (e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
    const drag = dragRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;
    e.stopPropagation();

    if (drag.locked) {
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore release errors
      }
    }

    const wasLocked = drag.locked;
    const maxTravel = drag.maxTravel;
    const velocityX = drag.velocityX;
    const side = drag.side;
    const elapsed = performance.now() - drag.startTime;

    drag.active = false;
    drag.locked = false;
    drag.pointerId = null;
    setIsDragging(false);

    if (cancelled) {
      animatePeelTo(0, 260);
      return;
    }

    // Simple tap/click without dragging triggers the full smooth animated peel
    if (!wasLocked && maxTravel < 8 && elapsed < 420) {
      animatePeelTo(1, 500, side, touchYRatio);
      return;
    }

    const currentProgress = progressRef.current;
    const flickCommitted =
      (side === 'right' && velocityX < -0.35 && currentProgress > 0.14) ||
      (side === 'left' && velocityX > 0.35 && currentProgress > 0.14);

    if (currentProgress >= 0.38 || flickCommitted) {
      const remainingDuration = Math.round(clamp((1 - currentProgress) * 420, 160, 380));
      animatePeelTo(1, remainingDuration, side, touchYRatio);
    } else {
      const snapDuration = Math.round(clamp(currentProgress * 320, 150, 280));
      animatePeelTo(0, snapDuration, side, touchYRatio);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      animatePeelTo(1, 500, 'right', 0.78);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      animatePeelTo(1, 500, 'right', 0.72);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      animatePeelTo(1, 500, 'left', 0.72);
    }
  };

  // Show an inviting lifted corner preview when card is resting face-down
  const idleCornerPreview =
    !shouldReduceMotion && !isDragging && peelProgress < 0.005 && isFaceDown
      ? isHovered
        ? 0.085
        : 0.055
      : 0;

  const activeProgress = Math.max(peelProgress, idleCornerPreview);
  const isPeelingActive = activeProgress > 0.002;
  const activeSide: PeelSide = isDragging || peelProgress > 0.005 ? peelSide : 'right';
  const activeYRatio = isDragging || peelProgress > 0.005 ? touchYRatio : 0.82;

  // Geometric peel line calculation (diagonal corner/edge sweep)
  const peelGeometry = useMemo(() => {
    // Tilt range: touching lower peels bottom corner first; touching higher peels top corner first
    const tiltBias = (0.5 - activeYRatio) * 0.34; // [-0.12 .. +0.12]
    const spanDelta = tiltBias * 100;
    const sweepSpan = 100 + Math.abs(spanDelta);

    let xTop: number;
    let xBot: number;

    if (activeSide === 'right') {
      const startTop = 100 + Math.max(0, spanDelta);
      const startBot = 100 + Math.max(0, -spanDelta);
      xTop = startTop - activeProgress * sweepSpan;
      xBot = startBot - activeProgress * sweepSpan;
    } else {
      const startTop = 0 - Math.max(0, -spanDelta);
      const startBot = 0 - Math.max(0, spanDelta);
      xTop = startTop + activeProgress * sweepSpan;
      xBot = startBot + activeProgress * sweepSpan;
    }

    const xMid = (xTop + xBot) / 2;
    const dxPx = (xBot - xTop) * CARD_ASPECT_RATIO_X_OVER_Y;
    const thetaDeg = (Math.atan2(-dxPx, 100) * 180) / Math.PI;

    const keepLeftForTop = activeSide === 'right';
    const topClip = clipCardHalfPlane(xTop, xBot, keepLeftForTop);
    const flapClip = clipCardHalfPlane(xTop, xBot, !keepLeftForTop);

    return {
      xTop,
      xBot,
      xMid,
      thetaDeg,
      topClip,
      flapClip,
    };
  }, [activeProgress, activeSide, activeYRatio]);

  const frontFace = (
    <div className="w-full h-full rounded-2xl border border-amber-600/60 dark:border-amber-400/70 overflow-hidden bg-stone-950">
      <TarotCardArtwork
        src={card.image}
        alt={card.name}
        cardId={card.id}
        cardName={card.name}
        number={card.number}
        arcana={card.arcana}
        suit={card.suit}
        element={card.element}
        isReversed={isReversed}
      />
    </div>
  );

  const backFace = (
    <div className="w-full h-full rounded-2xl border border-amber-600/60 dark:border-amber-400/70 overflow-hidden bg-stone-950">
      <TarotCardBack
        card={card}
        themeId={selectedThemeId}
        themeTextureImage={cardBackImage}
      />
    </div>
  );

  // When face-down, top layer is Back and revealed underlying layer is Front (and vice versa)
  const topLayerFace = isFaceDown ? backFace : frontFace;
  const revealedLayerFace = isFaceDown ? frontFace : backFace;

  // Dynamic lighting / fold curl intensities driven by activeProgress
  const creaseIntensity = Math.sin(activeProgress * Math.PI);
  const flapOpacity = activeProgress < 0.01 ? 0 : activeProgress > 0.88 ? (1 - activeProgress) / 0.12 : 1;
  const underShadowOpacity = clamp((1 - activeProgress) * 0.52, 0, 0.52);

  return (
    <div
      ref={containerRef}
      role="button"
      tabIndex={0}
      aria-label={
        isFaceDown
          ? `Swipe or activate to peel and reveal ${card.name}`
          : `Swipe or activate to peel ${card.name} to view unique card back`
      }
      aria-pressed={!isFaceDown}
      onTouchStart={stopTouchPropagation}
      onTouchMove={stopTouchPropagation}
      onTouchEnd={stopTouchPropagation}
      onTouchCancel={stopTouchPropagation}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => finishPointerInteraction(e, false)}
      onPointerCancel={(e) => finishPointerInteraction(e, true)}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onKeyDown={handleKeyDown}
      className={`group relative select-none touch-pan-y cursor-grab active:cursor-grabbing rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
        isDragging ? 'scale-[1.015]' : 'transition-transform duration-200 hover:-translate-y-0.5'
      } ${className}`}
      style={{ perspective: '1400px' }}
    >
      {/* Resting stack depth shadow */}
      <div
        aria-hidden="true"
        className="absolute inset-0 rounded-2xl shadow-2xl shadow-stone-950/35 dark:shadow-black/65 pointer-events-none"
      />

      {/* Bottom Layer: Target Card Face Revealed Underneath */}
      <div className="relative w-full h-full rounded-2xl overflow-hidden">
        {isPeelingActive ? revealedLayerFace : topLayerFace}

        {/* Ambient peel shadow cast onto the revealed face before full unveil */}
        {isPeelingActive && (
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none rounded-2xl"
            style={{
              backgroundColor: 'rgba(12, 10, 9, 1)',
              opacity: underShadowOpacity,
            }}
          />
        )}

        {/* Directional soft crease shadow tracking along the fold line onto the revealed face */}
        {isPeelingActive && (
          <div
            aria-hidden="true"
            className="absolute -top-[18%] -bottom-[18%] w-16 pointer-events-none"
            style={{
              left: `${peelGeometry.xMid}%`,
              transform: `translateX(${activeSide === 'right' ? '-15%' : '-85%'}) rotate(${peelGeometry.thetaDeg}deg)`,
              background:
                activeSide === 'right'
                  ? 'linear-gradient(90deg, rgba(12,10,9,0.58) 0%, rgba(12,10,9,0.22) 55%, rgba(12,10,9,0) 100%)'
                  : 'linear-gradient(270deg, rgba(12,10,9,0.58) 0%, rgba(12,10,9,0.22) 55%, rgba(12,10,9,0) 100%)',
              opacity: clamp(0.35 + creaseIntensity * 0.65, 0, 1),
            }}
          />
        )}
      </div>

      {/* Top Layer: Unpeeled Portion of Current Card Face */}
      {isPeelingActive && (
        <div
          aria-hidden="true"
          className="absolute inset-0 rounded-2xl overflow-hidden pointer-events-none"
          style={{
            clipPath: peelGeometry.topClip,
            WebkitClipPath: peelGeometry.topClip,
            transition: isDragging || isAnimatingRef.current ? 'none' : 'clip-path 220ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {topLayerFace}
        </div>
      )}

      {/* Curled-Back Underside Flap Layer (projects cleanly outside border on curl) */}
      {isPeelingActive && flapOpacity > 0.01 && (
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none overflow-visible"
          style={{
            opacity: flapOpacity,
            filter: `drop-shadow(${activeSide === 'right' ? '-8px' : '8px'} 12px 16px rgba(10, 8, 6, ${
              0.28 + creaseIntensity * 0.34
            }))`,
          }}
        >
          <div
            className="absolute inset-0 rounded-2xl overflow-hidden"
            style={{
              clipPath: peelGeometry.flapClip,
              WebkitClipPath: peelGeometry.flapClip,
              transformOrigin: `${peelGeometry.xMid}% 50%`,
              transform: `rotate(${peelGeometry.thetaDeg}deg) scaleX(-1) rotate(${-peelGeometry.thetaDeg}deg)`,
              transition:
                isDragging || isAnimatingRef.current
                  ? 'none'
                  : 'clip-path 220ms cubic-bezier(0.22, 1, 0.36, 1), transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            {/* Mirrored muted cardstock back / parchment linen underside */}
            <div className="w-full h-full opacity-90 saturate-75 brightness-75">
              {topLayerFace}
            </div>

            {/* Warm obsidian & gilt linen cardstock overlay so underside reads as thick 350gsm card */}
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(135deg, rgba(28, 25, 23, 0.62) 0%, rgba(41, 37, 36, 0.45) 50%, rgba(120, 53, 15, 0.25) 100%)',
              }}
            />

            {/* Cylindrical specular light ridge near the fold crease */}
            <div
              className="absolute inset-0"
              style={{
                background:
                  activeSide === 'right'
                    ? 'linear-gradient(90deg, rgba(251, 191, 36, 0.34) 0%, rgba(254, 243, 199, 0.28) 12%, rgba(28, 25, 23, 0.1) 36%, rgba(12, 10, 9, 0.45) 100%)'
                    : 'linear-gradient(270deg, rgba(251, 191, 36, 0.34) 0%, rgba(254, 243, 199, 0.28) 12%, rgba(28, 25, 23, 0.1) 36%, rgba(12, 10, 9, 0.45) 100%)',
              }}
            />
          </div>
        </div>
      )}

      {/* Bright Gilded Specular Fold Ridge Line */}
      {isPeelingActive && creaseIntensity > 0.05 && (
        <div
          aria-hidden="true"
          className="absolute -top-[14%] -bottom-[14%] w-2.5 pointer-events-none overflow-hidden"
          style={{
            left: `${peelGeometry.xMid}%`,
            transform: `translateX(-50%) rotate(${peelGeometry.thetaDeg}deg)`,
            opacity: clamp(creaseIntensity * 0.85, 0, 0.85),
            background:
              'linear-gradient(90deg, rgba(245, 158, 11, 0) 0%, rgba(254, 243, 199, 0.65) 50%, rgba(245, 158, 11, 0) 100%)',
          }}
        />
      )}
    </div>
  );
};
