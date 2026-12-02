import React, { useMemo, useState } from 'react';
import { Sparkles, RotateCcw } from 'lucide-react';
import {
  LUNAR_PHASES,
  LunarPhaseId,
  SYNODIC_MONTH_DAYS,
  getLunarCycleSnapshot,
} from '../utils/lunarCycle';

interface MoonPhaseDisplayProps {
  onApplyLunarPrompt?: (prompt: string) => void;
}

interface LunarDiscSvgProps {
  phaseProgress: number; // 0..1
  size?: number;
  label: string;
}

const LunarDiscSvg: React.FC<LunarDiscSvgProps> = ({
  phaseProgress,
  size = 56,
  label,
}) => {
  const cx = 32;
  const cy = 32;
  const r = 25;

  const normalized = ((phaseProgress % 1) + 1) % 1;
  const angle = normalized * 2 * Math.PI;
  const cosAngle = Math.cos(angle);
  const rxTerm = Math.max(0.01, Math.abs(cosAngle) * r);

  const isNearNew = normalized < 0.015 || normalized > 0.985;
  const isNearFull = Math.abs(normalized - 0.5) < 0.015;
  const isWaxing = normalized < 0.5;

  let litPath = '';
  if (!isNearNew && !isNearFull) {
    if (isWaxing) {
      // Right edge is lit (top -> bottom clockwise: sweep 1)
      // Waxing crescent (< 0.25, cosAngle > 0): terminator bows right (bottom -> top CCW: sweep 0)
      // Waxing gibbous (> 0.25, cosAngle < 0): terminator bows left (bottom -> top CW: sweep 1)
      const termSweep = cosAngle >= 0 ? 0 : 1;
      litPath = `M ${cx} ${cy - r} A ${r} ${r} 0 0 1 ${cx} ${cy + r} A ${rxTerm.toFixed(
        2
      )} ${r} 0 0 ${termSweep} ${cx} ${cy - r} Z`;
    } else {
      // Left edge is lit (top -> bottom CCW: sweep 0)
      // Waning gibbous (< 0.75, cosAngle < 0): terminator bows right (bottom -> top CCW: sweep 0)
      // Waning crescent (> 0.75, cosAngle > 0): terminator bows left (bottom -> top CW: sweep 1)
      const termSweep = cosAngle < 0 ? 0 : 1;
      litPath = `M ${cx} ${cy - r} A ${r} ${r} 0 0 0 ${cx} ${cy + r} A ${rxTerm.toFixed(
        2
      )} ${r} 0 0 ${termSweep} ${cx} ${cy - r} Z`;
    }
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role="img"
      aria-label={label}
      className="shrink-0"
    >
      <defs>
        <radialGradient id="lunarLitGrad" cx="38%" cy="35%" r="72%">
          <stop offset="0%" stopColor="#fef3c7" />
          <stop offset="65%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#d97706" />
        </radialGradient>
      </defs>

      {/* Outer subtle ecliptic ring */}
      <circle
        cx={cx}
        cy={cy}
        r={r + 3.5}
        fill="none"
        stroke="currentColor"
        strokeOpacity={0.22}
        strokeWidth={1}
        strokeDasharray="2 3"
      />

      {/* Unlit lunar body */}
      <circle
        cx={cx}
        cy={cy}
        r={r}
        className="fill-stone-800 dark:fill-stone-950 stroke-amber-800/35 dark:stroke-amber-500/35"
        strokeWidth={1.25}
      />

      {/* Illuminated surface */}
      {isNearFull ? (
        <circle cx={cx} cy={cy} r={r} fill="url(#lunarLitGrad)" />
      ) : (
        !isNearNew && <path d={litPath} fill="url(#lunarLitGrad)" />
      )}

      {/* Crisp limb highlight */}
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="none"
        className="stroke-amber-900/30 dark:stroke-amber-300/30"
        strokeWidth={1}
      />
    </svg>
  );
};

export const MoonPhaseDisplay: React.FC<MoonPhaseDisplayProps> = ({
  onApplyLunarPrompt,
}) => {
  const liveLunar = useMemo(() => getLunarCycleSnapshot(), []);
  const [previewPhaseId, setPreviewPhaseId] = useState<LunarPhaseId | null>(null);

  const displayedPhase = useMemo(() => {
    if (!previewPhaseId || previewPhaseId === liveLunar.phaseId) {
      return {
        isLive: true,
        phaseId: liveLunar.phaseId,
        phaseName: liveLunar.phaseName,
        direction: liveLunar.phaseDirection,
        phaseProgress: liveLunar.phaseProgress,
        illuminationPercent: liveLunar.illuminationPercent,
        lunarAgeDays: liveLunar.lunarAgeDays,
        elementAffinity: liveLunar.elementAffinity,
        tarotArchetype: liveLunar.tarotArchetype,
        practitionerGuidance: liveLunar.practitionerGuidance,
        recommendedSpreadTip: liveLunar.recommendedSpreadTip,
        suggestedIntention: liveLunar.suggestedIntention,
      };
    }
    const idx = LUNAR_PHASES.findIndex((p) => p.id === previewPhaseId);
    const descriptor = idx >= 0 ? LUNAR_PHASES[idx] : LUNAR_PHASES[0];
    const progress = (idx >= 0 ? idx : 0) / 8;
    const illumination = Math.round(0.5 * (1 - Math.cos(2 * Math.PI * progress)) * 100);
    return {
      isLive: false,
      phaseId: descriptor.id,
      phaseName: descriptor.name,
      direction: descriptor.direction,
      phaseProgress: progress,
      illuminationPercent: illumination,
      lunarAgeDays: progress * SYNODIC_MONTH_DAYS,
      elementAffinity: descriptor.elementAffinity,
      tarotArchetype: descriptor.tarotArchetype,
      practitionerGuidance: descriptor.practitionerGuidance,
      recommendedSpreadTip: descriptor.recommendedSpreadTip,
      suggestedIntention: descriptor.suggestedIntention,
    };
  }, [previewPhaseId, liveLunar]);

  const formattedFullMoonCountdown =
    liveLunar.daysToNextFullMoon < 0.75
      ? 'Peak Today'
      : `in ${liveLunar.daysToNextFullMoon.toFixed(1)}d`;

  const formattedNewMoonCountdown =
    liveLunar.daysToNextNewMoon < 0.75 || liveLunar.lunarAgeDays < 0.75
      ? 'Peak Today'
      : `in ${liveLunar.daysToNextNewMoon.toFixed(1)}d`;

  return (
    <section
      aria-label="Current Lunar Cycle and Tarot Guidance"
      className="rounded-3xl bg-white/95 dark:bg-stone-900/80 border border-amber-800/15 dark:border-amber-500/20 shadow-sm dark:shadow-none px-5 py-5 sm:px-7 sm:py-6 space-y-4"
    >
      {/* Primary Lunar Observation Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex items-start sm:items-center gap-4 min-w-0">
          <div className="text-amber-700 dark:text-amber-400">
            <LunarDiscSvg
              phaseProgress={displayedPhase.phaseProgress}
              size={60}
              label={`${displayedPhase.phaseName} lunar illumination (${displayedPhase.illuminationPercent}%)`}
            />
          </div>

          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono uppercase tracking-widest text-amber-800 dark:text-amber-300">
              <span>
                {displayedPhase.isLive ? 'Current Lunar Cycle' : 'Phase Reference'}
              </span>
              <span aria-hidden="true" className="text-stone-400 dark:text-stone-600">
                ·
              </span>
              <span className="text-stone-600 dark:text-stone-400">
                {displayedPhase.direction}
              </span>
              <span aria-hidden="true" className="text-stone-400 dark:text-stone-600">
                ·
              </span>
              <span className="text-stone-700 dark:text-stone-300">
                {displayedPhase.elementAffinity}
              </span>
            </div>

            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h3 className="font-serif text-xl sm:text-2xl font-medium text-stone-900 dark:text-amber-100">
                {displayedPhase.phaseName}
              </h3>
              <span className="text-xs font-mono text-amber-800 dark:text-amber-300/90">
                {displayedPhase.tarotArchetype}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono text-stone-600 dark:text-stone-400 tabular-nums">
              <span>{displayedPhase.illuminationPercent}% Illuminated</span>
              <span aria-hidden="true" className="text-stone-400 dark:text-stone-600">
                ·
              </span>
              <span>
                Day {displayedPhase.lunarAgeDays.toFixed(1)} of{' '}
                {SYNODIC_MONTH_DAYS.toFixed(1)}
              </span>
              <span aria-hidden="true" className="text-stone-400 dark:text-stone-600">
                ·
              </span>
              <span>Full Moon {formattedFullMoonCountdown}</span>
              <span aria-hidden="true" className="text-stone-400 dark:text-stone-600">
                ·
              </span>
              <span>New Moon {formattedNewMoonCountdown}</span>
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!displayedPhase.isLive && (
            <button
              type="button"
              onClick={() => setPreviewPhaseId(null)}
              className="px-3 py-2 rounded-xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 text-xs font-mono text-stone-700 dark:text-stone-300 hover:text-amber-900 dark:hover:text-amber-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Return to Tonight</span>
            </button>
          )}

          {onApplyLunarPrompt && (
            <button
              type="button"
              onClick={() => onApplyLunarPrompt(displayedPhase.suggestedIntention)}
              className="px-4 py-2 rounded-xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/25 dark:border-amber-500/30 text-xs font-mono text-amber-900 dark:text-amber-200 hover:bg-amber-100/75 dark:hover:bg-stone-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
              <span>Use Lunar Intention</span>
            </button>
          )}
        </div>
      </div>

      {/* Practitioner Guidance & Spread Pairing */}
      <div className="pt-3 border-t border-amber-800/10 dark:border-amber-500/15 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <p className="text-xs sm:text-sm text-stone-700 dark:text-stone-300 font-light leading-relaxed max-w-3xl">
          {displayedPhase.practitionerGuidance}
        </p>
        <p className="text-[11px] font-mono text-amber-800 dark:text-amber-300/90 shrink-0">
          Suggested Spread: <span className="text-stone-800 dark:text-amber-100">{displayedPhase.recommendedSpreadTip}</span>
        </p>
      </div>

      {/* Interactive 8-Phase Cycle Strip */}
      <div className="pt-2 border-t border-amber-800/10 dark:border-amber-500/15">
        <div
          role="group"
          aria-label="Lunar cycle phases"
          className="grid grid-cols-4 sm:grid-cols-8 gap-1.5"
        >
          {LUNAR_PHASES.map((phase, idx) => {
            const isSelected = displayedPhase.phaseId === phase.id;
            const isCurrentLive = liveLunar.phaseId === phase.id;
            return (
              <button
                key={phase.id}
                type="button"
                onClick={() =>
                  setPreviewPhaseId(phase.id === liveLunar.phaseId ? null : phase.id)
                }
                aria-pressed={isSelected}
                title={`${phase.name}${isCurrentLive ? ' (Current Sky)' : ''}`}
                className={`px-2 py-2 rounded-xl border text-center transition-colors flex flex-col items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                  isSelected
                    ? 'bg-amber-500/15 dark:bg-amber-500/15 border-amber-700/50 dark:border-amber-400/60 text-stone-900 dark:text-amber-100'
                    : 'bg-[#f4efe4]/60 dark:bg-stone-950/50 border-amber-800/10 dark:border-amber-500/15 text-stone-600 dark:text-stone-400 hover:border-amber-700/35 dark:hover:border-amber-500/35 hover:text-stone-900 dark:hover:text-amber-200'
                }`}
              >
                <div className="text-amber-700 dark:text-amber-400">
                  <LunarDiscSvg
                    phaseProgress={idx / 8}
                    size={22}
                    label={phase.name}
                  />
                </div>
                <span className="text-[10px] font-mono leading-tight truncate w-full">
                  {phase.name}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};
