# StudyGen AI — Interactive Study Workspace PRD

**Version:** 1.0 — Pre-UI/UX Engineering Feature PRD  
**Status:** Proposed final engineering feature before UI/UX redesign  
**Parent Product:** StudyGen AI V4 Focused PRD  
**Cost Constraint:** ₹0 during development and V1 unless explicitly approved

---

## 1. Purpose

Add an **Interactive Study Workspace** to the existing Chat experience.

The feature combines:
- a document/material viewer on the left;
- the existing AI Chat on the right;
- document selection;
- zoom and navigation;
- annotations;
- text selection;
- contextual AI actions;
- material-scoped RAG;
- existing citation handling;
- safe saving/export of annotated copies.

The goal is:

> **Read → select → annotate → ask → understand → practice**

This is an extension of StudyGen, **not a redesign into an infinite Canvas-style application**.

---

## 2. Product Vision

A student should be able to:

1. Open Chat.
2. Select an uploaded material.
3. Read it beside the conversation.
4. Zoom and navigate.
5. Highlight or mark important content.
6. Add personal notes/text boxes.
7. Erase or remove annotations.
8. Select text or a region.
9. Ask AI about the selected content.
10. Ask questions about the active material.
11. Receive grounded answers through the existing RAG pipeline.
12. See existing trustworthy citations.
13. Send selected context to existing Explain, Flashcards, Quiz, or Smart Study flows.
14. Save annotations without destroying the original upload.

---

## 3. Non-Goals

Do **not**:
- convert StudyGen into an infinite Canvas-style workspace;
- replace the existing Chat UI;
- replace or rebuild RAG;
- create a second retrieval/citation pipeline;
- introduce paid services;
- rebuild material processing;
- silently overwrite original uploads;
- become a full Word/PowerPoint/PDF editor;
- add unrelated collaboration/LMS functionality.

The existing GUI and design system remain the foundation.

---

## 4. Core Workspace

### Layout

```text
┌───────────────────────────────────────────────────────────────┐
│                         StudyGen AI                            │
├──────────────────────────────┬────────────────────────────────┤
│       DOCUMENT PANEL         │          CHAT PANEL             │
│                              │                                │
│ [ Select Material ▾ ]        │ Conversation                   │
│                              │                                │
│ ┌────────────────────────┐   │ User: What does this mean?     │
│ │                        │   │                                │
│ │   Material content     │   │ AI: Based on the material...   │
│ │                        │   │                                │
│ │   Highlights           │   │ 📌 Citations                   │
│ │   Markings             │   │                                │
│ │   Text boxes           │   │                                │
│ └────────────────────────┘   │                                │
│                              │                                │
│ Zoom Pan Highlight Marker    │                                │
│ Eraser Text Undo Redo        │────────────────────────────────│
│                              │ Ask about this material...      │
│                              │                         Send →  │
└──────────────────────────────┴────────────────────────────────┘
```

The exact visual styling belongs to the later UI/UX redesign.

---

## 5. Material Selection

Provide an active-material selector.

Example:

```text
Current material
[ 📄 Machine Learning Notes.docx ▾ ]
```

Support existing material families where processed content is available:
- PDF
- DOCX
- PPTX
- TXT/Markdown
- YouTube transcripts
- Audio transcripts
- other existing supported formats

### Switching

When switching:
- viewer changes;
- AI context changes;
- retrieval is restricted to the selected material;
- previous annotations remain intact;
- chat history is not silently destroyed.

Never silently retrieve every material.

Every material lookup must use authenticated-user ownership checks.

---

## 6. Document Viewer

Reuse the existing processed-material representation wherever practical.

**Do not create a second document-processing pipeline.**

### Controls

- Zoom in
- Zoom out
- Fit/reset view
- Pan/navigation
- Page/slide navigation where reliable
- Current page/section indicator where available

### Format Strategy

**PDF:** richest target; page navigation, zoom, selection, annotations, annotated-copy export.

**DOCX:** normalized/processed viewing first. Do not promise native destructive editing.

**PPTX:** slide-oriented viewing where existing processing supports it. Do not become a PowerPoint editor.

**Audio/YouTube:** transcript-oriented viewing and annotation rather than artificial pages.

---

## 7. Annotation Tools

Required:
- **Highlight** — selected text/region.
- **Marker/Pen** — freehand marking.
- **Eraser** — remove pen/marker annotations.
- **Text Box** — add, edit, move, resize where supported, delete.
- **Selection** — select/move/edit/delete annotations.
- **Undo/Redo** — bounded annotation history.
- **Delete** — delete selected annotation.

---

## 8. Annotation Persistence

Annotations are user-owned and associated with a material.

Conceptual record:

```text
id
user_id
material_id
page_or_section
type
position
dimensions
content
style
created_at
updated_at
```

Preferred order:
1. Reuse existing material metadata where possible.
2. Use client-side working state if durable persistence is unnecessary.
3. Add a dedicated annotation table only when durable persistence genuinely requires it.

If a table is needed:
- RLS is mandatory;
- ownership is mandatory;
- material ownership is mandatory;
- validate coordinates/content;
- add only justified indexes.

---

## 9. Original File Protection

**Never overwrite the original upload.**

Use:

```text
Original Material
      ↓
Read-only source
      ↓
Annotation layer
      ↓
Edited / annotated copy
```

"Save Changes" should persist annotations, not corrupt the source.

"Save as New Copy" may create:

```text
Machine Learning Notes.pdf
        ↓
Machine Learning Notes — Annotated.pdf
```

Only provide native-file mutation where correctness can be guaranteed.

For unsupported formats:
- preserve annotation state;
- provide a safe supported export if possible;
- disclose limitations;
- never claim a binary file was modified when it was not.

---

## 10. AI Contextual Interaction

### Ask About Material

Example:

> What is this chapter about?

Flow:

```text
Active Material ID
      ↓
Existing Retrieval Service
      ↓
Material-scoped chunks
      ↓
Existing Prompt Builder
      ↓
Gemini
      ↓
Existing validation + citations
```

### Ask About Selected Text

Example:

```text
Selected:
"Gradient descent is an optimization algorithm..."

Question:
Explain this with an example.
```

Selected text is **additional context**, not a replacement for grounding.

---

## 11. Selection Actions

When content is selected, offer:

```text
Explain
Simplify
Give an Example
Ask in Chat
Make Flashcard
Quiz Me
Smart Study
```

Reuse existing routes/services.

Do not duplicate existing features.

- **Explain/Simplify/Example:** existing explanation/chat infrastructure.
- **Make Flashcard:** existing Flashcard generation flow.
- **Quiz Me:** existing Quiz flow.
- **Smart Study:** existing Smart Study flow with context.

---

## 12. RAG Architecture

The feature must reuse the existing canonical RAG pipeline.

```text
Active Material
      ↓
Existing Processing
      ↓
Existing Chunks + Embeddings
      ↓
Existing Retrieval
      ↓
Material-scoped Context
      ↓
Existing Prompt Builder
      ↓
Gemini
      ↓
Existing Validation
      ↓
Existing Citations
```

No "Workspace RAG v2."

No second citation system.

---

## 13. Multi-Material Context

### Phase 1
One active material.

### Optional Phase 2
Explicit multi-material selection:

```text
Selected sources:

☑ Machine Learning Notes
☑ Lecture 4
☐ Reference Book
```

Only explicitly selected materials participate in retrieval.

---

## 14. Token and Context Protection

Because the project remains ₹0-cost:
- cap selected-text length;
- cap annotation text;
- cap retrieved chunks;
- reuse existing truncation protections;
- avoid duplicate retrieval calls;
- avoid duplicate AI calls;
- gracefully handle huge materials.

A single interaction must not unnecessarily consume the user's model budget.

---

## 15. Citations

Continue using the existing citation machinery.

Citations must:
- reference actual retrieved material;
- be cross-checked;
- never trust fabricated AI indexes;
- remain compatible with existing citation UI.

Never invent page/slide locations when metadata is unavailable.

---

## 16. Annotation-Aware AI

Annotations can optionally become AI context when explicitly relevant.

Example:

```text
Material: Machine Learning Notes
Selected text: "..."
Personal note: "Important — understand this."
Question: Explain this.
```

Personal annotations must not become globally searchable material for other users.

---

## 17. Chat Behavior

Existing Chat remains available.

Users can:
- chat normally;
- select a material;
- ask about it;
- switch material;
- return to normal context.

Clearly show active context:

```text
Context: Machine Learning Notes
```

---

## 18. Responsive Behavior

Desktop:
```text
Document | Chat
```

Tablet:
```text
Document
─────────
Chat
```

or collapsible panes.

Mobile:
- switchable document/chat panels or tabs;
- usable annotation controls;
- no unusable horizontal overflow.

Final visual treatment is part of the later UI/UX phase.

---

## 19. Accessibility

Requirements:
- keyboard-accessible controls;
- visible focus states;
- semantic buttons;
- accessible labels for icon-only controls;
- accessible material selector;
- keyboard alternatives where feasible;
- no color-only meaning;
- proper dialog/popover focus management.

---

## 20. Security

Explicitly review:
- material ownership;
- annotation ownership;
- IDOR;
- storage paths;
- export authorization;
- XSS from annotation text;
- prompt injection in selected content;
- citation fabrication;
- AI rate limits;
- file/export path traversal.

Never trust client-provided user IDs or ownership claims.

Never inject annotation text as raw HTML.

---

## 21. Performance

- Lazy-load workspace functionality.
- Avoid loading all documents at once.
- Virtualize long documents when needed.
- Avoid rendering thousands of annotations simultaneously.
- Debounce high-frequency annotation operations.
- Do not write to the DB on every pointer movement.
- Batch/debounce saves.
- Keep Chat responsive.

---

## 22. Save Strategy

Preferred:

```text
User edits
   ↓
Local working state
   ↓
Debounced / explicit save
   ↓
Persistent annotations
```

For drawings, save completed strokes or batches rather than every coordinate event.

---

## 23. API Guidance

Exact routes must be decided after repository inspection.

Possible shapes:

```text
GET    /api/materials/:materialId/workspace
GET    /api/materials/:materialId/annotations
POST   /api/materials/:materialId/annotations
PATCH  /api/materials/:materialId/annotations/:annotationId
DELETE /api/materials/:materialId/annotations/:annotationId
POST   /api/ai/chat-context
POST   /api/materials/:materialId/annotated-copy
```

Prefer extending existing routes/services when safe.

---

## 24. Frontend Guidance

Potential feature structure:

```text
features/document-workspace/
├── document-workspace.jsx
├── document-viewer.jsx
├── material-selector.jsx
├── annotation-toolbar.jsx
├── annotation-layer.jsx
├── selection-actions.jsx
├── annotation-popover.jsx
├── document-workspace-api.js
└── annotation-utils.js
```

Names are implementation guidance only.

Reuse existing:
- Button
- Card
- Dialog
- Select/Dropdown
- Tooltip
- EmptyState
- loading/error states
- icons
- design tokens

No parallel design system.

---

## 25. State Management

Explicitly handle:

```text
idle
loading material
ready
switching material
saving
saved
exporting
exported
AI loading
AI success
AI error
viewer error
annotation error
```

Every async feature needs loading, success/empty where applicable, error, and retry states.

---

## 26. Testing

### Backend
Test:
- ownership;
- invalid annotation types;
- invalid coordinates;
- oversized text;
- unauthorized access;
- delete authorization;
- export authorization;
- selected-text limits;
- material-scoped retrieval;
- empty retrieval;
- citation validation;
- prompt-injection boundaries;
- rate limits;
- malformed requests.

### Frontend
Test:
- material selection/switching;
- zoom/pan;
- highlight;
- marker;
- eraser;
- text box;
- delete;
- undo/redo;
- persistence;
- AI selection actions;
- loading/error states;
- responsive behavior;
- keyboard accessibility.

### Regression
Verify:
- Chat
- Quiz
- Flashcards/FSRS
- Smart Study
- Notes
- Visual Explain
- Web Research
- Study Plans
- Progress
- YouTube
- Audio

---

## 27. Security / Isolation Tests

Explicitly verify:

```text
Account A cannot read Account B material.
Account A cannot read Account B annotations.
Account A cannot modify Account B annotations.
Account A cannot export Account B annotated files.
```

Use the existing two-account isolation testing approach.

---

## 28. AI Reliability Tests

Cover:
1. Empty retrieval.
2. Selected text contradicting retrieved material.
3. Prompt injection inside selected material.
4. Fabricated citation indexes.
5. Missing citations.
6. Malformed AI output.
7. Very long selected text.
8. Very large materials.
9. Provider failure.
10. Retrieval failure.
11. Material switching during an active session.
12. Multiple selected materials if implemented.

---

## 29. Recommended Implementation Order

### Phase 0 — Inspection
Inspect current Chat, material viewer/processing, retrieval, citations, storage, routing, design system, formats, and security.

### Phase 1 — Workspace Shell
Build split workspace, material selector, viewer container, Chat integration, and states.

### Phase 2 — Viewer
Add zoom, pan, navigation, responsive behavior.

### Phase 3 — Annotation Engine
Add selection, highlight, marker, eraser, text boxes, delete, undo/redo.

### Phase 4 — Persistence
Implement annotation storage, ownership/RLS if required, and debounced/batched saves.

### Phase 5 — AI Context
Add ask-about-material, ask-about-selection, existing RAG, citations, and contextual actions.

### Phase 6 — Export
Implement safe annotated-copy generation only for formats that can be reliably supported.

### Phase 7 — Learning Integration
Connect selected context to Chat, Quiz, Flashcards, and Smart Study.

### Phase 8 — Hardening
Run security, AI reliability, accessibility, performance, and regression testing.

### Phase 9 — Documentation
Update SPRINT_HISTORY.md, final sprint report, architecture notes, known limitations, and package a clean ZIP when appropriate.

---

## 30. Engineering Rules

1. Inspect before implementing.
2. Reuse existing services and schemas.
3. Do not rebuild RAG.
4. Do not create parallel citation handling.
5. Do not introduce paid services.
6. Preserve existing GUI architecture.
7. Do not create an infinite Canvas-style interface.
8. Validate all annotation data.
9. Re-verify ownership server-side.
10. Keep original files safe.
11. Provide loading/error/empty states.
12. Test real integrations when credentials are available.
13. Never claim live testing when it was not performed.
14. Update SPRINT_HISTORY.md.
15. Produce a final sprint report.
16. Package a clean deliverable when appropriate.
17. Stop for approval before beginning the UI/UX redesign.

---

## 31. Definition of Done

- [ ] Chat workspace opens.
- [ ] Uploaded material can be selected.
- [ ] Material appears beside Chat.
- [ ] Materials can be switched.
- [ ] Zoom works.
- [ ] Navigation works where supported.
- [ ] Highlight works.
- [ ] Marker works.
- [ ] Eraser works.
- [ ] Text boxes work.
- [ ] Annotations can be edited/moved/deleted.
- [ ] Undo/redo works.
- [ ] Annotations persist where persistence is implemented.
- [ ] Original file remains untouched.
- [ ] Reliable annotated-copy export works for supported formats.
- [ ] Text can be selected.
- [ ] AI can answer about selected text.
- [ ] AI can answer about the active material.
- [ ] Answers use existing RAG.
- [ ] Citations remain trustworthy.
- [ ] Explain/Simplify/Example work.
- [ ] Selected context can reach Flashcards, Quiz, and Smart Study.
- [ ] No second RAG system exists.
- [ ] No paid provider is introduced.
- [ ] Ownership/isolation tests pass.
- [ ] AI reliability tests pass.
- [ ] Frontend build/lint passes when dependencies are available.
- [ ] Existing feature regression tests pass.
- [ ] Known format limitations are documented.

---

## 32. UI/UX Freeze Boundary

This sprint defines the **functional architecture**, not the final visual identity.

After this feature is complete, move into the planned UI/UX reform rather than automatically adding more product features.

The UI/UX phase may redesign:
- spacing;
- colors;
- typography;
- cards;
- toolbar appearance;
- panel proportions;
- navigation;
- responsive behavior;
- animations;
- visual hierarchy.

It must preserve:
- existing functionality;
- RAG architecture;
- ownership/security;
- material processing;
- citations;
- annotation semantics;
- core Chat behavior.

---

## 33. Final Experience

The intended product loop becomes:

```text
Upload
  ↓
Read
  ↓
Select / Highlight
  ↓
Annotate
  ↓
Ask
  ↓
Grounded Answer
  ↓
Citation
  ↓
Explain / Flashcard / Quiz / Smart Study
  ↓
Progress
```

The experience should feel like:

> **"I'm studying my material with an AI beside me."**

Not:

> "I uploaded a PDF to a chatbot."

And not:

> "I opened a giant infinite Canvas."

---

## 34. Success Criteria

The feature succeeds when it makes StudyGen's existing core loop feel unified:

```text
Materials
   ↓
Read
   ↓
Select / Annotate
   ↓
RAG
   ↓
Understand
   ↓
Practice
   ↓
Progress
```

This is intended to be the **last functional expansion before the UI/UX reform**, except for critical V1 defects discovered during testing.

---

## Final Engineering Principle

> **Extend the existing StudyGen architecture; do not build another product inside the product.**

The Interactive Study Workspace is an interaction layer over the existing Material → Processing → RAG → AI → Learning pipeline.
