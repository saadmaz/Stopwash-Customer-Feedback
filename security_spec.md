# STOPWASH Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Default Deny**: Any collection not explicitly matched (`feedback_submissions`, `backup_configs`) is denied for all reads and writes.
2. **Verified Operator / Bootstrapped Admin Identity**: All Firestore operations require an authenticated Firebase user with `request.auth.token.email_verified == true`. Bootstrapped admin is `info.stopwash@gmail.com` (verified) or a doc in `/admins/{uid}`.
3. **PII Isolation (`phoneNumber`)**: Customer phone numbers are PII. `get` and `list` on `feedback_submissions` are strictly restricted to `resource.data.kioskOwnerId == request.auth.uid || isAdmin()`. No blanket `isSignedIn()` reads exist.
4. **Validation Blueprints & Strict Keys**: Both `create` and `update` call `isValidFeedback()` or `isValidBackupConfig()`, enforcing exact `keys().hasAll(...)` and `keys().hasOnly(...)`, strict types, `.size()` bounds on every string, rating bounds (`0..5` integers), and sentiment allowlist (`['happy', 'neutral', 'sad']`).
5. **Path Hardening**: All document IDs (`feedbackId`, `ownerId`) must pass `isValidId()` (`^[a-zA-Z0-9_\\-]+$`, length `<= 128`).
6. **Temporal Integrity & Immutability**: `createdAt == request.time` on `feedback_submissions` create, `updatedAt == request.time` on `backup_configs` writes. `kioskOwnerId`, `id`, and `createdAt` cannot be modified on update. Updates on `feedback_submissions` are strictly restricted to `affectedKeys().hasOnly(['syncedToSheets', 'sheetSyncedAt'])`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Write**: Creating `/feedback_submissions/fb_001` with `request.auth == null`.
2. **Unverified Email Spoof**: Creating `/feedback_submissions/fb_002` with `email == 'info.stopwash@gmail.com'` and `email_verified == false`.
3. **Identity Spoofing**: Creating `/feedback_submissions/fb_003` where `kioskOwnerId` does not match `request.auth.uid`.
4. **Ghost / Shadow Field Injection**: Creating `/feedback_submissions/fb_004` with an extra field `isAdmin: true` or `verified: true`.
5. **Path ID Poisoning**: Creating `/feedback_submissions/bad$id!with*invalid` or a 200-char ID.
6. **Client Timestamp Forgery**: Creating `/feedback_submissions/fb_005` with a client-supplied `createdAt` not equal to `request.time`.
7. **Invalid Sentiment Enum**: Creating `/feedback_submissions/fb_006` with `sentiment: "furious"`.
8. **Out-of-Range Rating**: Creating `/feedback_submissions/fb_007` with `serviceQualityRating: 99` or `-1` or `"five"`.
9. **Resource Exhaustion (1MB Comment/Phone)**: Creating `/feedback_submissions/fb_008` with a 10,000-character `comment` or 100-character `phoneNumber`.
10. **PII Cross-Tenant Read/List**: User B (`uid_b`) attempting `get` or `list` on User A's `feedback_submissions` (containing `phoneNumber`).
11. **Immutable Field Mutation on Update**: Updating `/feedback_submissions/fb_001` to alter `sentiment`, `phoneNumber`, or `kioskOwnerId`.
12. **Privilege Escalation on `backup_configs`**: User B trying to read or overwrite `/backup_configs/uid_a` or inject `role: 'admin'`.
