import type { ReactNode } from 'react'
import { Row } from '@/components/Block'

/** What is known about a shop or a statement, and what a receipt has: a quiet name and its
 * value. The ones without a value are left out. */
export function Facts({ facts }: { facts: [string, ReactNode][] }) {
  return (
    <div className="divide-y divide-(--outline-variant)">
      {facts.map(([name, value], index) =>
        value ? (
          <Row
            key={index}
            className="min-h-12"
            title={
              <span className="font-normal text-muted-foreground">{name}</span>
            }
            value={
              <b className="block max-w-52 text-right text-base/5.5 font-semibold wrap-anywhere text-foreground md:max-w-100">
                {value}
              </b>
            }
          />
        ) : null,
      )}
    </div>
  )
}
