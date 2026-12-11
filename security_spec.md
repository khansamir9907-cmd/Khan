# Security Specification: Khan Tournament

## 1. Data Invariants
1. **Identity & Role Integrity**: Users registering at `/users/{uid}` MUST have `uid == request.auth.uid`, `role == 'player'`, `walletBalance == 0`, `isBanned == false`, and `email_verified == true`. Players can never self-assign `'admin'` or inflate their own `walletBalance`.
2. **PII Isolation**: `/users/{uid}` contains `email`, `phone`, `pinHash`, and `walletBalance`. Only `isOwner(uid)` or `isAdmin()` may `get` a user document, and only `isAdmin()` may `list` `/users`.
3. **Room Credential Gate**: `/tournaments/{tournamentId}/room_info/{docId}` holds Free Fire Custom Room ID and Password. Read access is denied unless `isAdmin()` OR `exists(/tournaments/{tournamentId}/participants/{request.auth.uid})`.
4. **Atomic Entry Fee & Slot Enforcement**: Joining a tournament requires an atomic batch creating `/tournaments/{tournamentId}/participants/{uid}`, incrementing `tournaments/{tournamentId}.filledSlots` by 1 (bounded by `maxSlots`), and deducting exactly `tournament.entryFee` from `/users/{uid}.walletBalance` (never `< 0`).
5. **Atomic Withdrawal & Balance Guard**: Requesting a withdrawal requires an atomic batch creating `/withdrawals/{withdrawalId}` (`status == 'pending'`) and deducting `withdrawal.amount` from `/users/{uid}.walletBalance`.
6. **Admin Payment Verification**: Only `isAdmin()` can approve/reject `/deposits/{depositId}` or mark `/withdrawals/{withdrawalId}` as paid, and only `isAdmin()` can mutate `/app_settings/{settingId}`, publish room credentials, or award match prizes.
7. **Temporal & Immutable Field Integrity**: `createdAt` must equal `request.time` on creation and never change on update. `updatedAt` must equal `request.time` on write.

## 2. The "Dirty Dozen" Payloads (Attack Vectors)
1. **Self-Admin Escalation**: `POST /users/{uid}` with `role: 'admin'` by normal player -> `PERMISSION_DENIED`.
2. **Free Money Registration**: `POST /users/{uid}` with `walletBalance: 5000` -> `PERMISSION_DENIED`.
3. **Wallet Tampering**: `PATCH /users/{uid}` by owner changing `walletBalance: 99999` without valid tournament join or withdrawal batch -> `PERMISSION_DENIED`.
4. **Room Password Snooping**: `GET /tournaments/{id}/room_info/credentials` by non-participant player -> `PERMISSION_DENIED`.
5. **PII Scraping**: `LIST /users` by non-admin player -> `PERMISSION_DENIED`.
6. **Ghost Field Shadow Update**: `PATCH /users/{uid}` including undeclared `isVerified: true` -> `PERMISSION_DENIED`.
7. **Fake Deposit Auto-Approval**: `POST /deposits/{id}` by player with `status: 'approved'` -> `PERMISSION_DENIED`.
8. **Participant Result Forgery**: `POST /tournaments/{id}/participants/{uid}` with `kills: 25, prizeWon: 1000, status: 'winner'` -> `PERMISSION_DENIED`.
9. **Slot Overflow Join**: Joining a tournament when `filledSlots >= maxSlots` or `status != 'upcoming'` -> `PERMISSION_DENIED`.
10. **ID Poisoning**: Creating a document with a 300-char invalid ID containing slashes or spaces -> `PERMISSION_DENIED`.
11. **Unverified Email Spoofing**: Request where `email == 'khansamir9907@gmail.com'` but `email_verified == false` -> `PERMISSION_DENIED`.
12. **Other Player Ledger Read**: `LIST /deposits` or `LIST /transactions` querying another user's `uid` -> `PERMISSION_DENIED`.
