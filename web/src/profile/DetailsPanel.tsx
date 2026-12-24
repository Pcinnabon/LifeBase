import { UserRound } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { formatLongDate, useCurrentUser, useSaveProfile } from '@/auth/session'
import { Block, RowLink } from '@/components/Block'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Field } from '@/components/Field'
import { LeaveGuard } from '@/components/LeaveGuard'
import { errorMessage } from '@/i18n/errors'
import { BarSave } from '@/layout/BarSave'
import { useOnline } from '@/pwa/online'
import { DISPLAY_NAME_MAX_LENGTH, normalizeUsername } from './limits'
import { InBar, ReadOnly, type PanelProps } from './panel'
import { UsernameField } from './UsernameField'
import { useUsernameStatus } from './usernameStatus'

const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000

/** The name, the username and the email. One check in the bar saves both fields; a new
 * username is confirmed first, since it stays for 30 days. */
export function DetailsPanel({ heading, bar }: PanelProps) {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('member')
  const user = useCurrentUser()
  const save = useSaveProfile()
  const online = useOnline()
  const form = useId()
  const [name, setName] = useState(user.display_name)
  const [username, setUsername] = useState(user.username)
  const [asking, setAsking] = useState(false)
  const [inThirtyDays] = useState(() =>
    new Date(Date.now() + THIRTY_DAYS).toISOString(),
  )
  const { status } = useUsernameStatus(username, user.username)

  const newName = name.trim()
  const newNick = normalizeUsername(username)
  const renamed = newName !== user.display_name
  const renicked = newNick !== user.username
  const changed = renamed || renicked
  const valid = newName !== '' && (!renicked || status === 'available')
  const lockedUntil = user.username_change_available_at
  // What was typed before the network went stays in the fields.
  const readOnly = !online && !changed

  async function store() {
    await save.mutateAsync({
      data: {
        ...(renamed && { display_name: newName }),
        ...(renicked && { username: newNick }),
      },
    })
    setName(newName)
    setUsername(newNick)
    setAsking(false)
  }
  // The page shows why it failed (save.error).
  const submit = () => void store().catch(() => undefined)
  const nickText = s('nickText', {
    nick: newNick,
    date: formatLongDate(i18n.language, inThirtyDays),
  })
  const unsaved = valid
    ? [renamed && s('nameUnsaved', { name: newName }), renicked && nickText]
        .filter(Boolean)
        .join(' ')
    : s('cannotSave')

  const nickname = readOnly || lockedUntil
  return (
    <>
      <InBar bar={bar}>
        <BarSave
          form={form}
          changed={changed}
          valid={valid}
          pending={save.isPending}
        />
      </InBar>
      <Block heading={heading}>
        <RowLink
          plain
          icon={UserRound}
          title={s('editPhoto')}
          to="/profile/details/avatar"
          className="py-0"
        />
        {readOnly ? null : (
          <form
            id={form}
            noValidate
            className="grid gap-3.5"
            onSubmit={(event) => {
              event.preventDefault()
              if (!changed || !valid || save.isPending) return
              save.reset()
              if (renicked) setAsking(true)
              else submit()
            }}
          >
            <Field
              label={t('profile.displayName')}
              value={name}
              maxLength={DISPLAY_NAME_MAX_LENGTH}
              disabled={save.isPending}
              error={newName ? undefined : s('nameEmpty')}
              onChange={(event) => setName(event.target.value)}
            />
            {nickname ? null : (
              <UsernameField
                id="username"
                value={username}
                status={status}
                disabled={save.isPending}
                hint={s('visible')}
                onChange={setUsername}
              />
            )}
          </form>
        )}
        {save.error && !asking ? (
          <p role="alert" className="text-sm/5 text-destructive">
            {errorMessage(t, save.error)}
          </p>
        ) : null}
      </Block>
      {readOnly ? (
        <ReadOnly label={t('profile.displayName')} value={user.display_name} />
      ) : null}
      {nickname ? (
        <ReadOnly
          label={t('username.label')}
          value={`@${user.username}`}
          note={
            lockedUntil
              ? s('nickLocked', {
                  date: formatLongDate(i18n.language, lockedUntil),
                })
              : s('visible')
          }
        />
      ) : null}
      <ReadOnly label={s('email')} value={user.email} note={s('private')} />
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={s('nickTitle')}
        text={nickText}
        confirm={t('common.save')}
        pending={save.isPending}
        error={save.error}
        onConfirm={submit}
      />
      <LeaveGuard
        changed={changed}
        text={unsaved}
        canSave={valid}
        onSave={store}
      />
    </>
  )
}
