import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Camera, Check, MapPin, LocateFixed } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { UsernameField } from '@/profile/UsernameField'
import {
  normalizeUsername,
  USERNAME_PATTERN,
  DISPLAY_NAME_MAX_LENGTH,
} from '@/profile/limits'
import {
  browserTimeZone,
  timeZoneChoices,
  timeZoneLabel,
} from '@/timezone/timeZones'
import { AppearanceChoices } from './AppearanceChoices'

import { email, inThirtyDays } from './profileDemo'
export type Person = {
  name: string
  nick: string
  avatar: string
  lockedUntil?: number
}
export function Identity({
  person,
  update,
  avatar,
}: {
  person: Person
  update: (changes: Partial<Person>) => void
  avatar: () => void
}) {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('showcase', { keyPrefix: 'member' })
  const [name, rename] = useState(person.name)
  const [username, edit] = useState(person.nick)
  const [checked, check] = useState(username)
  const [confirm, ask] = useState(false)
  const nick = normalizeUsername(username)
  useEffect(() => {
    const timer = window.setTimeout(() => check(nick), 300)
    return () => window.clearTimeout(timer)
  }, [nick])
  const status =
    nick === person.nick
      ? 'current'
      : !USERNAME_PATTERN.test(nick)
        ? 'invalid'
        : checked !== nick
          ? 'checking'
          : ['admin', 'support', 'alex_demo'].includes(nick)
            ? 'taken'
            : 'available'
  const date = new Date(
    person.lockedUntil ?? inThirtyDays(),
  ).toLocaleDateString(i18n.language, { dateStyle: 'long' })
  return (
    <div className="grid gap-6">
      <button
        aria-label={s('editPhoto')}
        onClick={avatar}
        className="relative justify-self-center rounded-full"
      >
        <img
          src={person.avatar}
          className="size-24 rounded-full object-cover"
          alt=""
        />
        <span className="absolute right-0 bottom-0 grid size-8 place-items-center rounded-full bg-primary text-primary-foreground ring-4 ring-card">
          <Camera size={17} />
        </span>
      </button>
      <div data-onboarding="" className="grid gap-6">
        <form
          className="relative flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (name.trim()) {
              rename(name.trim())
              update({ name: name.trim() })
            }
          }}
        >
          <Label htmlFor="demo-name">{t('profile.displayName')}</Label>
          <Input
            id="demo-name"
            value={name}
            maxLength={DISPLAY_NAME_MAX_LENGTH}
            onChange={(e) => rename(e.target.value)}
          />
          {name !== person.name && (
            <Button
              className="size-14"
              disabled={!name.trim()}
              aria-label={s('newName')}
            >
              <Check />
            </Button>
          )}
        </form>
        <div className="relative">
          <UsernameField
            id="demo-nick"
            value={username}
            onChange={edit}
            status={status}
            disabled={!!person.lockedUntil}
            hint={
              person.lockedUntil
                ? t('username.changeAvailableAt', { date })
                : t('username.changeLimit')
            }
            action={
              status !== 'current' && (
                <Button
                  className="size-14"
                  aria-label={s('newNick')}
                  disabled={status !== 'available'}
                  onClick={() => ask(true)}
                >
                  <Check />
                </Button>
              )
            }
          />
        </div>
        <div className="relative">
          <Label htmlFor="demo-email">{s('email')}</Label>
          <Input
            id="demo-email"
            type="email"
            disabled
            value={email}
            aria-describedby="demo-email-help"
            className="disabled:opacity-80"
          />
          <p
            id="demo-email-help"
            className="mt-2 text-sm text-muted-foreground"
          >
            {s('private')}
          </p>
        </div>
      </div>
      <Dialog open={confirm} onOpenChange={ask}>
        <DialogContent>
          <DialogTitle className="break-all">
            {s('confirmNick', { nick })}
          </DialogTitle>
          <DialogDescription>
            {t('username.changeAvailableAt', { date })}
          </DialogDescription>
          <Button
            className="h-11"
            onClick={() => {
              ask(false)
              edit(nick)
              update({ nick, lockedUntil: inThirtyDays() })
            }}
          >
            {s('change')}
          </Button>
          <Button variant="ghost" onClick={() => ask(false)}>
            {t('common.cancel')}
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export function Preferences({
  zone,
  setZone,
  num,
}: {
  zone: string
  setZone: (value: string) => void
  num: (id: string) => ReactNode
}) {
  const { t, i18n } = useTranslation('showcase', { keyPrefix: 'member' })
  const [search, query] = useState('')
  const [expanded, expand] = useState(false)
  const [now, tick] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => tick(new Date()), 30000)
    return () => clearInterval(timer)
  }, [])
  const [place, offset] = timeZoneLabel(i18n.language, zone, now).split(' (')
  const device = browserTimeZone()
  const aliases: Record<string, string> =
    i18n.language === 'ru' ? t('cities', { returnObjects: true }) : {}
  const city = (zoneId: string) => aliases[zoneId.split('/').at(-1) ?? '']
  const list = expanded
    ? timeZoneChoices(device, zone).filter((id) =>
        [id, city(id)]
          .join(' ')
          .replaceAll('_', ' ')
          .toLowerCase()
          .includes(search.trim().toLowerCase()),
      )
    : []
  function select(id: string) {
    setZone(id)
    query('')
    expand(false)
  }
  return (
    <div className="grid gap-6">
      <AppearanceChoices num={(id) => num(id.replace('O2', 'P4'))} />
      <div className="grid min-w-0 gap-3">
        <p>
          {num('P4.3')} {t('zone')}
        </p>
        <button
          aria-label={t('choose')}
          aria-haspopup="dialog"
          aria-expanded={expanded}
          className="flex items-center gap-3 rounded-md bg-background px-5 py-3 text-left"
          onClick={() => expand(!expanded)}
        >
          <MapPin size={18} />
          <span className="min-w-0 flex-1 break-words">
            {place}
            {offset && (
              <span className="block text-sm text-muted-foreground">
                {offset.slice(0, -1)}
              </span>
            )}
          </span>
          <strong className="text-center whitespace-nowrap tabular-nums">
            {now.toLocaleTimeString(i18n.language, {
              hour: '2-digit',
              minute: '2-digit',
              timeZone: zone,
            })}
          </strong>
        </button>
        <Dialog
          open={expanded}
          onOpenChange={(open) => {
            expand(open)
            query('')
          }}
        >
          <DialogContent
            className="max-h-[85dvh] grid-rows-[auto_auto_auto_minmax(0,1fr)]"
            aria-describedby={undefined}
          >
            <DialogTitle>{t('choose')}</DialogTitle>
            {device && (
              <Button
                variant="secondary"
                className="h-auto min-h-11 whitespace-normal"
                onClick={() => select(device)}
              >
                <LocateFixed />
                {t('device')}
              </Button>
            )}

            <Input
              type="text"
              placeholder={t('search')}
              aria-label={t('search')}
              value={search}
              onChange={(e) => query(e.target.value)}
            />
            <div className="max-h-60 overflow-auto">
              {list.map((id) => (
                <button
                  className="block w-full break-words rounded-md px-3 py-3 text-left text-sm hover:bg-muted aria-pressed:bg-tone-container"
                  aria-pressed={id === zone}
                  key={id}
                  onClick={() => select(id)}
                >
                  {city(id) && <strong className="block">{city(id)}</strong>}
                  {timeZoneLabel(i18n.language, id, now)}
                </button>
              ))}
              {!list.length && t('none')}
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  )
}
