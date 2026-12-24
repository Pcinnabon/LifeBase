import type { ReactNode } from 'react'

/**
 * A drawing of a page (240 x 180). It takes the colour of the section around it and, on
 * shared screens, the calmer lime of the `art` tokens. Colours and motion are in
 * web/src/styles/art.css; the resting pose is also what "reduce motion" shows.
 */
export function Scene({
  name,
  children,
}: {
  name: string
  children: ReactNode
}) {
  return (
    <svg
      data-scene={name}
      aria-hidden="true"
      viewBox="0 0 240 180"
      className="h-auto w-full"
      fill="none"
      stroke="var(--scene-line)"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path
        d="M20 144h10m168 0h23M32 47v12m-6-6h12m159 21v12m-6-6h12"
        stroke="var(--scene-detail)"
      />
      <path
        data-part="glint"
        d="M205 25q1 8 9 9-8 1-9 9-1-8-9-9 8-1 9-9z"
        fill="var(--scene-fill)"
      />
      {children}
    </svg>
  )
}
