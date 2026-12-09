# Permanent record deletion — review branch (not production)
The owner settings integration and exact-ID read-only preview are deliberately separated
from permanent execution. The preview is available only with verified full Owner authority;
it reads the confirmed current workspace revision, includes archived sessions, discovers
family descendants, maps employee and role numbers, and checks current account/route docs.
It does not write, change passwords, or release IDs. Never deploy as a completed feature.

## Required implementation and release gates
- Current production architecture uses Spark client SDK, Firestore rules explicitly denying
  delete for advanceSparkAccounts, advanceSparkRoutes, payroll, staff registry, visitor
  routes and other private records. Existing account delete changes a status only.
  Provision a trusted school-local Admin SDK runtime with Firebase Authentication deletion
  privileges, verified Owner UID / active Admin grant bound to the caller's UID, and no
  client-supplied project or owner identifier. Confirm deployment availability separately
  for all seventeen projects. Do not broaden client rules to permit destructive deletion.
- An immutable operation ID and expiring preview token bind school, caller, confirmed
  revision, target, related immutable UIDs, categories and exact paths. Require recent
  reauthentication and typed target ID confirmation. Protect O1/EMP1 and caller self.
- Add a server-enforced maintenance fence covering all writes that could reintroduce
  deleted identities (including old APKs, cached clients and backup restoration).
  Preflight every collection and abort if unsupported schema, ambiguous identity,
  concurrent changed revision, or incomplete scope. Persist only non-personal status.
- Enumerate all live/archived academic sessions, registry records, class results, exam and
  Friday tests, attendance, parent/student enrollments, fees, receipts, transfers, pictures,
  family projections/messages and edits, and shared workspace references. For a single ST,
  preserve siblings and the shared family login; reconcile pooled receipts without
  attributing another child's payment to the deleted student.
- Enumerate staff directory and role records, private agreement files, salary/payroll,
  attendance, annual incentives, permissions, role bindings, diaries, visitor files,
  requests, applications, messages and UID bindings across all sessions. Do not delete
  unrelated students' grades merely because a deleted staff member recorded them.
- Remove only verified target Authentication users (all prior aliases, including retired
  aliases where ownership is demonstrable) and associated Storage files; never infer UID
  from a display number. Verify Auth deletion and absent document references.
- The current workspace stores old immutable chunks indefinitely; merely writing a new
  manifest does NOT permanently erase records. After fencing writes, rewrite a sanitized
  manifest and garbage-collect old generations safely. Account for exported backups;
  already-downloaded local copies cannot be erased remotely. Review retention obligations.
- Release numbers only on complete verification. AC/ST allocation already searches gaps
  but staff registry and visitor counters are monotone and require a transactional free-ID
  pool and revised rules. A reused number gets a fresh immutable identity, new login
  credential, and no previous access grant or record. Interrupted operations remain
  reserved and retryable; never release on partial success.
- Run emulator tests for all categories, multiple years, sibling isolation, exact ID
  collisions A1/A10, project isolation, stale sessions, partial failures, concurrency,
  old APK compatibility, backup restore, full-owner Admin revocation and new admissions,
  and stage on school 17 with synthetic records before production rollout.

## Backend core implementation (review only)
`permanent-record-server/` now includes:
- `authority.cjs`: revocation-aware ID token verification, school project and authenticated
  Owner/full-owner Admin binding, and fresh authentication checks.
- `workspace.cjs`: explicit cascade in family registry, archived/live sessions,
  enrollment, grades, exams, attendance and staff directory; unresolved or pooled
  financial paths block rather than risking unrelated records.
- `cloud-plan.cjs`: known cloud path classification with immutable Auth alias/UID
  verification, protected-UID checks, and Admin SDK-compatible disable/revoke/delete.
- `engine.cjs`: authenticated signed short-lived preview, school/actor/revision binding,
  typed exact-ID confirmation, exclusive fence contract, reservation and proof before reuse.
- `free-id.cjs`: verified release and collision-safe, category-specific allocation.
- `firebase-preview.cjs`: Admin SDK-shaped read-only server inventory, verified inline/
  chunked snapshot and exact project check. The planner deliberately returns
  `complete:false` until the historical aliases, storage inventory and write fence
  have been certified; it cannot initiate permanent deletion.
- Run the three `test*.cjs` files using Node. They use synthetic records and mocked
  Admin SDK-shaped dependencies; they are not live Firebase Emulator integration tests.

There is no callable production endpoint, deployed rules change, or enabled deletion
button yet. The execution engine's storage adapter still needs a durable transaction
and recovery implementation; the verified free-ID pool must be integrated with the
existing allocators and rules; an individual ST with pooled paid receipts must be
reconciled. An actual owner project needs appropriate Admin SDK credentials and enabled
trusted backend. Do not switch a school to billable services without its explicit
approval. No production data was read or modified by the backend tests.

## No paid Firebase plan: Spark + trusted maintenance worker
The Admin SDK does not require a Cloud Functions deployment. Use a trusted
owner-controlled Node.js worker with Application Default Credentials. This may
be an existing always-available machine, or a controlled repository maintenance
workflow with short-lived Workload Identity Federation credentials; do not use
GitHub Actions as a general app hosting platform. A maintenance queue is not
instant, and scheduled jobs may be delayed/stopped. No public logs may contain
student IDs, names, authentication aliases, school content, or credentials.

Read-only IAM audit on the existing deployment identities (run 48250409525):
- Master: Firestore permissions present; missing Firebase Auth update/delete
  and Storage object delete.
- Schools 1–17: existing school-deploy identity has Auth permissions but lacks
  Firestore entity get/list/create/update/delete and Storage object permissions.
- Do not extend the shared hosting identity to data access across all schools.
  Provision an independently scoped service identity for each school, restricted
  to that school. Custom permissions must be granted by the cloud project admin.
  Confirm only necessary permissions; don't add paid billing or transmit service
  account private keys in chat or source code.

`spark-queue.cjs`, `spark-queue-rules-draft.txt` and `spark-worker-cli.cjs`
provide the **read-only preview** queue protocol and a Firebase Admin SDK-shaped
worker entry point. Client requests bind to the Firebase-authenticated Owner or
full-owner Admin, recent authentication, and exact record ID; worker claims
once and checks the current authority. The queue stores only summary counts.
Tests use mocks; no queue rules or worker have been deployed. The execution
adapter, old chunk cleanup and write-generation fences remain mandatory before
any permanent-delete or free-ID allocator is enabled.

## Approved direction: preserve Firebase Authentication (9 December 2026)
The alternative separate login database prototype is withdrawn from this active review
branch; its previous commit remains in history. Retain the existing Firebase login
architecture and the Spark plan. Use the school's trusted maintenance identity, not
a credential in the web or APK client. Current and retired Firebase UID bindings
must be inventoried before removal: historical bindings are candidates, not proof
of ownership. A conflicting account or protected UID blocks the operation.
The preview now counts existing historical Auth accounts without returning names,
emails or UIDs to the queue. The Auth deletion helper validates the full confirmed
UID list before any destructive change; its tests use synthetic accounts only.

Pilot: toss-school-seventeen. First grant a dedicated service account the previously
requested read-only roles (Cloud Datastore Viewer and Firebase Authentication Viewer).
Verify scope, request path, deployed identity ownership, and test preview. Do not
enable write access, delete any production data, change billing, or release numbers
until the adapter, storage and fence gates above are complete. Reuse the visible
number only after verified removal and provision a fresh Firebase UID.

## Durable school maintenance and workspace cleanup (review only)
- `workspace-maintenance.cjs` now prepares a new workspace using confirmed
  revision and content digest, stages Unicode-safe content-addressed chunks,
  publishes transactionally, verifies the new snapshot, and removes obsolete
  chunk generations only under the same active, explicitly approved fence.
- `maintenance-fence.cjs` defines a transaction-owned, school-local control
  record at `advancePermanentDeleteControl/state`. Exclusive acquisition
  increments a monotone epoch. Failure enters recovery and never auto-unlocks.
  Recovery must match the original target and plan hash. Unlock requires
  proof of Auth, documents, old chunks, Storage, ID reservation and generation
  verification bound to the same operation and epoch.
- These are server primitives, **not** a live write fence. No production rules
  have been changed. A trusted deployment verifier must certify all existing
  match grants, Storage writes, other server writers, and stale-client
  generation enforcement. A control document alone cannot stop an old APK.
  The fence deliberately fails closed until such verification is implemented.
- Seven synthetic suites now pass (including maintenance concurrency and
  recovery). No school records were read or modified by these tests.

## Number reservations and staff mappings (review only)
`record-reservations.cjs` reserves the entire exact-ID set in a single fenced
transaction at `advancePermanentDeleteIds/{id}`. The set must equal the one
bound to the active operation. The employee registry loses only verified
role/EMP pairs, preserving neighboring staff and monotone counters. All
reserved IDs transition to free together only with matching complete deletion
and generation evidence; finishing the maintenance fence now requires that
atomic release marker. Existing new-admission, staff and visitor number
allocators have not yet been switched to consume this journal, and client
security rules have not been deployed. Eight synthetic suites pass.

## School 17 masked production metadata verification
Read-only workflow run 48274833192 succeeded: dedicated identity has all
expected read permissions and none of the tested write/elevated permissions.
Five reviewed root collections: 180 diary-family documents, 1 owner workspace
manifest (format 3, 22 referenced chunk positions), 5 public school documents,
51 account documents and 51 route documents. No document IDs, snapshot
contents, user data or credentials logged; zero writes. Counts are not a
complete deletion inventory or proof of account ownership.

`cloud-record-maintenance.cjs` now prepares exact classified paths with precise
Firestore update-time versions, requires the complete plan hash and reserved
set in the active lock, preflights descendants and versions, deletes children
before parents, verifies absence, and refuses unrelated or unreviewed paths.
It is not connected to a production execution endpoint. Nine synthetic suites
pass; actual live deletion remains disabled.

## Integrated execution coordinator (review only)
`deletion-coordinator.cjs` composes freshly verified Owner authority, a signed
confirmation, plan revalidation, the exclusive maintenance lock, encrypted
operation journal, linked-ID reservation, confirmed historical workspace rewrite,
Auth deletion, precise cloud-record removal, staff-registry cleanup, obsolete
chunk purge, Storage cleanup, verified absence and atomic number release. The
encryption adapter `encrypted-journal.cjs` uses AES-256-GCM and binds school,
operation, epoch and full plan hash; it is not a client-readable credential store.
The integrated synthetic test proves a complete family purge across 2023 and
2026 plus a failed-verification path that leaves all IDs reserved. Eleven
synthetic suites pass. The service strictly requires independently verified
deployment certification, a complete planner, Storage coverage and generation
verification. These conditions are not satisfied on School 17; no execution
endpoint or client delete button is deployed.


## School-local Storage deletion adapter (review only)
`storage-maintenance.cjs` introduces a fail-closed, school-scoped inventory and exact-generation mutation contract. It checks the active maintenance fence, plan hash, reserved IDs, canonical bucket, complete historical and soft-deleted generation inventory, verified ownership, generation and metageneration preconditions, and final absence of every confirmed generation. Retention or soft-delete policies, stale metadata, ambiguous ownership, cross-school buckets, incomplete enumeration and newly discovered targets block removal or ID release. The new synthetic test checks all these cases, preserves AC10 when removing AC1, and confirms retry behavior. All twelve synthetic suites pass. The module requires a trusted production inventory/classifier, a generation-specific provider adapter, and deployed fence certification; none are installed by this review commit. No real Storage files were read or removed. Do not weaken retention policies or expand shared deployment IAM to make this pass.


`gcs-storage-provider.cjs` implements the server-side GCS JSON API adapter for the Storage maintenance contract, with school-local bucket/project-number binding, full pagination, live and historical generation listing, separate soft-deleted listing, and exact generation/metageneration preconditions. A disabled soft-delete policy does not establish absence of older retained files; an unavailable soft-deleted listing requires independent certification or blocks. The adapter never changes bucket retention, grants access, or handles a private key. Its authenticated request function, independent storage ownership classifier and live fence certification still require production deployment. All thirteen synthetic suites pass. No Google Cloud data was accessed or deleted by these tests.
