import { useTranslation } from 'react-i18next'
import { Outlet, useLocation } from 'react-router'
import { Tone } from '@/components/Tone'
import { RefusedChanges } from '@/workouts/RefusedChanges'
import { useCloseTarget } from './closeTarget'
import { isFullScreen, sectionAt } from './navigation'
import { NetworkStrip } from './NetworkStrip'
import { Page } from './Page'

/**
 * The frame of the Workouts pages that still have their old content: the new top bar with
 * the section's name. A page that is rebuilt (step 11.5) draws its own bar with Page and
 * moves out of here.
 */
export function SectionLayout() {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const close = useCloseTarget()
  const section = sectionAt(pathname)
  if (!section) return <Outlet />
  const offline = t('network.workoutsLater')

  // The ticks of a refused workout vanish from these pages, so the reason stands here too.
  const refused = (
    <div className="mb-4 empty:hidden">
      <RefusedChanges />
    </div>
  )

  if (isFullScreen(pathname)) {
    return (
      <Tone section={section.id}>
        <main
          data-section={section.id}
          className="mx-auto w-full max-w-6xl flex-1 px-3 pt-[calc(1.25rem+env(safe-area-inset-top))] pb-5 md:px-6"
        >
          <NetworkStrip
            detail={offline}
            className="mb-4 rounded-xl bg-card pt-3"
          />
          {refused}
          <Outlet />
        </main>
      </Tone>
    )
  }
  return (
    <Page
      title={t(section.title)}
      section={section.id}
      back={pathname === section.path ? undefined : section.path}
      close={close}
      heading={false}
      offline={offline}
      className="block max-w-6xl px-3 py-5 md:px-6 md:py-5"
    >
      {refused}
      <Outlet />
    </Page>
  )
}
