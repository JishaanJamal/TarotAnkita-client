import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  X,
  Sparkles,
  RefreshCw,
  Copy,
  Check,
  Link2,
  Download,
  Share2,
  ExternalLink,
  Instagram,
  Mail,
  Send,
  MessageCircle,
  AlertCircle,
  Globe,
} from 'lucide-react';
import { ReadingHistoryEntry } from '../types';
import { copyTextToClipboard } from '../utils/readingPermalink';
import { downloadShareFile, shareViaWebShareApi } from '../utils/dailyShareCard';
import {
  GeminiSocialCardContent,
  generateReadingSocialCardImage,
  SOCIAL_CARD_THEMES,
  SocialCardAspect,
  SocialCardTheme,
  SocialCardTone,
} from '../utils/readingShareCard';

interface ReadingSocialShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  readingEntry: ReadingHistoryEntry | null;
  shareUrl: string;
  isPublishingUrl: boolean;
  urlSourceLabel: string;
}

const ASPECT_OPTIONS: { id: SocialCardAspect; label: string }[] = [
  { id: 'portrait', label: 'Post 4:5' },
  { id: 'story', label: 'Story 9:16' },
  { id: 'landscape', label: 'Wide 16:9' },
];

const TONE_OPTIONS: { id: SocialCardTone; label: string }[] = [
  { id: 'poetic', label: 'Poetic' },
  { id: 'reflective', label: 'Reflective' },
  { id: 'bold', label: 'Magnetic' },
];

export const ReadingSocialShareModal: React.FC<ReadingSocialShareModalProps> = ({
  isOpen,
  onClose,
  readingEntry,
  shareUrl,
  isPublishingUrl,
  urlSourceLabel,
}) => {
  const [tone, setTone] = useState<SocialCardTone>('poetic');
  const [aspect, setAspect] = useState<SocialCardAspect>('portrait');
  const [selectedTheme, setSelectedTheme] = useState<SocialCardTheme>('celestial-gold');

  const [geminiContent, setGeminiContent] = useState<GeminiSocialCardContent | null>(null);
  const [editableCaption, setEditableCaption] = useState<string>('');
  const [isGeneratingCopy, setIsGeneratingCopy] = useState<boolean>(false);
  const [copyError, setCopyError] = useState<string | null>(null);

  const [cardFile, setCardFile] = useState<File | null>(null);
  const [cardPreviewUrl, setCardPreviewUrl] = useState<string | null>(null);
  const [isRenderingCanvas, setIsRenderingCanvas] = useState<boolean>(false);

  const [linkCopied, setLinkCopied] = useState<boolean>(false);
  const [captionCopied, setCaptionCopied] = useState<boolean>(false);
  const [feedbackNotice, setFeedbackNotice] = useState<{
    message: string;
    showInstagramLink?: boolean;
  } | null>(null);

  const generatedForKeyRef = useRef<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setFeedbackNotice(null);
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const generateWithGemini = useCallback(
    async (requestedTone: SocialCardTone) => {
      if (!readingEntry || !readingEntry.readingResponse) return;
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setIsGeneratingCopy(true);
      setCopyError(null);

      try {
        const response = await fetch('/api/social-share-card', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            spreadName: readingEntry.spreadName,
            mood: readingEntry.mood,
            question: readingEntry.question,
            drawnCards: readingEntry.drawnCards.map((c) => ({
              cardName: c.cardName,
              positionTitle: c.positionTitle,
              isReversed: c.isReversed,
            })),
            readingText: readingEntry.readingResponse.reading,
            keyThemes: readingEntry.readingResponse.keyThemes,
            ankitaBlessing: readingEntry.readingResponse.ankitaBlessing,
            tone: requestedTone,
          }),
        });

        const data = (await response.json().catch(() => ({}))) as Partial<GeminiSocialCardContent> & {
          error?: string;
        };

        if (!response.ok) {
          throw new Error(data.error || `Server returned HTTP ${response.status}`);
        }

        if (!data.headline || !data.pullQuote || !data.caption) {
          throw new Error('Gemini returned an incomplete social media card payload.');
        }

        const result: GeminiSocialCardContent = {
          headline: data.headline,
          pullQuote: data.pullQuote,
          whisperLine: data.whisperLine || '',
          caption: data.caption,
          hashtags: Array.isArray(data.hashtags) ? data.hashtags : ['#AnkitaSwamiTarot'],
          suggestedTheme:
            data.suggestedTheme && data.suggestedTheme in SOCIAL_CARD_THEMES
              ? data.suggestedTheme
              : 'celestial-gold',
          generatedAt: data.generatedAt,
        };

        setGeminiContent(result);
        setSelectedTheme(result.suggestedTheme);
        setEditableCaption(`${result.caption}\n\n${result.hashtags.join(' ')}`.trim());
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        setCopyError(
          err instanceof Error && err.message
            ? err.message
            : 'Unable to generate Gemini social card right now.'
        );
      } finally {
        if (abortControllerRef.current === controller) {
          setIsGeneratingCopy(false);
        }
      }
    },
    [readingEntry]
  );

  // Auto-generate with Gemini once per reading when modal opens
  useEffect(() => {
    if (!isOpen || !readingEntry || !readingEntry.readingResponse) return;
    const key = `${readingEntry.id}:${readingEntry.readingResponse.reading.slice(0, 60)}`;
    if (generatedForKeyRef.current !== key) {
      generatedForKeyRef.current = key;
      void generateWithGemini(tone);
    }
  }, [isOpen, readingEntry, tone, generateWithGemini]);

  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  // Re-render PNG social media card whenever Gemini content, aspect ratio, theme, or URL updates
  useEffect(() => {
    if (!isOpen || !readingEntry || !geminiContent || !shareUrl) {
      return;
    }

    let cancelled = false;
    let objectUrl: string | null = null;
    setIsRenderingCanvas(true);

    generateReadingSocialCardImage({
      entry: readingEntry,
      cardContent: geminiContent,
      aspect,
      theme: selectedTheme,
      shareUrl,
    })
      .then((file) => {
        if (cancelled) return;
        setCardFile(file);
        if (file) {
          objectUrl = URL.createObjectURL(file);
          setCardPreviewUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return objectUrl;
          });
        }
      })
      .finally(() => {
        if (!cancelled) setIsRenderingCanvas(false);
      });

    return () => {
      cancelled = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [isOpen, readingEntry, geminiContent, aspect, selectedTheme, shareUrl]);

  if (!isOpen || !readingEntry) return null;

  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const fullPostWithUrl = `${editableCaption}\n\nRead full spread: ${shareUrl}`.trim();
  const shortShareLine = geminiContent
    ? `${geminiContent.headline} — "${geminiContent.pullQuote}"`
    : `${readingEntry.spreadName} Tarot Reading`;

  const handleCopyPublicUrl = async () => {
    const ok = await copyTextToClipboard(shareUrl);
    if (ok) {
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2200);
    }
  };

  const handleCopyCaptionAndUrl = async () => {
    const ok = await copyTextToClipboard(fullPostWithUrl);
    if (ok) {
      setCaptionCopied(true);
      setTimeout(() => setCaptionCopied(false), 2200);
    }
  };

  const handleDownloadCard = () => {
    if (!cardFile) return;
    downloadShareFile(cardFile);
    setFeedbackNotice({ message: `Saved ${cardFile.name} to your device.` });
  };

  const handleInstagramShare = async () => {
    await copyTextToClipboard(fullPostWithUrl);
    if (canNativeShare && cardFile) {
      const outcome = await shareViaWebShareApi({
        title: `Ankita Swami Tarot · ${readingEntry.spreadName}`,
        text: fullPostWithUrl,
        files: [cardFile],
      });
      if (outcome === 'shared') {
        setFeedbackNotice({ message: 'Opened device share sheet with your Gemini card.' });
        return;
      }
      if (outcome === 'cancelled') return;
    }

    if (cardFile) {
      downloadShareFile(cardFile);
      setFeedbackNotice({
        message: 'Card PNG downloaded and Gemini caption + public link copied for Instagram.',
        showInstagramLink: true,
      });
    } else {
      setFeedbackNotice({
        message: 'Gemini caption + public link copied to clipboard.',
        showInstagramLink: true,
      });
    }
  };

  const handleNativeShare = async () => {
    const outcome = await shareViaWebShareApi({
      title: `Ankita Swami Tarot · ${readingEntry.spreadName}`,
      text: fullPostWithUrl,
      url: shareUrl,
      files: cardFile ? [cardFile] : undefined,
    });
    if (outcome === 'shared') {
      setFeedbackNotice({ message: 'Reading card and public URL shared.' });
    } else if (outcome === 'unsupported') {
      await copyTextToClipboard(fullPostWithUrl);
      setFeedbackNotice({ message: 'Caption and public URL copied to your clipboard.' });
    }
  };

  const encodedUrl = encodeURIComponent(shareUrl);
  const encodedShort = encodeURIComponent(shortShareLine);
  const encodedFull = encodeURIComponent(fullPostWithUrl);
  const encodedTitle = encodeURIComponent(
    `${readingEntry.spreadName} — Ankita Swami Tarot`
  );

  const socialPlatforms = [
    {
      name: 'X (Twitter)',
      href: `https://twitter.com/intent/tweet?text=${encodedShort}&url=${encodedUrl}`,
      icon: Share2,
    },
    {
      name: 'Facebook',
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}&quote=${encodedShort}`,
      icon: ExternalLink,
    },
    {
      name: 'WhatsApp',
      href: `https://wa.me/?text=${encodedFull}`,
      icon: MessageCircle,
    },
    {
      name: 'LinkedIn',
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
      icon: ExternalLink,
    },
    {
      name: 'Telegram',
      href: `https://t.me/share/url?url=${encodedUrl}&text=${encodedShort}`,
      icon: Send,
    },
    {
      name: 'Email',
      href: `mailto:?subject=${encodedTitle}&body=${encodedFull}`,
      icon: Mail,
    },
  ];

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-stone-900/70 dark:bg-stone-950/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Gemini Social Media Card Generator"
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-4xl rounded-3xl bg-[#faf7f0] dark:bg-stone-900 border border-amber-800/25 dark:border-amber-500/40 p-6 sm:p-8 shadow-2xl text-stone-900 dark:text-amber-50 my-6 space-y-6 max-h-[92vh] overflow-y-auto"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close share generator"
          className="absolute top-5 right-5 p-2 rounded-full bg-[#f4efe4] dark:bg-stone-950 text-stone-600 dark:text-stone-400 hover:text-amber-900 dark:hover:text-amber-200 border border-amber-800/20 dark:border-amber-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Modal Header */}
        <div className="space-y-1 pr-10">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono uppercase tracking-widest text-amber-800 dark:text-amber-300">
            <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>Gemini Social Media Card Studio</span>
            <span aria-hidden="true" className="text-stone-400 dark:text-stone-600">·</span>
            <span>{readingEntry.spreadName}</span>
          </div>
          <h3 className="font-serif text-2xl sm:text-3xl font-normal text-stone-900 dark:text-amber-100">
            Share Your Reading Card & Public Link
          </h3>
        </div>

        {/* Public Permalink URL Bar */}
        <div className="p-4 rounded-2xl bg-[#f4efe4] dark:bg-stone-950/90 border border-amber-800/20 dark:border-amber-500/25 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-amber-800 dark:text-amber-300">
              <Globe className="w-3.5 h-3.5" />
              <span>Public Reading URL</span>
            </span>
            <span className="text-[11px] font-mono text-stone-600 dark:text-stone-400">
              {isPublishingUrl ? 'Publishing public permalink...' : urlSourceLabel}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <input
              type="text"
              readOnly
              value={shareUrl}
              aria-label="Public reading URL"
              onClick={(e) => e.currentTarget.select()}
              className="flex-1 min-w-0 px-3.5 py-2 rounded-xl bg-white dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/25 text-xs font-mono text-stone-800 dark:text-amber-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleCopyPublicUrl()}
                disabled={isPublishingUrl}
                className="px-4 py-2 rounded-xl bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 text-xs font-mono font-semibold hover:brightness-110 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                {linkCopied ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
                <span>{linkCopied ? 'Link Copied' : 'Copy Public URL'}</span>
              </button>
              <a
                href={shareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-2 rounded-xl bg-white dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/25 text-xs font-mono text-stone-800 dark:text-amber-200 hover:bg-amber-50 dark:hover:bg-stone-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                <span>Preview</span>
              </a>
            </div>
          </div>
        </div>

        {/* Main 2-Column Studio: Left = Visual Card Preview, Right = Gemini Controls & Sharing */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Social Card Preview */}
          <div className="lg:col-span-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-mono uppercase tracking-wider text-stone-600 dark:text-stone-400">
                Generated Card Graphic
              </span>
              <span className="text-[11px] font-mono text-amber-800 dark:text-amber-300">
                {ASPECT_OPTIONS.find((a) => a.id === aspect)?.label}
              </span>
            </div>

            <div className="rounded-2xl bg-stone-950 border border-amber-800/25 dark:border-amber-500/35 p-3 flex items-center justify-center min-h-[280px] max-h-[460px] overflow-hidden">
              {isGeneratingCopy ? (
                <div className="py-16 text-center space-y-2.5 px-4">
                  <Sparkles className="w-6 h-6 text-amber-400 mx-auto animate-pulse" />
                  <p className="font-serif text-base text-amber-100">
                    Gemini is crafting your social card...
                  </p>
                  <p className="text-xs font-mono text-stone-400">
                    Distilling drawn cards, themes & reading headline
                  </p>
                </div>
              ) : copyError ? (
                <div className="py-12 px-4 text-center space-y-3">
                  <AlertCircle className="w-6 h-6 text-rose-400 mx-auto" />
                  <p className="text-xs font-mono text-rose-200 leading-relaxed">{copyError}</p>
                  <button
                    type="button"
                    onClick={() => void generateWithGemini(tone)}
                    className="px-4 py-2 rounded-full bg-amber-500 text-stone-950 text-xs font-mono font-semibold hover:brightness-110 inline-flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Retry Gemini Card</span>
                  </button>
                </div>
              ) : cardPreviewUrl ? (
                <img
                  src={cardPreviewUrl}
                  alt={`Shareable tarot card for ${readingEntry.spreadName}`}
                  referrerPolicy="no-referrer"
                  className="max-h-[430px] w-auto max-w-full rounded-xl object-contain shadow-xl"
                />
              ) : (
                <div className="py-16 text-center space-y-2">
                  <RefreshCw className="w-5 h-5 text-amber-400 mx-auto animate-spin" />
                  <span className="text-xs font-mono text-stone-300 block">
                    {isRenderingCanvas ? 'Rendering high-res PNG...' : 'Preparing canvas...'}
                  </span>
                </div>
              )}
            </div>

            {cardFile && !copyError && (
              <button
                type="button"
                onClick={handleDownloadCard}
                disabled={isRenderingCanvas || isGeneratingCopy}
                className="w-full py-2.5 px-4 rounded-xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/25 dark:border-amber-500/35 text-amber-900 dark:text-amber-200 hover:bg-amber-100/80 dark:hover:bg-stone-800 text-xs font-mono font-semibold flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-60"
              >
                <Download className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                <span>Download Social Card (PNG)</span>
              </button>
            )}
          </div>

          {/* Right Column: Gemini Style Controls, Caption & Social Buttons */}
          <div className="lg:col-span-7 space-y-4">
            {/* Aspect Ratio + Visual Palette + Gemini Tone Controls */}
            <div className="p-4 rounded-2xl bg-[#f4efe4]/80 dark:bg-stone-950/75 border border-amber-800/15 dark:border-amber-500/20 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-stone-600 dark:text-stone-400 block">
                    Card Format
                  </span>
                  <div className="flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-stone-900 border border-amber-800/15 dark:border-amber-500/20">
                    {ASPECT_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setAspect(opt.id)}
                        className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-mono transition-colors whitespace-nowrap shrink-0 ${
                          aspect === opt.id
                            ? 'bg-amber-500 text-stone-950 font-semibold'
                            : 'text-stone-700 dark:text-stone-300 hover:text-amber-900 dark:hover:text-amber-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-stone-600 dark:text-stone-400 block">
                    Gemini Copy Tone
                  </span>
                  <div className="flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-stone-900 border border-amber-800/15 dark:border-amber-500/20">
                    {TONE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={isGeneratingCopy}
                        onClick={() => {
                          setTone(opt.id);
                          void generateWithGemini(opt.id);
                        }}
                        className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-mono transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 ${
                          tone === opt.id
                            ? 'bg-amber-500 text-stone-950 font-semibold'
                            : 'text-stone-700 dark:text-stone-300 hover:text-amber-900 dark:hover:text-amber-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-stone-600 dark:text-stone-400">
                    Card Palette
                  </span>
                  <button
                    type="button"
                    onClick={() => void generateWithGemini(tone)}
                    disabled={isGeneratingCopy}
                    className="text-[11px] font-mono text-amber-800 dark:text-amber-300 hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3 h-3 ${isGeneratingCopy ? 'animate-spin' : ''}`} />
                    <span>Regenerate with Gemini</span>
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(Object.keys(SOCIAL_CARD_THEMES) as SocialCardTheme[]).map((themeKey) => {
                    const palette = SOCIAL_CARD_THEMES[themeKey];
                    const active = selectedTheme === themeKey;
                    return (
                      <button
                        key={themeKey}
                        type="button"
                        onClick={() => setSelectedTheme(themeKey)}
                        className={`px-2.5 py-2 rounded-xl border text-[11px] font-mono flex items-center gap-2 transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-white dark:bg-stone-900 border-amber-600 dark:border-amber-400 text-stone-900 dark:text-amber-100 font-semibold'
                            : 'bg-white/60 dark:bg-stone-900/50 border-amber-800/15 dark:border-amber-500/20 text-stone-700 dark:text-stone-300 hover:border-amber-700/40'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className="w-3 h-3 rounded-full shrink-0 border border-white/30"
                          style={{ backgroundColor: palette.accent }}
                        />
                        <span className="truncate">{palette.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Gemini Generated Caption + Hashtags Editor */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="gemini-share-caption"
                  className="text-xs font-mono uppercase tracking-wider text-stone-700 dark:text-stone-300"
                >
                  Gemini Post Caption & Hashtags
                </label>
                <button
                  type="button"
                  onClick={() => void handleCopyCaptionAndUrl()}
                  className="px-3 py-1 rounded-lg bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 text-[11px] font-mono text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-stone-800 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  {captionCopied ? (
                    <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Copy className="w-3 h-3 text-amber-700 dark:text-amber-400" />
                  )}
                  <span>{captionCopied ? 'Copied Caption & Link' : 'Copy Caption + URL'}</span>
                </button>
              </div>

              <textarea
                id="gemini-share-caption"
                rows={4}
                value={editableCaption}
                onChange={(e) => setEditableCaption(e.target.value)}
                placeholder={
                  isGeneratingCopy
                    ? 'Gemini is writing your custom social media caption...'
                    : 'Your reading caption and hashtags appear here...'
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 text-xs text-stone-800 dark:text-stone-200 font-light leading-relaxed focus:outline-none focus:border-amber-600 dark:focus:border-amber-400"
              />
            </div>

            {/* Social Media Platform Buttons */}
            <div className="space-y-2.5">
              <span className="text-[11px] font-mono uppercase tracking-wider text-amber-800 dark:text-amber-300 block">
                Share Card & Public URL to Social Media
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => void handleInstagramShare()}
                  disabled={isGeneratingCopy || isRenderingCanvas}
                  className="px-3 py-2.5 rounded-xl bg-white dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 hover:border-amber-700 dark:hover:border-amber-400 hover:bg-[#f4efe4] dark:hover:bg-stone-800 text-xs font-mono text-stone-900 dark:text-amber-100 flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-60"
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
                      className="px-3 py-2.5 rounded-xl bg-white dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 hover:border-amber-700 dark:hover:border-amber-400 hover:bg-[#f4efe4] dark:hover:bg-stone-800 text-xs font-mono text-stone-900 dark:text-amber-100 flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <Icon className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                      <span>{platform.name}</span>
                    </a>
                  );
                })}

                {canNativeShare && (
                  <button
                    type="button"
                    onClick={() => void handleNativeShare()}
                    disabled={isGeneratingCopy || isRenderingCanvas}
                    className="px-3 py-2.5 rounded-xl bg-amber-500/15 border border-amber-700/30 dark:border-amber-400/40 text-xs font-mono text-amber-900 dark:text-amber-200 hover:bg-amber-500/25 flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-60"
                  >
                    <Share2 className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                    <span>Device Share</span>
                  </button>
                )}
              </div>
            </div>

            {feedbackNotice && (
              <div
                role="status"
                aria-live="polite"
                className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-700/25 dark:border-emerald-500/30 text-xs text-stone-800 dark:text-emerald-200 flex flex-wrap items-center justify-between gap-2"
              >
                <span>{feedbackNotice.message}</span>
                {feedbackNotice.showInstagramLink && (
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
          </div>
        </div>
      </div>
    </div>
  );
};
