import React, { useState } from 'react';
import { AlertCircle, X } from 'lucide-react';

export const DisclaimerBanner: React.FC = () => {
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;

  return (
    <div className="bg-amber-100/90 dark:bg-amber-950/80 border-b border-amber-700/20 dark:border-amber-500/30 px-4 py-2.5 text-xs text-amber-950 dark:text-amber-200/90 backdrop-blur-md transition-colors duration-200">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
        <div className="flex items-center space-x-2.5">
          <AlertCircle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
          <p className="font-light leading-tight">
            <strong className="font-semibold text-amber-900 dark:text-amber-300">Spiritual Insight Disclaimer:</strong> Tarot readings, live card web searches, and AI oracle responses provided on this website are for self-reflection, spiritual guidance, and entertainment purposes only. They do not constitute or replace professional medical, legal, financial, or psychological advice.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="text-amber-800/70 hover:text-amber-950 dark:text-amber-400/70 dark:hover:text-amber-200 p-1 rounded-full shrink-0"
          title="Dismiss Disclaimer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
