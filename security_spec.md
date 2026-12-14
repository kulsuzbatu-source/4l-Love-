# Security Specification — Dörtlü Love Firestore Rules

## 1. Data Invariants
1. Every document write requires an authenticated user with a verified email (`request.auth != null && request.auth.token.email_verified == true`).
2. All path IDs (`roomId`, `memberUid`, `profileId`, `messageId`, `memoryId`, `eventId`) must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.
3. A user cannot read or write room subcollections (`profiles`, `messages`, `cinemaMessages`, `memories`, `gameAnswers`, `events`) unless they have a verified membership record at `/rooms/{roomId}/members/{request.auth.uid}` (Master Gate).
4. A user can only create `/rooms/{roomId}/members/{request.auth.uid}` if `pinAttempt` matches the parent room's `roomPin`, preventing unauthorized users from joining private rooms without the 4-digit PIN.
5. Room `ownerId` is immutable after room creation and must equal `request.auth.uid` on creation.
6. All `createdAt` / `joinedAt` / `updatedAt` timestamps must match `request.time`.
7. Author/sender UID fields (`senderUid`, `authorUid`, `uid`) must strictly equal `request.auth.uid` on creation and remain immutable.
8. Every string and list field is strictly bounded in size, and every write enforces exact allowed keys via `hasAll` / `hasOnly` and `affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated read/write**: Unauthenticated client reading `/rooms/dortlu-main`.
2. **Unverified email write**: Authenticated user with `email_verified: false` creating a room.
3. **Invalid path ID poisoning**: Creating `/rooms/invalid$$room!!` or >128 char ID.
4. **Wrong PIN room join**: Creating `/rooms/dortlu-main/members/{uid}` with `pinAttempt: "0000"` when `roomPin` is `"1453"`.
5. **Membership spoofing**: Creating `/rooms/dortlu-main/members/other_uid` as `attacker_uid`.
6. **Shadow / ghost field injection**: Creating a group message with extra field `isAdmin: true`.
7. **Author UID spoofing**: Creating a group message with `senderUid: "victim_uid"`.
8. **Immutable ownerId tampering**: Updating `/rooms/dortlu-main` to change `ownerId` to attacker UID.
9. **Non-member subcollection scraping**: Listing `/rooms/dortlu-main/messages` without an entry in `members`.
10. **Member list scraping**: Listing `/rooms/dortlu-main/members` as a non-owner member.
11. **Oversized string DoS**: Creating a group message with 5,000-character `text`.
12. **Forged client timestamp**: Creating a memory with `createdAt` set to a past timestamp instead of `request.time`.
