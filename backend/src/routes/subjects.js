import { Router } from 'express'
import { requireAuth } from '../middleware/require-auth.js'
import { index, show, create, update, destroy } from '../controllers/subjects-controller.js'

const router = Router()

router.use(requireAuth)

router.get('/', index)
router.get('/:id', show)
router.post('/', create)
router.patch('/:id', update)
router.delete('/:id', destroy)

export default router
