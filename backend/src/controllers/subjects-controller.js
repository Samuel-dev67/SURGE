import {
  listSubjects,
  getSubject,
  createSubject,
  updateSubject,
  deleteSubject,
} from '../services/subjects/subjects-service.js'
import {
  isValidSubjectName,
  isValidDescription,
  isValidHexColor,
  isValidIconKey,
} from '../utils/validators.js'

export async function index(req, res, next) {
  try {
    const subjects = await listSubjects(req.user.id)
    res.json({ subjects })
  } catch (err) {
    next(err)
  }
}

export async function show(req, res, next) {
  try {
    const subject = await getSubject(req.user.id, req.params.id)
    res.json({ subject })
  } catch (err) {
    next(err)
  }
}

export async function create(req, res, next) {
  try {
    const { name, description, color, icon } = req.body || {}

    if (!isValidSubjectName(name)) {
      return res.status(400).json({ message: 'Subject name is required (max 100 characters).' })
    }
    if (!isValidDescription(description)) {
      return res.status(400).json({ message: 'Description must be 500 characters or fewer.' })
    }
    if (!isValidHexColor(color)) {
      return res.status(400).json({ message: 'Color must be a valid hex value.' })
    }
    if (!isValidIconKey(icon)) {
      return res.status(400).json({ message: 'Invalid icon.' })
    }

    const subject = await createSubject(req.user.id, { name, description, color, icon })
    res.status(201).json({ subject })
  } catch (err) {
    next(err)
  }
}

export async function update(req, res, next) {
  try {
    const { name, description, color, icon } = req.body || {}

    if (name !== undefined && !isValidSubjectName(name)) {
      return res.status(400).json({ message: 'Subject name is required (max 100 characters).' })
    }
    if (description !== undefined && !isValidDescription(description)) {
      return res.status(400).json({ message: 'Description must be 500 characters or fewer.' })
    }
    if (color !== undefined && !isValidHexColor(color)) {
      return res.status(400).json({ message: 'Color must be a valid hex value.' })
    }
    if (icon !== undefined && !isValidIconKey(icon)) {
      return res.status(400).json({ message: 'Invalid icon.' })
    }

    const subject = await updateSubject(req.user.id, req.params.id, { name, description, color, icon })
    res.json({ subject })
  } catch (err) {
    next(err)
  }
}

export async function destroy(req, res, next) {
  try {
    await deleteSubject(req.user.id, req.params.id)
    res.status(204).send()
  } catch (err) {
    next(err)
  }
}
