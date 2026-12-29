import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ErrandLabelIcon,
  useCreateErrandLabel,
  useUpdateErrandLabel,
  type ErrandLabelResponse,
} from '@/api/generated'
import { Block } from '@/components/Block'
import { Field } from '@/components/Field'
import { errorMessage } from '@/i18n/errors'
import { BarSave } from '@/layout/BarSave'
import { useOnline } from '@/pwa/online'
import { LABEL_ICONS } from './icons'
import { InnerPage } from './SectionPage'
import { useRefreshErrands } from './useRefreshErrands'
import { useView } from './useView'

/** The view (useView.ts) a new label is made in. */
export const NEW_LABEL = 'label'

const NAME_MAX = 50
const FORM = 'label'

/** A new label, or another name and sign of one: a screen over the page it was opened
 * from. */
export function LabelView({
  label,
  onSaved,
}: {
  label?: ErrandLabelResponse
  onSaved?: (label: ErrandLabelResponse) => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('personal')
  const online = useOnline()
  const refresh = useRefreshErrands()
  const { base, close } = useView()
  const [name, setName] = useState(label?.name ?? '')
  const [icon, setIcon] = useState<ErrandLabelIcon>(label?.icon ?? 'tag')
  const mutation = {
    onSuccess: (saved: ErrandLabelResponse) => {
      onSaved?.(saved)
      close()
      return refresh()
    },
  }
  const create = useCreateErrandLabel({ mutation })
  const update = useUpdateErrandLabel({ mutation })
  const pending = create.isPending || update.isPending
  const error = create.error ?? update.error
  const trimmed = name.trim()
  const changed =
    trimmed !== (label?.name ?? '') || icon !== (label?.icon ?? 'tag')
  return (
    <InnerPage
      title={s(label ? 'labels.edit' : 'labels.new')}
      back={base}
      tools={
        <BarSave
          form={FORM}
          // A new one has it from the start; it waits for a name.
          changed={!label || changed}
          valid={online && trimmed !== ''}
          pending={pending}
        />
      }
    >
      <form
        id={FORM}
        noValidate
        className="contents"
        onSubmit={(event) => {
          event.preventDefault()
          if (!trimmed || pending || !online) return
          const data = { name: trimmed, icon }
          if (!label) create.mutate({ data })
          else if (changed) update.mutate({ labelId: label.id, data })
          else close()
        }}
      >
        <Block>
          <Field
            label={s('labels.name')}
            placeholder={s('labels.example')}
            value={name}
            maxLength={NAME_MAX}
            autoComplete="off"
            autoFocus={!label}
            error={error ? errorMessage(t, error) : undefined}
            onChange={({ target }) => setName(target.value)}
          />
          <div className="mt-3 grid gap-2">
            <p aria-hidden="true" className="text-sm text-muted-foreground">
              {s('labels.icon')}
            </p>
            <div
              role="radiogroup"
              aria-label={s('labels.icon')}
              className="grid grid-cols-6 gap-2"
            >
              {Object.values(ErrandLabelIcon).map((value) => {
                const Icon = LABEL_ICONS[value]
                return (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={icon === value}
                    aria-label={s(`labels.icons.${value}`)}
                    onClick={() => setIcon(value)}
                    className="grid h-12 place-items-center rounded-md outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus aria-checked:bg-tone aria-checked:text-on-tone"
                  >
                    <Icon aria-hidden="true" className="size-6" />
                  </button>
                )
              })}
            </div>
          </div>
        </Block>
      </form>
      <p className="px-4 text-sm/5 text-muted-foreground md:px-7">
        {s('labels.kept')}
      </p>
    </InnerPage>
  )
}
