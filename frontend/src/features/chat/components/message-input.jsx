import * as React from 'react'
import { ArrowUp } from 'lucide-react'
import { Textarea } from '@/components/ui/textarea'
import { Button } from '@/components/ui/button'

export function MessageInput({ onSend, disabled }) {
  const [value, setValue] = React.useState('')

  function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      submit()
    }
  }

  function submit() {
    const trimmed = value.trim()
    if (!trimmed || disabled) return
    onSend(trimmed)
    setValue('')
  }

  return (
    <div className="flex items-end gap-2 border-t border-ink/10 p-4 dark:border-paper/10">
      <Textarea
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Ask a question…"
        disabled={disabled}
        className="min-h-[44px] max-h-40 flex-1 resize-none"
        rows={1}
      />
      <Button
        variant="highlight"
        size="md"
        onClick={submit}
        disabled={disabled || !value.trim()}
        className="shrink-0 !px-3"
      >
        <ArrowUp className="h-4 w-4" />
      </Button>
    </div>
  )
}
