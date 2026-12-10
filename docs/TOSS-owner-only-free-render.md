# TOSS Owner-only Authentication: external free runtime rehearsal

**Status:** non-production; do not deploy or connect production projects until all release gates pass.

The Owner continues to use Firebase Auth. EMP, AC, TV and PV authentication uses the existing V2 service (scrypt password digests, opaque revocable sessions); ST is a record. Non-owner sessions do not use Firebase custom tokens or create Firebase Auth accounts.

## Candidate runtime
Render's free Node web service can run the existing Express service. The service must keep permanent data in the existing school Firestore (not local ephemeral storage). Render documents 750 instance hours per workspace, idle suspension after 15 minutes and a cold start of about one minute. Without a payment method, exceeding included usage suspends services or builds. Render may also suspend free instances for excessive external database/API traffic. Thus this is a Master-only evaluation route, not a production SLA or proven 18-school capacity solution.

Source: https://render.com/docs/free
Keyless GCP access: https://render.com/docs/oidc
Google IAM: https://cloud.google.com/iam/docs/workload-identity-federation-with-other-providers

## External transport rehearsal
Opt-in server flag TOSS_IDENTITY_EXTERNAL_SESSION=render-keyless-v1; the staged frontend requires an explicitly reviewed HTTPS onrender.com API endpoint in the identity script's data-toss-identity-endpoint attribute. Same-origin current behavior is unchanged by default. Exact school origin CORS; no cross-site cookies; member session held only in browser memory, never in storage. Owner Firebase ID token is separate. Backend revocation is still authoritative.

The HTTP test verifies cross-school origin rejection, preflight allowlist, no cookie acceptance, Owner/member separation and revoked session denial. Local full regression: 62 tests, 62 passed. This is not proof that the external provider runtime or live school is ready.

## Release gates
- Verify free instance and OIDC availability; do not attach a payment method or upgrade.
- New federation grant requires explicit Owner authorization: scope it to exactly one reviewed Render service and Master project; no Owner, Editor, public access or broad workspace role; do not add credentials or grant access during this rehearsal. Do not reuse a hosting deployment principal broadly. Obtain a least-privilege runtime policy review; any missing permission blocks release.
- Keep all school configuration trusted server side, never supplied by request; separate project credentials and owner identity for every school, preserve existing update gates.
- Review external-domain artifact stamping, CSP, browser session transport and origin handling; perform actual Auth/Firestore emulator E2E, revocation, transaction, capacity/cold-start and authorization tests. Validate no additional Firebase Auth accounts are created.
- Current non-owner accounts and legacy data must be separately identified and approved, including the four unverified Master accounts; no broad deletion. Preserve Owner, current main, fee autosave and original data.
- Only deploy after verified Master release and reviewed controls. No child rollout until separate free capacity, authorization and school update controls are verified.
