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
} from 'lucide-react';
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
  onSaveOwnerGrant: (ownerEmail: string, displayName: string) => Promise<void>;
  onOpenAuth: () => void;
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
  onSaveOwnerGrant,
  onOpenAuth,
}) => {
  const [activeSection, setActiveSection] = useState<'patterns' | 'cards' | 'access'>('patterns');
  const [searchTerm, setSearchTerm] = useState('');
  const [editingLore, setEditingLore] = useState<PrivilegedCardLore | null>(null);
  const [savingCardId, setSavingCardId] = useState<string | null>(null);
  const [savedCardId, setSavedCardId] = useState<string | null>(null);

  const [grantEmail, setGrantEmail] = useState(ownerGrant?.email || '');
  const [grantName, setGrantName] = useState(ownerGrant?.displayName || 'Ankita Swami');
  const [grantSaving, setGrantSaving] = useState(false);
  const [grantStatus, setGrantStatus] = useState<string | null>(null);
  const [grantError, setGrantError] = useState<string | null>(null);

  const activeThemeImage =
    CARD_BACK_THEMES.find((t) => t.id === selectedThemeId)?.image || CARD_BACK_THEMES[0].image;

  const filteredCards = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return TAROT_CARDS;
    return TAROT_CARDS.filter((card) => {
      const lore = cardLoreMap[card.id];
      return (
        card.name.toLowerCase().includes(q) ||
        (lore?.resembles || '').toLowerCase().includes(q) ||
        (lore?.completeInfo || '').toLowerCase().includes(q)
      );
    });
  }, [searchTerm, cardLoreMap]);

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

  const handleSaveEditedLore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLore) return;
    setSavingCardId(editingLore.cardId);
    try {
      await onSaveCardLore(editingLore);
      setSavedCardId(editingLore.cardId);
      setEditingLore(null);
      setTimeout(() => setSavedCardId(null), 2500);
    } finally {
      setSavingCardId(null);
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
            Master Deck Lore, Reading Patterns & Card Resemblances
          </h1>
          <p className="text-sm text-stone-700 dark:text-stone-300 font-light max-w-3xl">
            Restricted deck-master knowledge base synced with Firestore. Visible solely to Website Owner Ankita Swami and Admin Jamal Ahmed.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 shrink-0">
          {[
            { id: 'patterns', label: `Reading Patterns (${readingPatterns.length})`, icon: Compass },
            { id: 'cards', label: `78 Cards Complete Lore`, icon: BookOpen },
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

      {/* Section 2: All 78 Cards Complete Information + Resemblances + Unique Card Backs */}
      {activeSection === 'cards' && (
        <section className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white/95 dark:bg-stone-900/75 p-4 rounded-2xl border border-amber-800/15 dark:border-amber-500/20 shadow-sm dark:shadow-none">
            <p className="text-xs font-mono text-amber-800 dark:text-amber-300">
              Showing {filteredCards.length} of 78 Cards · Complete Information, Resemblance Lore & Unique Card Backs
            </p>
            <div className="relative w-full sm:w-80">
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
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {filteredCards.map((card: TarotCard) => {
              const lore = cardLoreMap[card.id];
              return (
                <article
                  key={card.id}
                  className="rounded-2xl bg-white/95 dark:bg-stone-900/80 border border-amber-800/15 dark:border-amber-500/25 p-5 sm:p-6 space-y-4 shadow-sm dark:shadow-none"
                >
                  <div className="flex flex-col sm:flex-row gap-4 items-start">
                    {/* Front & Unique Card Back Side-by-Side */}
                    <div className="flex gap-2.5 shrink-0">
                      <div className="w-20 aspect-[3/5] rounded-lg overflow-hidden border border-amber-700/30 dark:border-amber-500/30">
                        <TarotCardArtwork
                          src={card.image}
                          alt={card.name}
                          cardId={card.id}
                          cardName={card.name}
                          number={card.number}
                          arcana={card.arcana}
                          suit={card.suit}
                          element={card.element}
                          compact
                        />
                      </div>
                      <div className="w-20 aspect-[3/5] rounded-lg overflow-hidden border border-amber-600/50 dark:border-amber-400/50">
                        <TarotCardBack
                          card={card}
                          themeId={selectedThemeId}
                          themeTextureImage={activeThemeImage}
                        />
                      </div>
                    </div>

                    <div className="flex-1 space-y-1.5 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[10px] font-mono text-amber-700 dark:text-amber-400 uppercase tracking-wider block">
                            {lore?.astrologicalCorrespondence || card.element || card.arcana}
                          </span>
                          <h3 className="font-serif text-xl text-stone-900 dark:text-amber-100">{card.name}</h3>
                        </div>

                        {lore && (
                          <button
                            type="button"
                            onClick={() => setEditingLore({ ...lore })}
                            className="px-3 py-1.5 rounded-full bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-stone-800 text-[11px] font-mono shrink-0"
                          >
                            {savedCardId === card.id ? 'Saved' : 'Edit Lore'}
                          </button>
                        )}
                      </div>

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

      {/* Edit Card Lore Modal */}
      {editingLore && (
        <div
          onClick={() => setEditingLore(null)}
          className="fixed inset-0 z-50 bg-stone-900/65 dark:bg-stone-950/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveEditedLore}
            className="relative w-full max-w-2xl rounded-3xl bg-[#faf7f0] dark:bg-stone-900 border border-amber-800/25 dark:border-amber-500/40 p-6 sm:p-8 space-y-4 shadow-2xl my-8 text-stone-900 dark:text-amber-50"
          >
            <button
              type="button"
              onClick={() => setEditingLore(null)}
              className="absolute top-5 right-5 p-2 rounded-full bg-white dark:bg-stone-950 text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-amber-200 border border-amber-800/20 dark:border-amber-500/20"
            >
              <X className="w-4 h-4" />
            </button>

            <h3 className="font-serif text-2xl text-stone-900 dark:text-amber-100">
              Edit Restricted Lore · {editingLore.cardName}
            </h3>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-mono uppercase text-amber-800 dark:text-amber-300 mb-1">Complete Card Information</label>
                <textarea
                  rows={3}
                  required
                  value={editingLore.completeInfo}
                  onChange={(e) => setEditingLore({ ...editingLore, completeInfo: e.target.value })}
                  className="w-full p-3 rounded-xl bg-white dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-stone-900 dark:text-amber-100 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block font-mono uppercase text-amber-800 dark:text-amber-300 mb-1">What This Card Resembles</label>
                <textarea
                  rows={3}
                  required
                  value={editingLore.resembles}
                  onChange={(e) => setEditingLore({ ...editingLore, resembles: e.target.value })}
                  className="w-full p-3 rounded-xl bg-white dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-stone-900 dark:text-amber-100 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block font-mono uppercase text-amber-800 dark:text-amber-300 mb-1">Symbolism & Imagery</label>
                <textarea
                  rows={2}
                  required
                  value={editingLore.symbolism}
                  onChange={(e) => setEditingLore({ ...editingLore, symbolism: e.target.value })}
                  className="w-full p-3 rounded-xl bg-white dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-stone-900 dark:text-amber-100 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block font-mono uppercase text-amber-800 dark:text-amber-300 mb-1">Ankita Swami's Commentary</label>
                <textarea
                  rows={2}
                  required
                  value={editingLore.ankitaCommentary}
                  onChange={(e) => setEditingLore({ ...editingLore, ankitaCommentary: e.target.value })}
                  className="w-full p-3 rounded-xl bg-white dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-stone-900 dark:text-amber-100 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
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
                className="px-6 py-2.5 rounded-full bg-amber-500 text-stone-950 font-semibold text-xs uppercase tracking-wider hover:brightness-110 disabled:opacity-50"
              >
                {savingCardId === editingLore.cardId ? 'Saving...' : 'Save to Firestore'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
