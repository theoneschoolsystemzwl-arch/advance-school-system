"""Add V2 entry points to a staged Master or explicitly selected school artifact."""

import argparse
import json
import re
from pathlib import Path

here = Path(__file__).resolve().parent
master_project = "advance-school-system-zwl-2026"
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("hosting_public", type=Path)
parser.add_argument("--hosting-config", type=Path)
parser.add_argument("--run-service")
parser.add_argument("--run-region")
parser.add_argument("--school-id", choices=[f"S{number:02}" for number in range(1, 18)])
parser.add_argument("--project-id")
args = parser.parse_args()
if any((args.hosting_config, args.run_service, args.run_region)) and not all(
    (args.hosting_config, args.run_service, args.run_region)
):
    parser.error("Supply the hosting config, Cloud Run service and region together")
if args.school_id and not all((args.project_id, args.hosting_config)):
    parser.error("School activation requires its project ID and backend hosting configuration")
project_id = args.project_id or master_project
if not re.fullmatch(r"[a-z][a-z0-9-]{4,28}[a-z0-9]", project_id):
    parser.error("Invalid Firebase project ID")
if (args.school_id and project_id == master_project) or (not args.school_id and project_id != master_project):
    parser.error("Project ID does not match the selected Master or school scope")

root = args.hosting_public
index = root / "index.html"
bootstrap = root / "bootstrap.js"
html = index.read_text()
source = bootstrap.read_text()
release_pattern = r'<script type="application/json" id="advance-installed-release">(.*?)</script>'
releases = re.findall(release_pattern, html, re.S)
if len(releases) != 1:
    raise SystemExit("One installed release metadata record is required")
info = json.loads(releases[0])
expected_edition = "school" if args.school_id else "master"
expected_id = args.school_id or "MASTER"
if (info.get("edition"), info.get("schoolId")) != (expected_edition, expected_id):
    raise SystemExit("Installed release metadata does not match the selected school or Master")
release_id = info.get("version", "")
if not isinstance(release_id, str) or not re.fullmatch(r"[0-9a-f]{40}", release_id):
    raise SystemExit("Invalid staged release version")
if args.school_id:
    configs = re.findall(r"\bconst config=(\{[^;]+\});", source)
    if len(configs) != 1:
        raise SystemExit("One school Firebase bootstrap configuration is required")
    firebase = json.loads(configs[0])
    if firebase.get("projectId") != project_id or firebase.get("authDomain") != project_id + ".firebaseapp.com":
        raise SystemExit("Firebase bootstrap does not match the selected school project")

anchor = "window.AdvanceFirebase={"
bridge = (here / "owner-token.js").read_text()
bridge_installed = "window.AdvanceIdentityOwnerToken =" in source
if source.count(anchor) != 1 or (bridge_installed and (not args.school_id or source.count(bridge) != 1)):
    raise SystemExit("Unexpected Firebase bootstrap or identity bridge")
script_pattern = r'<script src="/identity-v2-web\.js\?v=[a-f0-9]{40}" defer></script>'
scripts = re.findall(script_pattern, html)
if html.count("</body>") != 1 or html.count("/identity-v2-web.js") != len(scripts):
    raise SystemExit("Unexpected identity script in staged index")
if len(scripts) > 1 or (scripts and (not args.school_id or not bridge_installed)):
    raise SystemExit("Identity entry points are already staged")
if 'id="toss-identity-activation"' in html:
    raise SystemExit("School identity activation is already staged")

hosting_config = None
if args.hosting_config:
    if not re.fullmatch(r"[a-z][a-z0-9-]{0,48}[a-z0-9]", args.run_service):
        raise SystemExit("Invalid Cloud Run service name")
    if not re.fullmatch(r"[a-z]+-[a-z]+[0-9]+", args.run_region):
        raise SystemExit("Invalid Cloud Run region")
    hosting_config = json.loads(args.hosting_config.read_text())
    hosting = hosting_config.get("hosting")
    if not isinstance(hosting, dict) or hosting.get("site") != project_id:
        raise SystemExit("Hosting site does not match the selected project")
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

employee = root / "employee.js"
if not employee.is_file():
    raise SystemExit("The staged Employee module is required for the normal registration entry")
employee_source = employee.read_text()
field_export = "window.AdvanceIdentityEmployeeFields = fields.filter(([name]) => name !== 'designation');"
if field_export not in employee_source:
    field_anchor = "const guard=()=>"
    mount_anchor = "if(tab===16){const q=unifiedStaffRegistration;return agreement(q.role||unifiedStaffStartRole(),q.existing,q.source,true)}"
    folder_anchor = "function folder(){guard();"
    if any(employee_source.count(anchor) != 1 for anchor in (field_anchor, mount_anchor, folder_anchor)):
        raise SystemExit("Unexpected normal Employee registration entry points")
    designation_field = ",['designation','Designation','text']"
    canonical_fields = re.search(r"const fields=(\[\[.*?\]\]);", employee_source)
    if canonical_fields is None or canonical_fields[0].count(designation_field) != 1:
        raise SystemExit("Unexpected canonical Employee designation field")
    employee_source = employee_source[:canonical_fields.start()] + canonical_fields[0].replace(designation_field, "", 1) + employee_source[canonical_fields.end():]
    employee_source = employee_source.replace("const designation=f.querySelector('[name=designation]');", "", 1)
    employee_source = employee_source.replace("designation.placeholder=role==='Employee'?'Guard / Canteen / Cleaner / Other':'';", "", 1)
    employee_source = employee_source.replace(field_anchor, field_export + "\n" + field_anchor, 1)
    employee_source = employee_source.replace(mount_anchor,
        "if(tab===16){const q=unifiedStaffRegistration;if(!q.existing&&!q.source){"
        "host.dataset.identityEmployeeEntry='1';if(window.AdvanceIdentityEmployees)"
        "return window.AdvanceIdentityEmployees.mount(host)}"
        "return agreement(q.role||unifiedStaffStartRole(),q.existing,q.source,true)}", 1)
    employee_source = employee_source.replace(folder_anchor, folder_anchor +
        "if(window.AdvanceIdentityEmployees){unifiedStaffRegistration={role:'',existing:null,source:null};"
        "if(tab!==16||group!==3||!academicContentOpen){group=3;tab=16;academicContentOpen=true;"
        "ownerSettingsOpen=false;render();return}"
        "return window.AdvanceIdentityEmployees.mount(document.querySelector('#employee-directory-page'))}", 1)
elif (employee_source.count(field_export) != 1 or
      employee_source.count("window.AdvanceIdentityEmployees.mount(") != 2):
    raise SystemExit("Unexpected staged Employee registration hooks")

script = f'<script src="/identity-v2-web.js?v={release_id}" defer></script>'
if scripts:
    html = re.sub(script_pattern, "", html, count=1)
if args.school_id:
    activation = json.dumps({
        "schema": 1, "schoolId": args.school_id, "projectId": project_id,
        "origin": f"https://{project_id}.web.app"
    }, separators=(",", ":"))
    script = '<script type="application/json" id="toss-identity-activation">' + activation + '</script>' + script
index.write_text(html.replace("</body>", script + "</body>", 1))
if not bridge_installed:
    bootstrap.write_text(source.replace(anchor, bridge + "\n" + anchor, 1))
(root / "identity-v2-web.js").write_bytes((here / "web.js").read_bytes())
employee.write_text(employee_source)

if hosting_config is not None:
    args.hosting_config.write_text(json.dumps(hosting_config, indent=2) + "\n")
