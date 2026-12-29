import { Plus, Search, Settings2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import { Button } from '@/components/ui/button'
import { FloatingAction } from '@/layout/BarAction'
import { useCloseTarget } from '@/layout/closeTarget'
import { openedFrom, openerOf } from '@/layout/goBack'
import { Page } from '@/layout/Page'
import { useOnline } from '@/pwa/online'
import { HOME, SEARCH, SETTINGS } from './addresses'
import { HomeMenu, type MenuPlace } from './HomeMenu'
import { LabelView, NEW_LABEL } from './LabelView'
import { useView } from './useView'
import { useWide } from './useWide'

/** Two columns: the first page and a list. */
const WIDE = 'max-w-260 md:px-8'
/** Room for the floating button at the end. */
const WITH_BUTTON = 'pb-24'

/** The search and the settings, at the end of the bar of the first page. */
function HomeTools({ searching = false }: { searching?: boolean }) {
  const { t } = useTranslation('personal')
  const state = openedFrom(useLocation())
  return (
    <>
      {searching ? null : (
        <Button asChild variant="ghost" size="icon">
          <Link to={SEARCH} state={state} aria-label={t('search.label')}>
            <Search />
          </Link>
        </Button>
      )}
      <Button asChild variant="ghost" size="icon">
        <Link to={SETTINGS} state={state} aria-label={t('settings.title')}>
          <Settings2 />
        </Link>
      </Button>
    </>
  )
}

interface Add {
  /** On a computer; a phone has a short word. */
  label: string
  to: string
}

/** The first page of the section on a phone; on a computer it is a column of every list. */
export function FirstPage({
  add,
  children,
}: {
  add?: Add
  children: ReactNode
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('personal')
  const online = useOnline()
  const location = useLocation()
  const close = useCloseTarget()
  return (
    <Page
      title={t('sections.personal.title')}
      section="personal"
      close={close}
      offline={s('offline')}
      tools={<HomeTools />}
      className={add ? WITH_BUTTON : undefined}
    >
      {children}
      {add && online ? (
        <FloatingAction
          icon={Plus}
          label={s('add.short')}
          to={add.to}
          state={openedFrom(location)}
        />
      ) : null}
    </Page>
  )
}

/**
 * A list of the section: a page of its own on a phone, the right column on a computer.
 * `add` is a new errand that belongs to this list.
 */
export function ListPage({
  title,
  place,
  tools,
  search,
  add,
  children,
}: {
  title: string
  /** Which row of the first page has led here. */
  place?: MenuPlace
  tools?: ReactNode
  search?: ReactNode
  add?: Add
  children: ReactNode
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('personal')
  const online = useOnline()
  const wide = useWide()
  const location = useLocation()
  const close = useCloseTarget()
  const { view } = useView()
  const state = openedFrom(location)
  // The first page is on the screen here, and so is its "New label".
  if (wide && view === NEW_LABEL) return <LabelView />
  if (!wide) {
    return (
      <Page
        title={title}
        section="personal"
        back={openerOf(location, HOME)}
        offline={s('offline')}
        search={search}
        tools={tools}
        className={add ? WITH_BUTTON : undefined}
      >
        {children}
        {add && online ? (
          <FloatingAction
            icon={Plus}
            label={s('add.short')}
            to={add.to}
            state={state}
          />
        ) : null}
      </Page>
    )
  }
  return (
    <Page
      title={t('sections.personal.title')}
      section="personal"
      close={close}
      offline={s('offline')}
      search={search}
      tools={<HomeTools searching={!!search} />}
      className={WIDE}
    >
      <div className="grid grid-cols-[minmax(0,0.62fr)_minmax(0,1fr)] items-start gap-6">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
          <HomeMenu place={place} />
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
          <div className="flex min-h-11 items-center justify-between gap-3 px-7">
            <h2 className="font-heading text-2xl/7 font-bold break-words">
              {title}
            </h2>
            {tools}
          </div>
          {children}
          {add && online ? (
            <Button asChild>
              <Link to={add.to} state={state}>
                <Plus />
                {add.label}
              </Link>
            </Button>
          ) : null}
        </div>
      </div>
    </Page>
  )
}

/** A page one level down. Its arrow leads to the page it was opened from. */
export function InnerPage({
  title,
  back,
  tools,
  children,
}: {
  title: string
  /** Where it belongs, when it was opened by its address. */
  back: string
  tools?: ReactNode
  children: ReactNode
}) {
  const { t } = useTranslation('personal')
  return (
    <Page
      title={title}
      section="personal"
      back={openerOf(useLocation(), back)}
      offline={t('offline')}
      tools={tools}
    >
      {children}
    </Page>
  )
}
