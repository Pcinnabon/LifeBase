import { Suspense, type ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet, useRouteError } from 'react-router'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import type { Section } from '@/sections'
import { useCloseTarget } from './closeTarget'
import { Page } from './Page'

/** Around the pages of a section: they are one file of the build, loaded when the
 * section opens. */
export function SectionFrame({
  section,
  shape,
  className,
}: {
  section: Section
  /** What the first page of the section looks like while it loads. */
  shape: ComponentProps<typeof PageLoading>['shape']
  className?: string
}) {
  const { t } = useTranslation()
  const close = useCloseTarget()
  return (
    <Suspense
      fallback={
        <Page
          title={t(section.title)}
          section={section.id}
          close={close}
          className={className}
        >
          <PageLoading shape={shape} />
        </Page>
      }
    >
      <Outlet />
    </Suspense>
  )
}

/** The pages did not load. The browser keeps the failure until the page is reloaded. */
export function SectionFailed({ section }: { section: Section }) {
  const { t } = useTranslation()
  const close = useCloseTarget()
  return (
    <Page title={t(section.title)} section={section.id} close={close}>
      <LoadFailed
        error={useRouteError()}
        onRetry={() => window.location.reload()}
      />
    </Page>
  )
}
