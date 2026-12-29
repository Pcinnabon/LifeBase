import { Link } from 'react-router'

export interface BarPart {
  id: string
  label: string
  to: string
}

/** The parts of a section that is really two: a switch in the place of the title, so the
 * bar stays as tall as any other. Each part has its own tabs under it (BarTabs). */
export function BarParts({
  label,
  parts,
  current,
}: {
  label: string
  parts: readonly BarPart[]
  current: string
}) {
  return (
    <nav aria-label={label} className="page-bar-parts">
      {parts.map(({ id, label: name, to }) => (
        <Link
          key={id}
          to={to}
          aria-current={id === current ? 'true' : undefined}
        >
          {name}
        </Link>
      ))}
    </nav>
  )
}
