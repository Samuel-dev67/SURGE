import { Plus } from 'lucide-react'

export function NewChatButton({ onClick }) {
  return (
    <button
      onClick={onClick}
      className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo px-3 py-2.5 text-sm font-medium text-white transition-colors hover:bg-indigo-deep"
    >
      <Plus className="h-4 w-4" /> New Study Session
    </button>
  )
}
