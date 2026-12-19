import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Camera,
  ChevronRight,
  Info,
  LayoutGrid,
  LogOut,
  Settings2,
  ShieldCheck,
  UserPlus,
  Check,
  AlertCircle,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import { Account, About } from './ProfileAccount'
import { Logo } from '@/components/Logo'
import { email, inThirtyDays } from './profileDemo'
import { DefaultAvatar } from '@/api/generated'
import { showcaseAvatar } from '../avatars'
import { useSettings } from '../settings'
import { Identity, Preferences, type Person } from './ProfileFields'
import { ProfileAvatar } from './ProfileAvatar'
import { ProfileInvites, type Invitation } from './ProfileInvites'
import { PrivacyText } from './PrivacyText'

export const scenarios = [
  'normal',
  'locked',
  'unsent',
  'empty',
  'failure',
  'loading',
] as const
export type ProfileMode = (typeof scenarios)[number]
const codes = {
  details: 'P2',
  avatar: 'P3',
  interface: 'P4',
  account: 'P5',
  about: 'P6',
  privacy: 'P7',
  invites: 'P11',
} as const
type Item = keyof typeof codes

export function useProfilePanel(
  mode: ProfileMode,
  initial: Person,
  trail: string[],
  navigate: (path: string[]) => void,
  catalog: () => void,
  num: (id: string) => ReactNode,
) {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('showcase')
  const { theme } = useSettings()
  const [person, change] = useState<Person>(() => ({
    ...initial,
    lockedUntil: mode === 'locked' ? inThirtyDays() : undefined,
  }))
  const [zone, setZone] = useState('Europe/Berlin')
  const [items, update] = useState<Invitation[]>(() =>
    mode === 'empty'
      ? []
      : [{ id: 'sample', expires: Date.now() + 86400000 * 3 }],
  )
  const [logout, ask] = useState(false)
  const [signedOut, leave] = useState(false)
  const [deleting, schedule] = useState<number>()
  const [loading, wait] = useState(mode === 'loading')
  const [failed, fail] = useState(false)
  const [notice, notify] = useState<'saved' | 'retry'>()
  useEffect(() => {
    if (!loading) return undefined
    const timer = setTimeout(() => wait(false), 1200)
    return () => clearTimeout(timer)
  }, [loading])
  useEffect(() => {
    if (notice !== 'saved') return undefined
    const timer = setTimeout(() => notify(undefined), 2600)
    return () => clearTimeout(timer)
  }, [notice])
  const labels = {
    details: s('member.details'),
    avatar: t('profile.avatar'),
    interface: s('member.interface'),
    account: t('profile.accountTitle'),
    invites: s('member.invites'),
    about: t('profile.about.title'),
    privacy: t('profile.about.privacy'),
  }
  const selected = Object.keys(codes).find(
    (key): key is Item => key === trail.at(-1),
  )
  const page = selected ?? 'details'
  const picture = person.avatar || showcaseAvatar(DefaultAvatar.avatar_08)
  function open(id: Item) {
    notify(undefined)
    navigate(
      id === 'privacy'
        ? ['about', id]
        : id === 'avatar' && page === 'details' && selected
          ? ['details', id]
          : [id],
    )
  }
  function save(changes: Partial<Person>) {
    if (mode === 'failure' && !failed) {
      fail(true)
      notify('retry')
      return
    }
    change({ ...person, ...changes })
    notify('saved')
    if (changes.avatar) navigate(trail.slice(0, -1))
  }
  const rows = [
    {
      id: 'interface',
      Icon: Settings2,
      value:
        (theme === 'system' ? s('setup.system') : t(`theme.${theme}`)) +
        ' · ' +
        i18n.language.toUpperCase(),
    },
    { id: 'invites', Icon: UserPlus, value: items.length || '' },
    { id: 'account', Icon: ShieldCheck, value: '' },
    { id: 'about', Icon: Info, value: '' },
  ] as const
  const menu = (
    <div className={`min-w-0 space-y-4 ${selected ? 'hidden @4xl:block' : ''}`}>
      <div className="flex items-center gap-4 rounded-lg border bg-card p-4">
        <button
          className="relative shrink-0"
          aria-label={labels.avatar}
          onClick={() => open('avatar')}
        >
          <img src={picture} className="size-[72px] rounded-full" alt="" />
          <span className="absolute bottom-0 right-0 rounded-full bg-tone p-1.5 text-on-tone">
            <Camera size={15} />
          </span>
        </button>
        <button
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
          onClick={() => open('details')}
        >
          <span className="min-w-0 flex-1">
            <strong className="block truncate font-heading">
              {person.name}
            </strong>
            <span className="block truncate text-sm text-muted-foreground">
              @{person.nick}
            </span>
            <span className="mt-1 block text-sm font-medium text-on-tone-container">
              {num('P2')} {labels.details}
            </span>
          </span>
          <ChevronRight className="size-5 shrink-0" />
        </button>
      </div>
      {[
        [rows[0], rows[1]],
        [rows[2], rows[3]],
      ].map((group, index) => (
        <div
          key={index}
          className="divide-y overflow-hidden rounded-lg border bg-card"
        >
          {group.map(({ id, Icon, value }) => (
            <button
              key={id}
              className="flex min-h-16 w-full items-center gap-3 p-4 text-left text-sm hover:bg-muted aria-[current]:bg-tone-container"
              aria-current={page === id ? 'page' : undefined}
              onClick={() => open(id)}
            >
              <Icon className="size-5 shrink-0 text-on-tone-container" />
              <span className="flex-1 font-medium">
                {num(codes[id])} {labels[id]}
              </span>
              <span className="text-xs text-muted-foreground">{value}</span>
              <ChevronRight size={17} />
            </button>
          ))}
          {index === 0 && (
            <button
              onClick={catalog}
              className="hidden min-h-16 w-full items-center gap-3 p-4 text-sm font-medium hover:bg-muted @2xl:flex"
            >
              <LayoutGrid className="size-5 text-on-tone-container" />
              {s('journey.catalog')}
              <ChevronRight className="ml-auto size-4" />
            </button>
          )}
        </div>
      ))}
      <Button
        variant="ghost"
        className="h-12 w-full justify-start px-4 text-destructive"
        onClick={() => ask(true)}
      >
        <LogOut />
        {num('P8')} {t('auth.signOut')}
      </Button>
    </div>
  )
  const panel = loading ? (
    <p role="status" className="py-12 text-center">
      {t('common.loading')}
    </p>
  ) : (
    <div className="grid items-start gap-6 pt-5 @4xl:grid-cols-[minmax(18rem,0.9fr)_minmax(0,1.2fr)]">
      {menu}
      <section
        className={`min-w-0 space-y-5 rounded-lg border bg-card p-4 @2xl:p-6 ${selected ? '' : 'hidden @4xl:block'}`}
      >
        <h2 className="hidden font-heading text-lg font-bold @4xl:block">
          {num(codes[page])} {labels[page]}
        </h2>
        {notice && (
          <p
            role="status"
            className={`flex items-center gap-2 rounded-md p-3 text-sm ${notice === 'saved' ? 'bg-tone-container text-on-tone-container' : 'bg-destructive/10 text-destructive'}`}
          >
            {notice === 'saved' ? <Check /> : <AlertCircle />}
            {s(`member.${notice}`)}
          </p>
        )}
        {page === 'details' ? (
          <Identity
            person={{ ...person, avatar: picture }}
            update={save}
            avatar={() => open('avatar')}
          />
        ) : page === 'avatar' ? (
          <ProfileAvatar
            current={picture}
            cancel={() => navigate(trail.slice(0, -1))}
            save={(avatar) => save({ avatar })}
          />
        ) : page === 'interface' ? (
          <Preferences
            zone={zone}
            setZone={(value) => {
              setZone(value)
              notify('saved')
            }}
            num={num}
          />
        ) : page === 'account' ? (
          <Account remove={() => schedule(inThirtyDays())} />
        ) : page === 'invites' ? (
          <ProfileInvites
            items={items}
            update={update}
            empty={mode === 'empty'}
          />
        ) : page === 'about' ? (
          <About privacy={() => open('privacy')} />
        ) : (
          <PrivacyText />
        )}
      </section>
    </div>
  )
  const dialog = (
    <Dialog open={logout} onOpenChange={ask}>
      <DialogContent>
        <DialogTitle>
          {mode === 'unsent'
            ? t('profile.signOutWaitingTitle')
            : s('member.leave')}
        </DialogTitle>
        <DialogDescription>
          {mode === 'unsent'
            ? t('profile.signOutWaitingText', { count: 2 })
            : email}
        </DialogDescription>
        <Button
          variant="destructive"
          onClick={() => {
            ask(false)
            leave(true)
          }}
        >
          {mode === 'unsent' ? t('profile.signOutAnyway') : t('auth.signOut')}
        </Button>
        <Button variant="ghost" onClick={() => ask(false)}>
          {t('common.cancel')}
        </Button>
      </DialogContent>
    </Dialog>
  )
  const gate = (signedOut || deleting) && (
    <div className="mx-auto flex min-h-[70dvh] max-w-sm flex-col items-center justify-center gap-5 p-5 text-center">
      <Logo size={64} />
      <h1 className="font-heading text-xl font-bold">
        {signedOut
          ? s('member.out')
          : s('member.pending', {
              date: new Date(deleting ?? 0).toLocaleDateString(i18n.language, {
                dateStyle: 'long',
              }),
            })}
      </h1>
      <p>{email}</p>
      {signedOut ? (
        <Button className="h-11" onClick={() => leave(false)}>
          {s('member.signIn')}
        </Button>
      ) : (
        <>
          <Button
            className="h-11"
            onClick={() => {
              schedule(undefined)
              navigate([])
            }}
          >
            {s('member.restore')}
          </Button>
          <Button variant="ghost" onClick={() => ask(true)}>
            {t('auth.signOut')}
          </Button>
        </>
      )}
    </div>
  )
  return {
    panel,
    gate,
    person,
    selected,
    title: selected ? labels[selected] : s('journey.profile'),
    code: selected ? codes[selected] : 'P1',
    dialog,
  }
}
