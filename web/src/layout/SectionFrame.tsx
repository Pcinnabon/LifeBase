import { Suspense, type ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet, useLocation, useRouteError } from 'react-router'
import { LoadFailed } from '@/components/LoadFailed'
import { Skeleton } from '@/components/Skeleton'
import { PagesNotLoaded } from '@/lib/loadPages'
import { reloadPage } from '@/lib/reload'
import type { Section } from '@/sections'
import { Broken } from './Broken'
import { useCloseTarget } from './closeTarget'
import { Page } from './Page'
import type { PageTone } from './PageBar'

/** A section, or the plan, which is a part of LifeBase itself. */
interface Frame {
  id: PageTone
  title: Section['title'] | 'nav.plan'
  path: string
}

/** Around the pages of a section: they are one file of the build, loaded when the
 * section opens. */
export function SectionFrame({
  section,
  shape,
  className,
}: {
  section: Frame
  /** What the first page of the section looks like while it loads. */
  shape: ComponentProps<typeof Skeleton>['shape']
  className?: string
}) {
  const { t } = useTranslation()
  const close = useCloseTarget()
  const { pathname } = useLocation()
  return (
    <Suspense
      fallback={
        <Page
          title={t(section.title)}
          section={section.id}
          // A page inside the section has an arrow from the start.
          {...(pathname === section.path ? { close } : { back: section.path })}
          className={className}
        >
          {/* The code is on the device, also without a network: only the data may not be. */}
          <Skeleton shape={shape} />
        </Page>
      }
    >
      <Outlet />
    </Suspense>
  )
}

/** The pages did not load (the browser keeps the failure until the page is reloaded), or
 * one of them broke. */
export function SectionFailed({ section }: { section: Frame }) {
  const { t } = useTranslation()
  const close = useCloseTarget()
  const error = useRouteError()
  const notLoaded = error instanceof PagesNotLoaded
  return (
    <Page
      title={t(section.title)}
      section={section.id}
      close={close}
      offline={notLoaded ? undefined : ''}
    >
      {notLoaded ? (
        <LoadFailed error={error} onRetry={reloadPage} />
      ) : (
        <Broken />
      )}
    </Page>
  )
}
