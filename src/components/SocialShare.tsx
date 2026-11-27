import React, { useState, useRef, useEffect } from 'react';
import {
  Share2,
  Link2,
  Check,
  Mail,
  Send,
  MessageCircle,
  ExternalLink,
} from 'lucide-react';
import { ReadingHistoryEntry } from '../types';
import { publishSharedReading } from '../utils/firestoreService';
import {
  buildReadingPermalink,
  copyTextToClipboard,
  isMobileShareEnvironment,
} from '../utils/readingPermalink';

export interface SocialShareProps {
  entry: ReadingHistoryEntry;
  verifiedUserId?: string;
  variant?: 'row' | 'panel';
}

export const SocialShare: React.FC<SocialShareProps> = ({
  entry,
  verifiedUserId,
  variant = 'row',
}) => {
  const [status, setStatus] = useState<'idle' | 'copied' | 'shared'>('idle');
  const [linkCopied, setLinkCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const scheduleReset = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setStatus('idle');
      setLinkCopied(false);
    }, 2400);
  };

  const permalink = buildReadingPermalink(entry, verifiedUserId);
  const cardsSummary = entry.drawnCards
    .map((c) => `${c.positionTitle}: ${c.cardName}${c.isReversed ? ' (Reversed)' : ''}`)
    .join(' · ');

  const shareTitle = `${entry.spreadName} — Ankita Swami Tarot`;
  const shareSummary = [
    `Ankita Swami Tarot — ${entry.spreadName}`,
    entry.mood ? `Mood: ${entry.mood}` : null,
    `Cards: ${cardsSummary}`,
    entry.dailyInterpretation
      ? entry.dailyInterpretation.slice(0, 180)
      : entry.readingResponse?.ankitaBlessing
      ? `"${entry.readingResponse.ankitaBlessing}"`
      : null,
  ]
    .filter(Boolean)
    .join('\n');

  const syncPermalinkInBackground = () => {
    if (verifiedUserId) {
      void publishSharedReading(verifiedUserId, entry).catch((err) => {
        console.error('Background permalink publish failed:', err);
      });
    }
  };

  const handleCopyPermalink = async () => {
    syncPermalinkInBackground();
    const ok = await copyTextToClipboard(permalink);
    if (ok) {
      setLinkCopied(true);
      setStatus('copied');
      scheduleReset();
    }
  };

  const handlePrimaryShare = async () => {
    syncPermalinkInBackground();

    const canNativeMobileShare =
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      isMobileShareEnvironment();

    if (canNativeMobileShare) {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareSummary,
          url: permalink,
        });
        setStatus('shared');
        scheduleReset();
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
        // Non-abort error: fall through to clipboard permalink copy
      }
    }

    const copied = await copyTextToClipboard(permalink);
    if (copied) {
      setStatus('copied');
      setLinkCopied(true);
      scheduleReset();
    }
  };

  if (variant === 'row') {
    return (
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => void handlePrimaryShare()}
          aria-label={`Share ${entry.spreadName} reading`}
          title={
            typeof navigator !== 'undefined' &&
            typeof navigator.share === 'function' &&
            isMobileShareEnvironment()
              ? 'Share via device share sheet'
              : 'Copy reading permalink to clipboard'
          }
          className="px-3 py-2 rounded-lg bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-stone-800 hover:border-amber-700/50 dark:hover:border-amber-400/60 text-xs font-mono flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
        >
          {status === 'copied' || status === 'shared' ? (
            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          ) : (
            <Share2 className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
          )}
          <span>
            {status === 'shared'
              ? 'Shared!'
              : status === 'copied'
              ? 'Link Copied'
              : 'Share'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => void handleCopyPermalink()}
          aria-label={`Copy permalink for ${entry.spreadName}`}
          title="Copy reading permalink"
          className="p-2 rounded-lg bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/20 text-stone-700 dark:text-stone-300 hover:text-amber-900 dark:hover:text-amber-200 hover:border-amber-700/50 dark:hover:border-amber-400/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
        >
          {linkCopied ? (
            <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <Link2 className="w-4 h-4" />
          )}
        </button>
      </div>
    );
  }

  const encodedUrl = encodeURIComponent(permalink);
  const encodedText = encodeURIComponent(shareSummary);
  const encodedCombined = encodeURIComponent(`${shareSummary}\n\n${permalink}`);
  const encodedTitle = encodeURIComponent(shareTitle);

  const socialChannels = [
    {
      name: 'X',
      href: `https://twitter.com/intent/tweet?text=${encodedText}&url=${encodedUrl}`,
      icon: Share2,
    },
    {
      name: 'WhatsApp',
      href: `https://wa.me/?text=${encodedCombined}`,
      icon: MessageCircle,
    },
    {
      name: 'Facebook',
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}&quote=${encodedText}`,
      icon: ExternalLink,
    },
    {
      name: 'LinkedIn',
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
      icon: ExternalLink,
    },
    {
      name: 'Telegram',
      href: `https://t.me/share/url?url=${encodedUrl}&text=${encodedText}`,
      icon: Send,
    },
    {
      name: 'Email',
      href: `mailto:?subject=${encodedTitle}&body=${encodedCombined}`,
      icon: Mail,
    },
  ];

  return (
    <div className="pt-4 border-t border-amber-800/15 dark:border-amber-500/15 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <span className="text-xs font-mono uppercase tracking-widest text-amber-800 dark:text-amber-300 block">
            Social Share & Permalink
          </span>
          <p className="text-xs font-mono text-stone-600 dark:text-stone-400 truncate max-w-xl" title={permalink}>
            {permalink}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handlePrimaryShare()}
            className="px-4 py-2 rounded-lg bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 font-mono font-semibold text-xs hover:brightness-110 flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            {status === 'shared' || status === 'copied' ? (
              <Check className="w-3.5 h-3.5" />
            ) : (
              <Share2 className="w-3.5 h-3.5" />
            )}
            <span>
              {status === 'shared'
                ? 'Shared!'
                : status === 'copied'
                ? 'Permalink Copied'
                : 'Share Reading'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void handleCopyPermalink()}
            className="px-3.5 py-2 rounded-lg bg-white dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 hover:bg-[#f4efe4] dark:hover:bg-stone-800 text-xs font-mono flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            {linkCopied ? (
              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Link2 className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
            )}
            <span>{linkCopied ? 'Copied!' : 'Copy Permalink'}</span>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {socialChannels.map((channel) => {
          const Icon = channel.icon;
          return (
            <a
              key={channel.name}
              href={channel.href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={syncPermalinkInBackground}
              className="px-3 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/20 hover:border-amber-700 dark:hover:border-amber-400 text-xs font-mono text-stone-900 dark:text-amber-100 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <Icon className="w-3 h-3 text-amber-700 dark:text-amber-400" />
              <span>{channel.name}</span>
            </a>
          );
        })}
      </div>
    </div>
  );
};
