import { ChevronDown, ChevronUp, CircleAlert } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useRequestAccountDeletion } from '@/api/generated'
import { useCurrentUser, useLeavePortal } from '@/auth/session'
import { Block, RowButton } from '@/components/Block'
import { Field } from '@/components/Field'
import { Button } from '@/components/ui/button'
import { ReadOnly, type PanelProps } from './panel'

/** How the member signs in, and deleting the account. */
export function AccountPanel({ heading }: PanelProps) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('member')
  const { email } = useCurrentUser()
  const leave = useLeavePortal()
  const deletion = useRequestAccountDeletion({
    mutation: {
      onSuccess: (result) =>
        leave({ deletionScheduledAt: result.deletion_scheduled_at }),
    },
  })
  const details = useId()
  const [expanded, setExpanded] = useState(false)
  const [typed, setTyped] = useState('')
  // A half-typed address is not wrong yet.
  const [left, setLeft] = useState(false)
  const matches = typed.trim().toLowerCase() === email.toLowerCase()
  return (
    <>
      <ReadOnly
        heading={heading}
        label={s('email')}
        value={email}
        note={s('google')}
      />
      <Block>
        <RowButton
          plain
          icon={CircleAlert}
          title={t('profile.deleteAccount')}
          end={expanded ? ChevronUp : ChevronDown}
          aria-expanded={expanded}
          aria-controls={details}
          className="py-0"
          onClick={() => {
            setExpanded(!expanded)
            setTyped('')
            setLeft(false)
            deletion.reset()
          }}
        />
        <form
          id={details}
          hidden={!expanded}
          noValidate
          className="grid gap-3.5 [&[hidden]]:hidden"
          onSubmit={(event) => {
            event.preventDefault()
            if (matches && !deletion.isPending) {
              deletion.mutate({ data: { confirm_email: typed.trim() } })
            }
          }}
        >
          <div className="grid gap-2.5 text-sm/5 text-muted-foreground">
            <p>{s('deleteNow')}</p>
            <p>{s('deleteLater')}</p>
            <p>{s('deleteType')}</p>
          </div>
          <Field
            label={s('email')}
            type="email"
            autoComplete="off"
            value={typed}
            disabled={deletion.isPending}
            error={left && typed && !matches ? s('mismatch') : undefined}
            onBlur={() => setLeft(true)}
            onChange={(event) => {
              setTyped(event.target.value)
              setLeft(false)
            }}
          />
          <Button
            type="submit"
            variant="destructive"
            className="inset-ring md:min-w-44 md:justify-self-start"
            disabled={!matches}
            pending={deletion.isPending}
          >
            {t('profile.deleteAccount')}
          </Button>
          {deletion.error ? (
            <p role="alert" className="text-sm/5 text-destructive">
              {s('deleteFailed')}
            </p>
          ) : null}
        </form>
      </Block>
    </>
  )
}
