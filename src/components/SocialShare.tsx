import React, { useState, useRef, useEffect } from 'react';
import {
  Share2,
  Link2,
  Check,
  Mail,
  Send,
  MessageCircle,
  ExternalLink,
  Copy,
  X,
} from 'lucide-react';
import { ReadingHistoryEntry } from '../types';
import { publishSharedReading } from '../utils/firestoreService';
import {
  buildReadingPermalink,
  copyTextToClipboard,
  formatShareableReadingText,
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
  const [resultsCopied, setResultsCopied] = useState(false);
  const [showRowPopover, setShowRowPopover] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [resolvedPermalink, setResolvedPermalink] = useState<string>(() =>
    buildReadingPermalink(entry, verifiedUserId)
  );
  const timerRef = useRef<number | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setResolvedPermalink(buildReadingPermalink(entry, verifiedUserId));
  }, [entry, verifiedUserId]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!showRowPopover) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setShowRowPopover(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowRowPopover(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [showRowPopover]);

  const scheduleReset = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setStatus('idle');
      setLinkCopied(false);
      setResultsCopied(false);
    }, 2600);
  };

  const resolveWorkingPermalink = async (): Promise<string> => {
    if (!verifiedUserId) {
      const snapshotLink = buildReadingPermalink(entry, undefined);
      setResolvedPermalink(snapshotLink);
      return snapshotLink;
    }

    setIsPublishing(true);
    try {
      await publishSharedReading(verifiedUserId, entry);
      const firestoreLink = buildReadingPermalink(entry, verifiedUserId);
      setResolvedPermalink(firestoreLink);
      return firestoreLink;
    } catch (err) {
      console.error('Firestore permalink publish failed, using snapshot permalink:', err);
      const fallbackLink = buildReadingPermalink(entry, undefined);
      setResolvedPermalink(fallbackLink);
      return fallbackLink;
    } finally {
      setIsPublishing(false);
    }
  };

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

  const handleCopyPermalink = async () => {
    const link = await resolveWorkingPermalink();
    const ok = await copyTextToClipboard(link);
    if (ok) {
      setLinkCopied(true);
      setStatus('copied');
      scheduleReset();
    }
  };

  const handleCopyFullResultsWithLink = async () => {
    const link = await resolveWorkingPermalink();
    const fullText = formatShareableReadingText(entry, link);
    const ok = await copyTextToClipboard(fullText);
    if (ok) {
      setResultsCopied(true);
      setStatus('copied');
      scheduleReset();
    }
  };

  const handlePrimaryShare = async () => {
    const link = await resolveWorkingPermalink();

    const canNativeMobileShare =
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      isMobileShareEnvironment();

    if (canNativeMobileShare) {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareSummary,
          url: link,
        });
        setStatus('shared');
        scheduleReset();
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
      }
    }

    const copied = await copyTextToClipboard(link);
    if (copied) {
      setStatus('copied');
      setLinkCopied(true);
      scheduleReset();
    }
    if (variant === 'row') {
      setShowRowPopover(true);
    }
  };

  const encodedUrl = encodeURIComponent(resolvedPermalink);
  const encodedText = encodeURIComponent(shareSummary);
  const encodedCombined = encodeURIComponent(`${shareSummary}\n\n${resolvedPermalink}`);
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

  if (variant === 'row') {
    return (
      <div className="relative flex items-center gap-1.5 shrink-0" ref={popoverRef}>
        <button
          type="button"
          onClick={() => void handlePrimaryShare()}
          disabled={isPublishing}
          aria-expanded={showRowPopover}
          aria-label={`Share ${entry.spreadName} reading permalink`}
          title="Generate unique permalink and copy reading to share with friends"
          className="px-3 py-2 rounded-lg bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-stone-800 hover:border-amber-700/50 dark:hover:border-amber-400/60 text-xs font-mono flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 disabled:opacity-60"
        >
          {status === 'copied' || status === 'shared' ? (
            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          ) : (
            <Share2 className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
          )}
          <span>
            {isPublishing
              ? 'Generating...'
              : status === 'shared'
              ? 'Shared!'
              : status === 'copied'
              ? 'Link Copied'
              : 'Share'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => void handleCopyPermalink()}
          disabled={isPublishing}
          aria-label={`Copy permalink for ${entry.spreadName}`}
          title="Copy unique permalink URL"
          className="p-2 rounded-lg bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/20 text-stone-700 dark:text-stone-300 hover:text-amber-900 dark:hover:text-amber-200 hover:border-amber-700/50 dark:hover:border-amber-400/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 disabled:opacity-60"
        >
          {linkCopied ? (
            <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <Link2 className="w-4 h-4" />
          )}
        </button>

        {showRowPopover && (
          <div
            role="dialog"
            aria-label="Reading permalink sharing options"
            className="absolute right-0 top-full mt-2 z-30 w-80 sm:w-96 rounded-2xl bg-white dark:bg-stone-900 border border-amber-800/25 dark:border-amber-500/35 shadow-2xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-mono uppercase tracking-wider text-amber-800 dark:text-amber-300 font-semibold">
                Shareable Reading Permalink
              </span>
              <button
                type="button"
                onClick={() => setShowRowPopover(false)}
                aria-label="Close share popover"
                className="p-1 rounded-lg text-stone-500 dark:text-stone-400 hover:text-amber-900 dark:hover:text-amber-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <input
                type="text"
                readOnly
                value={resolvedPermalink}
                onFocus={(e) => e.currentTarget.select()}
                aria-label="Generated reading permalink"
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 text-[11px] font-mono text-stone-800 dark:text-amber-100 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void handleCopyPermalink()}
                className="px-2.5 py-1.5 rounded-lg bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 font-mono text-[11px] font-semibold whitespace-nowrap shrink-0 hover:brightness-110"
              >
                {linkCopied ? 'Copied' : 'Copy Link'}
              </button>
            </div>

            <button
              type="button"
              onClick={() => void handleCopyFullResultsWithLink()}
              className="w-full py-2 px-3 rounded-lg bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 text-xs font-mono text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-stone-800 flex items-center justify-center gap-1.5 transition-colors"
            >
              {resultsCopied ? (
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
              )}
              <span>{resultsCopied ? 'Results & Link Copied!' : 'Copy Reading Results + Link'}</span>
            </button>

            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-amber-800/10 dark:border-amber-500/15">
              {socialChannels.slice(0, 4).map((channel) => {
                const Icon = channel.icon;
                return (
                  <a
                    key={channel.name}
                    href={channel.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => void resolveWorkingPermalink()}
                    className="px-2.5 py-1 rounded-lg bg-[#f4efe4]/70 dark:bg-stone-950 border border-amber-800/15 dark:border-amber-500/20 hover:border-amber-700 dark:hover:border-amber-400 text-[11px] font-mono text-stone-800 dark:text-amber-100 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                  >
                    <Icon className="w-3 h-3 text-amber-700 dark:text-amber-400" />
                    <span>{channel.name}</span>
                  </a>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="pt-4 border-t border-amber-800/15 dark:border-amber-500/15 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <span className="text-xs font-mono uppercase tracking-widest text-amber-800 dark:text-amber-300 block">
            Social Share & Permalink
          </span>
          <p className="text-xs font-mono text-stone-600 dark:text-stone-400 truncate max-w-xl" title={resolvedPermalink}>
            {resolvedPermalink}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handlePrimaryShare()}
            disabled={isPublishing}
            className="px-4 py-2 rounded-lg bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 font-mono font-semibold text-xs hover:brightness-110 flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 disabled:opacity-60"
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
            disabled={isPublishing}
            className="px-3.5 py-2 rounded-lg bg-white dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 hover:bg-[#f4efe4] dark:hover:bg-stone-800 text-xs font-mono flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 disabled:opacity-60"
          >
            {linkCopied ? (
              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Link2 className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
            )}
            <span>{linkCopied ? 'Copied!' : 'Copy Permalink'}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleCopyFullResultsWithLink()}
            disabled={isPublishing}
            className="px-3.5 py-2 rounded-lg bg-white dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 hover:bg-[#f4efe4] dark:hover:bg-stone-800 text-xs font-mono flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 disabled:opacity-60"
          >
            {resultsCopied ? (
              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
            )}
            <span>{resultsCopied ? 'Copied Results!' : 'Copy Results + Link'}</span>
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
              onClick={() => void resolveWorkingPermalink()}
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
