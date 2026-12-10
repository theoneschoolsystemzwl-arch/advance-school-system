# TOSS Universal ID V2 backend

This directory contains the Firestore identity service, its HTTP adapter and isolated tests. It is intentionally outside the live Master hosting assembly. The adapter requires an authenticated backend runtime with the correct project and owner UID, a trusted client-rate-limit key, the same-origin reset page, and a project-specific permission allowlist. Use a project-scoped Firebase Admin instance for both the database and Owner ID-token verification. The emulator rules in this directory are for the synthetic project only.

The Owner authorizes management with a recently authenticated and revocation-checked Firebase token. EMP, AC, TV and PV use scrypt credentials stored in private Firestore documents. ST records are addressed by the linked family's internal ID. Email or Firebase Auth accounts are unnecessary for these identities. Password reset links expire after 30 minutes and carry a single-use token in the URL fragment. Visitor access expires after 24 hours. Login replaces the account's previous session. Password reset, logout, employee access changes and deletion revoke that session. A replacement display ID always gets a fresh UUID.

V2 school record lookup checks the current session in the same transaction as the record read. EMP grants are `employees.read`, `families.read`, `students.read` and `visitors.read`. `adminEqualToOwner` enables all four lookups. AC lookup checks the student's internal family UUID on every request. Owner identity-management operations remain bound to the project Owner's Firebase UID. Legacy module operations require their own V2 authorization before cutover. Permanent deletion blocks the V2 session first, verifies imported legacy bindings and removes matching legacy Auth and school records. It retains the V2 source while cleanup is incomplete so a retry can continue. Family cleanup removes the linked student records in bounded batches. Unknown school references and independently owned records require verified mappings before the operation proceeds.

Run the component checks with `node --test-reporter=tap identity-v2/service.test.cjs` from the repository root. To run the Firestore checks, install Firebase CLI 14.27.0 and Firebase Admin SDK 14.6.0, make the Admin SDK resolvable from the test, and run the following in this directory.

```sh
firebase emulators:exec --only firestore --project demo-toss-identity-v2 \
  --config firebase.emulator.json 'node --test-reporter=tap firestore.emulator.cjs'
```

## Master pilot artifact

`server.cjs` starts the JSON service with Firebase Admin on Node 22. The runtime uses its project service identity and expects `TOSS_IDENTITY_PROJECT`, `TOSS_IDENTITY_OWNER_UID`, `TOSS_IDENTITY_ORIGIN` (the approved HTTPS Hosting origin), `TOSS_IDENTITY_RATE_KEY` (a secret of at least 32 characters), `TOSS_IDENTITY_PROXY_HOPS` (the validated number of trusted proxy hops), and `TOSS_IDENTITY_PERMISSIONS` (comma-separated permission IDs). Verify the trusted edge prevents alternate routes with a shorter proxy chain before enabling IP throttling in the live service. The Firebase Hosting rewrite forwards the `__session` cookie to the same-origin backend.

`stage-master.py` applies the pilot UI and Owner reauthentication bridge to a copy of the staged Master artifact. It can add a pinned Cloud Run rewrite to that artifact's Firebase Hosting config when the Master service and region are supplied. It is separate from the active production workflow and the school distributor. The pilot UI manages V2 records through Owner Settings and provides V2 login and reset flows.

The HTTPS browser test uses synthetic accounts in the Auth and Firestore emulators. Install the locked runtime packages and Playwright Core, and supply the paths to a local TLS key and certificate with `TOSS_TEST_TLS_KEY` and `TOSS_TEST_TLS_CERT`. The Chromium executable defaults to `/usr/bin/chromium` and can be set with `TOSS_CHROMIUM`.

```sh
firebase emulators:exec --only auth,firestore --project demo-toss-identity-v2 \
  --config firebase.emulator.json 'node --test browser.emulator.cjs && node --test firestore.emulator.cjs'
```

## Read-only pre-cutover inventory

Use project-scoped Firebase read credentials with permission to read the Owner workspace and legacy account metadata and list Authentication users.

```sh
node migration-audit.cjs PROJECT_ID OWNER_UID [APPROVED_DEMO_MANIFEST]
```

The report contains counts, the workspace revision, and its SHA-256 digest. It preserves ambiguous account links and separately reports users without a role link. It supports inline, generation-based and content-addressed Owner snapshots. To compare an independently verified demo manifest, provide JSON with `projectId`, `revision`, `workspaceSha256`, and `families` entries containing an `id` and a complete `students` array. A matching manifest certifies the comparison to the chosen snapshot and family membership. Demo provenance is established during independent review of that manifest. This command performs no writes.

The AC login can read Fees and Attendance from the existing school-published `advanceFamilyDashboards` document for the same AC number. Owner Settings previews and approves a specific projection and internal student roster. The backend requires an exact student ID/name match, binds approval to the current family and student UUIDs, and checks it again at read time. Later fee and attendance changes appear from the current school workspace while the approved student enrollment remains valid. The projection returns the approved fee totals and attendance fields, and leaves fee payment and attendance writes with the existing school modules.

The staged Master EMP area can load and save a student attendance mark. The runtime may allowlist individual grants using `attendance.write:<classId>` in `TOSS_IDENTITY_PERMISSIONS`. The Owner assigns these grants in V2 Settings. `adminEqualToOwner` allows attendance across linked classes. Each operation checks the approved legacy enrollment fingerprint, current class grant, effective attendance status, school calendar and session, and commits the update through the Owner workspace's existing snapshot and revision format. A changed enrollment requires a fresh review. A stale edit returns a conflict so the employee can reload.

In staged Master Owner Settings, **Import existing family** previews the AC and its complete ST roster from the current Owner workspace. The import checks the exact reviewed workspace revision again, rejects inconsistent historical enrollment links or V2 number collisions, and creates the family and students atomically with fresh internal UUIDs. The Owner then issues the V2 password setup link. Existing school records and Firebase Auth accounts remain available during enrollment, and the migration transaction does not write to them.

**Import existing employee** verifies the active legacy A/T/E account against its directory record and staff registry, then reserves the existing EMP number with a fresh internal UUID. It excludes the underlying Owner identity and owner-reserved legacy mapping. The imported designation comes from the verified legacy role. Application permissions, equivalent-Owner access and password enrollment are controlled through V2 Owner Settings.

### Legacy Auth cutover evidence

New V2 imports record the verified source account link privately. A successful V2 login marks that identity as enrolled. An Owner-issued password reset or employee grant change clears that evidence until the next successful login. Records imported before this evidence was introduced require a verified link before they can pass this check.

With project-scoped read credentials, `node cutover-evidence.cjs PROJECT_ID OWNER_UID V2_ID` reports the uniquely bound active legacy account after it verifies the corresponding V2 sign-in. It rejects Owner claims, shared UIDs, ambiguous mappings and changed access. The report contains display IDs. It does not establish application-module parity or authorize production account removal. The optional `--rehearse-disable` switch disables and restores a fictional Auth user only when both services are loopback emulators for a `demo-` project.

For a reviewed legacy workspace export, `node demo-cleanup.cjs PROJECT_ID SNAPSHOT_ENVELOPE APPROVED_MANIFEST [NEW_OUTPUT]` compares the exact source revision and digest against the approved family roster. The envelope contains `projectId`, `revision` and the serialized workspace in `snapshot`. The dry run counts scoped admissions, attendance and exam records. Payment or receipt evidence and unresolved references stop the operation. With a new output path, it writes an owner-readable local candidate and does not overwrite the source. It does not publish a workspace or modify Firebase Auth, Firestore or storage.


V2 Employee Fee payment uses the existing Master ledger calculation, discounts, advances, refunds and month locks. A current `fees.write` grant or equivalent-Owner access is required. A payment request UUID binds the family, students, actor and amounts, so retries return the saved receipt. The form schedules a positive payment after three seconds and provides a scheduled-save cancel control. Family fee totals and attendance are read from the current verified school workspace.

A school can be explicitly staged with `--school-id S01` and `--project-id toss-school-one` plus its own Hosting config, Cloud Run service and region. The activation checks the exact project, release metadata, school ID and origin. Each project still needs its own authorized backend runtime and security verification before rollout.
