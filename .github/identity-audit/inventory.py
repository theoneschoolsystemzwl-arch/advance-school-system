"""Read school inventory using the existing GitHub deployment identity.

Only aggregate counts and integrity results are printed. No requests mutate data.
"""
import hashlib
import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request

TOKEN = os.environ["ACCESS_TOKEN"]


def fetch(url, authenticated=True):
    headers = {"Authorization": "Bearer " + TOKEN} if authenticated else {}
    request = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(request, timeout=25) as response:
        return json.load(response)


def decode(value):
    if "mapValue" in value:
        return {key: decode(item) for key, item in value["mapValue"].get("fields", {}).items()}
    if "arrayValue" in value:
        return [decode(item) for item in value["arrayValue"].get("values", [])]
    for kind in ("stringValue", "booleanValue", "nullValue", "doubleValue"):
        if kind in value:
            return value[kind]
    if "integerValue" in value:
        return int(value["integerValue"])
    return None


def document(url):
    return decode({"mapValue": {"fields": fetch(url).get("fields", {})}})


def documents(url):
    count = 0
    next_page = ""
    while True:
        response = fetch(url + "?pageSize=1000" + ("&pageToken=" + urllib.parse.quote(next_page) if next_page else ""))
        count += len(response.get("documents", []))
        next_page = response.get("nextPageToken")
        if not next_page:
            return count


def inventory(project, label):
    base = "https://firestore.googleapis.com/v1/projects/" + project + "/databases/(default)/documents"
    report = {"school": label, "project": project}
    try:
        # The only identifying value needed for the read is already in public app code.
        with urllib.request.urlopen("https://" + project + ".web.app/bootstrap.js", timeout=25) as response:
            bootstrap = response.read(1000000).decode("utf-8")
        match = re.search(r"const OWNER_UID=['\"]([A-Za-z0-9_-]{1,128})['\"]", bootstrap)
        if not match:
            raise ValueError("owner-config-unavailable")
        owner_uid = match.group(1)
        root_url = base + "/advanceOwnerWorkspace/" + owner_uid
        root = document(root_url)
        if not isinstance(root.get("revision"), int):
            raise ValueError("invalid-workspace-revision")
        snapshot = root.get("snapshot")
        if not isinstance(snapshot, str):
            if root.get("format") == 2 and re.fullmatch(r"g[a-f0-9]{32}", root.get("generation", "")) and 0 < root.get("chunkCount", 0) <= 160:
                ids = [root["generation"] + "-" + str(index) for index in range(root["chunkCount"])]
            elif root.get("format") == 3 and isinstance(root.get("chunkIds"), list) and 0 < len(root["chunkIds"]) <= 160 and all(re.fullmatch(r"g[a-f0-9]{32}-0", value) for value in root["chunkIds"]):
                ids = root["chunkIds"]
            else:
                raise ValueError("invalid-workspace-manifest")
            contents = {}
            for chunk_id in dict.fromkeys(ids):
                text = document(root_url + "/chunks/" + chunk_id).get("content")
                if not isinstance(text, str) or (root.get("format") == 3 and "g" + hashlib.sha256(text.encode()).hexdigest()[:32] + "-0" != chunk_id):
                    raise ValueError("invalid-workspace-chunk")
                contents[chunk_id] = text
            snapshot = "".join(contents[value] for value in ids)
        data = json.loads(snapshot)
        if document(root_url).get("revision") != root["revision"]:
            raise ValueError("workspace-changed-during-read")
        academic = data.get("academic", {})
        registry = academic.get("familyRegistry", {})
        parents = registry.get("parents", {})
        students = registry.get("students", {})
        staff = data.get("employeeDirectory", {}).get("records", {})
        role_counts = {}
        for row in staff.values():
            role = row.get("role", "unclassified")
            role = role if role in ("Owner", "Admin", "Teacher", "Employee", "Visitor", "Student", "Parent") else "unclassified"
            role_counts[role] = role_counts.get(role, 0) + 1
        tagged_families = sum("(demo)" in str(row.get("name", "")).lower() or any("(demo)" in str(row.get(key, {}).get("name", "")).lower() for key in ("father", "mother")) for row in parents.values())
        report.update({"workspaceRevision": root["revision"], "workspaceSha256": hashlib.sha256(snapshot.encode()).hexdigest(),
                       "families": len(parents), "students": len(students), "staffRoles": role_counts,
                       "demoTaggedFamilies": tagged_families,
                       "demoTaggedStudents": sum("(demo)" in str(row.get("name", "")).lower() for row in students.values()),
                       "sessions": len(academic.get("sessions", [])),
                       "studentFamilyOrphans": sum(row.get("account") not in parents for row in students.values())})
        try:
            users = total = owner_matches = 0
            page = ""
            while True:
                url = "https://identitytoolkit.googleapis.com/v1/projects/" + project + "/accounts:batchGet?maxResults=1000"
                response = fetch(url + ("&nextPageToken=" + urllib.parse.quote(page) if page else ""))
                for user in response.get("users", []):
                    total += 1
                    owner_matches += user.get("localId") == owner_uid
                    users += bool(user.get("disabled"))
                page = response.get("nextPageToken")
                if not page:
                    break
            report["auth"] = {"users": total, "configuredOwnerMatches": owner_matches, "disabled": users}
        except urllib.error.HTTPError as error:
            report["authReadHttp"] = error.code
        report["v2Records"] = documents(base + "/tossIdentityV2Records")
        report["status"] = "read"
    except urllib.error.HTTPError as error:
        report["status"] = "http-" + str(error.code)
    except (ValueError, KeyError, TypeError):
        report["status"] = "invalid-or-changed-workspace"
    except (OSError, TimeoutError):
        report["status"] = "network-unavailable"
    print(json.dumps(report, sort_keys=True), flush=True)


inventory("advance-school-system-zwl-2026", "MASTER")
for number, word in enumerate(("one", "two", "three", "four", "five", "six", "seven", "eight", "nine",
                               "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen"), 1):
    inventory("toss-school-" + word, "S" + str(number).zfill(2))
