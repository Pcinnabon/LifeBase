import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import type { AssistantPermission } from '@/api/generated'
import { Switch } from '@/components/ui/switch'
import {
  isAllowed,
  isOpen,
  useAreaTitle,
  withArea,
  withKind,
  type Area,
} from './permissionWords'

/** The sections, each with a switch; an open one also says what may be done in it. */
export function PermissionRows({
  areas,
  offered,
  value,
  onChange,
}: {
  areas: readonly Area[]
  /** What the assistant asks for. */
  offered: readonly AssistantPermission[]
  value: readonly AssistantPermission[]
  onChange: (value: AssistantPermission[]) => void
}) {
  const { t } = useTranslation('assistants')
  const title = useAreaTitle()
  return (
    <div
      role="group"
      aria-label={t('may.title')}
      className="grid divide-y divide-(--outline-variant)"
    >
      {areas.map((area) => {
        const name = title(area)
        const open = isOpen(value, area)
        return (
          <div key={area} role="group" aria-label={name} className="py-1">
            <SwitchRow
              title={name}
              text={t(`may.${area}Text`)}
              checked={open}
              onChange={(on) => onChange(withArea(value, offered, area, on))}
            />
            {open
              ? (['write', 'delete'] as const)
                  .filter((kind) => isAllowed(offered, area, kind))
                  .map((kind) => (
                    <SwitchRow
                      key={kind}
                      nested
                      title={t(`may.${kind}`)}
                      text={kind === 'delete' ? t('may.deleteText') : undefined}
                      checked={isAllowed(value, area, kind)}
                      onChange={(on) =>
                        onChange(withKind(value, area, kind, on))
                      }
                    />
                  ))
              : null}
          </div>
        )
      })}
    </div>
  )
}

function SwitchRow({
  title,
  text,
  nested = false,
  checked,
  onChange,
}: {
  title: string
  text?: string
  nested?: boolean
  checked: boolean
  onChange: (on: boolean) => void
}) {
  const id = useId()
  return (
    <div
      className={`flex items-center gap-4 py-2 ${nested ? 'min-h-11 pl-4' : 'min-h-13'}`}
    >
      <label
        htmlFor={id}
        className={`min-w-0 flex-1 ${nested ? 'text-[0.9375rem]/5.5' : 'font-medium'}`}
      >
        {title}
        {text ? (
          <small className="mt-0.75 block text-sm/5 font-normal text-muted-foreground">
            {text}
          </small>
        ) : null}
      </label>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  )
}
