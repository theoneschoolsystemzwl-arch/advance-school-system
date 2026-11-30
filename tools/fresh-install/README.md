# Read-only fresh-install verification

This checker never deletes, imports, or creates data. It explicitly targets only the proposed new project advance-school-system-zwl-2026. Run only after confirming the actual new project ID, enabling the new project's Authentication and Firestore, and authenticating with appropriately scoped Application Default Credentials. No original-school credential or project should be reused.

With Node.js 20+, install dependencies in this directory. Before provisioning: run ADVANCE_FIREBASE_PROJECT=advance-school-system-zwl-2026 npm run verify -- before-owner. After provisioning the sole owner and granting an audited owner custom claim via authorized backend, run ADVANCE_FIREBASE_PROJECT=advance-school-system-zwl-2026 ADVANCE_OWNER_UID=<verified-new-owner-uid> npm run verify -- after-owner.

Checks Auth list and Firestore root collections. It does not check billing, Storage, other database instances, IAM, security rules, client role enforcement or full application behavior. Independently check these before release. If the actual new project ID differs, review and update all project guards together. The script has not been executed against Firebase in this chat; no results are claimed. No password or credential is included.
