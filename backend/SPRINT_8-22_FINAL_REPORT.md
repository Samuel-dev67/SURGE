# Sprint 8-22 — Final Polish, Hardening & Deployment: Final Report

**Naming note:** an earlier session also produced a file at this path,
titled "Sprint 8-22 — Reliability Bug Fixes: YouTube + Audio Ingestion."
That was a different, earlier session that paused before reaching this
sprint's actual PRD-defined scope — its own closing line says so
explicitly. This report replaces it. That earlier work is preserved in
`SPRINT_HISTORY.md` under its own entry and was not undone.

## Executive summary

This sprint ran a full security audit, added a real AI-reliability test
suite, fixed one genuine performance issue (route-level code splitting)
and one genuine accessibility issue (dialog focus management), wrote a
complete production deployment guide, ran every regression check that
was runnable offline, and produced a PRD compliance table. No product
features were added, the GUI was not redesigned, and no Canvas UI or
later UI/UX work was started, per the sprint brief.

**Environment constraint, stated up front:** this session ran in a
sandbox with no network access and no installed `node_modules` in either
`backend/` or `frontend/`. `npm install`, `npm run build`, `npm run
lint`, and any test requiring a real third-party package could not run
as-is. Three trivial packages (`@google/generative-ai`,
`@supabase/supabase-js`, `dotenv`) were temporarily stubbed — each stub
does nothing but satisfy `import` resolution and throws if any real
method is called — purely so the app's own pure logic could be
genuinely exercised rather than left entirely unverified. `ts-fsrs` was
deliberately **not** stubbed, since faking its real scheduling math
would produce misleading results; those tests are reported BLOCKED
instead. The stub packages were deleted before this ZIP was built —
verify with `ls backend/node_modules` (should not exist) if you want to
confirm.

Every result below is labeled PASS, BLOCKED, or N/A, per the sprint
brief's own instruction — nothing here is a fabricated test result.

## 1. Security audit results

Manual trace of every request/data flow (not just a keyword grep),
covering RLS, ownership enforcement, auth/session handling, storage
security, upload validation, API authorization, rate limits, secrets
handling, external content handling, prompt injection, citation
fabrication, and provider failures.

**Result: no new vulnerabilities found.** Specifically verified:

- **Ownership enforcement**: every one of the 13 service files using
  `supabaseAdmin` (23 query call sites) scopes by `user_id` derived
  from the verified JWT (`req.user.id`, set only by `requireAuth`) —
  never from client-supplied input. No controller reads a
  client-supplied `userId`/`user_id`.
- **`document_chunks` access** (no direct `user_id` filter in
  `retrieval-service.js`'s own queries): safe because every caller
  passes a `materialId` already ownership-verified via
  `getMaterial(userId, id)` upstream; the table also carries RLS as a
  second-layer backstop.
- **RLS**: all 18 migrations creating/altering a user-owned table
  enable RLS with select/insert/update/delete policies scoped to
  `auth.uid()`.
- **Auth/session handling**: `requireAuth` validates the bearer JWT via
  `supabaseAdmin.auth.getUser(token)`; confirmed applied to every
  protected route.
- **Storage security**: `storage-service.js` is the sole module
  touching Supabase Storage; paths are only ever read from an
  already-ownership-verified `material` row, filenames sanitized before
  use.
- **Upload validation**: multer size limits enforced with a translated
  400 (not a raw error) on `LIMIT_FILE_SIZE`.
- **Rate limits**: a general app-wide limiter plus dedicated stricter
  limiters on every AI/YouTube-import/audio route.
- **Secrets handling**: `error-handler.js` never leaks stack
  traces/internal messages on 500s; full-repo scan for API-key-shaped
  strings found nothing outside `.env.example` placeholders; no `.env`
  present.
- **Prompt injection**: `sanitizeExcerptText()` in `prompt-builder.js`
  neutralizes forged excerpt-boundary markers inside retrieved chunk
  text before prompt assembly — verified by a new automated test.
- **Citation fabrication**: every `parse*Response()` cross-checks
  model-returned citation indexes against the server-built citable map
  and drops anything fabricated/out-of-range — verified by new
  automated tests.
- **Provider failures**: every Gemini call is wrapped and rethrown as a
  typed error (502, or 503 if the API key is simply missing) rather than
  an unhandled crash.

**One config-hygiene finding (not app code):** `searxng-settings.yml`'s
`server.secret_key` is a placeholder value committed for local-dev
convenience. Not a code vulnerability, but flagged in `DEPLOYMENT.md`
§6 as a step to regenerate before any real deployment.

## 2. AI reliability results

New file: `backend/scripts/test-ai-reliability.mjs` — 27 tests against
the app's real, exported pure functions, run with Node's built-in test
runner (`node:test`, no new dependency). **Actually executed in this
sandbox: 27/27 passing.**

| PRD item | Result |
|---|---|
| Grounding | PASS |
| Citation validation | PASS |
| Malformed AI output | PASS (all 7 parsers) |
| Prompt injection resistance | PASS (structural defense only — see caveat below) |
| Retrieval failures | BLOCKED — needs a live/mocked Supabase RPC call |
| Empty retrieval | PASS |
| Provider failures | BLOCKED — needs a live Gemini key or mocked SDK |
| Long documents | PASS |
| Malformed/bad source data | PASS |

**Caveat on prompt injection:** this suite verifies that a forged
boundary marker inside untrusted chunk text is neutralized before the
prompt is assembled — the structural defense, testable offline. Whether
a live Gemini model actually obeys injected instructions despite the
"untrusted reference data" framing is a live-model behavioral question;
it needs a manual adversarial test with a real API key, not an offline
test.

## 3. Performance results

- **Fixed**: all 20 non-landing route pages in `frontend/src/App.jsx`
  were static imports (entire app shipped in the initial bundle).
  Converted to `React.lazy()` + a single `Suspense` boundary reusing the
  existing loading spinner. No visual change; every lazy import's
  destructured export name was verified against the real file.
- **Not measurable here**: no bundler available in this sandbox to
  produce a before/after bundle-size number (BLOCKED — needs `npm
  install` + `vite build`).
- **No duplicate AI calls found** — embedding generation already
  batches with retry.
- **Indexes present** on every foreign key / hot-filter column across
  all 18 migrations.
- **Caching**: Whisper model weights already cached to disk after first
  download, not re-fetched per request.
- **Reviewed, left alone**: `study-plan-service.js` does one sequential
  DB call per user-selected subject/material when creating a plan
  (small, UI-bounded selection, not a hot path) — documented rather
  than "optimized," per the brief's own instruction not to
  prematurely optimize.

## 4. Accessibility results

- **Fixed**: the shared `Dialog` primitive (`components/ui/dialog.jsx`,
  used by 8 dialogs app-wide) had no `aria-labelledby`/
  `aria-describedby`, no focus moved into it on open, no focus restored
  on close, and no Tab-key focus trap. Implemented the standard
  WAI-ARIA Dialog (Modal) Pattern — zero visual change.
- **No bare `<img>` without `alt`** anywhere in the frontend.
- **Focus-visible states**: every `outline-none` in the design system's
  interactive primitives is paired with `focus-visible:ring-2` — no
  outline-removed-without-replacement anti-pattern found.
- **Status indicators** already pair icon + text with color, never
  color alone.
- **Form labels**: no genuinely unlabeled input found at any call site.
- **Clickable non-interactive elements**: the one grep hit
  (`conversation-sidebar.jsx`) turned out to be real `<button>`
  elements plus a correctly `aria-hidden` overlay scrim, not a genuine
  issue.
- **BLOCKED**: full-page contrast-ratio measurement and a live
  keyboard-only click-through both need a rendered browser, not
  available in this sandbox. Recommended as first follow-up once this
  is running locally or deployed.

## 5. Deployment configuration

New file: `DEPLOYMENT.md` (repo root). Covers the PRD's target
architecture end to end:

- Complete, code-verified environment variable reference for both
  `backend/.env` and `frontend/.env` (every `process.env.*`/`VITE_*`
  usage was grepped directly from source, not copied from an old doc).
- Vercel frontend setup, including SPA fallback routing.
- Backend host setup, with an explicit explanation of why this backend
  needs a persistent-process host rather than serverless functions
  (Whisper's on-disk model cache, SSE-style chat responses).
- Supabase migration steps, Storage bucket privacy check, pgvector
  confirmation.
- Gemini config + model-name-currency caveat.
- SearXNG self-hosting instructions + the `secret_key` hygiene note.
- Whisper disk/memory sizing notes.
- A worked example of how `FRONTEND_ORIGIN` and `VITE_API_BASE_URL`
  must point at each other's real deployed URLs — the single most
  common first-deploy misconfiguration.
- Migration instructions, cost notes (₹0-constraint honored), and a
  step-by-step health/startup verification checklist you can run
  yourself once deployed.

## 6. Environment variables

See `DEPLOYMENT.md` §1 for the full table (10 backend vars, 3 frontend
vars) — every one verified against actual `process.env`/`import.meta.env`
usage in source, not assumed from `.env.example`.

## 7. Migration/deployment instructions

See `DEPLOYMENT.md` §§2–4, §9. Summary: run all 18 files in
`backend/supabase/migrations/` via the Supabase SQL Editor, in order;
this repository does not run migrations automatically.

## 8. Tests performed (actually executed in this sandbox)

| Test | Result |
|---|---|
| `node --check` on all 63 backend `.js` files | PASS — zero syntax errors |
| `node --test scripts/test-ai-reliability.mjs` (new) | PASS — 27/27 |
| `node --test scripts/test-learning-priority.mjs` (existing) | PASS — 21/21 checks |
| `node --test scripts/test-searxng-provider.mjs` (existing) | PASS |
| `node --test scripts/test-youtube-source-service.mjs` (existing) | PASS |
| `node scripts/verify-integration.mjs` (existing, static checks) | 40 PASS, 5 expected-FAIL (no real `.env` here), 7 correctly BLOCKED |
| Bracket/brace/paren balance check on every file edited this sprint | PASS |
| Repo-wide secret scan | PASS — nothing outside `.env.example` placeholders |
| Migration numbering/completeness | PASS — 18 files, sequential, no gaps |

## 9. Tests blocked

| Test | Blocked by |
|---|---|
| `npm run build` / `npm run lint` (frontend) | No network access to `npm install` here |
| `test-fsrs-scheduler.mjs`, `test-audio-transcription-service.mjs` | Need real `ts-fsrs`/audio-decoder packages — deliberately not stubbed |
| Live Gemini call / provider-failure behavior | No API key/network here |
| Live Supabase RLS / two-account IDOR test | No live Supabase project here |
| Live SearXNG connectivity | No Docker/network here |
| Live YouTube transcript fetch | No network here |
| Bundle-size before/after measurement | No bundler available here |
| Full keyboard-only + contrast-ratio browser QA | No live browser here |
| End-to-end auth/CORS/deploy verification | Needs your real deployed environment — see `DEPLOYMENT.md` §10 |

## 10. Known limitations

- Performance/accessibility fixes are code-reviewed and logically sound
  but not measured/exercised live in this sandbox.
- The AI reliability suite cannot test live-model injection resistance,
  only the app's own structural defenses.
- `README.md`'s environment-variable and migration-count references
  predate Sprints 8-16–8-21 and are now stale; `DEPLOYMENT.md` is the
  current reference. Reconciling README is recommended follow-up, not
  done this sprint to avoid touching narrative sections outside scope.

## 11. PRD compliance

See `SPRINT_HISTORY.md`'s Sprint 8-22 entry for the full requirement-by-
requirement table. Summary: every PRD feature has a real, inspected
implementation (✅ COMPLETE); every ⚠️ item is "needs your live
environment to run," not "not built"; zero ❌ missing; zero 🟡 scope
deviations.

## 12. Recommended post-V1 UI/UX work

Per your own separate plan, not done this sprint:
- Fold `DEPLOYMENT.md` into `README.md` §10/§14, or link it.
- Consider a per-page loading skeleton for the now-lazy-loaded routes if
  code-split chunk sizes make the shared spinner noticeable on slow
  connections.
- A full contrast-ratio audit against the dark-mode palette once a live
  browser is available.

---

Per the sprint brief: no new product features, no GUI redesign, no
Canvas UI, no later UI/UX work started. Stopping here as instructed.
