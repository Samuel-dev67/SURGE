import { clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

/**
 * Merge conditional class names and resolve Tailwind conflicts.
 * Standard shadcn/ui utility — used by every generated component.
 */
export function cn(...inputs) {
  return twMerge(clsx(inputs))
}

/**
 * Used by UserMenu's avatar circle. Falls back to email local-part if no
 * display name is set yet.
 */
export function getInitials(nameOrEmail) {
  if (!nameOrEmail) return '?'
  const base = nameOrEmail.includes('@') ? nameOrEmail.split('@')[0] : nameOrEmail
  const parts = base.trim().split(/\s+/)
  const initials = parts.slice(0, 2).map((p) => p[0]?.toUpperCase()).join('')
  return initials || '?'
}

/**
 * Used on Subject cards/detail for "Updated ..." — real data (updated_at
 * is a genuine DB column now), not the placeholder the sprint doc listed
 * for it. Trivial to compute from data we already fetch, so showing the
 * real value costs nothing and is better UX than a fake placeholder.
 */
export function formatRelativeTime(dateString) {
  const date = new Date(dateString)
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000)
  if (seconds < 60) return 'just now'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d ago`
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

/**
 * Copies text with a graceful fallback for browsers/contexts where the
 * async Clipboard API is unavailable or denied (e.g. insecure context).
 * Returns false rather than throwing so callers can show "couldn't copy"
 * feedback instead of crashing.
 */
export async function copyToClipboard(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // fall through to the legacy fallback below
  }
  try {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    document.execCommand('copy')
    document.body.removeChild(textarea)
    return true
  } catch {
    return false
  }
}
