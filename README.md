# StudyGen AI

StudyGen AI is a study platform for turning uploaded course material — PDFs, Word docs, slide decks, plain text notes — into an active study workflow: an AI-generated summary, a chat you can ask questions of (grounded in your own material, with citations), a quiz, and a set of flashcards, all organized by subject and tracked as real study progress over time.

This document is aimed at a developer who has never worked on this project before and needs to clone it, configure it, run it locally, understand how it's built, and deploy it.

---

## 1. What StudyGen AI does

For a student, the workflow is:

1. Create a **Subject** ("Machine Learning", "Organic Chemistry 201", ...).
2. **Upload** a material into that subject — PDF, DOCX, PPTX, or TXT, up to 20MB.
3. StudyGen extracts the text (with an OCR fallback for scanned/garbled PDFs), splits it into chunks, and generates embeddings for semantic search — all automatically, right after upload.
4. Once processing finishes, the **Material Study Hub** offers:
   - **Summary** — an AI-generated summary + key takeaways
   - **Chat** — ask questions about the material; answers are grounded in retrieved chunks of your own document, with citations back to the source
   - **Smart Study** — an interactive AI tutor: pick a topic (or the whole material), get an explanation in your chosen style with a worked example, answer a question, get feedback, and move to the next concept
   - **Quiz** — an AI-generated multiple-choice quiz, with a real score at the end
   - **Flashcards** — an AI-generated flashcard deck
   - **Study Mode** — a lightweight checklist of the above, so there's always an obvious next step
5. Every quiz taken, flashcard deck studied, and material opened is logged as a real, persisted **Study Activity** event — which is what powers **Continue Studying** (pick up where you left off) and **Study Progress** (real counts, never invented) on the Dashboard.

Nothing above is placeholder — every feature in this list is implemented and wired end-to-end, backend and frontend.

---

## 2. Architecture

```
studygen-ai/
├── frontend/     React 19 + Vite SPA (Tailwind v4, React Router)
├── backend/      Node.js + Express REST API
│   └── supabase/migrations/   SQL migrations (run manually against your Supabase project)
└── SPRINT_HISTORY.md          Full development history, sprint by sprint
```

The frontend never talks to Supabase directly for application data (subjects, materials, chat, quiz, flashcards, study activity) — it only uses the Supabase client for **authentication session management** (login/register/logout/token refresh). Every other read or write goes through the backend API, which uses the Supabase **service role** key server-side. The Gemini API key never leaves the backend either. See [Security model](#9-security-model) below.

```
Browser (React SPA)
   │  Supabase session token (Bearer)
   ▼
Backend API (Express)
   │                      │
   ▼                      ▼
Supabase (Postgres +      Google Gemini API
 pgvector + Storage +      (generation + embeddings)
 Auth, via service role)
```

---

## 3. Frontend stack

- **React 19** with **React Router 7** for routing (see `frontend/src/App.jsx` for the full route table)
- **Vite 8** for dev server and production build
- **Tailwind CSS v4** for styling, via a semantic design-token system (see [Design system](#8-design-system) below) — not ad hoc utility colors
- **Framer Motion** for the handful of places with real animation (not used everywhere)
- **Lucide React** for icons
- **react-markdown** + **remark-gfm** + **rehype-highlight** for rendering AI chat responses (including fenced code blocks) as real formatted markdown, not raw text
- **oxlint** for linting (`npm run lint`)

The frontend build is a static SPA — `npm run build` produces `frontend/dist/`, which can be served by any static host that supports SPA fallback routing (see [Deployment](#14-deployment)).

## 4. Backend stack

- **Node.js + Express 5**
- **@supabase/supabase-js** — one client using the service role key (`supabaseAdmin`, used by every service/controller) and one using the anon key (`supabaseAnon`, used only by the three auth-proxy endpoints so Supabase's own Auth validation — email format, password policy, per-IP throttling — runs exactly as it would for a direct client call)
- **@google/generative-ai** — the official Gemini SDK; `services/ai/gemini-service.js` is the *only* module in the codebase permitted to import it
- **multer** (memory storage — uploaded files are never written to local disk, only held in memory and handed to Supabase Storage)
- **pdf-parse**, **mammoth** (DOCX), **jszip** (PPTX text extraction), **tesseract.js** (OCR fallback for PDFs with no usable text layer)
- **helmet**, **cors**, **express-rate-limit**, **morgan** for baseline API hardening and request logging

There is no ORM — every database call goes through the plain `@supabase/supabase-js` query builder or a Postgres RPC function (for vector similarity search), inside a `services/` module dedicated to one domain (subjects, materials, study activity, etc.).

## 5. Supabase

StudyGen uses Supabase for three things: **Postgres** (with the `pgvector` extension for embeddings), **Auth**, and **Storage** (one private bucket, `study-materials`, for uploaded files).

**Tables** (each with Row Level Security enabled — see [Security model](#9-security-model)):

| Table | Purpose |
|---|---|
| `profiles` | display name, created by a DB trigger on signup |
| `subjects` | a user's subjects/courses |
| `study_materials` | uploaded files + processing status + extracted text |
| `document_chunks` | chunked text + embeddings, one row per chunk per material |
| `chat_conversations` / `chat_messages` | AI chat, scoped to a subject (not a single material — see [Known limitations](#15-known-limitations)) |
| `study_activity` | append-only log of real study events (material viewed, summary generated, quiz completed with real score, flashcard session completed with real card count) |

RLS policies scope every table to `auth.uid() = user_id` (directly, or via the owning conversation for `chat_messages`). The backend uses the **service role** key, which bypasses RLS entirely — so RLS is the database-level backstop, and the backend's own explicit `.eq('user_id', userId)` scoping on every query (in every file under `backend/src/services/`) is what actually enforces per-user isolation for API traffic. See `db/supabase-client.js`'s doc comment for more on this distinction — it's important, and it's the single thing most worth understanding before touching a service file.

## 6. Gemini

Two separate uses, two separate models, both configured via environment variables (never hardcoded):

- **Generation** (`GEMINI_MODEL`, currently `gemini-3.6-flash`) — chat replies, summaries, quiz generation, flashcard generation
- **Embeddings** (`EMBEDDING_MODEL`, currently `gemini-embedding-001`, 3072-dimensional) — used to embed each document chunk at processing time, and to embed a chat query at retrieval time

Both live behind `backend/src/services/ai/gemini-service.js` and `embedding-service.js` respectively — nothing else in the codebase imports the Gemini SDK directly, so swapping models or providers later means changing those two files, not hunting through every AI feature.

## 7. Document processing & OCR

Upload → automatic pipeline, synchronous within the upload request (acceptable given the 20MB file size limit):

1. **Extract** text — a parser is chosen by MIME type (`pdf-parse` / `mammoth` / a small PPTX XML reader / plain text read).
2. For PDFs specifically: if the text layer is empty (scanned document) *or* looks garbled (a common symptom of a PDF with a broken/missing font encoding table — pdf-parse "succeeds" but returns symbol soup, not prose), StudyGen automatically falls back to **OCR** via `tesseract.js`, rendering each page and running text recognition. If OCR also fails or produces nothing usable, the material is marked `failed` with a clear, specific error — never stuck in `processing` forever.
3. **Chunk** the extracted text (~1000 characters per chunk, ~150 character overlap between chunks, paragraph/sentence-aware splitting).
4. **Embed** every chunk in a small number of batched requests to the embedding model (capped per batch — see `embedding-service.js` — so a very large plain-text upload can't produce a single oversized batch request).
5. Mark the material `completed` (or `failed`, with the specific reason, at whichever step went wrong).

**Reprocessing** a material re-runs this whole pipeline and *replaces* (delete, then insert) its chunk set — it never accumulates duplicate chunks across repeated runs.

## 8. Design system

Sprint 8-6.5 introduced a semantic color-token system (see `frontend/src/index.css`) that every subsequent sprint has built on rather than reintroducing ad hoc colors:

| Token | Color | Meaning |
|---|---|---|
| `focus` | Blue | Primary navigation, primary actions |
| `calm` | Green | Success, completion, positive progress |
| `attention` | Yellow | Pending/queued, reminders |
| `energy` | Orange | In-progress work, energetic/quick actions |
| `danger` | Red | Errors, destructive actions |
| `creative` | Pink | AI-powered/generative features (chat, summary, flashcards) |

Components reference these tokens (`text-focus`, `bg-calm-soft`, etc.), never raw Tailwind palette colors (`text-blue-600`, `bg-red-50`) — this was specifically audited and enforced in Sprint 8-6.5 and re-verified in Sprint 8-8.

## 9. Security model

- **Authentication**: every protected API route requires a valid Supabase JWT (`middleware/require-auth.js`), verified against Supabase on every request.
- **Authorization / ownership**: the service role key bypasses RLS, so every service module scopes every query explicitly by the authenticated user's id — verified file-by-file in Sprint 8-8 (see `SPRINT_HISTORY.md`'s Sprint 8-8 entry for specifics, including two gaps that were found and fixed).
- **Secrets**: `GEMINI_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are read from environment variables on the backend only. The frontend only ever sees `VITE_SUPABASE_ANON_KEY` (safe to expose by design — Supabase's anon key is meant for client-side use) and `VITE_API_BASE_URL`. Grep the repo yourself if you want to verify this — there are no credentials committed anywhere, `.env` is gitignored, and `.env.example` files contain placeholders only.
- **File uploads**: MIME type allowlist (PDF/DOCX/PPTX/TXT only), 20MB size limit (enforced both by `multer`'s own limit and a second explicit check), filenames are sanitized before being used in a storage path, and storage paths are namespaced by user id and subject id so one user's files can never collide with or overwrite another's.
- **Rate limiting**: a general limiter across the whole API, plus stricter dedicated limiters on auth endpoints (register/login/forgot-password) and AI endpoints (chat/summarize/quiz/flashcards) — the two categories of route most worth bounding tightly.
- **Error handling**: a centralized error handler ensures a 500-status error always returns a generic, safe message to the client — raw Supabase/Postgres error text is logged server-side (for debugging) but never sent to the browser.

## 10. Environment variables

Copy each `.env.example` to `.env` in the same directory and fill in real values. Never commit the resulting `.env` files.

**`backend/.env`**

```
PORT=4000
NODE_ENV=development
FRONTEND_ORIGIN=http://localhost:5173

SUPABASE_URL=your-supabase-project-url
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
SUPABASE_ANON_KEY=your-supabase-anon-key

GEMINI_API_KEY=your-gemini-api-key
GEMINI_MODEL=gemini-3.6-flash
EMBEDDING_MODEL=gemini-embedding-001
```

**`frontend/.env`**

```
VITE_SUPABASE_URL=your-supabase-project-url
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
VITE_API_BASE_URL=http://localhost:4000
```

`SUPABASE_URL` and `VITE_SUPABASE_URL` are the same project URL; `SUPABASE_SERVICE_ROLE_KEY` must **only** ever go in the backend's `.env`.

## 11. Local development

Requires Node.js 18+ and a Supabase project (free tier is fine).

**1. Set up Supabase:**
- Create a new Supabase project.
- In the SQL Editor, run every file in `backend/supabase/migrations/` **in order** (`0001_profiles.sql` through `0010_study_activity.sql`). Each migration's own header comment says what it does and what it requires to already be applied — read it if anything's unclear. These have not been run for you; a fresh Supabase project has none of this schema until you run them.
- Copy your project's URL, anon key, and service role key from Supabase's project settings.

**2. Backend:**

```
cd backend
cp .env.example .env   # fill in your real values
npm install
npm run dev             # nodemon, auto-restarts on change — http://localhost:4000
```

**3. Frontend** (separate terminal):

```
cd frontend
cp .env.example .env   # fill in your real values
npm install
npm run dev              # http://localhost:5173
```

Open `http://localhost:5173`, register an account, and go.

## 12. Database migrations

All ten migrations live in `backend/supabase/migrations/`, numbered in application order. Each is a plain `.sql` file meant to be run manually in the Supabase SQL Editor — there is no migration runner/CLI wired into this project. Run them in numeric order on a fresh project; they are not idempotent-safe to run out of order, and later migrations depend on earlier ones (each file's header comment states its own dependency).

**Do not edit an existing migration file once it may have been run against a real project.** If a schema fix is ever needed, add a new numbered migration — this convention has been followed consistently since migration 0001 and Sprint 8-8 specifically re-verified no existing migration was modified.

## 13. Production build

**Frontend:**
```
cd frontend
npm install
npm run build     # outputs static files to frontend/dist/
npm run lint       # oxlint — should report 0 errors
```

**Backend:** there's no separate "build" step (plain Node.js, no bundler/TypeScript compile) — production readiness is verified via syntax-checking every source file and a startup check:
```
cd backend
npm install
node --check src/**/*.js   # or equivalent for your shell
node src/server.js           # starts the API; requires a valid .env
```

Both of these were actually run as part of Sprint 8-8's final regression pass — see `SPRINT_HISTORY.md` for the results.

## 14. Deployment

There is no deployment platform already configured in this project (no `Dockerfile`, `vercel.json`, `render.yaml`, or similar) — the frontend is a standard static-build SPA and the backend is a standard Node.js/Express process, deployable to any host that runs either of those, without any StudyGen-specific infrastructure.

**Frontend** — `npm run build` produces static files in `frontend/dist/`. Serve them from any static host (Vercel, Netlify, Cloudflare Pages, S3+CDN, nginx, etc.) with **SPA fallback routing enabled** — every path that isn't a real static file must serve `index.html` so React Router can handle it client-side, or a page refresh on e.g. `/dashboard` will 404. Set `VITE_API_BASE_URL` at build time to your deployed backend's URL (Vite inlines `VITE_*` vars into the build — there is no runtime env var support for a static SPA, so a different backend URL means a different build).

**Backend** — a standard Node process (`node src/server.js`, or `npm start`), deployable to any Node host (Render, Railway, Fly.io, a plain VPS, etc.):
- Set every variable from `backend/.env.example` in the host's environment configuration (never commit a real `.env`).
- Set `FRONTEND_ORIGIN` to your deployed frontend's real URL — CORS (`server.js`) only allows requests from this exact origin.
- Set `PORT` if your host requires a specific port (many platforms inject this automatically; the app already reads `process.env.PORT` with a `4000` fallback).
- **Health checks**: `GET /health` (root) and `GET /api/health` both return `{ "status": "ok", ... }` — use whichever path your platform's health-check config expects; both are the same handler.
- **Logging**: `morgan` logs in `combined` format when `NODE_ENV=production`, `dev` format otherwise — set `NODE_ENV=production` in your deployment environment.

**Supabase** — nothing to deploy; it's already a hosted service. Just make sure the migrations (`backend/supabase/migrations/`, run in order, see [Database migrations](#12-database-migrations)) have been applied to whichever Supabase project your production environment variables point at.

## 15. Known limitations

Documented honestly rather than hidden — these are real, current constraints of the implementation, not TODOs someone forgot:

- **Chat is scoped to a subject, not a single material.** A conversation can draw context from every material in a subject, not just one. This means there's no reliable way to build a "Quiz me on *this specific* material" button directly from an active chat when a subject has multiple materials — Sprint 8-7 deliberately didn't build that rather than guess wrong. Study Mode's "Ask AI Questions" step, for the same reason, can never show a real completion checkmark (there's no material-scoped signal to check).
- **Document processing is synchronous**, not a background job/queue. Fine at the current 20MB file size limit; would need to become async for meaningfully larger files or heavy concurrent upload traffic.
- **No pagination** on subjects/materials/conversation lists — fine at a single user's realistic scale, would need it at a much larger scale.
- **No account-level settings page** — `/profile` covers viewing your name/email and logging out; there's no self-service password change, notification preferences, or account deletion flow yet.
- **OCR quality**: `tesseract.js` handles typical scanned documents reasonably but isn't perfect on low-quality scans, handwriting, or heavy mathematical notation — this is an inherent OCR limitation, not a bug, and OCR failure is handled safely (material marked `failed` with a clear message) rather than silently producing garbage.
- **Study streaks / gamification were deliberately not built.** `study_activity` (Sprint 8-7/8-8) logs real events and powers real counts (quizzes completed, flashcard sessions, materials studied), but there's no session/date-based streak tracking, XP, levels, or leaderboards — adding those without real underlying data to back them would mean inventing numbers, which every sprint through 8-8 explicitly avoided.

- **Text-selection AI actions were not built.** The Material Viewer's content preview already renders natively-selectable plain text, so this isn't blocked by a document-viewer rebuild — but Explain/Simplify/Summarize/Ask AI/Create Flashcard/Create Question from a text selection would need prefill/autostart behavior added to Chat (for the first four) and new ad-hoc generation endpoints not tied to a persisted material (for the last two). Sprint 8-12 deliberately deferred this rather than build it fragile — see `SPRINT_HISTORY.md`'s Sprint 8-12 entry.

## Future Work

Ideas that came up during development/audit but were explicitly kept out of scope (per the Sprint 8-8 brief's "do not expand scope" instruction) rather than implemented:

- Spaced repetition scheduling for flashcards
- Gamification (streaks, XP, levels, leaderboards) — would require real session/date tracking to back it honestly
- YouTube/video or podcast/audio material ingestion
- Advanced analytics/reporting beyond the current lightweight Study Progress counts
- Social/collaborative studying (sharing subjects, group study sessions)
- A native mobile app
- Material-scoped chat (chat conversations tied to one specific material rather than a whole subject) — would resolve the Study Mode / "Quiz me on this material" limitations above, but is a real schema change, not a small addition
- Background/queued document processing for larger files or higher upload concurrency
- A real account settings page (password change, notification preferences, account deletion)
- **(Added Sprint 8-9)** Broader `study_activity` type coverage — `material_uploaded`, `chat_message_sent`, `quiz_generated`, `flashcards_generated` (distinct from the `_completed` events already tracked) would need a new migration extending `study_activity.activity_type`'s check constraint. Sprint 8-9's "Recent Activity" feed deliberately built on the four activity types migration 0010 already defines rather than inventing new ones.
- **(Added Sprint 8-12)** Text-selection AI actions (Explain/Simplify/Summarize/Ask AI/Create Flashcard/Create Question) from the Material Viewer's content preview — see the Known Limitations entry above for why this was deferred rather than built fragile.

---

Looking for what changed sprint-by-sprint? See `SPRINT_HISTORY.md` for the full development history, including every sprint's audit findings, files changed, and test results.
