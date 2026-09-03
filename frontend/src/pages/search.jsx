import * as React from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Search as SearchIcon, Folder, FileText, MessageSquare } from 'lucide-react'
import { Topbar } from '@/layouts/topbar'
import { Input } from '@/components/ui/input'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import * as searchApi from '@/features/search/search-api'
import { getSubjectIcon } from '@/features/subjects/subject-options'

// Below this, a request isn't worth firing — avoids a query per keystroke
// on "a", "ab", etc. that would just get replaced a moment later anyway.
const MIN_QUERY_LENGTH = 2
const DEBOUNCE_MS = 300

function ResultSection({ title, icon: Icon, children, count }) {
  if (count === 0) return null
  return (
    <div className="space-y-2">
      <h2 className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-ink-soft dark:text-fog">
        <Icon className="h-3.5 w-3.5" />
        {title}
      </h2>
      <div className="space-y-2">{children}</div>
    </div>
  )
}

function SubjectResult({ subject }) {
  const Icon = getSubjectIcon(subject.icon)
  const color = subject.color || '#5B6EF5'
  return (
    <Link to={`/subjects/${subject.id}`}>
      <Card className="flex items-center gap-3 p-3 transition-colors hover:border-indigo/40">
        <div
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
          style={{ backgroundColor: `${color}1A`, color }}
        >
          <Icon className="h-4 w-4" strokeWidth={1.75} />
        </div>
        <span className="truncate text-sm font-medium">{subject.name}</span>
      </Card>
    </Link>
  )
}

function MaterialResult({ material }) {
  return (
    <Link to={`/materials/${material.id}`}>
      <Card className="flex items-center gap-3 p-3 transition-colors hover:border-indigo/40">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo/10 text-indigo">
          <FileText className="h-4 w-4" strokeWidth={1.75} />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{material.name}</p>
          {material.subjectName && (
            <p className="truncate text-xs text-ink-soft dark:text-fog">{material.subjectName}</p>
          )}
        </div>
      </Card>
    </Link>
  )
}

function ChatResult({ chat }) {
  return (
    <Link to={chat.subjectId ? `/chat?subjectId=${chat.subjectId}&conversationId=${chat.id}` : '/chat'}>
      <Card className="flex items-center gap-3 p-3 transition-colors hover:border-indigo/40">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo/10 text-indigo">
          <MessageSquare className="h-4 w-4" strokeWidth={1.75} />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{chat.title}</p>
          {chat.subjectName && (
            <p className="truncate text-xs text-ink-soft dark:text-fog">{chat.subjectName}</p>
          )}
        </div>
      </Card>
    </Link>
  )
}

export function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const initialQuery = searchParams.get('q') || ''

  const [query, setQuery] = React.useState(initialQuery)
  const [results, setResults] = React.useState(null)
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState(null)

  React.useEffect(() => {
    const trimmed = query.trim()

    // Keep the URL shareable/bookmarkable without triggering navigation.
    setSearchParams(trimmed ? { q: trimmed } : {}, { replace: true })

    if (trimmed.length < MIN_QUERY_LENGTH) {
      setResults(null)
      setError(null)
      setLoading(false)
      return
    }

    let cancelled = false
    setLoading(true)
    setError(null)

    const timeoutId = setTimeout(() => {
      searchApi
        .search(trimmed)
        .then((data) => {
          if (cancelled) return
          setResults(data)
        })
        .catch((err) => {
          if (cancelled) return
          setError(err.message)
        })
        .finally(() => {
          if (cancelled) return
          setLoading(false)
        })
    }, DEBOUNCE_MS)

    // Cancels the in-flight debounce timer and ignores a response that
    // arrives after the query has already changed again — the standard
    // "stale request" guard for a single in-component fetch, without
    // needing an AbortController plumbed through apiFetch.
    return () => {
      cancelled = true
      clearTimeout(timeoutId)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query])

  const totalResults = results ? results.subjects.length + results.materials.length + results.chats.length : 0

  return (
    <>
      <Topbar title="Search" />
      <div className="space-y-6 p-6 md:p-8">
        <div className="relative w-full sm:max-w-md">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft/60 dark:text-fog/60" />
          <Input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search subjects, materials, and chats…"
            className="pl-9"
          />
        </div>

        {query.trim().length > 0 && query.trim().length < MIN_QUERY_LENGTH ? (
          <p className="text-sm text-ink-soft dark:text-fog">Keep typing to search…</p>
        ) : loading ? (
          <p className="text-sm text-ink-soft dark:text-fog">Searching…</p>
        ) : error ? (
          <p className="text-sm text-error dark:text-error">Couldn't search: {error}</p>
        ) : !results ? (
          <EmptyState
            icon={SearchIcon}
            title="Search your workspace"
            description="Find subjects, study materials, and chat sessions by name."
          />
        ) : totalResults === 0 ? (
          <p className="text-sm text-ink-soft dark:text-fog">No results for "{query.trim()}".</p>
        ) : (
          <div className="space-y-6">
            <ResultSection title="Subjects" icon={Folder} count={results.subjects.length}>
              {results.subjects.map((s) => (
                <SubjectResult key={s.id} subject={s} />
              ))}
            </ResultSection>

            <ResultSection title="Materials" icon={FileText} count={results.materials.length}>
              {results.materials.map((m) => (
                <MaterialResult key={m.id} material={m} />
              ))}
            </ResultSection>

            <ResultSection title="Chats" icon={MessageSquare} count={results.chats.length}>
              {results.chats.map((c) => (
                <ChatResult key={c.id} chat={c} />
              ))}
            </ResultSection>
          </div>
        )}
      </div>
    </>
  )
}
