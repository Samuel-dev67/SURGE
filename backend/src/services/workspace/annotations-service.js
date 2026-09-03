import { supabaseAdmin } from '../../db/supabase-client.js'
import { getMaterial } from '../materials/materials-service.js'

/**
 * Sprint 8-23: Document Workspace — annotations layer (migration 0019).
 *
 * Same ownership-scoping convention as materials-service.js/notes-service.js:
 * supabaseAdmin uses the service-role key and bypasses RLS, so every
 * query here filters by user_id explicitly rather than relying on RLS
 * alone. Every function that accepts a materialId also re-verifies
 * ownership of the material itself via getMaterial(userId, materialId)
 * before touching annotations — an annotation can never be read/written
 * against a material the caller doesn't own, even if an annotation row
 * with that material_id somehow existed.
 */

function mapRow(row) {
  return {
    id: row.id,
    materialId: row.material_id,
    subjectId: row.subject_id,
    pageOrSection: row.page_or_section,
    type: row.type,
    position: row.position,
    content: row.content,
    style: row.style,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

/**
 * @param {string} userId
 * @param {string} materialId
 * @returns {Promise<Array<object>>} all annotations for this material, ordered
 *   by page then creation time — a stable, predictable read order for the
 *   viewer to render layer-by-layer.
 */
export async function listAnnotations(userId, materialId) {
  await getMaterial(userId, materialId) // throws 404 if not owned/doesn't exist

  const { data, error } = await supabaseAdmin
    .from('workspace_annotations')
    .select('*')
    .eq('user_id', userId)
    .eq('material_id', materialId)
    .order('page_or_section', { ascending: true })
    .order('created_at', { ascending: true })

  if (error) throw Object.assign(new Error(error.message), { status: 500 })
  return (data || []).map(mapRow)
}

/**
 * @param {string} userId
 * @param {string} materialId
 * @param {{ type: string, pageOrSection: number, position: object, content?: string|null, style?: object }} input
 */
export async function createAnnotation(userId, materialId, input) {
  const material = await getMaterial(userId, materialId)

  const { data, error } = await supabaseAdmin
    .from('workspace_annotations')
    .insert({
      user_id: userId,
      material_id: materialId,
      subject_id: material.subject_id,
      page_or_section: input.pageOrSection,
      type: input.type,
      position: input.position,
      content: input.content ?? null,
      style: input.style ?? {},
    })
    .select()
    .single()

  if (error) throw Object.assign(new Error(error.message), { status: 500 })
  return mapRow(data)
}

/**
 * Loads one annotation, scoped to (userId, materialId, annotationId) — a
 * clean 404 rather than leaking whether the id exists under a different
 * material or a different user.
 */
async function getOwnedAnnotation(userId, materialId, annotationId) {
  const { data, error } = await supabaseAdmin
    .from('workspace_annotations')
    .select('*')
    .eq('user_id', userId)
    .eq('material_id', materialId)
    .eq('id', annotationId)
    .maybeSingle()

  if (error) throw Object.assign(new Error(error.message), { status: 500 })
  if (!data) throw Object.assign(new Error('Annotation not found.'), { status: 404 })
  return data
}

/**
 * Partial update — moving/restyling/editing an existing annotation.
 * Only the fields actually present in `patch` are written, matching
 * validators.isValidAnnotationPayload's `partial` mode used by the
 * controller.
 */
export async function updateAnnotation(userId, materialId, annotationId, patch) {
  await getMaterial(userId, materialId)
  await getOwnedAnnotation(userId, materialId, annotationId)

  const update = {}
  if (patch.type !== undefined) update.type = patch.type
  if (patch.pageOrSection !== undefined) update.page_or_section = patch.pageOrSection
  if (patch.position !== undefined) update.position = patch.position
  if (patch.content !== undefined) update.content = patch.content
  if (patch.style !== undefined) update.style = patch.style

  const { data, error } = await supabaseAdmin
    .from('workspace_annotations')
    .update(update)
    .eq('user_id', userId)
    .eq('material_id', materialId)
    .eq('id', annotationId)
    .select()
    .single()

  if (error) throw Object.assign(new Error(error.message), { status: 500 })
  return mapRow(data)
}

export async function deleteAnnotation(userId, materialId, annotationId) {
  await getMaterial(userId, materialId)
  await getOwnedAnnotation(userId, materialId, annotationId)

  const { error } = await supabaseAdmin
    .from('workspace_annotations')
    .delete()
    .eq('user_id', userId)
    .eq('material_id', materialId)
    .eq('id', annotationId)

  if (error) throw Object.assign(new Error(error.message), { status: 500 })
}
