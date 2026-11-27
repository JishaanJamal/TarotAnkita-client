import React from 'react';
import { Sparkles, ArrowRight, ShieldCheck, RefreshCw, Feather, Award } from 'lucide-react';

interface HeroProps {
  setActiveTab: (tab: string) => void;
  deckBoxImage: string;
}

export const Hero: React.FC<HeroProps> = ({ setActiveTab, deckBoxImage }) => {
  return (
    <section className="relative min-h-[85vh] flex items-center justify-center overflow-hidden bg-gradient-to-b from-[#faf7f0] via-[#f5efe2] to-[#faf7f0] dark:from-stone-950 dark:via-stone-900 dark:to-stone-950 text-stone-900 dark:text-amber-50 pt-10 pb-16 border-b border-amber-800/15 dark:border-amber-500/20 transition-colors duration-200">
      {/* Background Celestial Lights */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-amber-400/15 dark:bg-amber-500/10 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute top-1/3 left-10 w-72 h-72 bg-amber-300/20 dark:bg-purple-900/20 rounded-full blur-[100px] pointer-events-none" />
      <div className="absolute bottom-10 right-10 w-96 h-96 bg-amber-500/10 dark:bg-amber-600/10 rounded-full blur-[110px] pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
        {/* Left Column: Text & Features */}
        <div className="lg:col-span-7 space-y-8 text-center lg:text-left">
          <div className="inline-flex items-center space-x-2 px-4 py-2 rounded-full bg-amber-500/10 border border-amber-700/25 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs font-mono uppercase tracking-widest backdrop-blur-sm">
            <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>Official Ankita Swami Tarot Deck</span>
          </div>

          <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl font-normal leading-tight tracking-wide text-stone-900 dark:text-amber-100">
            A 78-Card Deck with <br className="hidden sm:inline" />
            <span className="italic font-serif bg-gradient-to-r from-amber-700 via-amber-600 to-amber-800 dark:from-amber-200 dark:via-amber-400 dark:to-amber-200 bg-clip-text text-transparent">
              Durable Linen Card Stock
            </span>{' '}
            That Shuffles Like Silk.
          </h1>

          <p className="text-stone-700 dark:text-stone-300 text-base sm:text-lg max-w-2xl mx-auto lg:mx-0 leading-relaxed font-light">
            Crafted for intuitive readers, beginners, and collectors. Designed on 350 GSM European linen stock with a velvet-touch air-cushion finish that glides seamlessly without catching or bending.
          </p>

          {/* Key Feature Badges */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2 max-w-xl mx-auto lg:mx-0 text-left">
            <div className="p-3.5 rounded-xl bg-white/85 dark:bg-stone-900/80 border border-amber-800/15 dark:border-amber-500/20 backdrop-blur-sm shadow-sm dark:shadow-none flex items-start space-x-3">
              <RefreshCw className="w-5 h-5 text-amber-700 dark:text-amber-400 mt-0.5 shrink-0" />
              <div>
                <h4 className="text-xs font-semibold text-amber-900 dark:text-amber-200 uppercase tracking-wider">Smooth Glide</h4>
                <p className="text-[11px] text-stone-600 dark:text-stone-400 font-light mt-0.5">Air-cushion velvet texture for effortless shuffling</p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-white/85 dark:bg-stone-900/80 border border-amber-800/15 dark:border-amber-500/20 backdrop-blur-sm shadow-sm dark:shadow-none flex items-start space-x-3">
              <ShieldCheck className="w-5 h-5 text-amber-700 dark:text-amber-400 mt-0.5 shrink-0" />
              <div>
                <h4 className="text-xs font-semibold text-amber-900 dark:text-amber-200 uppercase tracking-wider">350 GSM Stock</h4>
                <p className="text-[11px] text-stone-600 dark:text-stone-400 font-light mt-0.5">Anti-bend core crafted to last a lifetime</p>
              </div>
            </div>

            <div className="col-span-2 sm:col-span-1 p-3.5 rounded-xl bg-white/85 dark:bg-stone-900/80 border border-amber-800/15 dark:border-amber-500/20 backdrop-blur-sm shadow-sm dark:shadow-none flex items-start space-x-3">
              <Award className="w-5 h-5 text-amber-700 dark:text-amber-400 mt-0.5 shrink-0" />
              <div>
                <h4 className="text-xs font-semibold text-amber-900 dark:text-amber-200 uppercase tracking-wider">Gilded Gold</h4>
                <p className="text-[11px] text-stone-600 dark:text-stone-400 font-light mt-0.5">Heat-sealed foil edges that never rub off</p>
              </div>
            </div>
          </div>

          {/* CTAs */}
          <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-4 pt-4">
            <button
              onClick={() => {
                setActiveTab('overview');
                setTimeout(() => {
                  document.getElementById('deck-showcase')?.scrollIntoView({ behavior: 'smooth' });
                }, 50);
              }}
              className="w-full sm:w-auto px-8 py-4 rounded-full bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 text-stone-950 font-medium text-sm tracking-widest uppercase shadow-xl shadow-amber-500/20 hover:brightness-110 hover:scale-[1.02] active:scale-95 transition-all flex items-center justify-center space-x-2"
            >
              <span>Explore The Deck Set</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              onClick={() => setActiveTab('shuffle-test')}
              className="w-full sm:w-auto px-8 py-4 rounded-full bg-white dark:bg-stone-900/90 border border-amber-700/25 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 font-medium text-sm tracking-widest uppercase hover:bg-amber-50 dark:hover:bg-stone-800 dark:hover:text-amber-100 shadow-sm dark:shadow-none transition-all flex items-center justify-center space-x-2"
            >
              <Feather className="w-4 h-4 text-amber-700 dark:text-amber-400" />
              <span>Test Shuffle Feeling</span>
            </button>
          </div>
        </div>

        {/* Right Column: Hero Visual Asset */}
        <div className="lg:col-span-5 flex justify-center relative">
          <div className="relative w-full max-w-md aspect-square rounded-3xl p-3 bg-gradient-to-tr from-amber-500/30 via-amber-400/15 to-purple-500/15 dark:to-purple-500/20 border border-amber-700/25 dark:border-amber-500/30 shadow-2xl shadow-amber-900/15 dark:shadow-amber-900/30 group">
            <div className="w-full h-full rounded-2xl overflow-hidden relative">
              <img
                src={deckBoxImage}
                alt="Ankita Swami Tarot Deck Box Set"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                referrerPolicy="no-referrer"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-stone-950 via-transparent to-transparent opacity-60" />

              <div className="absolute bottom-4 left-4 right-4 p-4 rounded-xl bg-stone-950/85 backdrop-blur-md border border-amber-500/30 flex items-center justify-between">
                <div>
                  <span className="block font-serif text-sm font-medium text-amber-100">Full 78-Card Set</span>
                  <span className="block text-xs text-amber-300/90 font-mono">Includes 120-Page Guidebook</span>
                </div>
                <div className="px-3 py-1 rounded-full bg-amber-500/20 text-amber-200 text-xs font-mono font-semibold border border-amber-500/40">
                  ★ 4.98 (340+ Reviews)
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
