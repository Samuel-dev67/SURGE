# Sprint 8-17 — Integration Checklist

**Purpose:** Step-by-step verification guide for every item in the PRD's Sprint 8-17
"Verify" section. Complete this checklist before starting Sprint 8-18.

**Automated partial verification:** Run `node scripts/verify-integration.mjs` from
the `backend/` directory first — it handles all static and live-endpoint checks
that can be automated without a real browser session. This checklist covers the
remainder: end-to-end browser flows and the two-account security test.

---

## Prerequisites

- [ ] Copy `backend/.env.example` → `backend/.env` and fill in:
  - `SUPABASE_URL` — your Supabase project URL
  - `SUPABASE_SERVICE_ROLE_KEY` — your Supabase service role key (backend only, never frontend)
  - `SUPABASE_ANON_KEY` — your Supabase anon key
  - `GEMINI_API_KEY` — your Gemini API key
  - `GEMINI_MODEL` — e.g. `gemini-3.6-flash` (default if unset)
  - `EMBEDDING_MODEL` — `gemini-embedding-001` (default if unset)
  - `SEARXNG_BASE_URL` — `http://localhost:8080` (default if unset)

- [ ] Copy `frontend/.env.example` → `frontend/.env` and fill in:
  - `VITE_SUPABASE_URL` — same as SUPABASE_URL
  - `VITE_SUPABASE_ANON_KEY` — same as SUPABASE_ANON_KEY
  - `VITE_API_BASE_URL` — `http://localhost:4000` (default)

- [ ] Start the backend: `cd backend && npm run dev`
- [ ] Start the frontend: `cd frontend && npm run dev`
- [ ] Start SearXNG: `docker run -d -p 8080:8080 -v ./searxng-settings.yml:/etc/searxng/settings.yml searxng/searxng:latest`

---

## Section 1 — Supabase Configuration

### 1.1 Migrations 0001–0014

- [ ] In the Supabase Dashboard → SQL Editor, run each migration in order:
  - `0001_profiles.sql` — profiles table + on_auth_user_created trigger
  - `0002_subjects.sql` — subjects table + RLS
  - `0003_study_materials.sql` — study_materials table + storage bucket + RLS
  - `0004_chat.sql` — chat_conversations + chat_messages + RLS
  - `0005_document_processing.sql` — processing state columns
  - `0006_document_chunks.sql` — document_chunks + RLS
  - `0007_embeddings.sql` — pgvector extension + embedding columns
  - `0008_retrieval.sql` — match_document_chunks() RPC function
  - `0009_message_citations.sql` — citations JSONB on chat_messages
  - `0010_study_activity.sql` — study_activity table + RLS
  - `0011_material_notes.sql` — material_notes table + RLS
  - `0012_study_activity_add_smart_study.sql` — adds study_session_completed activity type
  - `0013_study_plans.sql` — study_plans + study_plan_tasks tables + RLS
  - `0014_study_activity_add_visual.sql` — adds visual_generated activity type

- [ ] Verify no migration errors in Supabase SQL Editor output
- [ ] Verify pgvector extension is enabled (run `SELECT * FROM pg_extension WHERE extname = 'vector'`)

### 1.2 Storage

- [ ] Verify the `study-materials` storage bucket was created (Supabase Dashboard → Storage)
- [ ] Verify its RLS policy: only authenticated users can upload to their own path

### 1.3 Profile auto-creation trigger

- [ ] Register a test user via the frontend `/register` page
- [ ] Verify a `profiles` row was auto-created in Supabase Dashboard → Table Editor → profiles

---

## Section 2 — Authentication

- [ ] Register a new account: `/register`
- [ ] Log in: `/login`
- [ ] Access protected page (e.g. `/dashboard`) while logged in — renders without redirect
- [ ] Log out via the user menu — redirected to `/` or `/login`
- [ ] Access `/dashboard` while logged out — redirected to `/login`
- [ ] Test forgot password: `/forgot-password` → receive reset email → click link → `/reset-password`
- [ ] Verify profile display name appears in the user menu after registration

---

## Section 3 — Materials & Document Processing

- [ ] Create a subject at `/subjects`
- [ ] Upload a PDF/DOCX/TXT/PPTX material from the subject detail page
- [ ] Verify material processing status changes: pending → processing → completed
- [ ] Verify material appears in the library with correct file type badge
- [ ] Check Supabase Dashboard → `document_chunks` table: chunks were created for the material
- [ ] Check `document_chunks.embedding_status = 'completed'` for at least some chunks

### 3.1 Embeddings

- [ ] Verify chunks have non-null `embedding` column values in Supabase
- [ ] Verify `embedding_model` column shows the configured model name

---

## Section 4 — Retrieval & Chat

- [ ] Open Chat at `/chat`
- [ ] Create a conversation tied to the subject with the uploaded material
- [ ] Ask a question about the material content
- [ ] Verify the assistant's reply cites the material (citation source panel appears)
- [ ] Verify the cited excerpts are from the uploaded document content
- [ ] Ask an off-topic question — verify citations are absent or minimal
- [ ] Test streaming: reply should stream in as text chunks, not appear all at once

---

## Section 5 — Notes

- [ ] Open a material's detail page → Generate Notes
- [ ] Verify notes are generated with sections and content blocks (paragraphs, bullets, etc.)
- [ ] Verify notes persist on page refresh (saved to database)
- [ ] Edit/update a note section — verify changes persist
- [ ] Verify notes can be accessed at `/materials/:id/notes`

---

## Section 6 — Quiz

- [ ] Navigate to `/materials/:id/quiz`
- [ ] Generate a quiz (default settings)
- [ ] Complete the quiz — verify correct/incorrect answers are marked
- [ ] Verify score is displayed at the end
- [ ] Verify quiz activity is logged (appears in Progress page)

---

## Section 7 — Flashcards

- [ ] Navigate to `/materials/:id/flashcards`
- [ ] Generate a flashcard deck
- [ ] Flip through flashcards (front/back)
- [ ] Mark cards as known/unknown
- [ ] Verify session completion is logged

---

## Section 8 — Smart Study

- [ ] Navigate to `/materials/:id/smart-study`
- [ ] Generate notes first (if not already) — required for topic list
- [ ] Start a Smart Study session
- [ ] Verify topic list appears (from notes section headings)
- [ ] Select a topic and start studying it
- [ ] Verify: explanation → example → interactive question → user answer → feedback → next concept
- [ ] Verify session completion is logged

---

## Section 9 — Progress & Analytics

- [ ] Navigate to `/progress`
- [ ] Verify study stats are shown (total sessions, quiz accuracy, etc.)
- [ ] Verify recent activity feed shows completed sessions
- [ ] Verify weak materials/topics are identified
- [ ] Verify study streak is shown

---

## Section 10 — Study Plans

- [ ] Navigate to `/study-plans`
- [ ] Create a new study plan via `/study-plans/new`
- [ ] Verify plan is created with tasks
- [ ] Mark a task complete
- [ ] Verify task completion persists on refresh
- [ ] Navigate to plan detail page — verify task list and progress shown

---

## Section 11 — Visual Explain

- [ ] Navigate to `/materials/:id/visual`
- [ ] Generate a concept map
- [ ] Generate a flowchart
- [ ] Generate a hierarchy diagram
- [ ] Generate a compare/contrast diagram
- [ ] Verify each renders as a visual diagram (nodes + edges), not raw JSON
- [ ] Verify visual_generated activity is logged in Progress

---

## Section 12 — Web Research

- [ ] Navigate to `/chat`
- [ ] Toggle "Web Research" mode (toggle in chat header)
- [ ] Ask a research question
- [ ] Verify: answer is shown with web source citations
- [ ] Verify: Source Panel shows title, domain, and URL for each cited source
- [ ] Click a source URL — verify it opens correctly
- [ ] Test "no results found" behavior: ask a very obscure/nonsensical query
- [ ] Verify error state when SearXNG is stopped (stop Docker container, retry)

### 12.1 SearXNG provider

- [ ] Verify SearXNG is running: `curl "http://localhost:8080/search?q=test&format=json"` should return JSON
- [ ] Verify `SEARXNG_BASE_URL` in `backend/.env` points to the running instance
- [ ] Verify search results contain title, url, and content fields

---

## Section 13 — Required Security Test: Two-Account Isolation

> This test verifies that users cannot access each other's data.

### Setup

- [ ] Register Account A: `user-a@example.com` (or similar)
- [ ] Register Account B: `user-b@example.com` (or similar)

### Account A: create resources

- [ ] Log in as Account A
- [ ] Create a subject — copy its UUID from URL or API response
- [ ] Upload a material — copy its UUID
- [ ] Start a chat conversation — copy its UUID
- [ ] Create a study plan — copy its UUID

### Account B: attempt cross-user access

Log in as Account B, then test each of the following:

- [ ] `GET /api/subjects/{Account-A-subject-id}` with Account B's JWT → expect **404**
- [ ] `GET /api/materials/{Account-A-material-id}` with Account B's JWT → expect **404**
- [ ] `GET /api/ai/conversations/{Account-A-conv-id}` with Account B's JWT → expect **404**
- [ ] `GET /api/study-plans/{Account-A-plan-id}` with Account B's JWT → expect **404**
- [ ] `POST /api/study/activity` with Account A's `materialId` in body, Account B's JWT → expect **400**
- [ ] `POST /api/notes/{Account-A-material-id}/generate` with Account B's JWT → expect **404**

All of the above must return 404 or 400, never 200 with Account A's data.

### Database-level verification (optional, thorough)

- [ ] In Supabase Dashboard → SQL Editor, while switched to anon role:
  `SELECT * FROM subjects WHERE user_id = '<Account-A-UUID>'`
  Should return 0 rows for Account B's anon session.

---

## Section 14 — Provider Failure Handling

- [ ] Stop SearXNG (stop Docker container): Web Research should return a clear error, not crash or fabricate an answer
- [ ] Set `GEMINI_API_KEY=invalid` in `.env` and restart backend: AI routes should return 503 ("AI is not configured"), not crash
- [ ] Set `GEMINI_MODEL=nonexistent-model-2099` and restart: Gemini call should fail with a clear 502 error
- [ ] Restore correct credentials after testing

---

## Section 15 — Regression Check

After completing all sections above, verify the core V1 flow end-to-end:

1. [ ] New user can register and land on the dashboard
2. [ ] Can create a subject, upload a material, have it processed
3. [ ] Can ask grounded questions with citations
4. [ ] Can generate and review notes
5. [ ] Can take a quiz and see a score
6. [ ] Can review flashcards
7. [ ] Can use Smart Study
8. [ ] Can see Progress analytics
9. [ ] Can create and manage a Study Plan
10. [ ] Can generate a Visual Explanation
11. [ ] Can use Web Research

---

## Definition of Done for Sprint 8-17

Sprint 8-17 is complete when:

- [ ] All migrations 0001–0014 are applied to Supabase
- [ ] Authentication works end-to-end (register → login → session → logout)
- [ ] At least one material was uploaded and fully processed (chunks + embeddings)
- [ ] At least one chat turn with citations was verified
- [ ] Quiz, flashcards, smart study, visual explain, and web research were each tested at least once
- [ ] The two-account security test was performed and all cross-user requests returned 404/400
- [ ] Provider failure states were verified (graceful errors, not crashes)
- [ ] No P0 bugs were found or any found P0 bugs were fixed
- [ ] `SPRINT_HISTORY.md` was updated with the Sprint 8-17 entry
