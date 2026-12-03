# Offline-first architecture
Offline functionality is opt-in and disabled until security and synchronization tests pass. Existing online queries, authentication and RLS remain unchanged.

## Data boundaries
Partition local data by authenticated user and business. Only download server-authorized records. Employees receive assigned jobs and minimum required customer details. Never cache credentials, payment secrets, platform admin data or unrestricted financial records in service workers. Native storage requires encrypted SQLite and OS-backed key storage; browser storage requires a separate threat assessment. Require online enrollment and bounded offline access; revocation cannot be instantaneous while disconnected. Clear local records on logout and workspace removal, warning before discarding pending work.

## Synchronization contract
Each queued operation has a UUID, business ID, record ID, base revision, operation type and validated payload. Server derives actor from authenticated session, rechecks membership and operation permissions, and atomically records idempotency key and mutation. Reject stale revisions and present conflicts for explicit resolution. Do not silently overwrite. Use server-generated revisions and tombstones. Retry transient failures with backoff; never retry authorization failures automatically. Photos and signatures use separately authorized uploads with checksums and bounded size.

## Financial safety
Offline quotations and invoices are drafts with provisional identifiers. Allocate final document numbers on server. Manual payment entries are pending until server reconciliation; no offline paid status or Paystack verification. Subscription and account changes require connectivity. Reports label last sync time and incomplete totals.

## Release gates
Test two businesses and all roles, revoked employee reconnect, expired offline lease, logout, duplicate replay, simultaneous edits, network interruption, app restart, partial upload, storage exhaustion and schema upgrades. Confirm online workflows unchanged. Do not enable persistent private caching until encryption, access expiry and cleanup are verified.
