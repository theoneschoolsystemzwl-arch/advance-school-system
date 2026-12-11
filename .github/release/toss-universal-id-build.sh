#!/usr/bin/env bash
# Build the verified UID feature slice from the current fully generated release.
# No network, no Firebase data writes, and no deployment performed here.
set -euo pipefail
releaseDir="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "${1:?generated hosting-public}" && pwd)"
python3 - "$(dirname "$0")/release-policy.json" <<'PY'
import json,sys
assert json.load(open(sys.argv[1])).get("masterOnly") is True, "UID candidate requires Master-only rollout"
PY
rules="$(realpath "${2:?reviewed expected Firestore rules}")"
src="$(cd "${3:?UID patch directory}" && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/stage"
for f in role-accounts.js bootstrap.js employee.js app.js academic.js; do
  cp "$root/$f" "$tmp/stage/$f"
done
cp "$rules" "$tmp/prior.rules"
cd "$tmp"
python "$src/apply-employee-rules.py" prior.rules e.rules
python "$src/apply-role-transition-rules.py" e.rules transition.rules
python "$src/apply-employee-recycle-rules.py" transition.rules recycle.rules
for patch in employee-login role-transition employee-incarnation employee-recycle retired-role-allocation recycle-allocation employee-role-ui recycle-ui employee-settings employee-intake-navigation fee-marker; do
  python "$src/apply-$patch.py" stage
done
python "$src/apply-family-shared-login.py" stage/role-accounts.js recycle.rules shared
python "$src/apply-owner-reset-links.py" shared/role-accounts.js role-with-links.js
cp role-with-links.js stage/role-accounts.js
python "$src/apply-visitor-incarnation.py" stage/employee.js shared/firestore.rules visitor
cp visitor/employee.js stage/employee.js
python "$src/apply-family-incarnation.py" stage/academic.js stage/role-accounts.js visitor/firestore.rules family
cp family/academic.js stage/academic.js
python "$src/apply-family-projection-fence.py" family/role-accounts.js role-with-family-fence.js
cp role-with-family-fence.js stage/role-accounts.js
python "$src/apply-manual-employee-number.py" stage/bootstrap.js stage/employee.js family/firestore.rules manual
python "$src/apply-reusable-uid-fence.py" manual/firestore.rules fenced.rules
cp manual/bootstrap.js stage/bootstrap.js
python "$src/apply-visitor-slot-lifecycle.py" fenced.rules visitor-reuse.rules
python "$src/apply-visitor-slot-ui.py" manual/employee.js visitor-reuse.rules "$src/reusable-slot-password-reset.cjs" "$src/visitor-slot-lifecycle.cjs" visitor-ui
python "$src/apply-role-recovery-enrollment.py" stage/role-accounts.js visitor-ui/firestore.rules role-recovery
python "$src/apply-role-slot-reset-rules.py" role-recovery/firestore.rules reset.rules
python "$src/apply-role-slot-password-reset.py" role-recovery/role-accounts.js "$src/reusable-slot-password-reset.cjs" "$src/role-slot-password-reset.cjs" roles-with-reset.js
python "$src/apply-workspace-employee-incarnation.py" visitor-ui/employee.js roles-with-reset.js workspace
python "$src/apply-family-message-incarnation.py" workspace/role-accounts.js reset.rules family-message
python "$src/apply-projection-identity-keys.py" family-message/role-accounts.js family-message/firestore.rules projection
python "$src/apply-family-profile-diary-keys.py" projection/role-accounts.js projection/firestore.rules final
cp workspace/employee.js stage/employee.js
python "$releaseDir/apply-full-employee-agreement.py" stage/employee.js
python "$releaseDir/apply-employee-designation-fix.py" stage
python "$releaseDir/apply-worker-conversion.py" stage
python "$releaseDir/apply-inline-employee-designation.py" stage
cp final/role-accounts.js stage/role-accounts.js
python "$releaseDir/apply-pending-worker-designation.py" stage
# Preserve the immutable prior rules file for exact transition comparison.
cp prior.rules "${rules}.pre-universal"
for f in app.js bootstrap.js employee.js role-accounts.js academic.js; do node --check "stage/$f"; done
node "$src/fee-autosave-marker-test.cjs" stage
node "$releaseDir/test-master-legacy-test-cleanup.cjs" "$root/developer-release.js"
for f in app.js bootstrap.js employee.js role-accounts.js academic.js; do cp "stage/$f" "$root/$f"; done
cp final/firestore.rules "$rules"
# Run the exact generated EMP form against a synthetic browser workspace before deployment.
npm install --prefix "$tmp/agreement-test" --no-save --package-lock=false playwright@1.51.1
NODE_PATH="$tmp/agreement-test/node_modules" node "$releaseDir/test-neutral-full-agreement.cjs" "$root"
TOSS_MANUAL_BOOTSTRAP="$root/bootstrap.js" node --test "$src/manual-employee-number.test.cjs"
# Reuse the passed synthetic authorization suite on the actual final build.
cd "$src"
npm install --no-save --package-lock=false firebase@12.9.0 @firebase/rules-unit-testing@5.0.0
export TOSS_ROLE_RECOVERY_SOURCE="$root/role-accounts.js"
export TOSS_ROLE_RECOVERY_RULES="$rules" TOSS_WORKSPACE_KEY_TEST=1
export TOSS_VISITOR_REUSE_RULES="$rules" TOSS_FAMILY_MESSAGE_RULES="$rules" TOSS_PROFILE_DIARY_RULES="$rules"
npx --yes firebase-tools@14.27.0 emulators:exec --only auth,firestore --project demo-spark-alias-test --config firebase.emulator.json 'node --test --test-concurrency=1 role-slot-password-reset.emulator.cjs visitor-slot-lifecycle.emulator.cjs projection-identity-keys.rules.test.cjs family-profile-diary-keys.rules.test.cjs'
printf '%s\n' 'Prepared UID integration assets; no deployment performed.'
