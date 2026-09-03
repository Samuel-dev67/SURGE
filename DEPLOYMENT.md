# StudyGen AI — Production Deployment Guide

Sprint 8-22 deliverable. This is the single reference for taking StudyGen
AI from local development to a live deployment, matching the PRD's target
architecture:

```
Frontend (React/Vite SPA)  ───────────────►  Vercel (or any static host)
Backend/API (Node/Express) ───────────────►  A Node-capable host (Render, Railway, Fly.io, a VPS, ...)
Database / Auth / Storage  ───────────────►  Supabase (already hosted — nothing to deploy)
AI (generation + embeddings) ─────────────►  Google Gemini API
Web Research                ─────────────►  A self-hosted SearXNG instance
Audio Transcription         ─────────────►  Local (Whisper via @xenova/transformers, runs inside the backend process)
```

Nothing here assumes Vercel has to host everything — only the frontend
static build is a Vercel-shaped artifact. The backend is a plain
long-running Node/Express process and needs a host that keeps a process
alive (Vercel's serverless functions are not a good fit for it: SSE-style
streaming chat responses, in-process Whisper transcription, and a
15-minute rate-limit window all assume one long-lived process, not a
cold-started function per request).

---

## 1. Environment variables — complete reference

This is the full, current list of every environment variable the code
actually reads (verified by grepping `process.env` across `backend/src`
and `frontend/src` — not copied from an old doc). If a variable isn't
here, the code doesn't use it.

### `backend/.env` (server-side only — never shipped to the browser)

| Variable | Required | Default if unset | Notes |
|---|---|---|---|
| `PORT` | No | `4000` | Most hosts (Render, Railway, Fly.io) inject this automatically — leave it unset and let the platform manage it unless self-hosting on a VPS. |
| `NODE_ENV` | Recommended | — | Set to `production`. Controls `morgan` log format (`combined` vs `dev`) — no other behavior depends on it today. |
| `FRONTEND_ORIGIN` | **Yes** | `http://localhost:5173` | Must be the exact deployed frontend origin (e.g. `https://studygen.vercel.app`, no trailing slash). CORS (`server.js`) allows exactly one origin — get this wrong and every browser request fails with a CORS error, not a 401/403. |
| `SUPABASE_URL` | **Yes** | — | Your Supabase project URL. |
| `SUPABASE_SERVICE_ROLE_KEY` | **Yes** | — | **Secret.** Bypasses RLS entirely — see `db/supabase-client.js`'s own comment. Never expose this to the frontend, never log it, never commit it. |
| `SUPABASE_ANON_KEY` | **Yes** | — | Used server-side by `db/supabase-anon-client.js` (auth-adjacent flows only — see that file). Safe to be the same value as the frontend's anon key; it's still meant to stay out of version control regardless. |
| `GEMINI_API_KEY` | **Yes** | — | **Secret.** Without this, the app boots (per `gemini-service.js`'s `503` on missing key) but every AI feature (chat, summary, quiz, flashcards, notes, smart study, visual, research) returns a clear 503 rather than crashing. |
| `GEMINI_MODEL` | No | `gemini-3.6-flash` (per `.env.example`) | Verify this model name is still current in Google's model list before deploying — model names/availability change independently of this codebase. |
| `EMBEDDING_MODEL` | No | `gemini-embedding-001` (per `.env.example`) | Same caveat — verify current availability. |
| `SEARXNG_BASE_URL` | No (Web Research degrades gracefully without it) | `http://localhost:8080` | Must point at a **self-hosted** SearXNG instance with `json` output enabled — see §4. Pointing this at a public instance is explicitly unsupported (most disable JSON output or rate-limit it) and at `localhost` in a deployed environment will simply fail closed since the backend host has no `localhost:8080` of its own. |
| `WHISPER_MODEL` | No | `Xenova/whisper-tiny.en` | Downloaded once from Hugging Face on first transcription and cached to disk — the backend host needs one-time outbound access to `huggingface.co`. See §5 for the disk/memory implications on serverless-style hosts. |

### `frontend/.env` (baked into the static build at build time — Vite inlines `VITE_*` vars)

| Variable | Required | Notes |
|---|---|---|
| `VITE_SUPABASE_URL` | **Yes** | Same Supabase project URL as the backend. |
| `VITE_SUPABASE_ANON_KEY` | **Yes** | The anon (public) key — safe for the browser by design; this is what Supabase's RLS is for. |
| `VITE_API_BASE_URL` | **Yes** | The deployed backend's public URL (e.g. `https://studygen-api.onrender.com`). **There is no runtime env var support for a static SPA** — this value is baked in at `npm run build` time. A different backend URL means a new build, not a config change on the already-built files. |

None of the four frontend variables are secrets by design (Supabase's
anon key + RLS is exactly the mechanism meant to make this safe), but
they're still environment-specific and shouldn't be hardcoded.

---

## 2. Frontend deployment (Vercel)

1. Connect the repository to Vercel, with **Root Directory** set to `frontend/`.
2. Build command: `npm run build` (Vercel auto-detects Vite; this is the default).
3. Output directory: `dist` (Vite's default, already correct — no `vercel.json` needed unless you want to override defaults).
4. Set the three `VITE_*` environment variables in Vercel's project settings (Production, and Preview if you want preview deployments to hit a real backend).
5. **SPA fallback routing**: Vercel's static hosting already serves `index.html` for unknown paths on a Vite/SPA project by default — verify this after first deploy by loading a deep route directly (e.g. `/dashboard`) and hard-refreshing; if it 404s, add a `vercel.json` rewrite (`{ "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }] }`).
6. Every deploy is a fresh static build — if `VITE_API_BASE_URL` changes (e.g. backend moves hosts), redeploy the frontend, not just update an env var and expect it to take effect.

## 3. Backend deployment (any Node host)

The backend has no platform-specific config file in this repo (no
`Dockerfile`, `render.yaml`, `Procfile`) — it's deliberately a plain
`node src/server.js` process, deployable anywhere that runs Node 18+.

**Render / Railway / Fly.io (typical PaaS flow):**
1. Root directory: `backend/`.
2. Build command: `npm install`.
3. Start command: `npm start` (→ `node src/server.js`).
4. Set every `backend/.env` variable from §1 in the platform's environment configuration.
5. Health check path: `GET /health` or `GET /api/health` (identical handler, mounted at both — see `server.js`) — set whichever your platform's health-check config expects.
6. These platforms typically inject `PORT` automatically; the app already reads `process.env.PORT` with a `4000` fallback, so nothing to change.

**Plain VPS:** `npm install --production`, then run `node src/server.js` under a process supervisor (systemd, pm2) so it restarts on crash/reboot. Put it behind a reverse proxy (nginx/Caddy) for TLS termination — the app itself serves plain HTTP.

**Important — this is a stateful, long-running process, not serverless:**
Whisper's model weights are downloaded once and cached to disk on first
transcription (§5). A platform that spins up a fresh container per
request (rather than keeping one warm process) will re-download the
model on every cold start, which is slow and defeats the point of the
cache. Pick a host that keeps the backend as one persistent process.

## 4. Supabase configuration

Nothing to "deploy" — it's already a hosted service. What's required:

1. Create the project (or use an existing one).
2. Run every file in `backend/supabase/migrations/`, **in numeric order**, in the Supabase SQL Editor. They are not idempotent and later migrations depend on earlier ones — see each file's own header comment. **This repository does not run migrations for you** — a fresh Supabase project has none of this schema until you do this manually.
3. Confirm `pgvector` is enabled (required by the embeddings/retrieval migrations, `0007`/`0008`) — Supabase enables this automatically when a migration calls for the `vector` type, but verify under Database → Extensions if a migration errors.
4. Confirm the `study-materials` Storage bucket exists (created by one of the early migrations) and is **private**, not public — file access goes exclusively through the backend's signed URLs (`storage-service.js`), never a public bucket URL.
5. Copy the project URL, anon key, and service role key into both `.env` files per §1.

## 5. AI (Gemini) configuration

1. Get a Gemini API key from Google AI Studio.
2. Set `GEMINI_API_KEY` in the backend environment. Nothing else to deploy — it's a hosted API.
3. Verify `GEMINI_MODEL`/`EMBEDDING_MODEL` are still valid model names at deploy time (Google's available models change over time independent of this codebase — check Google's current model list rather than trusting the `.env.example` defaults blindly).
4. **Rate limits**: the app's own `aiLimiter` (see `routes/ai.js`) bounds outbound Gemini calls per user, but verify your Gemini API tier's own quota is sufficient for expected traffic — a quota error surfaces to the user as a handled `502`/`503` (see `gemini-service.js`), not a crash, but it's still a degraded experience worth sizing for.

## 6. Web Research (SearXNG) configuration

Web Research (`POST /api/ai/research`) is the one feature requiring you
to run your own auxiliary service — see `docs/searxng-local-setup.md`
for the full local Docker setup, which is directly reusable for
production: run the same `searxng/searxng` container on whatever host
runs your backend (or an adjacent one on the same private network), with
`json` output format enabled, and point `SEARXNG_BASE_URL` at it.

**Do not point production at a public SearXNG instance** — most disable
JSON output or impose their own rate limits/ToS that this project
doesn't control. Self-hosting is what keeps this a genuinely free (₹0)
dependency.

**Security note on `searxng-settings.yml`:** the `server.secret_key`
value currently committed in this repo's `searxng-settings.yml` is a
placeholder used for local development. **Generate a new random value
for any real deployment** (any long random string works — SearXNG uses
it for its own internal session handling) rather than reusing the
committed one, the same way you wouldn't reuse a committed database
password. This is a config file, not app code, so it's outside the
Sprint 8-22 code-security-audit fixes, but flagged here since it's a
genuine before-you-deploy checklist item.

Also confirm the SearXNG container isn't exposed to the public internet
unnecessarily — it only needs to be reachable from your backend, not
from arbitrary clients.

## 7. Audio Transcription (Whisper) — no separate deployment, but sizing matters

`@xenova/transformers` runs Whisper locally inside the backend process
(ONNX Runtime + WASM) — no API key, no separate service, no additional
deployment step. Two things to size for on your chosen host:

- **Disk**: the model (~40MB for the default `whisper-tiny.en`) downloads once from Hugging Face and is cached to disk — the host needs persistent (not ephemeral-per-request) disk and one-time outbound access to `huggingface.co`.
- **Memory/CPU**: transcription is CPU-bound and runs in-process; a host with a very small memory allocation may need a larger tier if audio uploads are a heavily used feature. This wasn't load-tested in this sandbox (no live environment available — see the Final Report's "Tests Blocked" section).

## 8. CORS and API URL configuration — how the three pieces connect

This is the part most likely to be misconfigured on first deploy, so it's spelled out explicitly:

```
Frontend build has VITE_API_BASE_URL = https://your-backend-host.example
   → every fetch() the frontend makes goes to that URL

Backend has FRONTEND_ORIGIN = https://your-frontend.vercel.app
   → cors({ origin: FRONTEND_ORIGIN, credentials: true }) in server.js
     rejects any request whose Origin header doesn't match this exactly
```

Both must point at each other's **real, final URLs** — not localhost,
not a preview/staging URL if this is meant for production. A mismatch
here doesn't produce a helpful error: requests will fail in the browser
with a CORS error (blocked before your code ever sees the response),
which is easy to misdiagnose as a backend bug when it's actually a
one-line env var mismatch.

## 9. Migration instructions (summary — see §4 for detail)

```
1. Open Supabase SQL Editor for your project
2. Run backend/supabase/migrations/0001_profiles.sql
3. Run 0002 through 0018, in order, one at a time
4. Verify no errors — each migration is safe to inspect before running
5. Do not skip files or run out of order — later migrations depend on earlier ones
```

Never edit an existing, already-run migration file — add a new numbered
one instead (this convention has held since `0001`; see `README.md` §12).

## 10. Health / startup verification checklist

After deploying, verify in this order:

1. **Backend health**: `curl https://your-backend-host.example/health` → `{ "status": "ok", ... }`.
2. **Backend boots with real config**: check host logs for `[supabase] URL loaded: true` / `[supabase] SERVICE ROLE KEY loaded: true` (from `db/supabase-client.js`'s startup log) — `false` means an env var is missing or misnamed.
3. **CORS wiring**: from the deployed frontend, open the browser dev console and confirm no CORS errors on first API call (e.g. loading `/dashboard` after login).
4. **Auth round-trip**: register a test account end-to-end through the deployed frontend — this exercises Supabase Auth + the backend's `requireAuth` middleware + RLS together.
5. **One AI feature**: generate a summary or ask one chat question on a real uploaded material — exercises Gemini connectivity end-to-end.
6. **Web Research** (if SearXNG is deployed): ask one research question — if it fails, check `SEARXNG_BASE_URL` reachability from the backend host specifically (not from your own machine).
7. **Audio upload** (if used): upload a short MP3/WAV — first transcription will be slow (model download); confirm subsequent ones are fast (cache hit).

Steps 3–7 all require your live environment and cannot be verified from
this sandbox — see the Final Report's "Tests Blocked" section for the
authoritative list of what was and wasn't verifiable here.

## 11. Cost notes (keeping the ₹0 dev/V1 constraint where practical)

- **Supabase**: free tier covers V1 usage; only becomes a real cost at meaningfully larger scale (storage/bandwidth/compute limits).
- **Gemini**: pay-as-you-go past any free tier Google offers — this is the one genuinely usage-metered cost in the stack, sized by how much chat/quiz/flashcard/notes/research generation actually happens.
- **SearXNG**: free to self-host; only costs whatever compute you already have to run one small container on.
- **Whisper (audio)**: free — runs on your existing backend compute, no external API.
- **Vercel / backend host**: most PaaS options here have a free or near-free tier sufficient for V1-scale traffic; a VPS is typically the cheapest option at slightly larger scale.

No paid infrastructure is required by the architecture itself — the only unavoidable metered cost is Gemini usage.
