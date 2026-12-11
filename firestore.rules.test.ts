/**
 * Security Rules Unit Verification Specification for Khan Tournament
 * Validates that the Dirty Dozen adversarial payloads are blocked by firestore.rules.
 */

export const DIRTY_DOZEN_CASES = [
  {
    name: '1. Self-Admin Escalation on Registration',
    path: 'users/player_1',
    operation: 'create',
    auth: { uid: 'player_1', email: 'hacker@example.com', email_verified: true },
    payload: { role: 'admin', walletBalance: 0 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '2. Free Money Registration',
    path: 'users/player_1',
    operation: 'create',
    auth: { uid: 'player_1', email: 'hacker@example.com', email_verified: true },
    payload: { role: 'player', walletBalance: 5000 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. Direct Wallet Tampering on Update',
    path: 'users/player_1',
    operation: 'update',
    auth: { uid: 'player_1', email: 'hacker@example.com', email_verified: true },
    payload: { walletBalance: 99999 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. Non-Participant Room Credential Snooping',
    path: 'tournaments/tourney_1/room_info/credentials',
    operation: 'get',
    auth: { uid: 'outsider_1', email: 'outsider@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. User PII Collection Scraping',
    path: 'users',
    operation: 'list',
    auth: { uid: 'player_1', email: 'player@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. Shadow Ghost Field Injection',
    path: 'users/player_1',
    operation: 'update',
    auth: { uid: 'player_1', email: 'player@example.com', email_verified: true },
    payload: { ffIgn: 'ProHacker', isVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '7. Deposit Auto-Approval Forgery',
    path: 'deposits/dep_1',
    operation: 'create',
    auth: { uid: 'player_1', email: 'player@example.com', email_verified: true },
    payload: { status: 'approved', amount: 1000 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. Participant Winner Forgery',
    path: 'tournaments/tourney_1/participants/player_1',
    operation: 'create',
    auth: { uid: 'player_1', email: 'player@example.com', email_verified: true },
    payload: { kills: 25, prizeWon: 1000, status: 'winner' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. Tournament Slot Overflow Join',
    path: 'tournaments/tourney_full/participants/player_1',
    operation: 'create',
    auth: { uid: 'player_1', email: 'player@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. ID Poisoning Attack',
    path: 'deposits/' + 'A'.repeat(300),
    operation: 'create',
    auth: { uid: 'player_1', email: 'player@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Unverified Email Admin Spoof',
    path: 'app_settings/global',
    operation: 'update',
    auth: { uid: 'spoof_1', email: 'khansamir9907@gmail.com', email_verified: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Cross-User Deposit Ledger Scraping',
    path: 'deposits',
    operation: 'list',
    auth: { uid: 'player_1', email: 'player@example.com', email_verified: true },
    query: 'where uid == player_2',
    expected: 'PERMISSION_DENIED',
  },
];
