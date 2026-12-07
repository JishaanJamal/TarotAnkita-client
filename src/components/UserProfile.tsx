import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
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
  RefreshCw,
  AlertCircle,
  Tag,
  Lock,
  Mail,
  Heart,
  BookOpen,
  FileDown,
  CalendarDays,
  Receipt,
  ShoppingBag,
  MapPin,
} from 'lucide-react';
import {
  auth,
  googleProvider,
  facebookProvider,
  githubProvider,
  EmailAuthProvider,
  updatePassword,
  reauthenticateWithCredential,
  linkWithCredential,
  reauthenticateWithPopup,
  sendPasswordResetEmail,
} from '../firebase';
import {
  Appointment,
  DailyCardDraw,
  JournalEntry,
  OrderRecord,
  READING_MOODS,
  ReadingHistoryEntry,
  ReadingHistoryInsights,
  StaffRoleType,
  TarotCard,
  UiThemeMode,
  User,
} from '../types';
import { CARD_BACK_THEMES } from '../data/cardBackThemes';
import { TarotCardArtwork } from './TarotCardArtwork';
import { SocialShare } from './SocialShare';
import {
  ReadingAudioDownloadButton,
  SynthesizedAudioCallbackPayload,
} from './ReadingAudioDownloadButton';
import { ReadingAudioPlayerWidget } from './ReadingAudioPlayerWidget';
import { ReadingEntryAudioPlayer } from './ReadingEntryAudioPlayer';
import { SynthesizedReadingAudio } from '../utils/readingSpeech';
import { MoodDistributionChart } from './MoodDistributionChart';
import { EmotionalArcChart } from './EmotionalArcChart';
import {
  ReadingAnalyticsDashboard,
  TarotSuitCategory,
  resolveCardSuitCategory,
} from './ReadingAnalyticsDashboard';
import { DailyJournalingTab } from './DailyJournalingTab';
import { DailyCardMonthlyArchive } from './DailyCardMonthlyArchive';
import { collectTodaysCardsContext } from '../utils/journalPrompts';
import { ReadingTagsEditor } from './ReadingTagsEditor';
import { formatTagLabel, normalizeReadingTags } from '../utils/readingTags';
import { exportReadingHistoryToPdf } from '../utils/readingPdfExport';
import { ReadingCalendar } from './ReadingCalendar';
import {
  formatReadableDate,
  getLocalDateKey,
  loadDailyAffirmationsByDate,
  mergeDailyCardArchive,
} from '../utils/tarotStorage';

interface UserProfileProps {
  user: User | null;
  staffRole: StaffRoleType | null;
  readingHistory: ReadingHistoryEntry[];
  dailyDraw?: DailyCardDraw | null;
  dailyCard?: TarotCard | null;
  journalEntries: JournalEntry[];
  orders?: OrderRecord[];
  appointments?: Appointment[];
  onSaveJournalEntry: (entry: JournalEntry) => void;
  onDeleteJournalEntry: (entryId: string) => void;
  selectedThemeId: string;
  onSelectTheme: (themeId: string) => void;
  uiTheme: UiThemeMode;
  onSelectUiTheme: (theme: UiThemeMode) => void;
  onDeleteReading: (readingId: string) => void;
  onUpdateReadingTags: (readingId: string, tags: string[]) => void;
  onClearHistory: () => void;
  onUpdateDailyMood?: (date: string, mood?: string) => void;
  onNavigateTab: (tab: string) => void;
  onOpenAuth: () => void;
  onClaimOwnerAccess?: () => Promise<{ claimed: boolean; message: string }>;
  onPasswordLinked?: () => void;
  onLogout: () => void;
  requestedSection?: {
    section: 'overview' | 'daily-archive' | 'journaling' | 'orders';
    nonce: number;
  } | null;
}

export const UserProfile: React.FC<UserProfileProps> = ({
  user,
  staffRole,
  readingHistory,
  dailyDraw,
  dailyCard,
  journalEntries,
  orders = [],
  appointments = [],
  onSaveJournalEntry,
  onDeleteJournalEntry,
  selectedThemeId,
  onSelectTheme,
  uiTheme,
  onSelectUiTheme,
  onDeleteReading,
  onUpdateReadingTags,
  onClearHistory,
  onUpdateDailyMood,
  onNavigateTab,
  onOpenAuth,
  onClaimOwnerAccess,
  onPasswordLinked,
  onLogout,
  requestedSection,
}) => {
  const [profileTab, setProfileTab] = useState<'overview' | 'daily-archive' | 'journaling' | 'orders'>(() =>
    requestedSection?.section || 'overview'
  );

  useEffect(() => {
    if (requestedSection?.section) {
      setProfileTab(requestedSection.section);
    }
  }, [requestedSection?.section, requestedSection?.nonce]);
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest' | 'mood-asc' | 'mood-desc'>('newest');
  const [filterType, setFilterType] = useState<'all' | 'spreads' | 'daily'>('all');
  const [selectedMoodFilter, setSelectedMoodFilter] = useState<string | null>(null);
  const [selectedTagFilter, setSelectedTagFilter] = useState<string | null>(null);
  const [selectedSuitFilter, setSelectedSuitFilter] = useState<TarotSuitCategory | null>(null);
  const [selectedDateFilter, setSelectedDateFilter] = useState<string | null>(null);
  const [editingTagsId, setEditingTagsId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(
    readingHistory.length > 0 ? readingHistory[0].id : null
  );
  const historyTimelineRef = useRef<HTMLDivElement | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [claimMessage, setClaimMessage] = useState<string | null>(null);

  // Real-time password change / linking state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [passwordStatus, setPasswordStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Gemini Reading History Journey Insights state
  const [showInsightsPanel, setShowInsightsPanel] = useState(false);
  const [isLoadingInsights, setIsLoadingInsights] = useState(false);
  const [insightsData, setInsightsData] = useState<ReadingHistoryInsights | null>(null);
  const [insightsSignature, setInsightsSignature] = useState<string | null>(null);
  const [insightsError, setInsightsError] = useState<string | null>(null);
  const [copiedInsights, setCopiedInsights] = useState(false);

  // Reading History PDF Export state
  const [pdfExportNotice, setPdfExportNotice] = useState<string | null>(null);
  const [showPdfMenu, setShowPdfMenu] = useState(false);
  const pdfMenuRef = useRef<HTMLDivElement | null>(null);
  const pdfNoticeTimerRef = useRef<number | null>(null);

  const historySignature = useMemo(
    () =>
      `${readingHistory.length}:${readingHistory
        .slice(0, 100)
        .map((r) => `${r.id}_${r.readingResponse ? 1 : 0}_${r.mood || ''}`)
        .join('|')}`,
    [readingHistory]
  );

  // Synthesized reading audio player state (in-memory Blob URLs per reading entry)
  const [audioTracksByEntryId, setAudioTracksByEntryId] = useState<
    Record<string, SynthesizedReadingAudio>
  >({});
  const [activeAudioEntryId, setActiveAudioEntryId] = useState<string | null>(null);
  const [activePlayingSource, setActivePlayingSource] = useState<string | null>(null);
  const [audioPlayNonce, setAudioPlayNonce] = useState(0);
  const audioTracksRef = useRef<Record<string, SynthesizedReadingAudio>>({});
  const audioPlayerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    audioTracksRef.current = audioTracksByEntryId;
  }, [audioTracksByEntryId]);

  useEffect(() => {
    return () => {
      (Object.values(audioTracksRef.current) as SynthesizedReadingAudio[]).forEach((track) => {
        try {
          URL.revokeObjectURL(track.objectUrl);
        } catch {
          // Ignore URL revocation errors
        }
      });
    };
  }, []);

  const handleAudioSynthesized = useCallback(
    (payload: SynthesizedAudioCallbackPayload) => {
      const nextUrl = URL.createObjectURL(payload.blob);
      setAudioTracksByEntryId((prev) => {
        const existing = prev[payload.entry.id];
        if (existing?.objectUrl) {
          try {
            URL.revokeObjectURL(existing.objectUrl);
          } catch {
            // Ignore URL revocation errors
          }
        }
        return {
          ...prev,
          [payload.entry.id]: {
            entryId: payload.entry.id,
            spreadName: payload.entry.spreadName,
            readingTimestamp: payload.entry.timestamp,
            blob: payload.blob,
            objectUrl: nextUrl,
            filename: payload.filename,
            mimeType: payload.blob.type || 'audio/wav',
            source: payload.source,
            durationHintSeconds: payload.durationHintSeconds,
            createdAt: Date.now(),
          },
        };
      });
      setActiveAudioEntryId(payload.entry.id);
      if (payload.autoPlay) {
        setAudioPlayNonce((n) => n + 1);
      }
    },
    []
  );

  const handleFocusInPlayer = useCallback((entryId: string) => {
    setActiveAudioEntryId(entryId);
    setAudioPlayNonce((n) => n + 1);
    audioPlayerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, []);

  const handlePlaybackStarted = useCallback((sourceKey: string) => {
    setActivePlayingSource(sourceKey);
  }, []);

  const handlePlaybackStopped = useCallback((sourceKey: string) => {
    setActivePlayingSource((prev) => (prev === sourceKey ? null : prev));
  }, []);

  useEffect(() => {
    if (!showPdfMenu) return;
    const handleOutside = (e: MouseEvent) => {
      if (pdfMenuRef.current && !pdfMenuRef.current.contains(e.target as Node)) {
        setShowPdfMenu(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowPdfMenu(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [showPdfMenu]);

  useEffect(() => {
    return () => {
      if (pdfNoticeTimerRef.current !== null) {
        window.clearTimeout(pdfNoticeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (readingHistory.length === 0) {
      setExpandedId(null);
      setSelectedMoodFilter(null);
      setSelectedTagFilter(null);
      setSelectedSuitFilter(null);
      setSelectedDateFilter(null);
      setEditingTagsId(null);
      setShowInsightsPanel(false);
      setInsightsData(null);
      setInsightsSignature(null);
      setInsightsError(null);
      return;
    }
    if (selectedMoodFilter === '__no_mood__') {
      if (!readingHistory.some((r) => !(r.mood || '').trim())) {
        setSelectedMoodFilter(null);
      }
    } else if (
      selectedMoodFilter &&
      !readingHistory.some((r) => (r.mood || '').trim() === selectedMoodFilter)
    ) {
      setSelectedMoodFilter(null);
    }
    if (
      selectedTagFilter &&
      !readingHistory.some((r) => normalizeReadingTags(r.tags).includes(selectedTagFilter))
    ) {
      setSelectedTagFilter(null);
    }
    if (
      selectedDateFilter &&
      !readingHistory.some((r) => getLocalDateKey(new Date(r.timestamp)) === selectedDateFilter)
    ) {
      setSelectedDateFilter(null);
    }
    setExpandedId((prev) => {
      if (prev && readingHistory.some((r) => r.id === prev)) return prev;
      return readingHistory[0].id;
    });
  }, [readingHistory, selectedMoodFilter, selectedTagFilter, selectedDateFilter]);

  const handleSelectCalendarDate = useCallback(
    (dateKey: string | null) => {
      setSelectedDateFilter(dateKey);
      if (dateKey) {
        const firstMatch = readingHistory.find(
          (entry) => getLocalDateKey(new Date(entry.timestamp)) === dateKey
        );
        if (firstMatch) {
          setExpandedId(firstMatch.id);
        }
      }
    },
    [readingHistory]
  );

  const handleJumpToReadingFromCalendar = useCallback((entryId: string, dateKey: string) => {
    setProfileTab('overview');
    setSelectedDateFilter(dateKey);
    setFilterType('all');
    setSelectedMoodFilter(null);
    setSelectedTagFilter(null);
    setSelectedSuitFilter(null);
    setSearchTerm('');
    setExpandedId(entryId);

    window.setTimeout(() => {
      const target =
        document.getElementById(`reading-entry-${entryId}`) || historyTimelineRef.current;
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  }, []);

  const handleFetchInsights = async (forceRefresh = false) => {
    if (readingHistory.length === 0) return;

    if (!forceRefresh && showInsightsPanel && insightsData && insightsSignature === historySignature) {
      setShowInsightsPanel(false);
      return;
    }

    setShowInsightsPanel(true);

    if (!forceRefresh && insightsData && insightsSignature === historySignature) {
      return;
    }

    setIsLoadingInsights(true);
    setInsightsError(null);

    try {
      const payload = {
        readings: readingHistory.map((entry) => ({
          timestamp: entry.timestamp,
          spreadType: entry.spreadType,
          spreadName: entry.spreadName,
          mood: entry.mood,
          question: entry.question,
          drawnCards: entry.drawnCards.map((c) => ({
            cardName: c.cardName,
            positionTitle: c.positionTitle,
            isReversed: c.isReversed,
            arcana: c.arcana,
            suit: c.suit,
            element: c.element,
          })),
          keyThemes: entry.readingResponse?.keyThemes,
          summarySnippet: entry.readingResponse?.ankitaBlessing || entry.dailyInterpretation,
        })),
      };

      const res = await fetch('/api/reading-insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const body = (await res.json().catch(() => ({}))) as Partial<ReadingHistoryInsights> & {
        error?: string;
      };

      if (!res.ok) {
        throw new Error(body.error || `Server returned HTTP ${res.status}`);
      }

      setInsightsData(body as ReadingHistoryInsights);
      setInsightsSignature(historySignature);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to analyze your reading history insights right now.';
      setInsightsError(msg);
    } finally {
      setIsLoadingInsights(false);
    }
  };

  const handleCopyInsights = () => {
    if (!insightsData) return;
    const motifsText = insightsData.recurringMotifs
      .map((m) => `- ${m.motif}: ${m.detail}`)
      .join('\n');
    const summaryText = `ANKITA SWAMI TAROT — SPIRITUAL JOURNEY INSIGHTS\nSpan: ${insightsData.dateRangeLabel} (${insightsData.analyzedCount} Readings)\n\nJourney Over Time:\n${insightsData.journeySummary}\n\nRecurring Motifs:\n${motifsText}\n\nEmotional & Intention Arc:\n${insightsData.emotionalArc}\n\nNext Chapter Guidance:\n${insightsData.nextChapterGuidance}`;
    navigator.clipboard?.writeText(summaryText).catch(() => {});
    setCopiedInsights(true);
    setTimeout(() => setCopiedInsights(false), 2200);
  };

  const { availableMoods, untaggedMoodCount } = useMemo(() => {
    const counts = new Map<string, number>();
    let untagged = 0;
    for (const entry of readingHistory) {
      const mood = (entry.mood || '').trim();
      if (!mood) {
        untagged += 1;
      } else {
        counts.set(mood, (counts.get(mood) || 0) + 1);
      }
    }
    const moods = Array.from(counts.entries())
      .map(([mood, count]) => ({ mood, count }))
      .sort((a, b) => b.count - a.count || a.mood.localeCompare(b.mood));
    return { availableMoods: moods, untaggedMoodCount: untagged };
  }, [readingHistory]);

  const availableTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const entry of readingHistory) {
      for (const tag of normalizeReadingTags(entry.tags)) {
        counts.set(tag, (counts.get(tag) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  }, [readingHistory]);

  const filteredReadings = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    const cleanTagQuery = query.replace(/^#+/, '');

    const filtered = readingHistory.filter((entry) => {
      if (filterType === 'daily' && entry.spreadType !== 'daily') return false;
      if (filterType === 'spreads' && entry.spreadType === 'daily') return false;
      if (selectedMoodFilter === '__no_mood__') {
        if ((entry.mood || '').trim().length > 0) return false;
      } else if (selectedMoodFilter && (entry.mood || '').trim() !== selectedMoodFilter) {
        return false;
      }
      if (
        selectedSuitFilter &&
        !entry.drawnCards.some(
          (c) => resolveCardSuitCategory(c.cardId, c.arcana, c.suit) === selectedSuitFilter
        )
      ) {
        return false;
      }
      if (
        selectedDateFilter &&
        getLocalDateKey(new Date(entry.timestamp)) !== selectedDateFilter
      ) {
        return false;
      }

      const entryTags = normalizeReadingTags(entry.tags);
      if (selectedTagFilter && !entryTags.includes(selectedTagFilter)) return false;

      if (!query) return true;
      const matchesSpread = entry.spreadName.toLowerCase().includes(query);
      const matchesMood = (entry.mood || '').toLowerCase().includes(query);
      const matchesQuestion = (entry.question || '').toLowerCase().includes(query);
      const matchesCard = entry.drawnCards.some((c) => c.cardName.toLowerCase().includes(query));
      const matchesTag =
        cleanTagQuery.length > 0 &&
        entryTags.some((t) => t.includes(cleanTagQuery) || `#${t}`.includes(query));
      return matchesSpread || matchesMood || matchesQuestion || matchesCard || matchesTag;
    });

    return [...filtered].sort((a, b) => {
      if (sortOrder === 'mood-asc' || sortOrder === 'mood-desc') {
        const moodA = (a.mood || '').trim();
        const moodB = (b.mood || '').trim();
        if (moodA && !moodB) return -1;
        if (!moodA && moodB) return 1;
        if (moodA && moodB) {
          const cmp = moodA.localeCompare(moodB, undefined, { sensitivity: 'base' });
          if (cmp !== 0) return sortOrder === 'mood-asc' ? cmp : -cmp;
        }
        return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
      }
      const timeA = new Date(a.timestamp).getTime();
      const timeB = new Date(b.timestamp).getTime();
      return sortOrder === 'newest' ? timeB - timeA : timeA - timeB;
    });
  }, [readingHistory, filterType, selectedMoodFilter, selectedSuitFilter, selectedTagFilter, selectedDateFilter, searchTerm, sortOrder]);

  const verifiedUserId = user?.isLoggedIn && user?.emailVerified ? user.id : undefined;
  const archivedDailyDraws = useMemo(
    () => mergeDailyCardArchive(user?.id, readingHistory, dailyDraw),
    [user?.id, readingHistory, dailyDraw]
  );
  const archivedAffirmationsByDate = useMemo(
    () => loadDailyAffirmationsByDate(verifiedUserId),
    [verifiedUserId, dailyDraw?.date]
  );
  const totalSpreadReadings = readingHistory.filter((r) => r.spreadType !== 'daily').length;
  const totalDailyDraws = readingHistory.filter((r) => r.spreadType === 'daily').length;
  const { todaysCards } = useMemo(
    () => collectTodaysCardsContext(readingHistory, dailyDraw, dailyCard),
    [readingHistory, dailyDraw, dailyCard]
  );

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

  const hasActiveHistoryFilters =
    filterType !== 'all' ||
    selectedMoodFilter !== null ||
    selectedSuitFilter !== null ||
    selectedTagFilter !== null ||
    selectedDateFilter !== null ||
    searchTerm.trim().length > 0;

  const handleExportPdf = (scope: 'filtered' | 'all') => {
    const targetEntries =
      scope === 'filtered' && filteredReadings.length > 0 ? filteredReadings : readingHistory;
    if (targetEntries.length === 0) return;

    const result = exportReadingHistoryToPdf({
      entries: targetEntries,
      totalHistoryCount: readingHistory.length,
      isFiltered: scope === 'filtered' && targetEntries.length < readingHistory.length,
      user,
      insights: insightsData,
    });

    setShowPdfMenu(false);
    setPdfExportNotice(
      `Exported ${result.filename} (${result.exportedCount} ${
        result.exportedCount === 1 ? 'reading' : 'readings'
      } · ${result.pageCount} ${result.pageCount === 1 ? 'page' : 'pages'})`
    );
    if (pdfNoticeTimerRef.current !== null) {
      window.clearTimeout(pdfNoticeTimerRef.current);
    }
    pdfNoticeTimerRef.current = window.setTimeout(() => {
      setPdfExportNotice(null);
    }, 4500);
  };

  const handlePasswordChangeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordStatus(null);

    const fbUser = auth.currentUser;
    if (!fbUser || !fbUser.email) {
      setPasswordStatus({
        type: 'error',
        text: 'An active Firebase session with an email address is required to manage your password.',
      });
      return;
    }

    if (newPassword.length < 8) {
      setPasswordStatus({
        type: 'error',
        text: 'Your new password must be at least 8 characters long.',
      });
      return;
    }

    if (newPassword !== confirmNewPassword) {
      setPasswordStatus({
        type: 'error',
        text: 'New password and confirmation do not match.',
      });
      return;
    }

    setIsUpdatingPassword(true);
    try {
      const hasPassword = Boolean(
        user?.hasPasswordProvider ||
          fbUser.providerData.some((p) => p.providerId === 'password')
      );

      if (hasPassword) {
        if (!currentPassword) {
          setPasswordStatus({
            type: 'error',
            text: 'Please enter your current password to verify the change.',
          });
          setIsUpdatingPassword(false);
          return;
        }
        const cred = EmailAuthProvider.credential(fbUser.email, currentPassword);
        await reauthenticateWithCredential(fbUser, cred);
        await updatePassword(fbUser, newPassword);
        setCurrentPassword('');
        setNewPassword('');
        setConfirmNewPassword('');
        setPasswordStatus({
          type: 'success',
          text: 'Your password has been updated in real time.',
        });
      } else {
        const cred = EmailAuthProvider.credential(fbUser.email, newPassword);
        try {
          await linkWithCredential(fbUser, cred);
        } catch (linkErr: unknown) {
          const code =
            typeof linkErr === 'object' && linkErr !== null && 'code' in linkErr
              ? String((linkErr as { code?: unknown }).code || '')
              : '';
          if (code === 'auth/requires-recent-login') {
            const provider =
              user?.authProvider === 'facebook'
                ? facebookProvider
                : user?.authProvider === 'github'
                ? githubProvider
                : googleProvider;
            await reauthenticateWithPopup(fbUser, provider);
            await linkWithCredential(fbUser, cred);
          } else {
            throw linkErr;
          }
        }
        setNewPassword('');
        setConfirmNewPassword('');
        onPasswordLinked?.();
        setPasswordStatus({
          type: 'success',
          text: 'Password created and linked to your account in real time. You can now also sign in using Email & Password.',
        });
      }
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
        setPasswordStatus({ type: 'error', text: 'Current password is incorrect.' });
      } else if (code === 'auth/weak-password') {
        setPasswordStatus({ type: 'error', text: 'Please choose a stronger password (at least 8 characters).' });
      } else if (code === 'auth/requires-recent-login') {
        setPasswordStatus({
          type: 'error',
          text: 'Please sign out and sign back in briefly before updating your password.',
        });
      } else {
        setPasswordStatus({
          type: 'error',
          text: err instanceof Error ? err.message : 'Unable to update password right now.',
        });
      }
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  const handleSendPasswordResetClick = async () => {
    setPasswordStatus(null);
    const email = auth.currentUser?.email || user?.email;
    if (!email) return;
    setIsUpdatingPassword(true);
    try {
      await sendPasswordResetEmail(auth, email);
      setPasswordStatus({
        type: 'success',
        text: `Password reset instructions sent to ${email}.`,
      });
    } catch (err) {
      setPasswordStatus({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to send password reset email.',
      });
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto py-12 px-4 sm:px-6 lg:px-8 space-y-10 text-stone-900 dark:text-amber-50">
      {/* Profile Header Card */}
      <section className="rounded-3xl bg-white/95 dark:bg-stone-900/80 border border-amber-800/15 dark:border-amber-500/25 p-6 sm:p-8 shadow-xl shadow-stone-900/5 dark:shadow-none">
        {user?.isLoggedIn ? (
          <>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-start sm:items-center gap-4">
              <div className="w-16 h-16 rounded-full bg-amber-500/15 border border-amber-700/30 dark:border-amber-500/40 flex items-center justify-center shrink-0">
                <UserCheck className="w-8 h-8 text-amber-800 dark:text-amber-300" />
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-amber-700 dark:text-amber-400">
                  <span>
                    {staffRole === 'owner'
                      ? 'Website Owner · Ankita Swami'
                      : staffRole === 'admin'
                      ? 'Admin · Jamal Ahmed'
                      : 'Seeker Profile'}
                  </span>
                  <span aria-hidden="true" className="text-stone-400 dark:text-stone-600">·</span>
                  <span>Member since {user.memberSince || '2026'}</span>
                </div>
                <h1 className="font-serif text-2xl sm:text-3xl font-normal text-stone-900 dark:text-amber-100">
                  {user.name}
                </h1>
                <p className="text-xs font-mono text-stone-600 dark:text-stone-400">{user.email}</p>
              </div>
            </div>

            {/* Summary Metrics + Vault / Logout */}
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-6 text-left">
                <div>
                  <span className="block font-serif text-2xl text-amber-800 dark:text-amber-200 tabular-nums">
                    {readingHistory.length}
                  </span>
                  <span className="text-[11px] font-mono text-stone-600 dark:text-stone-400">Total Readings</span>
                </div>
                <div className="h-8 w-px bg-amber-800/15 dark:bg-amber-500/20" />
                <div>
                  <span className="block font-serif text-2xl text-amber-800 dark:text-amber-200 tabular-nums">
                    {totalSpreadReadings}
                  </span>
                  <span className="text-[11px] font-mono text-stone-600 dark:text-stone-400">Spread Sessions</span>
                </div>
                <div className="h-8 w-px bg-amber-800/15 dark:bg-amber-500/20" />
                <div>
                  <span className="block font-serif text-2xl text-amber-800 dark:text-amber-200 tabular-nums">
                    {totalDailyDraws}
                  </span>
                  <span className="text-[11px] font-mono text-stone-600 dark:text-stone-400">Daily Draws</span>
                </div>
              </div>

              {(staffRole === 'owner' || staffRole === 'admin') ? (
                <button
                  type="button"
                  onClick={() => onNavigateTab('vault')}
                  className="px-4 py-2 rounded-full bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 font-mono font-semibold text-xs flex items-center gap-1.5 hover:brightness-110 whitespace-nowrap shrink-0"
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
                    className="px-4 py-2 rounded-full bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/25 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-stone-800 font-mono text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                    <span>Verify Owner Access</span>
                  </button>
                )
              )}

              <button
                type="button"
                onClick={onLogout}
                className="px-4 py-2 rounded-full bg-[#f4efe4] dark:bg-stone-950 border border-rose-600/30 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-mono text-xs flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
          {claimMessage && (
            <div className="mt-4 p-3 rounded-xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-xs font-mono text-amber-900 dark:text-amber-200">
              {claimMessage}
            </div>
          )}
          </>
        ) : (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="space-y-1 text-center sm:text-left">
              <h1 className="font-serif text-2xl font-normal text-stone-900 dark:text-amber-100">Guest Seeker Profile</h1>
              <p className="text-xs text-stone-600 dark:text-stone-300 font-light">
                Sign in to personalize your profile and sync your theme & reading journal to your seeker account.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-6 py-2.5 rounded-full bg-gradient-to-r from-amber-600 via-amber-500 to-amber-600 dark:from-amber-500 dark:via-amber-400 dark:to-amber-500 text-white dark:text-stone-950 font-medium text-xs tracking-wider uppercase flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign In</span>
            </button>
          </div>
        )}
      </section>

      {/* Profile Sub-Navigation Tabs */}
      <div
        role="tablist"
        aria-label="User profile sections"
        className="inline-flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl bg-white/95 dark:bg-stone-900/80 border border-amber-800/15 dark:border-amber-500/25 shadow-sm dark:shadow-none"
      >
        <button
          type="button"
          role="tab"
          aria-selected={profileTab === 'overview'}
          onClick={() => setProfileTab('overview')}
          className={`px-4 py-2 rounded-xl text-xs font-mono flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
            profileTab === 'overview'
              ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 font-semibold'
              : 'text-stone-700 dark:text-stone-300 hover:text-amber-900 dark:hover:text-amber-100 hover:bg-[#f4efe4] dark:hover:bg-stone-800'
          }`}
        >
          <History className="w-3.5 h-3.5" />
          <span>Overview & History</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={profileTab === 'daily-archive'}
          onClick={() => setProfileTab('daily-archive')}
          className={`px-4 py-2 rounded-xl text-xs font-mono flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
            profileTab === 'daily-archive'
              ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 font-semibold'
              : 'text-stone-700 dark:text-stone-300 hover:text-amber-900 dark:hover:text-amber-100 hover:bg-[#f4efe4] dark:hover:bg-stone-800'
          }`}
        >
          <CalendarDays className="w-3.5 h-3.5" />
          <span>
            Daily Card Archive ({archivedDailyDraws.length})
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={profileTab === 'journaling'}
          onClick={() => setProfileTab('journaling')}
          className={`px-4 py-2 rounded-xl text-xs font-mono flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
            profileTab === 'journaling'
              ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 font-semibold'
              : 'text-stone-700 dark:text-stone-300 hover:text-amber-900 dark:hover:text-amber-100 hover:bg-[#f4efe4] dark:hover:bg-stone-800'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>
            Journaling
            {todaysCards.length > 0 ? ` (${todaysCards.length} today)` : ''}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={profileTab === 'orders'}
          onClick={() => setProfileTab('orders')}
          className={`px-4 py-2 rounded-xl text-xs font-mono flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
            profileTab === 'orders'
              ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 font-semibold'
              : 'text-stone-700 dark:text-stone-300 hover:text-amber-900 dark:hover:text-amber-100 hover:bg-[#f4efe4] dark:hover:bg-stone-800'
          }`}
        >
          <Receipt className="w-3.5 h-3.5" />
          <span>
            Orders & Receipts ({orders.length + appointments.length})
          </span>
        </button>
      </div>

      {profileTab === 'daily-archive' ? (
        <DailyCardMonthlyArchive
          dailyDraws={archivedDailyDraws}
          affirmationsByDate={archivedAffirmationsByDate}
          readingHistory={readingHistory}
          uiTheme={uiTheme}
          onUpdateDailyMood={onUpdateDailyMood}
          onOpenReadingInHistory={handleJumpToReadingFromCalendar}
          onNavigateOverview={() => onNavigateTab('overview')}
        />
      ) : profileTab === 'journaling' ? (
        <DailyJournalingTab
          readingHistory={readingHistory}
          dailyDraw={dailyDraw}
          dailyCard={dailyCard}
          journalEntries={journalEntries}
          onSaveJournalEntry={onSaveJournalEntry}
          onDeleteJournalEntry={onDeleteJournalEntry}
          onNavigateTab={onNavigateTab}
        />
      ) : profileTab === 'orders' ? (
        <section className="space-y-8">
          {/* Deck Orders & Payment Receipts */}
          <div className="rounded-3xl bg-white/95 dark:bg-stone-900/75 border border-amber-800/15 dark:border-amber-500/20 p-6 sm:p-8 space-y-5 shadow-sm dark:shadow-none">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-mono text-amber-700 dark:text-amber-400 uppercase tracking-widest">
                  <ShoppingBag className="w-3.5 h-3.5" />
                  <span>Physical Deck Orders</span>
                </div>
                <h2 className="font-serif text-2xl font-normal text-stone-900 dark:text-amber-100">
                  Deck Purchases & Digital Receipts
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('overview')}
                className="px-4 py-2 rounded-full bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/25 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs font-mono hover:bg-amber-100/70 dark:hover:bg-stone-800 whitespace-nowrap shrink-0"
              >
                Shop Tarot Decks
              </button>
            </div>

            {orders.length === 0 ? (
              <div className="p-8 rounded-2xl bg-[#f4efe4]/60 dark:bg-stone-950/60 border border-amber-800/15 dark:border-amber-500/20 text-center space-y-2">
                <p className="font-serif text-lg text-stone-900 dark:text-amber-100">No Deck Orders Yet</p>
                <p className="text-xs text-stone-600 dark:text-stone-400 font-light">
                  Your confirmed tarot deck orders and verified payment receipts will appear here.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {orders.map((ord) => (
                  <article
                    key={ord.id}
                    className="p-5 rounded-2xl bg-[#f4efe4]/80 dark:bg-stone-950/80 border border-amber-800/15 dark:border-amber-500/20 space-y-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                      <span className="text-amber-800 dark:text-amber-300 font-semibold">{ord.orderNumber}</span>
                      <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                        Paid ${ord.total}.00 USD · {ord.status}
                      </span>
                    </div>

                    <div className="space-y-1">
                      {ord.items.map((item) => (
                        <div key={item.editionId} className="flex justify-between text-stone-800 dark:text-stone-200">
                          <span>{item.quantity}x {item.name}</span>
                          <span className="font-mono tabular-nums">${item.lineTotal}.00</span>
                        </div>
                      ))}
                      <div className="flex justify-between text-stone-600 dark:text-stone-400 font-mono text-[11px]">
                        <span>Shipping</span>
                        <span>{ord.shipping === 0 ? 'FREE' : `$${ord.shipping}.00`}</span>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-amber-800/10 dark:border-amber-500/15 space-y-1 text-[11px] font-mono text-stone-600 dark:text-stone-400">
                      <p className="flex items-center gap-1.5">
                        <Receipt className="w-3 h-3 text-amber-700 dark:text-amber-400 shrink-0" />
                        <span>Ref: {ord.paymentReference} · {ord.paymentMethod}</span>
                      </p>
                      <p className="flex items-start gap-1.5">
                        <MapPin className="w-3 h-3 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                        <span>
                          {ord.customerName} — {ord.shippingAddress.street}, {ord.shippingAddress.city}
                          {ord.shippingAddress.state ? `, ${ord.shippingAddress.state}` : ''} {ord.shippingAddress.postalCode}, {ord.shippingAddress.country}
                        </span>
                      </p>
                      <p className="text-stone-500 dark:text-stone-500">
                        Paid on {formatTimestamp(ord.paidAt)}
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>

          {/* 1-on-1 Session Payment Receipts */}
          <div className="rounded-3xl bg-white/95 dark:bg-stone-900/75 border border-amber-800/15 dark:border-amber-500/20 p-6 sm:p-8 space-y-5 shadow-sm dark:shadow-none">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-mono text-amber-700 dark:text-amber-400 uppercase tracking-widest">
                  <Calendar className="w-3.5 h-3.5" />
                  <span>1-on-1 Consultation Receipts</span>
                </div>
                <h2 className="font-serif text-2xl font-normal text-stone-900 dark:text-amber-100">
                  Paid Reading Reservations
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('appointment')}
                className="px-4 py-2 rounded-full bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/25 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs font-mono hover:bg-amber-100/70 dark:hover:bg-stone-800 whitespace-nowrap shrink-0"
              >
                Book 1-on-1 Reading
              </button>
            </div>

            {appointments.length === 0 ? (
              <div className="p-8 rounded-2xl bg-[#f4efe4]/60 dark:bg-stone-950/60 border border-amber-800/15 dark:border-amber-500/20 text-center space-y-2">
                <p className="font-serif text-lg text-stone-900 dark:text-amber-100">No Paid Sessions Recorded</p>
                <p className="text-xs text-stone-600 dark:text-stone-400 font-light">
                  Booked 1-on-1 live readings and their payment receipts will appear here.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {appointments.map((apt) => (
                  <article
                    key={apt.id}
                    className="p-5 rounded-2xl bg-[#f4efe4]/80 dark:bg-stone-950/80 border border-amber-800/15 dark:border-amber-500/20 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                      <span className="text-amber-800 dark:text-amber-300 tabular-nums">
                        {apt.date} · {apt.timeSlot}
                      </span>
                      <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                        {apt.paymentStatus === 'paid' ? `Paid $${apt.paymentAmount ?? apt.price}.00` : apt.status}
                      </span>
                    </div>
                    <h3 className="font-serif text-base text-stone-900 dark:text-amber-100">{apt.serviceName}</h3>
                    <p className="text-stone-700 dark:text-stone-300 font-light">
                      {apt.customerName} ({apt.customerEmail})
                    </p>
                    {apt.paymentReference && (
                      <p className="text-[11px] font-mono text-stone-600 dark:text-stone-400">
                        Ref: {apt.paymentReference} · {apt.paymentMethod || 'Online Payment'}
                      </p>
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>
      ) : (
        <>
      {/* Account Security & Real-Time Password Management */}
      {user?.isLoggedIn && (
        <section
          aria-labelledby="password-security-heading"
          className="rounded-3xl bg-white/95 dark:bg-stone-900/75 border border-amber-800/15 dark:border-amber-500/20 p-6 sm:p-8 space-y-5 shadow-sm dark:shadow-none"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-mono text-amber-700 dark:text-amber-400 uppercase tracking-widest">
                <Lock className="w-3.5 h-3.5" />
                <span>Account Security</span>
              </div>
              <h2 id="password-security-heading" className="font-serif text-2xl font-normal text-stone-900 dark:text-amber-100">
                Real-Time Password Management
              </h2>
              <p className="text-xs text-stone-600 dark:text-stone-300 font-light">
                {user.authProvider === 'instagram'
                  ? 'Signed in with Instagram OAuth. Password changes for Instagram accounts are managed directly in Instagram settings.'
                  : user.hasPasswordProvider
                  ? 'Update your account password immediately in real time.'
                  : 'Set a password for your account in real time so you can also sign in with your email and password.'}
              </p>
            </div>

            {user.authProvider !== 'instagram' && user.email && (
              <button
                type="button"
                onClick={() => void handleSendPasswordResetClick()}
                disabled={isUpdatingPassword}
                className="px-4 py-2 rounded-full bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-xs font-mono text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-stone-800 flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <Mail className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                <span>Send Reset Email</span>
              </button>
            )}
          </div>

          {user.authProvider !== 'instagram' && (
            <form onSubmit={handlePasswordChangeSubmit} className="space-y-4">
              <div className={`grid grid-cols-1 ${user.hasPasswordProvider ? 'md:grid-cols-3' : 'md:grid-cols-2'} gap-4`}>
                {user.hasPasswordProvider && (
                  <div>
                    <label className="block text-[10px] font-mono text-stone-600 dark:text-stone-400 uppercase mb-1">
                      Current Password
                    </label>
                    <input
                      type="password"
                      required
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Enter current password"
                      className="w-full px-4 py-2.5 rounded-xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-xs text-stone-900 dark:text-amber-100 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-[10px] font-mono text-stone-600 dark:text-stone-400 uppercase mb-1">
                    New Password (min 8 chars)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new password"
                    className="w-full px-4 py-2.5 rounded-xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-xs text-stone-900 dark:text-amber-100 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-mono text-stone-600 dark:text-stone-400 uppercase mb-1">
                    Confirm New Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    className="w-full px-4 py-2.5 rounded-xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-xs text-stone-900 dark:text-amber-100 focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              {passwordStatus && (
                <div
                  className={`p-3 rounded-xl border text-xs font-mono flex items-center gap-2 ${
                    passwordStatus.type === 'success'
                      ? 'bg-emerald-50 dark:bg-emerald-950/70 border-emerald-600/30 text-emerald-900 dark:text-emerald-200'
                      : 'bg-rose-50 dark:bg-rose-950/80 border-rose-500/30 text-rose-900 dark:text-rose-200'
                  }`}
                >
                  {passwordStatus.type === 'success' ? (
                    <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                  )}
                  <span>{passwordStatus.text}</span>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={isUpdatingPassword}
                  className="px-6 py-2.5 rounded-full bg-gradient-to-r from-amber-600 via-amber-500 to-amber-600 dark:from-amber-500 dark:via-amber-400 dark:to-amber-500 text-white dark:text-stone-950 font-medium text-xs tracking-wider uppercase hover:brightness-110 flex items-center gap-2 disabled:opacity-50"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>
                    {isUpdatingPassword
                      ? 'Updating Password...'
                      : user.hasPasswordProvider
                      ? 'Change Password Now'
                      : 'Set Password in Real Time'}
                  </span>
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* D3 Reading Frequency Over Time & Tarot Suit Distribution Dashboard */}
      <ReadingAnalyticsDashboard
        readingHistory={readingHistory}
        uiTheme={uiTheme}
        selectedSuitFilter={selectedSuitFilter}
        onSelectSuitFilter={setSelectedSuitFilter}
        onNavigateReading={() => onNavigateTab('reading')}
      />

      {/* D3 Mood Distribution Visualization */}
      <MoodDistributionChart
        readingHistory={readingHistory}
        uiTheme={uiTheme}
        selectedMoodFilter={selectedMoodFilter}
        onSelectMoodFilter={setSelectedMoodFilter}
        onNavigateReading={() => onNavigateTab('reading')}
      />

      {/* Recharts Reading Frequency vs. Emotional Moods Arc Over Time */}
      <EmotionalArcChart
        readingHistory={readingHistory}
        uiTheme={uiTheme}
        selectedMoodFilter={selectedMoodFilter}
        onSelectMoodFilter={setSelectedMoodFilter}
        onNavigateReading={() => onNavigateTab('reading')}
      />

      {/* Theme Settings Section */}
      <section aria-labelledby="theme-settings-heading" className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-mono text-amber-700 dark:text-amber-400 uppercase tracking-widest">
              <Palette className="w-3.5 h-3.5" />
              <span>Appearance & Deck Customization</span>
            </div>
            <h2 id="theme-settings-heading" className="font-serif text-3xl font-normal text-stone-900 dark:text-amber-100">
              Theme Settings
            </h2>
            <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-300 font-light">
              Switch between Stone dark mode and Celestial light mode, and choose your preferred card back pattern.
            </p>
          </div>
        </div>

        {/* Display Theme Mode Selector */}
        <div className="rounded-2xl bg-white/95 dark:bg-stone-900/75 border border-amber-800/15 dark:border-amber-500/20 p-5 sm:p-6 space-y-4 shadow-sm dark:shadow-none">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="font-serif text-xl font-medium text-stone-900 dark:text-amber-100">
                Interface Atmosphere
              </h3>
              <p className="text-xs text-stone-600 dark:text-stone-400 font-light">
                {user?.isLoggedIn
                  ? 'Your interface preference is automatically synced to your Firestore profile.'
                  : 'Sign in with Google to sync your interface preference across devices.'}
              </p>
            </div>
            <span className="text-[11px] font-mono uppercase tracking-wider text-amber-800 dark:text-amber-300">
              Active: {uiTheme === 'stone' ? 'Stone (Dark)' : 'Celestial (Light)'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => onSelectUiTheme('stone')}
              aria-pressed={uiTheme === 'stone'}
              className={`rounded-2xl p-4 text-left transition-all border flex items-center justify-between gap-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                uiTheme === 'stone'
                  ? 'bg-stone-900 text-amber-50 border-amber-400 shadow-md'
                  : 'bg-[#f4efe4] dark:bg-stone-950 text-stone-800 dark:text-stone-300 border-amber-800/20 dark:border-amber-500/20 hover:border-amber-600/50 dark:hover:border-amber-400/50'
              }`}
            >
              <div className="flex items-center gap-3.5">
                <div
                  className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border ${
                    uiTheme === 'stone'
                      ? 'bg-amber-500/15 border-amber-400/50 text-amber-300'
                      : 'bg-stone-900 border-amber-500/25 text-amber-300'
                  }`}
                >
                  <Moon className="w-5 h-5" />
                </div>
                <div>
                  <span className="block font-serif text-lg font-medium">Stone Dark Mode</span>
                  <span
                    className={`block text-xs font-light ${
                      uiTheme === 'stone' ? 'text-stone-300' : 'text-stone-600 dark:text-stone-400'
                    }`}
                  >
                    Obsidian sanctuary with candlelit gold accents
                  </span>
                </div>
              </div>
              {uiTheme === 'stone' && (
                <span className="px-2.5 py-1 rounded-full bg-amber-500 text-stone-950 font-mono text-[11px] font-semibold flex items-center gap-1 shrink-0">
                  <Check className="w-3 h-3" />
                  <span>Active</span>
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onSelectUiTheme('celestial')}
              aria-pressed={uiTheme === 'celestial'}
              className={`rounded-2xl p-4 text-left transition-all border flex items-center justify-between gap-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                uiTheme === 'celestial'
                  ? 'bg-white text-stone-900 border-amber-600 shadow-md ring-1 ring-amber-500/30'
                  : 'bg-[#f4efe4] dark:bg-stone-950 text-stone-800 dark:text-stone-300 border-amber-800/20 dark:border-amber-500/20 hover:border-amber-600/50 dark:hover:border-amber-400/50'
              }`}
            >
              <div className="flex items-center gap-3.5">
                <div
                  className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border ${
                    uiTheme === 'celestial'
                      ? 'bg-amber-500/15 border-amber-600/40 text-amber-700'
                      : 'bg-[#faf7f0] border-amber-700/30 text-amber-700'
                  }`}
                >
                  <Sun className="w-5 h-5" />
                </div>
                <div>
                  <span className="block font-serif text-lg font-medium">Celestial Light Mode</span>
                  <span
                    className={`block text-xs font-light ${
                      uiTheme === 'celestial' ? 'text-stone-600' : 'text-stone-600 dark:text-stone-400'
                    }`}
                  >
                    Sunlit parchment ivory with burnished bronze ink
                  </span>
                </div>
              </div>
              {uiTheme === 'celestial' && (
                <span className="px-2.5 py-1 rounded-full bg-amber-600 text-white font-mono text-[11px] font-semibold flex items-center gap-1 shrink-0">
                  <Check className="w-3 h-3" />
                  <span>Active</span>
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Card Back Patterns */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {CARD_BACK_THEMES.map((theme) => {
            const isSelected = selectedThemeId === theme.id;
            return (
              <button
                type="button"
                key={theme.id}
                onClick={() => onSelectTheme(theme.id)}
                aria-pressed={isSelected}
                className={`group rounded-2xl p-4 text-left transition-all flex flex-col justify-between space-y-4 border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                  isSelected
                    ? 'bg-white dark:bg-stone-900 border-amber-600 dark:border-amber-400 shadow-lg shadow-amber-900/10 dark:shadow-amber-500/10'
                    : 'bg-white/80 dark:bg-stone-900/65 border-amber-800/15 dark:border-amber-500/20 hover:border-amber-700/50 dark:hover:border-amber-400/60 hover:-translate-y-0.5'
                }`}
              >
                <div className="space-y-3 w-full">
                  <div className="relative aspect-[3/4] w-full rounded-xl overflow-hidden border border-amber-800/20 dark:border-amber-500/30 bg-stone-950">
                    <img
                      src={theme.image}
                      alt={`${theme.name} card back pattern`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  </div>

                  <div className="space-y-1">
                    <span className="text-[11px] font-mono text-amber-700 dark:text-amber-400/90 block">
                      {theme.subtitle}
                    </span>
                    <h3 className="font-serif text-lg font-medium text-stone-900 dark:text-amber-100">
                      {theme.name}
                    </h3>
                    <p className="text-xs text-stone-600 dark:text-stone-300 font-light leading-relaxed">
                      {theme.description}
                    </p>
                  </div>
                </div>

                <div
                  className={`w-full py-2 px-3 rounded-lg text-xs font-mono flex items-center justify-center gap-1.5 border ${
                    isSelected
                      ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 border-amber-700 dark:border-amber-400 font-semibold'
                      : 'bg-[#f4efe4] dark:bg-stone-950 text-amber-900 dark:text-amber-200 border-amber-800/20 dark:border-amber-500/20 group-hover:border-amber-700/50 dark:group-hover:border-amber-400/50'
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
            <div className="flex items-center gap-2 text-xs font-mono text-amber-700 dark:text-amber-400 uppercase tracking-widest">
              <History className="w-3.5 h-3.5" />
              <span>Chronological Journal</span>
            </div>
            <h2 id="reading-history-heading" className="font-serif text-3xl font-normal text-stone-900 dark:text-amber-100">
              Reading History
            </h2>
            <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-300 font-light">
              A complete chronological log of your drawn spreads, intentions, and daily guidance cards.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleFetchInsights(false)}
              disabled={readingHistory.length === 0 || isLoadingInsights}
              aria-expanded={showInsightsPanel}
              title={
                readingHistory.length === 0
                  ? 'Save at least one reading to unlock Gemini journey insights'
                  : 'Analyze patterns across all saved readings with Gemini'
              }
              className={`px-4 py-2 rounded-full font-mono text-xs flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 border disabled:opacity-45 disabled:cursor-not-allowed ${
                showInsightsPanel
                  ? 'bg-amber-600/15 dark:bg-amber-500/20 border-amber-700/40 dark:border-amber-400 text-amber-900 dark:text-amber-200'
                  : 'bg-[#f4efe4] dark:bg-stone-950 border-amber-800/25 dark:border-amber-500/35 text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-stone-800'
              }`}
            >
              {isLoadingInsights ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-700 dark:text-amber-400" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
              )}
              <span>{showInsightsPanel ? 'Hide Insights' : 'View Insights'}</span>
            </button>

            <div className="relative" ref={pdfMenuRef}>
              <button
                type="button"
                disabled={readingHistory.length === 0}
                onClick={() => {
                  if (
                    hasActiveHistoryFilters &&
                    filteredReadings.length > 0 &&
                    filteredReadings.length < readingHistory.length
                  ) {
                    setShowPdfMenu((prev) => !prev);
                  } else {
                    handleExportPdf('all');
                  }
                }}
                aria-expanded={showPdfMenu}
                title={
                  readingHistory.length === 0
                    ? 'Save at least one reading to export a PDF summary'
                    : 'Export your reading history summary as a printable PDF'
                }
                className="px-4 py-2 rounded-full font-mono text-xs flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 border bg-[#f4efe4] dark:bg-stone-950 border-amber-800/25 dark:border-amber-500/35 text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-stone-800 disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
              >
                <FileDown className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                <span>Export PDF</span>
              </button>

              {showPdfMenu && (
                <div
                  role="menu"
                  aria-label="PDF export scope"
                  className="absolute right-0 top-full mt-2 z-30 w-60 rounded-2xl bg-white dark:bg-stone-900 border border-amber-800/25 dark:border-amber-500/35 shadow-2xl p-2 space-y-1"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportPdf('filtered')}
                    className="w-full text-left px-3 py-2 rounded-xl text-xs font-mono text-amber-900 dark:text-amber-200 hover:bg-[#f4efe4] dark:hover:bg-stone-800 flex items-center justify-between gap-2"
                  >
                    <span>Export Filtered View</span>
                    <span className="tabular-nums text-amber-700 dark:text-amber-400">
                      ({filteredReadings.length})
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportPdf('all')}
                    className="w-full text-left px-3 py-2 rounded-xl text-xs font-mono text-stone-800 dark:text-stone-200 hover:bg-[#f4efe4] dark:hover:bg-stone-800 flex items-center justify-between gap-2"
                  >
                    <span>Export All Readings</span>
                    <span className="tabular-nums text-stone-500 dark:text-stone-400">
                      ({readingHistory.length})
                    </span>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => onNavigateTab('reading')}
              className="px-4 py-2 rounded-full bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 font-medium text-xs uppercase tracking-wider hover:brightness-110 transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>New Reading</span>
            </button>

            {readingHistory.length > 0 && !confirmClear && (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="px-4 py-2 rounded-full bg-white dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/20 text-stone-700 dark:text-stone-300 hover:text-rose-700 dark:hover:text-rose-300 hover:border-rose-500/30 font-mono text-xs transition-colors whitespace-nowrap shrink-0"
              >
                Clear Log
              </button>
            )}

            {confirmClear && (
              <div className="flex items-center gap-2 bg-rose-50 dark:bg-stone-900 border border-rose-500/40 rounded-full px-3 py-1">
                <span className="text-[11px] font-mono text-rose-700 dark:text-rose-300">Clear all?</span>
                <button
                  type="button"
                  onClick={() => {
                    onClearHistory();
                    setConfirmClear(false);
                  }}
                  className="text-[11px] font-mono font-semibold text-rose-800 dark:text-rose-200 hover:underline px-1.5"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="text-[11px] font-mono text-stone-600 dark:text-stone-400 hover:text-amber-800 dark:hover:text-amber-200 px-1.5"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>

        {pdfExportNotice && (
          <div className="px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-700/25 dark:border-emerald-500/30 text-xs font-mono text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>{pdfExportNotice}</span>
            </span>
            <button
              type="button"
              onClick={() => setPdfExportNotice(null)}
              aria-label="Dismiss PDF export confirmation"
              className="text-emerald-700 dark:text-emerald-300 hover:opacity-80"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Gemini Spiritual Journey Insights Panel */}
        {showInsightsPanel && (
          <div
            role="region"
            aria-label="Spiritual Journey Insights"
            className="rounded-3xl bg-white/95 dark:bg-stone-900/90 border border-amber-700/30 dark:border-amber-500/35 p-6 sm:p-8 space-y-6 shadow-xl shadow-stone-900/5 dark:shadow-none animate-fadeIn"
          >
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-amber-800/15 dark:border-amber-500/20">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-amber-700 dark:text-amber-400">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Gemini Spiritual Journey Analysis</span>
                </div>
                <h3 className="font-serif text-2xl sm:text-3xl font-normal text-stone-900 dark:text-amber-100">
                  Your Tarot Patterns Over Time
                </h3>
                {insightsData && (
                  <p className="text-xs font-mono text-stone-600 dark:text-stone-400">
                    Synthesized across {insightsData.analyzedCount}{' '}
                    {insightsData.analyzedCount === 1 ? 'saved reading' : 'saved readings'} ·{' '}
                    {insightsData.dateRangeLabel}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {insightsData && !isLoadingInsights && (
                  <>
                    <button
                      type="button"
                      onClick={handleCopyInsights}
                      className="px-3.5 py-1.5 rounded-full bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 text-xs font-mono text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-stone-800 flex items-center gap-1.5"
                    >
                      {copiedInsights ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                      )}
                      <span>{copiedInsights ? 'Copied!' : 'Copy Summary'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleFetchInsights(true)}
                      className="px-3.5 py-1.5 rounded-full bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 text-xs font-mono text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-stone-800 flex items-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                      <span>Refresh</span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setShowInsightsPanel(false)}
                  aria-label="Close insights panel"
                  className="p-2 rounded-full bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/20 text-stone-600 dark:text-stone-400 hover:text-amber-900 dark:hover:text-amber-200"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {isLoadingInsights ? (
              <div className="py-10 text-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-amber-500/15 border border-amber-700/30 dark:border-amber-500/35 flex items-center justify-center mx-auto">
                  <RefreshCw className="w-5 h-5 text-amber-700 dark:text-amber-300 animate-spin" />
                </div>
                <p className="font-serif text-lg text-stone-900 dark:text-amber-100">
                  Tracing archetypal threads across {readingHistory.length}{' '}
                  {readingHistory.length === 1 ? 'reading' : 'readings'}...
                </p>
                <p className="text-xs font-mono text-stone-600 dark:text-stone-400">
                  Analyzing recurring cards, elemental shifts, moods, and spiritual milestones with Gemini.
                </p>
              </div>
            ) : insightsError ? (
              <div className="p-5 rounded-2xl bg-rose-50 dark:bg-rose-950/70 border border-rose-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <span className="block font-mono text-xs font-semibold text-rose-900 dark:text-rose-200">
                      Unable to Generate Journey Insights
                    </span>
                    <p className="text-xs text-rose-800 dark:text-rose-200/90 font-light">
                      {insightsError}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleFetchInsights(true)}
                  className="px-4 py-2 rounded-full bg-rose-700 dark:bg-rose-500 text-white dark:text-stone-950 font-mono text-xs font-semibold hover:brightness-110 shrink-0"
                >
                  Retry Analysis
                </button>
              </div>
            ) : insightsData ? (
              <div className="space-y-6">
                {/* Deterministic Pattern Metrics Strip */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="p-3.5 rounded-2xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/15 dark:border-amber-500/20">
                    <span className="block text-[11px] font-mono uppercase tracking-wider text-stone-600 dark:text-stone-400">
                      Most Drawn Card
                    </span>
                    <span className="mt-1 block font-serif text-base font-medium text-stone-900 dark:text-amber-100 truncate">
                      {insightsData.topCards[0]
                        ? `${insightsData.topCards[0].name} (${insightsData.topCards[0].count}×)`
                        : 'Diverse Draws'}
                    </span>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/15 dark:border-amber-500/20">
                    <span className="block text-[11px] font-mono uppercase tracking-wider text-stone-600 dark:text-stone-400">
                      Dominant Energy
                    </span>
                    <span className="mt-1 block font-serif text-base font-medium text-stone-900 dark:text-amber-100">
                      {insightsData.dominantElement}
                    </span>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/15 dark:border-amber-500/20">
                    <span className="block text-[11px] font-mono uppercase tracking-wider text-stone-600 dark:text-stone-400">
                      Orientation Balance
                    </span>
                    <span className="mt-1 block font-serif text-base font-medium text-stone-900 dark:text-amber-100 tabular-nums">
                      {insightsData.uprightPercentage}% Upright
                    </span>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/15 dark:border-amber-500/20">
                    <span className="block text-[11px] font-mono uppercase tracking-wider text-stone-600 dark:text-stone-400">
                      Frequent State of Mind
                    </span>
                    <span className="mt-1 block font-serif text-base font-medium text-stone-900 dark:text-amber-100 truncate">
                      {insightsData.topMood || 'Open Reflection'}
                    </span>
                  </div>
                </div>

                {/* Spiritual Journey Narrative */}
                <div className="space-y-2.5">
                  <span className="text-xs font-mono uppercase tracking-widest text-amber-800 dark:text-amber-300 block">
                    Spiritual Journey Over Time
                  </span>
                  <div className="text-sm sm:text-[15px] text-stone-800 dark:text-stone-200 font-light leading-relaxed whitespace-pre-line max-w-4xl">
                    {insightsData.journeySummary}
                  </div>
                </div>

                {/* Recurring Archetypes & Patterns */}
                {insightsData.recurringMotifs.length > 0 && (
                  <div className="space-y-3">
                    <span className="text-xs font-mono uppercase tracking-widest text-amber-800 dark:text-amber-300 block">
                      Recurring Patterns & Archetypes
                    </span>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      {insightsData.recurringMotifs.map((item, idx) => (
                        <div
                          key={idx}
                          className="p-4 rounded-2xl bg-[#f4efe4]/80 dark:bg-stone-950/75 border border-amber-800/15 dark:border-amber-500/20 space-y-1.5"
                        >
                          <h4 className="font-serif text-base font-medium text-stone-900 dark:text-amber-100">
                            {item.motif}
                          </h4>
                          <p className="text-xs text-stone-700 dark:text-stone-300 font-light leading-relaxed">
                            {item.detail}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Emotional Arc + Next Chapter Guidance */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-amber-800/15 dark:border-amber-500/15">
                  <div className="p-4 sm:p-5 rounded-2xl bg-[#f4efe4]/70 dark:bg-stone-950/60 border border-amber-800/15 dark:border-amber-500/20 space-y-1.5">
                    <span className="text-xs font-mono uppercase tracking-widest text-amber-800 dark:text-amber-300 block">
                      Emotional & Intention Arc
                    </span>
                    <p className="text-sm text-stone-800 dark:text-stone-200 font-light leading-relaxed">
                      {insightsData.emotionalArc}
                    </p>
                  </div>

                  <div className="p-4 sm:p-5 rounded-2xl bg-amber-500/10 border border-amber-700/25 dark:border-amber-500/30 space-y-1.5">
                    <span className="text-xs font-mono uppercase tracking-widest text-amber-800 dark:text-amber-300 block">
                      Ankita Swami's Next-Chapter Guidance
                    </span>
                    <p className="font-serif text-base italic text-stone-900 dark:text-amber-100 leading-relaxed">
                      "{insightsData.nextChapterGuidance}"
                    </p>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        )}

        {/* Interactive Monthly Reading Calendar */}
        <ReadingCalendar
          readingHistory={readingHistory}
          selectedDateKey={selectedDateFilter}
          onSelectDateKey={handleSelectCalendarDate}
          onJumpToReading={handleJumpToReadingFromCalendar}
          onNavigateReading={() => onNavigateTab('reading')}
        />

        {/* Filter & Chronological Sort Controls */}
        <div className="flex flex-col xl:flex-row gap-3 justify-between items-stretch xl:items-center bg-white/95 dark:bg-stone-900/75 p-4 rounded-2xl border border-amber-800/15 dark:border-amber-500/20 shadow-sm dark:shadow-none">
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
                    ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 font-semibold'
                    : 'text-stone-700 dark:text-stone-300 hover:text-amber-900 dark:hover:text-amber-100 hover:bg-[#f4efe4] dark:hover:bg-stone-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5">
            <div className="relative flex-1 sm:w-56">
              <Search className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search card, intention, or #tag..."
                className="w-full pl-9 pr-8 py-2 rounded-xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 text-xs text-stone-900 dark:text-amber-100 placeholder-stone-500 focus:outline-none focus:border-amber-600 dark:focus:border-amber-400"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-500 dark:text-stone-400 hover:text-amber-800 dark:hover:text-amber-200"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Emotional Tag (Mood) Filter Dropdown */}
            <div className="relative sm:min-w-[195px]">
              <Heart className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                aria-label="Filter readings by emotional mood"
                value={selectedMoodFilter ?? ''}
                onChange={(e) => setSelectedMoodFilter(e.target.value || null)}
                className="w-full appearance-none pl-9 pr-9 py-2 rounded-xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 text-xs font-mono text-amber-900 dark:text-amber-200 hover:bg-amber-100/60 dark:hover:bg-stone-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus:border-amber-600 dark:focus:border-amber-400 tabular-nums cursor-pointer"
              >
                <option value="">All Moods ({readingHistory.length})</option>
                {availableMoods.length > 0
                  ? availableMoods.map(({ mood, count }) => (
                      <option key={mood} value={mood}>
                        {mood} ({count})
                      </option>
                    ))
                  : READING_MOODS.map((mood) => (
                      <option key={mood} value={mood} disabled>
                        {mood} (0)
                      </option>
                    ))}
                {untaggedMoodCount > 0 && (
                  <option value="__no_mood__">No Mood Assigned ({untaggedMoodCount})</option>
                )}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {/* Sort Order Dropdown (Date & Emotional Tag) */}
            <div className="relative sm:min-w-[165px]">
              <ArrowUpDown className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                aria-label="Sort reading history"
                value={sortOrder}
                onChange={(e) =>
                  setSortOrder(e.target.value as 'newest' | 'oldest' | 'mood-asc' | 'mood-desc')
                }
                className="w-full appearance-none pl-9 pr-9 py-2 rounded-xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 text-xs font-mono text-amber-900 dark:text-amber-200 hover:bg-amber-100/60 dark:hover:bg-stone-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus:border-amber-600 dark:focus:border-amber-400 cursor-pointer"
              >
                <option value="newest">Newest First</option>
                <option value="oldest">Oldest First</option>
                <option value="mood-asc">Mood (A–Z)</option>
                <option value="mood-desc">Mood (Z–A)</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>
        </div>

        {/* Tag Filter Bar */}
        {availableTags.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 px-4 py-3 rounded-2xl bg-white/80 dark:bg-stone-900/55 border border-amber-800/15 dark:border-amber-500/20">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-stone-600 dark:text-stone-400 mr-1">
              <Tag className="w-3 h-3 text-amber-700 dark:text-amber-400" />
              <span>Filter by Tag:</span>
            </span>

            <button
              type="button"
              onClick={() => setSelectedTagFilter(null)}
              aria-pressed={selectedTagFilter === null}
              className={`px-2.5 py-1 rounded-lg text-xs font-mono transition-colors whitespace-nowrap shrink-0 ${
                selectedTagFilter === null
                  ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 font-semibold'
                  : 'text-stone-700 dark:text-stone-300 hover:bg-[#f4efe4] dark:hover:bg-stone-800'
              }`}
            >
              All Tags
            </button>

            {availableTags.map(({ tag, count }) => {
              const isSelected = selectedTagFilter === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setSelectedTagFilter(isSelected ? null : tag)}
                  aria-pressed={isSelected}
                  className={`px-2.5 py-1 rounded-lg text-xs font-mono border transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                    isSelected
                      ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 border-amber-700 dark:border-amber-400 font-semibold'
                      : 'bg-[#f4efe4] dark:bg-stone-950 border-amber-800/15 dark:border-amber-500/20 text-amber-900 dark:text-amber-200 hover:border-amber-600 dark:hover:border-amber-400'
                  }`}
                >
                  {formatTagLabel(tag)} · {count}
                </button>
              );
            })}
          </div>
        )}

        {(selectedMoodFilter || selectedTagFilter || selectedSuitFilter || selectedDateFilter) && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-amber-500/10 border border-amber-700/25 dark:border-amber-500/30 text-xs font-mono text-amber-900 dark:text-amber-200">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>
                Filtered ({filteredReadings.length}{' '}
                {filteredReadings.length === 1 ? 'entry' : 'entries'}):
              </span>
              {selectedDateFilter && (
                <span>
                  Date <strong>{formatReadableDate(selectedDateFilter)}</strong>
                </span>
              )}
              {selectedMoodFilter && (
                <>
                  {selectedDateFilter && (
                    <span aria-hidden="true" className="text-stone-400 dark:text-stone-600">·</span>
                  )}
                  <span>
                    Mood{' '}
                    <strong>
                      {selectedMoodFilter === '__no_mood__' ? 'No Mood Assigned' : selectedMoodFilter}
                    </strong>
                  </span>
                </>
              )}
              {selectedSuitFilter && (
                <>
                  {(selectedDateFilter || selectedMoodFilter) && (
                    <span aria-hidden="true" className="text-stone-400 dark:text-stone-600">·</span>
                  )}
                  <span>
                    Suit <strong className="capitalize">{selectedSuitFilter === 'major' ? 'Major Arcana' : selectedSuitFilter}</strong>
                  </span>
                </>
              )}
              {selectedTagFilter && (
                <>
                  {(selectedDateFilter || selectedMoodFilter || selectedSuitFilter) && (
                    <span aria-hidden="true" className="text-stone-400 dark:text-stone-600">·</span>
                  )}
                  <span>
                    Tag <strong>{formatTagLabel(selectedTagFilter)}</strong>
                  </span>
                </>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {selectedDateFilter && (
                <button
                  type="button"
                  onClick={() => setSelectedDateFilter(null)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/80 dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/25 hover:bg-[#f4efe4] dark:hover:bg-stone-800"
                >
                  <X className="w-3 h-3" />
                  <span>Clear Date</span>
                </button>
              )}
              {selectedMoodFilter && (
                <button
                  type="button"
                  onClick={() => setSelectedMoodFilter(null)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/80 dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/25 hover:bg-[#f4efe4] dark:hover:bg-stone-800"
                >
                  <X className="w-3 h-3" />
                  <span>Clear Mood</span>
                </button>
              )}
              {selectedSuitFilter && (
                <button
                  type="button"
                  onClick={() => setSelectedSuitFilter(null)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/80 dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/25 hover:bg-[#f4efe4] dark:hover:bg-stone-800"
                >
                  <X className="w-3 h-3" />
                  <span>Clear Suit</span>
                </button>
              )}
              {selectedTagFilter && (
                <button
                  type="button"
                  onClick={() => setSelectedTagFilter(null)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/80 dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/25 hover:bg-[#f4efe4] dark:hover:bg-stone-800"
                >
                  <X className="w-3 h-3" />
                  <span>Clear Tag</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Dedicated Audio Player Widget for Past Readings */}
        {readingHistory.length > 0 && (
          <div ref={audioPlayerRef}>
            <ReadingAudioPlayerWidget
              readingHistory={readingHistory}
              audioTracksByEntryId={audioTracksByEntryId}
              activeEntryId={activeAudioEntryId}
              playRequestNonce={audioPlayNonce}
              activePlayingSource={activePlayingSource}
              onPlaybackStarted={handlePlaybackStarted}
              onPlaybackStopped={handlePlaybackStopped}
              onSelectEntryId={(entryId) => setActiveAudioEntryId(entryId)}
              onAudioSynthesized={handleAudioSynthesized}
            />
          </div>
        )}

        {/* Chronological Timeline List */}
        {filteredReadings.length === 0 ? (
          <div className="rounded-3xl bg-white/95 dark:bg-stone-900/60 border border-amber-800/15 dark:border-amber-500/20 p-12 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-amber-500/10 border border-amber-700/25 dark:border-amber-500/30 flex items-center justify-center mx-auto">
              <Sparkles className="w-5 h-5 text-amber-700 dark:text-amber-300" />
            </div>
            <div className="space-y-1 max-w-md mx-auto">
              <h3 className="font-serif text-xl text-stone-900 dark:text-amber-100">
                {readingHistory.length === 0 ? 'No Readings Recorded Yet' : 'No Matching Readings'}
              </h3>
              <p className="text-xs text-stone-600 dark:text-stone-400 font-light leading-relaxed">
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
                    className="px-5 py-2.5 rounded-full bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 font-medium text-xs uppercase tracking-wider hover:brightness-110"
                  >
                    Open Reading Room
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('overview')}
                    className="px-5 py-2.5 rounded-full bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/25 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs uppercase tracking-wider hover:bg-amber-100/70 dark:hover:bg-stone-800"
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
                    setSelectedMoodFilter(null);
                    setSelectedSuitFilter(null);
                    setSelectedTagFilter(null);
                    setSelectedDateFilter(null);
                  }}
                  className="px-5 py-2 rounded-full bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/25 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs font-mono hover:bg-amber-100/70 dark:hover:bg-stone-800"
                >
                  Reset Filters
                </button>
              )}
            </div>
          </div>
        ) : (
          <div ref={historyTimelineRef} className="space-y-4">
            {filteredReadings.map((entry) => {
              const isExpanded = expandedId === entry.id;
              const isEditingTags = editingTagsId === entry.id;
              const entryTags = normalizeReadingTags(entry.tags);
              return (
                <article
                  key={entry.id}
                  id={`reading-entry-${entry.id}`}
                  className="scroll-mt-24 rounded-2xl bg-white/95 dark:bg-stone-900/75 border border-amber-800/15 dark:border-amber-500/20 transition-colors shadow-sm dark:shadow-none"
                >
                  {/* Entry Header Row */}
                  <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono text-amber-700 dark:text-amber-400/90">
                        <span className="inline-flex items-center gap-1.5 tabular-nums">
                          <Calendar className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                          {formatTimestamp(entry.timestamp)}
                        </span>
                        <span aria-hidden="true" className="text-stone-400 dark:text-stone-600">·</span>
                        <span>
                          {entry.drawnCards.length} {entry.drawnCards.length === 1 ? 'Card' : 'Cards'}
                        </span>
                        {entry.mood && (
                          <>
                            <span aria-hidden="true" className="text-stone-400 dark:text-stone-600">·</span>
                            <span className="text-amber-900 dark:text-amber-200">Mood: {entry.mood}</span>
                          </>
                        )}
                        {entry.readingResponse && (
                          <>
                            <span aria-hidden="true" className="text-stone-400 dark:text-stone-600">·</span>
                            <span className="text-emerald-700 dark:text-emerald-400">AI Synthesis Saved</span>
                          </>
                        )}
                      </div>

                      <h3 className="font-serif text-xl font-medium text-stone-900 dark:text-amber-100">
                        {entry.spreadName}
                      </h3>

                      {entry.question && (
                        <p className="text-xs text-stone-700 dark:text-stone-300 font-light italic">
                          Intention: "{entry.question}"
                        </p>
                      )}

                      {/* Inline Drawn Cards Summary */}
                      <p className="text-xs font-mono text-stone-600 dark:text-stone-400 pt-0.5">
                        {entry.drawnCards
                          .map((c) => `${c.cardName}${c.isReversed ? ' (Reversed)' : ''}`)
                          .join(' · ')}
                      </p>

                      {/* Clickable Entry Tags */}
                      {entryTags.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          {entryTags.map((tag) => {
                            const isFilteredByThisTag = selectedTagFilter === tag;
                            return (
                              <button
                                key={tag}
                                type="button"
                                onClick={() =>
                                  setSelectedTagFilter(isFilteredByThisTag ? null : tag)
                                }
                                aria-pressed={isFilteredByThisTag}
                                title={
                                  isFilteredByThisTag
                                    ? `Clear ${formatTagLabel(tag)} filter`
                                    : `Filter history by ${formatTagLabel(tag)}`
                                }
                                className={`px-2 py-0.5 rounded-md text-[11px] font-mono transition-colors border whitespace-nowrap shrink-0 ${
                                  isFilteredByThisTag
                                    ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 border-amber-700 dark:border-amber-400 font-semibold'
                                    : 'bg-[#f4efe4] dark:bg-stone-950 border-amber-800/15 dark:border-amber-500/20 text-amber-800 dark:text-amber-300 hover:border-amber-600 dark:hover:border-amber-400'
                                }`}
                              >
                                {formatTagLabel(tag)}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setEditingTagsId((prev) => (prev === entry.id ? null : entry.id))
                        }
                        aria-expanded={isEditingTags}
                        aria-label={`Manage tags for ${entry.spreadName}`}
                        className={`px-3 py-2 rounded-lg border text-xs font-mono flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                          isEditingTags
                            ? 'bg-amber-600/15 dark:bg-amber-500/20 border-amber-700/40 dark:border-amber-400 text-amber-900 dark:text-amber-200'
                            : 'bg-[#f4efe4] dark:bg-stone-950 border-amber-800/20 dark:border-amber-500/20 text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-stone-800'
                        }`}
                      >
                        <Tag className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                        <span>{entryTags.length > 0 ? `Tags (${entryTags.length})` : 'Add Tags'}</span>
                      </button>

                      <SocialShare
                        entry={entry}
                        verifiedUserId={verifiedUserId}
                        variant="row"
                      />

                      <ReadingAudioDownloadButton
                        entry={entry}
                        variant="row"
                        hasLoadedAudio={Boolean(audioTracksByEntryId[entry.id])}
                        onAudioSynthesized={handleAudioSynthesized}
                        onFocusInPlayer={handleFocusInPlayer}
                      />

                      <button
                        type="button"
                        onClick={() => handleCopyEntry(entry)}
                        aria-label="Copy full reading text to clipboard"
                        className="p-2 rounded-lg bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/20 text-stone-700 dark:text-stone-300 hover:text-amber-900 dark:hover:text-amber-200 transition-colors"
                        title="Copy full reading text"
                      >
                        {copiedId === entry.id ? (
                          <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteReading(entry.id)}
                        aria-label="Remove reading from history"
                        className="p-2 rounded-lg bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/20 text-stone-600 dark:text-stone-400 hover:text-rose-700 dark:hover:text-rose-300 hover:border-rose-500/30 transition-colors"
                        title="Delete entry"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : entry.id)}
                        className="px-3.5 py-2 rounded-lg bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/25 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-stone-800 text-xs font-mono flex items-center gap-1.5 whitespace-nowrap shrink-0"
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

                  {/* Per-Reading Inline Audio Player */}
                  <ReadingEntryAudioPlayer
                    entry={entry}
                    track={audioTracksByEntryId[entry.id]}
                    activePlayingEntryId={activePlayingSource}
                    isBottomEdge={!isEditingTags && !isExpanded}
                    onPlaybackStarted={handlePlaybackStarted}
                    onPlaybackStopped={handlePlaybackStopped}
                    onAudioSynthesized={handleAudioSynthesized}
                  />

                  {/* Inline Tag Editor Panel */}
                  {isEditingTags && (
                    <div
                      className={`px-5 sm:px-6 pb-5 border-t border-amber-800/10 dark:border-amber-500/15 pt-4 bg-[#f4efe4]/45 dark:bg-stone-950/35 ${
                        !isExpanded ? 'rounded-b-2xl' : ''
                      }`}
                    >
                      <ReadingTagsEditor
                        tags={entryTags}
                        onChangeTags={(nextTags) => onUpdateReadingTags(entry.id, nextTags)}
                        compact
                      />
                    </div>
                  )}

                  {/* Expanded Details */}
                  {isExpanded && (
                    <div className="px-5 sm:px-6 pb-6 pt-5 border-t border-amber-800/15 dark:border-amber-500/15 space-y-6 bg-[#f4efe4]/60 dark:bg-stone-950/50 rounded-b-2xl animate-fadeIn">
                      {/* Cards Strip */}
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
                        {entry.drawnCards.map((c, idx) => (
                          <div key={idx} className="space-y-2">
                            <div className="relative aspect-[3/5] rounded-xl overflow-hidden border border-amber-800/20 dark:border-amber-500/30 bg-stone-900">
                              <TarotCardArtwork
                                src={c.image}
                                alt={c.cardName}
                                cardId={c.cardId}
                                cardName={c.cardName}
                                arcana={c.arcana}
                                suit={c.suit}
                                element={c.element}
                                isReversed={c.isReversed}
                              />
                            </div>
                            <div className="space-y-0.5">
                              <span className="block text-[11px] font-mono text-amber-700 dark:text-amber-400/90 truncate">
                                {c.positionTitle}
                              </span>
                              <span className="block font-serif text-sm text-stone-900 dark:text-amber-100 leading-tight">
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

                      {/* Interpretation or AI Synthesis */}
                      {entry.readingResponse ? (
                        <div className="space-y-4 pt-2 border-t border-amber-800/15 dark:border-amber-500/15">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono text-amber-800 dark:text-amber-300">
                            <span className="uppercase tracking-wider">Key Themes:</span>
                            <span>{entry.readingResponse.keyThemes.join(' · ')}</span>
                          </div>

                          <div className="text-sm text-stone-800 dark:text-stone-200 font-light leading-relaxed whitespace-pre-line max-w-4xl">
                            {entry.readingResponse.reading}
                          </div>

                          <div className="pt-2 space-y-1">
                            <span className="text-xs font-mono uppercase tracking-widest text-amber-800 dark:text-amber-300 block">
                              Ankita Swami's Blessing
                            </span>
                            <p className="font-serif text-base italic text-stone-900 dark:text-amber-100">
                              "{entry.readingResponse.ankitaBlessing}"
                            </p>
                          </div>
                        </div>
                      ) : entry.dailyInterpretation ? (
                        <div className="space-y-2 pt-2 border-t border-amber-800/15 dark:border-amber-500/15">
                          <span className="text-xs font-mono uppercase tracking-widest text-amber-800 dark:text-amber-300 block">
                            Daily Guidance Interpretation
                          </span>
                          <p className="text-sm text-stone-800 dark:text-stone-200 font-light leading-relaxed max-w-4xl">
                            {entry.dailyInterpretation}
                          </p>
                        </div>
                      ) : (
                        <div className="pt-2 border-t border-amber-800/15 dark:border-amber-500/15 text-xs text-stone-600 dark:text-stone-400 font-light">
                          Cards were drawn for this spread without running an AI narrative synthesis.
                        </div>
                      )}

                      <ReadingAudioDownloadButton
                        entry={entry}
                        variant="panel"
                        hasLoadedAudio={Boolean(audioTracksByEntryId[entry.id])}
                        onAudioSynthesized={handleAudioSynthesized}
                        onFocusInPlayer={handleFocusInPlayer}
                      />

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
        </>
      )}
    </div>
  );
};
