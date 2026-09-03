import * as React from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeHighlight from 'rehype-highlight'
import { CodeBlock } from './code-block'

/**
 * Markdown rendering errors (malformed input, an edge case in a plugin)
 * shouldn't take down the whole chat — fall back to plain text for this
 * one message rather than crashing the app.
 */
class MarkdownErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false }
  }
  static getDerivedStateFromError() {
    return { hasError: true }
  }
  componentDidCatch(error) {
    console.warn('[MarkdownContent] render error, falling back to plain text:', error)
  }
  render() {
    if (this.state.hasError) {
      return <p className="whitespace-pre-wrap">{this.props.fallbackText}</p>
    }
    return this.props.children
  }
}

/**
 * Only ever used for assistant messages — user messages stay plain text
 * (see MessageBubble). rehype-highlight tokenizes code blocks; the
 * resulting hljs-* classes are skinned in index.css to match our own
 * palette rather than importing an off-the-shelf highlight.js theme.
 * An unrecognized code-fence language is handled safely by rehype-highlight
 * itself (it simply skips token classes rather than throwing), so no
 * special-casing is needed here beyond the error boundary above.
 */
export function MarkdownContent({ content }) {
  return (
    <MarkdownErrorBoundary fallbackText={content}>
      <div className="prose-chat">
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          rehypePlugins={[rehypeHighlight]}
          components={{
            code({ className, children, ...props }) {
              const isBlock = Boolean(className) // fenced code gets a language-xxx class; inline code doesn't
              if (!isBlock) {
                return (
                  <code
                    className="rounded bg-ink/10 px-1.5 py-0.5 font-mono text-[0.85em] dark:bg-paper/10"
                    {...props}
                  >
                    {children}
                  </code>
                )
              }
              return (
                <CodeBlock className={className} {...props}>
                  {children}
                </CodeBlock>
              )
            },
            pre({ children }) {
              // CodeBlock already renders its own <pre>; avoid double-wrapping.
              return <>{children}</>
            },
            p({ children }) {
              return <p className="mb-3 leading-relaxed last:mb-0">{children}</p>
            },
            ul({ children }) {
              return <ul className="mb-3 ml-5 list-disc space-y-1 last:mb-0">{children}</ul>
            },
            ol({ children }) {
              return <ol className="mb-3 ml-5 list-decimal space-y-1 last:mb-0">{children}</ol>
            },
            h1({ children }) {
              return <h1 className="mb-2 mt-4 font-display text-lg first:mt-0">{children}</h1>
            },
            h2({ children }) {
              return <h2 className="mb-2 mt-4 font-display text-base first:mt-0">{children}</h2>
            },
            h3({ children }) {
              return <h3 className="mb-1.5 mt-3 text-sm font-semibold first:mt-0">{children}</h3>
            },
            blockquote({ children }) {
              return (
                <blockquote className="mb-3 border-l-2 border-indigo/40 pl-3 italic text-ink-soft last:mb-0 dark:text-fog">
                  {children}
                </blockquote>
              )
            },
            table({ children }) {
              return (
                <div className="mb-3 overflow-x-auto rounded-lg border border-ink/10 dark:border-paper/15">
                  <table className="w-full text-left text-sm">{children}</table>
                </div>
              )
            },
            thead({ children }) {
              return <thead className="bg-ink/5 dark:bg-paper/5">{children}</thead>
            },
            th({ children }) {
              return <th className="px-3 py-2 font-medium">{children}</th>
            },
            td({ children }) {
              return <td className="border-t border-ink/10 px-3 py-2 dark:border-paper/10">{children}</td>
            },
            a({ children, href }) {
              return (
                <a href={href} target="_blank" rel="noopener noreferrer" className="text-indigo underline">
                  {children}
                </a>
              )
            },
          }}
        >
          {content}
        </ReactMarkdown>
      </div>
    </MarkdownErrorBoundary>
  )
}
