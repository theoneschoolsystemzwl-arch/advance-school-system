"""Add the V2 pilot entry points to an already staged Master artifact."""

import argparse
import json
import re
from pathlib import Path

here = Path(__file__).resolve().parent
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("hosting_public", type=Path)
parser.add_argument("--hosting-config", type=Path)
parser.add_argument("--run-service")
parser.add_argument("--run-region")
args = parser.parse_args()
if any((args.hosting_config, args.run_service, args.run_region)) and not all(
    (args.hosting_config, args.run_service, args.run_region)
):
    parser.error("Supply the hosting config, Cloud Run service and region together")
root = args.hosting_public
index = root / "index.html"
bootstrap = root / "bootstrap.js"
html = index.read_text()
source = bootstrap.read_text()
release = re.search(r'<script type="application/json" id="advance-installed-release">(.*?)</script>', html, re.S)
if not release:
    raise SystemExit("Installed release metadata is required")
info = json.loads(release[1])
if (info.get("edition"), info.get("schoolId")) != ("master", "MASTER"):
    raise SystemExit("Identity pilot requires the Master artifact")
release_id = info.get("version", "")
if not re.fullmatch(r"[0-9a-f]{40}", release_id):
    raise SystemExit("Invalid staged release version")
anchor = "window.AdvanceFirebase={"
if source.count(anchor) != 1 or "window.AdvanceIdentityOwnerToken =" in source:
    raise SystemExit("Unexpected Master Firebase bootstrap")
if html.count("</body>") != 1 or "/identity-v2-web.js" in html:
    raise SystemExit("Unexpected Master index")

hosting_config = None
if args.hosting_config:
    if not re.fullmatch(r"[a-z][a-z0-9-]{0,48}[a-z0-9]", args.run_service):
        raise SystemExit("Invalid Cloud Run service name")
    if not re.fullmatch(r"[a-z]+-[a-z]+[0-9]+", args.run_region):
        raise SystemExit("Invalid Cloud Run region")
    hosting_config = json.loads(args.hosting_config.read_text())
    hosting = hosting_config.get("hosting")
    if not isinstance(hosting, dict) or hosting.get("site") != "advance-school-system-zwl-2026":
        raise SystemExit("Expected Master-only hosting configuration")
    public = args.hosting_config.parent / hosting["public"]
    if public.resolve() != root.resolve():
        raise SystemExit("Hosting public path does not match the staged artifact")
    rewrites = hosting.setdefault("rewrites", [])
    pattern = "/identity-v2-api/**"
    if any(rewrite.get("source") == pattern for rewrite in rewrites):
        raise SystemExit("Identity API is already staged")
    rewrites.insert(0, {"source": pattern, "run": {
        "serviceId": args.run_service, "region": args.run_region, "pinTag": True
    }})

script = f'<script src="/identity-v2-web.js?v={release_id}" defer></script>'
index.write_text(html.replace("</body>", script + "</body>", 1))
bootstrap.write_text(source.replace(anchor, (here / "owner-token.js").read_text() + "\n" + anchor, 1))
(root / "identity-v2-web.js").write_bytes((here / "web.js").read_bytes())

if hosting_config is not None:
    args.hosting_config.write_text(json.dumps(hosting_config, indent=2) + "\n")
