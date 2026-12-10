# TOSS Universal ID – Spark staging

Non-production only. This is the EMP-login slice of Universal ID V2, not a release candidate.

Firebase Spark retains Firebase Auth for each authenticated principal internally. Owner-facing and employee-facing login identifiers become EMP numbers; the public EMP route contains only an opaque Firebase alias. EMP1 is reserved for Owner. Existing role IDs remain private backing identities and legacy sign-ins remain compatible. No billing, IAM changes, production data writes or release controls are included.

## Tests
- `node --test employee-login.test.cjs`
- Install firebase@12.9.0 and @firebase/rules-unit-testing@5.0.0 in an isolated folder.
- Place the reviewed current Master public role-accounts.js in `stage/` (release 181, SHA 5323b293c8144e9b236c3d64ffe08109e3cec9d5).
- `python apply-employee-login.py stage`; `node --check stage/role-accounts.js`.
- `npx firebase-tools@14.27.0 emulators:exec --only auth,firestore --project demo-spark-alias-test --config firebase.emulator.json 'node --test --test-concurrency=1 employee-login.rules.test.cjs employee-login.integration.test.cjs'`

The integration fixture invokes the actual staged account issue/activation/reset code against synthetic Firebase Auth and Firestore; the rules fixture is deliberately limited, not the production ruleset. No production data or accounts are created.

## Release blockers
Full generated production rules and UI integration must be reviewed and tested before any deployment. Designation reassignment without changing EMP login, employee form change, permanent deletion including Auth principals and cascaded children, number reuse with immutable new identity, and verified demo-only purge remain outstanding. In particular, the current role account system explicitly refuses reuse of deleted keys; do not bypass this safeguard. Existing privileged Auth deletion capability is unavailable to the reviewed deploy identity. Do not deploy this partial slice or edit production data until complete end-to-end authorization tests and owner update controls permit the release.
