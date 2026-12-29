import { ArrowUpRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { hostOf } from './orders'

/** Where a thing is ordered, in a tab of its own. */
export function ShopLink({ url }: { url: string }) {
  const { t } = useTranslation('storage')
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="-ml-1 inline-flex min-h-10 items-center gap-1 justify-self-start rounded-md px-1 text-sm/5 text-on-tone-container outline-none focus-visible:outline-2 focus-visible:outline-focus"
    >
      {t('orders.open', { shop: hostOf(url) })}
      <ArrowUpRight aria-hidden="true" className="size-4 shrink-0" />
    </a>
  )
}
