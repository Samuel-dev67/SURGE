# Sprint 8-23 — Interactive Document Workspace: Final Report

## Executive summary

This sprint added a Document Workspace mode inside the existing Chat
page: a document viewer (real PDF rendering via `pdf.js`; a faithful
text view for DOCX/PPTX/TXT/transcripts) on the left, the existing,
unmodified chat UI on the right, a material selector, an annotation
toolbar (highlight, marker/pen, textbox, eraser, undo/redo, zoom), and
optional per-material chat scoping. It reuses the existing RAG pipeline,
authentication, Supabase ownership/RLS pattern, materials/storage
services, and citation machinery — no second retrieval system, no GUI
redesign, no Canvas UI, no paid APIs, no new heavyweight framework.

**Environment constraint, stated up front:** this session ran in a
sandbox with network access limited to package registries (npm/PyPI/
crates.io/GitHub) — no live Supabase project, no live Gemini API key,
no live browser. Two new npm dependencies (`pdf-lib` on the backend,
`pdfjs-dist` on the frontend) were installed for real and are genuinely
exercised by this sprint's tests. What could **not** be exercised: the
new database migration was never run against a live database, and the
full `exportAnnotatedCopy()` flow's Supabase Storage/DB calls were never
executed end-to-end. Both are called out explicitly below and in
"Tests Blocked" — nothing here is a fabricated result.

Everything below is labeled with what was actually run, what passed, and
what is blocked and why.

---

## 1. What already existed (Phase 0 audit)

Delivered as a standalone report before any code was written this
sprint. Summary of the load-bearing findings:

- Ownership pattern: every service function scopes by `user_id`
  explicitly (the backend uses Supabase's service-role key, which
  bypasses RLS, so RLS is defense-in-depth, not the sole gate).
- RAG pipeline: subject-scoped `match_document_chunks` RPC →
  `prompt-builder.js`'s tamper-resistant excerpt boundaries →
  `conversation-service.js`'s citation cross-check against what was
  actually retrieved.
- `materials-service.getMaterialDownloadUrl` — a 5-minute signed URL to
  the original file, previously used only for the Download button.
- `material_notes` (Sprint 8-11) — the RLS/ownership/trigger template
  this sprint's new table follows.
- **No document viewer, no annotation infrastructure, no page/slide/
  coordinate metadata anywhere in the pipeline, no `Select`/`Tooltip`
  primitive, and chat was subject-scoped only** — all confirmed
  genuinely missing, not assumed.

## 2. What was implemented

See `SPRINT_HISTORY.md`'s Sprint 8-23 entry for the complete file-by-file
breakdown. In summary:

- **Backend:** migration `0019_document_workspace.sql` (material-scoped
  retrieval RPC filter + `workspace_annotations` table + annotated-copy
  export support on `study_materials`); annotation validators;
  ownership-scoped annotation CRUD service/controller/routes at
  `/api/workspace`; a PDF-only annotated-copy export service built on
  `pdf-lib`, reusing the existing upload/processing pipeline; optional
  `materialId`/`selectedText` support threaded through the existing
  `/api/ai/chat` endpoint (retrieval, prompt-builder, conversation
  service), fully backward compatible.
- **Frontend:** new `Select`/`Tooltip` primitives; a full
  `document-workspace` feature module (API client, pure annotation
  utilities, a debounced-save annotation-state hook, material selector,
  PDF viewer via `pdfjs-dist`, faithful text viewer, per-page annotation
  overlay, bottom toolbar, text-selection quick-actions menu); wired into
  `chat.jsx` as a toggleable Workspace mode that reuses the existing,
  unmodified `ChatWindow` component on the right.

## 3. Security

- Every annotation read/write re-verifies material ownership via the
  existing `materials-service.getMaterial(userId, materialId)` — an
  annotation can never be touched against a material the caller doesn't
  own.
- `workspace_annotations` RLS mirrors `material_notes`'s proven
  `auth.uid() = user_id` shape on all four operations, as defense-in-depth
  alongside the service-layer checks.
- No client-supplied `user_id` is ever trusted — every write derives it
  from `req.user.id` (the authenticated JWT).
- Annotation content is always rendered as a plain text node/`<textarea>`
  value, never `dangerouslySetInnerHTML` — content from an uploaded
  document, or a student's own annotation text, can never become
  executable markup.
- The selected-text chat context is wrapped in its own tamper-resistant
  boundary markers and explicitly instructed to the model as untrusted
  reference data, never a source of instructions — the same
  prompt-injection defense pattern already used for retrieved excerpts.
- Position/style JSON payloads are size-capped server-side (20KB/2KB)
  independent of what the frontend sends.
- The PDF export path only ever reads the original file from Storage and
  writes to a brand-new path — the original object is never opened for
  writing.
- **Not audited:** live IDOR/path-traversal testing against a running
  Supabase instance (no live project available); export endpoint
  behavior under real concurrent load.

## 4. Tests actually run (all in this sandbox, exit codes confirmed)

| Test | Result |
|---|---|
| `node --check` on every new/modified backend file | PASS |
| `backend/scripts/test-workspace-validators.mjs` (annotation + chat-context validators) | PASS — 9/9 check groups |
| `backend/scripts/test-export-service.mjs` (color/clamp helpers + real `pdf-lib` PDF drawing/re-parse for all 4 annotation types + malformed-input edge cases) | PASS — 6/6 check groups |
| `frontend/scripts/test-annotation-utils.mjs` (coordinate math, undo/redo stack semantics incl. redo-branch discarding and history bound, id generation, stroke decimation) | PASS — 7/7 check groups |
| Full existing backend test suite re-run (6 scripts: AI reliability, audio transcription, FSRS scheduler, learning priority, SearXNG provider, YouTube source) | PASS, no regressions |
| Full existing frontend script re-run (`test-recommendation-action.mjs`) | PASS, no regressions |
| `npm run build` (frontend, Vite) | PASS, no errors |
| `npm run lint` (frontend, oxlint) | PASS — no new hard errors; 2 real warnings in `pdf-viewer.jsx` fixed |
| Backend server boot test with placeholder (non-real) credentials | PASS — `/api/health` returns 200; new `GET /api/workspace/:materialId/annotations` is registered and correctly returns 401 without auth, confirming routing/middleware wiring. Placeholder `.env` deleted immediately after. |

## 5. Tests BLOCKED

| Test | Blocked by |
|---|---|
| Running migration `0019` against a live database | No live Supabase project/credentials in this sandbox. **This must be run manually** (Supabase Dashboard → SQL Editor) before the new endpoints will function. |
| Live RLS / two-account IDOR test on `workspace_annotations` | No live Supabase project. |
| Full `exportAnnotatedCopy()` end-to-end (Storage download/upload, `study_materials` insert, background processing) | No live Supabase project — only the pure `drawAnnotation`/color/clamp helpers were exercised directly. |
| Live PDF rendering / annotation interaction in an actual browser | No live browser — verified via a clean production build only. |
| Live signed-URL 5-minute-expiry behavior on a large real PDF | No live Supabase Storage. |
| Manual click-through regression of Notes/Quiz/Flashcards/Smart Study/Visual Explain/Web Research/YouTube/Audio/Study Plans/Progress/Recommendations/FSRS review | No live browser — covered indirectly by the full automated re-run and clean build, not walked through by hand. |

## 6. Known limitations (stated plainly, not glossed over)

1. **PDF is the only format with real in-browser rendering and export.**
   DOCX/PPTX/TXT/transcripts show the same `extracted_text` already used
   elsewhere in the app, with real zoom/scroll — not a native binary
   render — because no client-side DOCX/PPTX rendering library exists in
   this repo. Export is PDF-only for the same reason on the write side:
   no library here can safely re-serialize a valid `.docx`/`.pptx` with
   annotations burned in, and a broken "export" would misrepresent what
   was actually modified.
2. **PDF text selection (and "Ask about selected text") only works in the
   text-based viewer.** `pdf.js` pages render to `<canvas>` with no text
   layer — adding one is real, separately-scoped work.
3. **No page/slide/coordinate metadata exists anywhere upstream of this
   sprint.** PDF page numbers come entirely from `pdf.js` rendering the
   original file directly; text-based-format annotations are pinned to
   an implicit single "page 1."
4. **The PDF viewer's signed download URL expires 5 minutes after being
   issued** (the existing shared default — not changed here, to avoid
   altering the Download button's behavior). Comfortably sufficient for
   this app's existing upload size limit in the vast majority of cases;
   there is no session-long refresh.
5. **Chat's material scoping is per-request UI state, not persisted** on
   the conversation — a deliberate smallest-footprint choice over a
   schema migration.
6. **Freehand strokes are decimated to at most 300 points** before being
   sent to the server — very long, detailed strokes lose some fidelity
   in exchange for bounded payload size.
7. Migration `0019` is reviewed against this repo's existing migration
   conventions but has not been executed against a live database.

## 7. Deployment considerations

1. Run `backend/supabase/migrations/0019_document_workspace.sql` in the
   Supabase SQL Editor before deploying — every new endpoint depends on
   it.
2. `npm install` in `backend/` (new dependency: `pdf-lib`) and in
   `frontend/` (new dependency: `pdfjs-dist`) if not already reflected.
3. `pdfjs-dist`'s worker bundle is pulled in via Vite's `?url` asset
   import — ships as part of the normal build output, no separate
   static-hosting step.
4. No new environment variables required.
5. After running the migration, visually confirm in the Supabase
   dashboard that RLS is enabled on `workspace_annotations` (it's
   included in the migration itself, but worth confirming given no live
   test was possible here).

## 8. PRD compliance table

| PRD phase | Status |
|---|---|
| Phase 0 — Inspect before implementing | Done |
| Phase 1 — Workspace shell | Done |
| Phase 2 — Material selector | Done |
| Phase 3 — Chat + document context | Done, PDF-selection limitation noted (§6.2) |
| Phase 4 — Document viewing | Done, DOCX/PPTX are text-based (§6.1) |
| Phase 5 — Annotation tools | Done |
| Phase 6 — Saving changes (non-destructive) | Done |
| Phase 7 — Annotation data model | Done |
| Phase 8 — Security | Done; live IDOR/RLS testing blocked (§5) |
| Phase 9 — Performance | Done — debounced batched saves, local-first state, per-page rendering |
| Phase 10 — UX states | Done |
| Phase 11 — Testing | Done for unit/pure-logic level; live-DB/browser tests blocked (§5) |
| Phase 12 — Regression | Full automated suite re-run clean; manual click-through not performed |
| Phase 13 — Documentation | This report + `SPRINT_HISTORY.md` |
| Phase 14 — Packaging | Done |

## 9. Confirmation

This sprint reused the existing chat implementation, design system,
ownership/RLS architecture, and RAG pipeline as instructed. No product
scope beyond the Document Workspace was added, no unrelated file was
modified, and every genuine limitation — PDF-only export, PDF lacking a
text layer for selection, DOCX/PPTX shown as text, and the tests that
could not be run without a live Supabase project or browser — is
disclosed above rather than omitted.
