import { BookOpen, RotateCcw, HelpCircle, Layers, GraduationCap } from 'lucide-react'

/**
 * Sprint 8-14. index matches JS Date#getDay() (0 = Sunday) and
 * study_plans.available_days — used by both the create-plan day picker
 * and the streak/task calendar rendering.
 */
export const WEEKDAYS = [
  { value: 0, short: 'Sun', label: 'Sunday' },
  { value: 1, short: 'Mon', label: 'Monday' },
  { value: 2, short: 'Tue', label: 'Tuesday' },
  { value: 3, short: 'Wed', label: 'Wednesday' },
  { value: 4, short: 'Thu', label: 'Thursday' },
  { value: 5, short: 'Fri', label: 'Friday' },
  { value: 6, short: 'Sat', label: 'Saturday' },
]

/**
 * Every task type the deterministic scheduler can produce (see backend
 * study-plan-scheduler.js) maps to a real, already-functional route in
 * this app — no task type here links anywhere that doesn't already work.
 */
export const TASK_TYPES = {
  study: { label: 'Study', icon: BookOpen, accent: 'focus', buildPath: (materialId) => `/materials/${materialId}` },
  review: { label: 'Review', icon: RotateCcw, accent: 'attention', buildPath: (materialId) => `/materials/${materialId}` },
  quiz: { label: 'Quiz', icon: HelpCircle, accent: 'energy', buildPath: (materialId) => `/materials/${materialId}/quiz` },
  flashcards: { label: 'Flashcards', icon: Layers, accent: 'creative', buildPath: (materialId) => `/materials/${materialId}/flashcards` },
  smart_study: { label: 'Smart Study', icon: GraduationCap, accent: 'focus', buildPath: (materialId) => `/materials/${materialId}/smart-study` },
}

export const ACCENT_CLASSES = {
  focus: 'bg-focus/10 text-focus',
  attention: 'bg-attention/15 text-attention',
  energy: 'bg-energy/10 text-energy',
  creative: 'bg-creative/10 text-creative',
  calm: 'bg-calm/10 text-calm',
}
