import React, { useState, useEffect, useCallback } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User as FirebaseUser } from 'firebase/auth';
import {
  auth,
  googleProvider,
  facebookProvider,
  githubProvider,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  sendEmailVerification,
  sendPasswordResetEmail,
} from './firebase';
import { Header } from './components/Header';
import { Hero } from './components/Hero';
import { DailyCardWidget } from './components/DailyCardWidget';
import { DeckOverview } from './components/DeckOverview';
import { ShuffleSimulator } from './components/ShuffleSimulator';
import { CardLibrary } from './components/CardLibrary';
import { ReadingRoom } from './components/ReadingRoom';
import { GroundedOracleChat } from './components/GroundedOracleChat';
import { AppointmentBooking } from './components/AppointmentBooking';
import { UserProfile } from './components/UserProfile';
import { OwnerVault } from './components/OwnerVault';
import { DisclaimerBanner } from './components/DisclaimerBanner';
import { AuthModal } from './components/AuthModal';
import { CartDrawer } from './components/CartDrawer';
import { SharedReadingModal } from './components/SharedReadingModal';
import { Footer } from './components/Footer';
import { ErrorBoundary } from './components/ErrorBoundary';
import {
  DeckEdition,
  CartItem,
  User,
  DailyCardDraw,
  TarotCard,
  ReadingHistoryEntry,
  ReadingResponse,
  Appointment,
  StaffRoleType,
  PrivilegedCardLore,
  ReadingPattern,
  StaffGrant,
  UiThemeMode,
  AuthProviderKind,
  JournalEntry,
  OrderRecord,
} from './types';
import {
  getOrCreateDailyCard,
  loadReadingHistory,
  saveReadingHistory,
  loadJournalEntries,
  saveJournalEntries,
  loadPersistedCart,
  savePersistedCart,
  loadAppointments,
  saveAppointments,
  loadCardBackTheme,
  saveCardBackTheme,
  loadUiTheme,
  saveUiTheme,
  applyDocumentUiTheme,
  getLocalDateKey,
  loadDailyCardArchive,
  updateDailyCardMood,
  loadOrders,
  saveOrders,
} from './utils/tarotStorage';
import {
  claimOwnerAccessWithGrant,
  deletePrivilegedCardLore,
  deleteUserJournalEntry,
  deleteUserReading,
  loadAndSyncPrivilegedVault,
  loadOwnerGrant,
  loadSharedReading,
  loadUserAppointments,
  loadUserJournalEntries,
  loadUserReadings,
  resolveVerifiedStaffRole,
  saveOwnerGrant,
  savePrivilegedCardLore,
  saveUserAppointment,
  saveUserJournalEntry,
  saveUserReading,
  syncUserProfile,
  updateUserReadingMood,
  updateUserReadingSynthesis,
  updateUserReadingTags,
  updateUserThemePreference,
  updateUserUiThemePreference,
  loadUserOrders,
  saveUserOrder,
} from './utils/firestoreService';
import { normalizeReadingTags } from './utils/readingTags';
import { decodeReadingSnapshot } from './utils/readingPermalink';
import { CARD_BACK_THEMES } from './data/cardBackThemes';
import { TAROT_CARDS } from './data/tarotCards';
import deckBoxImg from './assets/images/tarot_deck_box_1784722363335.jpg';

export default function App() {
  const [activeTab, setActiveTabState] = useState<string>('overview');
  const [cartItems, setCartItems] = useState<CartItem[]>(() => loadPersistedCart());
  const [isCartOpen, setIsCartOpen] = useState<boolean>(false);

  // Firebase Auth, Instagram OAuth & RBAC state
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [instagramUser, setInstagramUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [user, setUser] = useState<User | null>(null);
  const [staffRole, setStaffRole] = useState<StaffRoleType | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [authReason, setAuthReason] = useState<string | null>(null);

  // Privileged Owner/Admin Vault state (Ankita Swami & Jamal Ahmed only)
  const [cardLoreMap, setCardLoreMap] = useState<Record<string, PrivilegedCardLore>>({});
  const [readingPatterns, setReadingPatterns] = useState<ReadingPattern[]>([]);
  const [ownerGrant, setOwnerGrant] = useState<StaffGrant | null>(null);
  const [isLoadingVault, setIsLoadingVault] = useState<boolean>(false);

  // Daily Card, Reading History, Theme & Appointments state
  const [dailyDraw, setDailyDraw] = useState<DailyCardDraw | null>(null);
  const [dailyCard, setDailyCard] = useState<TarotCard | null>(null);
  const [readingHistory, setReadingHistory] = useState<ReadingHistoryEntry[]>([]);
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [paymentReturnNotice, setPaymentReturnNotice] = useState<{
    type: 'success' | 'cancelled' | 'error';
    title: string;
    message: string;
  } | null>(null);
  const [selectedThemeId, setSelectedThemeId] = useState<string>(() => loadCardBackTheme('guest'));
  const [uiTheme, setUiTheme] = useState<UiThemeMode>(() => loadUiTheme('guest'));

  // Shared Reading Permalink Modal state
  const [sharedReading, setSharedReading] = useState<ReadingHistoryEntry | null>(null);
  const [isLoadingSharedReading, setIsLoadingSharedReading] = useState<boolean>(false);
  const [sharedReadingError, setSharedReadingError] = useState<string | null>(null);
  const [permalinkDismissed, setPermalinkDismissed] = useState<boolean>(false);
  const [profileSectionRequest, setProfileSectionRequest] = useState<{
    section: 'overview' | 'daily-archive' | 'journaling' | 'orders';
    nonce: number;
  } | null>(null);

  const activeCardBackImage =
    CARD_BACK_THEMES.find((t) => t.id === selectedThemeId)?.image || CARD_BACK_THEMES[0].image;

  const handleSetActiveTab = useCallback((tab: string) => {
    setActiveTabState(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleOpenDailyArchive = useCallback(() => {
    setProfileSectionRequest((prev) => ({
      section: 'daily-archive',
      nonce: (prev?.nonce ?? 0) + 1,
    }));
    setActiveTabState('profile');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleOpenOrdersHistory = useCallback(() => {
    setProfileSectionRequest((prev) => ({
      section: 'orders',
      nonce: (prev?.nonce ?? 0) + 1,
    }));
    setActiveTabState('profile');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Persist cart items locally
  useEffect(() => {
    savePersistedCart(cartItems);
  }, [cartItems]);

  // Keep HTML root class in sync with active UI theme ('stone' dark vs 'celestial' light)
  useEffect(() => {
    applyDocumentUiTheme(uiTheme);
  }, [uiTheme]);

  // Hydrate Instagram 3P OAuth session if signed in via Instagram popup
  useEffect(() => {
    let cancelled = false;
    fetch('/api/auth/instagram/session')
      .then((res) => (res.ok ? res.json() : { user: null }))
      .then((data: { user?: { id?: string; name?: string; username?: string; email?: string; memberSince?: string } | null }) => {
        if (cancelled || !data?.user?.id) return;
        const igSessionUser: User = {
          id: data.user.id,
          name: data.user.name || (data.user.username ? `@${data.user.username}` : 'Instagram Seeker'),
          username: data.user.username,
          email: data.user.email || '',
          isLoggedIn: true,
          emailVerified: false,
          role: 'seeker',
          memberSince: data.user.memberSince || new Date().getFullYear().toString(),
          authProvider: 'instagram',
          hasPasswordProvider: false,
        };
        setInstagramUser(igSessionUser);
        if (!auth.currentUser) {
          setUser(igSessionUser);
          setStaffRole(null);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Listen to Firebase Auth state
  useEffect(() => {
    const resolvePrimaryProvider = (fbUser: FirebaseUser): AuthProviderKind => {
      const providerIds = fbUser.providerData.map((p) => p.providerId);
      if (providerIds.includes('google.com')) return 'google';
      if (providerIds.includes('facebook.com')) return 'facebook';
      if (providerIds.includes('github.com')) return 'github';
      return 'password';
    };

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);

      if (!fbUser) {
        setStaffRole(null);
        setCardLoreMap({});
        setReadingPatterns([]);
        setOwnerGrant(null);
        setUser((prev) => (prev?.authProvider === 'instagram' ? prev : null));
        setAuthReady(true);
        return;
      }

      try {
        const localTheme = loadCardBackTheme(fbUser.uid);
        const localUiTheme = loadUiTheme(fbUser.uid);
        const { selectedThemeId: cloudTheme, uiTheme: cloudUiTheme } = await syncUserProfile(
          fbUser,
          localTheme,
          localUiTheme
        );
        setSelectedThemeId(cloudTheme);
        saveCardBackTheme(fbUser.uid, cloudTheme);
        setUiTheme(cloudUiTheme);
        saveUiTheme(fbUser.uid, cloudUiTheme);
        applyDocumentUiTheme(cloudUiTheme);

        const resolvedRole = await resolveVerifiedStaffRole(fbUser);
        setStaffRole(resolvedRole);

        const hasPasswordProvider = fbUser.providerData.some((p) => p.providerId === 'password');
        const authProvider = resolvePrimaryProvider(fbUser);

        setInstagramUser(null);
        setUser({
          id: fbUser.uid,
          name:
            resolvedRole === 'owner'
              ? 'Ankita Swami'
              : resolvedRole === 'admin'
              ? 'Jamal Ahmed'
              : fbUser.displayName || fbUser.email?.split('@')[0] || 'Seeker',
          email: fbUser.email || '',
          isLoggedIn: true,
          emailVerified: fbUser.emailVerified,
          role: resolvedRole || 'seeker',
          memberSince: new Date().getFullYear().toString(),
          authProvider,
          hasPasswordProvider,
        });

        if (resolvedRole === 'owner' || resolvedRole === 'admin') {
          setIsLoadingVault(true);
          try {
            const [vaultData, grantData] = await Promise.all([
              loadAndSyncPrivilegedVault(fbUser),
              loadOwnerGrant(),
            ]);
            setCardLoreMap(vaultData.cardLoreMap);
            setReadingPatterns(vaultData.readingPatterns);
            setOwnerGrant(grantData);
          } finally {
            setIsLoadingVault(false);
          }
        } else {
          setCardLoreMap({});
          setReadingPatterns([]);
          setOwnerGrant(null);
        }
      } catch (err) {
        console.error('Error hydrating authenticated session:', err);
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, []);

  // Load daily card, reading history, and appointments once auth is ready
  useEffect(() => {
    if (!authReady) return;
    let cancelled = false;

    const hydrateUserData = async () => {
      const uid = firebaseUser?.uid;
      const localKey = uid || instagramUser?.id || 'guest';
      const { draw, card } = getOrCreateDailyCard(localKey);

      if (!cancelled) {
        setDailyDraw(draw);
        setDailyCard(card);
        setSelectedThemeId(loadCardBackTheme(localKey));
        setUiTheme(loadUiTheme(localKey));
      }

      if (uid) {
        try {
          const [cloudReadings, cloudAppts, cloudJournals, cloudOrders] = await Promise.all([
            loadUserReadings(uid),
            loadUserAppointments(uid),
            loadUserJournalEntries(uid),
            loadUserOrders(uid),
          ]);
          if (!cancelled) {
            setOrders(cloudOrders);
          }

          const dailyEntryId = `daily_${draw.date}`;
          const existingCloudDaily = cloudReadings.find((r) => r.id === dailyEntryId);

          if (!existingCloudDaily) {
            const dailyEntry: ReadingHistoryEntry = {
              id: dailyEntryId,
              timestamp: draw.drawnAt,
              spreadType: 'daily',
              spreadName: 'Daily Card Guidance',
              ...(draw.mood ? { mood: draw.mood } : {}),
              drawnCards: [
                {
                  cardId: card.id,
                  cardName: card.name,
                  isReversed: draw.isReversed,
                  positionTitle: 'Card of the Day',
                  image: card.image,
                  arcana: card.arcana,
                  suit: card.suit,
                  element: card.element,
                },
              ],
              dailyInterpretation: draw.interpretation,
            };
            await saveUserReading(uid, dailyEntry);
            if (!cancelled) setReadingHistory([dailyEntry, ...cloudReadings]);
          } else {
            if (existingCloudDaily.mood !== draw.mood) {
              const synced = updateDailyCardMood(localKey, draw.date, existingCloudDaily.mood, draw);
              if (!cancelled && synced) {
                setDailyDraw(synced);
              }
            }
            if (!cancelled) {
              setReadingHistory(cloudReadings);
            }
          }

          if (!cancelled) {
            setAppointments(cloudAppts);
            setJournalEntries(cloudJournals);
          }
        } catch (err) {
          console.error('Error loading Firestore user history:', err);
        }
      } else {
        const existingHistory = loadReadingHistory(localKey);
        const dailyEntryId = `daily_${draw.date}`;
        const existingLocalDaily = existingHistory.find((r) => r.id === dailyEntryId);

        if (!existingLocalDaily) {
          const dailyEntry: ReadingHistoryEntry = {
            id: dailyEntryId,
            timestamp: draw.drawnAt,
            spreadType: 'daily',
            spreadName: 'Daily Card Guidance',
            ...(draw.mood ? { mood: draw.mood } : {}),
            drawnCards: [
              {
                cardId: card.id,
                cardName: card.name,
                isReversed: draw.isReversed,
                positionTitle: 'Card of the Day',
                image: card.image,
                arcana: card.arcana,
                suit: card.suit,
                element: card.element,
              },
            ],
            dailyInterpretation: draw.interpretation,
          };
          const updated = [dailyEntry, ...existingHistory];
          saveReadingHistory(localKey, updated);
          if (!cancelled) setReadingHistory(updated);
        } else {
          if (draw.mood && existingLocalDaily.mood !== draw.mood) {
            const syncedHistory = existingHistory.map((r) =>
              r.id === dailyEntryId ? { ...r, mood: draw.mood } : r
            );
            saveReadingHistory(localKey, syncedHistory);
            if (!cancelled) setReadingHistory(syncedHistory);
          } else if (!cancelled) {
            setReadingHistory(existingHistory);
          }
        }

        if (!cancelled) {
          setAppointments(loadAppointments(localKey));
          setJournalEntries(loadJournalEntries(localKey));
          setOrders(loadOrders(localKey));
        }
      }
    };

    void hydrateUserData();
    return () => {
      cancelled = true;
    };
  }, [authReady, firebaseUser, instagramUser]);

  // Resolve shared reading permalink (?share=... or ?reading=...&s=...)
  useEffect(() => {
    if (permalinkDismissed || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const shareParam = params.get('share');
    const readingParam = params.get('reading');
    const snapshotParam = params.get('s');

    if (!shareParam && !readingParam) return;

    let cancelled = false;

    const resolvePermalink = async () => {
      if (shareParam) {
        setIsLoadingSharedReading(true);
        setSharedReadingError(null);
        try {
          const remoteEntry = await loadSharedReading(shareParam);
          if (!cancelled) {
            if (remoteEntry) {
              setSharedReading(remoteEntry);
            } else {
              setSharedReadingError('This shared reading permalink could not be found or was removed.');
            }
          }
        } catch {
          if (!cancelled) {
            setSharedReadingError('Unable to load this shared reading permalink.');
          }
        } finally {
          if (!cancelled) setIsLoadingSharedReading(false);
        }
        return;
      }

      if (readingParam) {
        const localMatch = readingHistory.find((r) => r.id === readingParam);
        if (localMatch) {
          setSharedReading(localMatch);
          setSharedReadingError(null);
          return;
        }
        if (snapshotParam) {
          const decoded = decodeReadingSnapshot(snapshotParam);
          if (decoded) {
            setSharedReading(decoded);
            setSharedReadingError(null);
            return;
          }
        }
        if (authReady) {
          setSharedReadingError('This reading permalink was not found in your journal.');
        }
      }
    };

    void resolvePermalink();
    return () => {
      cancelled = true;
    };
  }, [authReady, readingHistory, permalinkDismissed]);

  const handleCloseSharedReading = useCallback(() => {
    setPermalinkDismissed(true);
    setSharedReading(null);
    setSharedReadingError(null);
    setIsLoadingSharedReading(false);
    if (typeof window !== 'undefined' && window.location.search) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  const handleGoogleLogin = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
  }, []);

  const handleFacebookLogin = useCallback(async () => {
    await signInWithPopup(auth, facebookProvider);
  }, []);

  const handleGithubLogin = useCallback(async () => {
    await signInWithPopup(auth, githubProvider);
  }, []);

  const handleEmailSignIn = useCallback(async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  }, []);

  const handleEmailRegister = useCallback(
    async (displayName: string, email: string, password: string) => {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      const cleanName = displayName.trim();
      if (cleanName) {
        await updateProfile(cred.user, { displayName: cleanName });
        setUser((prev) => (prev ? { ...prev, name: cleanName } : prev));
      }
      void sendEmailVerification(cred.user).catch(() => {});
    },
    []
  );

  const handleSendPasswordReset = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const handleInstagramSessionUser = useCallback(
    (igSession: { id: string; name: string; username?: string; email?: string; memberSince?: string }) => {
      const nextIgUser: User = {
        id: igSession.id,
        name: igSession.name || (igSession.username ? `@${igSession.username}` : 'Instagram Seeker'),
        username: igSession.username,
        email: igSession.email || '',
        isLoggedIn: true,
        emailVerified: false,
        role: 'seeker',
        memberSince: igSession.memberSince || new Date().getFullYear().toString(),
        authProvider: 'instagram',
        hasPasswordProvider: false,
      };
      setInstagramUser(nextIgUser);
      setStaffRole(null);
      setUser(nextIgUser);
    },
    []
  );

  const handleClaimOwnerAccess = useCallback(async () => {
    if (!firebaseUser) {
      return { claimed: false, message: 'Sign in with Google first.' };
    }
    const role = await claimOwnerAccessWithGrant(firebaseUser);
    if (role === 'owner' || role === 'admin') {
      setStaffRole(role);
      setUser((prev) =>
        prev ? { ...prev, name: 'Ankita Swami', role } : prev
      );
      setIsLoadingVault(true);
      try {
        const [vaultData, grantData] = await Promise.all([
          loadAndSyncPrivilegedVault(firebaseUser),
          loadOwnerGrant(),
        ]);
        setCardLoreMap(vaultData.cardLoreMap);
        setReadingPatterns(vaultData.readingPatterns);
        setOwnerGrant(grantData);
      } finally {
        setIsLoadingVault(false);
      }
      return { claimed: true, message: 'Website Owner access unlocked for Ankita Swami.' };
    }
    return {
      claimed: false,
      message: 'No active Website Owner grant matches your signed-in Google email.',
    };
  }, [firebaseUser]);

  const handleLogout = useCallback(async () => {
    if (auth.currentUser) {
      await signOut(auth);
    }
    if (instagramUser) {
      await fetch('/api/auth/instagram/logout', { method: 'POST' }).catch(() => {});
      setInstagramUser(null);
    }
    setUser(null);
    setStaffRole(null);
    if (activeTab === 'vault') {
      setActiveTabState('overview');
    }
  }, [activeTab, instagramUser]);

  const localBucketKey = firebaseUser?.uid || instagramUser?.id || 'guest';

  const handleSaveReading = useCallback(
    (entry: ReadingHistoryEntry) => {
      setReadingHistory((prev) => [entry, ...prev]);
      if (firebaseUser?.uid) {
        void saveUserReading(firebaseUser.uid, entry);
      } else {
        setReadingHistory((current) => {
          saveReadingHistory(localBucketKey, current);
          return current;
        });
      }
    },
    [firebaseUser, localBucketKey]
  );

  const handleUpdateReading = useCallback(
    (readingId: string, readingResponse: ReadingResponse, mood?: string) => {
      setReadingHistory((prev) => {
        const updated = prev.map((entry) =>
          entry.id === readingId
            ? { ...entry, readingResponse, ...(mood ? { mood } : {}) }
            : entry
        );
        if (!firebaseUser?.uid) {
          saveReadingHistory(localBucketKey, updated);
        }
        return updated;
      });
      if (firebaseUser?.uid) {
        void updateUserReadingSynthesis(firebaseUser.uid, readingId, readingResponse, mood);
      }
    },
    [firebaseUser, localBucketKey]
  );

  const handleUpdateReadingTags = useCallback(
    (readingId: string, tags: string[]) => {
      const normalized = normalizeReadingTags(tags);
      setReadingHistory((prev) => {
        const updated = prev.map((entry) =>
          entry.id === readingId
            ? { ...entry, tags: normalized.length > 0 ? normalized : undefined }
            : entry
        );
        if (!firebaseUser?.uid) {
          saveReadingHistory(localBucketKey, updated);
        }
        return updated;
      });
      if (firebaseUser?.uid) {
        void updateUserReadingTags(firebaseUser.uid, readingId, normalized);
      }
    },
    [firebaseUser, localBucketKey]
  );

  const handleLogDailyMood = useCallback(
    (date: string, mood?: string) => {
      const cleanedMood =
        typeof mood === 'string' && mood.trim() ? mood.trim().slice(0, 60) : undefined;
      const targetId = `daily_${date}`;

      const archivedMatch = loadDailyCardArchive(localBucketKey).find((d) => d.date === date);
      const activeFallbackDraw =
        dailyDraw && dailyDraw.date === date ? dailyDraw : archivedMatch || null;

      updateDailyCardMood(localBucketKey, date, cleanedMood, activeFallbackDraw);

      setDailyDraw((prev) =>
        prev && prev.date === date ? { ...prev, mood: cleanedMood } : prev
      );

      let matchedReadingId = targetId;
      let fallbackReadingEntry: ReadingHistoryEntry | undefined;

      setReadingHistory((prev) => {
        const matchIndex = prev.findIndex(
          (entry) =>
            entry.id === targetId ||
            (entry.spreadType === 'daily' &&
              getLocalDateKey(new Date(entry.timestamp)) === date)
        );

        let updated: ReadingHistoryEntry[];
        if (matchIndex >= 0) {
          matchedReadingId = prev[matchIndex].id;
          fallbackReadingEntry = {
            ...prev[matchIndex],
            mood: cleanedMood,
          };
          updated = prev.map((entry, idx) =>
            idx === matchIndex ? { ...entry, mood: cleanedMood } : entry
          );
        } else if (activeFallbackDraw) {
          const cardObj =
            dailyCard && dailyCard.id === activeFallbackDraw.cardId
              ? dailyCard
              : TAROT_CARDS.find((c) => c.id === activeFallbackDraw.cardId) || null;
          if (cardObj) {
            const newEntry: ReadingHistoryEntry = {
              id: targetId,
              timestamp: activeFallbackDraw.drawnAt,
              spreadType: 'daily',
              spreadName: 'Daily Card Guidance',
              ...(cleanedMood ? { mood: cleanedMood } : {}),
              drawnCards: [
                {
                  cardId: cardObj.id,
                  cardName: cardObj.name,
                  isReversed: activeFallbackDraw.isReversed,
                  positionTitle: 'Card of the Day',
                  image: cardObj.image,
                  arcana: cardObj.arcana,
                  suit: cardObj.suit,
                  element: cardObj.element,
                },
              ],
              dailyInterpretation: activeFallbackDraw.interpretation,
            };
            fallbackReadingEntry = newEntry;
            updated = [newEntry, ...prev];
          } else {
            updated = prev;
          }
        } else {
          updated = prev;
        }

        if (!firebaseUser?.uid) {
          saveReadingHistory(localBucketKey, updated);
        }
        return updated;
      });

      if (firebaseUser?.uid) {
        void updateUserReadingMood(
          firebaseUser.uid,
          matchedReadingId,
          cleanedMood,
          fallbackReadingEntry
        );
      }
    },
    [firebaseUser, localBucketKey, dailyDraw, dailyCard]
  );

  const handleDeleteReading = useCallback(
    (readingId: string) => {
      setReadingHistory((prev) => {
        const updated = prev.filter((entry) => entry.id !== readingId);
        if (!firebaseUser?.uid) {
          saveReadingHistory(localBucketKey, updated);
        }
        return updated;
      });
      if (firebaseUser?.uid) {
        void deleteUserReading(firebaseUser.uid, readingId);
      }
    },
    [firebaseUser, localBucketKey]
  );

  const handleClearHistory = useCallback(() => {
    const currentEntries = [...readingHistory];
    setReadingHistory([]);
    if (firebaseUser?.uid) {
      currentEntries.forEach((entry) => {
        void deleteUserReading(firebaseUser.uid, entry.id);
      });
    } else {
      saveReadingHistory(localBucketKey, []);
    }
  }, [firebaseUser, localBucketKey, readingHistory]);

  const handleBookAppointment = useCallback(
    (appointment: Appointment) => {
      setAppointments((prev) => {
        if (prev.some((a) => a.paymentReference && a.paymentReference === appointment.paymentReference)) {
          return prev;
        }
        const updated = [appointment, ...prev];
        if (!firebaseUser?.uid) {
          saveAppointments(localBucketKey, updated);
        }
        return updated;
      });
      if (firebaseUser?.uid) {
        void saveUserAppointment(firebaseUser.uid, appointment);
      }
    },
    [firebaseUser, localBucketKey]
  );

  const handleOrderCompleted = useCallback(
    (order: OrderRecord) => {
      setOrders((prev) => {
        if (prev.some((o) => o.paymentReference === order.paymentReference || o.id === order.id)) {
          return prev;
        }
        const updated = [order, ...prev];
        if (!firebaseUser?.uid) {
          saveOrders(localBucketKey, updated);
        }
        return updated;
      });
      if (firebaseUser?.uid) {
        void saveUserOrder(firebaseUser.uid, order);
      }
    },
    [firebaseUser, localBucketKey]
  );

  // Verify Stripe Checkout return redirect (?payment=success&session_id=... or ?payment=cancelled)
  useEffect(() => {
    if (!authReady || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const paymentParam = params.get('payment');
    const sessionIdParam = params.get('session_id');
    const kindParam = params.get('kind');

    if (!paymentParam) return;

    const cleanUrl = () => {
      window.history.replaceState({}, '', window.location.pathname);
    };

    if (paymentParam === 'cancelled') {
      setPaymentReturnNotice({
        type: 'cancelled',
        title: 'Checkout Cancelled',
        message: 'You returned before completing payment. No charge was made.',
      });
      cleanUrl();
      return;
    }

    if (paymentParam === 'success' && sessionIdParam) {
      let cancelled = false;
      fetch('/api/payments/verify-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: sessionIdParam }),
      })
        .then(async (res) => {
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            throw new Error(data.error || 'Unable to verify Stripe payment.');
          }
          return data;
        })
        .then((data) => {
          if (cancelled) return;
          const resolvedKind = data.kind || kindParam || 'deck_order';

          if (resolvedKind === 'appointment') {
            let pendingDraft: Record<string, any> = {};
            try {
              const rawDraft = sessionStorage.getItem('ankita_pending_stripe_appointment_v1');
              if (rawDraft) pendingDraft = JSON.parse(rawDraft);
              sessionStorage.removeItem('ankita_pending_stripe_appointment_v1');
            } catch {
              // Ignore storage read errors
            }

            const apptData = data.appointment || pendingDraft;
            const newAppt: Appointment = {
              id: `apt_${sessionIdParam.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(-16)}`,
              serviceId: String(apptData.serviceId || 'srv_60min'),
              serviceName: String(apptData.serviceName || '1-on-1 Tarot Consultation'),
              durationMinutes: Number(apptData.durationMinutes || 60),
              price: Number(data.total || apptData.price || 0),
              date: String(apptData.date || getLocalDateKey()),
              timeSlot: String(apptData.timeSlot || '02:00 PM EST'),
              customerName: String(data.customerName || apptData.customerName || user?.name || 'Seeker'),
              customerEmail: String(data.customerEmail || apptData.customerEmail || user?.email || ''),
              customerPhone: String(apptData.customerPhone || ''),
              notes: apptData.notes ? String(apptData.notes) : undefined,
              status: 'confirmed',
              paymentStatus: 'paid',
              paymentAmount: Number(data.total || apptData.price || 0),
              paymentMethod: String(data.paymentMethod || 'Stripe Checkout'),
              paymentReference: String(data.paymentReference || sessionIdParam),
              nonRefundableAcknowledged: true,
              paidAt: String(data.paidAt || new Date().toISOString()),
              createdAt: new Date().toISOString(),
            };

            handleBookAppointment(newAppt);
            setPaymentReturnNotice({
              type: 'success',
              title: 'Session Payment Verified',
              message: `${newAppt.serviceName} (${newAppt.date} · ${newAppt.timeSlot}) is confirmed. Ref: ${newAppt.paymentReference}.`,
            });
            setActiveTabState('appointment');
          } else {
            let pendingOrder: Record<string, any> = {};
            try {
              const rawOrder = sessionStorage.getItem('ankita_pending_stripe_order_v1');
              if (rawOrder) pendingOrder = JSON.parse(rawOrder);
              sessionStorage.removeItem('ankita_pending_stripe_order_v1');
            } catch {
              // Ignore storage read errors
            }

            const resolvedOrder: OrderRecord = {
              id: String(data.orderId || `ord_${sessionIdParam.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(-12)}`),
              orderNumber: String(data.orderNumber || pendingOrder.orderNumber || `ORD-${Date.now().toString().slice(-6)}`),
              items: Array.isArray(data.items) && data.items.length > 0
                ? data.items
                : Array.isArray(pendingOrder.items)
                ? pendingOrder.items
                : [],
              subtotal: Number(data.subtotal ?? pendingOrder.subtotal ?? data.total ?? 0),
              shipping: Number(data.shipping ?? pendingOrder.shipping ?? 0),
              total: Number(data.total ?? pendingOrder.total ?? 0),
              currency: 'USD',
              customerName: String(data.customerName || pendingOrder.customerName || user?.name || 'Seeker'),
              customerEmail: String(data.customerEmail || pendingOrder.customerEmail || user?.email || ''),
              shippingAddress: data.shippingAddress ||
                pendingOrder.shippingAddress || {
                  street: 'Verified at Checkout',
                  city: 'International',
                  state: '',
                  postalCode: '00000',
                  country: 'US',
                },
              giftNote: data.giftNote || pendingOrder.giftNote,
              status: 'confirmed',
              paymentStatus: 'paid',
              paymentMethod: String(data.paymentMethod || 'Stripe Checkout'),
              paymentReference: String(data.paymentReference || sessionIdParam),
              gatewayMode: 'stripe',
              paidAt: String(data.paidAt || new Date().toISOString()),
              createdAt: String(data.paidAt || new Date().toISOString()),
            };

            if (resolvedOrder.items.length > 0) {
              handleOrderCompleted(resolvedOrder);
            }
            setCartItems([]);
            setPaymentReturnNotice({
              type: 'success',
              title: `Order ${resolvedOrder.orderNumber} Verified`,
              message: `Paid $${resolvedOrder.total}.00 USD via ${resolvedOrder.paymentMethod}. Ref: ${resolvedOrder.paymentReference}.`,
            });
            handleOpenOrdersHistory();
          }
          cleanUrl();
        })
        .catch((err) => {
          if (cancelled) return;
          setPaymentReturnNotice({
            type: 'error',
            title: 'Payment Verification Issue',
            message: err instanceof Error ? err.message : 'Unable to verify payment status.',
          });
          cleanUrl();
        });

      return () => {
        cancelled = true;
      };
    }
  }, [authReady, handleBookAppointment, handleOrderCompleted, handleOpenOrdersHistory, user?.email, user?.name]);

  const handleSaveJournalEntry = useCallback(
    (entry: JournalEntry) => {
      setJournalEntries((prev) => {
        const exists = prev.some((item) => item.id === entry.id);
        const updated = exists
          ? prev.map((item) => (item.id === entry.id ? entry : item))
          : [entry, ...prev];
        if (!firebaseUser?.uid) {
          saveJournalEntries(localBucketKey, updated);
        }
        return updated;
      });
      if (firebaseUser?.uid) {
        void saveUserJournalEntry(firebaseUser.uid, entry);
      }
    },
    [firebaseUser, localBucketKey]
  );

  const handleDeleteJournalEntry = useCallback(
    (entryId: string) => {
      setJournalEntries((prev) => {
        const updated = prev.filter((item) => item.id !== entryId);
        if (!firebaseUser?.uid) {
          saveJournalEntries(localBucketKey, updated);
        }
        return updated;
      });
      if (firebaseUser?.uid) {
        void deleteUserJournalEntry(firebaseUser.uid, entryId);
      }
    },
    [firebaseUser, localBucketKey]
  );

  const handleSelectTheme = useCallback(
    (themeId: string) => {
      setSelectedThemeId(themeId);
      saveCardBackTheme(localBucketKey, themeId);
      if (firebaseUser?.uid) {
        void updateUserThemePreference(firebaseUser.uid, themeId);
      }
    },
    [firebaseUser, localBucketKey]
  );

  const handleSelectUiTheme = useCallback(
    (nextTheme: UiThemeMode) => {
      setUiTheme(nextTheme);
      saveUiTheme(localBucketKey, nextTheme);
      applyDocumentUiTheme(nextTheme);
      if (firebaseUser?.uid) {
        void updateUserUiThemePreference(firebaseUser.uid, nextTheme);
      }
    },
    [firebaseUser, localBucketKey]
  );

  const handleSaveCardLore = useCallback(
    async (lore: PrivilegedCardLore) => {
      if (!firebaseUser?.uid) return;
      const saved = await savePrivilegedCardLore(firebaseUser.uid, lore);
      setCardLoreMap((prev) => ({ ...prev, [saved.cardId]: saved }));
    },
    [firebaseUser]
  );

  const handleDeleteCardLore = useCallback(
    async (cardId: string) => {
      if (!firebaseUser?.uid) return;
      await deletePrivilegedCardLore(cardId);
      setCardLoreMap((prev) => {
        const next = { ...prev };
        delete next[cardId];
        return next;
      });
    },
    [firebaseUser]
  );

  const handleSaveOwnerGrant = useCallback(
    async (ownerEmail: string, displayName: string) => {
      if (!firebaseUser?.uid) return;
      const saved = await saveOwnerGrant(firebaseUser.uid, ownerEmail, displayName, true);
      setOwnerGrant(saved);
    },
    [firebaseUser]
  );

  const handleRequireLogin = (reason: string) => {
    setAuthReason(reason);
    setIsAuthModalOpen(true);
  };

  // Cart operations
  const handleAddToCart = (edition: DeckEdition) => {
    setCartItems((prev) => {
      const existingIndex = prev.findIndex((item) => item.edition.id === edition.id);
      if (existingIndex > -1) {
        return prev.map((item, idx) =>
          idx === existingIndex ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [...prev, { edition, quantity: 1 }];
    });
  };

  const handleUpdateQuantity = (editionId: string, delta: number) => {
    setCartItems((prev) => {
      return prev
        .map((item) => {
          if (item.edition.id === editionId) {
            const newQty = item.quantity + delta;
            return newQty > 0 ? { ...item, quantity: newQty } : null;
          }
          return item;
        })
        .filter(Boolean) as CartItem[];
    });
  };

  const handleRemoveItem = (editionId: string) => {
    setCartItems((prev) => prev.filter((item) => item.edition.id !== editionId));
  };

  const handleClearCart = () => {
    setCartItems([]);
  };

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-[#faf7f0] text-stone-900 dark:bg-stone-950 dark:text-amber-50 font-sans selection:bg-amber-500 selection:text-stone-950 flex flex-col justify-between transition-colors duration-200">
        <div>
          <DisclaimerBanner />
          <Header
            activeTab={activeTab}
            setActiveTab={handleSetActiveTab}
            cartItems={cartItems}
            setIsCartOpen={setIsCartOpen}
            user={user}
            staffRole={staffRole}
            uiTheme={uiTheme}
            onToggleUiTheme={() =>
              handleSelectUiTheme(uiTheme === 'stone' ? 'celestial' : 'stone')
            }
            setIsAuthModalOpen={(open) => {
              setAuthReason(null);
              setIsAuthModalOpen(open);
            }}
          />

          {paymentReturnNotice && (
            <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-4">
              <div
                role="status"
                className={`p-4 rounded-2xl border flex items-start justify-between gap-4 text-xs font-mono ${
                  paymentReturnNotice.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-950/70 border-emerald-600/35 text-emerald-900 dark:text-emerald-200'
                    : paymentReturnNotice.type === 'cancelled'
                    ? 'bg-amber-50 dark:bg-amber-950/70 border-amber-700/30 text-amber-900 dark:text-amber-200'
                    : 'bg-rose-50 dark:bg-rose-950/80 border-rose-500/35 text-rose-900 dark:text-rose-200'
                }`}
              >
                <div className="space-y-0.5">
                  <strong className="block uppercase tracking-wider">{paymentReturnNotice.title}</strong>
                  <span className="font-light">{paymentReturnNotice.message}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setPaymentReturnNotice(null)}
                  className="px-3 py-1 rounded-lg border border-current/25 text-[11px] shrink-0"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          <main>
            {activeTab === 'overview' && (
              <>
                <Hero setActiveTab={handleSetActiveTab} deckBoxImage={deckBoxImg} />
                <DailyCardWidget
                  dailyDraw={dailyDraw}
                  card={dailyCard}
                  cardBackImage={activeCardBackImage}
                  selectedThemeId={selectedThemeId}
                  uiTheme={uiTheme}
                  staffRole={staffRole}
                  verifiedUserId={user?.isLoggedIn && user?.emailVerified ? user.id : undefined}
                  privilegedLore={dailyCard ? cardLoreMap[dailyCard.id] : undefined}
                  onLogMood={handleLogDailyMood}
                  onNavigateTab={handleSetActiveTab}
                  onOpenDailyArchive={handleOpenDailyArchive}
                />
                <DeckOverview
                  onAddToCart={handleAddToCart}
                  setIsCartOpen={setIsCartOpen}
                  cardBackImage={activeCardBackImage}
                  deckBoxImage={deckBoxImg}
                />
              </>
            )}

            {activeTab === 'shuffle-test' && (
              <ShuffleSimulator
                cardBackImage={activeCardBackImage}
                selectedThemeId={selectedThemeId}
              />
            )}

            {activeTab === 'library' && (
              <CardLibrary
                cardBackImage={activeCardBackImage}
                selectedThemeId={selectedThemeId}
                user={user}
                staffRole={staffRole}
                cardLoreMap={cardLoreMap}
                onRequireLogin={handleRequireLogin}
              />
            )}

            {activeTab === 'reading' && (
              <ReadingRoom
                cardBackImage={activeCardBackImage}
                selectedThemeId={selectedThemeId}
                user={user}
                staffRole={staffRole}
                cardLoreMap={cardLoreMap}
                readingPatterns={readingPatterns}
                onRequireLogin={handleRequireLogin}
                onSaveReading={handleSaveReading}
                onUpdateReading={handleUpdateReading}
                onUpdateReadingTags={handleUpdateReadingTags}
              />
            )}

            {activeTab === 'oracle-chat' && <GroundedOracleChat />}

            {activeTab === 'appointment' && (
              <AppointmentBooking
                user={user}
                onRequireLogin={handleRequireLogin}
                appointments={appointments}
                onBookAppointment={handleBookAppointment}
              />
            )}

            {activeTab === 'vault' && (
              <OwnerVault
                user={user}
                staffRole={staffRole}
                selectedThemeId={selectedThemeId}
                cardLoreMap={cardLoreMap}
                readingPatterns={readingPatterns}
                ownerGrant={ownerGrant}
                isLoadingVault={isLoadingVault}
                onSaveCardLore={handleSaveCardLore}
                onDeleteCardLore={handleDeleteCardLore}
                onSaveOwnerGrant={handleSaveOwnerGrant}
                onOpenAuth={() => {
                  setAuthReason(null);
                  setIsAuthModalOpen(true);
                }}
              />
            )}

            {activeTab === 'profile' && (
              <UserProfile
                user={user}
                staffRole={staffRole}
                readingHistory={readingHistory}
                dailyDraw={dailyDraw}
                dailyCard={dailyCard}
                journalEntries={journalEntries}
                orders={orders}
                appointments={appointments}
                onSaveJournalEntry={handleSaveJournalEntry}
                onDeleteJournalEntry={handleDeleteJournalEntry}
                selectedThemeId={selectedThemeId}
                uiTheme={uiTheme}
                onSelectTheme={handleSelectTheme}
                onSelectUiTheme={handleSelectUiTheme}
                onDeleteReading={handleDeleteReading}
                onUpdateReadingTags={handleUpdateReadingTags}
                onClearHistory={handleClearHistory}
                onUpdateDailyMood={handleLogDailyMood}
                onNavigateTab={handleSetActiveTab}
                onOpenAuth={() => {
                  setAuthReason(null);
                  setIsAuthModalOpen(true);
                }}
                onClaimOwnerAccess={handleClaimOwnerAccess}
                onPasswordLinked={() => {
                  setUser((prev) => (prev ? { ...prev, hasPasswordProvider: true } : prev));
                }}
                onLogout={() => {
                  void handleLogout();
                }}
                requestedSection={profileSectionRequest}
              />
            )}
          </main>
        </div>

        <Footer />

        <AuthModal
          isOpen={isAuthModalOpen}
          onClose={() => setIsAuthModalOpen(false)}
          user={user}
          onGoogleLogin={handleGoogleLogin}
          onFacebookLogin={handleFacebookLogin}
          onGithubLogin={handleGithubLogin}
          onInstagramSessionUser={handleInstagramSessionUser}
          onEmailSignIn={handleEmailSignIn}
          onEmailRegister={handleEmailRegister}
          onSendPasswordReset={handleSendPasswordReset}
          onClaimOwnerAccess={handleClaimOwnerAccess}
          onLogout={handleLogout}
          onOpenProfile={() => handleSetActiveTab('profile')}
          onOpenVault={() => handleSetActiveTab('vault')}
          requiredActionReason={authReason}
        />

        <CartDrawer
          isOpen={isCartOpen}
          onClose={() => setIsCartOpen(false)}
          cartItems={cartItems}
          user={user}
          onUpdateQuantity={handleUpdateQuantity}
          onRemoveItem={handleRemoveItem}
          onClearCart={handleClearCart}
          onOrderCompleted={handleOrderCompleted}
          onViewOrders={handleOpenOrdersHistory}
        />

        <SharedReadingModal
          entry={sharedReading}
          isLoading={isLoadingSharedReading}
          errorMessage={sharedReadingError}
          onClose={handleCloseSharedReading}
          onStartNewReading={() => {
            handleCloseSharedReading();
            handleSetActiveTab('reading');
          }}
        />
      </div>
    </ErrorBoundary>
  );
}
