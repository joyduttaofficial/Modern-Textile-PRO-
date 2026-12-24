# FabricOS Security Specification (Phase 0 TDD)

## 1. Core Data Invariants
1. Strict multi-tenant isolation: A user who is NOT a member of `/tenants/{tenantId}/members/{uid}` cannot read, list, create, update, or delete any private business document under `/tenants/{tenantId}/...`.
2. Super Admin PII boundary: Platform admins may manage `/tenants/{tenantId}` metadata (status/plan), `/plans`, `/coupons`, `/subscriptionPayments`, and `/supportTickets`, but do NOT receive blanket read access to private tenant customer, supplier, roll, or sales subcollections.
3. No negative roll length or negative pricing: Every roll length (`initialLengthScaled`, `remainingLengthScaled`) and financial amount (`*Paisa`) must be non-negative (`>= 0`).
4. Immutable ledgers: `movements`, `auditLogs`, and `platformAuditLogs` allow `create` only and forbid `update` and `delete`.
5. No self-assigned Super Admin or RBAC escalation: Users cannot modify `/admins/{uid}` or change their own `role` inside `/tenants/{tenantId}/members/{uid}` unless they are the tenant `owner`.
6. Email verification enforcement: All write operations require `request.auth != null && request.auth.token.email_verified == true`.
7. Server-authoritative timestamps: `createdAt` and `updatedAt` are validated against `request.time`.

## 2. Dirty Dozen Test Payloads (Expected: PERMISSION_DENIED)
1. **Cross-Tenant Read**: Signed-in user from Tenant A reads `/tenants/tenant-b/sales/inv-1`.
2. **Cross-Tenant Roll Cut**: Signed-in user from Tenant A updates `remainingLengthScaled` on `/tenants/tenant-b/rolls/roll-1`.
3. **Oversell Negative Length**: Cashier updates `remainingLengthScaled: -5000` on `/tenants/tenant-a/rolls/roll-1`.
4. **Shadow Field Injection**: Owner creates a product with unexpected field `isVerified: true` (blocked by `keys().hasOnly(...)`).
5. **Email Spoofing Admin**: User with `email: "joydutta398878@gmail.com"` and `email_verified: false` writes `/plans/starter`.
6. **Privilege Escalation**: Cashier updates their own `/tenants/tenant-a/members/{uid}` role from `cashier` to `owner`.
7. **Immutable Ledger Tamper**: Owner tries to `update` or `delete` `/tenants/tenant-a/movements/mov-1`.
8. **Audit Log Deletion**: Owner tries to `delete` `/tenants/tenant-a/auditLogs/log-1`.
9. **ID Poisoning**: Attacker creates `/tenants/tenant-a/products/${"x".repeat(200)}`.
10. **PII Blanket Read**: Non-owner user reads `/users/other-uid`.
11. **Unverified Write**: Authenticated user with `email_verified: false` creates `/tenants/tenant-a/customers/c1`.
12. **Blanket Tenant List**: Non-admin user runs `list` on `/tenants` without `ownerUid == request.auth.uid`.
