# Advance School System

Independent, data-free copy of The One School System Zafarwal software. Keep this repository private unless the owner explicitly approves a change.

## Migration checkpoint — 2026-11-30

- [x] Dedicated private GitHub repository created.
- [ ] Recover the full application source / verified Hosting inventory from the original project.
- [ ] Audit static assets and source for embedded personal records, old school branding/contact details, credentials, project identifiers, URLs and deployment targets.
- [ ] Create or verify a dedicated Firebase Spark project. Do not enable paid billing.
- [ ] Set up separate Authentication, Firestore and any supported storage needed by the software. Start empty; do not export or import original-school data or users.
- [ ] Configure new web app identifiers and separate Hosting target, deploy credentials, and security rules. Never reuse old-school credentials or deployment workflows.
- [ ] Test all original software modules against the new project, including isolation and role permissions.
- [ ] Set up separate Android application ID, build and signing configuration; test installation alongside the original app.
- [ ] Create the new owner only after the owner supplies the intended identity.

## Source audit

Original source repository: https://github.com/theoneschoolsystemzwl-arch/the-one-school-system-zafarwal

The current original repository contains 15 recovered web files, but is not a complete verified source snapshot. The homepage references missing files: `toss-whatsapp-birthday.js`, `toss-birthday-admin-permission.js`, `toss-whatsapp-birthday.css`, and `toss-birthday-admin-permission.css`. Other routes and modules must be reconciled with the full release inventory. Its existing Firebase module explicitly points to the original Firebase project. Do not deploy or reuse that module as-is.

No production deployment configuration is added here until an independent Firebase project is verified. No original school records, credentials or application files have been copied in this checkpoint. A repository existing is not evidence of a complete clone.
