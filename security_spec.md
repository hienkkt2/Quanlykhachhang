# Security Specification & Hardening Audit

## 1. Data Invariants
1. Every document in `users/{userId}`, `webServices/{serviceId}`, `socialClients/{clientId}`, `workTasks/{taskId}`, and `revenueEntries/{entryId}` is strictly owned by a verified authenticated user (`request.auth.uid`) matching `ownerId`.
2. `ownerId` and `createdAt` are immutable once created. `createdAt == request.time` on create, and `updatedAt == request.time` on create and update.
3. No client may list, get, update, or delete another user's records (`resource.data.ownerId == request.auth.uid`).
4. All string lengths, numeric ranges, date patterns (`YYYY-MM-DD`, `YYYY-MM`, `HH:MM`), and enum values are validated in standalone `isValid*` helper functions before writes succeed.
5. Every `create` checks `keys().hasAll(...) && keys().hasOnly(...)` to block shadow/ghost fields, and every `update` uses action-based `affectedKeys().hasOnly(...)` allowlists.

## 2. Dirty Dozen Adversarial Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated List/Read**: `GET /webServices` with `auth = null`.
2. **Unverified Email Write**: `CREATE /webServices/{id}` with `auth.token.email_verified = false`.
3. **Identity Spoofing on Create**: `CREATE /socialClients/{id}` with `ownerId: "victim_uid"` while `auth.uid = "attacker_uid"`.
4. **Shadow/Ghost Field Injection**: `CREATE /webServices/{id}` with extra field `isAdmin: true`.
5. **Cross-Tenant List Query**: `LIST /workTasks` without `where('ownerId', '==', auth.uid)`.
6. **Cross-Tenant Get/Delete**: `DELETE /revenueEntries/{id}` owned by another UID.
7. **Immutable ownerId Tampering**: `UPDATE /socialClients/{id}` changing `ownerId`.
8. **Immutable createdAt Tampering**: `UPDATE /webServices/{id}` changing `createdAt`.
9. **Client-Forged Timestamp**: `CREATE /workTasks/{id}` with client-supplied `createdAt` not equal to `request.time`.
10. **Path Variable ID Poisoning**: `CREATE /webServices/invalid$id!with*badchars` or >128 chars.
11. **Resource Exhaustion / Value Poisoning**: `CREATE /socialClients/{id}` with 5000-character `notes` (>1000) or negative `monthlyFee`.
12. **Invalid Enum / Regex Bypass**: `UPDATE /workTasks/{id}` setting `status: "hacked"` or invalid `dueDate: "not-a-date"`.
