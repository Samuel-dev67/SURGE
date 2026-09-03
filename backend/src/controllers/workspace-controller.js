import {
  listAnnotations,
  createAnnotation,
  updateAnnotation,
  deleteAnnotation,
} from '../services/workspace/annotations-service.js'
import { exportAnnotatedCopy } from '../services/workspace/export-service.js'
import { isValidAnnotationPayload } from '../utils/validators.js'

/**
 * Sprint 8-23: Document Workspace. Same ownership convention as every
 * other material-scoped controller in this app — validation happens
 * here (request shape only), ownership is enforced inside the service
 * layer (annotations-service.js's getMaterial(userId, materialId) call
 * before ever touching a row), and this handler never trusts materialId
 * or userId beyond req.params/req.user.id.
 */

export async function indexHandler(req, res, next) {
  try {
    const annotations = await listAnnotations(req.user.id, req.params.materialId)
    res.json({ annotations })
  } catch (err) {
    next(err)
  }
}

export async function createHandler(req, res, next) {
  try {
    const body = req.body || {}
    if (!isValidAnnotationPayload(body)) {
      return res.status(400).json({ message: 'Invalid annotation payload.' })
    }

    const annotation = await createAnnotation(req.user.id, req.params.materialId, {
      type: body.type,
      pageOrSection: body.pageOrSection,
      position: body.position,
      content: body.content ?? null,
      style: body.style ?? {},
    })

    res.status(201).json({ annotation })
  } catch (err) {
    next(err)
  }
}

export async function updateHandler(req, res, next) {
  try {
    const body = req.body || {}
    if (!isValidAnnotationPayload(body, { partial: true })) {
      return res.status(400).json({ message: 'Invalid annotation payload.' })
    }

    const annotation = await updateAnnotation(req.user.id, req.params.materialId, req.params.annotationId, body)
    res.json({ annotation })
  } catch (err) {
    next(err)
  }
}

export async function destroyHandler(req, res, next) {
  try {
    await deleteAnnotation(req.user.id, req.params.materialId, req.params.annotationId)
    res.status(204).send()
  } catch (err) {
    next(err)
  }
}

/**
 * Annotated-copy export (Phase 6). PDF-only — see export-service.js's
 * header comment for why. Ownership of materialId is re-verified inside
 * exportAnnotatedCopy() via materials-service's getMaterial(userId, id);
 * this handler never trusts materialId beyond passing it through with
 * the authenticated user's id.
 */
export async function exportHandler(req, res, next) {
  try {
    const material = await exportAnnotatedCopy(req.user.id, req.params.materialId)
    res.status(201).json({ material })
  } catch (err) {
    next(err)
  }
}
