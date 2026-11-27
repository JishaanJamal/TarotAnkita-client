import React, { useState } from 'react';
import { Sparkles, Phone } from 'lucide-react';

export const Footer: React.FC = () => {
  const [email, setEmail] = useState('');
  const [subscribed, setSubscribed] = useState(false);

  const handleSubscribe = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;
    setSubscribed(true);
    setTimeout(() => setSubscribed(false), 4000);
    setEmail('');
  };

  return (
    <footer className="bg-[#f3ede1] dark:bg-stone-950 border-t border-amber-800/15 dark:border-amber-500/20 text-stone-900 dark:text-amber-50 pt-16 pb-12 transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-12 border-b border-amber-800/15 dark:border-amber-500/15">
          {/* Brand Info */}
          <div className="md:col-span-5 space-y-4">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-full bg-amber-500/20 flex items-center justify-center border border-amber-700/30 dark:border-amber-500/40">
                <Sparkles className="w-5 h-5 text-amber-700 dark:text-amber-300" />
              </div>
              <span className="font-serif text-xl font-medium tracking-wider text-stone-900 dark:text-amber-100">
                ANKITA SWAMI TAROT
              </span>
            </div>

            <p className="text-stone-600 dark:text-stone-400 text-xs font-light max-w-sm leading-relaxed">
              Crafted on 350 GSM European linen card stock with a velvet-touch air-cushion finish. Designed for effortless shuffling, tactile durability, and deep intuitive alignment.
            </p>

            <div className="pt-1 flex items-center space-x-2 text-xs font-mono text-amber-800 dark:text-amber-300">
              <Phone className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
              <span>
                Direct Consultation Line:{' '}
                <a href="tel:+918209698398" className="hover:underline font-semibold text-amber-900 dark:text-amber-200">
                  +91 8209698398
                </a>
              </span>
            </div>
          </div>

          {/* Deck Care Guide */}
          <div className="md:col-span-3 space-y-3">
            <h4 className="font-mono text-xs uppercase tracking-widest text-amber-800 dark:text-amber-300">
              Deck Care & Storage
            </h4>
            <ul className="space-y-2 text-xs text-stone-600 dark:text-stone-400 font-light">
              <li>✦ Store in magnetic keepsake box or velvet pouch</li>
              <li>✦ Keep away from excess humidity</li>
              <li>✦ Cleanse cards periodically with clear quartz</li>
              <li>✦ 350 GSM linen retains 100% flex memory</li>
            </ul>
          </div>

          {/* Newsletter */}
          <div className="md:col-span-4 space-y-3">
            <h4 className="font-mono text-xs uppercase tracking-widest text-amber-800 dark:text-amber-300">
              Tarot Guidance Newsletter
            </h4>
            <p className="text-xs text-stone-600 dark:text-stone-400 font-light">
              Subscribe for monthly tarot spread guides and new deck edition updates directly from Ankita Swami.
            </p>

            <form onSubmit={handleSubscribe} className="flex space-x-2 pt-1">
              <input
                type="email"
                required
                placeholder="Enter your email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-2.5 rounded-full bg-white dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/30 text-xs text-stone-900 dark:text-amber-100 placeholder-stone-500 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
              />
              <button
                type="submit"
                className="px-5 py-2.5 rounded-full bg-amber-500 text-stone-950 font-medium text-xs uppercase tracking-wider hover:brightness-110 shrink-0"
              >
                Join
              </button>
            </form>
            {subscribed && (
              <span className="block text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                ✦ Welcome to Ankita Swami's inner spiritual circle!
              </span>
            )}
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="flex flex-col sm:flex-row justify-between items-center text-xs font-mono text-stone-600 dark:text-stone-500 gap-4">
          <p>© {new Date().getFullYear()} Ankita Swami Tarot Deck. All Rights Reserved.</p>
          <div className="flex space-x-6">
            <span>78-Card Linen Edition</span>
            <span>Worldwide Tracked Shipping</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
