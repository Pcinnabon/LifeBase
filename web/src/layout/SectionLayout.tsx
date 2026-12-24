import { useTranslation } from 'react-i18next'
import { Outlet, useLocation } from 'react-router'
import { useListWatchlists } from '@/api/generated'
import { Tone } from '@/components/Tone'
import { WATCHLISTS_PAGE } from '@/watchlist/limits'
import { RefusedChanges } from '@/workouts/RefusedChanges'
import { useCloseTarget } from './closeTarget'
import { isFullScreen, sectionAt } from './navigation'
import { NetworkStrip } from './NetworkStrip'
import { Page } from './Page'

/**
 * The frame of the Watchlists and Workouts pages that still have their old content: the
 * new top bar with the section's name. A page that is rebuilt (steps 11.4 and 11.5)
 * draws its own bar with Page and moves out of here.
 */
export function SectionLayout() {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const close = useCloseTarget()
  const section = sectionAt(pathname)
  // A single list opens directly, so Back would redirect to the same page.
  const lists = useListWatchlists(WATCHLISTS_PAGE, {
    query: { enabled: false },
  })
  if (!section) return <Outlet />
  const onlyList = section.id === 'watchlist' && lists.data?.total === 1
  const offline =
    section.id === 'workouts' ? t('network.workoutsLater') : undefined

  // The ticks of a refused workout vanish from these pages, so the reason stands here too.
  const refused = section.id === 'workouts' ? <RefusedChanges /> : null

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
          {refused ? <div className="mb-4 empty:hidden">{refused}</div> : null}
          <Outlet />
        </main>
      </Tone>
    )
  }
  return (
    <Page
      title={t(section.title)}
      section={section.id}
      back={pathname === section.path || onlyList ? undefined : section.path}
      close={close}
      heading={false}
      offline={offline}
      className={
        pathname === '/watchlist'
          ? 'flex max-w-none flex-col gap-0 p-0 md:p-0'
          : 'block max-w-6xl px-3 py-5 md:px-6 md:py-5'
      }
    >
      {refused ? <div className="mb-4 empty:hidden">{refused}</div> : null}
      <Outlet />
    </Page>
  )
}
