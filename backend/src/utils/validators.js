export function isValidEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

export function isValidPassword(password) {
  return typeof password === 'string' && password.length >= 8
}

export function isValidSubjectName(name) {
  return typeof name === 'string' && name.trim().length >= 1 && name.trim().length <= 100
}

export function isValidDescription(description) {
  return (
    description === undefined ||
    description === null ||
    (typeof description === 'string' && description.length <= 500)
  )
}

export function isValidHexColor(color) {
  return color === undefined || color === null || /^#[0-9A-Fa-f]{6}$/.test(color)
}

export function isValidIconKey(icon) {
  return icon === undefined || icon === null || (typeof icon === 'string' && /^[a-z0-9-]{1,40}$/.test(icon))
}

export const ALLOWED_MATERIAL_MIME_TYPES = {
  'application/pdf': 'PDF',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'DOCX',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'PPTX',
  'text/plain': 'TXT',
}

export function isAllowedMaterialType(mimeType) {
  return Object.prototype.hasOwnProperty.call(ALLOWED_MATERIAL_MIME_TYPES, mimeType)
}

export const MAX_MATERIAL_SIZE_BYTES = 20 * 1024 * 1024 // 20MB

export function isValidMaterialSize(size) {
  return typeof size === 'number' && size > 0 && size <= MAX_MATERIAL_SIZE_BYTES
}

// Sprint 8-19: Audio + Transcription. Deliberately bounded to the three
// formats the finalized PRD calls out (MP3, WAV, M4A) rather than
// "every audio/video codec" — matches this file's existing
// ALLOWED_MATERIAL_MIME_TYPES convention (a closed, explicit set, not a
// permissive prefix match). Browsers/OSes send a few different MIME
// strings for the same format in practice (e.g. 'audio/x-wav' vs
// 'audio/wav'), so each format maps a couple of real-world variants to
// one canonical label.
//
// M4A is listed in the PRD's "initial formats" but is NOT accepted here
// this sprint: it's an MP4 container around AAC audio, and decoding AAC
// to raw PCM has no reliable pure-JS/WASM path that doesn't pull in a
// native-binary dependency (ffmpeg) — which this sprint's ₹0/no-new-
// heavy-dependency constraint rules out. Rather than accept M4A uploads
// that would always fail at the transcription step (see
// transcription-service.js), it's rejected here with a clear message.
// This is the sprint's one disclosed, intentional scope reduction — see
// SPRINT_HISTORY.md for the full reasoning; the architecture (this
// validator, the audio route, transcription-service.js's provider
// interface) is written so adding a real AAC decoder later is a
// contained follow-up, not a redesign.
export const ALLOWED_AUDIO_MIME_TYPES = {
  'audio/mpeg': 'MP3',
  'audio/mp3': 'MP3',
  'audio/wav': 'WAV',
  'audio/x-wav': 'WAV',
  'audio/wave': 'WAV',
}

export function isAllowedAudioType(mimeType) {
  return Object.prototype.hasOwnProperty.call(ALLOWED_AUDIO_MIME_TYPES, mimeType)
}

// Audio files are inherently larger than the document types
// ALLOWED_MATERIAL_MIME_TYPES/MAX_MATERIAL_SIZE_BYTES were sized for —
// a 20MB cap would reject a typical 15-20 minute MP3 lecture recording.
// 80MB comfortably covers roughly an hour of MP3 at a reasonable
// bitrate, or a shorter WAV recording (WAV is uncompressed and much
// larger per minute) — bounded, not unlimited, same "sanity ceiling"
// reasoning as MAX_MATERIAL_SIZE_BYTES, just a separate constant since
// the two file categories have genuinely different realistic sizes.
export const MAX_AUDIO_SIZE_BYTES = 80 * 1024 * 1024 // 80MB

export function isValidAudioSize(size) {
  return typeof size === 'number' && size > 0 && size <= MAX_AUDIO_SIZE_BYTES
}

export function isValidFilename(name) {
  return typeof name === 'string' && name.trim().length >= 1 && name.trim().length <= 255
}

export function isValidMessageContent(content) {
  return typeof content === 'string' && content.trim().length >= 1 && content.trim().length <= 8000
}

// Sprint 8-1: Unified Search. Upper bound only — a blank/whitespace query
// is valid (search-service.js treats it as "no results yet", not an
// error), so there's no minimum length to enforce here.
export const MAX_SEARCH_QUERY_LENGTH = 200

export function isValidSearchQuery(q) {
  return typeof q === 'string' && q.length <= MAX_SEARCH_QUERY_LENGTH
}

// Sprint 8-4: Quiz Generator. Sensible fixed bounds so a client can't
// request an arbitrarily large (and arbitrarily expensive) generation —
// mirrors the sprint brief's explicit "minimum 3, maximum 20" guidance.
export const MIN_QUIZ_QUESTION_COUNT = 3
export const MAX_QUIZ_QUESTION_COUNT = 20
export const DEFAULT_QUIZ_QUESTION_COUNT = 10

export function isValidQuestionCount(count) {
  return Number.isInteger(count) && count >= MIN_QUIZ_QUESTION_COUNT && count <= MAX_QUIZ_QUESTION_COUNT
}

export const QUIZ_DIFFICULTIES = ['easy', 'medium', 'hard']

export function isValidDifficulty(difficulty) {
  return QUIZ_DIFFICULTIES.includes(difficulty)
}

// Only multiple_choice is implemented this sprint (see prompt-builder.js's
// buildQuizPrompt and the Sprint 8-4 brief's "keep this sprint focused on
// multiple-choice questions" guidance) — requesting other types isn't an
// error, they're just ignored, since more types may be added later
// without breaking existing clients that already send this array.
export const QUIZ_SUPPORTED_QUESTION_TYPES = ['multiple_choice']

export function isValidQuestionTypes(types) {
  return Array.isArray(types) && types.length > 0 && types.every((t) => typeof t === 'string')
}

// Sprint 8-5: Flashcard Generator. Same "fixed bounds, server never
// trusts the client's count alone" convention as Quiz Generator above —
// per the sprint brief's "support 5-30 flashcards, default 10."
export const MIN_FLASHCARD_COUNT = 5
export const MAX_FLASHCARD_COUNT = 30
export const DEFAULT_FLASHCARD_COUNT = 10

export function isValidFlashcardCount(count) {
  return Number.isInteger(count) && count >= MIN_FLASHCARD_COUNT && count <= MAX_FLASHCARD_COUNT
}

// Sprint 8-21: FSRS Spaced Repetition. Mirrors ts-fsrs's Rating enum
// (1 Again, 2 Hard, 3 Good, 4 Easy) and the `check` constraint on
// flashcard_reviews.rating in migration 0017 — validated here too, same
// "controller validates the request shape before the service ever sees
// it" convention as isValidFlashcardCount above. The canonical scheduling
// logic still lives in fsrs-scheduler.js's isValidRating(); this is a
// lightweight duplicate for early request-shape rejection, same pattern
// as every other isValid* helper in this file.
export function isValidReviewRating(rating) {
  return Number.isInteger(rating) && rating >= 1 && rating <= 4
}

export function isValidFlashcardsPayload(flashcards) {
  if (!Array.isArray(flashcards) || flashcards.length === 0) return false
  return flashcards.every(
    (c) =>
      c &&
      typeof c === 'object' &&
      typeof c.question === 'string' &&
      c.question.trim().length > 0 &&
      typeof c.answer === 'string' &&
      c.answer.trim().length > 0
  )
}

// Sprint 8-7: Study Activity. Matches the `check` constraint on
// study_activity.activity_type in migration 0010 — kept here too so a
// bad value is rejected with a clean 400 before ever reaching the
// database, same convention as every other validator in this file.
// Sprint 8-12: 'study_session_completed' added for Smart Study — see
// migration 0012, which extends study_activity's check constraint to
// match. A Smart Study session (explain -> example -> question ->
// feedback, repeated, then exit) is a genuinely different real event
// from a one-shot quiz attempt, so it gets its own type rather than
// being logged as a fake 'quiz_completed'.
// Sprint 8-15: 'visual_generated' added for Visual Learning — see
// migration 0014, which extends study_activity's check constraint to
// match, following the exact pattern migration 0012 established for
// 'study_session_completed'.
// Sprint 8-21: 'flashcard_review_session_completed' added for FSRS
// Spaced Repetition — see migration 0018, following the same pattern.
export const STUDY_ACTIVITY_TYPES = [
  'material_viewed',
  'summary_generated',
  'quiz_completed',
  'flashcard_session_completed',
  'study_session_completed',
  'visual_generated',
  'flashcard_review_session_completed',
]

export function isValidActivityType(type) {
  return STUDY_ACTIVITY_TYPES.includes(type)
}

// Quiz/flashcard results are always small, real, whole numbers — a
// student can't score -1/5 or 3.5/5. `total`/`total` bounds loosely
// mirror MAX_QUIZ_QUESTION_COUNT/MAX_FLASHCARD_COUNT above rather than
// re-importing them, since a score is allowed to reference a quiz taken
// before those bounds changed.
export function isValidActivityScore(score, total) {
  if (score === undefined && total === undefined) return true
  return (
    Number.isInteger(score) && Number.isInteger(total) && score >= 0 && total >= 1 && score <= total && total <= 100
  )
}

export function isValidActivityItemCount(itemCount) {
  if (itemCount === undefined) return true
  return Number.isInteger(itemCount) && itemCount >= 1 && itemCount <= 100
}

// Sprint 8-11: Rich Notes. These bound the PUT /api/notes/:materialId save
// payload — a student edits notes client-side (possibly for a while)
// before saving, so unlike the AI-generation endpoints above, nothing here
// caps *AI* output; this exists purely so a malformed or absurdly large
// client payload gets a clean 400 instead of reaching Supabase. Generous
// but not unbounded, matching MAX_MATERIAL_SIZE-style "sanity cap, not a
// product limit" reasoning used elsewhere in this file.
export const NOTES_TITLE_MAX_LENGTH = 200
export const NOTES_MAX_SECTIONS = 60
export const NOTES_HEADING_MAX_LENGTH = 200
export const NOTES_MAX_BLOCKS_PER_SECTION = 30
export const NOTES_BLOCK_TEXT_MAX_LENGTH = 4000
export const NOTES_BLOCK_ITEMS_MAX = 100
export const NOTES_TABLE_MAX_ROWS = 100
export const NOTES_TABLE_MAX_COLUMNS = 20

const NOTES_BLOCK_TYPES = ['paragraph', 'bullets', 'numbered', 'key_terms', 'table', 'equation', 'example']

function isValidNotesBlock(block) {
  if (!block || typeof block !== 'object') return false
  if (!NOTES_BLOCK_TYPES.includes(block.type)) return false

  switch (block.type) {
    case 'paragraph':
    case 'example':
      return typeof block.text === 'string' && block.text.length <= NOTES_BLOCK_TEXT_MAX_LENGTH
    case 'equation':
      return (
        typeof block.text === 'string' &&
        block.text.length <= NOTES_BLOCK_TEXT_MAX_LENGTH &&
        (block.caption === undefined || block.caption === null ||
          (typeof block.caption === 'string' && block.caption.length <= NOTES_BLOCK_TEXT_MAX_LENGTH))
      )
    case 'bullets':
    case 'numbered':
      return (
        Array.isArray(block.items) &&
        block.items.length <= NOTES_BLOCK_ITEMS_MAX &&
        block.items.every((i) => typeof i === 'string' && i.length <= NOTES_BLOCK_TEXT_MAX_LENGTH)
      )
    case 'key_terms':
      return (
        Array.isArray(block.items) &&
        block.items.length <= NOTES_BLOCK_ITEMS_MAX &&
        block.items.every(
          (i) =>
            i &&
            typeof i === 'object' &&
            typeof i.term === 'string' &&
            i.term.length <= NOTES_HEADING_MAX_LENGTH &&
            typeof i.definition === 'string' &&
            i.definition.length <= NOTES_BLOCK_TEXT_MAX_LENGTH
        )
      )
    case 'table':
      return (
        Array.isArray(block.headers) &&
        block.headers.length <= NOTES_TABLE_MAX_COLUMNS &&
        block.headers.every((h) => typeof h === 'string' && h.length <= NOTES_HEADING_MAX_LENGTH) &&
        Array.isArray(block.rows) &&
        block.rows.length <= NOTES_TABLE_MAX_ROWS &&
        block.rows.every(
          (row) => Array.isArray(row) && row.every((c) => typeof c === 'string' && c.length <= NOTES_BLOCK_TEXT_MAX_LENGTH)
        )
      )
    default:
      return false
  }
}

function isValidNotesSection(section) {
  if (!section || typeof section !== 'object') return false
  if (typeof section.heading !== 'string' || section.heading.length > NOTES_HEADING_MAX_LENGTH) return false
  if (section.level !== 1 && section.level !== 2) return false
  if (!Array.isArray(section.blocks) || section.blocks.length > NOTES_MAX_BLOCKS_PER_SECTION) return false
  if (!section.blocks.every(isValidNotesBlock)) return false
  return true
}

/**
 * Validates the whole PUT /api/notes/:materialId body. Deliberately
 * strict (reject, don't silently drop) — unlike AI-response parsing
 * (which drops malformed pieces of an untrusted model output), this is a
 * direct client save request, so a malformed shape means the frontend
 * has a bug and should see a clear 400, not have part of a student's own
 * edit silently discarded.
 */
export function isValidNotesContent({ title, sections }) {
  if (typeof title !== 'string' || title.trim().length < 1 || title.length > NOTES_TITLE_MAX_LENGTH) return false
  if (!Array.isArray(sections) || sections.length > NOTES_MAX_SECTIONS) return false
  return sections.every(isValidNotesSection)
}

// Sprint 8-12: Smart Study. `topic` is either omitted/null ("whole
// material" session) or an existing Rich Notes section heading, so it's
// bounded the same as a heading (NOTES_HEADING_MAX_LENGTH) rather than a
// new constant. `coveredConcepts` is a client-held list of concept
// headings already delivered this session (see prompt-builder.js's
// buildSmartStudyConceptPrompt) — capped so a client can't pad the
// prompt with an unbounded array.
export const MAX_SMART_STUDY_COVERED_CONCEPTS = 15

export function isValidSmartStudyTopic(topic) {
  return topic === undefined || topic === null || (typeof topic === 'string' && topic.trim().length > 0 && topic.length <= NOTES_HEADING_MAX_LENGTH)
}

export function isValidSmartStudyCoveredConcepts(coveredConcepts) {
  return (
    coveredConcepts === undefined ||
    (Array.isArray(coveredConcepts) &&
      coveredConcepts.length <= MAX_SMART_STUDY_COVERED_CONCEPTS &&
      coveredConcepts.every((c) => typeof c === 'string' && c.length <= NOTES_HEADING_MAX_LENGTH))
  )
}

// Sprint 8-14: Study Planning & Calendar. Bounds for POST /api/study-plans
// and its regenerate/task-update endpoints — real dates, a real day-of-
// week set, and a sane daily-minutes range, matching this file's existing
// "fixed bounds, server never trusts the client's number alone" pattern
// (e.g. isValidActivityItemCount above).
export const STUDY_PLAN_TITLE_MAX_LENGTH = 150
export const STUDY_PLAN_MIN_MINUTES_PER_DAY = 5
export const STUDY_PLAN_MAX_MINUTES_PER_DAY = 480
export const STUDY_PLAN_MAX_ITEMS = 40
export const STUDY_PLAN_STATUSES = ['active', 'completed', 'archived']
export const STUDY_PLAN_TASK_TYPES = ['study', 'review', 'quiz', 'flashcards', 'smart_study']
export const STUDY_PLAN_TASK_STATUSES = ['pending', 'completed', 'skipped']

export function isValidPlanTitle(title) {
  return typeof title === 'string' && title.trim().length >= 1 && title.trim().length <= STUDY_PLAN_TITLE_MAX_LENGTH
}

// Accepts a plain 'YYYY-MM-DD' date string (what a native <input type="date">
// sends) — not a full ISO timestamp, since a study plan's dates are calendar
// days, not moments in time.
export function isValidDateString(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(new Date(`${value}T00:00:00Z`).getTime())
}

export function isValidPlanDateRange(startDate, targetDate) {
  if (!isValidDateString(startDate) || !isValidDateString(targetDate)) return false
  return new Date(`${targetDate}T00:00:00Z`).getTime() >= new Date(`${startDate}T00:00:00Z`).getTime()
}

export function isValidAvailableDays(days) {
  return (
    Array.isArray(days) &&
    days.length >= 1 &&
    days.length <= 7 &&
    days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6) &&
    new Set(days).size === days.length
  )
}

export function isValidMinutesPerDay(minutes) {
  return Number.isInteger(minutes) && minutes >= STUDY_PLAN_MIN_MINUTES_PER_DAY && minutes <= STUDY_PLAN_MAX_MINUTES_PER_DAY
}

// A plan must cover at least one real thing and not an absurd number of
// them — subjectIds/materialIds are plain id arrays here; ownership of
// each id is verified separately in the service layer (a validator can
// only check shape, not "does this user own it").
export function isValidPlanSelection(subjectIds, materialIds) {
  const subjects = Array.isArray(subjectIds) ? subjectIds : []
  const materials = Array.isArray(materialIds) ? materialIds : []
  const total = subjects.length + materials.length
  if (total < 1 || total > STUDY_PLAN_MAX_ITEMS) return false
  const isIdArray = (arr) => arr.every((id) => typeof id === 'string' && id.length > 0)
  return isIdArray(subjects) && isIdArray(materials)
}

export function isValidPlanStatus(status) {
  return STUDY_PLAN_STATUSES.includes(status)
}

export function isValidPlanTaskStatus(status) {
  return STUDY_PLAN_TASK_STATUSES.includes(status)
}

// Sprint 8-15: Visual Learning. Bounds for POST /api/ai/visual and for
// validating Gemini's structured diagram response server-side (see
// visual-service.js's validateVisual). A small, fixed set of visual
// types (per the brief's "do not implement ten different diagram types")
// and generous-but-bounded node/edge/text limits — this exists to keep
// both the request payload and the AI's own output sane, matching this
// file's existing "fixed bounds, never trust a number alone" convention
// (e.g. NOTES_MAX_SECTIONS, STUDY_PLAN_MAX_ITEMS above).
export const VISUAL_TYPES = ['concept_map', 'flowchart', 'hierarchy', 'compare_contrast']

export function isValidVisualType(type) {
  return VISUAL_TYPES.includes(type)
}

// A Rich Notes section heading (same bound/reasoning as Smart Study's
// `topic` — see isValidSmartStudyTopic above), or omitted for "the
// material as a whole."
export function isValidVisualTopic(topic) {
  return topic === undefined || topic === null || (typeof topic === 'string' && topic.trim().length > 0 && topic.length <= NOTES_HEADING_MAX_LENGTH)
}

export const VISUAL_TITLE_MAX_LENGTH = 150
export const VISUAL_EXPLANATION_MAX_LENGTH = 2000
export const VISUAL_MIN_NODES = 2
export const VISUAL_MAX_NODES = 20
export const VISUAL_MAX_EDGES = 40
export const VISUAL_NODE_ID_MAX_LENGTH = 40
export const VISUAL_NODE_LABEL_MAX_LENGTH = 100
export const VISUAL_NODE_DESCRIPTION_MAX_LENGTH = 300
export const VISUAL_EDGE_LABEL_MAX_LENGTH = 60
// compare_contrast is the only type that uses `group` — the two sides
// being compared, plus an optional "shared" bucket for commonalities.
// Other visual types ignore `group` entirely (validated but unused).
export const VISUAL_NODE_GROUPS = ['a', 'b', 'shared']

export function isValidVisualNodeGroup(group) {
  return group === undefined || group === null || VISUAL_NODE_GROUPS.includes(group)
}

// Sprint 8-16: Web Research. Bounds for POST /api/ai/research — a
// research question is free text like a chat message, but shorter (this
// isn't a multi-paragraph prompt, it's a search-style question), so it
// gets its own bound rather than reusing isValidMessageContent's 8000.
export const MAX_RESEARCH_QUERY_LENGTH = 2000

export function isValidResearchQuery(query) {
  return typeof query === 'string' && query.trim().length >= 1 && query.trim().length <= MAX_RESEARCH_QUERY_LENGTH
}

// subjectId is optional (web-only research vs. subject-grounded
// research, per Part 16) — when present it must at least be a
// non-empty string; real ownership is verified downstream by
// getSubject()/searchRelevantChunks(), same convention as every other
// subjectId-accepting validator in this app (isValidPlanSelection, etc.)
export function isValidResearchSubjectId(subjectId) {
  return subjectId === undefined || subjectId === null || (typeof subjectId === 'string' && subjectId.trim().length > 0)
}

// Sprint 8-23: Document Workspace. Bounds and shape checks for
// workspace_annotations (migration 0019). Every check here is a plain
// structural/size validation, mirroring how NOTES_* validators above
// gate material_notes content — coordinates and content are never
// trusted from the client beyond "is this the right shape and within
// sane bounds," and ownership (user_id/material_id) is enforced
// separately by the service layer, never taken from the request body.

export const ANNOTATION_TYPES = ['highlight', 'marker', 'textbox', 'drawing']

export function isValidAnnotationType(type) {
  return typeof type === 'string' && ANNOTATION_TYPES.includes(type)
}

// A page number for PDFs, or the single implicit "section 1" every
// text-based (DOCX/PPTX/TXT/transcript) faithful-text view uses — see
// migration 0019's column comment. Capped well above any material this
// app's 20MB upload limit could realistically produce.
export const ANNOTATION_MAX_PAGE = 5000

export function isValidAnnotationPage(page) {
  return Number.isInteger(page) && page >= 1 && page <= ANNOTATION_MAX_PAGE
}

// Textbox content only (highlight/marker/drawing carry no free text) —
// capped far below NOTES_BLOCK_TEXT_MAX_LENGTH since an annotation is a
// short margin note, not a document section.
export const ANNOTATION_CONTENT_MAX_LENGTH = 2000

export function isValidAnnotationContent(content) {
  return content === undefined || content === null || (typeof content === 'string' && content.length <= ANNOTATION_CONTENT_MAX_LENGTH)
}

// Freehand drawing strokes are the one annotation type whose position
// payload can genuinely grow large (many points per stroke) — bounded
// separately and more generously than the general position size cap
// below, but still bounded, per the PRD's "batch/debounce, don't write
// every coordinate" performance requirement (this caps payload size;
// the frontend is what's responsible for batching strokes instead of
// sending one point at a time).
export const ANNOTATION_MAX_POSITION_BYTES = 20000

function jsonByteLength(value) {
  try {
    return Buffer.byteLength(JSON.stringify(value ?? {}), 'utf-8')
  } catch {
    return Infinity
  }
}

export function isValidAnnotationPosition(position) {
  return (
    position !== null &&
    typeof position === 'object' &&
    !Array.isArray(position) &&
    jsonByteLength(position) <= ANNOTATION_MAX_POSITION_BYTES
  )
}

// style is a small, closed-ish bag (color/strokeWidth/opacity/fontSize
// etc.) — capped tightly since it should never carry substantial data,
// unlike position (which legitimately holds many drawing points).
export const ANNOTATION_MAX_STYLE_BYTES = 2000

export function isValidAnnotationStyle(style) {
  return (
    style === undefined ||
    style === null ||
    (typeof style === 'object' && !Array.isArray(style) && jsonByteLength(style) <= ANNOTATION_MAX_STYLE_BYTES)
  )
}

/**
 * Full-body validator for POST/PATCH /api/materials/:id/annotations,
 * mirroring isValidNotesPayload's role for material_notes above — one
 * place that checks the whole shape before anything reaches the service
 * layer. `partial` allows PATCH to validate only the fields actually
 * present (a PATCH may move/restyle an annotation without resending its
 * type or full content).
 */
export function isValidAnnotationPayload(body, { partial = false } = {}) {
  if (!body || typeof body !== 'object') return false

  if (!partial || body.type !== undefined) {
    if (!isValidAnnotationType(body.type)) return false
  }
  if (!partial || body.pageOrSection !== undefined) {
    if (!isValidAnnotationPage(body.pageOrSection)) return false
  }
  if (!partial || body.position !== undefined) {
    if (!isValidAnnotationPosition(body.position)) return false
  }
  if (!isValidAnnotationContent(body.content)) return false
  if (!isValidAnnotationStyle(body.style)) return false

  return true
}

// Sprint 8-23: Chat + Document Context (Phase 3). Optional materialId on
// a chat turn, scoping retrieval to one active material instead of the
// whole subject — see conversation-service.js's sendMessage(). Ownership
// is verified downstream via materials-service.getMaterial(userId, id),
// same convention as every materialId-accepting validator in this file;
// this only checks shape.
export function isValidChatMaterialId(materialId) {
  return materialId === undefined || materialId === null || (typeof materialId === 'string' && materialId.trim().length > 0)
}

// Sprint 8-23: Selected-text AI context (Phase 3/"Ask About Selected
// Text"). Bounded well below MAX_CONTEXT_CHARACTERS (prompt-builder.js)
// since selected text is additional context alongside retrieval, never
// a replacement for it — a student highlighting an entire chapter
// should be told to ask about the material as a whole instead of having
// thousands of characters silently accepted.
export const MAX_SELECTED_TEXT_LENGTH = 4000

export function isValidSelectedText(selectedText) {
  return (
    selectedText === undefined ||
    selectedText === null ||
    (typeof selectedText === 'string' && selectedText.length <= MAX_SELECTED_TEXT_LENGTH)
  )
}
