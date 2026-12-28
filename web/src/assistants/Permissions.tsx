import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import type { AssistantPermission } from '@/api/generated'
import { Switch } from '@/components/ui/switch'
import { PERMISSIONS, WORDS } from './permissionWords'

export function PermissionRows({
  offered = PERMISSIONS,
  value,
  onChange,
}: {
  /** What the assistant asks for. */
  offered?: readonly AssistantPermission[]
  value: AssistantPermission[]
  onChange: (value: AssistantPermission[]) => void
}) {
  const { t } = useTranslation('assistants')
  const id = useId()
  return (
    <div
      role="group"
      aria-label={t('may.title')}
      className="grid divide-y divide-(--outline-variant)"
    >
      {PERMISSIONS.filter((one) => offered.includes(one)).map((one) => {
        const word = WORDS[one]
        const isReading = one === 'expenses:read'
        return (
          <div key={one} className="flex min-h-15 items-center gap-4 py-3">
            <label
              htmlFor={`${id}${word}`}
              className="min-w-0 flex-1 font-medium"
            >
              {t(`may.${word}`)}
              <small className="mt-0.75 block text-sm/5 font-normal text-muted-foreground">
                {t(`may.${word}Text`)}
              </small>
            </label>
            <Switch
              id={`${id}${word}`}
              checked={isReading || value.includes(one)}
              disabled={isReading}
              onCheckedChange={(on) =>
                onChange(
                  on ? [...value, one] : value.filter((other) => other !== one),
                )
              }
            />
          </div>
        )
      })}
    </div>
  )
}
