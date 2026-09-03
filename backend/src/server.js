import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import morgan from 'morgan'
import rateLimit from 'express-rate-limit'

import routes from './routes/index.js'
import healthRoutes from './routes/health.js'
import { errorHandler, notFoundHandler } from './middleware/error-handler.js'

const app = express()
const PORT = process.env.PORT || 4000
const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || 'http://localhost:5173'

// --- Security & parsing middleware ---
app.use(helmet())
app.use(cors({ origin: FRONTEND_ORIGIN, credentials: true }))
app.use(express.json({ limit: '2mb' }))
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'))

// --- Rate limiting ---
// General limiter across the whole API. AI routes (chat, summarize,
// quiz, flashcards) have their own stricter limiter — see routes/ai.js —
// since a Gemini call is a real per-request cost this general limiter's
// budget was never tight enough to bound on its own.
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false,
})
app.use(generalLimiter)

// --- Routes ---
// Sprint 8-8: also mounted at the bare root (not just /api/health) —
// most hosting platforms (Render, Railway, Fly.io, etc.) probe a
// root-level /health by default and don't know this app's /api prefix.
// Same handler, same response shape, just reachable from both paths.
app.use('/health', healthRoutes)
app.use('/api', routes)

// --- 404 + error handling (must be registered last) ---
app.use(notFoundHandler)
app.use(errorHandler)

app.listen(PORT, () => {
  console.log(`StudyGen AI backend listening on http://localhost:${PORT}`)
})
