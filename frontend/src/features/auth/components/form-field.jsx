export function FormField({ label, error, children }) {
  return (
    <div>
      <label className="mb-1.5 block text-sm font-medium text-ink dark:text-paper">{label}</label>
      {children}
      {error && <p className="mt-1.5 text-sm text-error dark:text-error">{error}</p>}
    </div>
  )
}
