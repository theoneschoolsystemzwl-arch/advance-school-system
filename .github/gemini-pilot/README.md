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

## Diagnostic release
Live owner-only English and Urdu demo account navigation was verified on 2026-12-10. The Worker uses a bound fetch wrapper, follows only Google signing-key retrieval and rejects a non-Google final origin, and never follows redirects on API-key-bearing Gemini requests. This retains strict Firebase Owner UID, signature and free-only gating. Phone microphone, images and fee writes are not yet end-to-end verified.

On School-17 the Owner dashboard button is labeled Gemini AI FREE · TEST and opens the
Gemini diagnostic directly, without a special URL. Non-owner behavior stays unchanged.
Test mode cannot save fees or publish records. A real authenticated provider reply is still
required before enabling write actions. A failed request shows an error; no paid fallback.
No other school is updated.
