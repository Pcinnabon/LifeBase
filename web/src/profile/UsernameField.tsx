import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Field } from '@/components/Field'
import { USERNAME_MAX_LENGTH } from '@/profile/limits'
import type { UsernameStatus } from '@/profile/usernameStatus'

/**
 * The nickname field with "@" in front and a line saying whether the nickname is
 * free. `action` (a Save button) sits next to the input.
 */
export function UsernameField({
  id,
  value,
  status,
  onChange,
  disabled,
  action,
  hint,
  problem,
}: {
  id: string
  value: string
  status: UsernameStatus
  onChange: (value: string) => void
  disabled?: boolean
  action?: ReactNode
  hint?: string
  /** What the server said about this nickname on saving. */
  problem?: string
}) {
  const { t } = useTranslation()
  const messages: Record<UsernameStatus, string> = {
    current: hint ?? t('username.rules'),
    invalid: t('username.rules'),
    checking: t('username.checking'),
    available: t('username.available'),
    taken: t('username.taken'),
    offline: t('username.offline'),
    failed: t('username.failed'),
  }
  const message = problem ?? messages[status]
  const bad =
    problem !== undefined ||
    status === 'taken' ||
    status === 'offline' ||
    status === 'failed' ||
    (status === 'invalid' && value !== '')
  return (
    <div className="flex items-end gap-2">
      <Field
        id={id}
        className="flex-1"
        label={t('username.label')}
        prefix="@"
        value={value}
        maxLength={USERNAME_MAX_LENGTH}
        autoCapitalize="none"
        autoComplete="off"
        spellCheck={false}
        disabled={disabled}
        hint={
          status === 'available' ? (
            <span className="text-on-primary-container">{message}</span>
          ) : (
            message
          )
        }
        error={bad ? message : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
      {action}
    </div>
  )
}
