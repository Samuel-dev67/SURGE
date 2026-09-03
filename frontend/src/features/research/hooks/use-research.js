import * as React from 'react'
import * as researchApi from '../research-api'

/**
 * Owns everything genuinely Web-Research-specific: the running list of
 * research turns for this session (question -> answer/sources/error) and
 * whether a request is in flight. Deliberately separate from useChat
 * (chat/hooks/use-chat.js) — Web Research results aren't persisted
 * server-side (see backend research-service.js's "request-scoped, no
 * migration" decision), so there's no conversation/message state to
 * share with normal chat; this hook's `entries` live in memory only and
 * reset on navigation/reload, which is documented as a known limitation
 * rather than treated as a bug to work around.
 */
export function useResearch(subjectId) {
  const [entries, setEntries] = React.useState([])
  const [asking, setAsking] = React.useState(false)

  async function ask(query) {
    const trimmed = query.trim()
    if (!trimmed || asking) return

    const id = `research-${Date.now()}`
    setEntries((prev) => [...prev, { id, query: trimmed, status: 'loading' }])
    setAsking(true)

    try {
      const result = await researchApi.askResearch({ query: trimmed, subjectId })
      setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, status: 'done', ...result } : e)))
    } catch (err) {
      setEntries((prev) =>
        prev.map((e) =>
          e.id === id
            ? { ...e, status: 'error', errorMessage: err.message || 'Web research is currently unavailable. Check your connection or try again.' }
            : e
        )
      )
    } finally {
      setAsking(false)
    }
  }

  function retry(id) {
    const entry = entries.find((e) => e.id === id)
    if (!entry) return
    setEntries((prev) => prev.filter((e) => e.id !== id))
    ask(entry.query)
  }

  function clear() {
    setEntries([])
  }

  return { entries, asking, ask, retry, clear }
}
