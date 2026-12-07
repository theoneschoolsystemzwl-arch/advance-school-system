# Employee agreement and package review (Master only)
This branch is a review candidate, not a published release. It applies after the current unified staff build. The existing public version 1.13.6 was used as the local integration baseline.
- Silver: actual attendance clipped to assembly–dismissal, less short leave; explicitly recorded overtime outside counted hours is paid separately.
- Gold: actual check-in–check-out attendance less short leave, plus distinct explicit overtime. Overlap is not double-counted. Hourly rate is the contractual basic divided by scheduled teaching minutes for the month.
- Platinum: role defaults and manual selection are implemented. Its pay formula was not specified; new Platinum payroll is intentionally blocked until approved. Existing saved/legacy payroll is not reclassified automatically.
- Owner and administrator default Platinum; Admin Gold; Teacher/Worker Silver. Pay package is separate from account privileges, editable in agreements and effective month history retained.
- Compact fields and repeatable family/education/employment histories, month labels, private payment details and receipts, leave action and A4 profile header are candidates.
- New private agreement/receipt documents require the proposed Firestore match to be reviewed, emulator-tested, and deployed to Master before the client is activated. The fragment is intentionally not wired into production rules. No real confidential information is used.
- Teacher assignments and coordinator access are proposal metadata only. Existing Firebase workspace permissions expose a shared document/chunk snapshot; hiding controls is not an authorization boundary. The current Teacher full workspace grant must not be used as the solution. A class-scoped data model, server-enforced read/write checks, migration and cross-class deny tests are required before class-limited dashboard access can go live.
- Staff pay calculations currently read the owner attendance register; the staff self-recorded attendance source must be integrated and verified before release.
- No changes to child schools, existing data, existing authentication or Firebase production rules.
- Local tests: node syntax checks for changed generated scripts; package calculation and existing unified staff regression tests. Browser end-to-end/authenticated and security rules tests remain required.
