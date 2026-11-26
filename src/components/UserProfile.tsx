import React, { useState, useMemo, useEffect } from 'react';
import {
  UserCheck,
  History,
  Compass,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
  Trash2,
  ArrowUpDown,
  Search,
  LogOut,
  LogIn,
  Calendar,
  Sun,
  Moon,
  X,
  Palette,
  ShieldCheck,
  KeyRound,
} from 'lucide-react';
import { ReadingHistoryEntry, StaffRoleType, User } from '../types';
import { CARD_BACK_THEMES } from '../data/cardBackThemes';
import { TarotCardArtwork } from './TarotCardArtwork';
import { SocialShare } from './SocialShare';

interface UserProfileProps {
  user: User | null;
  staffRole: StaffRoleType | null;
  readingHistory: ReadingHistoryEntry[];
  selectedThemeId: string;
  onSelectTheme: (themeId: string) => void;
  onDeleteReading: (readingId: string) => void;
  onClearHistory: () => void;
  onNavigateTab: (tab: string) => void;
  onOpenAuth: () => void;
  onClaimOwnerAccess?: () => Promise<{ claimed: boolean; message: string }>;
  onLogout: () => void;
}

export const UserProfile: React.FC<UserProfileProps> = ({
  user,
  staffRole,
  readingHistory,
  selectedThemeId,
  onSelectTheme,
  onDeleteReading,
  onClearHistory,
  onNavigateTab,
  onOpenAuth,
  onClaimOwnerAccess,
  onLogout,
}) => {
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [filterType, setFilterType] = useState<'all' | 'spreads' | 'daily'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(
    readingHistory.length > 0 ? readingHistory[0].id : null
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [claimMessage, setClaimMessage] = useState<string | null>(null);

  useEffect(() => {
    if (readingHistory.length === 0) {
      setExpandedId(null);
      return;
    }
    setExpandedId((prev) => {
      if (prev && readingHistory.some((r) => r.id === prev)) return prev;
      return readingHistory[0].id;
    });
  }, [readingHistory]);

  const filteredReadings = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();

    const filtered = readingHistory.filter((entry) => {
      if (filterType === 'daily' && entry.spreadType !== 'daily') return false;
      if (filterType === 'spreads' && entry.spreadType === 'daily') return false;

      if (!query) return true;
      const matchesSpread = entry.spreadName.toLowerCase().includes(query);
      const matchesMood = (entry.mood || '').toLowerCase().includes(query);
      const matchesQuestion = (entry.question || '').toLowerCase().includes(query);
      const matchesCard = entry.drawnCards.some((c) => c.cardName.toLowerCase().includes(query));
      return matchesSpread || matchesMood || matchesQuestion || matchesCard;
    });

    return [...filtered].sort((a, b) => {
      const timeA = new Date(a.timestamp).getTime();
      const timeB = new Date(b.timestamp).getTime();
      return sortOrder === 'newest' ? timeB - timeA : timeA - timeB;
    });
  }, [readingHistory, filterType, searchTerm, sortOrder]);

  const verifiedUserId = user?.isLoggedIn && user?.emailVerified ? user.id : undefined;
  const totalSpreadReadings = readingHistory.filter((r) => r.spreadType !== 'daily').length;
  const totalDailyDraws = readingHistory.filter((r) => r.spreadType === 'daily').length;

  const formatTimestamp = (iso: string) => {
    const date = new Date(iso);
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  };

  const handleCopyEntry = (entry: ReadingHistoryEntry) => {
    const cardsList = entry.drawnCards
      .map((c) => `- ${c.positionTitle}: ${c.cardName} (${c.isReversed ? 'Reversed' : 'Upright'})`)
      .join('\n');

    const body = entry.readingResponse
      ? `\n\nReading:\n${entry.readingResponse.reading}\n\nBlessing: ${entry.readingResponse.ankitaBlessing}`
      : entry.dailyInterpretation
      ? `\n\nDaily Interpretation:\n${entry.dailyInterpretation}`
      : '';

    const text = `ANKITA SWAMI TAROT — ${entry.spreadName}\nDate: ${formatTimestamp(entry.timestamp)}${
      entry.mood ? `\nMood: ${entry.mood}` : ''
    }${entry.question ? `\nIntention: ${entry.question}` : ''}\n\nDrawn Cards:\n${cardsList}${body}`;

    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(entry.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="max-w-6xl mx-auto py-12 px-4 sm:px-6 lg:px-8 space-y-10 text-amber-50">
      {/* Profile Header Card */}
      <section className="rounded-3xl bg-stone-900/80 border border-amber-500/25 p-6 sm:p-8 shadow-xl">
        {user?.isLoggedIn ? (
          <>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-start sm:items-center gap-4">
              <div className="w-16 h-16 rounded-full bg-amber-500/15 border border-amber-500/40 flex items-center justify-center shrink-0">
                <UserCheck className="w-8 h-8 text-amber-300" />
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-amber-400">
                  <span>
                    {staffRole === 'owner'
                      ? 'Website Owner · Ankita Swami'
                      : staffRole === 'admin'
                      ? 'Admin · Jamal Ahmed'
                      : 'Seeker Profile'}
                  </span>
                  <span aria-hidden="true" className="text-stone-600">·</span>
                  <span>Member since {user.memberSince || '2026'}</span>
                </div>
                <h1 className="font-serif text-2xl sm:text-3xl font-normal text-amber-100">
                  {user.name}
                </h1>
                <p className="text-xs font-mono text-stone-400">{user.email}</p>
              </div>
            </div>

            {/* Summary Metrics + Vault / Logout */}
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-6 text-left">
                <div>
                  <span className="block font-serif text-2xl text-amber-200 tabular-nums">
                    {readingHistory.length}
                  </span>
                  <span className="text-[11px] font-mono text-stone-400">Total Readings</span>
                </div>
                <div className="h-8 w-px bg-amber-500/20" />
                <div>
                  <span className="block font-serif text-2xl text-amber-200 tabular-nums">
                    {totalSpreadReadings}
                  </span>
                  <span className="text-[11px] font-mono text-stone-400">Spread Sessions</span>
                </div>
                <div className="h-8 w-px bg-amber-500/20" />
                <div>
                  <span className="block font-serif text-2xl text-amber-200 tabular-nums">
                    {totalDailyDraws}
                  </span>
                  <span className="text-[11px] font-mono text-stone-400">Daily Draws</span>
                </div>
              </div>

              {(staffRole === 'owner' || staffRole === 'admin') ? (
                <button
                  type="button"
                  onClick={() => onNavigateTab('vault')}
                  className="px-4 py-2 rounded-full bg-amber-500 text-stone-950 font-mono font-semibold text-xs flex items-center gap-1.5 hover:brightness-110 whitespace-nowrap shrink-0"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{staffRole === 'owner' ? 'Owner Vault' : 'Admin Vault'}</span>
                </button>
              ) : (
                onClaimOwnerAccess && (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const res = await onClaimOwnerAccess();
                        setClaimMessage(res.message);
                      } catch {
                        setClaimMessage('Your verified Google email is not currently registered for Website Owner access.');
                      }
                    }}
                    className="px-4 py-2 rounded-full bg-stone-950 border border-amber-500/30 text-amber-200 hover:bg-stone-800 font-mono text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                    <span>Verify Owner Access</span>
                  </button>
                )
              )}

              <button
                type="button"
                onClick={onLogout}
                className="px-4 py-2 rounded-full bg-stone-950 border border-rose-500/30 text-rose-300 hover:bg-rose-950/40 font-mono text-xs flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
          {claimMessage && (
            <div className="mt-4 p-3 rounded-xl bg-stone-950 border border-amber-500/30 text-xs font-mono text-amber-200">
              {claimMessage}
            </div>
          )}
          </>
        ) : (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="space-y-1 text-center sm:text-left">
              <h1 className="font-serif text-2xl font-normal text-amber-100">Guest Seeker Profile</h1>
              <p className="text-xs text-stone-300 font-light">
                Sign in to personalize your profile and sync your reading journal to your seeker account.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-6 py-2.5 rounded-full bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 text-stone-950 font-medium text-xs tracking-wider uppercase flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign In</span>
            </button>
          </div>
        )}
      </section>

      {/* Theme Settings Section */}
      <section aria-labelledby="theme-settings-heading" className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-mono text-amber-400 uppercase tracking-widest">
              <Palette className="w-3.5 h-3.5" />
              <span>Deck Customization</span>
            </div>
            <h2 id="theme-settings-heading" className="font-serif text-3xl font-normal text-amber-100">
              Theme Settings
            </h2>
            <p className="text-xs sm:text-sm text-stone-300 font-light">
              Choose your preferred card back pattern for the Daily Card widget, Reading Room, Card Library, and Shuffle Simulator.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {CARD_BACK_THEMES.map((theme) => {
            const isSelected = selectedThemeId === theme.id;
            return (
              <button
                type="button"
                key={theme.id}
                onClick={() => onSelectTheme(theme.id)}
                aria-pressed={isSelected}
                className={`group rounded-2xl p-4 text-left transition-all flex flex-col justify-between space-y-4 border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                  isSelected
                    ? 'bg-stone-900 border-amber-400 shadow-lg shadow-amber-500/10'
                    : 'bg-stone-900/65 border-amber-500/20 hover:border-amber-400/60 hover:-translate-y-0.5'
                }`}
              >
                <div className="space-y-3 w-full">
                  <div className="relative aspect-[3/4] w-full rounded-xl overflow-hidden border border-amber-500/30 bg-stone-950">
                    <img
                      src={theme.image}
                      alt={`${theme.name} card back pattern`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  </div>

                  <div className="space-y-1">
                    <span className="text-[11px] font-mono text-amber-400/90 block">
                      {theme.subtitle}
                    </span>
                    <h3 className="font-serif text-lg font-medium text-amber-100">
                      {theme.name}
                    </h3>
                    <p className="text-xs text-stone-300 font-light leading-relaxed">
                      {theme.description}
                    </p>
                  </div>
                </div>

                <div
                  className={`w-full py-2 px-3 rounded-lg text-xs font-mono flex items-center justify-center gap-1.5 border ${
                    isSelected
                      ? 'bg-amber-500 text-stone-950 border-amber-400 font-semibold'
                      : 'bg-stone-950 text-amber-200 border-amber-500/20 group-hover:border-amber-400/50'
                  }`}
                >
                  {isSelected && <Check className="w-3.5 h-3.5" />}
                  <span>{isSelected ? 'Active Pattern' : 'Select Pattern'}</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Reading History Section */}
      <section aria-labelledby="reading-history-heading" className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-mono text-amber-400 uppercase tracking-widest">
              <History className="w-3.5 h-3.5" />
              <span>Chronological Journal</span>
            </div>
            <h2 id="reading-history-heading" className="font-serif text-3xl font-normal text-amber-100">
              Reading History
            </h2>
            <p className="text-xs sm:text-sm text-stone-300 font-light">
              A complete chronological log of your drawn spreads, intentions, and daily guidance cards.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigateTab('reading')}
              className="px-4 py-2 rounded-full bg-amber-500 text-stone-950 font-medium text-xs uppercase tracking-wider hover:brightness-110 transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>New Reading</span>
            </button>

            {readingHistory.length > 0 && !confirmClear && (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="px-4 py-2 rounded-full bg-stone-900 border border-amber-500/20 text-stone-300 hover:text-rose-300 hover:border-rose-500/30 font-mono text-xs transition-colors whitespace-nowrap shrink-0"
              >
                Clear Log
              </button>
            )}

            {confirmClear && (
              <div className="flex items-center gap-2 bg-stone-900 border border-rose-500/40 rounded-full px-3 py-1">
                <span className="text-[11px] font-mono text-rose-300">Clear all?</span>
                <button
                  type="button"
                  onClick={() => {
                    onClearHistory();
                    setConfirmClear(false);
                  }}
                  className="text-[11px] font-mono font-semibold text-rose-200 hover:underline px-1.5"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="text-[11px] font-mono text-stone-400 hover:text-amber-200 px-1.5"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Filter & Chronological Sort Controls */}
        <div className="flex flex-col md:flex-row gap-3 justify-between items-stretch md:items-center bg-stone-900/75 p-4 rounded-2xl border border-amber-500/20">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'all', label: `All (${readingHistory.length})` },
              { id: 'spreads', label: `Spread Readings (${totalSpreadReadings})` },
              { id: 'daily', label: `Daily Cards (${totalDailyDraws})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterType(tab.id as 'all' | 'spreads' | 'daily')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-mono transition-colors whitespace-nowrap shrink-0 ${
                  filterType === tab.id
                    ? 'bg-amber-500 text-stone-950 font-semibold'
                    : 'text-stone-300 hover:text-amber-100 hover:bg-stone-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-3.5 h-3.5 text-amber-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search card or intention..."
                className="w-full pl-9 pr-8 py-2 rounded-xl bg-stone-950 border border-amber-500/25 text-xs text-amber-100 placeholder-stone-500 focus:outline-none focus:border-amber-400"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-amber-200"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setSortOrder((prev) => (prev === 'newest' ? 'oldest' : 'newest'))}
              className="px-3.5 py-2 rounded-xl bg-stone-950 border border-amber-500/25 text-xs font-mono text-amber-200 hover:bg-stone-800 flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <ArrowUpDown className="w-3.5 h-3.5 text-amber-400" />
              <span>{sortOrder === 'newest' ? 'Newest First' : 'Oldest First'}</span>
            </button>
          </div>
        </div>

        {/* Chronological Timeline List */}
        {filteredReadings.length === 0 ? (
          <div className="rounded-3xl bg-stone-900/60 border border-amber-500/20 p-12 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mx-auto">
              <Sparkles className="w-5 h-5 text-amber-300" />
            </div>
            <div className="space-y-1 max-w-md mx-auto">
              <h3 className="font-serif text-xl text-amber-100">
                {readingHistory.length === 0 ? 'No Readings Recorded Yet' : 'No Matching Readings'}
              </h3>
              <p className="text-xs text-stone-400 font-light leading-relaxed">
                {readingHistory.length === 0
                  ? 'Every tarot spread you draw in the Reading Room and every Daily Card draw is logged here chronologically.'
                  : 'Try clearing your search query or switching your filter category.'}
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              {readingHistory.length === 0 ? (
                <>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('reading')}
                    className="px-5 py-2.5 rounded-full bg-amber-500 text-stone-950 font-medium text-xs uppercase tracking-wider hover:brightness-110"
                  >
                    Open Reading Room
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('overview')}
                    className="px-5 py-2.5 rounded-full bg-stone-950 border border-amber-500/30 text-amber-200 text-xs uppercase tracking-wider hover:bg-stone-800"
                  >
                    View Daily Card
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm('');
                    setFilterType('all');
                  }}
                  className="px-5 py-2 rounded-full bg-stone-950 border border-amber-500/30 text-amber-200 text-xs font-mono hover:bg-stone-800"
                >
                  Reset Filters
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredReadings.map((entry) => {
              const isExpanded = expandedId === entry.id;
              return (
                <article
                  key={entry.id}
                  className="rounded-2xl bg-stone-900/75 border border-amber-500/20 overflow-hidden transition-colors"
                >
                  {/* Entry Header Row */}
                  <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono text-amber-400/90">
                        <span className="inline-flex items-center gap-1.5 tabular-nums">
                          <Calendar className="w-3.5 h-3.5 text-amber-400" />
                          {formatTimestamp(entry.timestamp)}
                        </span>
                        <span aria-hidden="true" className="text-stone-600">·</span>
                        <span>
                          {entry.drawnCards.length} {entry.drawnCards.length === 1 ? 'Card' : 'Cards'}
                        </span>
                        {entry.mood && (
                          <>
                            <span aria-hidden="true" className="text-stone-600">·</span>
                            <span className="text-amber-200">Mood: {entry.mood}</span>
                          </>
                        )}
                        {entry.readingResponse && (
                          <>
                            <span aria-hidden="true" className="text-stone-600">·</span>
                            <span className="text-emerald-400">AI Synthesis Saved</span>
                          </>
                        )}
                      </div>

                      <h3 className="font-serif text-xl font-medium text-amber-100">
                        {entry.spreadName}
                      </h3>

                      {entry.question && (
                        <p className="text-xs text-stone-300 font-light italic">
                          Intention: "{entry.question}"
                        </p>
                      )}

                      {/* Inline Drawn Cards Summary */}
                      <p className="text-xs font-mono text-stone-400 pt-0.5">
                        {entry.drawnCards
                          .map((c) => `${c.cardName}${c.isReversed ? ' (Reversed)' : ''}`)
                          .join(' · ')}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <SocialShare
                        entry={entry}
                        verifiedUserId={verifiedUserId}
                        variant="row"
                      />

                      <button
                        type="button"
                        onClick={() => handleCopyEntry(entry)}
                        aria-label="Copy full reading text to clipboard"
                        className="p-2 rounded-lg bg-stone-950 border border-amber-500/20 text-stone-300 hover:text-amber-200 transition-colors"
                        title="Copy full reading text"
                      >
                        {copiedId === entry.id ? (
                          <Check className="w-4 h-4 text-emerald-400" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteReading(entry.id)}
                        aria-label="Remove reading from history"
                        className="p-2 rounded-lg bg-stone-950 border border-amber-500/20 text-stone-400 hover:text-rose-300 hover:border-rose-500/30 transition-colors"
                        title="Delete entry"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : entry.id)}
                        className="px-3.5 py-2 rounded-lg bg-stone-950 border border-amber-500/30 text-amber-200 hover:bg-stone-800 text-xs font-mono flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <span>{isExpanded ? 'Hide Details' : 'View Reading'}</span>
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Expanded Details */}
                  {isExpanded && (
                    <div className="px-5 sm:px-6 pb-6 pt-5 border-t border-amber-500/15 space-y-6 bg-stone-950/50 animate-fadeIn">
                      {/* Cards Strip */}
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
                        {entry.drawnCards.map((c, idx) => (
                          <div key={idx} className="space-y-2">
                            <div className="relative aspect-[3/5] rounded-xl overflow-hidden border border-amber-500/30 bg-stone-900">
                              <TarotCardArtwork
                                src={c.image}
                                alt={c.cardName}
                                cardName={c.cardName}
                                arcana={c.arcana}
                                suit={c.suit}
                                element={c.element}
                                isReversed={c.isReversed}
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-stone-950/70 via-transparent to-transparent pointer-events-none" />
                            </div>
                            <div className="space-y-0.5">
                              <span className="block text-[11px] font-mono text-amber-400/90 truncate">
                                {c.positionTitle}
                              </span>
                              <span className="block font-serif text-sm text-amber-100 leading-tight">
                                {c.cardName}
                              </span>
                              <span className="inline-flex items-center gap-1 text-[11px] font-mono text-stone-400">
                                {c.isReversed ? (
                                  <>
                                    <Moon className="w-3 h-3 text-amber-400" />
                                    <span>Reversed</span>
                                  </>
                                ) : (
                                  <>
                                    <Sun className="w-3 h-3 text-amber-400" />
                                    <span>Upright</span>
                                  </>
                                )}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Interpretation or AI Synthesis */}
                      {entry.readingResponse ? (
                        <div className="space-y-4 pt-2 border-t border-amber-500/15">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono text-amber-300">
                            <span className="uppercase tracking-wider">Key Themes:</span>
                            <span>{entry.readingResponse.keyThemes.join(' · ')}</span>
                          </div>

                          <div className="text-sm text-stone-200 font-light leading-relaxed whitespace-pre-line max-w-4xl">
                            {entry.readingResponse.reading}
                          </div>

                          <div className="pt-2 space-y-1">
                            <span className="text-xs font-mono uppercase tracking-widest text-amber-300 block">
                              Ankita Swami's Blessing
                            </span>
                            <p className="font-serif text-base italic text-amber-100">
                              "{entry.readingResponse.ankitaBlessing}"
                            </p>
                          </div>
                        </div>
                      ) : entry.dailyInterpretation ? (
                        <div className="space-y-2 pt-2 border-t border-amber-500/15">
                          <span className="text-xs font-mono uppercase tracking-widest text-amber-300 block">
                            Daily Guidance Interpretation
                          </span>
                          <p className="text-sm text-stone-200 font-light leading-relaxed max-w-4xl">
                            {entry.dailyInterpretation}
                          </p>
                        </div>
                      ) : (
                        <div className="pt-2 border-t border-amber-500/15 text-xs text-stone-400 font-light">
                          Cards were drawn for this spread without running an AI narrative synthesis.
                        </div>
                      )}

                      <SocialShare
                        entry={entry}
                        verifiedUserId={verifiedUserId}
                        variant="panel"
                      />
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
