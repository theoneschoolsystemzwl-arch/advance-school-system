# TOSS Universal ID V2 backend

This directory contains the Firestore identity service, its HTTP adapter and isolated tests. It is intentionally outside the live Master hosting assembly. The adapter requires an authenticated backend runtime with the correct project and owner UID, a trusted client-rate-limit key, the same-origin reset page, and a project-specific permission allowlist. Use a project-scoped Firebase Admin instance for both the database and Owner ID-token verification. The emulator rules in this directory are for the synthetic project only.

The Owner authorizes management with a recently authenticated and revocation-checked Firebase token. EMP, AC, TV and PV use scrypt credentials stored in private Firestore documents. ST records are addressed by the linked family's internal ID. Email or Firebase Auth accounts are unnecessary for these identities. Password reset links expire after 30 minutes and carry a single-use token in the URL fragment. Visitor access expires after 24 hours. Login replaces the account's previous session. Password reset, logout, employee access changes and deletion revoke that session. A replacement display ID always gets a fresh UUID.

`adminEqualToOwner` records a grant for application operations. Owner identity-management operations remain bound to the project Owner's Firebase UID. Integration must enforce the grant in the relevant application operations before connecting real accounts. Deletion here covers V2 identity rows and their number mappings. The legacy school workspace, fees, admissions, Firebase Auth users and other related data require a verified migration and reference mapping.

Run the component checks with `node --test-reporter=tap identity-v2/service.test.cjs` from the repository root. To run the Firestore checks, install Firebase CLI 14.27.0 and Firebase Admin SDK 13.6.0, make the Admin SDK resolvable from the test, and run the following in this directory.

```sh
firebase emulators:exec --only firestore --project demo-toss-identity-v2 \
  --config firebase.emulator.json 'node --test-reporter=tap firestore.emulator.cjs'
```
