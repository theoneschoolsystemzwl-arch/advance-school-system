# Shop and package integration — review branch only (2026-12-10)
This branch is NOT a live payment application. Domain, transaction service, canonical ledger patch, morning notice, and package policy tests use fictional data.

## Required before production
1. Bind a trusted service to each approved tenant Firebase project with existing, minimal service permissions. Verify Firebase ID tokens against the exact tenant issuer/audience and resolve role/family grants at the server; do not trust client account identifiers.
2. Connect canonical-fee-ledger.cjs to the existing revision-controlled workspace root/chunks. In the existing Firestore transaction, atomically reserve stock, record unique order, persist canonical workspace monthly shop charge and update the workspace revision. No second shadow balance and no fake Paid entry. If transaction/write limits fail, refuse order without any partial mutation.
3. Private, authenticated receipt upload and independently verified JazzCash merchant transaction lookup. Never use a screenshot as proof of payment. Do not allocate billing, merchant accounts, keys or new broad IAM privileges implicitly.
4. Tenant-private scheduler writes one morning handover record per school/date; staff UI reads it only under explicit school shop access. No unsolicited WhatsApp sends.
5. Project-level authenticated package policy transfer from Master, versioned and explicitly activated per school. Intersect with existing role grants, then enforce at trusted data boundary. Existing mixed workspace document must not be exposed to unauthorized roles; UI-only visibility is not authorization.
6. Emulator tests for auth boundary, atomic workspace/stock write and concurrency, duplicate order/receipt references, wrong student, wrong school, expired/wrong payment proof, stale revisions and private storage. School 17 synthetic canary; only after successful authenticated test release to Master/eligible schools using approved deployment gates.

Observed deployed release #179 includes the explicit role-specific Staff Form Cloud Save and validated package configuration UI. It does not claim actual package enforcement, School Shop or JazzCash integration.
