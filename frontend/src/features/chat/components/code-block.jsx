import * as React from 'react'
import { Copy, Check } from 'lucide-react'
import { copyToClipboard } from '@/lib/utils'

function extractLanguage(className) {
  if (!className) return null
  const match = /language-(\w+)/.exec(className)
  return match ? match[1] : null
}

export function CodeBlock({ className, children }) {
  const [status, setStatus] = React.useState('idle') // idle | copied | failed
  const language = extractLanguage(className)
  const codeText = String(children).replace(/\n$/, '')

  async function handleCopy() {
    const ok = await copyToClipboard(codeText)
    setStatus(ok ? 'copied' : 'failed')
    setTimeout(() => setStatus('idle'), 1500)
  }

  return (
    <div className="my-3 overflow-hidden rounded-lg bg-ink dark:bg-charcoal-raised">
      <div className="flex items-center justify-between px-3 py-1.5">
        {/* Language label "when available" — falls back to a neutral
            "code" label rather than hiding the bar, which keeps the copy
            button's position consistent across all code blocks. */}
        <span className="font-mono text-[0.7rem] uppercase tracking-wider text-paper/50">
          {language || 'code'}
        </span>
        <button
          onClick={handleCopy}
          aria-label="Copy code"
          className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[0.7rem] text-paper/60 transition-colors hover:bg-paper/10 hover:text-paper"
        >
          {status === 'copied' ? (
            <>
              <Check className="h-3 w-3" /> Copied
            </>
          ) : status === 'failed' ? (
            "Couldn't copy"
          ) : (
            <>
              <Copy className="h-3 w-3" /> Copy
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto px-4 pb-4 text-sm">
        <code className={className}>{children}</code>
      </pre>
    </div>
  )
}
