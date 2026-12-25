import { Link } from 'react-router'

export interface Bar {
  id: string
  /** In minor units; a month of refunds can be below zero. */
  value: number
  /** The day or the month with its sum, for a pointer and a screen reader. */
  title: string
  /** The bar leads there. */
  to?: string
  current?: boolean
}

/** Spending by day or by month. The dashed line is the biggest of them. */
export function MoneyBars({
  label,
  most,
  bars,
  names,
}: {
  /** What the chart shows. */
  label: string
  /** The biggest value, in words. */
  most: string
  bars: Bar[]
  /** Under the chart, from its left edge to its right one. */
  names: string[]
}) {
  const highest = Math.max(1, ...bars.map(({ value }) => value))
  const links = bars.some(({ to }) => to)
  return (
    <div className="money-bars">
      <b>{most}</b>
      <div role={links ? 'group' : 'img'} aria-label={label}>
        {bars.map(({ id, value, title, to, current }) => {
          const part = `${(Math.max(0, value) / highest) * 100}%`
          const look = { style: { '--part': part }, title }
          return to ? (
            <Link
              key={id}
              to={to}
              aria-label={title}
              aria-current={current ? 'true' : undefined}
              preventScrollReset
              {...look}
            />
          ) : (
            <i key={id} {...look} />
          )
        })}
      </div>
      <p>
        {names.map((name) => (
          <small key={name}>{name}</small>
        ))}
      </p>
    </div>
  )
}
