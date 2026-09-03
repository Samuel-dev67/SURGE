import { apiFetch } from '@/lib/api'

export function search(query) {
  return apiFetch(`/api/search?q=${encodeURIComponent(query)}`)
}
