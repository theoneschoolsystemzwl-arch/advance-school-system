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
