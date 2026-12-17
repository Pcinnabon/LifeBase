import { cn } from 'cn'

/*
 * The empty Watchlist: a popcorn bucket with a ticket, in the one-line style of step
 * 9.2. The ink line takes the text colour. It appears with a slow push-in while the
 * details (data-part="detail" style={{ '--i': 0 }}) fade in; see index.css.
 */

const STROKE = {
  fill: 'none',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const

const BUCKET =
  'M76 84h88q5 0 4.4 5l-9.6 66q-.8 5-5.8 5H87q-5 0-5.8-5L71.6 89q-.6-5 4.4-5z'
const TICKET =
  'M4 0h52a4 4 0 0 1 4 4v8a6 6 0 0 0 0 12v8a4 4 0 0 1-4 4H4a4 4 0 0 1-4-4v-8a6 6 0 0 0 0-12V4a4 4 0 0 1 4-4z'

/** A four-pointed sparkle centred on (x, y). */
function spark(x: number, y: number, k = 1): string {
  const r = 7 * k
  const q = 1.05 * k
  return `M${x} ${y - r}q${q} ${5.95 * k} ${r} ${r}q${-5.95 * k} ${q} ${-r} ${r}q${-q} ${-5.95 * k} ${-r} ${-r}q${5.95 * k} ${-q} ${r} ${-r}z`
}

export function PopcornIllustration({ className }: { className?: string }) {
  return (
    <svg
      viewBox="20 20 220 150"
      role="img"
      aria-hidden="true"
      data-illustration="popcorn"
      className={cn('text-foreground', className)}
    >
      <g data-part="scene">
        <path
          data-part="detail"
          style={{ '--i': 1 }}
          d={BUCKET}
          transform="translate(5 4)"
          stroke="var(--watchlist)"
          {...STROKE}
        />
        <path
          data-part="detail"
          style={{ '--i': 2 }}
          d={spark(52, 52)}
          stroke="var(--watchlist)"
          {...STROKE}
        />
        <path
          data-part="detail"
          style={{ '--i': 3 }}
          d={spark(192, 40, 0.7)}
          stroke="var(--watchlist)"
          {...STROKE}
        />
        <path
          data-part="detail"
          style={{ '--i': 4 }}
          d="M34 104h10"
          stroke="var(--watchlist)"
          {...STROKE}
        />
        <path
          data-part="ink"
          d={`${BUCKET}M101 86l3.4 72M139 86l-3.4 72M74 84c-8-10 0-22 12-18 0-12 16-16 22-6 4-10 20-10 24 0 6-10 22-6 22 6 12-4 18 8 10 18M40 160h160`}
          stroke="currentColor"
          {...STROKE}
        />
        <path
          data-part="detail"
          style={{ '--i': 5 }}
          d="M107 64a5 5 0 1 0 10 0a5 5 0 1 0 -10 0z"
          stroke="currentColor"
          {...STROKE}
        />
        <path
          data-part="detail"
          style={{ '--i': 6 }}
          d="M130 70a4 4 0 1 0 8 0a4 4 0 1 0 -8 0z"
          stroke="currentColor"
          {...STROKE}
        />
        <g transform="translate(180 114) rotate(-10) scale(.8)">
          <g data-part="detail" style={{ '--i': 7 }}>
            <path
              d={TICKET}
              transform="translate(5 4)"
              stroke="var(--watchlist)"
              {...STROKE}
            />
            <path d={`${TICKET}M42 4v28`} stroke="currentColor" {...STROKE} />
          </g>
        </g>
      </g>
    </svg>
  )
}
