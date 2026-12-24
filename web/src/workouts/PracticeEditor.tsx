import { X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { PracticeDefinition } from '@/api/generated'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  draftDefinition,
  EMPTY_ITEM,
  MAX_ITEMS,
  type DraftItem,
  type PracticeDraft,
} from './practiceChoice'

/** A simple editor for a new practice: a name and items with an amount, some marked
 * for the short version. Reports the document, or null while it is not complete. */
export function PracticeEditor({
  onChange,
}: {
  onChange: (definition: PracticeDefinition | null) => void
}) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState<PracticeDraft>({
    name: '',
    items: [EMPTY_ITEM],
  })
  const update = (next: PracticeDraft) => {
    setDraft(next)
    onChange(draftDefinition(next))
  }
  const updateItem = (index: number, change: Partial<DraftItem>) =>
    update({
      ...draft,
      items: draft.items.map((item, other) =>
        other === index ? { ...item, ...change } : item,
      ),
    })
  const complete = draftDefinition(draft) !== null

  return (
    <div className="space-y-4 rounded-lg border p-4">
      <div className="space-y-2">
        <Label htmlFor="practice-name">
          {t('workouts.practice.editor.name')}
        </Label>
        <Input
          id="practice-name"
          value={draft.name}
          maxLength={100}
          onChange={(event) => update({ ...draft, name: event.target.value })}
        />
      </div>
      <ol className="space-y-3">
        {draft.items.map((item, index) => {
          const id = `practice-item-${index}`
          const number = index + 1
          return (
            <li key={index} className="space-y-2 rounded-md bg-muted/40 p-3">
              <fieldset className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <legend className="text-sm font-medium">
                    {t('workouts.practice.editor.item', { number })}
                  </legend>
                  {draft.items.length > 1 ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={t('workouts.practice.editor.remove', {
                        number,
                      })}
                      onClick={() =>
                        update({
                          ...draft,
                          items: draft.items.filter(
                            (_, other) => other !== index,
                          ),
                        })
                      }
                    >
                      <X aria-hidden="true" />
                    </Button>
                  ) : null}
                </div>
                <Label htmlFor={`${id}-name`} className="sr-only">
                  {t('workouts.practice.editor.itemName')}
                </Label>
                <Input
                  id={`${id}-name`}
                  placeholder={t('workouts.practice.editor.itemName')}
                  value={item.name}
                  maxLength={100}
                  onChange={(event) =>
                    updateItem(index, { name: event.target.value })
                  }
                />
                <div className="flex flex-wrap items-end gap-3">
                  <div className="space-y-1">
                    <Label htmlFor={`${id}-reps`} className="text-xs">
                      {t('workouts.practice.editor.reps')}
                    </Label>
                    <Input
                      id={`${id}-reps`}
                      inputMode="numeric"
                      className="w-24"
                      value={item.reps}
                      onChange={(event) =>
                        updateItem(index, { reps: event.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={`${id}-seconds`} className="text-xs">
                      {t('workouts.practice.editor.seconds')}
                    </Label>
                    <Input
                      id={`${id}-seconds`}
                      inputMode="numeric"
                      className="w-24"
                      value={item.seconds}
                      onChange={(event) =>
                        updateItem(index, { seconds: event.target.value })
                      }
                    />
                  </div>
                  <div className="flex items-center gap-2 pb-2">
                    <Checkbox
                      id={`${id}-side`}
                      checked={item.perSide}
                      onCheckedChange={(checked) =>
                        updateItem(index, { perSide: checked === true })
                      }
                    />
                    <Label htmlFor={`${id}-side`} className="font-normal">
                      {t('workouts.practice.editor.perSide')}
                    </Label>
                  </div>
                  <div className="flex items-center gap-2 pb-2">
                    <Checkbox
                      id={`${id}-short`}
                      checked={item.short}
                      onCheckedChange={(checked) =>
                        updateItem(index, { short: checked === true })
                      }
                    />
                    <Label htmlFor={`${id}-short`} className="font-normal">
                      {t('workouts.practice.editor.inShort')}
                    </Label>
                  </div>
                </div>
                <Label htmlFor={`${id}-tip`} className="sr-only">
                  {t('workouts.practice.editor.tip')}
                </Label>
                <Input
                  id={`${id}-tip`}
                  placeholder={t('workouts.practice.editor.tip')}
                  value={item.tip}
                  maxLength={500}
                  onChange={(event) =>
                    updateItem(index, { tip: event.target.value })
                  }
                />
              </fieldset>
            </li>
          )
        })}
      </ol>
      <Button
        type="button"
        variant="secondary"
        disabled={draft.items.length >= MAX_ITEMS}
        onClick={() =>
          update({ ...draft, items: [...draft.items, EMPTY_ITEM] })
        }
      >
        {t('workouts.practice.editor.add')}
      </Button>
      {complete ? null : (
        <p className="text-sm text-muted-foreground">
          {t('workouts.practice.editor.hint')}
        </p>
      )}
    </div>
  )
}
