import React, { useState, useRef, useEffect } from 'react';
import { Sliders, RefreshCw, Layers, Sparkles, Volume2, VolumeX, CheckCircle, AlertTriangle, RotateCw } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { TAROT_CARDS } from '../data/tarotCards';
import { TarotCard } from '../types';
import { TarotCardBack } from './TarotCardBack';
import { TarotCardFlip } from './TarotCardFlip';

interface ShuffleSimulatorProps {
  cardBackImage: string;
  selectedThemeId: string;
}

function fisherYatesShuffleDeck(cards: TarotCard[]): TarotCard[] {
  const copy = [...cards];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const ShuffleSimulator: React.FC<ShuffleSimulatorProps> = ({
  cardBackImage,
  selectedThemeId,
}) => {
  const [shuffleMode, setShuffleMode] = useState<'ankita' | 'standard'>('ankita');
  const [shuffleAction, setShuffleAction] = useState<'idle' | 'riffle' | 'overhand' | 'fan'>('idle');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [shuffleCount, setShuffleCount] = useState<number>(0);
  const [deckOrder, setDeckOrder] = useState<TarotCard[]>(() => fisherYatesShuffleDeck(TAROT_CARDS));
  const [peekCard, setPeekCard] = useState<{ card: TarotCard; isReversed: boolean } | null>(null);
  const [isPeekRevealed, setIsPeekRevealed] = useState<boolean>(false);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const actionTimerRef = useRef<number | null>(null);
  const soundTimersRef = useRef<number[]>([]);
  const shouldReduceMotion = useReducedMotion();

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
    setPeekCard(null);
    setIsPeekRevealed(false);
    setDeckOrder((prev) => fisherYatesShuffleDeck(prev));
    setShuffleAction(type);
    setShuffleCount((prev) => prev + 1);
    playShuffleSound();
    actionTimerRef.current = window.setTimeout(
      () => setShuffleAction('idle'),
      shouldReduceMotion ? 400 : 1800
    );
  };

  const handleDrawTopCard = () => {
    if (actionTimerRef.current !== null) {
      window.clearTimeout(actionTimerRef.current);
    }
    setShuffleAction('idle');
    const nextDeck = fisherYatesShuffleDeck(deckOrder);
    setDeckOrder(nextDeck);
    const chosen = nextDeck[0];
    const isReversed = Math.random() < 0.25;
    setPeekCard({ card: chosen, isReversed });
    setIsPeekRevealed(false);
    playShuffleSound();
    window.setTimeout(() => setIsPeekRevealed(true), 120);
  };

  return (
    <div className="max-w-6xl mx-auto py-12 px-4 sm:px-6 lg:px-8 space-y-12 text-stone-900 dark:text-amber-50">
      {/* Header */}
      <div className="text-center max-w-2xl mx-auto space-y-3">
        <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-700/25 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs font-mono uppercase tracking-widest">
          <Sliders className="w-3.5 h-3.5" />
          <span>Interactive Tactile Experience</span>
        </div>
        <h2 className="font-serif text-3xl sm:text-4xl font-normal tracking-wide text-stone-900 dark:text-amber-100">
          Interactive Shuffle & Slide Simulator
        </h2>
        <p className="text-stone-700 dark:text-stone-300 text-sm font-light">
          Shuffle the live 78-card deck, compare air-cushion linen glide against glossy card stock, and cut the top card to inspect its draw orientation.
        </p>
      </div>

      {/* Mode Selector Toggle */}
      <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
        <div className="inline-flex p-1.5 rounded-full bg-[#f4efe4] dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/20 shadow-inner">
          <button
            type="button"
            onClick={() => setShuffleMode('ankita')}
            className={`flex items-center space-x-2 px-6 py-2.5 rounded-full text-xs font-mono uppercase tracking-wider transition-all ${
              shuffleMode === 'ankita'
                ? 'bg-gradient-to-r from-amber-600 to-amber-500 dark:from-amber-500 dark:to-amber-400 text-white dark:text-stone-950 font-bold shadow-lg shadow-amber-500/20'
                : 'text-stone-600 dark:text-stone-400 hover:text-amber-900 dark:hover:text-amber-200'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>Ankita Swami 350 GSM Deck</span>
          </button>

          <button
            type="button"
            onClick={() => setShuffleMode('standard')}
            className={`flex items-center space-x-2 px-6 py-2.5 rounded-full text-xs font-mono uppercase tracking-wider transition-all ${
              shuffleMode === 'standard'
                ? 'bg-stone-800 dark:bg-stone-700 text-amber-50 dark:text-amber-100 font-bold shadow-md'
                : 'text-stone-600 dark:text-stone-400 hover:text-amber-900 dark:hover:text-amber-200'
            }`}
          >
            <AlertTriangle className="w-4 h-4" />
            <span>Standard Glossy Deck</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setSoundEnabled(!soundEnabled)}
          aria-label="Toggle shuffle sound effect"
          className="p-2.5 rounded-full bg-white dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/20 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-stone-800 transition-colors shadow-sm dark:shadow-none"
          title="Toggle Shuffle Sound Effect"
        >
          {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-stone-500" />}
        </button>
      </div>

      {/* Main Interactive Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Stage Area */}
        <div className="lg:col-span-8 p-8 sm:p-12 rounded-3xl bg-[#f4efe4]/90 dark:bg-stone-950/80 border border-amber-800/20 dark:border-amber-500/30 relative min-h-[450px] flex flex-col justify-between overflow-hidden shadow-xl dark:shadow-2xl">
          {/* Top Status */}
          <div className="flex flex-wrap justify-between items-center gap-2 relative z-10 font-mono text-xs text-amber-800 dark:text-amber-400">
            <span className="flex items-center space-x-2">
              <Layers className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
              <span>
                {shuffleMode === 'ankita' ? 'Air-Cushion Velvet Linen Stock' : 'Heavy Stiff Gloss Paper'}
              </span>
            </span>
            <span className="tabular-nums">Shuffles Practiced: {shuffleCount}</span>
          </div>

          {/* Animated Card Deck Fan/Riffle Area */}
          <div className="my-10 relative min-h-56 flex items-center justify-center z-10">
            {shuffleAction === 'fan' ? (
              <div className="relative w-full max-w-md h-48 flex items-center justify-center">
                {[...Array(11)].map((_, i) => {
                  const angle = (i - 5) * (shuffleMode === 'ankita' ? 12 : 6);
                  const sampleCard = deckOrder[i % deckOrder.length];
                  return (
                    <motion.div
                      key={sampleCard.id}
                      initial={shouldReduceMotion ? false : { rotate: 0, x: 0 }}
                      animate={{ rotate: angle, x: (i - 5) * 18 }}
                      transition={{ duration: 0.5, delay: shouldReduceMotion ? 0 : i * 0.03 }}
                      className="absolute w-28 h-44 rounded-xl border border-amber-500/40 shadow-xl overflow-hidden origin-bottom bg-stone-950"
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
              <div className="relative w-full max-w-md h-48 flex items-center justify-center space-x-12">
                <motion.div
                  animate={
                    shouldReduceMotion
                      ? undefined
                      : shuffleMode === 'ankita'
                      ? { x: [-30, 0, -30], rotate: [-10, 0, -10] }
                      : { x: [-10, 0, -10], rotate: [-4, 0, -4] }
                  }
                  transition={{ duration: 1.0, repeat: 1 }}
                  className="relative w-28 h-44 rounded-xl border border-amber-500/40 shadow-2xl overflow-hidden"
                >
                  <TarotCardBack
                    card={deckOrder[0]}
                    themeId={selectedThemeId}
                    themeTextureImage={cardBackImage}
                  />
                </motion.div>

                <motion.div
                  animate={
                    shouldReduceMotion
                      ? undefined
                      : shuffleMode === 'ankita'
                      ? { x: [30, 0, 30], rotate: [10, 0, 10] }
                      : { x: [10, 0, 10], rotate: [4, 0, 4] }
                  }
                  transition={{ duration: 1.0, repeat: 1 }}
                  className="relative w-28 h-44 rounded-xl border border-amber-500/40 shadow-2xl overflow-hidden"
                >
                  <TarotCardBack
                    card={deckOrder[39]}
                    themeId={selectedThemeId}
                    themeTextureImage={cardBackImage}
                  />
                </motion.div>
              </div>
            ) : shuffleAction === 'overhand' ? (
              <div className="relative w-32 h-48 flex items-center justify-center">
                {[...Array(5)].map((_, i) => {
                  const sampleCard = deckOrder[i % deckOrder.length];
                  return (
                    <motion.div
                      key={sampleCard.id}
                      animate={
                        shouldReduceMotion
                          ? undefined
                          : {
                              y: [0, -30 * (i + 1), 0],
                              x: [0, i % 2 === 0 ? 15 : -15, 0],
                            }
                      }
                      transition={{ duration: 0.75, delay: shouldReduceMotion ? 0 : i * 0.08 }}
                      className="absolute inset-0 rounded-xl border border-amber-500/40 shadow-lg overflow-hidden"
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
            ) : peekCard ? (
              <div className="flex flex-col sm:flex-row items-center gap-6 animate-fadeIn">
                <button
                  type="button"
                  onClick={() => setIsPeekRevealed((prev) => !prev)}
                  aria-label={`Flip ${peekCard.card.name}`}
                  className="relative w-36 aspect-[3/5] rounded-2xl border-2 border-amber-600/80 dark:border-amber-400/80 shadow-2xl bg-stone-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                >
                  <TarotCardFlip
                    card={peekCard.card}
                    isFaceDown={!isPeekRevealed}
                    isReversed={peekCard.isReversed}
                    selectedThemeId={selectedThemeId}
                    cardBackImage={cardBackImage}
                  />
                </button>
                <div className="max-w-xs text-center sm:text-left space-y-2">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-amber-700 dark:text-amber-400 block">
                    Drawn Top Card · {peekCard.isReversed ? 'Reversed' : 'Upright'}
                  </span>
                  <h3 className="font-serif text-xl text-stone-900 dark:text-amber-100">
                    {peekCard.card.name}
                  </h3>
                  <p className="text-xs text-stone-700 dark:text-stone-300 font-light leading-relaxed">
                    {peekCard.isReversed ? peekCard.card.reversedMeaning : peekCard.card.uprightMeaning}
                  </p>
                  <button
                    type="button"
                    onClick={() => setIsPeekRevealed((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 text-[11px] font-mono text-amber-800 dark:text-amber-300 hover:underline pt-1"
                  >
                    <RotateCw className="w-3 h-3" />
                    <span>{isPeekRevealed ? 'Turn Face Down' : 'Turn Face Up'}</span>
                  </button>
                </div>
              </div>
            ) : (
              /* Idle Deck Stack */
              <button
                type="button"
                onClick={() => handleTriggerShuffle('fan')}
                aria-label="Fan the 78-card tarot deck"
                className="relative w-32 h-52 cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded-xl"
              >
                {[...Array(6)].map((_, i) => {
                  const stackCard = deckOrder[i];
                  return (
                    <motion.div
                      key={stackCard.id}
                      animate={{
                        y: -i * 3,
                        rotate: i * 1.2,
                        zIndex: 10 - i,
                      }}
                      className="absolute inset-0 rounded-xl border border-amber-500/30 shadow-xl overflow-hidden bg-stone-950"
                    >
                      <TarotCardBack
                        card={stackCard}
                        themeId={selectedThemeId}
                        themeTextureImage={cardBackImage}
                      />
                    </motion.div>
                  );
                })}
                <span className="absolute -bottom-8 left-1/2 -translate-x-1/2 whitespace-nowrap text-[11px] font-mono text-amber-900 dark:text-amber-300/90 bg-white/95 dark:bg-stone-900/90 px-3 py-1 rounded-full border border-amber-800/20 dark:border-amber-500/20 opacity-0 group-hover:opacity-100 transition-opacity shadow-sm dark:shadow-none">
                  Click Deck To Fan
                </span>
              </button>
            )}
          </div>

          {/* Interactive Controls */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 relative z-10 pt-4 border-t border-amber-800/15 dark:border-amber-500/20">
            <button
              type="button"
              onClick={() => handleTriggerShuffle('riffle')}
              className="py-3 px-3 rounded-xl bg-white dark:bg-stone-900 hover:bg-amber-50 dark:hover:bg-stone-800 border border-amber-800/20 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs font-mono uppercase tracking-wider flex items-center justify-center space-x-1.5 shadow-sm dark:shadow-none transition-all active:scale-95"
            >
              <RefreshCw className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
              <span>Riffle</span>
            </button>

            <button
              type="button"
              onClick={() => handleTriggerShuffle('overhand')}
              className="py-3 px-3 rounded-xl bg-white dark:bg-stone-900 hover:bg-amber-50 dark:hover:bg-stone-800 border border-amber-800/20 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs font-mono uppercase tracking-wider flex items-center justify-center space-x-1.5 shadow-sm dark:shadow-none transition-all active:scale-95"
            >
              <Layers className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
              <span>Overhand</span>
            </button>

            <button
              type="button"
              onClick={() => handleTriggerShuffle('fan')}
              className="py-3 px-3 rounded-xl bg-white dark:bg-stone-900 hover:bg-amber-50 dark:hover:bg-stone-800 border border-amber-800/20 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs font-mono uppercase tracking-wider flex items-center justify-center space-x-1.5 shadow-sm dark:shadow-none transition-all active:scale-95"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
              <span>Arc Fan</span>
            </button>

            <button
              type="button"
              onClick={handleDrawTopCard}
              className="py-3 px-3 rounded-xl bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 text-stone-950 font-semibold text-xs font-mono uppercase tracking-wider flex items-center justify-center space-x-1.5 shadow-md transition-all hover:brightness-110 active:scale-95"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Cut & Draw</span>
            </button>
          </div>
        </div>

        {/* Metrics & Comparison Panel */}
        <div className="lg:col-span-4 space-y-6">
          <div className="p-6 rounded-3xl bg-white/95 dark:bg-stone-900/90 border border-amber-800/15 dark:border-amber-500/20 shadow-lg dark:shadow-none space-y-6">
            <div className="flex justify-between items-center pb-4 border-b border-amber-800/15 dark:border-amber-500/20">
              <h4 className="font-serif text-lg font-medium text-stone-900 dark:text-amber-100">Tactile Diagnostics</h4>
              <span className="text-xs font-mono text-amber-700 dark:text-amber-400">
                {shuffleMode === 'ankita' ? 'Grade: S+' : 'Grade: C-'}
              </span>
            </div>

            {/* Metric 1: Smoothness Score */}
            <div className="space-y-2">
              <div className="flex justify-between text-xs font-mono">
                <span className="text-stone-700 dark:text-stone-300">Glide Smoothness:</span>
                <span className="text-amber-800 dark:text-amber-300">{shuffleMode === 'ankita' ? '98.4%' : '42.1%'}</span>
              </div>
              <div className="w-full h-2 rounded-full bg-stone-200 dark:bg-stone-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-700 ${
                    shuffleMode === 'ankita' ? 'w-[98%] bg-gradient-to-r from-amber-500 to-amber-300' : 'w-[42%] bg-stone-500 dark:bg-stone-600'
                  }`}
                />
              </div>
            </div>

            {/* Metric 2: Card Flexibility */}
            <div className="space-y-2">
              <div className="flex justify-between text-xs font-mono">
                <span className="text-stone-700 dark:text-stone-300">Flex Snap Memory:</span>
                <span className="text-amber-800 dark:text-amber-300">{shuffleMode === 'ankita' ? '100% (350 GSM)' : '60% (300 GSM)'}</span>
              </div>
              <div className="w-full h-2 rounded-full bg-stone-200 dark:bg-stone-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-700 ${
                    shuffleMode === 'ankita' ? 'w-[100%] bg-gradient-to-r from-amber-500 to-amber-300' : 'w-[60%] bg-stone-500 dark:bg-stone-600'
                  }`}
                />
              </div>
            </div>

            {/* Metric 3: Friction Index */}
            <div className="space-y-2">
              <div className="flex justify-between text-xs font-mono">
                <span className="text-stone-700 dark:text-stone-300">Static Friction:</span>
                <span className="text-amber-800 dark:text-amber-300">{shuffleMode === 'ankita' ? 'Ultra-Low (Air Pocket)' : 'High (Sticks)'}</span>
              </div>
              <div className="w-full h-2 rounded-full bg-stone-200 dark:bg-stone-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-700 ${
                    shuffleMode === 'ankita' ? 'w-[15%] bg-emerald-500 dark:bg-emerald-400' : 'w-[85%] bg-rose-500'
                  }`}
                />
              </div>
            </div>

            {/* Summary Box */}
            <div className="p-4 rounded-xl bg-[#f4efe4] dark:bg-stone-950/80 border border-amber-800/15 dark:border-amber-500/20 space-y-2">
              <h5 className="text-xs font-mono uppercase text-amber-800 dark:text-amber-300 flex items-center space-x-2">
                {shuffleMode === 'ankita' ? (
                  <CheckCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-500" />
                )}
                <span>{shuffleMode === 'ankita' ? 'Ankita Swami Guarantee' : 'Standard Paper Drawbacks'}</span>
              </h5>
              <p className="text-xs text-stone-700 dark:text-stone-300 font-light leading-relaxed">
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
