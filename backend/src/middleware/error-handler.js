/**
 * Centralized error handler — every route forwards errors here via
 * next(err) instead of shaping error responses inline. Keeps error
 * response shape consistent across the whole API.
 */
export function errorHandler(err, req, res, next) {
  console.error(`[error] ${req.method} ${req.path}:`, err.message)

  const status = err.status || 500
  const message = status === 500 ? 'Something went wrong on our end.' : err.message

  res.status(status).json({ message })
}

export function notFoundHandler(req, res) {
  res.status(404).json({ message: `Route not found: ${req.method} ${req.path}` })
}
