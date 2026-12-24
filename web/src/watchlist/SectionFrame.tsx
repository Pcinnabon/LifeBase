import { Suspense } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet, ScrollRestoration, useRouteError } from 'react-router'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { useCloseTarget } from '@/layout/closeTarget'
import { Page } from '@/layout/Page'
import { watchlist as section } from '@/sections'

/** Around the pages of Watchlists: they are loaded when the section opens. A page starts
 * at its top, and Back returns to the place the member left. */
export function SectionFrame() {
  const { t } = useTranslation()
  const close = useCloseTarget()
  return (
    <>
      <ScrollRestoration />
      <Suspense
        fallback={
          <Page
            title={t(section.title)}
            section="watchlist"
            close={close}
            className="max-w-310 md:px-8"
          >
            <PageLoading shape="lists" />
          </Page>
        }
      >
        <Outlet />
      </Suspense>
    </>
  )
}

/** The pages did not load. The browser keeps the failure until the page is reloaded. */
export function SectionFailed() {
  const { t } = useTranslation()
  const close = useCloseTarget()
  return (
    <Page title={t(section.title)} section="watchlist" close={close}>
      <LoadFailed
        error={useRouteError()}
        onRetry={() => window.location.reload()}
      />
    </Page>
  )
}
