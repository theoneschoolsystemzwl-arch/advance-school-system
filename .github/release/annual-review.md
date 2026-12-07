# TOSS annual bonus and salary assessment review candidate

Production remains unchanged. Run the candidate against a locally generated Master build only:

    python -c "import runpy; runpy.run_path('.github/release/advance-annual-review-build.py')['apply']('path/to/master-build')"
    node .github/release/test-advance-annual-incentive.cjs

Includes the proposed three-package annual incentive, daily attendance base model, unique-month cycle and an Owner-only transient assessment worksheet, and a separate Owner-only point-policy client and Firestore rule candidate. The teacher payroll review panel previews completed months without writing payroll. All amounts in the annual calculation are integer paisa. The qualification calculator uses whole PKR. Highest qualifying degree only prevents repeated stacking.

Release gate:
- Confirm applicable lawful minimum pay, lawful deductions, protected leave and statutory overtime (not deferred or forfeited).
- Deploy and emulator-audit the candidate point-policy rule (Owner writes, delegated Admin reads), and add server-enforced authorization for private assessment evidence. Do not store assessment or point policy in shared workspace.
- Store finalized annual cycle and a payroll snapshot in the same transaction with revision checks, across academic sessions. Freeze duplicate month and payout, reconcile backdated edits via an explicit auditable correction.
- Verify contract effective period, complete attendance, school calendars and cross-session weeks. Test teacher, admin, owner and worker paths in emulator including unauthorized access. No migration or past pay changes without explicit review.
- Integrate staff payroll, persistent policy, assessment evidence/verification, final salary agreement and the final annual ledger UI. Current review code is non-persistent, not a production rollout.
