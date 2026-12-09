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
