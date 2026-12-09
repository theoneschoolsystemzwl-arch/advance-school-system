# School 17 permanent-delete pilot — development only
Baseline inspected: School 17 live Anjum.V.17.4 / release 174; Master live Anjum.V.17.7 / release 177. Existing account deletion only sets status=deleted; the login allocator rejects deleted IDs.

This isolated branch has no production workflow changes or deploy trigger. The panel is disabled without a separately configured server API. Core tests run with Node 20+:
```sh
node --test .github/permanent-delete-pilot/test.mjs
```

Implemented: strict school and target identity validation, Owner protection, all nine requested categories, cross-year active/archived workspace planning, explicitly approved family cascade, unreviewed-reference blocking, quarantine on incomplete cleanup, verified serial pool, and a staged Owner Settings panel. Employee is a shared EMP identifier; Worker uses E. TV/PV/legacy AV are distinct from permanent staff/student identities.

**What remains before any real permanent deletion:**
1. Obtain project-local server IAM, using the correct Google account. Never use the shared deployment account for destructive data operations. School 17's existing WIF identity was verified read-only, not write-enabled. No change to Spark/Blaze billing without Owner authorization.
2. Implement and validate a production adapter to inspect real data layouts (including UID and retired aliases, parent/student projections, employee identity registry, visitor UID/login/application/document subcollections, attendance, pay, audit, storage objects and old chunks). Enumerate references without trusting user-supplied paths; refuse any ambiguous identity. The current planner blocks unknown workspace references instead of deleting them. Visitor record inventory is adapter work. Do not assume external backups are erased.
3. Add a server-owned operation/fence enforced by Firestore rules and all writers, preserving other users' data even when old content-addressed chunks contain mixed records. Update allocation paths for every category so only independently certified serials are reusable; all changes transactionally scoped to one project. Do not remove the existing deleted-ID guard until full cleanup is verified.
4. Implement an isolated server runtime verifying Firebase ID tokens and the exact Owner UID. Connect the panel API only after tests including interrupted deletion and concurrent sessions. No credential or token may be embedded in hosting code. Test with disposable fixtures, then a clearly authorized pilot account, before any broader rollout.
5. Verify live against School 17; then port separately for Master/01–07 (theoneschoolsystemzwl@gmail.com) and 08–17 (tosszwl786@gmail.com), maintaining unique database and UID boundaries.

The synthetic adapter in tests is not a Firebase integration. No real account or school record has been deleted, and a passing local test does not certify production.

## Firebase integration update (development)
The read-only concrete Firebase Admin SDK integration is in `firebase-inspector.mjs`; it verifies the actual Owner token, reconstructs inline/format-2/format-3 workspace manifests, scans bounded nested Firestore inventory and historical chunks, checks account/retired aliases and auth UIDs, and returns counts/hashes rather than personal data. `preview-server.mjs` exposes only a gated local /inspect endpoint. It deliberately has NO execute endpoint or destructive IAM capability. Do not deploy it publicly until runtime, request limits, scope and least-privilege access have been reviewed.

Run `npm install` then `npm test`. The 18 local tests include reference precision, permissions, and the synthetic worker.

Actual local Auth + Firestore emulator integration also passed (Firebase Tools 15.38.1, Firestore emulator 1.22.0). The disposable fixture checks real SDK token verification, actual Firestore chunk and nested reference inventory, rejection of non-Owner token, and disabled real execution. The fixture-only adapter then exercised actual local Auth deletion, Firestore records/chunk deletion, confirmed serial release and A1 reissue with a different UID, retaining unrelated A10 and another user. Its writes are restricted to known synthetic paths and both emulator endpoints must be loopback; DO NOT convert its fixture attestations into production proof.

The live mutation adapter, writer fence enforced by real application rules, complete reference schema, integration with every ID allocator, and project IAM grants still require work. No live deletion or school deployment has taken place.

## Master + all 17 school development expansion (0.3.0)
The isolated development branch now supports all 18 approved TOSS project IDs. Every worker/SDK/token/preview/proof is bound to one server-side project ID; the Google account grouping is routing metadata only. The actual Owner UID is configured separately for each runtime. A token or deletion certificate for another project is denied even when the account serial or UID string is identical.

Verified 2026-12-09 from actual public Hosting assets: Master and S01–S07 were Anjum.V.17.7; S08–S17 were Anjum.V.17.4. A temporary copy of each of all 18 builds accepted the project-specific, disabled Owner Settings panel and passed JavaScript syntax checks. No hosting deployment occurred. 23 local tests passed, including all 306 directed cross-project scope combinations, token audience, and SDK project mismatch tests. The School 17 real local Firebase emulator regression passed again.

The project registry is not a claim that the required IAM grants are installed. On each project, an actual Owner, individually reviewed data-reference inventory, server-enforced write fence, mutation adapter, atomic allocator integration, and verified IAM permissions remain mandatory before enabling deletion. Existing production app and rules remain unchanged.

## Write-fence and transactional workspace primitives
Added an opt-in rules patcher for a reviewed rules file, `patch-write-fence.py`, which retains all read conditions and wraps permitted client writes behind a school-local control document. With no control document, existing authorization remains unchanged. With a locked state, all existing client writers fail closed; after release, a current server-issued epoch token is required. An old token cannot recreate a deleted record after the epoch advances. The operation and server serial registry are never writable by clients. The actual Master reviewed rules artifact was used to stage 71 write guards in a temporary copy; the real Owner UID was replaced with a synthetic test UID before emulator use. No rules were deployed.

`fence-store.mjs` implements CAS-based acquisition, quarantine, independently verified related-serial release and atomic epoch advance in Firestore transactions. `workspace-store.mjs` supports bounded content-addressed chunk commits, revision/hash verification and deletion of only explicitly reviewed obsolete chunks. It refuses active or changed chunks. It does not guess whether every historical personal-data fragment was found. The actual local Firebase emulator test `fence-emulator-test.mjs` passed against the staged Master rules, including old-token rejection, concurrent allocations, large Unicode workspace, preservation of unrelated data and historical chunk integrity.

Important: these are backend building blocks, not a complete integrated production worker. Do not create the control state or deploy/enforce the epoch gate until all existing writers, token-refresh and reload/migration behavior, every allocator, rule resource-read limits, storage/backups, and independently verified external record deletion are fully implemented/tested. Applying the gate prematurely can deny all existing writes. Live IAM has not been changed.

## Exact external record classification (0.4.1)
The read-only inspector now distinguishes reviewed exact-target records (including session payroll, agreements, staff identity mapping, private records, grants, former UID bindings, visitor profiles and children) from unresolved shared or unfamiliar references. Staff registry changes are planned as a single exact mapping removal while retaining Owner and all counters. Shared class diaries, other families' messages, visitor counters, unknown paths, and conflicting UID/identity evidence are blocked. Counts only are returned; no mutation endpoint exists. Tests verify prefix-collision protection (A1 versus A10, PV1 versus PV10), cross-session payroll, protected Owner, student/parent isolation and ambiguous references. Legacy random applicant IDs, shared records, storage and backups still require separate verified handling. Candidates are not an authorization to delete and must be independently verified before any mutation. 

## Fenced external writes and Auth revocation (0.4.2)
Development-only server primitives now implement exact Firestore deletes/patches under the durable control/operation fence, checking original update timestamps and reclassifying ownership in each transaction. Shared registry patches are regenerated on the server; stale evidence, conflicting IDs, protected Owner, unknown paths and unrelated accounts are rejected. Authentication cleanup validates the exact school synthetic alias, UID and creation time; disables the account, revokes refresh tokens, deletes the verified identity, and independently checks its absence. Never expose these methods as client endpoints or accept client-supplied scopes / records; a production adapter must bind server-reviewed inventory evidence to the operation and quarantine partial failures.

The extended local emulator regression passed using staged actual Master rules, including deleting synthetic A1's 2023 payroll, preserving A10 and Owner, preserving high-water registry counters, refusing changed evidence, deleting old Auth UID and recreating the alias with a different UID. 28 local tests passed. No real account was deleted. Real full storage/backups/historical shared-reference inventory, client epoch/allocator migration and per-project IAM/runtime deployment are not certified. No live execution route enabled.

## Legacy allocator migration and storage inventory (0.4.3)
Reviewed the actual School 17 source: staff uses `advanceStaffIdentityState` and the registry transaction, family admission uses `freeId` / `normalizeId` (first absent ID and manual ID), and visitor rules maintain the last issued number. The migration planner seeds all ten serial pools from current and historical IDs, the registry, existing account/visitor keys and legacy counter high-water marks. It initializes every release pool empty; legacy gaps and tombstones are never certified automatically. It blocks unknown IDs and conflicting counter schemas. The existing application allocation paths still need migration to server reservations before live enablement.

The read-only Storage inventory lists current and noncurrent generations and separately enumerates soft-deleted generations. It rejects an unrelated bucket and errors on denied/incomplete inventory. Names and metadata alone cannot certify absence of embedded data in backups. It never claims complete coverage or modifies a bucket's retention policy. Google Cloud Storage soft-deleted objects can remain recoverable until their configured retention expires, so immediate permanent-erasure claims require live verification. 32 local tests pass. No live IAM, application, database, or bucket changes.

## Spark-compatible Owner preview request queue (0.4.4)
The current School 17 IAM checks (run 48314902103) verified required Auth/Firestore and Storage read capability, no tested cross-school mutations and no unexpected privileged permissions. All five root collection names were recognized. Both expected default bucket metadata endpoints returned 404; custom buckets and historical backups are not certified. No live school records were changed.

To avoid an unapproved Firebase Blaze billing upgrade, staged an asynchronous Owner-only Firestore preview queue: `patch-preview-queue.py` adds narrowly scoped create/get rules, with no client update/delete/list and no execution request permitted. `request-queue.mjs` validates the actual school/owner, the exact allowed fields, request age and target, claims one preview transactionally, and returns counts and blockers without any private data or execution capability. `queue-runner.mjs` uses project-bound ADC under a trusted GitHub WIF worker. `queue-client.js` stages a resumable preview request using the current application's Firebase context; no credentials exposed to the browser or repository. This is a preview-only staging candidate, not a live scheduled job. Existing Firestore rules and hosting remain unchanged. 34 tests passed. Full execution, all client allocators and writes, authenticated refresh/epoch migration, complete backup and historical cleanup and the queue rules/runner integration must be certified before enabling live deletion.

Actual local Firebase Auth/Firestore emulator regression passed with the staged reviewed Master rules: request creation blocked when disabled, non-Owner/cross-project/confirmation/protected Owner requests refused, exact Owner request accepted, client update blocked, server preview processed with zero deletion, private input omitted, non-Owner read denied. This is a local rules test, not a School 17 live rules deployment.

## School 17 real runtime smoke probe
Added `live-schema-probe.mjs`: reads the school-local workspace and whole content-addressed manifest with actual Admin SDK ADC, verifies configured Owner UID via Auth SDK, outputs fixed recognized structural schema names, unknown-field counts and aggregate counts only. It never emits record data, credentials, exact document paths, member IDs, or any mutation. The probe is intended to be invoked by the existing trusted WIF audit workflow, before any live queue state is enabled.

The live read-only SDK smoke probe passed (run 48316974904), with the actual Owner UID Auth lookup and content-addressed workspace reconstruction; it reported 3 sessions, 20 parents, 120 students, 24 staff and 22 chunk positions. No queue state provisioned and no records modified. Live source review added exact transfer-leave maps, historical-only pupils and parent records, transfer journals and teacher punch receipt keys to the workspace plan; child/parent and conflicting historical ownership safeguards tested. 37 local tests pass.

## School 17 live preview and atomic client epoch (development)
School 17 only: live additive preview rules published in run 48318219133; private
queue state initialized and worker verified idle in run 48318875112; Owner
preview-only UI live in run 48319197243. 40 unchanged Hosting hashes preserved.
No actual user deleted; historical backup/storage certification still pending.
The queue is scheduled on main, and neither UI nor worker has an execution route.

A stronger staged write fence uses a same-commit nonce/time/epoch stamp rather
than trusting custom claims alone. Refreshing a token in an old runtime does not
refresh the pinned data epoch. The candidate preserves ordinary authorization;
only a single reviewed legacy anonymous applicant intake create uses an epoch
field rather than an authenticated stamp. The server-owned public epoch mirror
contains no account IDs, and the optional fence-store atomic mode updates it
at lock and serial-release boundaries in the same transaction. The SDK facade
pins the school epoch once before cloud data loading, wraps authenticated
set/update/delete/add, batches and transactions, and binds to the correct
Firebase app for secondary teacher/parent/visitor authentication. Cache reload,
other direct SDK paths, all allocators, storage/backups and the actual School 17
rules budget remain deployment gates. Local staging matched Master and all 17
bootstrap shapes, without publishing them. Old clients with freshly refreshed
Auth token cannot revive records using an old epoch, including synthetic A1.

The candidate passed the actual School 17 live rules copy (run 48321579937)
after adapting the exact legacy applicant-intake rule path. No live fence
deployment. Local emulator also passed 160 simultaneous workspace chunks,
fresh/locked/stale anonymous intake, same-commit marker replay protection, and
idempotent atomic multi-serial reservations for staff role+EMP and AC+ST family.
A released serial observed occupied now loses its stale release certificate;
a later gap cannot recycle it without new verified deletion. Reservations
carry the epoch and are server-private; retries cannot consume duplicate IDs.
The managed bucket/database/backup metadata list calls returned HTTP 403 under
the existing shared release identity (run 48321580055), so backup absence is
not certified.

## School 17 managed retention verified
The dedicated runtime identity now has storage.buckets.list, confirmed by
GitHub Actions rerun 48322561246. Actual live metadata: one default Firestore
database, PITR disabled, zero backup schedules, zero managed backups, zero
Storage buckets; all metadata endpoints returned 200. No records removed.
The preview inspector uses exact school-local managed metadata through ADC
and treats empty buckets as scoped storage coverage. External exports/device
caches and actual deletion/allocator integration remain separate blockers.
Internal preview requests and reservation receipts are recognized as scoped
operational metadata rather than unknown collection types. They must still be
removed or reconciled under a verified purge; no live execution route exists.

## Integrated local worker regression
A separate loopback-emulator-only adapter now connects actual Firebase Admin
Firestore/Auth stores to the generic worker protocol. It captures private
reviewed evidence internally, fingerprints application data independent of
its own operation locks, purges verified Auth identity, workspace, exact
external records and obsolete synthetic chunks, independently scans for
residual target references, then atomically advances epoch and releases serials.
The integrated test ran actual local Auth/Firestore, deleted synthetic A1
including 2023 payroll, preserved A10/Owner/staff registry and verified a new
UID when A1 was reused. No debug logging or production execution adapter
is present. The synthetic adapter refuses any non-loopback environment.
