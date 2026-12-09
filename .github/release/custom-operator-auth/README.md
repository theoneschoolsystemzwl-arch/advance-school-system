# TOSS custom operator identity — review prototype

Goal: the primary Owner is the permanent Firebase Authentication user. All other
roles have editable software accounts, separate from the Google/Firebase Auth
user list: A (Admin), T (Teacher), C (Coordinator), E (Worker), EMP (Employee),
AC (Parent), ST (Student), TV (Teacher Visitor), PV (Parent Visitor). EMP1 is
reserved for the permanent Owner. Visible serial numbers are not immutable
identities; new accounts get a random UUID, and old sessions cannot be inherited.

## Included and tested
- Independently scoped SQLite account database per school on a trusted Node server.
- Owner-only create/list/profile update/reset/block/unblock and verified permanent
  deletion contract. New password can be supplied or generated; it is returned once.
- Salted scrypt password verifier, no plaintext password saved, opaque short-lived
  operator sessions, lockout and reset/block/delete session invalidation.
- Only release a serial after the injected server-side business-data purge reports
  that its UID's records, storage and history are absent. Failure retains the
  reservation. A replacement account with the same serial gets a different UUID.
- Primary Owner verifier uses project/UID-checked Firebase ID tokens, checks
  revocation, and demands recent authentication for permanent deletion.
- No operator creation calls Firebase Authentication.

Use Node 22.13+ (or 24 LTS) and run:
```
node .github/release/custom-operator-auth/test.cjs
```
The test uses synthetic profiles, a temporary SQLite file, mocked Owner
authentication and mocked purge proof. It does not touch a school database.

## Not production-ready
A trusted always-available backend is still needed. Do not put this database or
credential-verifier logic in the browser, APK, repository, public host, or shared
Firebase document. Configure a private 0700 data directory, restrictive file
permissions, TLS, source/global request throttling, backups and server
authorization for each business-data operation. If needed, IAM is set up once
for each project, not per user. The Firebase Spark plan can remain unchanged if
a trusted non-billable backend is already available; no free always-on hosting
or operational capacity is asserted.

The existing TOSS browser reads Firestore using Firebase Auth. Its client data
access cannot keep working for custom operator sessions without a new authorized
API gateway for every module. Update all persistent records and references to
immutable internal IDs; review the unified employee/role mapping and shared AC
family login/sibling records. Review Owner-equivalent Admin delegation before
allowing any account-management permissions. Integrate the earlier deletion
engine, verified purge and write-generation safeguards. Current old operator
Firebase Auth accounts require a separate authorized migration/cleanup; no
existing records or sign-ins were deleted by this work.

Pilot on School 17 using synthetic records only, then Master and other schools
after access and data isolation tests pass. Preserve current school designs,
calendar settings, session defaults and all unrelated features. Do not release
to production until API gateway, durable transport, tenant isolation and
complete cleanup are verified.
