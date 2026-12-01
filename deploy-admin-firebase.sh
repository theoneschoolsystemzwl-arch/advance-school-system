#!/usr/bin/env bash
set -euo pipefail
P=advance-school-system-zwl-2026
cd "$(dirname "$0")"
test "$(git rev-parse --show-toplevel)" = "$PWD"
test -z "$(git status --porcelain)" || { echo "Working tree not clean"; exit 1; }
for x in git gcloud curl python3 node npx; do command -v "$x" >/dev/null; done
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
mkdir "$TMP/public"
# Only explicit public application assets, never .git, credentials, API code or rules.
for f in index.html app.js academic.js bootstrap.js admin-accounts.js styles.css academic.css language.css admission.css compact.css language.js install-app.js manifest.webmanifest service-worker.js app-icon-baby.jpg icon.svg; do
  test -f "$f" || { echo "Missing asset: $f"; exit 1; }
  cp "$f" "$TMP/public/"
done
for f in "$TMP/public/"*.js; do node --check "$f"; done
VERSION="$(git rev-parse HEAD)"
python3 - "$TMP" "$VERSION" "$P" <<'PY'
import json, pathlib, sys
d=pathlib.Path(sys.argv[1]); v=sys.argv[2]; p=sys.argv[3]
i=d/'public/index.html'
i.write_text(i.read_text().replace('<head>','<head><meta name="advance-release" content="'+v+'">',1))
(d/'public/release-version.json').write_text(json.dumps({'version':v}))
(d/'firebase.json').write_text(json.dumps({'hosting':{'site':p,'public':'public','headers':[{'source':'**','headers':[{'key':'Cache-Control','value':'no-cache'}]}]},'firestore':{'rules':'firestore-owner.rules'}}))
PY
cp firestore-owner.rules "$TMP/"
# Read the currently deployed rules and compare with the known previous rules.
# Do not replace unexpected live rules.
git show origin/owner-role-settings:firestore-owner.rules > "$TMP/previous.rules"
TOKEN="$(gcloud auth print-access-token)"
BASE="https://firebaserules.googleapis.com/v1"
curl -fsS -H "Authorization: Bearer $TOKEN" "$BASE/projects/$P/releases/cloud.firestore" > "$TMP/release.json"
RULESET="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["rulesetName"])' "$TMP/release.json")"
curl -fsS -H "Authorization: Bearer $TOKEN" "$BASE/$RULESET" > "$TMP/current.json"
unset TOKEN
python3 - "$TMP" <<'PY'
import pathlib,json,sys
d=pathlib.Path(sys.argv[1])
files=json.loads((d/'current.json').read_text())['source']['files']
if len(files)!=1: raise SystemExit("Unexpected live rules files. Stopped without deployment.")
live=files[0]['content'].strip()
old=(d/'previous.rules').read_text().strip()
new=(d/'firestore-owner.rules').read_text().strip()
if live not in (old,new): raise SystemExit("Live rules differ from known rules. Stopped without deployment.")
PY
cd "$TMP"
# Explicit project; deploy only the reviewed rules and hosting files.
npx --yes firebase-tools deploy --only firestore:rules --project "$P" --config firebase.json --non-interactive
npx --yes firebase-tools deploy --only hosting --project "$P" --config firebase.json --non-interactive
curl -fsS "https://$P.web.app/release-version.json" | python3 -c 'import json,sys; assert json.load(sys.stdin)["version"] == sys.argv[1], "Live version mismatch"; print("Live release verified")' "$VERSION"
echo "https://$P.web.app"
