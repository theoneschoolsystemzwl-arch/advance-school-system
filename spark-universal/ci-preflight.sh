#!/usr/bin/env bash
# Read-only local/CI rehearsal. Never invokes deployment, production Auth, or real-school data writes.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BASELINE="${1:?pinned base checkout}"
RELEASE="${2:?pinned reviewed release checkout}"
cd "$ROOT/spark-universal"
mkdir -p stage
base='https://advance-school-system-zwl-2026.web.app'
sha='f19480b76c4b63fa37b167da9c070e152372bb7f'
for f in release-version.json role-accounts.js bootstrap.js employee.js app.js academic.js; do
 curl -fsSL --retry 3 "$base/$f?preflight=$sha" -o "stage/$f"
done
node -e "const m=require('./stage/release-version.json');if(m.version!=='$sha'||m.schoolId!=='MASTER')throw Error('Live baseline changed')"
curl -fsSL --retry 3 "$base/release-version.json?preflight=$sha-after" -o stage/second-manifest.json
cmp stage/release-version.json stage/second-manifest.json
python reconstruct-release181-rules.py "$BASELINE/firestore-owner.rules" "$RELEASE/.github/release" generated181.rules
python apply-employee-rules.py generated181.rules staged181.rules
python apply-role-transition-rules.py staged181.rules staged181-transfer.rules
python apply-employee-recycle-rules.py staged181-transfer.rules staged181-recycle.rules
python apply-employee-login.py stage
python apply-role-transition.py stage
python apply-employee-incarnation.py stage
python apply-employee-recycle.py stage
python apply-retired-role-allocation.py stage
python apply-recycle-allocation.py stage
python apply-employee-role-ui.py stage
python apply-recycle-ui.py stage
python apply-employee-settings.py stage
python apply-employee-intake-navigation.py stage
python apply-fee-marker.py stage
python apply-family-shared-login.py stage/role-accounts.js staged181-recycle.rules family-stage
cp family-stage/role-accounts.js stage/role-accounts.js
cp family-stage/firestore.rules staged181-recycle.rules
python apply-owner-reset-links.py stage/role-accounts.js family-stage/reset-link-roles.js
cp family-stage/reset-link-roles.js stage/role-accounts.js
python apply-visitor-incarnation.py stage/employee.js staged181-recycle.rules visitor-stage
cp visitor-stage/employee.js stage/employee.js
cp visitor-stage/firestore.rules staged181-recycle.rules
python apply-family-incarnation.py stage/academic.js stage/role-accounts.js staged181-recycle.rules family-incarnation-stage
cp family-incarnation-stage/academic.js stage/academic.js
cp family-incarnation-stage/role-accounts.js stage/role-accounts.js
cp family-incarnation-stage/firestore.rules staged181-recycle.rules
python apply-family-projection-fence.py stage/role-accounts.js family-incarnation-stage/fenced-roles.js
cp family-incarnation-stage/fenced-roles.js stage/role-accounts.js
export TOSS_VISITOR_FULL_RULES="$PWD/staged181-recycle.rules"
export TOSS_FAMILY_FULL_RULES="$PWD/staged181-recycle.rules"
node fee-autosave-marker-test.cjs stage
for f in role-accounts.js bootstrap.js employee.js app.js academic.js; do node --check "stage/$f";done
npm install --no-save --package-lock=false firebase@12.9.0 @firebase/rules-unit-testing@5.0.0 playwright@1.51.1 jsdom@26.1.0 esbuild@0.25.0
export TOSS_SPARK_FULL_RULES="$PWD/staged181-recycle.rules"
export TOSS_CHROMIUM="$(command -v google-chrome || command -v chromium)"
node --test employee-login.test.cjs employee-role-workspace.test.cjs retired-role-allocation.test.cjs employee-role-ui.dom.test.cjs employee-role-ui.browser.cjs family-incarnation.test.cjs family-projection-fence.test.cjs
npx --yes firebase-tools@14.27.0 emulators:exec --only auth,firestore --project demo-spark-alias-test --config firebase.emulator.json 'node --test --test-concurrency=1 employee-login.integration.test.cjs employee-role-transition.integration.test.cjs employee-number-recycle.integration.test.cjs employee-login.rules.test.cjs employee-login.browser-emulator.cjs family-shared-login.integration.test.cjs visitor-incarnation.integration.test.cjs'
npx --yes firebase-tools@14.27.0 emulators:exec --only firestore --project demo-toss-isolation-a --config firebase.emulator.json 'node --test school-isolation.integration.test.cjs'
