#!/usr/bin/env python3
"""Owner-authorized, additive IAM preview setup. Never deletes records or enables billing.
Default mode prints a plan. --apply-readonly requires the correct active Owner account;
run only in an authorized Google Cloud CLI session. No service-account keys.
"""
import argparse
import json
import subprocess

OWNER = None
PROJECTS = ("advance-school-system-zwl-2026",) + tuple(
    "toss-school-" + word for word in ("one","two","three","four","five","six","seven"))
ACCOUNT_ID = "toss-delete-preview"
ROLES = ("roles/datastore.viewer", "roles/firebaseauth.viewer")
POOL_PROJECT = "175725072379"
POOL = "school-github"
PROVIDER = "github-main"
SUBJECT = "repo:theoneschoolsystemzwl-arch/advance-school-system:ref:refs/heads/main"
PRINCIPAL = f"principal://iam.googleapis.com/projects/{POOL_PROJECT}/locations/global/workloadIdentityPools/{POOL}/subject/{SUBJECT}"

def read(*args):
    return json.loads(subprocess.check_output(["gcloud", *args, "--format=json"], text=True))
def mutate(*args):
    subprocess.run(["gcloud", *args, "--quiet", "--format=none"], check=True)

def account_email(p):
    return f"{ACCOUNT_ID}@{p}.iam.gserviceaccount.com"

def check_policy(p, policy):
    assert any(b["role"] == "roles/owner" and not b.get("condition") and
               "user:"+OWNER in b.get("members",[]) for b in policy["bindings"]), f"{p}: expected Owner not found"
    for b in policy["bindings"]:
        if "serviceAccount:"+account_email(p) in b.get("members",[]):
            assert b["role"] in ROLES and not b.get("condition"), f"{p}: unexpected existing service account role"
def check_account(p, require_binding=False):
    email = account_email(p)
    accounts = read("iam","service-accounts","list","--project="+p)
    match = [a for a in accounts if a["email"] == email]
    if not match:
        return False
    assert len(match)==1 and not match[0].get("disabled"), f"{p}: unexpected service-account status"
    policy = read("iam","service-accounts","get-iam-policy",email,"--project="+p)
    if require_binding:
        assert len(policy.get("bindings",[]))==1, f"{p}: expected impersonation grant not found"
    for b in policy.get("bindings",[]):
        assert b["role"]=="roles/iam.workloadIdentityUser" and set(b.get("members",[]))=={PRINCIPAL} and not b.get("condition"), f"{p}: unexpected impersonation grant"
    keys = read("iam","service-accounts","keys","list","--iam-account="+email,"--managed-by=user","--project="+p)
    assert not keys, f"{p}: user-managed service-account keys found"
    return True

def preflight():
    active = read("auth","list","--filter=status:ACTIVE")
    assert len(active)==1 and active[0]["account"]==OWNER, "Wrong active Google account; stop"
    providers = read("iam","workload-identity-pools","providers","list","--project="+POOL_PROJECT,"--location=global","--workload-identity-pool="+POOL)
    assert len(providers)==1, "Pool has unexpected providers; stop"
    provider = providers[0]
    assert provider["name"].endswith("/providers/"+PROVIDER) and not provider.get("disabled") and provider.get("state")=="ACTIVE", "Expected active provider not found"
    assert provider.get("oidc",{}).get("issuerUri")=="https://token.actions.githubusercontent.com", "Unexpected OIDC issuer"
    assert provider.get("attributeMapping",{}).get("google.subject")=="assertion.sub", "Unexpected subject mapping"
    assert provider.get("attributeCondition"), "No provider restriction; stop"
    existing={}
    for p in PROJECTS:
        check_policy(p, read("projects","get-iam-policy",p))
        existing[p] = check_account(p)
    return existing

def apply():
    existing=preflight()
    for p in PROJECTS:
        email=account_email(p)
        if not existing[p]:
            mutate("iam","service-accounts","create",ACCOUNT_ID,"--project="+p,"--display-name=TOSS read-only record preview")
        for role in ROLES:
            mutate("projects","add-iam-policy-binding",p,"--member=serviceAccount:"+email,"--role="+role,"--condition=None")
        mutate("iam","service-accounts","add-iam-policy-binding",email,"--project="+p,"--member="+PRINCIPAL,"--role=roles/iam.workloadIdentityUser","--condition=None")
        policy=read("projects","get-iam-policy",p)
        check_policy(p,policy)
        for role in ROLES:
            assert any(b["role"]==role and "serviceAccount:"+email in b.get("members",[]) and not b.get("condition") for b in policy["bindings"]), f"{p}: role not verified"
        assert check_account(p, require_binding=True)
        print(p, "read-only preview IAM verified")
    print("No record deletes, keys, billing changes, or School 8-17 changes.")

if __name__ == "__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--apply-readonly",action="store_true")
    parser.add_argument("--owner-email", help="Expected active Google project Owner (never stored in this public repository)")
    args=parser.parse_args()
    if args.apply_readonly:
        if not args.owner_email:
            parser.error("--owner-email is required")
        OWNER = args.owner_email
        if not __debug__:
            raise RuntimeError("Do not disable preflight assertions")
        apply()
    else:
        print("PLAN ONLY; no Google Cloud calls or changes")
        print("Owner: supplied by authorized operator at execution")
        for p in PROJECTS:
            print(p, account_email(p), " ".join(ROLES))
        print("Exact GitHub main subject:", SUBJECT)
        print("Permanent execution permissions intentionally excluded until tested.")

