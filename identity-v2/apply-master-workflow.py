"""Prepare the existing Master production workflow for its V2 pilot release."""

import argparse
import json
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("repository", type=Path)
parser.add_argument("--check", action="store_true", help="Validate the reviewed anchors without writing files")
args = parser.parse_args()
workflow = args.repository / ".github/workflows/advance-production-hosting.yml"
policy_path = args.repository / ".github/release/release-policy.json"
source = workflow.read_text()
policy = json.loads(policy_path.read_text())
checkout = "          sparse-checkout: |\n            .github/release\n"
deploy = "      - name: Publish production hosting only\n"
artifact = "      - name: Stage confirmed release rules\n"
if any(source.count(anchor) != 1 for anchor in (checkout, deploy, artifact)):
    raise SystemExit("The reviewed Master release workflow anchors changed")
if "Deploy verified Master V2 identity runtime" in source:
    raise SystemExit("Master V2 workflow integration is already prepared")
if not isinstance(policy.get("requiredFeatures"), list) or type(policy.get("masterOnly", False)) is not bool:
    raise SystemExit("Unexpected Master release policy")

identity_steps = """      - name: Validate V2 identity components and normal Employee entry
        run: |
          npm ci --prefix .release-input/identity-v2 --ignore-scripts --no-audit --no-fund
          npm test --prefix .release-input/identity-v2
          python3 .release-input/identity-v2/stage-master.test.py
          export NODE_PATH="$RUNNER_TEMP/advance-contrast-test/node_modules"
          export TOSS_CHROMIUM="$(command -v google-chrome)"
          node --test .release-input/identity-v2/employee-entry.browser.cjs
          umask 077
          mkdir -p "$RUNNER_TEMP/toss-identity-tls"
          openssl req -x509 -newkey rsa:2048 -nodes -keyout "$RUNNER_TEMP/toss-identity-tls/key.pem" -out "$RUNNER_TEMP/toss-identity-tls/cert.pem" -days 1 -subj /CN=127.0.0.1 >/dev/null 2>&1
          export TOSS_TEST_TLS_KEY="$RUNNER_TEMP/toss-identity-tls/key.pem"
          export TOSS_TEST_TLS_CERT="$RUNNER_TEMP/toss-identity-tls/cert.pem"
          cd .release-input/identity-v2
          npx --yes firebase-tools@14.27.0 emulators:exec --only auth,firestore --project demo-toss-identity-v2 --config firebase.emulator.json 'node --test browser.emulator.cjs && node --test firestore.emulator.cjs'
      - name: Set up Google Cloud CLI for the Master identity runtime
        uses: google-github-actions/setup-gcloud@v2
      - name: Deploy verified Master V2 identity runtime
        run: |
          node .release-input/identity-v2/deploy-master-backend.cjs hosting-public firebase.json
          node --check hosting-public/bootstrap.js
          node --check hosting-public/employee.js
          node --check hosting-public/identity-v2-web.js
          node .release-input/.github/release/test-fee-autosave.cjs hosting-public
"""
verify_steps = """      - name: Verify live Master identity entry points and same-origin API
        run: |
          set -euo pipefail
          BASE="https://advance-school-system-zwl-2026.web.app"
          curl -fsS --retry 3 "$BASE/identity-v2-web.js?v=$GITHUB_SHA" -o "$RUNNER_TEMP/toss-live-identity.js"
          cmp hosting-public/identity-v2-web.js "$RUNNER_TEMP/toss-live-identity.js"
          status=$(curl -sS --retry 3 -o "$RUNNER_TEMP/toss-identity-session.json" -w '%{http_code}' -X POST -H "Origin: $BASE" -H 'Content-Type: application/json' --data '{}' "$BASE/identity-v2-api/profile")
          [[ "$status" == 401 ]]
          status=$(curl -sS --retry 3 -o "$RUNNER_TEMP/toss-identity-origin.json" -w '%{http_code}' -X POST -H 'Origin: https://example.invalid' -H 'Content-Type: application/json' --data '{}' "$BASE/identity-v2-api/profile")
          [[ "$status" == 403 ]]
          python3 - <<'PY'
          import json
          from pathlib import Path
          release=json.loads(Path('hosting-public/release-version.json').read_text())
          assert release['edition']=='master' and release['schoolId']=='MASTER' and release['masterOnly'] is True
          PY
"""
updated = source.replace(checkout, checkout + "            identity-v2\n", 1)
rules_audit = 'node audit-annual-ledger.cjs"'
if updated.count(rules_audit) != 1:
    raise SystemExit("The reviewed Firestore rules audit anchor changed")
updated = updated.replace(rules_audit,
    'node audit-annual-ledger.cjs && node .release-input/identity-v2/private-rules.emulator.cjs"', 1)

if updated.count("    timeout-minutes: 20") != 1:
    raise SystemExit("The reviewed Master deployment timeout changed")
updated = updated.replace("    timeout-minutes: 20", "    timeout-minutes: 40", 1)
updated = updated.replace(deploy, identity_steps + deploy, 1).replace(artifact, verify_steps + artifact, 1)
updated_policy = {**policy, "kind": "bugfix", "title": "TOSS Universal ID V2 Master security pilot",
    "notesUr": "Master میں Universal Employee اور Family Login، Owner کی ترتیبات، محفوظ پاس ورڈ اور سیشن کی تصدیق۔",
    "masterOnly": True}
if args.check:
    print("Master V2 workflow anchors and release policy verified; the active files were not modified")
else:
    workflow.write_text(updated)
    policy_path.write_text(json.dumps(updated_policy, ensure_ascii=False, indent=2) + "\n")
    print("Prepared Master-only V2 deployment steps in the existing release workflow")
