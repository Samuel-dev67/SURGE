import { Router } from 'express'
import healthRoutes from './health.js'
import authRoutes from './auth.js'
import subjectsRoutes from './subjects.js'
import materialsRoutes from './materials.js'
import aiRoutes from './ai.js'
import searchRoutes from './search.js'
import studyRoutes from './study.js'
import studyPlansRoutes from './study-plans.js'
import notesRoutes from './notes.js'
import flashcardsRoutes from './flashcards.js'
import workspaceRoutes from './workspace.js'

const router = Router()

router.use('/health', healthRoutes)
router.use('/auth', authRoutes)
router.use('/subjects', subjectsRoutes)
router.use('/materials', materialsRoutes)
router.use('/ai', aiRoutes)
router.use('/search', searchRoutes)
router.use('/study', studyRoutes)
router.use('/study-plans', studyPlansRoutes)
router.use('/notes', notesRoutes)
router.use('/flashcards', flashcardsRoutes)
router.use('/workspace', workspaceRoutes)

// Future sprints register their route modules here:
// router.use('/settings', settingsRoutes)

export default router
