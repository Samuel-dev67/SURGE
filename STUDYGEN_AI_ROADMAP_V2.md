# StudyGen AI — Roadmap V2

**Version:** 2.0  
**Status:** Active roadmap  
**Updated:** 2026-08-28

---

## 1. Why Roadmap V2 Exists

The original StudyGen AI roadmap placed **Live Sources** at Sprint 8-16 and then moved through Audio/Games, Custom AI, and Final Hardening.

During implementation, the project evolved: **Sprint 8-16 was used for Web Research** instead of YouTube/audio ingestion. This was a deliberate product expansion, not a replacement of the feature permanently.

Roadmap V2 therefore:
- preserves everything already built;
- records Web Research as a completed additional capability;
- returns to the original Live Sources work next;
- adds an explicit Supabase/live-integration checkpoint;
- gives testing, security, performance, documentation, and deployment enough room to be properly completed.

The original PRD identifies YouTube sources, audio upload, transcription, lecture sessions, audio recap, study games, custom AI tutor profiles, and final hardening as the remaining expansion path.

---

# 2. Current Status

## Completed

### Sprint 8-1 → 8-5
Core V1 foundation and AI study workflow.

### Sprint 8-6
Design Foundation.

### Sprint 8-7
Dashboard 2.0.

### Sprint 8-8
Library + security/ownership hardening.

### Sprint 8-9
Source Workspace / activity feed work.

### Sprint 8-10
V1 integration/reliability/security review.

### Sprint 8-11
Rich Notes.

### Sprint 8-12
Smart Study.

### Sprint 8-13
Progress, analytics, streaks, weak materials, recommendations.

### Sprint 8-14
Study Plans / planning.

### Sprint 8-15
Visual Learning / Visual Explain.

### Sprint 8-16
**Web Research / Live Sources expansion**
- Web Research architecture implemented
- grounded research endpoint
- material + web citations
- Web Research UI inside Chat
- source validation and security controls

**Provider change:** the original Brave Search implementation has been replaced in code. StudyGen AI has a strict **₹0 project-cost requirement**, so no paid search API or card-dependent provider is used.

The provider is now **SearXNG**, a free/open-source metasearch engine exposed through its JSON search API. `web-search-service.js` now calls a configurable `SEARXNG_BASE_URL` (defaulting to a local instance at `http://localhost:8080`; see `docs/searxng-local-setup.md`) instead of the Brave API, and `BRAVE_SEARCH_API_KEY` has been removed from `backend/.env.example`. No other file in the Web Research pipeline (research orchestration, prompt building, the API route/contract, or the frontend UI) changed — only the provider adapter.

**Important:** Web Research remains a completed product capability. The provider adapter has been migrated and unit-tested against hand-built SearXNG-shaped payloads, but it has **not** been exercised against a real running SearXNG instance in this environment (no network egress was available) — see the Sprint 8-16 provider-migration addendum in `SPRINT_HISTORY.md` for exactly what was and wasn't verified. Live verification against a real local SearXNG instance is still recommended before this is considered production-ready.

---

# 3. Current Product Capability

StudyGen AI currently combines:

- Authentication
- Subjects
- Material upload and processing
- Document reading
- RAG / retrieval
- Source-grounded chat
- Summaries
- Rich Notes
- Explanation modes
- Quiz generation
- Quiz completion and analytics
- Flashcards
- Smart Study
- Study History
- Progress analytics
- Weak-material identification
- Study recommendations
- Study Plans
- Visual Explain
- Web Research
- Citation validation
- Study activity tracking
- Responsive UI and design system

The product goal remains:

> **StudyGen AI turns your study material into a colorful, interactive learning workspace where you can read, understand, ask, practice, review, and improve — all from the same source.**

---

# 4. Critical Checkpoint Before More Feature Work

## Phase 0 — Zero-Cost Provider + Live Integration Verification

This is a prerequisite checkpoint, not a feature sprint.

### Zero-cost rule

StudyGen AI must remain a **₹0-cost project** during development and V1.

Do not introduce:
- paid search APIs
- card-required search subscriptions
- paid transcription providers unless a free tier genuinely satisfies the requirement
- paid hosting/services without explicit approval

### Web Research provider

Replace the Sprint 8-16 Brave implementation with **SearXNG**.

Preferred architecture:

```text
StudyGen AI Backend
        ↓
SearXNG HTTP / JSON API
        ↓
Configured search engines
        ↓
Search results
        ↓
Existing grounded Gemini research pipeline
```

SearXNG officially supports `/search` and JSON output when the instance enables the JSON format. citeturn0search0

For V1, prefer a self-hosted/local SearXNG instance where practical. Public instances may have JSON disabled or impose their own policies, so the implementation must not depend on a random public instance for production. citeturn0search0turn0search2

### Goals

- Remove `BRAVE_SEARCH_API_KEY` and all Brave-specific runtime requirements.
- Replace the search-provider adapter without changing the research UI or grounded-answer contract.
- Verify SearXNG JSON search.
- Preserve URL validation, source deduplication, citation cross-checking, and untrusted-web-content handling.
- Apply/verify migrations `0001` through `0014`.
- Verify Supabase Storage.
- Verify `vector` extension.
- Verify RLS and ownership policies.
- Verify authentication and profile creation.
- Verify backend environment variables.
- Verify Gemini connectivity.
- Verify material processing.
- Verify embeddings and retrieval.

### Exit condition

The existing V1 feature set works against the real Supabase project, and Web Research works through the zero-cost SearXNG provider without any paid API key or card-dependent search subscription.

This is a prerequisite checkpoint, not a feature sprint.

### Goals

- Apply/verify migrations `0001` through `0014`
- Verify Supabase Storage
- Verify `vector` extension
- Verify RLS and ownership policies
- Verify authentication and profile creation
- Verify backend environment variables
- Verify Gemini connectivity
- Verify SearXNG connectivity
- Verify material processing
- Verify embeddings and retrieval

### End-to-end test

```text
Register
↓
Login
↓
Profile
↓
Create Subject
↓
Upload Material
↓
Processing
↓
Chunks
↓
Embeddings
↓
Chat
↓
Summary
↓
Quiz
↓
Flashcards
↓
Smart Study
↓
Visual Explain
↓
Progress
↓
Study Plan
↓
Web Research
```

### Security test

Use two accounts and verify that Account B cannot access Account A's:
- subjects
- materials
- chats
- study activity
- study plans
- generated study data

**Exit condition:** existing product works against the real Supabase project without unresolved 500 errors caused by missing schema/configuration.

---

# 5. Remaining Sprint Roadmap

## Sprint 8-17 — Live Sources: YouTube + Audio + Transcription

### Goal
Make external and recorded lectures first-class StudyGen sources.

### YouTube
- YouTube URL input
- metadata extraction
- transcript acquisition where available
- source validation
- material/source creation
- reuse existing processing pipeline

### Audio
- MP3/WAV/M4A upload
- secure Storage handling
- processing state
- transcription pipeline

### Transcription
Create a provider abstraction rather than coupling the entire app to one provider.

```text
Source
  ↓
YouTube / Audio
  ↓
Transcription Provider
  ↓
Transcript
  ↓
Chunking
  ↓
Embeddings
  ↓
Existing RAG
```

### Lecture Session foundation
- lecture/session model
- title
- source
- subject
- transcript
- timestamps where available
- processing status
- ownership/RLS

**Do not duplicate the existing material/RAG architecture unnecessarily.**

---

## Sprint 8-18 — Audio Recap + Study Games

### Audio Recap
Generate a concise spoken-style revision recap from grounded material.

Potential flow:

```text
Material
↓
Retrieve relevant content
↓
Generate recap script
↓
Audio generation/provider
↓
Playable recap
```

### Study Games
Start small and deterministic.

Possible games:
- Rapid Fire
- True/False
- Match Concepts
- Timed Recall
- Memory Challenge

Games should reuse existing quiz/flashcard/study data wherever possible.

---

## Sprint 8-19 — Custom AI Tutor

### Goal
Make the AI feel configurable without creating an uncontrolled prompt system.

### Tutor personalities
Examples:
- Friendly Tutor
- Strict Professor
- Socratic Tutor
- Exam Coach
- Beginner Tutor

### Teaching profile
Potential controls:
- explanation depth
- difficulty
- example preference
- questioning style
- response length

### Architecture requirement

Use structured, versionable AI instructions rather than scattering personality text across components.

```text
User Profile
    ↓
Teaching Preferences
    ↓
Tutor Configuration
    ↓
Versioned AI Instructions
    ↓
Existing AI Service Layer
```

---

## Sprint 8-20 — Final Hardening

This sprint is deliberately broader than the original roadmap's one-line hardening item.

### Security
- RLS audit
- ownership audit
- auth/session audit
- upload validation
- rate-limit review
- secret/configuration review
- API abuse cases

### AI Reliability
- malformed-output tests
- citation tests
- prompt-injection tests
- provider failure handling
- regression prompts
- grounding checks

### Performance
- database indexes
- large-material handling
- unnecessary AI calls
- duplicate requests
- caching where appropriate
- frontend code splitting
- loading/perceived-performance review

### API
- route consistency
- error conventions
- validation consistency
- dead endpoint review
- response-shape consistency

### Accessibility
- keyboard navigation
- focus states
- semantic controls
- accessible labels
- contrast
- modal accessibility
- non-color-only status indicators

---

## Sprint 8-21 — V1 Polish + Deployment

### Product polish
- responsive/mobile pass
- empty states
- loading states
- error states
- animations/micro-interactions
- navigation consistency
- visual consistency
- onboarding

### Documentation
- README
- architecture overview
- environment setup
- API overview
- database/migration documentation
- AI architecture notes
- changelog
- sprint history
- known limitations

### Deployment
Target architecture:

```text
Frontend
   ↓
Vercel

Backend
   ↓
Render

Database/Auth/Storage
   ↓
Supabase

AI
   ↓
Gemini

Web Research
   ↓
SearXNG (self-hosted)

Future transcription/audio providers
```

### Production checks
- production environment variables
- separate development/production configuration
- build verification
- deployment verification
- rollback procedure
- basic monitoring/logging

---

# 6. Post-V1 — Deferred / V2+

These are **not required to finish V1**.

## Higher-priority future work
- Achievements
- Advanced spaced repetition
- Essay feedback
- Advanced analytics
- Better OCR
- Better visual source interaction
- Explainer videos
- richer YouTube/video ingestion
- richer audio ingestion

## Larger expansion
- AI agents
- revision coach
- persistent AI memory
- cross-material intelligence
- collaborative/shared study sets
- community study games
- public study sets
- mobile application

---

# 7. Product Priorities

## P0 — Must work
- Auth
- Subjects
- Materials
- Processing
- RAG/chat
- Summary
- Notes
- Quiz
- Flashcards
- Smart Study
- Progress
- Study Plans
- Visual Explain
- Web Research
- Supabase integration
- Security
- Testing

## P1 — V1 expansion
- YouTube
- Audio
- Transcription
- Lecture Sessions
- Audio Recap
- Study Games
- Custom AI Tutor

## P2 — Post-V1
- Achievements
- Advanced spaced repetition
- Essay feedback
- Advanced analytics
- Explainer videos

## P3 — Stretch
- Community/shared study
- Public study sets
- Mobile app
- Advanced video/audio ingestion

---

# 8. Definition of V1 Done

A new student should be able to:

1. Create an account.
2. Create a subject.
3. Upload a document.
4. Add supported live/lecture sources.
5. See processing progress.
6. Open a source.
7. Read the material.
8. Generate a summary.
9. Generate structured notes.
10. Ask the AI about the source.
11. Select/use Smart Study.
12. Generate a quiz.
13. Complete the quiz.
14. Review performance.
15. Generate flashcards.
16. Review flashcards.
17. Use Visual Explain.
18. Use Web Research.
19. See progress and study history.
20. Identify weak materials.
21. Start recommended review.
22. Create and follow a study plan.
23. Continue from where they left off.
24. Use the product safely with another account without cross-user data access.

At that point, StudyGen is a **complete, integrated study product rather than an AI document demo**.

---

# 9. Engineering Rules for Remaining Sprints

1. One primary goal per sprint.
2. Inspect before implementing.
3. Reuse existing services and schemas whenever possible.
4. Minimize blast radius, but do not avoid necessary refactors.
5. No new database table without a real product requirement.
6. Every user-owned table requires ownership/RLS protection.
7. AI outputs must be validated before reaching the UI or database.
8. AI-generated citations must be cross-checked against actual source data.
9. External/web content is untrusted input.
10. Secrets never enter frontend code or committed files.
11. Every async feature needs loading, empty, and error states.
12. Every sprint ends with:
   - tests
   - regression review
   - documentation
   - SPRINT_HISTORY update
   - clean ZIP/deliverable when requested
13. Never claim live integration testing when credentials/services were not actually tested.
14. Stop for approval before starting the next sprint.

---

# 10. Current Next Action

**Do not immediately start Sprint 8-17 feature development.**

First complete the **Live Supabase Integration Verification checkpoint**.

Once the existing V1 feature set passes that checkpoint, begin:

> **Sprint 8-17 — Live Sources: YouTube + Audio + Transcription + Lecture Sessions**

---

## Roadmap Status

| Sprint | Focus | Status |
|---|---|---|
| 8-1 → 8-5 | Core V1 | ✅ Complete |
| 8-6 | Design Foundation | ✅ Complete |
| 8-7 | Dashboard 2.0 | ✅ Complete |
| 8-8 | Library / Hardening | ✅ Complete |
| 8-9 | Workspace / Activity | ✅ Complete |
| 8-10 | V1 Reliability Review | ✅ Complete |
| 8-11 | Rich Notes | ✅ Complete |
| 8-12 | Smart Study | ✅ Complete |
| 8-13 | Progress | ✅ Complete |
| 8-14 | Study Planning | ✅ Complete |
| 8-15 | Visual Learning | ✅ Complete |
| 8-16 | Web Research | 🟡 Implemented — provider migrated to SearXNG in code; live-instance verification pending |
| **Checkpoint** | **Zero-Cost Provider + Live Supabase Integration** | 🔄 Next |
| 8-17 | YouTube + Audio + Transcription | ⏳ |
| 8-18 | Audio Recap + Games | ⏳ |
| 8-19 | Custom AI Tutor | ⏳ |
| 8-20 | Hardening / Testing / Security | ⏳ |
| 8-21 | V1 Polish / Deployment | ⏳ |

**This document is now the active StudyGen AI roadmap.**
