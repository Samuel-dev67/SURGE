import { searchAll } from '../services/search/search-service.js'
import { isValidSearchQuery, MAX_SEARCH_QUERY_LENGTH } from '../utils/validators.js'

export async function index(req, res, next) {
  try {
    const q = req.query.q || ''

    if (!isValidSearchQuery(q)) {
      return res.status(400).json({ message: `Search query must be ${MAX_SEARCH_QUERY_LENGTH} characters or fewer.` })
    }

    const results = await searchAll(req.user.id, q)
    res.json(results)
  } catch (err) {
    next(err)
  }
}
