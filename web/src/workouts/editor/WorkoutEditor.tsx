import { Plus, Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Block } from '@/components/Block'
import { Choices } from '@/components/Choices'
import { Button } from '@/components/ui/button'
import { MAX_VARIANTS } from '../limits'
import { letterOf } from '../programs/words'
import { copyOf, separate, type VariantDraft, type WorkoutDraft } from './draft'
import { VariantEditor, type OpenPart } from './VariantEditor'

/** One workout: its variants (A, B, a short one) and what each of them is made of. */
export function WorkoutEditor({
  workout,
  open,
  onOpen,
  onChange,
  children,
}: {
  workout: WorkoutDraft
  open: OpenPart | null
  onOpen: (part: OpenPart | null) => void
  onChange: (workout: WorkoutDraft) => void
  /** Under its own buttons. */
  children?: ReactNode
}) {
  const { t } = useTranslation('workouts')
  const { t: day } = useTranslation('today')
  const [chosen, setChosen] = useState(workout.variants[0]?.key)
  const { variants } = workout
  const variant = variants.find(({ key }) => key === chosen) ?? variants[0]
  const regular = variants.filter(({ short }) => !short)
  // One list for both versions, until there is a second variant.
  const joined = variants.length === 1 && !variant.short
  const label = ({ key, short }: VariantDraft) => {
    if (short) return t('document.shortName')
    if (regular.length === 1) return t('document.fullName')
    const letter = letterOf(
      day,
      regular.findIndex((item) => item.key === key),
    )
    return variants.length > 3 ? letter : t('document.variant', { letter })
  }

  const add = () => {
    const own = separate(workout).variants
    const last = own.findLastIndex(({ short }) => !short)
    const source =
      own[own.findIndex(({ key }) => key === variant.key)] ?? own[0]
    const next = { ...copyOf(source), short: false }
    onChange({ ...workout, variants: own.toSpliced(last + 1, 0, next) })
    setChosen(next.key)
  }
  const remove = () => {
    const left = variants.filter(({ key }) => key !== variant.key)
    onChange({ ...workout, variants: left })
    setChosen(left[0]?.key)
  }

  return (
    <>
      {variants.length > 1 ? (
        <Block>
          <Choices
            label={t('session.version')}
            options={variants.map((item) => ({
              value: item.key,
              label: label(item),
            }))}
            value={variant.key}
            onChange={setChosen}
          />
        </Block>
      ) : null}
      <VariantEditor
        key={variant.key}
        variant={variant}
        joined={joined}
        open={open}
        onOpen={onOpen}
        onChange={(next) =>
          onChange({
            ...workout,
            variants: variants.map((item) =>
              item.key === next.key ? next : item,
            ),
          })
        }
      >
        {separate(workout).variants.length < MAX_VARIANTS ? (
          <Button type="button" variant="ghost" onClick={add}>
            <Plus />
            {t('editor.addVariant', { letter: letterOf(day, regular.length) })}
          </Button>
        ) : null}
        {variants.length > 1 && (variant.short || regular.length > 1) ? (
          <Button type="button" variant="ghost" onClick={remove}>
            <Trash2 />
            {variant.short
              ? t('editor.deleteShort')
              : t('editor.deleteVariant', {
                  letter: letterOf(day, regular.indexOf(variant)),
                })}
          </Button>
        ) : null}
        {children}
      </VariantEditor>
    </>
  )
}
