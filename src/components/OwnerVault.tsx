import React, { useState, useMemo } from 'react';
import {
  ShieldCheck,
  Lock,
  BookOpen,
  Compass,
  Search,
  Save,
  Check,
  KeyRound,
  UserPlus,
  AlertCircle,
  X,
  Plus,
  Sparkles,
  Palette,
  RefreshCw,
  Trash2,
  Eye,
} from 'lucide-react';
import { auth } from '../firebase';
import {
  PrivilegedCardLore,
  ReadingPattern,
  StaffGrant,
  StaffRoleType,
  TarotCard,
  User,
} from '../types';
import { TAROT_CARDS } from '../data/tarotCards';
import { CARD_BACK_THEMES } from '../data/cardBackThemes';
import { TarotCardArtwork } from './TarotCardArtwork';
import { TarotCardBack } from './TarotCardBack';

interface OwnerVaultProps {
  user: User | null;
  staffRole: StaffRoleType | null;
  selectedThemeId: string;
  cardLoreMap: Record<string, PrivilegedCardLore>;
  readingPatterns: ReadingPattern[];
  ownerGrant: StaffGrant | null;
  isLoadingVault: boolean;
  onSaveCardLore: (lore: PrivilegedCardLore) => Promise<void>;
  onDeleteCardLore: (cardId: string) => Promise<void>;
  onSaveOwnerGrant: (ownerEmail: string, displayName: string) => Promise<void>;
  onOpenAuth: () => void;
}

const ARTISTIC_STYLES = [
  {
    id: 'Sacred Linen Etching',
    label: 'Sacred Linen Etching',
    hint: 'Copperplate lines & gilt celestial geometry',
  },
  {
    id: 'Botanical Gold Watercolor',
    label: 'Botanical Watercolor',
    hint: 'Translucent washes, flora & luminous aureoles',
  },
  {
    id: 'Celestial Astral Oil',
    label: 'Celestial Astral Oil',
    hint: 'Nebula indigo, zodiac constellations & starlight',
  },
  {
    id: 'Mystic Woodcut Arcana',
    label: 'Mystic Woodcut',
    hint: 'High-contrast crimson, ochre & carved silhouettes',
  },
] as const;

const ASPECT_RATIOS = [
  { id: '3:4', label: '3:4 Card' },
  { id: '1:1', label: '1:1 Medallion' },
  { id: '4:3', label: '4:3 Altar' },
  { id: '16:9', label: '16:9 Panoramic' },
] as const;

type VaultCardFilter = 'all' | 'custom' | 'visuals' | 'base';

interface VaultCardItem {
  cardId: string;
  baseCard?: TarotCard;
  lore?: PrivilegedCardLore;
  isCustom: boolean;
}

function createEmptyCustomLore(): PrivilegedCardLore {
  const rand = Math.random().toString(36).slice(2, 6);
  return {
    cardId: `custom_${Date.now()}_${rand}`,
    cardName: '',
    completeInfo: '',
    symbolism: '',
    ankitaCommentary: '',
    resembles: '',
    astrologicalCorrespondence: 'Custom Arcana Resonance',
    cardBackCipher: `AS-CUSTOM-${rand.toUpperCase()}`,
    isCustomEntry: true,
  };
}

export const OwnerVault: React.FC<OwnerVaultProps> = ({
  user,
  staffRole,
  selectedThemeId,
  cardLoreMap,
  readingPatterns,
  ownerGrant,
  isLoadingVault,
  onSaveCardLore,
  onDeleteCardLore,
  onSaveOwnerGrant,
  onOpenAuth,
}) => {
  const [activeSection, setActiveSection] = useState<'patterns' | 'cards' | 'access'>('patterns');
  const [searchTerm, setSearchTerm] = useState('');
  const [cardFilter, setCardFilter] = useState<VaultCardFilter>('all');

  const [editingLore, setEditingLore] = useState<PrivilegedCardLore | null>(null);
  const [editingIsNew, setEditingIsNew] = useState(false);
  const [savingCardId, setSavingCardId] = useState<string | null>(null);
  const [savedCardId, setSavedCardId] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Visual Interpretation Studio state
  const [artisticStyle, setArtisticStyle] = useState<string>(ARTISTIC_STYLES[0].id);
  const [aspectRatio, setAspectRatio] = useState<string>('3:4');
  const [customDirection, setCustomDirection] = useState<string>('');
  const [isGeneratingVisual, setIsGeneratingVisual] = useState(false);
  const [visualError, setVisualError] = useState<string | null>(null);
  const [artisticConcept, setArtisticConcept] = useState<string | null>(null);
  const [previewVisualModal, setPreviewVisualModal] = useState<{
    title: string;
    url: string;
    style?: string;
    prompt?: string;
  } | null>(null);

  const [grantEmail, setGrantEmail] = useState(ownerGrant?.email || '');
  const [grantName, setGrantName] = useState(ownerGrant?.displayName || 'Ankita Swami');
  const [grantSaving, setGrantSaving] = useState(false);
  const [grantStatus, setGrantStatus] = useState<string | null>(null);
  const [grantError, setGrantError] = useState<string | null>(null);

  const activeThemeImage =
    CARD_BACK_THEMES.find((t) => t.id === selectedThemeId)?.image || CARD_BACK_THEMES[0].image;

  const baseCardIds = useMemo(() => new Set(TAROT_CARDS.map((c) => c.id)), []);

  const allVaultEntries = useMemo<VaultCardItem[]>(() => {
    const customItems: VaultCardItem[] = (Object.values(cardLoreMap) as PrivilegedCardLore[])
      .filter((lore) => lore.isCustomEntry || !baseCardIds.has(lore.cardId))
      .sort((a, b) => a.cardName.localeCompare(b.cardName))
      .map((lore) => ({
        cardId: lore.cardId,
        lore,
        isCustom: true,
      }));

    const baseItems: VaultCardItem[] = TAROT_CARDS.map((card) => ({
      cardId: card.id,
      baseCard: card,
      lore: cardLoreMap[card.id],
      isCustom: false,
    }));

    return [...customItems, ...baseItems];
  }, [cardLoreMap, baseCardIds]);

  const customEntryCount = useMemo(
    () => allVaultEntries.filter((item) => item.isCustom).length,
    [allVaultEntries]
  );

  const visualEntryCount = useMemo(
    () => allVaultEntries.filter((item) => Boolean(item.lore?.customVisualUrl)).length,
    [allVaultEntries]
  );

  const filteredEntries = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return allVaultEntries.filter((item) => {
      if (cardFilter === 'custom' && !item.isCustom) return false;
      if (cardFilter === 'visuals' && !item.lore?.customVisualUrl) return false;
      if (cardFilter === 'base' && item.isCustom) return false;

      if (!q) return true;
      const name = item.lore?.cardName || item.baseCard?.name || '';
      return (
        name.toLowerCase().includes(q) ||
        (item.lore?.resembles || '').toLowerCase().includes(q) ||
        (item.lore?.symbolism || '').toLowerCase().includes(q) ||
        (item.lore?.completeInfo || '').toLowerCase().includes(q)
      );
    });
  }, [allVaultEntries, cardFilter, searchTerm]);

  if (!user?.isLoggedIn || (staffRole !== 'owner' && staffRole !== 'admin')) {
    return (
      <div className="max-w-3xl mx-auto py-16 px-4 sm:px-6 lg:px-8 text-stone-900 dark:text-amber-50">
        <div className="rounded-3xl bg-white/95 dark:bg-stone-900/80 border border-amber-800/20 dark:border-amber-500/30 p-8 sm:p-12 text-center space-y-5 shadow-2xl">
          <div className="w-14 h-14 rounded-full bg-amber-500/10 border border-amber-700/25 dark:border-amber-500/30 flex items-center justify-center mx-auto">
            <Lock className="w-7 h-7 text-amber-700 dark:text-amber-300" />
          </div>
          <div className="space-y-2">
            <span className="text-xs font-mono uppercase tracking-widest text-amber-700 dark:text-amber-400">
              Restricted Access
            </span>
            <h1 className="font-serif text-3xl text-stone-900 dark:text-amber-100">
              Website Owner & Admin Archive
            </h1>
            <p className="text-sm text-stone-700 dark:text-stone-300 font-light leading-relaxed max-w-xl mx-auto">
              Complete card information, reading patterns, and what each card resembles are accessible exclusively to Website Owner <strong>Ankita Swami</strong> and Admin <strong>Jamal Ahmed</strong>.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAuth}
            className="px-6 py-3 rounded-full bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 text-stone-950 font-medium text-xs uppercase tracking-wider hover:brightness-110"
          >
            Sign In with Authorized Google Account
          </button>
        </div>
      </div>
    );
  }

  const openEditorForLore = (lore: PrivilegedCardLore, isNew = false) => {
    setEditingLore({ ...lore });
    setEditingIsNew(isNew);
    setArtisticStyle(lore.customVisualStyle || ARTISTIC_STYLES[0].id);
    setCustomDirection('');
    setVisualError(null);
    setSaveError(null);
    setArtisticConcept(null);
  };

  const handleGenerateVisual = async () => {
    if (!editingLore) return;
    setVisualError(null);
    setArtisticConcept(null);

    if (!editingLore.cardName.trim()) {
      setVisualError('Enter a Card Name before generating its artistic visual interpretation.');
      return;
    }

    const fbUser = auth.currentUser;
    if (!fbUser) {
      setVisualError('Please ensure you are signed in with your verified Google account.');
      return;
    }

    setIsGeneratingVisual(true);
    try {
      const idToken = await fbUser.getIdToken();
      const res = await fetch('/api/staff/generate-lore-visual', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          cardId: editingLore.cardId,
          cardName: editingLore.cardName,
          completeInfo: editingLore.completeInfo,
          symbolism: editingLore.symbolism,
          ankitaCommentary: editingLore.ankitaCommentary,
          resembles: editingLore.resembles,
          astrologicalCorrespondence: editingLore.astrologicalCorrespondence,
          artisticStyle,
          customDirection,
          aspectRatio,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        imageUrl?: string;
        artisticConcept?: string;
        promptUsed?: string;
        artisticStyle?: string;
        error?: string;
      };

      if (!res.ok || !data.imageUrl) {
        throw new Error(data.error || `Unable to generate visual interpretation (HTTP ${res.status}).`);
      }

      setEditingLore((prev) =>
        prev
          ? {
              ...prev,
              customVisualUrl: data.imageUrl,
              customVisualPrompt: data.promptUsed || prev.customVisualPrompt,
              customVisualStyle: data.artisticStyle || artisticStyle,
            }
          : prev
      );
      if (data.artisticConcept) {
        setArtisticConcept(data.artisticConcept);
      }
    } catch (err) {
      setVisualError(
        err instanceof Error ? err.message : 'Unable to generate artistic visual right now.'
      );
    } finally {
      setIsGeneratingVisual(false);
    }
  };

  const handleSaveEditedLore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLore) return;
    setSaveError(null);
    setSavingCardId(editingLore.cardId);
    try {
      await onSaveCardLore(editingLore);
      setSavedCardId(editingLore.cardId);
      setEditingLore(null);
      setEditingIsNew(false);
      setTimeout(() => setSavedCardId(null), 2500);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to save lore entry to Firestore.');
    } finally {
      setSavingCardId(null);
    }
  };

  const handleDeleteCustomEntry = async (cardId: string) => {
    try {
      await onDeleteCardLore(cardId);
      setConfirmDeleteId(null);
    } catch (err) {
      console.error('Failed to delete custom lore entry:', err);
    }
  };

  const handleGrantSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setGrantError(null);
    setGrantStatus(null);
    if (!grantEmail.trim() || !grantEmail.includes('@')) {
      setGrantError('Enter a valid Google email address for Ankita Swami.');
      return;
    }
    setGrantSaving(true);
    try {
      await onSaveOwnerGrant(grantEmail.trim(), grantName.trim() || 'Ankita Swami');
      setGrantStatus(`Website Owner grant updated for ${grantEmail.trim().toLowerCase()}.`);
    } catch (err) {
      setGrantError(err instanceof Error ? err.message : 'Unable to save Owner grant.');
    } finally {
      setGrantSaving(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto py-12 px-4 sm:px-6 lg:px-8 space-y-10 text-stone-900 dark:text-amber-50">
      {/* Header */}
      <div className="rounded-3xl bg-white/95 dark:bg-stone-900/80 border border-amber-800/20 dark:border-amber-500/30 p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6 shadow-lg dark:shadow-none">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono text-amber-700 dark:text-amber-400 uppercase tracking-widest">
            <ShieldCheck className="w-4 h-4 text-amber-700 dark:text-amber-400" />
            <span>{staffRole === 'owner' ? 'Website Owner · Ankita Swami' : 'Admin · Jamal Ahmed'}</span>
            <span aria-hidden="true" className="text-stone-400 dark:text-stone-600">·</span>
            <span>Private Vault Unlocked</span>
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-normal text-stone-900 dark:text-amber-100">
            Master Deck Lore, Reading Patterns & Visual Studio
          </h1>
          <p className="text-sm text-stone-700 dark:text-stone-300 font-light max-w-3xl">
            Restricted deck-master knowledge base synced with Firestore. Create custom card lore entries and generate unique artistic visual interpretations visible solely to Website Owner Ankita Swami and Admin Jamal Ahmed.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 shrink-0">
          {[
            { id: 'patterns', label: `Reading Patterns (${readingPatterns.length})`, icon: Compass },
            {
              id: 'cards',
              label: `Lore & Visuals (${allVaultEntries.length})`,
              icon: BookOpen,
            },
            { id: 'access', label: 'Owner & Admin Access', icon: KeyRound },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSection(tab.id as 'patterns' | 'cards' | 'access')}
                className={`px-4 py-2.5 rounded-full text-xs font-mono flex items-center gap-1.5 border transition-all whitespace-nowrap ${
                  active
                    ? 'bg-amber-500 text-stone-950 border-amber-400 font-semibold'
                    : 'bg-[#f4efe4] dark:bg-stone-950 text-amber-900 dark:text-amber-200 border-amber-800/20 dark:border-amber-500/25 hover:bg-amber-100 dark:hover:bg-stone-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {isLoadingVault && (
        <div className="rounded-2xl bg-white/90 dark:bg-stone-900/70 border border-amber-800/15 dark:border-amber-500/20 p-6 text-center text-xs font-mono text-amber-800 dark:text-amber-300">
          Syncing encrypted Owner & Admin lore vault from Firestore...
        </div>
      )}

      {/* Section 1: Reading Patterns */}
      {activeSection === 'patterns' && (
        <section className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {readingPatterns.map((pattern) => (
              <article
                key={pattern.id}
                className="rounded-2xl bg-white/95 dark:bg-stone-900/80 border border-amber-800/15 dark:border-amber-500/25 p-6 space-y-4 shadow-md dark:shadow-lg"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-amber-700 dark:text-amber-400 uppercase tracking-wider">
                    <span>{pattern.category}</span>
                    <span aria-hidden="true" className="text-stone-400 dark:text-stone-600">·</span>
                    <span>{pattern.spreadFocus}</span>
                  </div>
                  <h2 className="font-serif text-xl text-stone-900 dark:text-amber-100">{pattern.title}</h2>
                </div>

                <div className="space-y-3 text-xs text-stone-700 dark:text-stone-300 font-light leading-relaxed">
                  <div className="p-3.5 rounded-xl bg-[#f4efe4] dark:bg-stone-950/80 border border-amber-800/15 dark:border-amber-500/15 space-y-1">
                    <span className="font-mono text-[11px] uppercase text-amber-800 dark:text-amber-300 block">
                      Reading Pattern Mechanics
                    </span>
                    <p>{pattern.patternMechanism}</p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[#f4efe4] dark:bg-stone-950/80 border border-amber-800/15 dark:border-amber-500/15 space-y-1">
                    <span className="font-mono text-[11px] uppercase text-amber-800 dark:text-amber-300 block">
                      Spread Signals
                    </span>
                    <p>{pattern.cardSignals}</p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-700/20 dark:border-amber-500/25 space-y-1">
                    <span className="font-mono text-[11px] uppercase text-amber-800 dark:text-amber-300 block">
                      What These Cards Resemble in Real Readings
                    </span>
                    <p className="text-stone-800 dark:text-amber-100/90">{pattern.resemblanceGuidance}</p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Section 2: Card Lore + Custom Entries + Artistic Visual Interpretations */}
      {activeSection === 'cards' && (
        <section className="space-y-6">
          <div className="bg-white/95 dark:bg-stone-900/75 p-4 sm:p-5 rounded-2xl border border-amber-800/15 dark:border-amber-500/20 shadow-sm dark:shadow-none space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-mono text-amber-800 dark:text-amber-300">
                  Showing {filteredEntries.length} of {allVaultEntries.length} Entries · {customEntryCount} Custom Lore · {visualEntryCount} Custom Artworks
                </p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {[
                    { id: 'all', label: `All (${allVaultEntries.length})` },
                    { id: 'custom', label: `Custom Lore (${customEntryCount})` },
                    { id: 'visuals', label: `With Visual Art (${visualEntryCount})` },
                    { id: 'base', label: '78 Base Deck' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setCardFilter(f.id as VaultCardFilter)}
                      className={`px-3 py-1 rounded-full text-[11px] font-mono border transition-colors ${
                        cardFilter === f.id
                          ? 'bg-amber-500/20 border-amber-600/50 text-amber-900 dark:text-amber-200 font-semibold'
                          : 'bg-[#f4efe4] dark:bg-stone-950 border-amber-800/15 dark:border-amber-500/20 text-stone-700 dark:text-stone-400 hover:text-stone-900 dark:hover:text-amber-200'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 text-amber-700 dark:text-amber-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Filter cards, resemblance, lore..."
                    className="w-full pl-10 pr-8 py-2 rounded-full bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-xs text-stone-900 dark:text-amber-100 placeholder-stone-500 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                  />
                  {searchTerm && (
                    <button
                      type="button"
                      onClick={() => setSearchTerm('')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-amber-200"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => openEditorForLore(createEmptyCustomLore(), true)}
                  className="px-4 py-2.5 rounded-full bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 text-stone-950 font-semibold text-xs uppercase tracking-wider hover:brightness-110 flex items-center justify-center gap-1.5 whitespace-nowrap shadow-sm"
                >
                  <Plus className="w-4 h-4" />
                  <span>New Custom Lore</span>
                </button>
              </div>
            </div>
          </div>

          {filteredEntries.length === 0 ? (
            <div className="rounded-2xl bg-white/95 dark:bg-stone-900/70 border border-amber-800/15 dark:border-amber-500/20 p-10 text-center space-y-3">
              <Sparkles className="w-7 h-7 text-amber-600 dark:text-amber-400 mx-auto" />
              <p className="font-serif text-lg text-stone-900 dark:text-amber-100">
                No matching lore entries found
              </p>
              <p className="text-xs text-stone-600 dark:text-stone-400 max-w-md mx-auto">
                Create a custom card lore entry and synthesize a bespoke artistic visual interpretation, or adjust your search filter.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {filteredEntries.map((item) => {
                const lore = item.lore;
                const displayName = lore?.cardName || item.baseCard?.name || 'Custom Lore';
                const customVisual = lore?.customVisualUrl;

                return (
                  <article
                    key={item.cardId}
                    className="rounded-2xl bg-white/95 dark:bg-stone-900/80 border border-amber-800/15 dark:border-amber-500/25 p-5 sm:p-6 space-y-4 shadow-sm dark:shadow-none"
                  >
                    <div className="flex flex-col sm:flex-row gap-4 items-start">
                      {/* Visual Thumbnail Column: Custom Visual (if generated) + Base Front/Back */}
                      <div className="flex gap-2.5 shrink-0">
                        {customVisual ? (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewVisualModal({
                                title: displayName,
                                url: customVisual,
                                style: lore?.customVisualStyle,
                                prompt: lore?.customVisualPrompt,
                              })
                            }
                            className="group relative w-24 aspect-[3/4] rounded-lg overflow-hidden border-2 border-amber-500/60 bg-stone-950 shadow-md"
                            title="Inspect generated visual interpretation"
                          >
                            <img
                              src={customVisual}
                              alt={`${displayName} artistic visual interpretation`}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                            />
                            <span className="absolute inset-x-0 bottom-0 bg-stone-950/80 text-[9px] font-mono text-amber-200 py-0.5 text-center flex items-center justify-center gap-1">
                              <Eye className="w-2.5 h-2.5" /> Art
                            </span>
                          </button>
                        ) : item.baseCard ? (
                          <div className="w-20 aspect-[3/5] rounded-lg overflow-hidden border border-amber-700/30 dark:border-amber-500/30">
                            <TarotCardArtwork
                              src={item.baseCard.image}
                              alt={item.baseCard.name}
                              cardId={item.baseCard.id}
                              cardName={item.baseCard.name}
                              number={item.baseCard.number}
                              arcana={item.baseCard.arcana}
                              suit={item.baseCard.suit}
                              element={item.baseCard.element}
                              compact
                            />
                          </div>
                        ) : (
                          <div className="w-24 aspect-[3/4] rounded-lg border border-dashed border-amber-700/40 dark:border-amber-500/40 bg-[#f4efe4] dark:bg-stone-950 flex flex-col items-center justify-center p-2 text-center gap-1">
                            <Palette className="w-5 h-5 text-amber-700 dark:text-amber-400" />
                            <span className="text-[9px] font-mono text-stone-600 dark:text-stone-400">
                              No visual yet
                            </span>
                          </div>
                        )}

                        {item.baseCard && (
                          <div className="w-20 aspect-[3/5] rounded-lg overflow-hidden border border-amber-600/50 dark:border-amber-400/50">
                            <TarotCardBack
                              card={item.baseCard}
                              themeId={selectedThemeId}
                              themeTextureImage={activeThemeImage}
                            />
                          </div>
                        )}
                      </div>

                      <div className="flex-1 space-y-2 min-w-0 w-full">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                              {item.isCustom && (
                                <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-600/30 text-[10px] font-mono uppercase text-amber-800 dark:text-amber-300">
                                  Custom Lore
                                </span>
                              )}
                              {lore?.customVisualStyle && (
                                <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-600/30 text-[10px] font-mono text-emerald-800 dark:text-emerald-300">
                                  {lore.customVisualStyle}
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] font-mono text-amber-700 dark:text-amber-400 uppercase tracking-wider block">
                              {lore?.astrologicalCorrespondence ||
                                item.baseCard?.element ||
                                item.baseCard?.arcana}
                            </span>
                            <h3 className="font-serif text-xl text-stone-900 dark:text-amber-100 truncate">
                              {displayName}
                            </h3>
                          </div>

                          {lore && (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => openEditorForLore(lore, false)}
                                className="px-3 py-1.5 rounded-full bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-stone-800 text-[11px] font-mono flex items-center gap-1"
                              >
                                <Palette className="w-3 h-3" />
                                <span>{savedCardId === item.cardId ? 'Saved' : 'Lore & Visual'}</span>
                              </button>
                              {item.isCustom && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmDeleteId(
                                      confirmDeleteId === item.cardId ? null : item.cardId
                                    )
                                  }
                                  className="p-1.5 rounded-full bg-rose-500/10 border border-rose-500/25 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20"
                                  title="Delete custom lore entry"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        {confirmDeleteId === item.cardId && (
                          <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-500/30 flex items-center justify-between gap-2 text-[11px] font-mono">
                            <span className="text-rose-900 dark:text-rose-200">
                              Delete this custom entry?
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2.5 py-1 rounded-full bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-300 border border-stone-300 dark:border-stone-700"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteCustomEntry(item.cardId)}
                                className="px-2.5 py-1 rounded-full bg-rose-600 text-white"
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                        )}

                        {lore ? (
                          <p className="text-[11px] font-mono text-stone-600 dark:text-stone-400">
                            Cipher: {lore.cardBackCipher}
                          </p>
                        ) : (
                          <p className="text-xs font-mono text-stone-500">Loading lore...</p>
                        )}
                      </div>
                    </div>

                    {lore && (
                      <div className="space-y-3 text-xs text-stone-700 dark:text-stone-300 font-light leading-relaxed pt-2 border-t border-amber-800/15 dark:border-amber-500/15">
                        <div>
                          <span className="font-mono text-[11px] uppercase text-amber-800 dark:text-amber-300 block mb-0.5">
                            Complete Card Information
                          </span>
                          <p>{lore.completeInfo}</p>
                        </div>

                        <div>
                          <span className="font-mono text-[11px] uppercase text-amber-800 dark:text-amber-300 block mb-0.5">
                            What This Card Resembles
                          </span>
                          <p className="text-stone-900 dark:text-amber-100/90">{lore.resembles}</p>
                        </div>

                        <div>
                          <span className="font-mono text-[11px] uppercase text-amber-800 dark:text-amber-300 block mb-0.5">
                            Symbolism & Imagery
                          </span>
                          <p>{lore.symbolism}</p>
                        </div>

                        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-700/20 dark:border-amber-500/25">
                          <span className="font-serif text-amber-900 dark:text-amber-300 italic block mb-0.5">
                            Ankita Swami's Commentary
                          </span>
                          <p className="text-stone-800 dark:text-amber-100/90">{lore.ankitaCommentary}</p>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Section 3: Owner & Admin Access Management */}
      {activeSection === 'access' && (
        <section className="max-w-2xl rounded-3xl bg-white/95 dark:bg-stone-900/80 border border-amber-800/15 dark:border-amber-500/25 p-6 sm:p-8 space-y-6 shadow-md dark:shadow-none">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-mono text-amber-700 dark:text-amber-400 uppercase tracking-widest">
              <UserPlus className="w-3.5 h-3.5" />
              <span>Authorized Personnel Registry</span>
            </div>
            <h2 className="font-serif text-2xl text-stone-900 dark:text-amber-100">
              Website Owner & Admin Access Control
            </h2>
            <p className="text-xs text-stone-700 dark:text-stone-300 font-light leading-relaxed">
              Only two roles hold access to Complete Card Information, Reading Patterns, and Card Resemblances: Admin <strong>Jamal Ahmed</strong> (jamal.ahmed2@gmail.com) and Website Owner <strong>Ankita Swami</strong>. Configure Ankita Swami's verified Google email below so she unlocks full Owner privileges upon sign-in.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/15 dark:border-amber-500/20 space-y-2 text-xs font-mono">
            <div className="flex justify-between">
              <span className="text-stone-600 dark:text-stone-400">Primary Admin:</span>
              <span className="text-emerald-700 dark:text-emerald-400">Jamal Ahmed · jamal.ahmed2@gmail.com</span>
            </div>
            <div className="flex justify-between">
              <span className="text-stone-600 dark:text-stone-400">Website Owner Grant:</span>
              <span className="text-amber-900 dark:text-amber-200">
                {ownerGrant?.email ? `${ownerGrant.displayName} · ${ownerGrant.email}` : 'Not configured yet'}
              </span>
            </div>
          </div>

          <form onSubmit={handleGrantSubmit} className="space-y-4">
            <div>
              <label className="block text-[11px] font-mono uppercase text-amber-800 dark:text-amber-300 mb-1">
                Website Owner Name
              </label>
              <input
                type="text"
                required
                value={grantName}
                onChange={(e) => setGrantName(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-xs text-stone-900 dark:text-amber-100 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
              />
            </div>

            <div>
              <label className="block text-[11px] font-mono uppercase text-amber-800 dark:text-amber-300 mb-1">
                Ankita Swami's Verified Google Email
              </label>
              <input
                type="email"
                required
                placeholder="ankita.swami@gmail.com"
                value={grantEmail}
                onChange={(e) => setGrantEmail(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-xs text-stone-900 dark:text-amber-100 placeholder-stone-500 dark:placeholder-stone-600 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
              />
            </div>

            {grantStatus && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-600/30 dark:border-emerald-500/30 text-emerald-900 dark:text-emerald-200 text-xs font-mono flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                <span>{grantStatus}</span>
              </div>
            )}

            {grantError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/80 border border-rose-500/30 text-rose-900 dark:text-rose-200 text-xs font-mono flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                <span>{grantError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={grantSaving}
              className="px-6 py-3 rounded-full bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 text-stone-950 font-medium text-xs uppercase tracking-wider hover:brightness-110 flex items-center gap-2 disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{grantSaving ? 'Saving Grant...' : 'Authorize Website Owner Email'}</span>
            </button>
          </form>
        </section>
      )}

      {/* Lore Editor & Artistic Visual Interpretation Studio Modal */}
      {editingLore && (
        <div
          onClick={() => setEditingLore(null)}
          className="fixed inset-0 z-50 bg-stone-900/70 dark:bg-stone-950/85 backdrop-blur-md flex items-start sm:items-center justify-center p-4 overflow-y-auto"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveEditedLore}
            className="relative w-full max-w-5xl rounded-3xl bg-[#faf7f0] dark:bg-stone-900 border border-amber-800/25 dark:border-amber-500/40 p-6 sm:p-8 space-y-6 shadow-2xl my-6 text-stone-900 dark:text-amber-50"
          >
            <button
              type="button"
              onClick={() => setEditingLore(null)}
              className="absolute top-5 right-5 p-2 rounded-full bg-white dark:bg-stone-950 text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-amber-200 border border-amber-800/20 dark:border-amber-500/20"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="pr-10 space-y-1">
              <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-widest text-amber-700 dark:text-amber-400">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{editingIsNew ? 'Create Custom Card Lore' : 'Owner Lore & Visual Studio'}</span>
              </div>
              <h3 className="font-serif text-2xl text-stone-900 dark:text-amber-100">
                {editingLore.cardName || 'Untitled Custom Lore Entry'}
              </h3>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column: Lore Metadata Inputs */}
              <div className="lg:col-span-7 space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-mono uppercase text-amber-800 dark:text-amber-300 mb-1">
                      Card Title
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      placeholder="e.g., The Lotus Threshold"
                      value={editingLore.cardName}
                      onChange={(e) => setEditingLore({ ...editingLore, cardName: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-stone-900 dark:text-amber-100 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                    />
                  </div>
                  <div>
                    <label className="block font-mono uppercase text-amber-800 dark:text-amber-300 mb-1">
                      Astrological / Elemental Resonance
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={300}
                      placeholder="e.g., Moon in Pisces · Water"
                      value={editingLore.astrologicalCorrespondence}
                      onChange={(e) =>
                        setEditingLore({ ...editingLore, astrologicalCorrespondence: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-stone-900 dark:text-amber-100 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-mono uppercase text-amber-800 dark:text-amber-300 mb-1">
                    Complete Card Information
                  </label>
                  <textarea
                    rows={3}
                    required
                    maxLength={4000}
                    placeholder="Core spiritual, psychological, and predictive lore for this card..."
                    value={editingLore.completeInfo}
                    onChange={(e) => setEditingLore({ ...editingLore, completeInfo: e.target.value })}
                    className="w-full p-3 rounded-xl bg-white dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-stone-900 dark:text-amber-100 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block font-mono uppercase text-amber-800 dark:text-amber-300 mb-1">
                    What This Card Resembles
                  </label>
                  <textarea
                    rows={2}
                    required
                    maxLength={2500}
                    placeholder="Life archetypes, moments, or thresholds this card resembles in real readings..."
                    value={editingLore.resembles}
                    onChange={(e) => setEditingLore({ ...editingLore, resembles: e.target.value })}
                    className="w-full p-3 rounded-xl bg-white dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-stone-900 dark:text-amber-100 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block font-mono uppercase text-amber-800 dark:text-amber-300 mb-1">
                    Symbolism & Imagery
                  </label>
                  <textarea
                    rows={2}
                    required
                    maxLength={2000}
                    placeholder="Visual symbols, sacred objects, celestial bodies, and motifs..."
                    value={editingLore.symbolism}
                    onChange={(e) => setEditingLore({ ...editingLore, symbolism: e.target.value })}
                    className="w-full p-3 rounded-xl bg-white dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-stone-900 dark:text-amber-100 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block font-mono uppercase text-amber-800 dark:text-amber-300 mb-1">
                      Ankita Swami's Commentary
                    </label>
                    <textarea
                      rows={2}
                      required
                      maxLength={2000}
                      placeholder="Ankita's intuitive reader note..."
                      value={editingLore.ankitaCommentary}
                      onChange={(e) =>
                        setEditingLore({ ...editingLore, ankitaCommentary: e.target.value })
                      }
                      className="w-full p-3 rounded-xl bg-white dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-stone-900 dark:text-amber-100 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                    />
                  </div>
                  <div>
                    <label className="block font-mono uppercase text-amber-800 dark:text-amber-300 mb-1">
                      Vault Cipher
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={500}
                      value={editingLore.cardBackCipher}
                      onChange={(e) =>
                        setEditingLore({ ...editingLore, cardBackCipher: e.target.value })
                      }
                      className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 font-mono text-stone-900 dark:text-amber-100 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                    />
                  </div>
                </div>
              </div>

              {/* Right Column: Artistic Visual Interpretation Generator */}
              <div className="lg:col-span-5 rounded-2xl bg-white/95 dark:bg-stone-950/90 border border-amber-800/20 dark:border-amber-500/30 p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-amber-800 dark:text-amber-300">
                    <Palette className="w-4 h-4" />
                    <span>Artistic Visual Studio</span>
                  </div>
                  <span className="text-[10px] font-mono text-stone-500 dark:text-stone-400">
                    Bespoke SVG Artwork
                  </span>
                </div>

                {/* Style Presets */}
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-mono uppercase text-stone-600 dark:text-stone-400">
                    Artistic Medium
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {ARTISTIC_STYLES.map((style) => {
                      const active = artisticStyle === style.id;
                      return (
                        <button
                          key={style.id}
                          type="button"
                          onClick={() => setArtisticStyle(style.id)}
                          className={`p-2 rounded-xl text-left border transition-all ${
                            active
                              ? 'bg-amber-500/15 border-amber-500 text-amber-950 dark:text-amber-100'
                              : 'bg-[#faf7f0] dark:bg-stone-900 border-amber-800/15 dark:border-amber-500/20 text-stone-700 dark:text-stone-300 hover:border-amber-500/40'
                          }`}
                        >
                          <span className="block text-[11px] font-medium leading-tight">
                            {style.label}
                          </span>
                          <span className="block text-[9px] text-stone-500 dark:text-stone-400 mt-0.5 leading-tight">
                            {style.hint}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Aspect Ratio */}
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-mono uppercase text-stone-600 dark:text-stone-400">
                    Frame Aspect Ratio
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {ASPECT_RATIOS.map((ratio) => (
                      <button
                        key={ratio.id}
                        type="button"
                        onClick={() => setAspectRatio(ratio.id)}
                        className={`py-1.5 px-2 rounded-lg text-[10px] font-mono border text-center transition-colors ${
                          aspectRatio === ratio.id
                            ? 'bg-amber-500 text-stone-950 border-amber-400 font-semibold'
                            : 'bg-[#faf7f0] dark:bg-stone-900 border-amber-800/15 dark:border-amber-500/20 text-stone-700 dark:text-stone-300'
                        }`}
                      >
                        {ratio.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Optional Art Direction */}
                <div>
                  <label className="block text-[11px] font-mono uppercase text-stone-600 dark:text-stone-400 mb-1">
                    Art Direction Prompt (Optional)
                  </label>
                  <textarea
                    rows={2}
                    maxLength={600}
                    placeholder="Describe specific motifs, moon phases, sacred animals, or atmosphere..."
                    value={customDirection}
                    onChange={(e) => setCustomDirection(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-[#faf7f0] dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/25 text-xs text-stone-900 dark:text-amber-100 placeholder-stone-500 focus:outline-none focus:border-amber-500"
                  />
                </div>

                {/* Generate Button */}
                <button
                  type="button"
                  disabled={isGeneratingVisual}
                  onClick={() => void handleGenerateVisual()}
                  className="w-full py-2.5 px-4 rounded-full bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 text-stone-950 font-semibold text-xs uppercase tracking-wider hover:brightness-110 flex items-center justify-center gap-2 disabled:opacity-60 shadow-sm"
                >
                  {isGeneratingVisual ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Composing Visual Interpretation...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>
                        {editingLore.customVisualUrl
                          ? 'Regenerate Visual Interpretation'
                          : 'Generate Visual Interpretation'}
                      </span>
                    </>
                  )}
                </button>

                {visualError && (
                  <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/70 border border-rose-500/30 text-rose-900 dark:text-rose-200 text-[11px] font-mono flex items-start gap-2">
                    <AlertCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                    <span>{visualError}</span>
                  </div>
                )}

                {/* Visual Preview Canvas */}
                <div className="rounded-2xl border border-amber-800/20 dark:border-amber-500/25 bg-stone-950/95 overflow-hidden">
                  {editingLore.customVisualUrl ? (
                    <div className="space-y-2 p-3">
                      <div className="relative mx-auto max-h-72 flex items-center justify-center overflow-hidden rounded-xl border border-amber-500/30 bg-stone-950">
                        <img
                          src={editingLore.customVisualUrl}
                          alt={`${editingLore.cardName || 'Card lore'} generated visual`}
                          referrerPolicy="no-referrer"
                          className="max-h-72 w-auto object-contain"
                        />
                      </div>
                      {artisticConcept && (
                        <p className="text-[11px] text-amber-100/90 italic leading-relaxed px-1">
                          “{artisticConcept}”
                        </p>
                      )}
                      {editingLore.customVisualStyle && (
                        <p className="text-[10px] font-mono text-amber-400/80 px-1">
                          Style: {editingLore.customVisualStyle}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="py-10 px-4 text-center space-y-2">
                      <Palette className="w-6 h-6 text-amber-400/70 mx-auto" />
                      <p className="text-[11px] font-mono text-amber-200/80">
                        Generated artwork preview appears here
                      </p>
                      <p className="text-[10px] text-stone-400">
                        Grounded in your lore’s symbolism, resemblance, and artistic direction.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {saveError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/80 border border-rose-500/30 text-rose-900 dark:text-rose-200 text-xs font-mono flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                <span>{saveError}</span>
              </div>
            )}

            <div className="flex justify-end gap-3 pt-2 border-t border-amber-800/15 dark:border-amber-500/15">
              <button
                type="button"
                onClick={() => setEditingLore(null)}
                className="px-5 py-2.5 rounded-full bg-white dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-stone-700 dark:text-stone-300 text-xs font-mono"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingCardId === editingLore.cardId}
                className="px-6 py-2.5 rounded-full bg-amber-500 text-stone-950 font-semibold text-xs uppercase tracking-wider hover:brightness-110 disabled:opacity-50 flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                <span>
                  {savingCardId === editingLore.cardId ? 'Saving...' : 'Save Lore & Visual'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Lightbox Modal for Inspecting Saved Visual Interpretations */}
      {previewVisualModal && (
        <div
          onClick={() => setPreviewVisualModal(null)}
          className="fixed inset-0 z-50 bg-stone-950/85 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-xl w-full rounded-3xl bg-stone-900 border border-amber-500/40 p-6 space-y-4 text-amber-50 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setPreviewVisualModal(null)}
              className="absolute top-4 right-4 p-2 rounded-full bg-stone-950 text-stone-400 hover:text-amber-200 border border-amber-500/20"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="space-y-1 pr-8">
              <span className="text-[11px] font-mono uppercase text-amber-400">
                {previewVisualModal.style || 'Artistic Visual Interpretation'}
              </span>
              <h3 className="font-serif text-2xl text-amber-100">{previewVisualModal.title}</h3>
            </div>
            <div className="rounded-2xl overflow-hidden border border-amber-500/30 bg-stone-950 flex items-center justify-center max-h-[70vh]">
              <img
                src={previewVisualModal.url}
                alt={previewVisualModal.title}
                referrerPolicy="no-referrer"
                className="max-h-[70vh] w-auto object-contain"
              />
            </div>
            {previewVisualModal.prompt && (
              <p className="text-[11px] font-mono text-stone-400 leading-relaxed">
                {previewVisualModal.prompt}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
