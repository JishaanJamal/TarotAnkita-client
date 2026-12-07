import { User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  Appointment,
  JournalEntry,
  OrderRecord,
  PrivilegedCardLore,
  ReadingHistoryEntry,
  ReadingPattern,
  ReadingResponse,
  StaffGrant,
  StaffRoleType,
  UiThemeMode,
} from '../types';
import { normalizeReadingTags } from './readingTags';

export const BOOTSTRAP_ADMIN_EMAIL = 'jamal.ahmed2@gmail.com';
export const OWNER_GRANT_DOC_ID = 'ankita_swami_owner';

const VALID_THEMES = new Set([
  'classic-gold',
  'lunar-obsidian',
  'botanical-emerald',
  'astral-crimson',
]);

function normalizeThemeId(themeId?: string): string {
  return themeId && VALID_THEMES.has(themeId) ? themeId : 'classic-gold';
}

function normalizeUiTheme(uiTheme?: unknown): UiThemeMode {
  return uiTheme === 'celestial' ? 'celestial' : 'stone';
}

export async function syncUserProfile(
  fbUser: FirebaseUser,
  preferredThemeId?: string,
  preferredUiTheme?: UiThemeMode
): Promise<{ selectedThemeId: string; uiTheme: UiThemeMode }> {
  const path = `users/${fbUser.uid}`;
  const userRef = doc(db, 'users', fbUser.uid);

  try {
    const snap = await getDoc(userRef);
    const displayName = (fbUser.displayName || fbUser.email?.split('@')[0] || 'Seeker').slice(0, 100);
    const email = (fbUser.email || '').slice(0, 160);

    if (!snap.exists()) {
      const theme = normalizeThemeId(preferredThemeId);
      const uiTheme = normalizeUiTheme(preferredUiTheme);
      await setDoc(userRef, {
        uid: fbUser.uid,
        displayName,
        email,
        selectedThemeId: theme,
        uiTheme,
        memberSince: new Date().getFullYear().toString(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return { selectedThemeId: theme, uiTheme };
    }

    const existing = snap.data();
    const resolvedTheme = normalizeThemeId(existing?.selectedThemeId || preferredThemeId);
    const resolvedUiTheme = normalizeUiTheme(existing?.uiTheme || preferredUiTheme);
    return { selectedThemeId: resolvedTheme, uiTheme: resolvedUiTheme };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserThemePreference(uid: string, themeId: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      selectedThemeId: normalizeThemeId(themeId),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserUiThemePreference(
  uid: string,
  uiTheme: UiThemeMode
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      uiTheme: normalizeUiTheme(uiTheme),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function resolveVerifiedStaffRole(
  fbUser: FirebaseUser
): Promise<StaffRoleType | null> {
  if (!fbUser.emailVerified || !fbUser.email) return null;
  const emailLower = fbUser.email.toLowerCase();
  const rolePath = `staff_roles/${fbUser.uid}`;

  try {
    const roleSnap = await getDoc(doc(db, 'staff_roles', fbUser.uid));
    if (roleSnap.exists()) {
      const data = roleSnap.data();
      if (data?.active === true && (data?.role === 'owner' || data?.role === 'admin')) {
        return data.role as StaffRoleType;
      }
    }

    if (emailLower === BOOTSTRAP_ADMIN_EMAIL) {
      await setDoc(doc(db, 'staff_roles', fbUser.uid), {
        uid: fbUser.uid,
        email: emailLower,
        displayName: 'Jamal Ahmed',
        role: 'admin',
        grantId: 'bootstrap_admin',
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return 'admin';
    }

    // Auto-resolve Website Owner grant when Ankita Swami signs in with her personal Google email
    try {
      const grantSnap = await getDoc(doc(db, 'staff_grants', OWNER_GRANT_DOC_ID));
      if (grantSnap.exists()) {
        const grantData = grantSnap.data();
        if (
          grantData?.active === true &&
          typeof grantData.email === 'string' &&
          grantData.email.toLowerCase() === emailLower &&
          (grantData.role === 'owner' || grantData.role === 'admin')
        ) {
          await setDoc(doc(db, 'staff_roles', fbUser.uid), {
            uid: fbUser.uid,
            email: emailLower,
            displayName: String(grantData.displayName || 'Ankita Swami').slice(0, 100),
            role: grantData.role,
            grantId: OWNER_GRANT_DOC_ID,
            active: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          return grantData.role as StaffRoleType;
        }
      }
    } catch {
      // Non-staff customers are denied read on non-matching staff_grants; ignore cleanly
    }

    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, rolePath);
  }
}

export async function claimOwnerAccessWithGrant(fbUser: FirebaseUser): Promise<StaffRoleType | null> {
  if (!fbUser.emailVerified || !fbUser.email) {
    throw new Error('Verified Google email is required to claim Website Owner access.');
  }
  const grantPath = `staff_grants/${OWNER_GRANT_DOC_ID}`;
  const rolePath = `staff_roles/${fbUser.uid}`;
  const emailLower = fbUser.email.toLowerCase();

  let grantData: Record<string, unknown> | undefined;
  try {
    const grantSnap = await getDoc(doc(db, 'staff_grants', OWNER_GRANT_DOC_ID));
    if (!grantSnap.exists()) return null;
    grantData = grantSnap.data();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, grantPath);
  }

  if (
    grantData?.active === true &&
    typeof grantData.email === 'string' &&
    grantData.email.toLowerCase() === emailLower &&
    (grantData.role === 'owner' || grantData.role === 'admin')
  ) {
    try {
      await setDoc(doc(db, 'staff_roles', fbUser.uid), {
        uid: fbUser.uid,
        email: emailLower,
        displayName: String(grantData.displayName || 'Ankita Swami').slice(0, 100),
        role: grantData.role,
        grantId: OWNER_GRANT_DOC_ID,
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return grantData.role as StaffRoleType;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, rolePath);
    }
  }

  return null;
}

export async function loadOwnerGrant(): Promise<StaffGrant | null> {
  const path = `staff_grants/${OWNER_GRANT_DOC_ID}`;
  try {
    const snap = await getDoc(doc(db, 'staff_grants', OWNER_GRANT_DOC_ID));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      id: snap.id,
      email: String(d.email || ''),
      displayName: String(d.displayName || 'Ankita Swami'),
      role: d.role === 'admin' ? 'admin' : 'owner',
      active: Boolean(d.active),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveOwnerGrant(
  grantedByUid: string,
  ownerEmail: string,
  displayName = 'Ankita Swami',
  active = true
): Promise<StaffGrant> {
  const normalizedEmail = ownerEmail.trim().toLowerCase().slice(0, 160);
  const safeName = displayName.trim().slice(0, 100) || 'Ankita Swami';
  const path = `staff_grants/${OWNER_GRANT_DOC_ID}`;
  const grantRef = doc(db, 'staff_grants', OWNER_GRANT_DOC_ID);

  try {
    const existingSnap = await getDoc(grantRef);
    if (existingSnap.exists()) {
      await updateDoc(grantRef, {
        email: normalizedEmail,
        displayName: safeName,
        role: 'owner',
        active,
        grantedByUid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(grantRef, {
        id: OWNER_GRANT_DOC_ID,
        email: normalizedEmail,
        displayName: safeName,
        role: 'owner',
        active,
        grantedByUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return {
      id: OWNER_GRANT_DOC_ID,
      email: normalizedEmail,
      displayName: safeName,
      role: 'owner',
      active,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadAndSyncPrivilegedVault(fbUser: FirebaseUser): Promise<{
  cardLoreMap: Record<string, PrivilegedCardLore>;
  readingPatterns: ReadingPattern[];
}> {
  const lorePath = 'privileged_card_lore';
  const patternsPath = 'reading_patterns';

  const cardLoreMap: Record<string, PrivilegedCardLore> = {};
  let readingPatterns: ReadingPattern[] = [];

  try {
    const loreSnap = await getDocs(collection(db, lorePath));
    loreSnap.forEach((docSnap) => {
      const d = docSnap.data();
      cardLoreMap[docSnap.id] = {
        cardId: String(d.cardId || docSnap.id),
        cardName: String(d.cardName || ''),
        completeInfo: String(d.completeInfo || ''),
        symbolism: String(d.symbolism || ''),
        ankitaCommentary: String(d.ankitaCommentary || ''),
        resembles: String(d.resembles || ''),
        astrologicalCorrespondence: String(d.astrologicalCorrespondence || ''),
        cardBackCipher: String(d.cardBackCipher || ''),
        ...(typeof d.customVisualUrl === 'string' && d.customVisualUrl
          ? { customVisualUrl: d.customVisualUrl }
          : {}),
        ...(typeof d.customVisualPrompt === 'string' && d.customVisualPrompt
          ? { customVisualPrompt: d.customVisualPrompt }
          : {}),
        ...(typeof d.customVisualStyle === 'string' && d.customVisualStyle
          ? { customVisualStyle: d.customVisualStyle }
          : {}),
        ...(typeof d.isCustomEntry === 'boolean' ? { isCustomEntry: d.isCustomEntry } : {}),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, lorePath);
  }

  try {
    const patSnap = await getDocs(collection(db, patternsPath));
    readingPatterns = patSnap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: String(d.id || docSnap.id),
        title: String(d.title || ''),
        category: String(d.category || ''),
        spreadFocus: String(d.spreadFocus || ''),
        patternMechanism: String(d.patternMechanism || ''),
        cardSignals: String(d.cardSignals || ''),
        resemblanceGuidance: String(d.resemblanceGuidance || ''),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, patternsPath);
  }

  // If Firestore vault is incomplete, fetch canonical seed catalog from verified server endpoint and persist
  const hasAllSeededCards = Object.keys(cardLoreMap).filter((id) => !id.startsWith('custom_')).length >= 78;
  if (!hasAllSeededCards || readingPatterns.length === 0) {
    const idToken = await fbUser.getIdToken();
    const res = await fetch('/api/staff/vault-catalog', {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!res.ok) {
      throw new Error(`Unable to authorize privileged vault access (HTTP ${res.status}).`);
    }
    const seedPayload: {
      cardLore: Record<string, PrivilegedCardLore>;
      readingPatterns: ReadingPattern[];
    } = await res.json();

    const missingCards = Object.values(seedPayload.cardLore).filter(
      (item) => !cardLoreMap[item.cardId]
    );
    const existingPatternIds = new Set(readingPatterns.map((p) => p.id));
    const missingPatterns = seedPayload.readingPatterns.filter(
      (pat) => !existingPatternIds.has(pat.id)
    );

    // Write missing card lore in chunks of 35
    for (let i = 0; i < missingCards.length; i += 35) {
      const chunk = missingCards.slice(i, i + 35);
      const batch = writeBatch(db);
      for (const item of chunk) {
        batch.set(doc(db, lorePath, item.cardId), {
          cardId: item.cardId.slice(0, 128),
          cardName: item.cardName.slice(0, 120),
          completeInfo: item.completeInfo.slice(0, 4000),
          symbolism: item.symbolism.slice(0, 2000),
          ankitaCommentary: item.ankitaCommentary.slice(0, 2000),
          resembles: item.resembles.slice(0, 2500),
          astrologicalCorrespondence: item.astrologicalCorrespondence.slice(0, 300),
          cardBackCipher: item.cardBackCipher.slice(0, 500),
          updatedByUid: fbUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        cardLoreMap[item.cardId] = item;
      }
      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, lorePath);
      }
    }

    if (missingPatterns.length > 0) {
      const patBatch = writeBatch(db);
      for (const pat of missingPatterns) {
        patBatch.set(doc(db, patternsPath, pat.id), {
          id: pat.id.slice(0, 128),
          title: pat.title.slice(0, 160),
          category: pat.category.slice(0, 80),
          spreadFocus: pat.spreadFocus.slice(0, 160),
          patternMechanism: pat.patternMechanism.slice(0, 3000),
          cardSignals: pat.cardSignals.slice(0, 2000),
          resemblanceGuidance: pat.resemblanceGuidance.slice(0, 2000),
          updatedByUid: fbUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        readingPatterns.push(pat);
      }
      try {
        await patBatch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, patternsPath);
      }
    }
  }

  return { cardLoreMap, readingPatterns };
}

export async function savePrivilegedCardLore(
  uid: string,
  lore: PrivilegedCardLore
): Promise<PrivilegedCardLore> {
  const safeCardId = lore.cardId.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
  const path = `privileged_card_lore/${safeCardId}`;
  const docRef = doc(db, 'privileged_card_lore', safeCardId);

  const normalized: PrivilegedCardLore = {
    cardId: safeCardId,
    cardName: lore.cardName.trim().slice(0, 120),
    completeInfo: lore.completeInfo.trim().slice(0, 4000),
    symbolism: lore.symbolism.trim().slice(0, 2000),
    ankitaCommentary: lore.ankitaCommentary.trim().slice(0, 2000),
    resembles: lore.resembles.trim().slice(0, 2500),
    astrologicalCorrespondence: lore.astrologicalCorrespondence.trim().slice(0, 300),
    cardBackCipher: lore.cardBackCipher.trim().slice(0, 500),
    ...(lore.customVisualUrl ? { customVisualUrl: lore.customVisualUrl.trim().slice(0, 500) } : {}),
    ...(lore.customVisualPrompt ? { customVisualPrompt: lore.customVisualPrompt.trim().slice(0, 1200) } : {}),
    ...(lore.customVisualStyle ? { customVisualStyle: lore.customVisualStyle.trim().slice(0, 80) } : {}),
    ...(typeof lore.isCustomEntry === 'boolean' ? { isCustomEntry: lore.isCustomEntry } : {}),
  };

  try {
    const existingSnap = await getDoc(docRef);
    const mutablePayload: Record<string, unknown> = {
      cardName: normalized.cardName,
      completeInfo: normalized.completeInfo,
      symbolism: normalized.symbolism,
      ankitaCommentary: normalized.ankitaCommentary,
      resembles: normalized.resembles,
      astrologicalCorrespondence: normalized.astrologicalCorrespondence,
      cardBackCipher: normalized.cardBackCipher,
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    };
    if (normalized.customVisualUrl) mutablePayload.customVisualUrl = normalized.customVisualUrl;
    if (normalized.customVisualPrompt) mutablePayload.customVisualPrompt = normalized.customVisualPrompt;
    if (normalized.customVisualStyle) mutablePayload.customVisualStyle = normalized.customVisualStyle;
    if (typeof normalized.isCustomEntry === 'boolean') {
      mutablePayload.isCustomEntry = normalized.isCustomEntry;
    }

    if (existingSnap.exists()) {
      await updateDoc(docRef, mutablePayload);
    } else {
      await setDoc(docRef, {
        cardId: safeCardId,
        ...mutablePayload,
        createdAt: serverTimestamp(),
      });
    }
    return normalized;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deletePrivilegedCardLore(cardId: string): Promise<void> {
  const safeCardId = cardId.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
  const path = `privileged_card_lore/${safeCardId}`;
  try {
    await deleteDoc(doc(db, 'privileged_card_lore', safeCardId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadUserReadings(uid: string): Promise<ReadingHistoryEntry[]> {
  const path = `users/${uid}/readings`;
  try {
    const q = query(collection(db, path), orderBy('timestamp', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      const readingResponse: ReadingResponse | undefined = d.readingText
        ? {
            reading: String(d.readingText),
            keyThemes: Array.isArray(d.keyThemes) ? d.keyThemes : [],
            ankitaBlessing: String(d.ankitaBlessing || ''),
          }
        : undefined;
      const normalizedTags = normalizeReadingTags(d.tags);
      return {
        id: String(d.id || docSnap.id),
        timestamp: String(d.timestamp || ''),
        spreadType: d.spreadType,
        spreadName: String(d.spreadName || ''),
        mood: d.mood ? String(d.mood) : undefined,
        question: d.question ? String(d.question) : undefined,
        tags: normalizedTags.length > 0 ? normalizedTags : undefined,
        drawnCards: Array.isArray(d.drawnCards) ? d.drawnCards : [],
        readingResponse,
        dailyInterpretation: d.dailyInterpretation ? String(d.dailyInterpretation) : undefined,
      } as ReadingHistoryEntry;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveUserReading(uid: string, entry: ReadingHistoryEntry): Promise<void> {
  const safeId = entry.id.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
  const path = `users/${uid}/readings/${safeId}`;
  try {
    const payload: Record<string, unknown> = {
      id: safeId,
      userId: uid,
      timestamp: entry.timestamp.slice(0, 40),
      spreadType: entry.spreadType,
      spreadName: entry.spreadName.slice(0, 120),
      drawnCards: entry.drawnCards.slice(0, 10),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (entry.mood) payload.mood = entry.mood.slice(0, 60);
    if (entry.question) payload.question = entry.question.slice(0, 600);
    const normalizedTags = normalizeReadingTags(entry.tags);
    if (normalizedTags.length > 0) payload.tags = normalizedTags;
    if (entry.dailyInterpretation) {
      payload.dailyInterpretation = entry.dailyInterpretation.slice(0, 2500);
    }
    if (entry.readingResponse) {
      payload.readingText = entry.readingResponse.reading.slice(0, 8000);
      payload.keyThemes = entry.readingResponse.keyThemes.slice(0, 8);
      payload.ankitaBlessing = entry.readingResponse.ankitaBlessing.slice(0, 1000);
    }
    await setDoc(doc(db, `users/${uid}/readings`, safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateUserReadingSynthesis(
  uid: string,
  readingId: string,
  readingResponse: ReadingResponse,
  mood?: string
): Promise<void> {
  const safeId = readingId.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
  const path = `users/${uid}/readings/${safeId}`;
  try {
    const updatePayload: Record<string, unknown> = {
      readingText: readingResponse.reading.slice(0, 8000),
      keyThemes: readingResponse.keyThemes.slice(0, 8),
      ankitaBlessing: readingResponse.ankitaBlessing.slice(0, 1000),
      updatedAt: serverTimestamp(),
    };
    if (mood) updatePayload.mood = mood.slice(0, 60);
    await updateDoc(doc(db, `users/${uid}/readings`, safeId), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserReadingTags(
  uid: string,
  readingId: string,
  tags: string[]
): Promise<void> {
  const safeId = readingId.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
  const path = `users/${uid}/readings/${safeId}`;
  try {
    await updateDoc(doc(db, `users/${uid}/readings`, safeId), {
      tags: normalizeReadingTags(tags),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserReadingMood(
  uid: string,
  readingId: string,
  mood?: string,
  fallbackEntry?: ReadingHistoryEntry
): Promise<void> {
  const safeId = readingId.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
  const path = `users/${uid}/readings/${safeId}`;
  const safeMood = typeof mood === 'string' && mood.trim() ? mood.trim().slice(0, 60) : '';
  const docRef = doc(db, `users/${uid}/readings`, safeId);

  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      await updateDoc(docRef, {
        mood: safeMood,
        updatedAt: serverTimestamp(),
      });
    } else if (fallbackEntry) {
      await saveUserReading(uid, {
        ...fallbackEntry,
        id: safeId,
        mood: safeMood || undefined,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteUserReading(uid: string, readingId: string): Promise<void> {
  const safeId = readingId.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
  const path = `users/${uid}/readings/${safeId}`;
  try {
    await deleteDoc(doc(db, `users/${uid}/readings`, safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadUserAppointments(uid: string): Promise<Appointment[]> {
  const path = `users/${uid}/appointments`;
  try {
    const q = query(collection(db, path), orderBy('date', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: String(d.id || docSnap.id),
        serviceId: String(d.serviceId || ''),
        serviceName: String(d.serviceName || ''),
        durationMinutes: Number(d.durationMinutes || 30),
        price: Number(d.price || 0),
        date: String(d.date || ''),
        timeSlot: String(d.timeSlot || ''),
        customerName: String(d.customerName || ''),
        customerEmail: String(d.customerEmail || ''),
        customerPhone: String(d.customerPhone || ''),
        notes: d.notes ? String(d.notes) : undefined,
        status: (d.status as Appointment['status']) || 'confirmed',
        paymentStatus: (d.paymentStatus as Appointment['paymentStatus']) || undefined,
        paymentAmount: typeof d.paymentAmount === 'number' ? d.paymentAmount : undefined,
        paymentMethod: d.paymentMethod ? String(d.paymentMethod) : undefined,
        paymentReference: d.paymentReference ? String(d.paymentReference) : undefined,
        nonRefundableAcknowledged:
          typeof d.nonRefundableAcknowledged === 'boolean'
            ? d.nonRefundableAcknowledged
            : undefined,
        paidAt: d.paidAt ? String(d.paidAt) : undefined,
        createdAt: String(d.paidAt || d.date || ''),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveUserAppointment(uid: string, appt: Appointment): Promise<void> {
  const safeId = appt.id.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
  const path = `users/${uid}/appointments/${safeId}`;
  try {
    const payload: Record<string, unknown> = {
      id: safeId,
      userId: uid,
      serviceId: appt.serviceId.slice(0, 64),
      serviceName: appt.serviceName.slice(0, 120),
      durationMinutes: appt.durationMinutes,
      price: appt.price,
      date: appt.date.slice(0, 20),
      timeSlot: appt.timeSlot.slice(0, 32),
      customerName: appt.customerName.slice(0, 100),
      customerEmail: (appt.customerEmail || 'seeker@ankitaswamitarot.com').slice(0, 160),
      customerPhone: (appt.customerPhone || '').slice(0, 32),
      status: appt.status,
      paymentStatus: appt.paymentStatus || 'paid',
      paymentAmount: typeof appt.paymentAmount === 'number' ? appt.paymentAmount : appt.price,
      paymentMethod: (appt.paymentMethod || 'Card').slice(0, 40),
      paymentReference: (appt.paymentReference || safeId).slice(0, 128),
      nonRefundableAcknowledged: Boolean(appt.nonRefundableAcknowledged),
      paidAt: (appt.paidAt || new Date().toISOString()).slice(0, 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (appt.notes) payload.notes = appt.notes.slice(0, 1000);
    await setDoc(doc(db, `users/${uid}/appointments`, safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function loadUserOrders(uid: string): Promise<OrderRecord[]> {
  const path = `users/${uid}/orders`;
  try {
    const q = query(collection(db, path), orderBy('paidAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      const addr = (d.shippingAddress || {}) as Record<string, unknown>;
      return {
        id: String(d.id || docSnap.id),
        orderNumber: String(d.orderNumber || docSnap.id),
        items: Array.isArray(d.items) ? d.items : [],
        subtotal: Number(d.subtotal || 0),
        shipping: Number(d.shipping || 0),
        total: Number(d.total || 0),
        currency: 'USD',
        customerName: String(d.customerName || ''),
        customerEmail: String(d.customerEmail || ''),
        shippingAddress: {
          street: String(addr.street || ''),
          city: String(addr.city || ''),
          state: String(addr.state || ''),
          postalCode: String(addr.postalCode || ''),
          country: String(addr.country || ''),
        },
        giftNote: d.giftNote ? String(d.giftNote) : undefined,
        status: (d.status as OrderRecord['status']) || 'confirmed',
        paymentStatus: 'paid',
        paymentMethod: String(d.paymentMethod || 'Card'),
        paymentReference: String(d.paymentReference || docSnap.id),
        gatewayMode: d.gatewayMode === 'stripe' ? 'stripe' : 'direct_gateway',
        paidAt: String(d.paidAt || ''),
        createdAt: String(d.paidAt || ''),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveUserOrder(uid: string, order: OrderRecord): Promise<void> {
  const safeId = order.id.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
  const path = `users/${uid}/orders/${safeId}`;
  try {
    const cleanItems = order.items.slice(0, 20).map((item) => ({
      editionId: String(item.editionId || '').slice(0, 64),
      name: String(item.name || '').slice(0, 120),
      unitPrice: Number(item.unitPrice || 0),
      quantity: Number(item.quantity || 1),
      lineTotal: Number(item.lineTotal || 0),
    }));

    const payload: Record<string, unknown> = {
      id: safeId,
      userId: uid,
      orderNumber: order.orderNumber.slice(0, 40),
      items: cleanItems,
      subtotal: Number(order.subtotal || 0),
      shipping: Number(order.shipping || 0),
      total: Number(order.total || 0),
      currency: 'USD',
      customerName: order.customerName.trim().slice(0, 100) || 'Seeker',
      customerEmail: (order.customerEmail || 'seeker@ankitaswamitarot.com').trim().slice(0, 160),
      shippingAddress: {
        street: (order.shippingAddress?.street || '').trim().slice(0, 180),
        city: (order.shippingAddress?.city || '').trim().slice(0, 80),
        state: (order.shippingAddress?.state || '').trim().slice(0, 80),
        postalCode: (order.shippingAddress?.postalCode || '').trim().slice(0, 24),
        country: (order.shippingAddress?.country || '').trim().slice(0, 80),
      },
      status: order.status || 'confirmed',
      paymentStatus: 'paid',
      paymentMethod: (order.paymentMethod || 'Card').slice(0, 40),
      paymentReference: (order.paymentReference || safeId).slice(0, 128),
      gatewayMode: order.gatewayMode === 'stripe' ? 'stripe' : 'direct_gateway',
      paidAt: (order.paidAt || new Date().toISOString()).slice(0, 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (order.giftNote?.trim()) {
      payload.giftNote = order.giftNote.trim().slice(0, 500);
    }

    await setDoc(doc(db, `users/${uid}/orders`, safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function getDeterministicShareId(uid: string, readingId: string): string {
  const safeUid = uid.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 16);
  const safeReadingId = readingId.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 96);
  return `sr_${safeUid}_${safeReadingId}`.slice(0, 128);
}

function sanitizeDrawnCardsForFirestore(entry: ReadingHistoryEntry) {
  return entry.drawnCards.slice(0, 10).map((c) => {
    const obj: Record<string, unknown> = {
      cardId: String(c.cardId || '').slice(0, 128),
      cardName: String(c.cardName || '').slice(0, 120),
      isReversed: Boolean(c.isReversed),
      positionTitle: String(c.positionTitle || '').slice(0, 120),
      image: String(c.image || '').slice(0, 500),
    };
    if (c.arcana) obj.arcana = c.arcana;
    if (c.suit) obj.suit = c.suit;
    if (c.element) obj.element = String(c.element).slice(0, 60);
    return obj;
  });
}

export async function publishSharedReading(
  uid: string,
  entry: ReadingHistoryEntry
): Promise<string> {
  const shareId = getDeterministicShareId(uid, entry.id);
  const safeReadingId = entry.id.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
  const path = `shared_readings/${shareId}`;
  const shareRef = doc(db, 'shared_readings', shareId);

  try {
    const existingSnap = await getDoc(shareRef);
    const mutableFields: Record<string, unknown> = {
      timestamp: entry.timestamp.slice(0, 40),
      spreadType: entry.spreadType,
      spreadName: entry.spreadName.slice(0, 120),
      drawnCards: sanitizeDrawnCardsForFirestore(entry),
      updatedAt: serverTimestamp(),
    };
    if (entry.mood) mutableFields.mood = entry.mood.slice(0, 60);
    if (entry.question) mutableFields.question = entry.question.slice(0, 600);
    if (entry.dailyInterpretation) {
      mutableFields.dailyInterpretation = entry.dailyInterpretation.slice(0, 2500);
    }
    if (entry.readingResponse) {
      mutableFields.readingText = entry.readingResponse.reading.slice(0, 8000);
      mutableFields.keyThemes = entry.readingResponse.keyThemes.slice(0, 8);
      mutableFields.ankitaBlessing = entry.readingResponse.ankitaBlessing.slice(0, 1000);
    }

    if (existingSnap.exists()) {
      await updateDoc(shareRef, mutableFields);
    } else {
      await setDoc(shareRef, {
        id: shareId,
        ownerUid: uid,
        sourceReadingId: safeReadingId,
        ...mutableFields,
        createdAt: serverTimestamp(),
      });
    }
    return shareId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadSharedReading(shareId: string): Promise<ReadingHistoryEntry | null> {
  if (!/^[a-zA-Z0-9_\-]{1,128}$/.test(shareId)) {
    return null;
  }
  const path = `shared_readings/${shareId}`;
  try {
    const snap = await getDoc(doc(db, 'shared_readings', shareId));
    if (!snap.exists()) return null;
    const d = snap.data();
    const readingResponse: ReadingResponse | undefined = d.readingText
      ? {
          reading: String(d.readingText),
          keyThemes: Array.isArray(d.keyThemes) ? d.keyThemes : [],
          ankitaBlessing: String(d.ankitaBlessing || ''),
        }
      : undefined;
    return {
      id: String(d.sourceReadingId || d.id || shareId),
      timestamp: String(d.timestamp || ''),
      spreadType: d.spreadType,
      spreadName: String(d.spreadName || ''),
      mood: d.mood ? String(d.mood) : undefined,
      question: d.question ? String(d.question) : undefined,
      drawnCards: Array.isArray(d.drawnCards) ? d.drawnCards : [],
      readingResponse,
      dailyInterpretation: d.dailyInterpretation ? String(d.dailyInterpretation) : undefined,
    } as ReadingHistoryEntry;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function loadUserJournalEntries(uid: string): Promise<JournalEntry[]> {
  const path = `users/${uid}/journal_entries`;
  try {
    const q = query(collection(db, path), orderBy('updatedAtIso', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: String(d.id || docSnap.id),
        dateKey: String(d.dateKey || ''),
        promptId: typeof d.promptId === 'string' && d.promptId ? d.promptId : undefined,
        promptTitle: String(d.promptTitle || 'Daily Reflection'),
        promptQuestion: String(d.promptQuestion || ''),
        responseText: String(d.responseText || ''),
        emotion: typeof d.emotion === 'string' && d.emotion ? d.emotion : undefined,
        cardIds: Array.isArray(d.cardIds) ? d.cardIds.map(String) : [],
        cardNames: Array.isArray(d.cardNames) ? d.cardNames.map(String) : [],
        updatedAt: String(d.updatedAtIso || new Date().toISOString()),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveUserJournalEntry(uid: string, entry: JournalEntry): Promise<void> {
  const safeId = entry.id.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
  const path = `users/${uid}/journal_entries/${safeId}`;
  const docRef = doc(db, `users/${uid}/journal_entries`, safeId);

  try {
    const existingSnap = await getDoc(docRef);
    const cardIds = entry.cardIds
      .map((id) => String(id).trim().slice(0, 128))
      .filter(Boolean)
      .slice(0, 10);
    const cardNames = entry.cardNames
      .map((name) => String(name).trim().slice(0, 120))
      .filter(Boolean)
      .slice(0, 10);

    const mutableFields: Record<string, unknown> = {
      promptTitle: entry.promptTitle.trim().slice(0, 160) || 'Daily Reflection',
      promptQuestion: entry.promptQuestion.trim().slice(0, 600) || 'Reflect on today’s tarot energy.',
      responseText: entry.responseText.trim().slice(0, 8000),
      cardIds,
      cardNames,
      updatedAtIso: (entry.updatedAt || new Date().toISOString()).slice(0, 40),
      updatedAt: serverTimestamp(),
    };
    if (entry.promptId) mutableFields.promptId = entry.promptId.trim().slice(0, 128);
    if (entry.emotion) mutableFields.emotion = entry.emotion.trim().slice(0, 60);

    if (existingSnap.exists()) {
      await updateDoc(docRef, mutableFields);
    } else {
      await setDoc(docRef, {
        id: safeId,
        userId: uid,
        dateKey: entry.dateKey.trim().slice(0, 20),
        ...mutableFields,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteUserJournalEntry(uid: string, entryId: string): Promise<void> {
  const safeId = entryId.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
  const path = `users/${uid}/journal_entries/${safeId}`;
  try {
    await deleteDoc(doc(db, `users/${uid}/journal_entries`, safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
