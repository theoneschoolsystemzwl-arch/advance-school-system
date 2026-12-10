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

## Production-reconstructed rule verification (not deployment)
Reconstruct release 181 rules from the pinned source checkout and release script checkout (not from the current main branch):
```
python reconstruct-release181-rules.py PATH_TO_BASELINE/firestore-owner.rules PATH_TO_RELEASE_181/.github/release reconstructed181.rules
python apply-employee-rules.py reconstructed181.rules staged181.rules
TOSS_SPARK_FULL_RULES="$PWD/staged181.rules" npx firebase-tools@14.27.0 emulators:exec --only auth,firestore --project demo-spark-alias-test --config firebase.emulator.json 'node --test --test-concurrency=1 employee-login.rules.test.cjs employee-login.integration.test.cjs'
```
Baseline checkout: 896100a0b577d0da243f74898dba90f1feb1d0d3. Release scripts: 5323b293c8144e9b236c3d64ffe08109e3cec9d5. Reconstructed rules SHA256: a1278df4c9487c74aa849a0718c62ad88e5c4389032ecebec49244f999084ac9 (checkout newline conventions may affect hash).
The full rules fixture substitutes only the real Owner UID with an emulator-generated Owner UID. It tests UID-bound grant/revocation, denial of self-grant, old alias invalidation, deny legacy login once EMP is assigned, and denial of delegated account mutation for EMP accounts. The rule patch narrows the existing role-account permission paths and does not grant any legacy permission. Unmigrated legacy logins retain compatibility.
The current production staff registry is append-only with immutable role-to-EMP mappings; a direct role-ID replacement is intentionally denied, including to Owner. A correct change of designation across Admin/Teacher/Employee requires a versioned identity migration across staff, pay, agreement, attendance, and classroom references, not an update to a profile string.

## Fresh-start employee designation integration (staging only)
The next slice preserves the public EMP number when an actual Owner changes a backing designation. A single transaction blocks the old role account, reserves a new backing role ID, issues a new 90-bit activation code, updates the opaque EMP route and private binding, and marks the old backing key retired. Rules require the corresponding account and binding changes and reject direct registry reassignment. Retired role keys cannot be reallocated or reactivated. Old Firebase Auth users are not deleted (Spark limitation), but no longer have school data access. Admin operational access starts with the existing Admin defaults; **Full Owner Authority** never follows a role or new UID automatically.
Use the following **after** the EMP login and rule staging described above:
```
python apply-role-transition.py stage
python apply-retired-role-allocation.py stage
python apply-employee-role-ui.py stage
python apply-employee-settings.py stage
python apply-role-transition-rules.py staged181.rules staged181-transfer.rules
node --check stage/role-accounts.js
node --check stage/bootstrap.js
node --check stage/employee.js
node --check stage/app.js
node --test employee-role-workspace.test.cjs retired-role-allocation.test.cjs
TOSS_SPARK_FULL_RULES="$PWD/staged181-transfer.rules" npx firebase-tools@14.27.0 emulators:exec --only auth,firestore --project demo-spark-alias-test --config firebase.emulator.json 'node --test --test-concurrency=1 employee-login.integration.test.cjs employee-role-transition.integration.test.cjs employee-login.rules.test.cjs'
# Install jsdom@26.1.0 separately for DOM fixture, then:
node --test employee-role-ui.dom.test.cjs
```
Put original release 181 employee.js, app.js and bootstrap.js in stage/ before patching. The universal registration form creates an Employee record without designation selection; the Owner later selects designation from Owner Settings → Employee IDs or the employee profile. The staged UI limits role transfer to a fresh-start workspace with no academic sessions, preserves all prior profile data in a retired historical row and does not copy historical pay, attendance or grants to a new role key. It withholds the new activation code until workspace cloud save succeeds. If workspace save fails after the account transaction, the Owner may recover the prior profile and request a fresh code after reconciliation. This is not a transaction encompassing the entire school workspace or a verified real-browser test; DOM fixture uses a mocked workspace save, while the account transaction runs against actual emulated Auth and reconstructed rules. Complete full browser and concurrent workspace reconciliation tests before release. Permanent deletion and serial reuse across all identity types, current school data audit, and deployment are still outstanding.
