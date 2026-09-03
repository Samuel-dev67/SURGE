import { getMaterialTypeLabel } from '../material-options'

/**
 * File-type coding, not status coding — deliberately kept out of the
 * error/success/energy semantic system (Sprint 8-6.5) so a red "PDF" tag
 * is never mistaken for a failure state next to a StatusBadge. PDF uses
 * the subject-coral swatch rather than the danger/error token for
 * exactly that reason.
 */
const BADGE_STYLES = {
  PDF: 'bg-subject-coral/10 text-subject-coral',
  DOCX: 'bg-focus/10 text-focus',
  PPTX: 'bg-energy/10 text-energy',
  TXT: 'bg-ink/10 text-ink-soft dark:bg-paper/10 dark:text-fog',
  // Sprint 8-18: YouTube Sources. A YouTube material is internally a
  // text/plain file (see material-options.js's getMaterialDisplayLabel),
  // so this badge needs its own explicit label/color rather than
  // falling through to the TXT bucket — otherwise a YouTube import
  // would be visually indistinguishable from an uploaded .txt file.
  YouTube: 'bg-error/10 text-error dark:bg-error/15 dark:text-error',
  // Sprint 8-19: Audio + Transcription. Unlike YouTube, an audio
  // material's mime_type genuinely is audio/*, so it would never
  // collide with the TXT bucket anyway — but it still gets its own
  // color so it doesn't fall through to the generic ink/fog TXT style.
  Audio: 'bg-focus/10 text-focus dark:bg-focus/15 dark:text-focus',
  // Pre-upload preview labels (a raw File has no source_type yet — see
  // material-options.js's TYPE_MAP additions) — same color as the
  // post-upload "Audio" badge above so the look doesn't change once the
  // upload finishes and sourceType becomes available.
  MP3: 'bg-focus/10 text-focus dark:bg-focus/15 dark:text-focus',
  WAV: 'bg-focus/10 text-focus dark:bg-focus/15 dark:text-focus',
}

/**
 * `sourceType` is optional — pass it (material.source_type) wherever the
 * caller has a full material row, so a YouTube import shows "YouTube"
 * instead of "TXT". Callers with only a raw mime type (e.g. the upload
 * dropzone, which only ever handles real File objects with no
 * source_type) are unaffected.
 */
export function FileTypeBadge({ mimeType, sourceType }) {
  const label = sourceType === 'youtube' ? 'YouTube' : sourceType === 'audio' ? 'Audio' : getMaterialTypeLabel(mimeType)
  const classes = BADGE_STYLES[label] || BADGE_STYLES.TXT

  return (
    <span className={`inline-flex items-center rounded-md px-2 py-0.5 font-mono text-xs font-medium ${classes}`}>
      {label}
    </span>
  )
}
