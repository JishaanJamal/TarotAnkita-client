import React, { useState, useEffect } from 'react';
import {
  X,
  Share2,
  Copy,
  Check,
  Mail,
  Send,
  MessageCircle,
  ExternalLink,
  Link2,
  Instagram,
  Download,
} from 'lucide-react';
import { copyTextToClipboard } from '../utils/readingPermalink';
import { downloadShareFile, shareViaWebShareApi } from '../utils/dailyShareCard';

interface ShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  shareText: string;
  shareUrl?: string;
  instagramCaption?: string;
  onGenerateShareImage?: () => Promise<File | null>;
}

export const ShareModal: React.FC<ShareModalProps> = ({
  isOpen,
  onClose,
  title,
  shareText,
  shareUrl,
  instagramCaption,
  onGenerateShareImage,
}) => {
  const [copied, setCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [isGeneratingMedia, setIsGeneratingMedia] = useState(false);
  const [previewImageFile, setPreviewImageFile] = useState<File | null>(null);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [shareFeedback, setShareFeedback] = useState<{
    message: string;
    showInstagramLink?: boolean;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setShareFeedback(null);
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const generateShareImageRef = React.useRef(onGenerateShareImage);
  generateShareImageRef.current = onGenerateShareImage;
  const hasImageGenerator = Boolean(onGenerateShareImage);

  useEffect(() => {
    if (!isOpen || !hasImageGenerator) {
      setPreviewImageFile(null);
      setPreviewImageUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      return;
    }

    const generator = generateShareImageRef.current;
    if (!generator) return;

    let cancelled = false;
    let createdUrl: string | null = null;
    setIsGeneratingMedia(true);

    generator()
      .then((file) => {
        if (cancelled) return;
        setPreviewImageFile(file);
        if (file) {
          createdUrl = URL.createObjectURL(file);
          setPreviewImageUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return createdUrl;
          });
        }
      })
      .finally(() => {
        if (!cancelled) setIsGeneratingMedia(false);
      });

    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [isOpen, hasImageGenerator, title, shareText]);

  if (!isOpen) return null;

  const resolvedUrl =
    shareUrl || (typeof window !== 'undefined' ? window.location.href : 'https://ankitaswami.com');
  const encodedText = encodeURIComponent(shareText);
  const encodedUrl = encodeURIComponent(resolvedUrl);
  const encodedCombined = encodeURIComponent(`${shareText}\n\n${resolvedUrl}`);
  const encodedTitle = encodeURIComponent(title);

  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const resolveOptionalImage = async (): Promise<File | null> => {
    if (previewImageFile) return previewImageFile;
    if (!onGenerateShareImage) return null;
    setIsGeneratingMedia(true);
    try {
      const file = await onGenerateShareImage();
      setPreviewImageFile(file);
      return file;
    } finally {
      setIsGeneratingMedia(false);
    }
  };

  const handleNativeShare = async () => {
    const file = await resolveOptionalImage();
    const outcome = await shareViaWebShareApi({
      title,
      text: shareText,
      url: resolvedUrl,
      files: file ? [file] : undefined,
    });

    if (outcome === 'shared') {
      setShareFeedback({ message: 'Shared via your device share sheet.' });
    } else if (outcome === 'unsupported') {
      await copyTextToClipboard(`${shareText}\n\n${resolvedUrl}`);
      setShareFeedback({
        message: 'Native share sheet is unavailable here. Insight and link copied for sharing.',
      });
    }
  };

  const handleInstagramShare = async () => {
    const caption = instagramCaption || `${shareText}\n\n${resolvedUrl}`;
    const file = await resolveOptionalImage();

    // Try Web Share API with PNG card file on supported mobile browsers
    if (canNativeShare) {
      const outcome = await shareViaWebShareApi({
        title,
        text: caption,
        url: file ? undefined : resolvedUrl,
        files: file ? [file] : undefined,
      });

      if (outcome === 'shared') {
        setShareFeedback({ message: 'Opened device share sheet for Instagram.' });
        return;
      }
      if (outcome === 'cancelled') {
        return;
      }
    }

    // Desktop / iframe fallback: download card PNG (if available) + copy Instagram caption
    await copyTextToClipboard(caption);
    if (file) {
      downloadShareFile(file);
      setShareFeedback({
        message: 'Daily card PNG downloaded and Instagram caption copied to your clipboard.',
        showInstagramLink: true,
      });
    } else {
      setShareFeedback({
        message: 'Instagram caption copied to your clipboard — paste it into your post or Story.',
        showInstagramLink: true,
      });
    }
  };

  const handleDownloadCardGraphic = async () => {
    const file = await resolveOptionalImage();
    if (file) {
      downloadShareFile(file);
      setShareFeedback({ message: 'Saved daily card share image (PNG).' });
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
      name: 'Facebook',
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}&quote=${encodedText}`,
      icon: ExternalLink,
    },
    {
      name: 'WhatsApp',
      href: `https://wa.me/?text=${encodedCombined}`,
      icon: MessageCircle,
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
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-lg rounded-3xl bg-[#faf7f0] dark:bg-stone-900 border border-amber-800/25 dark:border-amber-500/40 p-6 sm:p-8 space-y-5 shadow-2xl text-stone-900 dark:text-amber-50 max-h-[92vh] overflow-y-auto"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close share modal"
          className="absolute top-5 right-5 p-2 rounded-full bg-[#f4efe4] dark:bg-stone-950 text-stone-600 dark:text-stone-400 hover:text-amber-900 dark:hover:text-amber-200 border border-amber-800/20 dark:border-amber-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="space-y-1.5 pr-8">
          <span className="text-xs font-mono uppercase tracking-widest text-amber-700 dark:text-amber-400 block">
            Share Tarot Insight
          </span>
          <h3 className="font-serif text-2xl font-normal text-stone-900 dark:text-amber-100">{title}</h3>
        </div>

        {/* Generated Card Image + Message + Permalink Preview */}
        <div className="p-4 rounded-2xl bg-[#f4efe4] dark:bg-stone-950/90 border border-amber-800/15 dark:border-amber-500/20 space-y-3">
          {onGenerateShareImage && (
            <div className="flex items-center gap-4 pb-3 border-b border-amber-800/10 dark:border-amber-500/15">
              <div className="w-20 aspect-[4/5] rounded-xl overflow-hidden border border-amber-700/30 dark:border-amber-500/35 bg-stone-950 shrink-0 flex items-center justify-center">
                {previewImageUrl ? (
                  <img
                    src={previewImageUrl}
                    alt={`${title} shareable card graphic`}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-[10px] font-mono text-amber-300 text-center px-1">
                    {isGeneratingMedia ? 'Rendering...' : 'Card PNG'}
                  </span>
                )}
              </div>
              <div className="space-y-1 min-w-0 flex-1">
                <span className="text-[11px] font-mono uppercase tracking-wider text-amber-800 dark:text-amber-300 block">
                  Shareable Card Image
                </span>
                <p className="text-xs text-stone-700 dark:text-stone-300 font-light leading-relaxed">
                  High-resolution 1080×1350 card graphic ready for Instagram, Stories, or saving to your device.
                </p>
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <span className="text-[11px] font-mono uppercase tracking-wider text-stone-600 dark:text-stone-400 block">
              Message Preview
            </span>
            <p className="text-xs text-stone-800 dark:text-stone-200 font-light leading-relaxed whitespace-pre-line max-h-32 overflow-y-auto">
              {shareText}
            </p>
          </div>

          <div className="pt-2 border-t border-amber-800/10 dark:border-amber-500/15 flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={resolvedUrl}
              aria-label="Shareable link URL"
              onClick={(e) => e.currentTarget.select()}
              className="flex-1 min-w-0 px-3 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/25 text-[11px] font-mono text-stone-700 dark:text-stone-300 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
            <button
              type="button"
              onClick={() => void handleCopyLinkOnly()}
              className="px-3 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/25 text-[11px] font-mono text-amber-900 dark:text-amber-200 hover:bg-amber-50 dark:hover:bg-stone-800 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              {linkCopied ? (
                <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Link2 className="w-3 h-3 text-amber-700 dark:text-amber-400" />
              )}
              <span>{linkCopied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        </div>

        {/* Direct Social Platform Actions (including Instagram) */}
        <div className="space-y-2.5">
          <span className="text-[11px] font-mono uppercase tracking-wider text-amber-800 dark:text-amber-300 block">
            Share to Social Media
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => void handleInstagramShare()}
              disabled={isGeneratingMedia}
              className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 hover:border-amber-700 dark:hover:border-amber-400 hover:bg-[#f4efe4] dark:hover:bg-stone-800 text-xs font-mono text-stone-900 dark:text-amber-100 flex items-center justify-center gap-2 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 disabled:opacity-60"
            >
              <Instagram className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
              <span>Instagram</span>
            </button>

            {socialPlatforms.map((platform) => {
              const Icon = platform.icon;
              return (
                <a
                  key={platform.name}
                  href={platform.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 hover:border-amber-700 dark:hover:border-amber-400 hover:bg-[#f4efe4] dark:hover:bg-stone-800 text-xs font-mono text-stone-900 dark:text-amber-100 flex items-center justify-center gap-2 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                >
                  <Icon className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                  <span>{platform.name}</span>
                </a>
              );
            })}
          </div>
        </div>

        {shareFeedback && (
          <div
            role="status"
            aria-live="polite"
            className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-700/25 dark:border-emerald-500/30 text-xs text-stone-800 dark:text-emerald-200 flex flex-wrap items-center justify-between gap-2"
          >
            <span>{shareFeedback.message}</span>
            {shareFeedback.showInstagramLink && (
              <a
                href="https://www.instagram.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono font-semibold text-amber-800 dark:text-amber-300 underline underline-offset-2 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <span>Open Instagram</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        )}

        {/* Copy, Card Image Download & Web Share API Actions */}
        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-amber-800/15 dark:border-amber-500/15">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="flex-1 py-2.5 px-4 rounded-full bg-gradient-to-r from-amber-600 via-amber-500 to-amber-600 dark:from-amber-500 dark:via-amber-400 dark:to-amber-500 text-white dark:text-stone-950 font-medium text-xs uppercase tracking-wider hover:brightness-110 flex items-center justify-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied Insight!' : 'Copy Text & Link'}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleCopyLinkOnly()}
            className="py-2.5 px-4 rounded-full bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/25 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-stone-800 font-mono text-xs flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            {linkCopied ? (
              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Link2 className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
            )}
            <span>{linkCopied ? 'Link Copied!' : 'Copy Permalink'}</span>
          </button>

          {onGenerateShareImage && (
            <button
              type="button"
              onClick={() => void handleDownloadCardGraphic()}
              disabled={isGeneratingMedia}
              className="py-2.5 px-4 rounded-full bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/25 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-stone-800 font-mono text-xs flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
              <span>{isGeneratingMedia ? 'Preparing...' : 'Save PNG'}</span>
            </button>
          )}

          {canNativeShare && (
            <button
              type="button"
              onClick={() => void handleNativeShare()}
              disabled={isGeneratingMedia}
              className="py-2.5 px-5 rounded-full bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/25 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-stone-800 font-mono text-xs uppercase flex items-center justify-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 disabled:opacity-60"
            >
              <Share2 className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
              <span>Web Share API</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
