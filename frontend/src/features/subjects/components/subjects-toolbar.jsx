import { Search, Plus } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'

export function SubjectsToolbar({ query, onQueryChange, onCreate }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="relative w-full sm:max-w-xs">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft/60 dark:text-fog/60" />
        <Input
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Search subjects…"
          className="pl-9"
        />
      </div>
      <Button variant="highlight" onClick={onCreate} className="gap-2">
        <Plus className="h-4 w-4" />
        New subject
      </Button>
    </div>
  )
}
