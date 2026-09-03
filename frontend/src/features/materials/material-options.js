import { FileText, FileType2, Presentation, File as FileIcon, Video, Mic } from 'lucide-react'

const TYPE_MAP = {
  'application/pdf': { label: 'PDF', icon: FileText },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': { label: 'DOCX', icon: FileType2 },
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': {
    label: 'PPTX',
    icon: Presentation,
  },
  'text/plain': { label: 'TXT', icon: FileIcon },
  // Sprint 8-19: lets the upload dropzone show a real "MP3"/"WAV" badge
  // for a freshly-picked File (before any source_type exists server-side
  // — see FileTypeBadge/UploadDropzone), not just a generic "File".
  'audio/mpeg': { label: 'MP3', icon: Mic },
  'audio/mp3': { label: 'MP3', icon: Mic },
  'audio/wav': { label: 'WAV', icon: Mic },
  'audio/x-wav': { label: 'WAV', icon: Mic },
  'audio/wave': { label: 'WAV', icon: Mic },
}

export function getMaterialTypeLabel(mimeType) {
  return TYPE_MAP[mimeType]?.label || 'File'
}

export function getMaterialIcon(mimeType) {
  return TYPE_MAP[mimeType]?.icon || FileIcon
}

/**
 * Sprint 8-18: YouTube Sources. A YouTube material is stored internally
 * as a `text/plain` file (see materials-service.js's createYoutubeMaterial —
 * the transcript reuses the existing upload/processing pipeline
 * unchanged), so `mime_type` alone can't tell it apart from a real .txt
 * upload. These source-aware wrappers check `source_type` first and fall
 * back to the existing mime-type-based helpers above for everything
 * else — existing call sites (e.g. the upload dropzone, which only ever
 * has a raw File with no source_type) are untouched.
 */
export function getMaterialDisplayIcon(material) {
  if (material?.source_type === 'youtube') return Video
  // Sprint 8-19: unlike a YouTube material, an audio material's
  // mime_type genuinely IS audio/mpeg or audio/wav (the real uploaded
  // file, not a converted .txt — see materials-service.js's
  // uploadAudioMaterial), so this check is really just a display
  // shortcut, not a workaround for a mismatched mime_type.
  if (material?.source_type === 'audio') return Mic
  return getMaterialIcon(material?.mime_type)
}

export function getMaterialDisplayLabel(material) {
  if (material?.source_type === 'youtube') return 'YouTube'
  if (material?.source_type === 'audio') return 'Audio'
  return getMaterialTypeLabel(material?.mime_type)
}

export function formatFileSize(bytes) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

// Mirrors backend ALLOWED_MATERIAL_MIME_TYPES (utils/validators.js) — kept
// in sync manually since frontend/backend are separate codebases here.
export const ACCEPTED_MIME_TYPES = Object.keys(TYPE_MAP)
export const ACCEPTED_EXTENSIONS = '.pdf,.docx,.pptx,.txt'

// Sprint 8-19: Audio + Transcription. Mirrors backend
// ALLOWED_AUDIO_MIME_TYPES (utils/validators.js) — MP3 and WAV only.
// M4A is deliberately not offered here — see the M4A note in the
// backend validator for why (no ffmpeg-free AAC decode path this
// sprint) — never letting a student pick a format that would only fail
// server-side is better than a misleading "supported" filter.
export const ACCEPTED_AUDIO_MIME_TYPES = ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/wave']
export const ACCEPTED_AUDIO_EXTENSIONS = '.mp3,.wav'
