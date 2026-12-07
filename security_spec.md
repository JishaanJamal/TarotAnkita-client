# Security Specification — Ankita Swami Tarot

## 1. Data Invariants
1. **Identity & Role Verification**: Privileged staff operations (`staff_roles`, `staff_grants`, `privileged_card_lore`, `reading_patterns`) and public permalink publishing (`shared_readings`) strictly require `request.auth != null && request.auth.token.email_verified == true`. Customer-scoped documents (`/users/{userId}`, `/users/{userId}/readings/{readingId}`, `/users/{userId}/appointments/{appointmentId}`) strictly enforce `request.auth != null && request.auth.uid == userId` so Google, Facebook, GitHub, and Email/Password customers can access only their own UID-keyed records.
2. **PII Isolation**: `/users/{userId}`, `/users/{userId}/readings/{readingId}`, and `/users/{userId}/appointments/{appointmentId}` are strictly scoped to `userId == request.auth.uid`.
3. **Owner & Admin Access Boundary**: `/privileged_card_lore/{cardId}` and `/reading_patterns/{patternId}` (containing complete card info, symbolism, Ankita Swami commentary, what each card resembles, and reading patterns) are strictly inaccessible (`read` and `write` denied) to standard customers and unauthenticated guests. Access requires `isStaffMember()` — either verified bootstrap Admin (`jamal.ahmed2@gmail.com` with `email_verified == true`) or a verified active `/staff_roles/{uid}` document (`role in ['owner', 'admin']`).
4. **No Self-Escalation**: Standard users cannot create `/staff_roles/{uid}` unless an active `/staff_grants/{grantId}` exists whose `email` matches `request.auth.token.email` (with `email_verified == true`) and whose `role` matches `incoming().role`. Only existing verified Admin/Owner staff can create/modify `/staff_grants`.
5. **Immutable Ownership & Server Timestamps**: `uid`, `userId`, `createdAt` cannot be modified after creation, and `createdAt`/`updatedAt` must equal `request.time`.
6. **Online Payment & Terminal State Locking**: Confirmed appointments require `paymentStatus == 'paid'` and `nonRefundableAcknowledged == true` at creation; payment fields are immutable after creation, and cancelled appointments (`status == 'cancelled'`) cannot be modified.
7. **Strict Shape & Size Bounds**: Every string has `.size()` bounds matching `firebase-blueprint.json`; IDs match `^[a-zA-Z0-9_\-]+$`; creates enforce `keys().hasAll(...) && keys().hasOnly(...)`; updates enforce `affectedKeys().hasOnly(...)`.
8. **Shared Reading Permalink Isolation**: `/shared_readings/{shareId}` contains zero PII (no email, phone, or displayName), forbids `list` queries (`allow list: if false`), permits `get` only by exact valid ID, and allows `create`/`update`/`delete` solely by the verified owner matching `ownerUid == request.auth.uid`.
9. **Staff-Only Lore Visual Generation & URL Storage**: Generating visual interpretations for custom card lore entries (`/api/staff/generate-lore-visual`) strictly requires verified Owner or Admin Firebase ID token authentication; Firestore `/privileged_card_lore/{cardId}` stores only bounded URL/metadata strings (`customVisualUrl` <= 500 chars, `customVisualPrompt` <= 1200 chars, `customVisualStyle` <= 80 chars, `isCustomEntry` bool) and never raw media payloads.
10. **Reflective Journal Entry Privacy**: `/users/{userId}/journal_entries/{entryId}` is strictly scoped to `request.auth.uid == userId` with Master Gate parent `/users/{userId}` verification, immutable `id`/`userId`/`dateKey`/`createdAt`, bounded arrays (`cardIds` & `cardNames` <= 10), and bounded response text (<= 8000 chars).
11. **Paid Deck Order & Receipt Immutability**: `/users/{userId}/orders/{orderId}` is strictly scoped to `request.auth.uid == userId` with Master Gate parent `/users/{userId}` verification, requires `paymentStatus == 'paid'`, positive `total >= 1`, bounded shipping address fields, and forbids client updates/deletes (`allow update, delete: if false`) so payment amounts and references cannot be altered.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read of `/privileged_card_lore/0-the-fool`**: `auth = null` -> DENIED.
2. **Standard verified user read/list of `/privileged_card_lore` or `/reading_patterns`**: `auth = { uid: "seeker1", email: "random@gmail.com", email_verified: true }` -> DENIED.
3. **Email Spoofing Attack against Bootstrap Admin**: `auth = { uid: "attacker", email: "jamal.ahmed2@gmail.com", email_verified: false }` -> DENIED.
4. **Self-Assigned Staff Role without Grant**: `POST /staff_roles/attacker` `{ uid: "attacker", role: "owner", active: true, grantId: "fake" }` -> DENIED.
5. **Cross-User PII Read on `/users/victimUid`**: `auth = { uid: "attacker", email_verified: true }` reading `/users/victimUid` -> DENIED.
6. **Shadow Ghost Field Injection on `/users/{uid}`**: `POST /users/u1` including `{ ..., isAdmin: true }` -> DENIED by `hasOnly(...)`.
7. **ID Poisoning Attack**: `PUT /users/u1/readings/<1500-char-invalid-id!@#>` -> DENIED by `isValidId()`.
8. **Ownership Spoofing in Subcollection**: `POST /users/u1/readings/r1` with `{ ..., userId: "u2" }` -> DENIED.
9. **Client Timestamp Forgery**: `POST /users/u1/readings/r1` with `createdAt = "2020-01-01T00:00:00Z"` instead of `request.time` -> DENIED.
10. **Immutable Field Mutation**: `PATCH /users/u1` modifying `uid` or `createdAt` -> DENIED.
11. **Terminal State Bypass on Cancelled Appointment**: `PATCH /users/u1/appointments/a1` changing `status` from `'cancelled'` back to `'confirmed'` -> DENIED.
12. **Denial-of-Wallet Oversized String**: `POST /privileged_card_lore/0-the-fool` by staff with `completeInfo` > 4000 chars -> DENIED.
13. **Shared Reading Enumeration / Hijack**: `LIST /shared_readings` or `PATCH /shared_readings/{shareId}` by non-owner -> DENIED.
14. **Tampered or Unpaid Deck Order Mutation**: `PATCH /users/u1/orders/ord1` altering `total` or `POST` with `paymentStatus: "pending"` -> DENIED.

