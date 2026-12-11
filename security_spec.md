# BD FC PRO — Security Specification (Phase 0 TDD)

## 1. Data Invariants

1. **PII Isolation**: `/users/{userId}` documents contain private user metadata (`email`, `displayName`) and are readable/writable ONLY by `userId == request.auth.uid` (verified) or a verified league Admin (`isAdmin()`).
2. **Master Gate Ownership**: Every league subcollection (`/leagues/{leagueId}/clubs`, `players`, `matches`, `offers`, `news`) derives authorization from its parent `/leagues/{leagueId}` document (`ownerId == request.auth.uid`), ensuring instant revocation and zero orphaned subcollection writes (`existsAfter` atomicity on create).
3. **Squad Cap Invariant**: `Club.activePlayerIds` is strictly bounded to `.size() <= 5`, and `Club.form` is strictly bounded to `.size() <= 5` with allowed enum values (`W`, `D`, `L`).
4. **Terminal State Locking**: Once a `Match` reaches `status == 'COMPLETED'` or a `TransferOffer` leaves `status == 'PENDING'`, non-admin users cannot mutate or reverse the outcome.
5. **Temporal Integrity**: `createdAt` must strictly equal `request.time` on document creation and remain immutable on updates; `updatedAt` must strictly equal `request.time` on updates.
6. **Verified Identity**: All write operations require `request.auth.token.email_verified == true`.
7. **Admin Bootstrapping**: Admin checks verify `request.auth.token.email == 'bashar424242@gmail.com' && request.auth.token.email_verified == true` OR membership in `/admins/{uid}` (never trusting client-supplied role fields).

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return `PERMISSION_DENIED`)

1. **Identity Spoofing on League Create**: Creating `/leagues/league-victim` with `ownerId: "victim-uid"` while authenticated as `attacker-uid`.
2. **Shadow Field Injection on Club Update**: Updating a club's `budget` while injecting an undeclared ghost key `isAdmin: true`.
3. **Email Spoofing Admin Bypass**: Accessing another user's `/users/victim-uid` with `email: "bashar424242@gmail.com"` when `email_verified: false`.
4. **PII Blanket Read**: Attempting `get` on `/users/victim-uid` as an authenticated non-owner user.
5. **Unscoped List Query Scraping**: Attempting `list` on `/leagues` without scoping `ownerId == request.auth.uid`.
6. **Resource Poisoning via Oversized ID**: Creating `/leagues/league-user/players/<200-char-invalid-id>` with illegal characters or length > 128.
7. **Array Overflow (Squad Cap Violation)**: Updating a `Club` with `activePlayerIds` containing 6 elements (exceeding the 5 active player limit).
8. **Value Poisoning on Whitelisted Key**: Updating `Player.ovr` to `"999"` (wrong type) or `Player.name` to a 500-character string.
9. **Terminal State Tampering (Match)**: Updating a `COMPLETED` match's `homeScore` from `2` to `5` as a non-admin user.
10. **Terminal State Tampering (Offer)**: Changing an `ACCEPTED` transfer offer back to `PENDING` as a non-admin user.
11. **Client Timestamp Forgery**: Creating a `NewsItem` with a backdated client timestamp instead of `request.time`.
12. **Immortal Field Mutation**: Changing `ownerId` or `createdAt` during a `Club` update.
