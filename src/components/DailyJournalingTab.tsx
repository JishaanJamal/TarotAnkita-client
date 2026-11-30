import React, { useMemo, useState, useEffect } from 'react';
import {
  BookOpen,
  Calendar,
  Check,
  Compass,
  Edit3,
  Heart,
  Moon,
  PenLine,
  RefreshCw,
  Sparkles,
  Sun,
  Trash2,
  AlertCircle,
} from 'lucide-react';
import {
  DailyCardDraw,
  JournalEntry,
  JournalPromptSuggestion,
  READING_MOODS,
  ReadingHistoryEntry,
  TarotCard,
} from '../types';
import {
  buildDailyJournalPrompts,
  collectTodaysCardsContext,
} from '../utils/journalPrompts';
import { formatReadableDate, getLocalDateKey } from '../utils/tarotStorage';
import { TarotCardArtwork } from './TarotCardArtwork';

interface DailyJournalingTabProps {
  readingHistory: ReadingHistoryEntry[];
  dailyDraw?: DailyCardDraw | null;
  dailyCard?: TarotCard | null;
  journalEntries: JournalEntry[];
  onSaveJournalEntry: (entry: JournalEntry) => void;
  onDeleteJournalEntry: (entryId: string) => void;
  onNavigateTab: (tab: string) => void;
}

const FREE_REFLECTION_PROMPT: JournalPromptSuggestion = {
  id: 'free_reflection',
  focusLabel: 'Open Pages',
  title: 'Free-Form Emotional Reflection',
  question:
    'Set aside structure for a moment—what feelings, memories, or quiet realizations are surfacing around the cards you drew today?',
  emotionalCue: 'Let your thoughts flow honestly without filtering or judging what appears.',
  source: 'curated',
};

export const DailyJournalingTab: React.FC<DailyJournalingTabProps> = ({
  readingHistory,
  dailyDraw,
  dailyCard,
  journalEntries,
  onSaveJournalEntry,
  onDeleteJournalEntry,
  onNavigateTab,
}) => {
  const todayKey = getLocalDateKey();
  const readableToday = formatReadableDate(todayKey);

  const { todaysReadings, todaysCards } = useMemo(
    () => collectTodaysCardsContext(readingHistory, dailyDraw, dailyCard, todayKey),
    [readingHistory, dailyDraw, dailyCard, todayKey]
  );

  const curatedPrompts = useMemo(
    () => buildDailyJournalPrompts(todaysCards, todaysReadings),
    [todaysCards, todaysReadings]
  );

  const [aiPrompts, setAiPrompts] = useState<JournalPromptSuggestion[]>([]);
  const [isGeneratingAiPrompts, setIsGeneratingAiPrompts] = useState(false);
  const [aiPromptError, setAiPromptError] = useState<string | null>(null);

  const allPrompts = useMemo(
    () => [...aiPrompts, ...curatedPrompts, FREE_REFLECTION_PROMPT],
    [aiPrompts, curatedPrompts]
  );

  const [selectedPromptId, setSelectedPromptId] = useState<string>(() => {
    return curatedPrompts[0]?.id || FREE_REFLECTION_PROMPT.id;
  });

  useEffect(() => {
    if (!allPrompts.some((p) => p.id === selectedPromptId)) {
      setSelectedPromptId(allPrompts[0]?.id || FREE_REFLECTION_PROMPT.id);
    }
  }, [allPrompts, selectedPromptId]);

  const activePrompt = useMemo(
    () => allPrompts.find((p) => p.id === selectedPromptId) || allPrompts[0],
    [allPrompts, selectedPromptId]
  );

  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [editingDateKey, setEditingDateKey] = useState<string | null>(null);
  const [responseText, setResponseText] = useState('');
  const [selectedEmotion, setSelectedEmotion] = useState<string>(() => {
    const firstMood = todaysReadings.find((r) => r.mood)?.mood;
    return firstMood || '';
  });
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  const wordCount = useMemo(() => {
    const trimmed = responseText.trim();
    if (!trimmed) return 0;
    return trimmed.split(/\s+/).length;
  }, [responseText]);

  const handleSelectPrompt = (prompt: JournalPromptSuggestion) => {
    setSelectedPromptId(prompt.id);
    setSaveFeedback(null);
    if (editingEntryId) {
      setEditingEntryId(null);
      setEditingDateKey(null);
      setResponseText('');
    }
  };

  const handleGenerateAiPrompts = async () => {
    if (todaysCards.length === 0 || isGeneratingAiPrompts) return;
    setIsGeneratingAiPrompts(true);
    setAiPromptError(null);

    try {
      const payload = {
        cards: todaysCards.slice(0, 8).map((c) => ({
          cardId: c.cardId,
          cardName: c.cardName,
          isReversed: c.isReversed,
          positionTitle: c.positionTitle,
          spreadName: c.spreadName,
          mood: c.mood,
          question: c.question,
          keywords: c.cardMeta?.keywords || [],
        })),
      };

      const res = await fetch('/api/journal-prompts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const body = (await res.json().catch(() => ({}))) as {
        prompts?: JournalPromptSuggestion[];
        error?: string;
      };

      if (!res.ok || !Array.isArray(body.prompts) || body.prompts.length === 0) {
        throw new Error(body.error || 'Unable to personalize prompts right now.');
      }

      setAiPrompts(body.prompts);
      setSelectedPromptId(body.prompts[0].id);
    } catch (err) {
      setAiPromptError(
        err instanceof Error ? err.message : 'Unable to personalize prompts right now.'
      );
    } finally {
      setIsGeneratingAiPrompts(false);
    }
  };

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedText = responseText.trim();
    if (!cleanedText) return;

    const nowIso = new Date().toISOString();
    const existingEntry = editingEntryId
      ? journalEntries.find((item) => item.id === editingEntryId)
      : undefined;

    const entryId =
      editingEntryId ||
      `jrn_${todayKey.replace(/-/g, '')}_${Date.now().toString(36)}`;

    const entryToSave: JournalEntry = {
      id: entryId,
      dateKey: editingDateKey || existingEntry?.dateKey || todayKey,
      promptId: activePrompt?.id || existingEntry?.promptId,
      promptTitle: existingEntry && editingEntryId ? existingEntry.promptTitle : activePrompt.title,
      promptQuestion:
        existingEntry && editingEntryId ? existingEntry.promptQuestion : activePrompt.question,
      responseText: cleanedText.slice(0, 8000),
      emotion: selectedEmotion.trim() || undefined,
      cardIds:
        existingEntry && editingEntryId
          ? existingEntry.cardIds
          : todaysCards.slice(0, 10).map((c) => c.cardId),
      cardNames:
        existingEntry && editingEntryId
          ? existingEntry.cardNames
          : todaysCards.slice(0, 10).map((c) => c.cardName),
      updatedAt: nowIso,
    };

    onSaveJournalEntry(entryToSave);
    setResponseText('');
    setEditingEntryId(null);
    setEditingDateKey(null);
    setSaveFeedback(
      editingEntryId ? 'Journal reflection updated.' : 'Reflection saved to your journal.'
    );
    window.setTimeout(() => setSaveFeedback(null), 3000);
  };

  const handleStartEdit = (entry: JournalEntry) => {
    setEditingEntryId(entry.id);
    setEditingDateKey(entry.dateKey);
    setResponseText(entry.responseText);
    setSelectedEmotion(entry.emotion || '');
    if (entry.promptId && allPrompts.some((p) => p.id === entry.promptId)) {
      setSelectedPromptId(entry.promptId);
    }
    setSaveFeedback(null);
  };

  const handleCancelEdit = () => {
    setEditingEntryId(null);
    setEditingDateKey(null);
    setResponseText('');
    setSaveFeedback(null);
  };

  const formatEntryTimestamp = (iso: string) => {
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return iso;
    return parsed.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  };

  const sortedEntries = useMemo(
    () =>
      [...journalEntries].sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      ),
    [journalEntries]
  );

  const todaysSavedCount = useMemo(
    () => journalEntries.filter((e) => e.dateKey === todayKey).length,
    [journalEntries, todayKey]
  );

  return (
    <div className="space-y-8">
      {/* Today's Drawn Cards Context Banner */}
      <section
        aria-labelledby="todays-drawn-cards-heading"
        className="rounded-3xl bg-white/95 dark:bg-stone-900/80 border border-amber-800/15 dark:border-amber-500/25 p-6 sm:p-8 space-y-6 shadow-xl shadow-stone-900/5 dark:shadow-none"
      >
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-amber-700 dark:text-amber-400">
              <span className="inline-flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5" />
                <span>Daily Reflective Journaling</span>
              </span>
              <span aria-hidden="true" className="text-stone-400 dark:text-stone-600">·</span>
              <span>{readableToday}</span>
              <span aria-hidden="true" className="text-stone-400 dark:text-stone-600">·</span>
              <span className="tabular-nums">
                {todaysSavedCount} {todaysSavedCount === 1 ? 'reflection' : 'reflections'} today
              </span>
            </div>
            <h2
              id="todays-drawn-cards-heading"
              className="font-serif text-2xl sm:text-3xl font-normal text-stone-900 dark:text-amber-100"
            >
              Today&apos;s Emotional Prompts
            </h2>
            <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-300 font-light max-w-2xl">
              {todaysCards.length > 0
                ? `Prompts below are shaped around the ${todaysCards.length} ${
                    todaysCards.length === 1 ? 'card' : 'cards'
                  } you drew today, inviting deeper emotional clarity and self-reflection.`
                : 'Draw your Daily Card or a spread in the Reading Room to unlock card-tailored reflective writing prompts for today.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {todaysCards.length > 0 && (
              <button
                type="button"
                onClick={() => void handleGenerateAiPrompts()}
                disabled={isGeneratingAiPrompts}
                className="px-4 py-2 rounded-full bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/25 dark:border-amber-500/35 text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-stone-800 font-mono text-xs flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                {isGeneratingAiPrompts ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-700 dark:text-amber-400" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                )}
                <span>
                  {isGeneratingAiPrompts
                    ? 'Crafting Prompts...'
                    : aiPrompts.length > 0
                    ? 'Refresh AI Prompts'
                    : 'Deepen Prompts with AI'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavigateTab('reading')}
              className="px-4 py-2 rounded-full bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 font-medium text-xs uppercase tracking-wider hover:brightness-110 transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>Draw New Spread</span>
            </button>
          </div>
        </div>

        {aiPromptError && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/70 border border-rose-500/30 text-xs font-mono text-rose-900 dark:text-rose-200 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            <span>{aiPromptError}</span>
          </div>
        )}

        {todaysCards.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6 gap-4 pt-2 border-t border-amber-800/10 dark:border-amber-500/15">
            {todaysCards.map((c, idx) => (
              <div key={`${c.cardId}_${idx}`} className="space-y-2">
                <div className="relative aspect-[3/5] rounded-xl overflow-hidden border border-amber-800/20 dark:border-amber-500/30 bg-stone-900">
                  <TarotCardArtwork
                    src={c.image}
                    alt={c.cardName}
                    cardId={c.cardId}
                    cardName={c.cardName}
                    arcana={c.cardMeta?.arcana}
                    suit={c.cardMeta?.suit}
                    element={c.cardMeta?.element}
                    isReversed={c.isReversed}
                  />
                </div>
                <div className="space-y-0.5">
                  <span className="block text-[11px] font-mono text-amber-700 dark:text-amber-400 truncate">
                    {c.positionTitle}
                  </span>
                  <span className="block font-serif text-sm text-stone-900 dark:text-amber-100 leading-tight truncate">
                    {c.cardName}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-mono text-stone-600 dark:text-stone-400">
                    {c.isReversed ? (
                      <>
                        <Moon className="w-3 h-3 text-amber-700 dark:text-amber-400" />
                        <span>Reversed</span>
                      </>
                    ) : (
                      <>
                        <Sun className="w-3 h-3 text-amber-700 dark:text-amber-400" />
                        <span>Upright</span>
                      </>
                    )}
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl bg-[#f4efe4]/75 dark:bg-stone-950/70 border border-amber-800/15 dark:border-amber-500/20 p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
            <p className="text-xs sm:text-sm text-stone-700 dark:text-stone-300 font-light">
              No tarot cards have been logged for today yet. You can still use the baseline emotional check-in prompts below, or draw today&apos;s card first.
            </p>
            <button
              type="button"
              onClick={() => onNavigateTab('overview')}
              className="px-4 py-2 rounded-full bg-white dark:bg-stone-900 border border-amber-800/25 dark:border-amber-500/30 text-xs font-mono text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-stone-800 whitespace-nowrap shrink-0"
            >
              View Daily Card
            </button>
          </div>
        )}
      </section>

      {/* Main Journaling Workspace: Prompts (Left) + Reflection Editor (Right) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Suggested Prompts */}
        <div className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-mono uppercase tracking-widest text-amber-800 dark:text-amber-300">
              Suggested Prompts ({allPrompts.length})
            </span>
            <span className="text-[11px] font-mono text-stone-600 dark:text-stone-400">
              Select to write
            </span>
          </div>

          <div className="space-y-3">
            {allPrompts.map((prompt) => {
              const isSelected = activePrompt?.id === prompt.id && !editingEntryId;
              return (
                <button
                  key={prompt.id}
                  type="button"
                  onClick={() => handleSelectPrompt(prompt)}
                  aria-pressed={isSelected}
                  className={`w-full text-left rounded-2xl p-4 border transition-all space-y-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                    isSelected
                      ? 'bg-white dark:bg-stone-900 border-amber-600 dark:border-amber-400 shadow-lg shadow-amber-900/5 dark:shadow-none'
                      : 'bg-white/80 dark:bg-stone-900/60 border-amber-800/15 dark:border-amber-500/20 hover:border-amber-700/50 dark:hover:border-amber-400/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-amber-700 dark:text-amber-400">
                    <span className="truncate">
                      {prompt.focusLabel}
                      {prompt.cardName ? ` · ${prompt.cardName}` : ''}
                      {prompt.source === 'ai' ? ' · AI Tailored' : ''}
                    </span>
                    {isSelected && (
                      <span className="text-amber-800 dark:text-amber-200 font-semibold shrink-0">
                        Active
                      </span>
                    )}
                  </div>

                  <h3 className="font-serif text-lg font-medium text-stone-900 dark:text-amber-100 leading-snug">
                    {prompt.title}
                  </h3>

                  <p className="text-xs text-stone-700 dark:text-stone-300 font-light leading-relaxed">
                    {prompt.question}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Column: Reflection Writing Editor */}
        <div className="lg:col-span-7 rounded-3xl bg-white/95 dark:bg-stone-900/80 border border-amber-800/15 dark:border-amber-500/25 p-6 sm:p-8 space-y-5 shadow-xl shadow-stone-900/5 dark:shadow-none">
          <div className="space-y-2 pb-4 border-b border-amber-800/15 dark:border-amber-500/15">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-mono text-amber-700 dark:text-amber-400">
                <PenLine className="w-3.5 h-3.5" />
                <span>
                  {editingEntryId
                    ? 'Editing Saved Reflection'
                    : `${activePrompt.focusLabel}${
                        activePrompt.cardName ? ` · ${activePrompt.cardName}` : ''
                      }`}
                </span>
              </div>
              {editingEntryId && (
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  className="text-xs font-mono text-stone-600 dark:text-stone-400 hover:text-amber-800 dark:hover:text-amber-200 underline"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <h3 className="font-serif text-xl sm:text-2xl font-normal text-stone-900 dark:text-amber-100">
              {editingEntryId
                ? journalEntries.find((e) => e.id === editingEntryId)?.promptTitle ||
                  activePrompt.title
                : activePrompt.title}
            </h3>

            <p className="text-sm text-stone-800 dark:text-stone-200 font-light leading-relaxed">
              {editingEntryId
                ? journalEntries.find((e) => e.id === editingEntryId)?.promptQuestion ||
                  activePrompt.question
                : activePrompt.question}
            </p>

            {!editingEntryId && activePrompt.emotionalCue && (
              <p className="text-xs font-mono text-stone-600 dark:text-stone-400 pt-1">
                Reflection cue: {activePrompt.emotionalCue}
              </p>
            )}
          </div>

          <form onSubmit={handleSaveSubmit} className="space-y-4">
            {/* Emotional Check-In Selector */}
            <div className="space-y-2">
              <label
                htmlFor="journal-emotion-select"
                className="flex items-center gap-1.5 text-xs font-mono text-stone-700 dark:text-stone-300"
              >
                <Heart className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                <span>Current Emotional State (Optional)</span>
              </label>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedEmotion('')}
                  aria-pressed={selectedEmotion === ''}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono border transition-colors whitespace-nowrap shrink-0 ${
                    selectedEmotion === ''
                      ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 border-amber-700 dark:border-amber-400 font-semibold'
                      : 'bg-[#f4efe4] dark:bg-stone-950 border-amber-800/15 dark:border-amber-500/20 text-stone-700 dark:text-stone-300 hover:border-amber-600 dark:hover:border-amber-400'
                  }`}
                >
                  Open / Unspecified
                </button>
                {READING_MOODS.map((mood) => {
                  const isActiveMood = selectedEmotion === mood;
                  return (
                    <button
                      key={mood}
                      type="button"
                      onClick={() => setSelectedEmotion(isActiveMood ? '' : mood)}
                      aria-pressed={isActiveMood}
                      className={`px-3 py-1.5 rounded-lg text-xs font-mono border transition-colors whitespace-nowrap shrink-0 ${
                        isActiveMood
                          ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 border-amber-700 dark:border-amber-400 font-semibold'
                          : 'bg-[#f4efe4] dark:bg-stone-950 border-amber-800/15 dark:border-amber-500/20 text-amber-900 dark:text-amber-200 hover:border-amber-600 dark:hover:border-amber-400'
                      }`}
                    >
                      {mood}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="journal-reflection-textarea"
                className="block text-xs font-mono text-stone-700 dark:text-stone-300"
              >
                Your Reflection
              </label>
              <textarea
                id="journal-reflection-textarea"
                required
                maxLength={8000}
                rows={8}
                value={responseText}
                onChange={(e) => setResponseText(e.target.value)}
                placeholder="Write freely about what this card evokes in your emotions, relationships, or inner truth today..."
                className="w-full px-4 py-3 rounded-2xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 text-sm text-stone-900 dark:text-amber-50 placeholder-stone-500 leading-relaxed focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus:border-amber-600 dark:focus:border-amber-400 resize-y"
              />
              <div className="flex items-center justify-between text-[11px] font-mono text-stone-600 dark:text-stone-400 tabular-nums">
                <span>
                  {wordCount} {wordCount === 1 ? 'word' : 'words'}
                </span>
                <span>{responseText.length} / 8000 chars</span>
              </div>
            </div>

            {saveFeedback && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-600/30 text-xs font-mono text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>{saveFeedback}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
              <button
                type="submit"
                disabled={!responseText.trim()}
                className="px-6 py-2.5 rounded-full bg-gradient-to-r from-amber-600 via-amber-500 to-amber-600 dark:from-amber-500 dark:via-amber-400 dark:to-amber-500 text-white dark:text-stone-950 font-medium text-xs tracking-wider uppercase hover:brightness-110 flex items-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{editingEntryId ? 'Update Reflection' : 'Save Reflection'}</span>
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* Past Reflections Archive */}
      <section aria-labelledby="saved-reflections-heading" className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <div className="space-y-1">
            <h3
              id="saved-reflections-heading"
              className="font-serif text-2xl font-normal text-stone-900 dark:text-amber-100"
            >
              Saved Journal Reflections ({sortedEntries.length})
            </h3>
            <p className="text-xs text-stone-600 dark:text-stone-400 font-light">
              Your private archive of emotional explorations linked to the cards drawn each day.
            </p>
          </div>
        </div>

        {sortedEntries.length === 0 ? (
          <div className="rounded-3xl bg-white/95 dark:bg-stone-900/60 border border-amber-800/15 dark:border-amber-500/20 p-10 text-center space-y-2">
            <p className="font-serif text-lg text-stone-900 dark:text-amber-100">
              Your Journal Pages Are Waiting
            </p>
            <p className="text-xs text-stone-600 dark:text-stone-400 font-light max-w-md mx-auto">
              Choose one of today&apos;s suggested card prompts above and write your first reflection to begin building an emotional archive.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {sortedEntries.map((entry) => (
              <article
                key={entry.id}
                className="rounded-2xl bg-white/95 dark:bg-stone-900/75 border border-amber-800/15 dark:border-amber-500/20 p-5 sm:p-6 space-y-3 shadow-sm dark:shadow-none"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono text-amber-700 dark:text-amber-400">
                      <span className="inline-flex items-center gap-1.5 tabular-nums">
                        <Calendar className="w-3.5 h-3.5" />
                        {formatEntryTimestamp(entry.updatedAt)}
                      </span>
                      {entry.emotion && (
                        <>
                          <span aria-hidden="true" className="text-stone-400 dark:text-stone-600">·</span>
                          <span className="text-amber-900 dark:text-amber-200">
                            Feeling: {entry.emotion}
                          </span>
                        </>
                      )}
                      {entry.cardNames.length > 0 && (
                        <>
                          <span aria-hidden="true" className="text-stone-400 dark:text-stone-600">·</span>
                          <span className="text-stone-600 dark:text-stone-400">
                            Cards: {entry.cardNames.join(', ')}
                          </span>
                        </>
                      )}
                    </div>
                    <h4 className="font-serif text-xl font-medium text-stone-900 dark:text-amber-100">
                      {entry.promptTitle}
                    </h4>
                    <p className="text-xs text-stone-600 dark:text-stone-400 font-light italic">
                      {entry.promptQuestion}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleStartEdit(entry)}
                      aria-label={`Edit reflection ${entry.promptTitle}`}
                      className="px-3 py-1.5 rounded-lg bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/20 text-xs font-mono text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-stone-800 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteJournalEntry(entry.id)}
                      aria-label={`Delete reflection ${entry.promptTitle}`}
                      className="p-2 rounded-lg bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/20 text-stone-600 dark:text-stone-400 hover:text-rose-700 dark:hover:text-rose-300 hover:border-rose-500/30 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="pt-2 border-t border-amber-800/10 dark:border-amber-500/15 text-sm text-stone-800 dark:text-stone-200 font-light leading-relaxed whitespace-pre-line max-w-4xl">
                  {entry.responseText}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
