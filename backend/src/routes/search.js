import { Router } from 'express'
import { requireAuth } from '../middleware/require-auth.js'
import { index } from '../controllers/search-controller.js'

const router = Router()

router.use(requireAuth)

router.get('/', index)

export default router
