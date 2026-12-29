import {
  Bell,
  CircleAlert,
  Inbox,
  LogOut,
  Mail,
  MessageSquare,
  Settings,
  Sparkles,
  UserRound,
  UsersRound,
  type LucideIcon,
} from 'lucide-react'
import { lazy, Suspense, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useLocation } from 'react-router'
import { useCurrentUser, useSignOutAndLeave } from '@/auth/session'
import { Block, RowLink } from '@/components/Block'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Skeleton } from '@/components/Skeleton'
import { Page } from '@/layout/Page'
import { cn } from '@/lib/utils'
import { loadPages } from '@/lib/loadPages'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { AboutPanel } from '@/profile/AboutPanel'
import { AccountPanel } from '@/profile/AccountPanel'
import { AvatarPanel } from '@/profile/AvatarPanel'
import { DetailsPanel } from '@/profile/DetailsPanel'
import { FeedbackPanel } from '@/profile/FeedbackPanel'
import { FriendsPanel } from '@/profile/FriendsPanel'
import { InstallRow } from '@/profile/InstallRow'
import { InterfacePanel } from '@/profile/InterfacePanel'
import type { PanelProps } from '@/profile/panel'
import { UserAvatar } from '@/profile/UserAvatar'
import { useFriendRequests } from '@/profile/useFriends'
import { RemindersPanel } from '@/reminders/ReminderSettings'
import { useTicks } from '@/storage/ticks'
import { useOutbox } from '@/workouts/outbox'

/** Draws a QR code and shares its texts with Watchlists, so it loads when it opens. */
const InvitePanel = lazy(async () => {
  const { InvitePanel: Panel } = await loadPages(
    import('@/profile/InvitePanel'),
  )
  return { default: Panel }
})

/** Only a few members open it, so it loads when it opens. */
const AssistantsPanel = lazy(async () => {
  const { AssistantsPanel: Panel } = await loadPages(
    import('@/assistants/AssistantsPanel'),
  )
  return { default: Panel }
})

const PANELS = [
  'details',
  'avatar',
  'interface',
  'reminders',
  'assistants',
  'friends',
  'invite',
  'account',
  'feedback',
  'about',
] as const
type Panel = (typeof PANELS)[number]

const isPanel = (name: string): name is Panel =>
  PANELS.some((id) => id === name)

const CONTENT: Record<Panel, (props: PanelProps) => ReactNode> = {
  details: (props) => <DetailsPanel {...props} />,
  avatar: (props) => <AvatarPanel {...props} />,
  interface: (props) => <InterfacePanel {...props} />,
  reminders: (props) => <RemindersPanel {...props} />,
  assistants: (props) => (
    <Suspense fallback={<Skeleton shape="cards" count={2} />}>
      <AssistantsPanel {...props} />
    </Suspense>
  ),
  friends: (props) => <FriendsPanel {...props} />,
  invite: (props) => (
    <Suspense fallback={<Skeleton shape="cards" count={2} />}>
      <InvitePanel {...props} />
    </Suspense>
  ),
  account: (props) => <AccountPanel {...props} />,
  feedback: (props) => <FeedbackPanel {...props} />,
  about: (props) => <AboutPanel {...props} />,
}

/** Signing out, with a warning about changes that have not reached the server. */
function SignOut() {
  const { t } = useTranslation()
  const { t: s } = useTranslation('member')
  const [asking, setAsking] = useState(false)
  const signOut = useSignOutAndLeave()
  const ticks = Object.keys(useTicks()).length
  const waiting = useOutbox().changes.length + ticks > 0
  return (
    <>
      <button
        type="button"
        className="flex min-h-15 w-full items-center gap-3 px-4 text-left font-medium text-destructive outline-none focus-visible:rounded-md focus-visible:outline-2 focus-visible:outline-focus lg:px-7"
        onClick={() => setAsking(true)}
      >
        <LogOut aria-hidden="true" className="size-5" />
        {t('auth.signOut')}
      </button>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={s('leave')}
        text={waiting ? s('leaveWaiting') : s('leaveText')}
        confirm={t('auth.signOut')}
        cancel={s('stay')}
        pending={signOut.isPending}
        error={signOut.error}
        onConfirm={() => signOut.mutate({ data: null })}
      />
    </>
  )
}

/** Between a phone and a computer the menu's column is narrow. */
const NARROW = 'md:px-4 lg:px-7'

/** The way to every panel. On a wide screen it stays next to the open one. */
function Menu({ open, wide }: { open: Panel | undefined; wide: boolean }) {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('member')
  const { t: r } = useTranslation('reminders')
  const user = useCurrentUser()
  const requests = useFriendRequests().requests.length
  const item = (
    panel: Panel,
    icon: LucideIcon,
    title: string,
    value?: ReactNode,
  ) => (
    <RowLink
      plain
      icon={icon}
      title={title}
      value={value}
      to={`/profile/${panel}`}
      aria-current={open === panel ? 'page' : undefined}
      className={cn(
        open === panel &&
          '-mx-3 w-[calc(100%+1.5rem)] rounded-md border-transparent bg-tone-container px-3 text-on-tone-container',
      )}
    />
  )
  return (
    <nav
      aria-label={t('nav.profile')}
      className="grid min-w-0 content-start gap-3"
    >
      <div className="grid gap-3 md:gap-0 md:rounded-xl md:bg-card md:py-2 md:*:bg-transparent">
        <Block className={NARROW}>
          <div className="flex items-center gap-3">
            <Link
              to="/profile/avatar"
              aria-label={s('editPhoto')}
              className="shrink-0 rounded-full"
            >
              <UserAvatar
                user={user}
                className="size-18 text-2xl md:size-14 md:text-xl lg:size-18 lg:text-2xl"
              />
            </Link>
            <RowLink
              title={
                <span className="text-lg/6 font-semibold">
                  {user.display_name}
                </span>
              }
              detail={`@${user.username}`}
              to="/profile/details"
              className="min-w-0 flex-1 py-0"
            />
          </div>
        </Block>
        <Block rows className={NARROW}>
          {item(
            'interface',
            Settings,
            s('interface'),
            i18n.language.toUpperCase(),
          )}
          {item('reminders', Bell, r('title'))}
          {item('assistants', Sparkles, s('assistants'))}
          {/* A phone has it in the bottom bar. */}
          {wide ? (
            <RowLink
              plain
              icon={Inbox}
              title={t('nav.sections')}
              to="/sections"
            />
          ) : null}
          {item(
            'friends',
            UsersRound,
            s('friends.title'),
            requests > 0 ? (
              <>
                <span className="md:max-lg:sr-only">
                  {s('friends.requests', { count: requests })}
                </span>
                {/* The narrow column has room for the number only. */}
                <span aria-hidden="true" className="hidden md:max-lg:inline">
                  {requests}
                </span>
              </>
            ) : undefined,
          )}
          {item('invite', Mail, s('invite.title'))}
          <InstallRow />
        </Block>
        <Block rows className={NARROW}>
          {item('account', UserRound, t('profile.accountTitle'))}
          {item('feedback', MessageSquare, s('feedback.title'))}
          {item('about', CircleAlert, t('profile.about.title'))}
        </Block>
      </div>
      <SignOut />
    </nav>
  )
}

/**
 * The profile: a menu and the panel it opens. A phone shows one of them, the bar names it
 * and leads one level up; a wide screen shows both and starts with the personal details.
 */
export function ProfilePage() {
  const { t } = useTranslation()
  const { t: s } = useTranslation('member')
  const { t: r } = useTranslation('reminders')
  const { pathname } = useLocation()
  const wide = useMediaQuery('(min-width: 768px)')
  const [bar, setBar] = useState<HTMLElement | null>(null)
  const titles: Record<Panel, string> = {
    details: s('details'),
    avatar: t('profile.avatar'),
    interface: s('interface'),
    reminders: r('title'),
    assistants: s('assistants'),
    friends: s('friends.title'),
    invite: s('invite.title'),
    account: t('profile.accountTitle'),
    feedback: s('feedback.title'),
    about: t('profile.about.title'),
  }
  const [, , ...path] = pathname.replace(/\/+$/, '').split('/')
  const last = path.at(-1)
  if (last !== undefined && !isPanel(last)) {
    return <Navigate to="/profile" replace />
  }
  const shown = last ?? (wide ? 'details' : undefined)
  return (
    <Page
      title={last && !wide ? titles[last] : t('nav.profile')}
      back={last ? pathname.slice(0, pathname.lastIndexOf('/')) : '/'}
      tools={<span ref={setBar} className="contents" />}
      offline={last === 'about' ? '' : undefined}
      className="max-w-250 content-stretch items-start md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] md:gap-5 md:px-4 lg:grid-cols-[minmax(18.75rem,22.5rem)_minmax(0,33.75rem)] lg:gap-10 lg:px-7"
    >
      {wide || !last ? <Menu open={last} wide={wide} /> : null}
      {shown ? (
        <div className="flex min-w-0 flex-col gap-3 self-stretch">
          {CONTENT[shown]({
            bar,
            heading: wide ? (
              <h2 className="text-xl/7 font-bold">{titles[shown]}</h2>
            ) : null,
          })}
        </div>
      ) : null}
    </Page>
  )
}
