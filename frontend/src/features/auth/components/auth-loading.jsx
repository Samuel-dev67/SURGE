export function AuthLoadingScreen() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div
        aria-label="Loading"
        className="h-6 w-6 animate-spin rounded-full border-2 border-ink/15 border-t-indigo dark:border-paper/15"
      />
    </div>
  )
}
