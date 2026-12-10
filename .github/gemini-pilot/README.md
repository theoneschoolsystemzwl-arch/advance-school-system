# School-17 Gemini Free pilot (staged; not live)

A real Gemini JSON intent planner + test-voice transcription + public-textbook image analysis.
Server-only Google credential; no key in browser, source, or Git. No school database data or
Firebase token is sent to Google Gemini. Account/student IDs and explicit payment amounts
are locally replaced with placeholders. Only non-sensitive synthetic prompts and public
book images; the owner explicitly previews/approves transmission, and native TOSS permissions
and payment confirmation remain. Do not send actual student names, documents, records, or
private audio to a free-tier service. No arbitrary model code execution or arbitrary database queries.

## Required activation
- Google AI Studio: dedicated Gemini Free project, billing disabled; no paid fallback.
- Cloudflare Workers Free plan: deploy the worker with Wrangler, or equivalent dashboard.
  Set GEMINI_API_KEY as a server secret. Set TOSS_OWNER_UID as a private server setting for
  the current S17 Firebase Owner. Change FREE_ONLY to true *only after* confirming billing
  is disabled. Never share the key in chat, Git, or client files.
- Verify an authenticated test call to the worker with a synthetic command from School-17.
  If key/model unavailable or quota exceeded, fail closed; no paid model fallback.
- Run prepare.py against the verified current S17 V3 Hosting files with the real HTTPS
  worker URL ending in /intent; then publish only with the existing inventory/hash guard.
  No Master or other schools changed. Do not publish the placeholder or claim live success.
- Test actual Gemini response, phone microphone audio and device speaker, and all supported
  native actions using synthetic fixtures; only then enable wider use.

Supported initial intents: chat, dashboard/session/admissions/parents/students/fees/staff/
attendance/exams/syllabus navigation, account/student open, reviewed fee payment, reviewed
public educational draft. Diary publication and unrestricted writes intentionally not wired.
Voice recordings are limited to 12 seconds, explicit non-sensitive test consent, transcription
review before a second intent request. Speech playback uses the device voice and may vary.
This is a real API implementation but not a verified live service until provisioned.

Local tests: node .github/gemini-pilot/test.mjs (mock provider only). No paid API invocation.

## Inline release
The School-17 Owner row now contains inline microphone, command field, send, speaker, image and language controls. The working Gemini backend remains free-only. Owner must consent to non-sensitive prompts and public educational images/audio; no school data is automatically sent to the model. Voice transcription submits the command. Native account/fee navigation is visible step by step. For a payment the local command must independently specify one matching account, month, amount and optional year. The native ledger validates authorization, locks and form identity and requires the normal confirmation before recording a real fee. No paid fallback or different school deployment. Other write actions are not implemented. Mock tests do not save live records.

## Local-first school action expansion
The exact reported AC25 July PKR 10,000 Urdu/English command is parsed and validated locally before the model's response can reject it. Local payment intents still use the authorized native ledger confirmation and month-lock workflow. Native Master Search resolves permitted student/parent/staff names and IDs, family relationships, record counts, and navigation to staff payroll, attendance, directory and exam modules. Payroll/attendance writes beyond the native manual forms are not enabled. Real names and school record values are resolved locally; do not speak private names to external speech transcription.

## Real model-driven agent (School 17 owner only)
The online worker now offers /agent with Gemini native function declarations. Each text command goes to Gemini directly; local code does not select a task through fixed command parsing. Gemini chooses and receives status feedback for each allowlisted tool. Full and explicit fees are connected to the real account/month ledger with native Save and confirmation, session/owner checks, and balance revalidation. Private student/parent/staff names are resolved and masked locally, actual balances and record values remain in local UI, and Gemini receives opaque IDs and status only. General model responses and public book drafts remain available. Existing consent and billing-disabled free tier are retained. Module navigation and record lookup/fee payment are connected; unrestricted attendance/payroll/exams/syllabus writes are not yet connected. Test with synthetic data only. The agent never dynamically executes generated code.
