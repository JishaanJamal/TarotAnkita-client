import React, { useState, useRef, useEffect } from 'react';
import { Sliders, RefreshCw, Layers, Sparkles, Volume2, VolumeX, CheckCircle, AlertTriangle } from 'lucide-react';
import { motion } from 'motion/react';
import { TAROT_CARDS } from '../data/tarotCards';
import { TarotCardBack } from './TarotCardBack';

interface ShuffleSimulatorProps {
  cardBackImage: string;
  selectedThemeId: string;
}

export const ShuffleSimulator: React.FC<ShuffleSimulatorProps> = ({
  cardBackImage,
  selectedThemeId,
}) => {
  const [shuffleMode, setShuffleMode] = useState<'ankita' | 'standard'>('ankita');
  const [shuffleAction, setShuffleAction] = useState<'idle' | 'riffle' | 'overhand' | 'fan'>('idle');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [shuffleCount, setShuffleCount] = useState<number>(0);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const actionTimerRef = useRef<number | null>(null);
  const soundTimersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      if (actionTimerRef.current !== null) {
        window.clearTimeout(actionTimerRef.current);
      }
      soundTimersRef.current.forEach((t) => window.clearTimeout(t));
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, []);

  // Play synthetic card shuffle sound effect using shared Web Audio API context
  const playShuffleSound = () => {
    if (!soundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        audioCtxRef.current = new AudioCtx();
      }
      const audioCtx = audioCtxRef.current;
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }

      soundTimersRef.current.forEach((t) => window.clearTimeout(t));
      soundTimersRef.current = [];

      for (let i = 0; i < 8; i++) {
        const timerId = window.setTimeout(() => {
          if (audioCtx.state === 'closed') return;
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(180 + Math.random() * 200, audioCtx.currentTime);
          gain.gain.setValueAtTime(0.05, audioCtx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.08);
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          osc.start();
          osc.stop(audioCtx.currentTime + 0.08);
        }, i * 60);
        soundTimersRef.current.push(timerId);
      }
    } catch {
      // Audio context fallback when unsupported or blocked
    }
  };

  const handleTriggerShuffle = (type: 'riffle' | 'overhand' | 'fan') => {
    if (actionTimerRef.current !== null) {
      window.clearTimeout(actionTimerRef.current);
    }
    setShuffleAction(type);
    setShuffleCount((prev) => prev + 1);
    playShuffleSound();
    actionTimerRef.current = window.setTimeout(() => setShuffleAction('idle'), 2200);
  };

  return (
    <div className="max-w-6xl mx-auto py-12 px-4 sm:px-6 lg:px-8 space-y-12 text-amber-50">
      {/* Header */}
      <div className="text-center max-w-2xl mx-auto space-y-3">
        <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-mono uppercase tracking-widest">
          <Sliders className="w-3.5 h-3.5" />
          <span>Interactive Tactile Experience</span>
        </div>
        <h2 className="font-serif text-3xl sm:text-4xl font-normal tracking-wide text-amber-100">
          Interactive Shuffle & Slide Simulator
        </h2>
        <p className="text-stone-300 text-sm font-light">
          Compare the effortless air-cushion glide of Ankita Swami's 350 GSM linen stock against standard stiff card stock. Experience the fluid motion before holding the physical deck.
        </p>
      </div>

      {/* Mode Selector Toggle */}
      <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
        <div className="inline-flex p-1.5 rounded-full bg-stone-900 border border-amber-500/20 shadow-inner">
          <button
            onClick={() => setShuffleMode('ankita')}
            className={`flex items-center space-x-2 px-6 py-2.5 rounded-full text-xs font-mono uppercase tracking-wider transition-all ${
              shuffleMode === 'ankita'
                ? 'bg-gradient-to-r from-amber-500 to-amber-400 text-stone-950 font-bold shadow-lg shadow-amber-500/20'
                : 'text-stone-400 hover:text-amber-200'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>Ankita Swami 350 GSM Deck</span>
          </button>

          <button
            onClick={() => setShuffleMode('standard')}
            className={`flex items-center space-x-2 px-6 py-2.5 rounded-full text-xs font-mono uppercase tracking-wider transition-all ${
              shuffleMode === 'standard'
                ? 'bg-stone-700 text-amber-100 font-bold shadow-md'
                : 'text-stone-400 hover:text-amber-200'
            }`}
          >
            <AlertTriangle className="w-4 h-4" />
            <span>Standard Glossy Deck</span>
          </button>
        </div>

        <button
          onClick={() => setSoundEnabled(!soundEnabled)}
          className="p-2.5 rounded-full bg-stone-900 border border-amber-500/20 text-amber-300 hover:bg-stone-800 transition-colors"
          title="Toggle Shuffle Sound Effect"
        >
          {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-stone-500" />}
        </button>
      </div>

      {/* Main Interactive Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Stage Area */}
        <div className="lg:col-span-8 p-8 sm:p-12 rounded-3xl bg-stone-950/80 border border-amber-500/30 relative min-h-[420px] flex flex-col justify-between overflow-hidden shadow-2xl">
          {/* Subtle Stage Background */}
          <div className="absolute inset-0 bg-radial-gradient from-amber-500/5 via-transparent to-transparent pointer-events-none" />

          {/* Top Status */}
          <div className="flex justify-between items-center relative z-10 font-mono text-xs text-amber-400">
            <span className="flex items-center space-x-2">
              <Layers className="w-3.5 h-3.5 text-amber-400" />
              <span>
                {shuffleMode === 'ankita' ? 'Air-Cushion Velvet Linen Stock' : 'Heavy Stiff Gloss Paper'}
              </span>
            </span>
            <span className="tabular-nums">Shuffles Practiced: {shuffleCount}</span>
          </div>

          {/* Animated Card Deck Fan/Riffle Area */}
          <div className="my-12 relative h-48 flex items-center justify-center relative z-10">
            {shuffleAction === 'fan' ? (
              <div className="relative w-full max-w-md h-full flex items-center justify-center">
                {[...Array(11)].map((_, i) => {
                  const angle = (i - 5) * (shuffleMode === 'ankita' ? 12 : 6);
                  const sampleCard = TAROT_CARDS[(i * 7 + shuffleCount) % TAROT_CARDS.length];
                  return (
                    <motion.div
                      key={i}
                      initial={{ rotate: 0, x: 0 }}
                      animate={{ rotate: angle, x: (i - 5) * 18 }}
                      transition={{ duration: 0.5, delay: i * 0.03 }}
                      className="absolute w-28 h-44 rounded-xl border border-amber-500/40 shadow-xl overflow-hidden origin-bottom"
                      style={{
                        transformOrigin: 'bottom center',
                        background: 'linear-gradient(135deg, #1c1917, #0c0a09)',
                      }}
                    >
                      <TarotCardBack
                        card={sampleCard}
                        themeId={selectedThemeId}
                        themeTextureImage={cardBackImage}
                      />
                    </motion.div>
                  );
                })}
              </div>
            ) : shuffleAction === 'riffle' ? (
              <div className="relative w-full max-w-md h-full flex items-center justify-center space-x-12">
                <motion.div
                  animate={
                    shuffleMode === 'ankita'
                      ? { x: [-30, 0, -30], rotate: [-10, 0, -10] }
                      : { x: [-10, 0, -10], rotate: [-4, 0, -4] }
                  }
                  transition={{ duration: 1.2, repeat: 1 }}
                  className="relative w-28 h-44 rounded-xl border border-amber-500/40 shadow-2xl overflow-hidden"
                >
                  <TarotCardBack
                    card={TAROT_CARDS[shuffleCount % TAROT_CARDS.length]}
                    themeId={selectedThemeId}
                    themeTextureImage={cardBackImage}
                  />
                </motion.div>

                <motion.div
                  animate={
                    shuffleMode === 'ankita'
                      ? { x: [30, 0, 30], rotate: [10, 0, 10] }
                      : { x: [10, 0, 10], rotate: [4, 0, 4] }
                  }
                  transition={{ duration: 1.2, repeat: 1 }}
                  className="relative w-28 h-44 rounded-xl border border-amber-500/40 shadow-2xl overflow-hidden"
                >
                  <TarotCardBack
                    card={TAROT_CARDS[(shuffleCount + 21) % TAROT_CARDS.length]}
                    themeId={selectedThemeId}
                    themeTextureImage={cardBackImage}
                  />
                </motion.div>
              </div>
            ) : shuffleAction === 'overhand' ? (
              <div className="relative w-32 h-48 flex items-center justify-center">
                {[...Array(5)].map((_, i) => (
                  <motion.div
                    key={i}
                    animate={{
                      y: [0, -30 * (i + 1), 0],
                      x: [0, (i % 2 === 0 ? 15 : -15), 0],
                    }}
                    transition={{ duration: 0.8, delay: i * 0.1 }}
                    className="absolute inset-0 rounded-xl border border-amber-500/40 shadow-lg overflow-hidden"
                  >
                    <TarotCardBack
                      card={TAROT_CARDS[(i * 11 + shuffleCount) % TAROT_CARDS.length]}
                      themeId={selectedThemeId}
                      themeTextureImage={cardBackImage}
                    />
                  </motion.div>
                ))}
              </div>
            ) : (
              /* Idle Deck Stack */
              <div className="relative w-32 h-48 cursor-pointer group" onClick={() => handleTriggerShuffle('fan')}>
                {[...Array(6)].map((_, i) => (
                  <div
                    key={i}
                    className="absolute inset-0 rounded-xl border border-amber-500/30 shadow-xl overflow-hidden transition-transform duration-300"
                    style={{
                      transform: `translateY(${-i * 3}px) rotate(${i * 1.2}deg)`,
                      zIndex: 10 - i,
                    }}
                  >
                    <TarotCardBack
                      card={TAROT_CARDS[(i * 13 + shuffleCount) % TAROT_CARDS.length]}
                      themeId={selectedThemeId}
                      themeTextureImage={cardBackImage}
                    />
                  </div>
                ))}
                <div className="absolute -bottom-8 left-1/2 -translate-x-1/2 whitespace-nowrap text-[11px] font-mono text-amber-300/80 bg-stone-900/90 px-3 py-1 rounded-full border border-amber-500/20 opacity-0 group-hover:opacity-100 transition-opacity">
                  Click Deck To Fan
                </div>
              </div>
            )}
          </div>

          {/* Interactive Controls */}
          <div className="grid grid-cols-3 gap-3 relative z-10 pt-4 border-t border-amber-500/20">
            <button
              onClick={() => handleTriggerShuffle('riffle')}
              className="py-3 px-4 rounded-xl bg-stone-900 hover:bg-stone-800 border border-amber-500/30 text-amber-200 text-xs font-mono uppercase tracking-wider flex items-center justify-center space-x-2 transition-all active:scale-95"
            >
              <RefreshCw className="w-3.5 h-3.5 text-amber-400" />
              <span>Riffle Shuffle</span>
            </button>

            <button
              onClick={() => handleTriggerShuffle('overhand')}
              className="py-3 px-4 rounded-xl bg-stone-900 hover:bg-stone-800 border border-amber-500/30 text-amber-200 text-xs font-mono uppercase tracking-wider flex items-center justify-center space-x-2 transition-all active:scale-95"
            >
              <Layers className="w-3.5 h-3.5 text-amber-400" />
              <span>Overhand Slide</span>
            </button>

            <button
              onClick={() => handleTriggerShuffle('fan')}
              className="py-3 px-4 rounded-xl bg-stone-900 hover:bg-stone-800 border border-amber-500/30 text-amber-200 text-xs font-mono uppercase tracking-wider flex items-center justify-center space-x-2 transition-all active:scale-95"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>Arc Fan Spread</span>
            </button>
          </div>
        </div>

        {/* Metrics & Comparison Panel */}
        <div className="lg:col-span-4 space-y-6">
          <div className="p-6 rounded-3xl bg-stone-900/90 border border-amber-500/20 space-y-6">
            <div className="flex justify-between items-center pb-4 border-b border-amber-500/20">
              <h4 className="font-serif text-lg font-medium text-amber-100">Tactile Diagnostics</h4>
              <span className="text-xs font-mono text-amber-400">
                {shuffleMode === 'ankita' ? 'Grade: S+' : 'Grade: C-'}
              </span>
            </div>

            {/* Metric 1: Smoothness Score */}
            <div className="space-y-2">
              <div className="flex justify-between text-xs font-mono">
                <span className="text-stone-300">Glide Smoothness:</span>
                <span className="text-amber-300">{shuffleMode === 'ankita' ? '98.4%' : '42.1%'}</span>
              </div>
              <div className="w-full h-2 rounded-full bg-stone-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-700 ${
                    shuffleMode === 'ankita' ? 'w-[98%] bg-gradient-to-r from-amber-500 to-amber-300' : 'w-[42%] bg-stone-600'
                  }`}
                />
              </div>
            </div>

            {/* Metric 2: Card Flexibility */}
            <div className="space-y-2">
              <div className="flex justify-between text-xs font-mono">
                <span className="text-stone-300">Flex Snap Memory:</span>
                <span className="text-amber-300">{shuffleMode === 'ankita' ? '100% (350 GSM)' : '60% (300 GSM)'}</span>
              </div>
              <div className="w-full h-2 rounded-full bg-stone-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-700 ${
                    shuffleMode === 'ankita' ? 'w-[100%] bg-gradient-to-r from-amber-500 to-amber-300' : 'w-[60%] bg-stone-600'
                  }`}
                />
              </div>
            </div>

            {/* Metric 3: Friction Index */}
            <div className="space-y-2">
              <div className="flex justify-between text-xs font-mono">
                <span className="text-stone-300">Static Friction:</span>
                <span className="text-amber-300">{shuffleMode === 'ankita' ? 'Ultra-Low (Air Pocket)' : 'High (Sticks)'}</span>
              </div>
              <div className="w-full h-2 rounded-full bg-stone-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-700 ${
                    shuffleMode === 'ankita' ? 'w-[15%] bg-emerald-400' : 'w-[85%] bg-rose-500'
                  }`}
                />
              </div>
            </div>

            {/* Summary Box */}
            <div className="p-4 rounded-xl bg-stone-950/80 border border-amber-500/20 space-y-2">
              <h5 className="text-xs font-mono uppercase text-amber-300 flex items-center space-x-2">
                {shuffleMode === 'ankita' ? (
                  <CheckCircle className="w-4 h-4 text-emerald-400" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-500" />
                )}
                <span>{shuffleMode === 'ankita' ? 'Ankita Swami Guarantee' : 'Standard Paper Drawbacks'}</span>
              </h5>
              <p className="text-xs text-stone-300 font-light leading-relaxed">
                {shuffleMode === 'ankita'
                  ? 'European 350 GSM linen paper prevents card clumping. The velvet air-cushion surface lets cards cascade smoothly between your palms.'
                  : 'Common 300 GSM glossy cardboard sticks together in humid air, bends permanently after riffle shuffles, and chips around raw edges.'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
