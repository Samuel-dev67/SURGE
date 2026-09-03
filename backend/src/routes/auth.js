import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { register, login, logout, forgotPassword, me } from '../controllers/auth-controller.js'
import { requireAuth } from '../middleware/require-auth.js'

const router = Router()

// Stricter than the general API limiter (server.js) — these routes are
// the ones brute-forcing/enumeration attacks actually target.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many attempts. Please try again later.' },
})

router.post('/register', authLimiter, register)
router.post('/login', authLimiter, login)
router.post('/logout', logout)
router.post('/forgot-password', authLimiter, forgotPassword)
router.get('/me', requireAuth, me)

export default router
