import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Camera,
  ChevronRight,
  Info,
  LayoutGrid,
  LogOut,
  Settings2,
  ShieldCheck,
  Trash2,
} from 'lucide-react'
import { useNavigate, useLocation } from 'react-router'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

import { ConfirmDialog } from '@/components/ConfirmDialog'
import {
  useCurrentUser,
  useSignOutAndLeave,
  useLeavePortal,
} from '@/auth/session'
import { useRequestAccountDeletion } from '@/api/generated'
import { Page } from '@/layout/Page'
import { useOutbox } from '@/workouts/outbox'
import { Identity, Preferences } from '@/profile/ProfileFields'
import { ProfileAvatar } from '@/profile/ProfileAvatar'
import { AboutCard } from '@/profile/AboutCard'
import { UserAvatar } from '@/profile/UserAvatar'
import { errorMessage } from '@/i18n/errors'

export function ProfilePage() {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('member')
  const user = useCurrentUser()
  const theme = user.theme
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [logout, ask] = useState(false)
  const signOut = useSignOutAndLeave()
  const waiting = useOutbox().changes.length
  const labels = {
    details: s('details'),
    avatar: t('profile.avatar'),
    interface: s('interface'),
    account: t('profile.accountTitle'),
    about: t('profile.about.title'),
  }

  type Item = keyof typeof labels
  const selected = Object.keys(labels).find(
    (key): key is Item => key === pathname.split('/').at(-1),
  )
  const page = selected ?? 'details'
  function open(id: Item) {
    void navigate(
      id === 'avatar' && selected === 'details'
        ? '/profile/details/avatar'
        : '/profile/' + id,
    )
  }
  const rows = [
    {
      id: 'interface',
      Icon: Settings2,
      value:
        (theme === 'system' ? s('system') : t(`theme.${theme}`)) +
        ' · ' +
        i18n.language.toUpperCase(),
    },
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
          <UserAvatar user={user} className="size-[72px] text-2xl" />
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
              {user.display_name}
            </strong>
            <span className="block truncate text-sm text-muted-foreground">
              @{user.username}
            </span>
            <span className="mt-1 block text-sm font-medium text-on-tone-container">
              {labels.details}
            </span>
          </span>
          <ChevronRight className="size-5 shrink-0" />
        </button>
      </div>
      {[[rows[0]], [rows[1], rows[2]]].map((group, index) => (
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
              <span className="flex-1 font-medium">{labels[id]}</span>
              <span className="text-xs text-muted-foreground">{value}</span>
              <ChevronRight size={17} />
            </button>
          ))}
          {index === 0 && (
            <button
              onClick={() => void navigate('/sections')}
              className="hidden min-h-16 w-full items-center gap-3 p-4 text-sm font-medium hover:bg-muted md:flex"
            >
              <LayoutGrid className="size-5 text-on-tone-container" />
              {s('catalog')}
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
        {t('auth.signOut')}
      </Button>
    </div>
  )
  return (
    <Page
      title={selected ? labels[selected] : t('nav.profile')}
      back={selected ? pathname.slice(0, pathname.lastIndexOf('/')) : '/'}
      className="@container max-w-6xl px-3 md:px-6"
    >
      <div className="grid items-start gap-6 @4xl:grid-cols-[minmax(18rem,0.9fr)_minmax(0,1.2fr)]">
        {menu}
        <section
          className={`min-w-0 space-y-5 rounded-lg border bg-card p-4 @2xl:p-6 ${selected ? '' : 'hidden @4xl:block'}`}
        >
          <h2 className="hidden font-heading text-lg font-bold @4xl:block">
            {labels[page]}
          </h2>
          {page === 'details' ? (
            <Identity avatar={() => open('avatar')} />
          ) : page === 'avatar' ? (
            <ProfileAvatar
              cancel={() =>
                void navigate(pathname.slice(0, pathname.lastIndexOf('/')), {
                  replace: true,
                })
              }
            />
          ) : page === 'interface' ? (
            <Preferences />
          ) : page === 'account' ? (
            <Account />
          ) : (
            <AboutCard />
          )}
        </section>
      </div>
      <ConfirmDialog
        open={logout}
        onOpenChange={ask}
        title={waiting ? t('profile.signOutWaitingTitle') : s('leave')}
        text={
          waiting
            ? t('profile.signOutWaitingText', { count: waiting })
            : user.email
        }
        confirm={waiting ? t('profile.signOutAnyway') : t('auth.signOut')}
        pending={signOut.isPending}
        error={signOut.error}
        onConfirm={() => signOut.mutate({ data: null })}
      />
    </Page>
  )
}
function Account() {
  const { email } = useCurrentUser()
  const leave = useLeavePortal()
  const deletion = useRequestAccountDeletion({
    mutation: {
      onSuccess: (result) =>
        leave({ deletionScheduledAt: result.deletion_scheduled_at }),
    },
  })

  const { t } = useTranslation()
  const { t: s } = useTranslation('member')
  const [typed, set] = useState('')
  const [expanded, show] = useState(false)
  return (
    <div className="grid gap-5">
      <p className="break-words">{t('profile.signedInAs', { email })}</p>
      <Button
        variant="destructive"
        className="h-11"
        aria-expanded={expanded}
        onClick={() => {
          show(!expanded)
          set('')
        }}
      >
        <Trash2 />
        {t('profile.deleteTitle')}
      </Button>
      {deletion.error && (
        <p role="alert" className="text-destructive">
          {errorMessage(t, deletion.error)}
        </p>
      )}
      {expanded && (
        <div className="grid gap-4">
          <p>{t('profile.deleteText')}</p>
          <p className="text-sm text-muted-foreground">{s('consequences')}</p>
          <label className="grid gap-2 text-sm">
            {t('profile.deleteConfirm')}
            <Input
              type="email"
              autoComplete="off"
              value={typed}
              onChange={(e) => set(e.target.value)}
            />
          </label>
          <Button
            className="h-11"
            variant="destructive"
            disabled={
              typed.trim().toLowerCase() !== email.toLowerCase() ||
              deletion.isPending
            }
            onClick={() =>
              deletion.mutate({ data: { confirm_email: typed.trim() } })
            }
          >
            {t('profile.deleteAccount')}
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              show(false)
              set('')
            }}
          >
            {t('common.cancel')}
          </Button>
        </div>
      )}
    </div>
  )
}
