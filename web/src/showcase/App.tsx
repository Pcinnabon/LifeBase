import { Maximize, Minimize } from 'lucide-react'
import { Button } from '@/components/ui/button'
import * as React from 'react'
import {
  createHashRouter,
  Navigate,
  NavLink,
  Outlet,
  RouterProvider,
  useLocation,
} from 'react-router'
import { useTranslation } from 'react-i18next'
import { cn } from 'cn'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { isSupportedLocale, SUPPORTED_LOCALES } from '@/i18n/locale'
import type { Locale } from '@/api/generated'
import { THEME_MODES, type ThemeMode } from '@/theme/theme'
import { PAGES, SHOWCASE_GROUPS } from './pages'
import {
  PHONE_WIDTH,
  useApplySettings,
  useSettings,
  VIEWS,
  WIDTHS,
  type Settings,
} from './settings'

/** A link to a page that keeps the settings (language, theme, ...). */
function PageLink({
  path,
  children,
  className,
}: {
  path: string
  children: React.ReactNode
  className: string | ((state: { isActive: boolean }) => string)
}) {
  const { search } = useLocation()
  return (
    <NavLink to={{ pathname: `/${path}`, search }} end className={className}>
      {children}
    </NavLink>
  )
}

/** The menu: a column on wide screens, a row of links that scrolls on phones. */
function Menu({ layout }: { layout: 'column' | 'row' }) {
  const { t } = useTranslation('showcase')
  if (layout === 'row') {
    return (
      <nav aria-label={t('nav.label')} className="-mx-4 overflow-x-auto px-4">
        <ul className="flex gap-1.5 pb-1">
          {PAGES.map((page) => (
            <li key={page.key}>
              <PageLink
                path={page.path}
                className={({ isActive }) =>
                  cn(
                    'block rounded-md px-2.5 py-1.5 text-sm whitespace-nowrap',
                    isActive
                      ? 'bg-primary-container font-medium text-on-primary-container'
                      : 'bg-muted text-muted-foreground',
                  )
                }
              >
                {t(`nav.${page.key}`)}
              </PageLink>
            </li>
          ))}
        </ul>
      </nav>
    )
  }
  return (
    <nav aria-label={t('nav.label')} className="flex flex-col gap-5">
      {SHOWCASE_GROUPS.map((group) => (
        <div key={group.key} className="flex flex-col gap-1">
          <p className="px-2.5 text-xs font-medium text-muted-foreground">
            {t(`nav.groups.${group.key}`)}
          </p>
          <ul className="flex flex-col gap-0.5">
            {group.pages.map((page) => (
              <li key={page.key}>
                <PageLink
                  path={page.path}
                  className={({ isActive }) =>
                    cn(
                      'block rounded-md px-2.5 py-1.5 text-sm transition-colors duration-(--duration-fast) hover:bg-muted',
                      isActive &&
                        'bg-primary-container font-medium text-on-primary-container hover:bg-primary-container',
                    )
                  }
                >
                  {t(`nav.${page.key}`)}
                </PageLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  )
}

/** A labelled segmented control of the header. */
function Choice<T extends string>({
  label,
  value,
  options,
  text,
  onChange,
  className,
}: {
  label: string
  value: T
  options: readonly T[]
  text: (option: T) => string
  onChange: (value: T) => void
  className?: string
}) {
  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <span className="text-xs text-muted-foreground">{label}</span>
      <Tabs
        value={value}
        onValueChange={(v) => {
          const option = options.find((o) => o === v)
          if (option !== undefined) onChange(option)
        }}
      >
        <TabsList aria-label={label}>
          {options.map((option) => (
            <TabsTrigger key={option} value={option}>
              {text(option)}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    </div>
  )
}

function currentLocale(language: string): Locale {
  return isSupportedLocale(language) ? language : 'en'
}

function Controls({ settings }: { settings: Settings }) {
  const { t, i18n } = useTranslation('showcase')
  const { set } = settings
  const scale = settings.scale ?? 1
  return (
    <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
      <Choice
        label={t('controls.language')}
        value={settings.lang ?? currentLocale(i18n.language)}
        options={SUPPORTED_LOCALES}
        text={(locale) =>
          t('language.native', { ns: 'translation', lng: locale })
        }
        onChange={(v) => set('lang', v)}
      />
      <Choice<ThemeMode>
        label={t('controls.theme')}
        value={settings.theme}
        options={THEME_MODES}
        text={(mode) => t(`controls.themes.${mode}`)}
        onChange={(v) => set('theme', v)}
      />
      {/* A phone cannot show a desktop: width and view are for wide screens. */}
      <Choice
        className="max-md:hidden"
        label={t('controls.view')}
        value={settings.view}
        options={VIEWS}
        text={(view) => t(`controls.views.${view}`)}
        onChange={(v) => set('view', v)}
      />
      {settings.view === 'single' && (
        <Choice
          className="max-md:hidden"
          label={t('controls.width')}
          value={settings.width}
          options={WIDTHS}
          text={(width) => t(`controls.widths.${width}`)}
          onChange={(v) => set('width', v)}
        />
      )}
      <label className="flex flex-col gap-1">
        <span className="text-xs text-muted-foreground">
          {t('controls.motion')}
        </span>
        <span className="flex h-8 items-center gap-2">
          <input
            type="range"
            min={0.5}
            max={3}
            step={0.1}
            value={scale}
            onChange={(e) => set('scale', e.target.value)}
            className="w-32 accent-on-primary-container"
          />
          <span className="w-8 text-sm font-semibold tabular-nums">
            ×{scale.toFixed(1)}
          </span>
        </span>
      </label>
      <Button
        variant="secondary"
        onClick={() => {
          set('full', '1')
          if (document.fullscreenEnabled)
            void document.documentElement
              .requestFullscreen()
              .catch(() => undefined)
        }}
      >
        <Maximize />
        {t('controls.expand')}
      </Button>
    </div>
  )
}

/** The same page in a frame with its own theme and width. */
function Frame({
  title,
  theme,
  settings,
  width,
}: {
  title: string
  theme: ThemeMode
  settings: Settings
  /** A fixed width (the phone), otherwise the frame takes the rest of the row. */
  width?: number
}) {
  const { pathname } = useLocation()
  const { i18n } = useTranslation()
  const params = new URLSearchParams({
    frame: '1',
    theme,
    lang: settings.lang ?? i18n.language,
  })
  if (settings.scale !== null) {
    params.set('scale', String(settings.scale))
  }
  return (
    <figure
      className={cn(
        'flex min-w-0 flex-col gap-1.5',
        width ? 'shrink-0' : 'flex-1',
      )}
      style={width ? { width } : undefined}
    >
      <figcaption className="text-xs text-muted-foreground">{title}</figcaption>
      {/* oxlint-disable-next-line react/iframe-missing-sandbox -- this same page in a frame: it needs its scripts */}
      <iframe
        title={title}
        src={`${window.location.pathname}#${pathname}?${params.toString()}`}
        className="h-[80svh] w-full rounded-xl border border-border bg-background"
      />
    </figure>
  )
}

function Content({ settings }: { settings: Settings }) {
  const journey = [
    '/navigation',
    '/welcome',
    '/onboarding',
    '/today',
    '/profile',
  ].includes(useLocation().pathname)
  const wideJourney = ['/today', '/profile'].includes(useLocation().pathname)
  const { t } = useTranslation('showcase')
  // Side by side: a phone and a desktop in the chosen theme.
  if (settings.view === 'side') {
    return (
      <div
        className={cn(
          'flex gap-4',
          journey && 'overflow-x-auto',
          wideJourney
            ? '[&>figure:last-child]:min-w-[1100px]'
            : journey && '[&>figure:last-child]:min-w-[740px]',
        )}
      >
        <Frame
          title={t('controls.widths.phone')}
          theme={settings.theme}
          settings={settings}
          width={PHONE_WIDTH}
        />
        <Frame
          title={t('controls.widths.desktop')}
          theme={settings.theme}
          settings={settings}
        />
      </div>
    )
  }
  return (
    <div className="flex">
      <Frame
        title={t('controls.widths.phone')}
        theme={settings.theme}
        settings={settings}
        width={PHONE_WIDTH}
      />
    </div>
  )
}

function Shell() {
  const { t } = useTranslation('showcase')
  const settings = useSettings()
  useApplySettings(settings)
  const { full, set } = settings
  const journey = [
    '/navigation',
    '/welcome',
    '/onboarding',
    '/today',
    '/profile',
  ].includes(useLocation().pathname)
  React.useEffect(() => {
    if (!full) return undefined
    const changed = () => {
      if (!document.fullscreenElement) set('full', '0')
    }
    const escape = (event: KeyboardEvent) => {
      if (
        event.key === 'Escape' &&
        !event.defaultPrevented &&
        !document.fullscreenElement
      )
        set('full', '0')
    }
    document.addEventListener('fullscreenchange', changed)
    window.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('fullscreenchange', changed)
      window.removeEventListener('keydown', escape)
    }
  }, [full, set])

  if (settings.frame) {
    return (
      <main className="min-h-svh bg-background p-4 text-foreground sm:p-6">
        <Outlet />
      </main>
    )
  }

  return (
    <div className="flex min-h-svh bg-background text-foreground">
      {full && (
        <Button
          className="fixed right-[calc(0.5rem+env(safe-area-inset-right))] top-[calc(0.5rem+env(safe-area-inset-top))] z-30 size-10 bg-background/90"
          variant="secondary"
          aria-label={t('controls.collapse')}
          title={t('controls.collapse')}
          onClick={() => {
            set('full', '0')
            if (document.fullscreenElement) void document.exitFullscreen()
          }}
        >
          <Minimize />
        </Button>
      )}
      {!full && (
        <aside className="sticky top-0 hidden h-svh w-60 shrink-0 flex-col gap-6 overflow-y-auto border-r border-border p-4 md:flex">
          <p className="px-2.5 font-heading text-base font-bold">
            {t('title')}
          </p>
          <Menu layout="column" />
        </aside>
      )}
      <div
        className={cn(
          'flex min-w-0 flex-1 flex-col',
          !full && 'gap-6 p-4 md:p-8',
          full && !journey && 'p-4 pt-14',
        )}
      >
        {!full && (
          <>
            <p className="font-heading text-base font-bold md:hidden">
              {t('title')}
            </p>
            <Controls settings={settings} />
            <div className="md:hidden">
              <Menu layout="row" />
            </div>
          </>
        )}
        <main className="min-w-0">
          {full ||
          (settings.view === 'single' && settings.width === 'desktop') ? (
            <Outlet />
          ) : (
            <>
              <div className="max-md:hidden">
                <Content settings={settings} />
              </div>
              {/* A phone always shows the page itself. */}
              <div className="md:hidden">
                <Outlet />
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  )
}

const router = createHashRouter([
  {
    element: <Shell />,
    children: [
      ...PAGES.map(({ path, Component }) =>
        path === '' ? { index: true, Component } : { path, Component },
      ),
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])

export function ShowcaseApp() {
  return <RouterProvider router={router} />
}
