import { Plus, X } from 'lucide-react'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Block, RowButton } from '@/components/Block'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { MAX_STEPS, newStep, type DraftStep } from './draft'

export const STEP_MAX = 200

/** The lines of a checklist: Enter goes on to the next one. */
export function StepsEditor({
  steps,
  onChange,
}: {
  steps: DraftStep[]
  onChange: (steps: DraftStep[]) => void
}) {
  const { t } = useTranslation('personal')
  const list = useRef<HTMLUListElement>(null)
  const add = () => {
    onChange([...steps, newStep()])
    setTimeout(() => {
      const inputs = list.current?.querySelectorAll('input')
      inputs?.[inputs.length - 1]?.focus()
    })
  }
  const full = steps.length >= MAX_STEPS
  return (
    <Block title={t('steps.title')}>
      <ul ref={list} className="grid gap-1 empty:hidden">
        {steps.map((step, index) => (
          <li key={step.key} className="flex items-center gap-2">
            <Input
              aria-label={t('steps.step', { number: index + 1 })}
              value={step.text}
              maxLength={STEP_MAX}
              autoComplete="off"
              onChange={({ target }) =>
                onChange(
                  steps.map((one) =>
                    one === step ? { ...one, text: target.value } : one,
                  ),
                )
              }
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return
                event.preventDefault()
                const last = index === steps.length - 1
                if (last && step.text.trim() && !full) add()
              }}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={t('steps.remove', { number: index + 1 })}
              onClick={() => onChange(steps.filter((one) => one !== step))}
            >
              <X />
            </Button>
          </li>
        ))}
      </ul>
      {full ? null : (
        <RowButton
          plain
          icon={Plus}
          end={null}
          title={t('steps.add')}
          onClick={add}
        />
      )}
    </Block>
  )
}
