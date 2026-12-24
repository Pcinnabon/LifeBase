import { useProfilePanel, scenarios, type ProfileMode } from './ProfilePanel'
import { useTodayWorkouts } from './TodayWorkouts'
import { useTodayWatchlist } from './TodayWatchlist'
import { showcaseAvatar } from '../avatars'
import { DefaultAvatar } from '@/api/generated'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ArrowLeft,
  X,
  ChevronRight,
  Clapperboard,
  Dumbbell,
  HeartPulse,
  House,
  LayoutGrid,
  Monitor,
  Moon,
  Sun,
  Ellipsis,
  Pin,
  Plus,
  RotateCcw,
  Check,
  CircleAlert,
} from 'lucide-react'
import { Logo } from '@/components/Logo'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { PopcornIllustration } from '@/illustrations/Popcorn'
import { THEME_MODES } from '@/theme/theme'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from '@/components/ui/dropdown-menu'
import { useSettings } from '../settings'

const icons = {
  workouts: Dumbbell,
  watchlist: Clapperboard,
  health: HeartPulse,
}
export type Section = keyof typeof icons
const sections: Section[] = ['workouts', 'watchlist', 'health']
const headings: Screen[] = ['home', 'catalog', 'profile', ...sections]
const defaults = sections.slice(0, 2)
type Screen = 'catalog' | 'home' | 'profile' | Section
const modes = ['normal', 'first', 'loading', 'error'] as const
const dayModes = [...modes, 'newbie', 'films', 'finished'] as const
type Mode = (typeof dayModes)[number]
const codes = {
  catalog: 'C1',
  home: 'H1',
  profile: 'P1',
  workouts: 'T1',
  watchlist: 'W1',
  health: 'Z1',
}
const actions = {
  watchlist: 'create',
  workouts: 'program',
  health: 'weigh',
} as const

export function ProfileJourney() {
  const [scenario, choose] = useState<ProfileMode>('normal')
  const [round, restart] = useState(0)
  const { full } = useSettings()
  const { t } = useTranslation('showcase')
  return (
    <div className={full ? '' : 'space-y-3'}>
      {!full && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <label>
            {t('journey.demo')}{' '}
            <select
              className="rounded-md border bg-background p-2"
              value={scenario}
              onChange={(e) =>
                choose(
                  scenarios.find((value) => value === e.target.value) ??
                    'normal',
                )
              }
            >
              {scenarios.map((value) => (
                <option key={value} value={value}>
                  {t(`member.${value}`)}
                </option>
              ))}
            </select>
          </label>
          <Button
            variant="ghost"
            aria-label={t('journey.reset')}
            onClick={() => restart(round + 1)}
          >
            <RotateCcw />
          </Button>
        </div>
      )}
      <JourneyPage key={scenario + round} profileMode={scenario} />
    </div>
  )
}
export function JourneyPage({
  profileMode,
  today = false,
  initial,
  display,
  nickname,
  again,
}: {
  profileMode?: ProfileMode
  today?: boolean
  initial?: Section[]
  display?: string
  nickname?: string
  again?: () => void
} = {}) {
  const { t, i18n } = useTranslation('showcase')
  const { theme, set, full } = useSettings()
  const ThemeIcon = { system: Monitor, light: Sun, dark: Moon }[theme]
  const [avatar] = useState(() => {
    if (!initial) return null
    const pictures = Object.values(DefaultAvatar)
    return pictures[Math.floor(Math.random() * pictures.length)]
  })
  const [mode, change] = useState<Mode>('normal')
  const [stack, move] = useState<Screen[]>(
    profileMode ? ['home', 'profile'] : [initial || today ? 'home' : 'catalog'],
  )
  const screen = stack.at(-1) ?? 'catalog'
  const [active, enable] = useState(initial ?? defaults)
  const [seen, complete] = useState<Section[]>(initial ? [] : defaults)
  const [pins, pin] = useState<Section[]>([])
  const [visits, count] = useState({ watchlist: 0, workouts: 0, health: 0 })
  const [menu, select] = useState<Section | null>(null)
  const [confirm, ask] = useState(false)
  const [numbers, label] = useState(true)
  const num = (id: string) =>
    numbers && !full ? (
      <span
        aria-hidden="true"
        className="text-xs font-medium tabular-nums opacity-80"
      >
        {id}
      </span>
    ) : null
  const name = (id: Screen) =>
    id !== 'home' && id !== 'catalog' && id !== 'profile'
      ? t(`tones.${id}`)
      : t(`journey.${id}`)
  const current = sections.find((id) => id === screen)
  const setup = current && !seen.includes(current)
  const [trail, navigate] = useState<string[]>([])
  const scroll = useRef(0)
  const content = useRef<HTMLDivElement>(null)
  const inProfile = screen === 'profile'
  const member = useProfilePanel(
    profileMode ?? 'normal',
    {
      name: display ?? t('setup.guest'),
      nick: nickname ?? 'alex_42',
      avatar: avatar
        ? showcaseAvatar(avatar)
        : profileMode
          ? showcaseAvatar(DefaultAvatar.avatar_08)
          : '',
    },
    trail,
    navigate,
    () => go('catalog'),
    num,
  )
  const showBack = current ? trail.length > 0 : stack.length > 1
  const sorted = [...active].sort(
    (a, b) =>
      Number(pins.includes(b)) - Number(pins.includes(a)) ||
      visits[b] - visits[a],
  )
  const [usage, setUsage] = useState<Record<string, number>>({})
  function used(id: string) {
    setUsage((previous) => ({ ...previous, [id]: (previous[id] ?? 0) + 1 }))
  }
  const work = useTodayWorkouts(
    trail,
    (...path) => {
      if (path[0] === 'practice') used('practice')
      go('workouts')
      navigate(path)
    },
    back,
    () => used('weight'),
    num,
  )
  const watch = useTodayWatchlist(
    mode === 'films',
    trail,
    (...path) => {
      if (path.length === 1 && path[0]) used(path[0])
      go('watchlist')
      navigate(path)
    },
    num,
  )
  const [returning, returnLater] = useState(false)
  const firstVisit = !!initial || mode === 'newbie'
  const tasks =
    firstVisit && !returning ? active.filter((id) => !seen.includes(id)) : []
  const demo = !firstVisit && mode !== 'first' && mode !== 'finished'
  const hasWatch = demo && active.includes('watchlist')
  const hasWork = demo && active.includes('workouts')
  // The workout is the demo's lead until cross-section priority is decided.
  const primary = hasWork && work.primary
  const hero =
    screen === 'home' && mode !== 'loading' && mode !== 'error' && primary
  const toolbar = useRef<HTMLElement>(null)
  function syncHeader(node: HTMLDivElement) {
    const task = node.querySelector<HTMLElement>('[data-tile="primary"]')
    const expanded = !!task && node.scrollTop < task.offsetHeight - 0.5
    toolbar.current?.toggleAttribute('data-expanded', expanded)
    if (task) task.inert = !expanded
  }
  const tiles = [
    { id: 'now', content: hasWatch && watch.card },
    { id: 'practice', content: hasWork && work.routine },
    { id: 'weight', content: hasWork && work.weighIn },
    { id: 'unrated', content: hasWatch && watch.summary },
    { id: 'club', content: hasWatch && watch.invite },
  ]
    .filter((item) => item.content)
    .sort((a, b) => (usage[b.id] ?? 0) - (usage[a.id] ?? 0))
    .slice(0, primary ? 2 : 3)
  function reset(next: Mode) {
    setUsage({})
    watch.reset()
    work.reset()
    returnLater(false)
    navigate([])
    scroll.current = 0
    change(next)
    move([today || next === 'first' ? 'home' : 'catalog'])
    enable(next === 'first' ? [] : defaults)
    complete(next === 'first' || next === 'newbie' ? [] : defaults)
    pin([])
    count({ watchlist: 0, workouts: 0, health: 0 })
    select(null)
    ask(false)
  }
  function go(id: Screen) {
    if (id === screen) return
    if (screen === 'home') scroll.current = content.current?.scrollTop ?? 0
    navigate([])
    const section = sections.find((s) => s === id)
    if (section) {
      if (!active.includes(section)) enable([...active, section])
      count({ ...visits, [section]: visits[section] + 1 })
      move([...stack, section])
      return
    }
    const previous = stack.indexOf(id)
    move(previous < 0 ? [...stack, id] : stack.slice(0, previous + 1))
  }
  function back() {
    navigate([])
    if (current && setup) complete([...seen, current])
    move(stack.length > 1 ? stack.slice(0, -1) : ['catalog'])
  }
  // Profile is reached through the avatar, so keep the tab underneath it active.
  const tabScreen = screen === 'profile' ? stack.at(-2) : screen
  const activeTab = tabScreen === 'home' ? 'home' : 'catalog'
  function link(id: Exclude<Screen, 'profile'>, mobile = false) {
    const Icon =
      id === 'home' ? House : id === 'catalog' ? LayoutGrid : icons[id]
    const selected = (mobile ? activeTab : screen) === id
    return (
      <button
        key={id}
        type="button"
        aria-current={
          selected ? (screen === id ? 'page' : 'location') : undefined
        }
        onClick={() => go(id)}
        className={`relative flex min-h-12 flex-1 flex-col items-center justify-center @2xl:justify-start gap-1 rounded-md p-2 text-sm font-medium transition-colors duration-(--duration-base) ease-standard aria-[current]:text-on-tone-container @2xl:flex-none @2xl:flex-row @2xl:gap-3 ${mobile ? '' : 'hover:bg-muted aria-[current]:bg-tone-container'}`}
      >
        <span
          data-section={id in icons ? id : undefined}
          className={
            id in icons ? 'rounded-md bg-tone p-1 text-on-tone' : 'p-1'
          }
        >
          <Icon size={20} />
        </span>
        <span className="sr-only @2xl:not-sr-only">
          {num(id === 'home' ? 'N2' : id === 'catalog' ? 'N3' : codes[id])}{' '}
          {name(id)}
        </span>
        {pins.some((p) => p === id) && <Pin size={14} />}
      </button>
    )
  }
  const switcher = () => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          aria-label={
            t('journey.theme') + ' · ' + t(`controls.themes.${theme}`)
          }
        >
          {num('N4')}
          <ThemeIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup
          value={theme}
          onValueChange={(value) => set('theme', value)}
        >
          {THEME_MODES.map((choice) => (
            <DropdownMenuRadioItem key={choice} value={choice}>
              {t(`controls.themes.${choice}`)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
  function cards(group: Section[], enabled: boolean) {
    if (!group.length) return null
    return (
      <section className="space-y-2">
        <h2 className="mt-5 text-sm font-semibold text-muted-foreground">
          {t(enabled ? 'journey.active' : 'journey.more')}
        </h2>
        {group.map((id) => {
          const Icon = icons[id]
          return (
            <div
              key={id}
              data-section={id}
              className="flex items-center rounded-lg border bg-card p-2 text-card-foreground transition-colors hover:border-tone"
            >
              <button
                type="button"
                onClick={() => go(id)}
                className="flex min-w-0 flex-1 flex-wrap items-center gap-3 p-2 text-left"
              >
                <span className="rounded-md bg-tone p-3 text-on-tone">
                  <Icon size={24} />
                </span>
                <span className="flex min-w-32 flex-1 flex-col gap-1">
                  <span className="flex items-center gap-2">
                    {num('C1.' + (sections.indexOf(id) + 1))}
                    {pins.includes(id) && <Pin size={14} />}
                  </span>
                  <strong className="font-heading text-sm">{name(id)}</strong>
                  <span className="text-sm text-muted-foreground">
                    {t(`journey.${id}`)}
                  </span>
                </span>
                {enabled ? (
                  <ChevronRight size={18} />
                ) : (
                  <span className="flex items-center gap-1 rounded-md bg-tone-container px-3 py-2 text-sm font-medium text-on-tone-container">
                    <Plus size={16} />
                    {t('journey.enable')}
                  </span>
                )}
              </button>
              {enabled && (
                <Button
                  variant="ghost"
                  className="size-11"
                  aria-label={t('journey.options') + ' · ' + name(id)}
                  onClick={() => {
                    ask(false)
                    select(id)
                  }}
                >
                  <Ellipsis />
                </Button>
              )}
            </div>
          )
        })}
      </section>
    )
  }
  if (member.gate)
    return (
      <>
        {member.gate}
        {member.dialog}
      </>
    )
  const Icon = current ? icons[current] : active.length ? Check : LayoutGrid
  const bar = (
    <header
      ref={toolbar}
      data-section={hero ? 'workouts' : undefined}
      className="demo-toolbar group/header shrink-0 sticky top-0 z-10 bg-card"
    >
      <div
        style={full ? { paddingRight: '3.5rem' } : undefined}
        className="relative flex h-16 items-center gap-2 pl-5 pr-3"
      >
        <Button
          variant="ghost"
          aria-label={t('journey.back')}
          onClick={() =>
            current || (inProfile && member.selected)
              ? navigate(trail.slice(0, -1))
              : back()
          }
          aria-hidden={!showBack}
          inert={!showBack}
          className={`absolute left-2 transition-opacity duration-(--duration-base) ease-standard ${showBack ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
        >
          {num('N5')}
          <ArrowLeft />
        </Button>
        <div
          className={`mr-auto min-w-0 flex-1 transition-[padding] duration-(--duration-base) ease-standard ${showBack ? (numbers && !full ? 'pl-16' : 'pl-8') : 'pl-0'}`}
        >
          <div className="flex items-center gap-1">
            {num(
              (inProfile ? member.code : codes[screen]) + (setup ? '.0' : ''),
            )}
            <h1 className="relative min-w-0 flex-1 font-heading text-lg font-bold">
              {headings.map((id) => (
                <span
                  key={id}
                  aria-hidden={id !== screen}
                  className={`block ${id === 'profile' && member.selected ? 'text-base leading-tight break-words' : 'truncate'} transition-opacity duration-(--duration-base) ease-standard ${id === screen ? 'opacity-100' : 'absolute inset-0 opacity-0 pointer-events-none'}`}
                >
                  {id === 'home'
                    ? t('journey.today')
                    : id === 'profile'
                      ? member.title
                      : name(id)}
                </span>
              ))}
            </h1>
          </div>
          {screen === 'home' && (
            <p className="text-sm text-muted-foreground first-letter:uppercase group-data-expanded/header:text-on-tone">
              {new Intl.DateTimeFormat(i18n.language, {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
              }).format(new Date(2025, 11, 17))}
            </p>
          )}
        </div>
        {!setup && <div className="hidden @2xl:block">{switcher()}</div>}
        {current ? (
          <Button
            variant="ghost"
            className="h-10 min-w-10"
            aria-label={t('journey.closeSection')}
            onClick={back}
          >
            {num('N6')}
            <X className="size-5" />
          </Button>
        ) : inProfile ? null : (
          <>
            {num('N1')}
            <button
              type="button"
              className="grid size-10 place-items-center rounded-full bg-tone-container font-heading text-sm font-bold text-on-tone-container"
              aria-label={name('profile')}
              onClick={() => go('profile')}
            >
              {member.person.avatar ? (
                <img
                  className="size-10 rounded-full"
                  src={member.person.avatar}
                  alt=""
                />
              ) : member.person.name === t('setup.guest') ? (
                'AM'
              ) : (
                member.person.name.slice(0, 2).toUpperCase()
              )}
            </button>
          </>
        )}
      </div>
    </header>
  )

  return (
    <div className={full ? '@container' : '@container space-y-3'}>
      {member.dialog}
      {profileMode ? (
        !full && (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={numbers}
              onChange={(e) => label(e.target.checked)}
            />
            {t('journey.numbers')}
          </label>
        )
      ) : again && !full ? (
        <Button variant="secondary" onClick={again}>
          {t('setup.reset')}
        </Button>
      ) : (
        !full && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <label>
              {t('journey.demo')}{' '}
              <select
                className="rounded-md border bg-background p-2"
                value={mode}
                onChange={(e) =>
                  reset(dayModes.find((m) => m === e.target.value) ?? 'normal')
                }
              >
                {(today ? dayModes : modes).map((m) => (
                  <option key={m} value={m}>
                    {m === 'films' ||
                    m === 'finished' ||
                    m === 'newbie' ||
                    (m === 'normal' && today)
                      ? t(`day.${m}`)
                      : t(`journey.${m}`)}
                  </option>
                ))}
              </select>
            </label>
            <Button
              variant="ghost"
              onClick={() => reset(mode)}
              aria-label={t('journey.reset')}
            >
              <RotateCcw />
            </Button>
            <label className="ml-auto">
              <input
                type="checkbox"
                checked={numbers}
                onChange={(e) => label(e.target.checked)}
              />{' '}
              {t('journey.numbers')}
            </label>
          </div>
        )
      )}
      {firstVisit &&
        !returning &&
        !full &&
        screen === 'home' &&
        tasks.length > 0 && (
          <Button variant="secondary" onClick={() => returnLater(true)}>
            {t('day.again')}
          </Button>
        )}
      <div
        className={
          full
            ? 'flex h-[calc(100dvh-env(safe-area-inset-top))] overflow-hidden bg-muted/30'
            : (hero ? 'h-[80dvh] ' : '') +
              'flex min-h-[32rem] overflow-hidden rounded-lg border bg-muted/30'
        }
      >
        {!setup && (
          <nav className="hidden w-48 shrink-0 flex-col gap-1 border-r bg-card p-3 @2xl:flex">
            <div className="mb-4 flex items-center gap-2 p-2 font-heading font-bold">
              <Logo size={32} />
              LifeBase
            </div>
            {link('home')}
            {sorted.map((id) => link(id))}
            {link('catalog')}
          </nav>
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          {!hero && bar}
          <div
            key={screen + mode + trail.join('/')}
            ref={(node) => {
              content.current = node
              if (node) {
                if (screen === 'home') node.scrollTop = scroll.current
                syncHeader(node)
              }
            }}
            onScroll={(event) => {
              if (screen === 'home') {
                scroll.current = event.currentTarget.scrollTop
                syncHeader(event.currentTarget)
              }
            }}
            className={`demo-screen-in ${hero ? 'snap-y snap-mandatory scroll-pt-16' : ''} [overflow-anchor:none] overflow-y-auto mx-auto w-full ${hero || (current === 'watchlist' && hasWatch && !trail.length) ? '' : (screen === 'home' || inProfile ? 'max-w-6xl' : 'max-w-2xl') + ' px-3 @2xl:px-6'} flex-1 ${screen === 'catalog' || screen === 'profile' ? 'pb-6' : 'flex flex-col'}`}
          >
            {hero && bar}
            {hero && (
              <div
                data-tile="primary"
                data-section="workouts"
                className="snap-start shrink-0 bg-card"
              >
                {hero}
              </div>
            )}
            {(screen === 'catalog' || screen === 'home') &&
            mode === 'loading' ? (
              <div role="status" className="space-y-3 pt-6">
                {t('journey.loading')}
                {sections.map((id) => (
                  <div key={id} className="h-24 rounded-lg bg-muted" />
                ))}
              </div>
            ) : (screen === 'catalog' || screen === 'home') &&
              mode === 'error' ? (
              <div
                role="alert"
                className="flex flex-col items-center gap-4 py-16"
              >
                <CircleAlert />
                {screen === 'home' ? t('day.failed') : t('journey.failed')}
                <Button onClick={() => change('normal')}>
                  {num(screen === 'home' ? 'H1.0' : 'C1.4')}
                  {t('journey.retry')}
                </Button>
              </div>
            ) : screen === 'catalog' ? (
              <>
                {cards(sorted, true)}
                {cards(
                  sections.filter((id) => !active.includes(id)),
                  false,
                )}
                <p className="mt-4 text-sm text-muted-foreground">
                  {t('journey.hint')}
                </p>
              </>
            ) : inProfile ? (
              member.panel
            ) : current === 'watchlist' && hasWatch ? (
              watch.detail
            ) : current === 'workouts' && hasWork ? (
              work.detail
            ) : screen === 'home' && tasks.length ? (
              <div className="grid gap-3 py-6">
                {tasks.map((id, index) => {
                  const Symbol = icons[id]
                  return (
                    <button
                      key={id}
                      data-section={id}
                      className="flex items-center gap-3 rounded-lg border bg-card p-4 text-left font-medium"
                      onClick={() => go(id)}
                    >
                      <span className="rounded-md bg-tone-container p-3 text-on-tone-container">
                        <Symbol />
                      </span>
                      <span className="flex-1">
                        {num('H1.0.' + (index + 1))}{' '}
                        {id === 'watchlist'
                          ? t('journey.create')
                          : t('day.setup', { section: name(id) })}
                      </span>
                      <ChevronRight />
                    </button>
                  )
                })}
                <p className="text-sm text-muted-foreground">
                  {t('day.todayOnly')}
                </p>
              </div>
            ) : screen === 'home' && (hasWatch || hasWork) ? (
              <>
                <div
                  className={
                    (hero
                      ? 'mx-auto w-full max-w-6xl shrink-0 px-3 @2xl:px-6 ' +
                        'snap-start min-h-[calc(100%_-_4rem)] '
                      : '') +
                    (hasWatch
                      ? 'grid content-start items-start gap-5 py-5 @5xl:grid-cols-[minmax(0,1.8fr)_minmax(16rem,1fr)]'
                      : 'mx-auto w-full max-w-2xl py-5')
                  }
                >
                  <div
                    className={`grid min-w-0 gap-3 @5xl:sticky ${hero ? '@5xl:top-21' : '@5xl:top-5'}`}
                  >
                    {tiles.map(({ id, content: tile }) => (
                      <div key={id} data-tile={id} className="grid">
                        {tile}
                      </div>
                    ))}
                    {!primary && !tiles.length && <h2>{t('journey.done')}</h2>}
                  </div>
                  {hasWatch && watch.feed}
                </div>
              </>
            ) : (
              <div
                data-section={current}
                className="my-auto flex shrink-0 flex-col items-center gap-4 py-6 text-center"
              >
                {current === 'watchlist' ? (
                  <PopcornIllustration className="h-36 w-full" />
                ) : (
                  <span className="rounded-lg bg-tone-container p-6 text-on-tone-container">
                    <Icon size={48} />
                  </span>
                )}
                {current ? (
                  <>
                    <h2 className="font-heading font-bold">
                      {setup ? t('journey.setup') : t(`journey.${current}`)}
                    </h2>
                    <p className="text-sm text-muted-foreground">
                      {t('journey.preview')}
                    </p>
                    {setup ? (
                      <>
                        <Button onClick={() => complete([...seen, current])}>
                          {num('S1')}
                          {t(`journey.${actions[current]}`)}
                        </Button>
                        <Button
                          variant="ghost"
                          onClick={() => complete([...seen, current])}
                        >
                          {num('S2')}
                          {t('journey.skip')}
                        </Button>
                      </>
                    ) : null}
                  </>
                ) : active.length ? (
                  <h2 className="font-heading font-bold">
                    {t('journey.done')}
                  </h2>
                ) : (
                  <>
                    <h2 className="font-heading font-bold">
                      {t('journey.empty')}
                    </h2>
                    <p>{t('journey.emptyText')}</p>
                    <Button onClick={() => go('catalog')}>
                      {num('H1.0')}
                      {t('journey.choose')}
                    </Button>
                  </>
                )}
              </div>
            )}
          </div>
          {!current && !(inProfile && member.selected) && (
            <nav className="border-t bg-card px-2 pt-1 pb-[calc(0.25rem+var(--demo-bottom))] @2xl:hidden">
              <div className="relative flex gap-2">
                <span
                  aria-hidden="true"
                  data-slot="navigation-indicator"
                  className={`pointer-events-none absolute inset-y-0 left-0 w-[calc(50%-0.25rem)] rounded-md bg-tone-container transition-transform duration-(--duration-base) ease-standard ${activeTab === 'catalog' ? 'translate-x-[calc(100%+0.5rem)]' : 'translate-x-0'}`}
                />
                {link('home', true)}
                {link('catalog', true)}
              </div>
            </nav>
          )}
        </div>
      </div>
      {!full && (
        <p className="text-sm text-muted-foreground">
          {t('journey.guide')} · {t('journey.demoOnly')}
        </p>
      )}
      <Dialog
        open={menu !== null}
        onOpenChange={(open) => {
          if (!open) select(null)
        }}
      >
        {menu && (
          <DialogContent>
            <DialogTitle>
              {num(confirm ? 'C3' : 'C2')}{' '}
              {confirm
                ? t('journey.confirm', { name: name(menu) })
                : name(menu)}
            </DialogTitle>
            <DialogDescription>
              {t(confirm ? 'journey.safe' : 'journey.hint')}
            </DialogDescription>
            {confirm ? (
              <Button
                variant="destructive"
                onClick={() => {
                  enable(active.filter((id) => id !== menu))
                  pin(pins.filter((id) => id !== menu))
                  move(stack.filter((id) => id !== menu))
                  select(null)
                }}
              >
                {num(confirm ? 'C3.1' : 'C2.2')}
                {t('journey.disable')}
              </Button>
            ) : (
              <>
                <Button
                  onClick={() => {
                    pin(
                      pins.includes(menu)
                        ? pins.filter((id) => id !== menu)
                        : [...pins, menu],
                    )
                    select(null)
                  }}
                >
                  <Pin />
                  {num('C2.1')}
                  {t(pins.includes(menu) ? 'journey.unpin' : 'journey.pin')}
                </Button>
                <Button variant="secondary" onClick={() => ask(true)}>
                  {num(confirm ? 'C3.1' : 'C2.2')}
                  {t('journey.disable')}
                </Button>
              </>
            )}
            <Button
              variant="ghost"
              onClick={() => (confirm ? ask(false) : select(null))}
            >
              {num(confirm ? 'C3.2' : 'C2.3')}
              {t('journey.cancel')}
            </Button>
          </DialogContent>
        )}
      </Dialog>
    </div>
  )
}
