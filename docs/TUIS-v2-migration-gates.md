# TUIS V2 — Master only (design, not deployed)

Owner retains Firebase Authentication. Non-owner credentials may move to a dedicated server-side identity service only after all direct client Firebase access paths are replaced by authorized backend operations. Never share Owner credentials or tokens. Do not store plaintext passwords. Use Argon2id, unique salts, rate limits, secure session cookies, CSRF protection, revocation and short-lived single-use reset tokens stored as hashes. Owner management requires recent authentication and server-side owner verification. All requests must enforce school scope and role permissions; deny by default.

## Migration gates
1. Inventory existing auth UIDs, record IDs, references, security rules, storage paths and login flows. Identify original A1 from trusted backup; do not guess or duplicate.
2. Build isolated emulator tests and server-side authorization for every data operation. Preserve stable record IDs and UID mappings. Existing password hashes may not be portable; use verified reset enrollment instead.
3. Test owner-only create, block, archive, restore, reset and audited deletion; verify session revocation, cross-school denial, concurrent requests, reset replay rejection and data integrity. Keep deletion separate from record archival.
4. Run migration dry run with counts and reference checks; backup and verify restoration. Keep existing login functional until users are enrolled and rollback is verified.
5. Review deployment controls and deploy Master only after end-to-end tests pass. Do not change child schools, billing, IAM or release gates. Disable legacy non-owner logins only after verification; permanent removal requires verified migration and recovery plan.

Status: design only. No production records or authentication accounts changed.
