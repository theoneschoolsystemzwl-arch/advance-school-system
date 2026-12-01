# Employee and family identity rollout
This branch replaces the previous admin account prototype. It requires the existing Owner-only workspace, verified Owner Firebase session, Firebase Authentication Email/Password, and a deployed privileged Cloud Function. Visitor forms additionally require Anonymous Authentication to be enabled; the deploy script does not change authentication providers or billing.
Role credentials use a deterministic school account alias internally (not an email mailbox). Owner reset is the recovery path. Temporary credentials are shown once and expire after 24 hours. A failed provisioning operation remains locked; an Owner reset may recover it. Never share real passwords in GitHub or chat.
The backend must have Firebase Auth administration and Firestore access via its runtime service account. No service account keys should be placed in source. Direct client access to role account documents is denied by default.
Existing school records remain in the Owner-only snapshot. Assigned module permissions are stored and displayed, but real shared school module read/write integration is not implemented. Employee self-attendance is separate from manual Owner attendance. Student/family lifecycle blocking after later academic changes is not yet connected.
Before enabling for real school members, run tests in a separate staging Firebase project configured for its own test Owner UID:
- unauthorized or non-Owner create/reset/block/permission calls rejected
- no user can read Owner workspace or another role's credentials
- new A1/T1/family IDs are unique; temporary password displayed once, expired credentials rejected, same password cannot be reused
- first login requires password change, old password fails after rotation, new login succeeds
- block disables Firebase sign-in and rejects existing sessions; restore requires explicit reset
- concurrent create/reset operations fail safely; interrupted calls do not issue active access
- attendance check-in/out is only for authenticated active employees and duplicate entries rejected
- Owner sees attendance; member sees only own profile and granted module labels
- visitor submission and CV visible only to Owner
- existing admission data and gallery intact after deployment.
The rollout script verifies billing is already enabled, compares the currently deployed rules against known previous/current rules, and uses a public-asset allowlist. It does not upgrade the project to Blaze. No live validation has been performed from this development environment.
