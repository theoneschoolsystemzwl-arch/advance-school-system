#!/usr/bin/env python3
"""One-time owner-side provisioning. IAM only; no application data operations."""
import argparse
import json
import subprocess
import sys

PROJECTS = {
    "advance-school-system-zwl-2026": "175725072379",
    **dict(zip(
        ("toss-school-" + w for w in "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen".split()),
        "989688132571 377404364077 456392479999 1008602959342 1045908019122 244532203384 1000210090294 504562404267 442839454580 652992255227 1006539370515 873152124300 395497832548 806615463273 600948047025 233433053566".split()
    ))
}
GROUPS = {
    "master-one-seven": ("theoneschoolsystemzwl@gmail.com", list(PROJECTS)[:8]),
    "eight-sixteen": ("tosszwl786@gmail.com", list(PROJECTS)[8:]),
}
SA = "toss-permanent-delete-v2"
POOL = "toss-delete-v2"
ROLE = "TOSSDeletionWorkerV2"
MAPPING = {"google.subject": "assertion.sub", "attribute.repository_id": "assertion.repository_id"}
CONDITION = ("assertion.repository_id == '1477170688' && "
             "assertion.repository_owner_id == '308444448' && "
             "assertion.ref == 'refs/heads/main' && "
             "assertion.workflow_ref == 'theoneschoolsystemzwl-arch/advance-school-system/.github/workflows/toss-permanent-delete-rollout.yml@refs/heads/main'")
PERMS = sorted("datastore.entities.get datastore.entities.list datastore.entities.create datastore.entities.update datastore.entities.delete firebaseauth.users.get firebaseauth.users.update firebaseauth.users.delete storage.buckets.list".split())

def gc(account, project, *args):
    p = subprocess.run(["gcloud", *args, "--account="+account, "--project="+project, "--quiet", "--format=json"],
                       text=True, capture_output=True, timeout=180)
    if p.returncode:
        # These commands never request tokens, keys, or passwords. Limit
        # diagnostics to gcloud's reported error, with secret-looking lines withheld.
        lines=[line.strip() for line in p.stderr.splitlines() if line.strip()]
        detail=" | ".join(line[:350] for line in lines[-5:] if not any(x in line.lower() for x in ("access_token", "private_key", "authorization: bearer")))[:1200]
        raise RuntimeError("gcloud operation failed: " + " ".join(args[:4]) + " (exit " + str(p.returncode) + ") " + (detail or "No safe diagnostic returned."))
    return json.loads(p.stdout) if p.stdout.strip() else None

def require(ok, reason):
    if not ok:
        raise RuntimeError(reason)

def setup(account, project, apply):
    def g(*args): return gc(account, project, *args)
    number = PROJECTS[project]
    info = g("projects", "describe", project)
    require(str(info["projectNumber"]) == number and info["projectId"] == project, "Project number mismatch")
    policy = g("projects", "get-iam-policy", project)
    require(any(b["role"] == "roles/owner" and "user:"+account in b.get("members", []) and not b.get("condition") for b in policy.get("bindings", [])), "Selected email is not an unconditional project Owner")
    if not apply:
        print(project, "OWNER VERIFIED; dry run, no writes", flush=True)
        return
    g("services", "enable", "iam.googleapis.com", "iamcredentials.googleapis.com", "sts.googleapis.com")
    email = SA+"@"+project+".iam.gserviceaccount.com"
    accounts = g("iam", "service-accounts", "list") or []
    if not any(a.get("email")==email for a in accounts):
        g("iam", "service-accounts", "create", SA, "--display-name=TOSS school-local deletion worker")
    account_info = g("iam", "service-accounts", "describe", email)
    require(not account_info.get("disabled"), "Service account disabled")
    keys = g("iam", "service-accounts", "keys", "list", "--iam-account="+email, "--managed-by=user") or []
    require(not keys, "Unexpected user-managed service-account key; stop")
    role_name = "projects/"+project+"/roles/"+ROLE
    roles = g("iam", "roles", "list") or []
    if not any(r.get("name")==role_name for r in roles):
        g("iam", "roles", "create", ROLE, "--title=TOSS scoped deletion worker", "--permissions="+",".join(PERMS), "--stage=GA")
    role = g("iam", "roles", "describe", ROLE)
    require(not role.get("deleted") and role.get("stage")!="DISABLED" and sorted(role.get("includedPermissions", []))==PERMS, "Existing custom role differs; stop")
    pool_name = "projects/"+number+"/locations/global/workloadIdentityPools/"+POOL
    pools = g("iam", "workload-identity-pools", "list", "--location=global") or []
    if not any(p.get("name")==pool_name for p in pools):
        g("iam", "workload-identity-pools", "create", POOL, "--location=global", "--display-name=TOSS deletion pipeline")
    pool = g("iam", "workload-identity-pools", "describe", POOL, "--location=global")
    require(pool.get("state")=="ACTIVE" and not pool.get("disabled"), "Pool is inactive")
    provider_name = pool_name+"/providers/github"
    provider_args = ("--location=global", "--workload-identity-pool="+POOL)
    providers = g("iam", "workload-identity-pools", "providers", "list", *provider_args) or []
    require(all(p.get("name")==provider_name for p in providers), "Unexpected identity provider; stop")
    if not providers:
        g("iam", "workload-identity-pools", "providers", "create-oidc", "github", *provider_args,
          "--issuer-uri=https://token.actions.githubusercontent.com",
          "--attribute-mapping="+",".join(k+"="+v for k,v in MAPPING.items()),
          "--attribute-condition="+CONDITION)
    provider = g("iam", "workload-identity-pools", "providers", "describe", "github", *provider_args)
    require(provider.get("state")=="ACTIVE" and not provider.get("disabled")
            and provider.get("oidc",{}).get("issuerUri")=="https://token.actions.githubusercontent.com"
            and not provider.get("oidc",{}).get("allowedAudiences")
            and provider.get("attributeMapping")==MAPPING
            and provider.get("attributeCondition")==CONDITION, "Existing identity provider configuration differs; stop")
    principal = "principalSet://iam.googleapis.com/"+pool_name+"/attribute.repository_id/1477170688"
    sa_policy = g("iam", "service-accounts", "get-iam-policy", email)
    require(all(b.get("role")=="roles/iam.workloadIdentityUser" and b.get("members")==[principal] and not b.get("condition") for b in sa_policy.get("bindings", [])), "Unexpected service account impersonator; stop")
    if not sa_policy.get("bindings"):
        g("iam", "service-accounts", "add-iam-policy-binding", email, "--member="+principal, "--role=roles/iam.workloadIdentityUser", "--condition=None")
    wanted = {role_name, "roles/datastore.viewer", "roles/firebaseauth.viewer", "roles/storage.objectViewer"}
    member = "serviceAccount:"+email
    existing = [b for b in policy.get("bindings", []) if member in b.get("members", [])]
    require(all(b.get("role") in wanted and not b.get("condition") for b in existing), "Unexpected existing project role; stop")
    for role_id in sorted(wanted - {b["role"] for b in existing}):
        g("projects", "add-iam-policy-binding", project, "--member="+member, "--role="+role_id, "--condition=None")
    after = g("projects", "get-iam-policy", project)
    actual = {b["role"] for b in after.get("bindings", []) if member in b.get("members", []) and not b.get("condition")}
    require(actual == wanted, "Project role verification failed")
    print(project, "IAM CONFIGURED; await automated independent permissions audit", flush=True)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--group", choices=GROUPS, required=True)
    parser.add_argument("--apply", action="store_true", help="Provision scoped IAM only")
    parser.add_argument("--targets", nargs="+", help="Only these explicit project IDs within selected owner group")
    args=parser.parse_args()
    account, projects=GROUPS[args.group]
    if args.targets:
        if set(args.targets)-set(projects) or len(args.targets)!=len(set(args.targets)):
            parser.error("Targets must be unique and belong to the selected Gmail group")
        projects=args.targets
    print("Expected Google account:", account, "| targets:", len(projects), flush=True)
    failed=[]
    for project in projects:
        try:
            setup(account, project, args.apply)
        except (RuntimeError, subprocess.TimeoutExpired, ValueError, KeyError) as e:
            print(project, "BLOCKED:", str(e), flush=True)
            failed.append(project)
    print("Completed", len(projects)-len(failed), "/", len(projects), "| blocked:", ", ".join(failed) or "none", flush=True)
    return bool(failed)
if __name__=="__main__":
    sys.exit(main())
