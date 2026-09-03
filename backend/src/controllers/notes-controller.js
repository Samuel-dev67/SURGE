import {
  generateMaterialNotes,
  regenerateNotesSection,
  getMaterialNotes,
  saveMaterialNotes,
} from '../services/ai/notes-service.js'
import { isValidNotesContent, NOTES_HEADING_MAX_LENGTH } from '../utils/validators.js'

/**
 * Rich Notes generation (Sprint 8-11). Same ownership convention as
 * summarizeHandler/quizHandler/flashcardsHandler in ai-controller.js —
 * generateMaterialNotes() enforces it via materials-service's
 * getMaterial(userId, id); this handler never trusts materialId beyond
 * passing it through with the authenticated user's id.
 */
export async function generateHandler(req, res, next) {
  try {
    const { materialId } = req.body || {}
    if (!materialId || typeof materialId !== 'string') {
      return res.status(400).json({ message: 'materialId is required.' })
    }

    const { notes } = await generateMaterialNotes(req.user.id, materialId)
    res.json({ notes })
  } catch (err) {
    next(err)
  }
}

/**
 * Regenerates one section of an already-generated notes document.
 * Ownership enforced the same way as generateHandler above.
 */
export async function regenerateSectionHandler(req, res, next) {
  try {
    const { materialId } = req.params
    const { heading } = req.body || {}

    if (typeof heading !== 'string' || !heading.trim() || heading.length > NOTES_HEADING_MAX_LENGTH) {
      return res.status(400).json({ message: 'heading is required.' })
    }

    const { section } = await regenerateNotesSection(req.user.id, materialId, heading.trim())
    res.json({ section })
  } catch (err) {
    next(err)
  }
}

/**
 * Fetches this user's saved notes for a material — 200 with `notes: null`
 * when none exist yet (a normal empty state the frontend renders as
 * "no notes generated yet"), never a 404 for that case; getMaterialNotes()
 * still 404s if the material itself doesn't exist or isn't this user's.
 */
export async function getHandler(req, res, next) {
  try {
    const notes = await getMaterialNotes(req.user.id, req.params.materialId)
    res.json({ notes })
  } catch (err) {
    next(err)
  }
}

/**
 * Saves (upserts) the student's edited notes. Body validated against
 * isValidNotesContent() before ever reaching notes-service.js — same
 * "controller validates the request shape, service trusts it" convention
 * as every other write route in this app (see e.g. subjects-controller.js).
 */
export async function saveHandler(req, res, next) {
  try {
    const { materialId } = req.params
    const { title, sections } = req.body || {}

    if (!isValidNotesContent({ title, sections })) {
      return res.status(400).json({ message: 'Invalid notes content.' })
    }

    const { notes } = await saveMaterialNotes(req.user.id, materialId, { title: title.trim(), sections })
    res.json({ notes })
  } catch (err) {
    next(err)
  }
}
