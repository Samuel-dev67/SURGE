import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { requireAuth } from '../middleware/require-auth.js'
import {
  indexHandler,
  createHandler,
  updateHandler,
  destroyHandler,
  exportHandler,
} from '../controllers/workspace-controller.js'

// Sprint 8-23: Document Workspace. Mounted at /api/workspace, mirroring
// how routes/notes.js is its own top-level mount (/api/notes/:materialId)
// rather than being nested inside routes/materials.js — same convention,
// a distinct feature surface with its own materialId-scoped paths.
const router = Router()

router.use(requireAuth)

// Same "dedicated stricter limiter for a genuinely expensive/abusable
// route" convention as routes/ai.js's aiLimiter and routes/materials.js's
// audioUploadLimiter — export re-downloads the original file, runs
// pdf-lib, re-uploads a new file, AND triggers full document processing
// (chunking + embeddings) via the reused pipeline, so it shares that
// cost profile, not the general 300/15min API limiter. Plain annotation
// CRUD (list/create/update/delete) is cheap DB I/O and stays under the
// general limiter only.
const exportLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many export requests. Please wait a few minutes and try again.' },
})

router.get('/:materialId/annotations', indexHandler)
router.post('/:materialId/annotations', createHandler)
router.patch('/:materialId/annotations/:annotationId', updateHandler)
router.delete('/:materialId/annotations/:annotationId', destroyHandler)

router.post('/:materialId/export', exportLimiter, exportHandler)

export default router
