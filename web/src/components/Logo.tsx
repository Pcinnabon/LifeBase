import logo from '@/assets/logo.json'

/** Decorative mark beside the app name. Size is in CSS pixels. */
export function Logo({
  size,
  monochrome = false,
  className,
}: {
  size: number
  monochrome?: boolean
  className?: string
}) {
  const mark = size <= 24 ? logo.small : logo.regular
  return (
    <svg
      aria-hidden
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path
        d={mark.outline}
        strokeWidth={mark.width}
        stroke={monochrome ? 'currentColor' : mark.lime}
        className={monochrome ? undefined : 'dark:stroke-[var(--logo-lime)]'}
        style={{ '--logo-lime': logo.dark.lime }}
      />
      <path
        transform={mark.transform}
        d={mark.letters}
        strokeWidth={mark.weight}
        stroke={monochrome ? 'currentColor' : 'var(--on-surface)'}
      />
    </svg>
  )
}
