export function Check({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      className={`grid size-7 shrink-0 place-items-center rounded-full border-2 ${on ? 'border-ok bg-ok' : 'border-suave'}`}
    >
      {on && (
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="#0c1a11" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 13l4.5 4.5L19 7.5" />
        </svg>
      )}
    </span>
  )
}
