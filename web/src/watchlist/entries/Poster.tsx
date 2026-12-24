import { Film } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { posterUrl } from './posters'

/** A poster picture; nothing while there is none or it does not load, so what lies under
 * it stays in sight. */
export function PosterImage({
  path,
  size,
  className,
  eager = false,
  onFail,
}: {
  path: string | null
  size: Parameters<typeof posterUrl>[1]
  className?: string
  eager?: boolean
  onFail?: () => void
}) {
  const [failed, setFailed] = useState<string | null>(null)
  if (path === null || failed === path) return null
  return (
    <img
      src={posterUrl(path, size)}
      alt=""
      referrerPolicy="no-referrer"
      loading={eager ? undefined : 'lazy'}
      decoding="async"
      className={className}
      onError={() => {
        setFailed(path)
        onFail?.()
      }}
    />
  )
}

/** A poster of a fixed shape with a film glyph in its place. `children` lie over it. */
export function PosterShot({
  path,
  size,
  className,
  children,
}: {
  path: string | null
  size: Parameters<typeof posterUrl>[1]
  className?: string
  children?: ReactNode
}) {
  return (
    <span className={cn('poster-shot', className)}>
      <Film aria-hidden="true" className="size-6" />
      <PosterImage path={path} size={size} />
      {children}
    </span>
  )
}
