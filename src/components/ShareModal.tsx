import React, { useState, useEffect } from 'react';
import { X, Share2, Copy, Check, Mail, Send, MessageCircle, ExternalLink, Link2 } from 'lucide-react';
import { copyTextToClipboard } from '../utils/readingPermalink';

interface ShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  shareText: string;
  shareUrl?: string;
}

export const ShareModal: React.FC<ShareModalProps> = ({
  isOpen,
  onClose,
  title,
  shareText,
  shareUrl,
}) => {
  const [copied, setCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const resolvedUrl =
    shareUrl || (typeof window !== 'undefined' ? window.location.href : 'https://ankitaswami.com');
  const encodedText = encodeURIComponent(shareText);
  const encodedUrl = encodeURIComponent(resolvedUrl);
  const encodedCombined = encodeURIComponent(`${shareText}\n\n${resolvedUrl}`);
  const encodedTitle = encodeURIComponent(title);

  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleNativeShare = async () => {
    if (!canNativeShare) return;
    try {
      await navigator.share({
        title,
        text: shareText,
        url: resolvedUrl,
      });
    } catch {
      // User cancelled native share sheet
    }
  };

  const handleCopy = async () => {
    await copyTextToClipboard(`${shareText}\n\n${resolvedUrl}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  };

  const handleCopyLinkOnly = async () => {
    await copyTextToClipboard(resolvedUrl);
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 2200);
  };

  const socialPlatforms = [
    {
      name: 'X (Twitter)',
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
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-stone-900/65 dark:bg-stone-950/85 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-lg rounded-3xl bg-[#faf7f0] dark:bg-stone-900 border border-amber-800/25 dark:border-amber-500/40 p-6 sm:p-8 space-y-6 shadow-2xl text-stone-900 dark:text-amber-50"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close share modal"
          className="absolute top-5 right-5 p-2 rounded-full bg-[#f4efe4] dark:bg-stone-950 text-stone-600 dark:text-stone-400 hover:text-amber-900 dark:hover:text-amber-200 border border-amber-800/20 dark:border-amber-500/20"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="space-y-1.5 pr-8">
          <span className="text-xs font-mono uppercase tracking-widest text-amber-700 dark:text-amber-400 block">
            Share Tarot Insight
          </span>
          <h3 className="font-serif text-2xl font-normal text-stone-900 dark:text-amber-100">{title}</h3>
        </div>

        {/* Share Message Preview */}
        <div className="p-4 rounded-2xl bg-[#f4efe4] dark:bg-stone-950/90 border border-amber-800/15 dark:border-amber-500/20 space-y-2">
          <span className="text-[11px] font-mono uppercase tracking-wider text-stone-600 dark:text-stone-400 block">
            Message Preview
          </span>
          <p className="text-xs text-stone-800 dark:text-stone-200 font-light leading-relaxed whitespace-pre-line max-h-40 overflow-y-auto">
            {shareText}
          </p>
        </div>

        {/* Direct Social Platform Links */}
        <div className="space-y-2.5">
          <span className="text-[11px] font-mono uppercase tracking-wider text-amber-800 dark:text-amber-300 block">
            Choose Platform
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {socialPlatforms.map((platform) => {
              const Icon = platform.icon;
              return (
                <a
                  key={platform.name}
                  href={platform.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 hover:border-amber-700 dark:hover:border-amber-400 hover:bg-[#f4efe4] dark:hover:bg-stone-800 text-xs font-mono text-stone-900 dark:text-amber-100 flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Icon className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                  <span>{platform.name}</span>
                </a>
              );
            })}
          </div>
        </div>

        {/* Copy & Native Share Actions */}
        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-amber-800/15 dark:border-amber-500/15">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="flex-1 py-2.5 px-4 rounded-full bg-gradient-to-r from-amber-600 via-amber-500 to-amber-600 dark:from-amber-500 dark:via-amber-400 dark:to-amber-500 text-white dark:text-stone-950 font-medium text-xs uppercase tracking-wider hover:brightness-110 flex items-center justify-center gap-2 whitespace-nowrap"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied Insight!' : 'Copy Text & Link'}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleCopyLinkOnly()}
            className="py-2.5 px-4 rounded-full bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/25 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-stone-800 font-mono text-xs flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            {linkCopied ? <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <Link2 className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />}
            <span>{linkCopied ? 'Link Copied!' : 'Copy Permalink'}</span>
          </button>

          {canNativeShare && (
            <button
              type="button"
              onClick={handleNativeShare}
              className="py-2.5 px-5 rounded-full bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/25 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-stone-800 font-mono text-xs uppercase flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <Share2 className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
              <span>Device Share</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
