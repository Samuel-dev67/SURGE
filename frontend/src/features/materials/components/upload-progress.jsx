export function UploadProgress({ progress }) {
  return (
    <div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-ink/10 dark:bg-paper/10">
        <div
          className="h-full rounded-full bg-indigo transition-all duration-150"
          style={{ width: `${progress}%` }}
        />
      </div>
      <p className="mt-1.5 text-right font-mono text-xs text-ink-soft dark:text-fog">{progress}%</p>
    </div>
  )
}
