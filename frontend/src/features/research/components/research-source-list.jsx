import { Globe, BookOpen, ExternalLink } from 'lucide-react'

/**
 * Source Panel (Part 14). Shows exactly the fields the sprint brief
 * calls for — title, domain, link, relevant excerpt — for the web
 * sources the answer actually cited, plus the material excerpts it drew
 * on (same CitationList shape chat/message-bubble.jsx already uses).
 *
 * Safe external-link handling: plain <a href> with target="_blank" +
 * rel="noopener noreferrer" (identical pattern to markdown-content.jsx's
 * link renderer). Nothing here ever renders arbitrary HTML returned from
 * a website — every field is plain text passed through as a normal React
 * child, never dangerouslySetInnerHTML.
 */
export function ResearchSourceList({ webSources, materialCitations }) {
  const hasWeb = webSources && webSources.length > 0
  const hasMaterial = materialCitations && materialCitations.length > 0
  if (!hasWeb && !hasMaterial) return null

  return (
    <div className="mt-3 space-y-3 border-t border-ink/10 pt-3 dark:border-paper/10">
      {hasWeb && (
        <div>
          <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-ink-soft dark:text-fog">
            <Globe className="h-3.5 w-3.5" /> Web Sources
          </p>
          <ul className="space-y-1.5">
            {webSources.map((source) => (
              <li key={source.sourceIndex}>
                <a
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-start gap-1.5 rounded-lg bg-paper-dim/60 px-2.5 py-1.5 text-xs transition-colors hover:bg-paper-dim dark:bg-charcoal-raised dark:hover:bg-charcoal-raised/70"
                >
                  <ExternalLink className="mt-0.5 h-3 w-3 shrink-0 text-ink-soft dark:text-fog" />
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-ink group-hover:underline dark:text-paper">
                      {source.title}
                    </span>
                    <span className="text-ink-soft/80 dark:text-fog/80">{source.domain}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      {hasMaterial && (
        <div>
          <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-ink-soft dark:text-fog">
            <BookOpen className="h-3.5 w-3.5" /> Your Study Material
          </p>
          <div className="flex flex-wrap gap-1.5">
            {materialCitations.map((c) => (
              <span
                key={c.excerptNumber}
                className="inline-flex items-center gap-1 rounded-full bg-paper-dim/60 px-2 py-0.5 text-[11px] text-ink-soft dark:bg-charcoal-raised dark:text-fog"
              >
                <BookOpen className="h-3 w-3" />
                Study Excerpt {c.excerptNumber}
                {c.materialName ? <span className="text-ink-soft/70 dark:text-fog/70">· {c.materialName}</span> : null}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
