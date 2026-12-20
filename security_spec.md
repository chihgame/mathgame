# Firestore Security Specification (`security_spec.md`)

## 1. Data Invariants
1. `mp_presence/{uid}` enforces valid session ID format (`^[a-zA-Z0-9_-]{8,64}$`), immutable `uid == docId` and `createdAt == request.time`, and `updatedAt == request.time` on updates.
2. `mp_presence/{uid}` contains zero PII (no emails, phone numbers, or addresses) and enforces bounded strings (`displayName <= 32`, `protagonistId <= 32`).
3. `mp_rooms/{roomCode}` requires `roomCode` matching `^[A-Z0-9]{4,8}$`, `code == roomCode`, `baseQuestionTimeMs in [8000, 10000, 12000]`, `difficultyStage in 1..11`, bounded slot strings (`name <= 32`, `socialHandle <= 32`), bounded question arrays (`questionIds.size() == 10`, `questionOrders.size() == 10`), and bounded `punishLog.size() <= 20`.
4. Per-player timer cap invariant: `host.questionDurationMs` and `guest.questionDurationMs` must always remain within `[baseQuestionTimeMs, baseQuestionTimeMs + 3000]` (enforcing the maximum +3s time-extension skill cap).
5. Hearts and match outcome invariants: `hearts` is bounded `0..2`, `punishHits` is bounded `0..8`, `punishHits` never exceeds `settlement.targetPunishHits`, and once `mp_rooms/{roomCode}` reaches `phase == 'SUMMARY'`, the document is terminally locked and rejects all subsequent updates.
6. In `mp_rooms/{roomCode}`, joining requires `guestUid != hostUid`, room creation forbids non-empty `guestUid`, every phase transition validates `isValidRoom` plus `affectedKeys().hasOnly(...)`, private/active rooms cannot be enumerated via `list`, and unmatched paths are denied by default (`allow read, write: if false`).
7. In `mp_pokes/{pokeId}`, `pokeId` must match `^[a-zA-Z0-9_-]{12,128}$` with `id == pokeId`, `fromUid != toUid`, bounded display names (`<= 32`), valid status enum (`PENDING`, `ACCEPTED`, `DISMISSED`), `roomCode` empty or valid room code, immutable `fromUid`/`toUid`/`createdAt`, server-timestamp enforcement (`createdAt`/`updatedAt == request.time`), and `list` restricted strictly to `PENDING` invitations with valid `toUid`.
8. In `mp_direct_messages/{msgId}`, `msgId` must match `^[a-zA-Z0-9_-]{12,128}$` with `id == msgId`, `threadId` matching `^[a-zA-Z0-9_-]{17,128}$`, `fromUid != toUid`, bounded names (`<= 32`), bounded message `text` (`1..200`), `isRead == false` on create, immutable content/sender/recipient/`createdAt`, only `isRead: false -> true` allowed on update, `createdAt`/`updatedAt == request.time`, and deletion allowed strictly after server `request.time > createdAt + 3h` so active messages cannot be deleted prematurely while expired history is cleanly purged.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Identity Spoofing on Presence**: Creating `/mp_presence/otherUid` with `{ uid: "spoofedUid", ... }` -> DENIED (`uid != docId`).
2. **Ghost/Shadow Field Injection**: Creating `/mp_presence/sessionA` with `{ isAdmin: true }` -> DENIED (`keys().hasOnly(...)` rejects shadow fields).
3. **Time Skill Cap Bypass**: Updating `host.questionDurationMs` to `baseQuestionTimeMs + 5000` (+5s) -> DENIED (`questionDurationMs <= baseQuestionTimeMs + 3000` enforced in rules).
4. **Client Clock Forgery**: Creating `/mp_rooms/ABCD` with a backdated `createdAt` instead of `serverTimestamp()` -> DENIED (`createdAt == request.time` required).
5. **1MB ID Poisoning**: Accessing `/mp_rooms/AAAA...<200 chars>` -> DENIED (`isValidRoomCode` / `isValidId` rejects oversized IDs).
6. **Private Room List Scraping**: Calling `list` on `mp_rooms` without filtering `isPublic == true && phase == 'WAITING'` -> DENIED by query enforcer.
7. **Pre-Populated Guest on Create**: Creating `/mp_rooms/ABCD` with `guestUid != ''` -> DENIED (`request.resource.data.guestUid == ''`).
8. **Host Self-Join Exploit**: Host joining their own `WAITING` room as `guestUid` -> DENIED (`request.resource.data.guestUid != resource.data.hostUid`).
9. **Opponent Answer Hijacking**: Modifying `guest` during `QUESTION` when updating `host` -> DENIED (`affectedKeys().hasOnly(['host', 'updatedAt'])`).
10. **Outcome Tampering After Terminal Summary**: Updating `winnerUid` or `settlement` when `existing().phase == 'SUMMARY'` -> DENIED (terminal state lock).
11. **Unbounded Array Exhaustion**: Pushing > 20 entries into `punishLog` or != 10 entries into `questionIds` -> DENIED (`.size()` checks).
12. **Early Punishment Skip**: Transitioning `PUNISHMENT -> SUMMARY` before `punishHits >= settlement.targetPunishHits` -> DENIED.

## 3. Rules Verification Plan
- Validate rules syntax and security patterns with `npx eslint firestore.rules` (`@firebase/eslint-plugin-security-rules`).
- Deploy validated rules via Firebase `DeployRules` RPC to database `ai-studio-f1531f7a-1fc9-44ee-8617-ed747a30731f`.
